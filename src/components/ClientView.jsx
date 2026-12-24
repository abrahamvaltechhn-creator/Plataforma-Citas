import React, { useMemo, useState } from 'react';
import { Calendar, Check, Clock, Lock, Send, Upload, XCircle } from 'lucide-react';
import {
  CURRENCY,
  SERVICE_OPTIONS,
  TIME_SLOTS,
  getTodayISO,
  isSunday,
  slotLabel,
} from '../lib/config';
import { compressImageToDataUrl } from '../lib/imageCompress';
import { createAppointment, triggerAdminEmail, updateAppointment } from '../lib/store';
import StatusBar from './StatusBar';

export default function ClientView({ appointments, settings, activeToken, onSelectToken, onRefresh }) {
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [date, setDate] = useState(() => {
    const today = getTodayISO();
    if (!isSunday(today)) return today;
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [timeSlot, setTimeSlot] = useState('');
  const [selectedServices, setSelectedServices] = useState(['manos']);
  const [needsRemoval, setNeedsRemoval] = useState(false);
  const [designNotes, setDesignNotes] = useState('');
  const [referenceImage, setReferenceImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedbackDraft, setFeedbackDraft] = useState('');

  const activeAppt = useMemo(
    () => appointments.find((a) => a.access_token === activeToken) || null,
    [appointments, activeToken]
  );

  const occupiedSlots = useMemo(() => {
    const set = new Set();
    appointments.forEach((a) => {
      if (a.appointment_date === date && a.status !== 'RECHAZADA') {
        set.add(a.time_slot);
      }
    });
    return set;
  }, [appointments, date]);

  function toggleService(id) {
    setSelectedServices((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleReferenceUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageToDataUrl(file);
    setReferenceImage(compressed);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    if (!clientName.trim() || !clientPhone.trim()) {
      setErrorMsg('Ingresa tu nombre y número de WhatsApp.');
      return;
    }
    if (isSunday(date)) {
      setErrorMsg('Los domingos el salón está cerrado. Elige de lunes a sábado.');
      return;
    }
    if (!timeSlot) {
      setErrorMsg('Selecciona uno de los 4 horarios disponibles.');
      return;
    }
    if (selectedServices.length === 0) {
      setErrorMsg('Elige al menos un tipo de servicio.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createAppointment({
        client_name: clientName.trim(),
        client_phone: clientPhone.trim(),
        appointment_date: date,
        time_slot: timeSlot,
        selected_services: selectedServices,
        needs_removal: needsRemoval,
        design_notes: designNotes.trim(),
        reference_image_url: referenceImage,
      });
      await onRefresh();
      onSelectToken(created.access_token);
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo guardar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReceiptUpload(e) {
    const file = e.target.files?.[0];
    if (!file || !activeAppt) return;
    setSubmitting(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 1000, 0.78);
      await updateAppointment(activeAppt.id, {
        receipt_image_url: dataUrl,
        receipt_uploaded_at: new Date().toISOString(),
        status: 'COMPROBANTE_EN_VALIDACION',
      });
      await triggerAdminEmail(
        `Comprobante recibido: ${activeAppt.client_name}`,
        `<p><b>${activeAppt.client_name}</b> subió comprobante de transferencia para su cita del ${activeAppt.appointment_date} (${slotLabel(activeAppt.time_slot)}).</p>`
      );
      await onRefresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveFeedback() {
    if (!activeAppt || !feedbackDraft.trim()) return;
    await updateAppointment(activeAppt.id, { feedback: feedbackDraft.trim() });
    setFeedbackDraft('');
    await onRefresh();
  }

  if (activeAppt) {
    const canSeeBanks = ['COTIZACION_ENVIADA', 'COMPROBANTE_EN_VALIDACION', 'CONFIRMADA', 'COMPLETADA'].includes(
      activeAppt.status
    );
    const currency = settings?.currency_symbol || CURRENCY;

    return (
      <div className="mx-auto max-w-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Hola, {activeAppt.client_name}</h2>
            <p className="text-sm text-slate-500">
              {activeAppt.appointment_date} · {slotLabel(activeAppt.time_slot)}
            </p>
          </div>
          <button
            onClick={() => onSelectToken(null)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Nueva cita
          </button>
        </div>

        <StatusBar status={activeAppt.status} />

        {activeAppt.status === 'SOLICITUD_RECIBIDA' && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="mb-1 flex items-center gap-2 font-semibold">
              <Lock className="h-4 w-4" /> Esperando cotización autorizada
            </div>
            <p>
              La administradora está revisando tu diseño, largo y si requieres retiro previo. Los datos de transferencia se mostrarán aquí únicamente cuando la cotización sea autorizada.
            </p>
          </div>
        )}

        {activeAppt.status === 'RECHAZADA' && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <div className="mb-1 flex items-center gap-2 font-semibold">
              <XCircle className="h-4 w-4" /> Solicitud o comprobante rechazado
            </div>
            <p>{activeAppt.admin_note || 'Por favor escríbenos por WhatsApp o vuelve a intentarlo.'}</p>
          </div>
        )}

        {canSeeBanks && (
          <div className="space-y-4 rounded-2xl border border-rosebrand-100 bg-white p-5 shadow-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-rosebrand-50 p-3">
              <div>
                <p className="text-xs text-rosebrand-700">Total cotizado</p>
                <p className="text-lg font-bold text-rosebrand-900">
                  {currency} {Number(activeAppt.quote_total || 0).toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-xs text-rosebrand-700">Anticipo requerido</p>
                <p className="text-lg font-bold text-rosebrand-900">
                  {currency} {Number(activeAppt.deposit_amount || 0).toFixed(2)}
                </p>
              </div>
            </div>

            {activeAppt.admin_note && (
              <p className="text-xs text-slate-600">Nota del salón: {activeAppt.admin_note}</p>
            )}

            {activeAppt.status === 'COTIZACION_ENVIADA' && (
              <>
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Cuentas bancarias para transferencia
                  </p>
                  {(settings?.bank_accounts || []).map((b, i) => (
                    <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
                      <p className="font-semibold text-slate-900">{b.bank} · {b.type}</p>
                      <p className="font-mono text-slate-700">{b.account}</p>
                      <p className="text-xs text-slate-500">A nombre de: {b.holder}</p>
                    </div>
                  ))}
                  {settings?.deposit_note && (
                    <p className="text-xs text-slate-500">{settings.deposit_note}</p>
                  )}
                </div>

                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-rosebrand-200 bg-rosebrand-50/50 p-5 text-center transition hover:border-rosebrand-500">
                  <Upload className="h-6 w-6 text-rosebrand-700" />
                  <span className="text-sm font-semibold text-rosebrand-900">
                    {submitting ? 'Subiendo comprobante...' : 'Subir comprobante de transferencia'}
                  </span>
                  <span className="text-xs text-slate-500">Foto o captura (se comprime automáticamente)</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleReceiptUpload} disabled={submitting} />
                </label>
              </>
            )}

            {activeAppt.status === 'COMPROBANTE_EN_VALIDACION' && (
              <div className="rounded-xl bg-violet-50 p-4 text-sm text-violet-900">
                <p className="font-semibold">¡Comprobante recibido!</p>
                <p className="mt-1">
                  Estamos verificando manualmente tu transferencia en el banco. Esta barra cambiará automáticamente a <b>Confirmada</b> en cuanto sea validada.
                </p>
              </div>
            )}

            {activeAppt.status === 'CONFIRMADA' && (
              <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
                <p className="font-semibold">¡Tu cita está confirmada!</p>
                <p className="mt-1">
                  Te enviaremos un recordatorio por WhatsApp un día antes de tu cita ({activeAppt.appointment_date} a las {slotLabel(activeAppt.time_slot)}).
                </p>
              </div>
            )}

            {activeAppt.status === 'COMPLETADA' && (
              <div className="space-y-3 rounded-xl bg-slate-50 p-4">
                <p className="text-sm font-semibold text-slate-900">¡Gracias por visitarnos!</p>
                {activeAppt.feedback ? (
                  <p className="text-sm italic text-slate-600">"{activeAppt.feedback}"</p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={feedbackDraft}
                      onChange={(e) => setFeedbackDraft(e.target.value)}
                      placeholder="Cuéntanos qué te pareció tu set..."
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-rosebrand-600"
                    />
                    <button
                      onClick={handleSaveFeedback}
                      className="rounded-xl bg-rosebrand-700 px-4 py-2 text-sm font-medium text-white"
                    >
                      Enviar
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-xl space-y-5">
      <div className="rounded-2xl border border-rosebrand-100 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Aparta tu cita</h2>
        <p className="mt-1 text-sm text-slate-500">
          Horario de atención: Lunes a Sábado. Primero enviaremos tu solicitud para autorizar cotización antes de pedir anticipo.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Nombre</label>
            <input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Ej. Valeria López"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-rosebrand-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">WhatsApp</label>
            <input
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="Ej. 50499990000"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-rosebrand-600"
            />
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Calendar className="h-3.5 w-3.5" /> Fecha (Lun – Sáb)
          </label>
          <input
            type="date"
            min={getTodayISO()}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setTimeSlot('');
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-rosebrand-600"
          />
          {isSunday(date) && (
            <p className="mt-1 text-xs font-medium text-rose-600">
              Cerrado los domingos. Selecciona un día de lunes a sábado.
            </p>
          )}
        </div>

        <div className="mt-4">
          <label className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Clock className="h-3.5 w-3.5" /> Bloque de horario
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TIME_SLOTS.map((slot) => {
              const busy = occupiedSlots.has(slot.id);
              const selected = timeSlot === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  disabled={busy || isSunday(date)}
                  onClick={() => setTimeSlot(slot.id)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                    busy
                      ? 'cursor-not-allowed border-slate-100 bg-slate-100 text-slate-400 line-through'
                      : selected
                        ? 'border-rosebrand-700 bg-rosebrand-700 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-rosebrand-400'
                  }`}
                >
                  {slot.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-rosebrand-100 bg-white p-5 shadow-sm">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Servicio solicitado
        </p>
        <div className="space-y-2">
          {SERVICE_OPTIONS.map((opt) => {
            const active = selectedServices.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleService(opt.id)}
                className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                  active ? 'border-rosebrand-600 bg-rosebrand-50' : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{opt.label}</p>
                  <p className="text-xs text-slate-500">{opt.hint}</p>
                </div>
                <div
                  className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                    active ? 'border-rosebrand-700 bg-rosebrand-700 text-white' : 'border-slate-300'
                  }`}
                >
                  {active && <Check className="h-3 w-3" />}
                </div>
              </button>
            );
          })}
        </div>

        <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm">
          <input
            type="checkbox"
            checked={needsRemoval}
            onChange={(e) => setNeedsRemoval(e.target.checked)}
            className="h-4 w-4 accent-rosebrand-700"
          />
          <span>Requiere retiro de uñas anteriores</span>
        </label>

        <div className="mt-4">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Descripción del diseño / largo
          </label>
          <textarea
            rows={2}
            value={designNotes}
            onChange={(e) => setDesignNotes(e.target.value)}
            placeholder="Ej. Almendradas #3, french con efecto perla..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rosebrand-600"
          />
        </div>

        <div className="mt-3">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs font-medium text-slate-600 hover:border-rosebrand-400">
            <Upload className="h-4 w-4" />
            {referenceImage ? 'Foto de referencia lista (toca para cambiar)' : 'Adjuntar foto de referencia (opcional)'}
            <input type="file" accept="image/*" className="hidden" onChange={handleReferenceUpload} />
          </label>
          {referenceImage && (
            <img src={referenceImage} alt="Referencia" className="mt-2 h-28 w-28 rounded-xl object-cover" />
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-rosebrand-700 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rosebrand-900 disabled:opacity-60"
      >
        <Send className="h-4 w-4" />
        {submitting ? 'Enviando solicitud...' : 'Solicitar cotización y apartar bloque'}
      </button>
    </form>
  );
}
