import { supabase, isSupabaseConfigured } from './supabase';
import { getTodayISO } from './config';

const STORAGE_KEY = 'plataforma_citas_state_v1';

const INITIAL_SETTINGS = {
  salon_name: 'Estudio de Uñas',
  currency_symbol: 'L.',
  bank_accounts: [
    { bank: '[Banco Principal]', account: '[Número de cuenta]', holder: '[Nombre de titular]', type: 'Ahorros' },
  ],
  deposit_note: 'El anticipo reserva tu espacio y se descuenta del total el día de la cita.',
};

function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    settings: INITIAL_SETTINGS,
    appointments: [],
    conversations: [],
  };
}

function saveLocal(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export async function fetchAllData() {
  if (!isSupabaseConfigured) return loadLocal();

  const [settingsRes, apptRes, convRes, msgRes] = await Promise.all([
    supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
    supabase.from('appointments').select('*').order('created_at', { ascending: false }),
    supabase.from('conversations').select('*').order('last_message_at', { ascending: false }),
    supabase.from('messages').select('*').order('created_at', { ascending: true }),
  ]);

  const msgsByConv = {};
  (msgRes.data || []).forEach((m) => {
    if (!msgsByConv[m.conversation_id]) msgsByConv[m.conversation_id] = [];
    msgsByConv[m.conversation_id].push(m);
  });

  const conversations = (convRes.data || []).map((c) => ({
    ...c,
    messages: msgsByConv[c.id] || [],
  }));

  return {
    settings: settingsRes.data || INITIAL_SETTINGS,
    appointments: apptRes.data || [],
    conversations,
  };
}

export async function triggerAdminEmail(subject, html) {
  try {
    await fetch('/api/notify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject, html }),
    });
  } catch {}
}

export async function triggerWhatsApp(phone, text) {
  try {
    await fetch('/api/send-whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, text }),
    });
  } catch {}
}

export function addMessageToLocalConversation(state, { phone, name, sender, body }) {
  const direction = sender === 'client' ? 'inbound' : 'outbound';
  let conv = state.conversations.find((c) => c.client_phone === phone);
  const msg = {
    id: crypto.randomUUID(),
    direction,
    sender,
    body,
    created_at: new Date().toISOString(),
  };
  if (!conv) {
    conv = {
      id: crypto.randomUUID(),
      client_phone: phone,
      client_name: name || phone,
      last_message_preview: body,
      last_message_at: msg.created_at,
      messages: [msg],
    };
    state.conversations.unshift(conv);
  } else {
    conv.messages.push(msg);
    conv.last_message_preview = body;
    conv.last_message_at = msg.created_at;
  }
}

export async function createAppointment(payload) {
  const record = {
    id: crypto.randomUUID(),
    access_token: crypto.randomUUID().replace(/-/g, '').slice(0, 16),
    status: 'SOLICITUD_RECIBIDA',
    quote_total: null,
    deposit_amount: null,
    admin_note: '',
    receipt_image_url: null,
    reminded_at: null,
    completed_at: null,
    feedback: '',
    created_at: new Date().toISOString(),
    ...payload,
  };

  if (isSupabaseConfigured) {
    const { data, error } = await supabase.from('appointments').insert(record).select('*').single();
    if (error) throw error;
    await triggerAdminEmail(
      `Nueva solicitud de cita: ${record.client_name}`,
      `<p><b>${record.client_name}</b> (${record.client_phone}) solicitó el <b>${record.appointment_date}</b> a las <b>${record.time_slot}</b>.</p><p>Revisa el panel para autorizar y enviar la cotización.</p>`
    );
    return data;
  }

  const state = loadLocal();
  state.appointments.unshift(record);
  addMessageToLocalConversation(state, {
    phone: record.client_phone,
    name: record.client_name,
    sender: 'client',
    body: `Solicitud enviada para ${record.appointment_date} (${record.time_slot}). ${record.needs_removal ? 'Requiere retiro previo.' : ''}`,
  });
  addMessageToLocalConversation(state, {
    phone: record.client_phone,
    name: record.client_name,
    sender: 'bot',
    body: '¡Recibimos tu solicitud! En breve la administradora revisará tu diseño para autorizar la cotización antes de pedir cualquier anticipo.',
  });
  saveLocal(state);
  return record;
}

export async function updateAppointment(id, patch, waMessage = null) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('appointments')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;
    if (waMessage && data) {
      await triggerWhatsApp(data.client_phone, waMessage);
      const { data: conv } = await supabase
        .from('conversations')
        .upsert(
          {
            client_phone: data.client_phone,
            client_name: data.client_name,
            last_message_preview: waMessage,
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
          sender: patch.status === 'COMPLETADA' ? 'bot' : 'admin',
          body: waMessage,
        });
      }
    }
    return data;
  }

  const state = loadLocal();
  const idx = state.appointments.findIndex((a) => a.id === id);
  if (idx === -1) throw new Error('Cita no encontrada');
  const updated = { ...state.appointments[idx], ...patch };
  state.appointments[idx] = updated;
  if (waMessage) {
    addMessageToLocalConversation(state, {
      phone: updated.client_phone,
      name: updated.client_name,
      sender: patch.status === 'COMPLETADA' ? 'bot' : 'admin',
      body: waMessage,
    });
  }
  saveLocal(state);
  return updated;
}

export async function sendManualMessage(phone, name, body) {
  if (isSupabaseConfigured) {
    await triggerWhatsApp(phone, body);
    const { data: conv } = await supabase
      .from('conversations')
      .upsert(
        {
          client_phone: phone,
          client_name: name || phone,
          last_message_preview: body,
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
        sender: 'admin',
        body,
      });
    }
    return;
  }
  const state = loadLocal();
  addMessageToLocalConversation(state, { phone, name, sender: 'admin', body });
  saveLocal(state);
}

export async function saveSettings(settingsPatch) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('settings')
      .upsert({ id: 1, ...settingsPatch })
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }
  const state = loadLocal();
  state.settings = { ...state.settings, ...settingsPatch };
  saveLocal(state);
  return state.settings;
}

export function canMarkCompleted(appointment) {
  return appointment.status === 'CONFIRMADA' && appointment.appointment_date === getTodayISO();
}
