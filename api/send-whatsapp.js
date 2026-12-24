export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { phone, text } = req.body || {};
  if (!phone || !text) return res.status(400).json({ error: 'Faltan phone o text' });

  const cleanPhone = String(phone).replace(/\D/g, '');
  const provider = process.env.WHATSAPP_PROVIDER || 'meta';

  try {
    if (provider === 'evolution') {
      if (!process.env.EVOLUTION_API_URL || !process.env.EVOLUTION_API_KEY) {
        return res.status(200).json({ skipped: true, reason: 'Evolution API no configurada' });
      }
      const r = await fetch(
        `${process.env.EVOLUTION_API_URL}/message/sendText/${process.env.EVOLUTION_INSTANCE}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: process.env.EVOLUTION_API_KEY },
          body: JSON.stringify({ number: cleanPhone, text }),
        }
      );
      if (!r.ok) throw new Error(await r.text());
      return res.status(200).json({ ok: true, provider: 'evolution' });
    }

    if (!process.env.META_WHATSAPP_TOKEN || !process.env.META_WHATSAPP_PHONE_ID) {
      return res.status(200).json({ skipped: true, reason: 'Meta Cloud API no configurada' });
    }
    const r = await fetch(
      `https://graph.facebook.com/v21.0/${process.env.META_WHATSAPP_PHONE_ID}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.META_WHATSAPP_TOKEN}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: cleanPhone,
          type: 'text',
          text: { body: text },
        }),
      }
    );
    if (!r.ok) throw new Error(await r.text());
    return res.status(200).json({ ok: true, provider: 'meta' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
