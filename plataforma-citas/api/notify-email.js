import nodemailer from 'nodemailer';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { subject, html } = req.body || {};
  const to = process.env.ADMIN_EMAIL;

  if (!subject || !html) return res.status(400).json({ error: 'Faltan subject o html' });
  if (!to) return res.status(200).json({ skipped: true, reason: 'ADMIN_EMAIL no configurado' });

  try {
    if (process.env.RESEND_API_KEY) {
      const r = await fetch('https://api.resend.com/emails', {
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
      if (!r.ok) throw new Error(await r.text());
      return res.status(200).json({ ok: true, provider: 'resend' });
    }

    if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
      });
      await transporter.sendMail({ from: process.env.GMAIL_USER, to, subject, html });
      return res.status(200).json({ ok: true, provider: 'gmail' });
    }

    return res.status(200).json({ skipped: true, reason: 'Sin proveedor de correo configurado' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
