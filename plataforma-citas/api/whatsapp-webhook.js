import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  // Verificación de webhook de Meta Cloud API
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token === process.env.META_WEBHOOK_VERIFY_TOKEN) {
      return res.status(200).send(challenge);
    }
    return res.status(403).send('Token inválido');
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const appUrl = process.env.APP_BASE_URL || '';

  try {
    // Soporta payload de Meta Cloud API y Evolution API
    const body = req.body || {};
    let phone = '';
    let name = '';
    let text = '';

    const metaMsg = body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    if (metaMsg) {
      phone = metaMsg.from;
      text = metaMsg.text?.body || '[Archivo recibido]';
      name = body?.entry?.[0]?.changes?.[0]?.value?.contacts?.[0]?.profile?.name || phone;
    } else if (body?.data?.key?.remoteJid && !body?.data?.key?.fromMe) {
      phone = body.data.key.remoteJid.replace('@s.whatsapp.net', '');
      text = body.data.message?.conversation || body.data.message?.extendedTextMessage?.text || '[Archivo recibido]';
      name = body.data.pushName || phone;
    }

    if (!phone) return res.status(200).json({ ignored: true });

    if (supabaseUrl && supabaseKey) {
      const supabase = createClient(supabaseUrl, supabaseKey);
      const { data: conv } = await supabase
        .from('conversations')
        .upsert(
          {
            client_phone: phone,
            client_name: name,
            last_message_preview: text,
            last_message_at: new Date().toISOString(),
          },
          { onConflict: 'client_phone' }
        )
        .select('id')
        .single();

      if (conv?.id) {
        await supabase.from('messages').insert({
          conversation_id: conv.id,
          direction: 'inbound',
          sender: 'client',
          body: text,
        });
      }
    }

    // Auto-respuesta simple con el enlace de citas si escribe palabras clave
    if (/(cita|agendar|reservar|precio|horario|hola|info)/i.test(text) && appUrl) {
      const reply = `¡Hola ${name}! Para apartar tu cita y recibir cotización personalizada, entra aquí:\n${appUrl}`;
      await fetch(`${appUrl}/api/send-whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, text: reply }),
      }).catch(() => {});
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
