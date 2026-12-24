export const SALON_NAME = import.meta.env.VITE_SALON_NAME || 'Estudio de Uñas';
export const CURRENCY = import.meta.env.VITE_CURRENCY_SYMBOL || 'L.';

export const TIME_SLOTS = [
  { id: '08:00', label: '8:00 AM' },
  { id: '12:00', label: '12:00 PM' },
  { id: '14:00', label: '2:00 PM' },
  { id: '17:00', label: '5:00 PM' },
];

export const SERVICE_OPTIONS = [
  { id: 'manos', label: 'Manos (gel / acrílico)', hint: 'Diseño según largo y detalle' },
  { id: 'pies', label: 'Pies (pedicure / gel)', hint: 'Limpieza y esmaltado' },
  { id: 'combo', label: 'Servicio completo (Manos + Pies)', hint: 'Variantes a cotizar' },
];

export const STATUS_META = {
  SOLICITUD_RECIBIDA: { step: 1, label: 'Pendiente de cotización', badge: 'bg-amber-100 text-amber-800' },
  COTIZACION_ENVIADA: { step: 2, label: 'Cotización lista · Falta anticipo', badge: 'bg-sky-100 text-sky-800' },
  COMPROBANTE_EN_VALIDACION: { step: 3, label: 'En espera de validación bancaria', badge: 'bg-violet-100 text-violet-800' },
  CONFIRMADA: { step: 4, label: 'Cita confirmada', badge: 'bg-emerald-100 text-emerald-800' },
  COMPLETADA: { step: 5, label: 'Trabajo completado', badge: 'bg-slate-200 text-slate-800' },
  RECHAZADA: { step: 0, label: 'Comprobante / solicitud rechazada', badge: 'bg-rose-100 text-rose-800' },
};

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isSunday(isoDate) {
  if (!isoDate) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() === 0;
}

export function slotLabel(slotId) {
  return TIME_SLOTS.find((s) => s.id === slotId)?.label || slotId;
}
