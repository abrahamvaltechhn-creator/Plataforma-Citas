import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APP_BASE_URL = process.env.APP_BASE_URL || '';

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Calcula la fecha de mañana en hora local de Honduras (UTC-6)
function getTomorrowHN() {
  const now = new Date();
  const hnMs = now.getTime() - 6 * 60 * 60 * 1000;
  const tomorrow = new Date(hnMs + 24 * 60 * 60 * 1000);
  return tomorrow.toISOString().slice(0, 10);
}

async function sendWhatsApp(phone, text) {
  const provider = process.env.WHATSAPP_PROVIDER || 'meta';
  const cleanPhone = phone.replace(/\D/g, '');

  if (provider === 'evolution') {
    const url = `${process.env.EVOLUTION_API_URL}/message/sendText/${process.env.EVOLUTION_INSTANCE}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: process.env.EVOLUTION_API_KEY || '',
      },
      body: JSON.stringify({ number: cleanPhone, text }),
    });
    if (!res.ok) throw new Error(`Evolution API ${res.status}: ${await res.text()}`);
    return;
  }

  // Meta WhatsApp Cloud API
  const token = process.env.META_WHATSAPP_TOKEN;
  const phoneId = process.env.META_WHATSAPP_PHONE_ID;
  if (!token || !phoneId) {
    console.warn(`[DRY-RUN WhatsApp] -> ${cleanPhone}: ${text}`);
    return;
  }
  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: cleanPhone,
      type: 'text',
      text: { body: text },
    }),
  });
  if (!res.ok) throw new Error(`Meta Cloud API ${res.status}: ${await res.text()}`);
}

async function sendAdminEmail(subject, html) {
  const to = process.env.ADMIN_EMAIL;
  if (!to) return;

  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'Citas Salon <onboarding@resend.dev>',
        to: [to],
        subject,
        html,
      }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
    return;
  }

  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    });
    await transporter.sendMail({ from: process.env.GMAIL_USER, to, subject, html });
    return;
  }

  console.warn('[DRY-RUN Email]', subject);
}

const SLOT_LABELS = { '08:00': '8:00 AM', '12:00': '12:00 PM', '14:00': '2:00 PM', '17:00': '5:00 PM' };

async function run() {
  const tomorrow = getTomorrowHN();
  console.log(`Buscando citas confirmadas para mañana (${tomorrow})...`);

  // También sirve como keep-alive para evitar que Supabase Free se pause
  const { data: appointments, error } = await supabase
    .from('appointments')
    .select('*')
    .eq('appointment_date', tomorrow)
    .eq('status', 'CONFIRMADA')
    .is('reminded_at', null);

  if (error) throw error;
  if (!appointments?.length) {
    console.log('Sin recordatorios pendientes para mañana.');
    return;
  }

  const notified = [];
  for (const appt of appointments) {
    const slotLabel = SLOT_LABELS[appt.time_slot] || appt.time_slot;
    const link = APP_BASE_URL ? `\nDetalles de tu cita: ${APP_BASE_URL}/?token=${appt.access_token}` : '';
    const msg = `Hola ${appt.client_name}, te recordamos tu cita mañana ${appt.appointment_date} a las ${slotLabel}.${link} ¡Te esperamos!`;

    await sendWhatsApp(appt.client_phone, msg);

    await supabase
      .from('appointments')
      .update({ reminded_at: new Date().toISOString() })
      .eq('id', appt.id);

    // Guarda en la bandeja unificada
    const { data: conv } = await supabase
      .from('conversations')
      .upsert(
        {
          client_phone: appt.client_phone,
          client_name: appt.client_name,
          last_message_preview: msg,
          last_message_at: new Date().toISOString(),
        },
        { onConflict: 'client_phone' }
      )
      .select('id')
      .single();

    if (conv?.id) {
      await supabase.from('messages').insert({
        conversation_id: conv.id,
        direction: 'outbound',
        sender: 'bot',
        body: msg,
      });
    }
    notified.push(`<li><b>${appt.client_name}</b> (${slotLabel}) — ${appt.client_phone}</li>`);
  }

  await sendAdminEmail(
    `Recordatorios enviados (${notified.length}) para ${tomorrow}`,
    `<p>Se envió el recordatorio automático por WhatsApp a las siguientes clientas:</p><ul>${notified.join('')}</ul>`
  );
  console.log(`Listo: ${notified.length} recordatorios enviados.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
