import { createClient } from '@supabase/supabase-js';

const CLIENT_APPOINTMENT_FIELDS = [
  'id',
  'access_token',
  'client_name',
  'appointment_date',
  'time_slot',
  'selected_services',
  'needs_removal',
  'design_notes',
  'reference_image_url',
  'status',
  'quote_total',
  'deposit_amount',
  'admin_note',
  'receipt_image_url',
  'receipt_uploaded_at',
  'quoted_at',
  'approved_at',
  'created_at',
].join(', ');

const UPLOAD_ALLOWED_STATUSES = ['COTIZACION_ENVIADA', 'COMPROBANTE_EN_VALIDACION'];

export default async function handler(req, res) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({ error: 'Configuración de Supabase incompleta en el servidor' });
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  if (req.method === 'GET') {
    const token = typeof req.query?.token === 'string' ? req.query.token.trim() : '';
    if (!token) {
      return res.status(400).json({ error: 'El parámetro token es obligatorio' });
    }

    const { data, error } = await supabase
      .from('appointments')
      .select(CLIENT_APPOINTMENT_FIELDS)
      .eq('access_token', token)
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    if (!data) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }

    return res.status(200).json({ appointment: data });
  }

  if (req.method === 'POST' || req.method === 'PATCH') {
    const body = req.body || {};
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const receiptImageUrl =
      typeof body.receipt_image_url === 'string' ? body.receipt_image_url.trim() : '';

    if (!token || !receiptImageUrl) {
      return res.status(400).json({
        error: 'Los campos token y receipt_image_url son obligatorios',
      });
    }

    const { data: existing, error: fetchError } = await supabase
      .from('appointments')
      .select('id, status')
      .eq('access_token', token)
      .maybeSingle();

    if (fetchError) {
      return res.status(500).json({ error: fetchError.message });
    }
    if (!existing) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }
    if (!UPLOAD_ALLOWED_STATUSES.includes(existing.status)) {
      return res.status(409).json({
        error: `No se puede subir comprobante cuando la cita está en estado ${existing.status}`,
      });
    }

    const { data: updated, error: updateError } = await supabase
      .from('appointments')
      .update({
        receipt_image_url: receiptImageUrl,
        receipt_uploaded_at: new Date().toISOString(),
        status: 'COMPROBANTE_EN_VALIDACION',
      })
      .eq('id', existing.id)
      .select(CLIENT_APPOINTMENT_FIELDS)
      .single();

    if (updateError) {
      return res.status(500).json({ error: updateError.message });
    }

    return res.status(200).json({ appointment: updated });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
