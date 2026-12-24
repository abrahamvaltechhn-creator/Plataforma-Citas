import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  Clock,
  DollarSign,
  Inbox,
  MessageSquare,
  Send,
  Settings,
  XCircle,
} from 'lucide-react';
import { CURRENCY, SERVICE_OPTIONS, STATUS_META, getTodayISO, slotLabel } from '../lib/config';
import {
  canMarkCompleted,
  saveSettings,
  sendManualMessage,
  updateAppointment,
} from '../lib/store';

function serviceLabel(ids = []) {
  return ids
    .map((id) => SERVICE_OPTIONS.find((s) => s.id === id)?.label || id)
    .join(' + ');
}

export default function AdminPanel({ appointments, conversations, settings, onRefresh }) {
  const [tab, setTab] = useState('prioridad');
  const [quoteDrafts, setQuoteDrafts] = useState({});
  const [selectedConvPhone, setSelectedConvPhone] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [bankDraft, setBankDraft] = useState(settings?.bank_accounts || []);
  const [savingSettings, setSavingSettings] = useState(false);

  const currency = settings?.currency_symbol || CURRENCY;

  const pendingReceipts = useMemo(
    () => appointments.filter((a) => a.status === 'COMPROBANTE_EN_VALIDACION'),
    [appointments]
  );
  const pendingQuotes = useMemo(
    () => appointments.filter((a) => a.status === 'SOLICITUD_RECIBIDA'),
    [appointments]
  );
  const confirmedAppts = useMemo(
    () =>
      appointments
        .filter((a) => a.status === 'CONFIRMADA')
        .sort((a, b) => `${a.appointment_date}${a.time_slot}`.localeCompare(`${b.appointment_date}${b.time_slot}`)),
    [appointments]
  );
  const completedAppts = useMemo(
    () => appointments.filter((a) => a.status === 'COMPLETADA'),
    [appointments]
  );

  const totalRevenue = useMemo(
    () => completedAppts.reduce((sum, a) => sum + Number(a.quote_total || 0), 0),
    [completedAppts]
  );

  const activeConv =
    conversations.find((c) => c.client_phone === selectedConvPhone) || conversations[0] || null;

  async function handleSendQuote(appt) {
    const draft = quoteDrafts[appt.id] || {};
    const total = Number(draft.total);
    const deposit = Number(draft.deposit);
    if (!total || !deposit) return;
    const msg = `Hola ${appt.client_name}, tu cotización para el ${appt.appointment_date} (${slotLabel(appt.time_slot)}) fue autorizada: Total ${currency} ${total.toFixed(2)} | Anticipo ${currency} ${deposit.toFixed(2)}. Entra a tu enlace para ver las cuentas y subir tu comprobante.`;
    await updateAppointment(
      appt.id,
      {
        status: 'COTIZACION_ENVIADA',
        quote_total: total,
        deposit_amount: deposit,
        admin_note: draft.note || '',
        quoted_at: new Date().toISOString(),
      },
      msg
    );
    await onRefresh();
  }

  async function handleApproveReceipt(appt) {
    const msg = `¡Pago validado! Tu cita del ${appt.appointment_date} a las ${slotLabel(appt.time_slot)} queda CONFIRMADA. Te recordaremos un día antes.`;
    await updateAppointment(
      appt.id,
      { status: 'CONFIRMADA', approved_at: new Date().toISOString() },
      msg
    );
    await onRefresh();
  }

  async function handleReject(appt) {
    const msg = `Hola ${appt.client_name}, no pudimos validar tu solicitud/comprobante para ${appt.appointment_date} (${slotLabel(appt.time_slot)}). Escríbenos por este medio para ayudarte.`;
    await updateAppointment(
      appt.id,
      { status: 'RECHAZADA', admin_note: 'Rechazada por administración' },
      msg
    );
    await onRefresh();
  }

  async function handleComplete(appt) {
    const msg = `¡Gracias por visitarnos hoy, ${appt.client_name}! Nos encantaría saber qué te pareció tu servicio. Puedes responder aquí o dejar tu feedback en tu enlace.`;
    await updateAppointment(
      appt.id,
      { status: 'COMPLETADA', completed_at: new Date().toISOString() },
      msg
    );
    await onRefresh();
  }

  async function handleReply() {
    if (!activeConv || !replyText.trim()) return;
    await sendManualMessage(activeConv.client_phone, activeConv.client_name, replyText.trim());
    setReplyText('');
    await onRefresh();
  }

  async function handleSaveBanks() {
    setSavingSettings(true);
    try {
      await saveSettings({ bank_accounts: bankDraft });
      await onRefresh();
    } finally {
      setSavingSettings(false);
    }
  }

  const tabs = [
    { id: 'prioridad', label: 'Prioridad', icon: Inbox, count: pendingReceipts.length + pendingQuotes.length },
    { id: 'agenda', label: 'Activas', icon: CalendarCheck2, count: confirmedAppts.length },
    { id: 'ingresos', label: 'Ingresos', icon: DollarSign },
    { id: 'mensajes', label: 'Mensajería', icon: MessageSquare, count: conversations.length },
    { id: 'config', label: 'Cuentas', icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-5xl pb-20 md:pb-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Panel Administrador</h2>
          <p className="text-xs text-slate-500">Hoy: {getTodayISO()} · Validación manual de anticipos</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-rosebrand-700 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {typeof t.count === 'number' && t.count > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-rosebrand-100 text-rosebrand-900'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'prioridad' && (
        <div className="space-y-6">
          <section>
            <h3 className="mb-2 text-sm font-bold text-violet-900">
              1. Comprobantes por validar ({pendingReceipts.length})
            </h3>
            {pendingReceipts.length === 0 ? (
              <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
                No hay comprobantes pendientes de validación.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {pendingReceipts.map((appt) => (
                  <div key={appt.id} className="space-y-3 rounded-2xl border border-violet-200 bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-bold text-slate-900">{appt.client_name}</p>
                        <p className="text-xs text-slate-500">
                          {appt.appointment_date} · {slotLabel(appt.time_slot)} · {appt.client_phone}
                        </p>
                      </div>
                      <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-800">
                        {currency} {Number(appt.deposit_amount || 0).toFixed(2)}
                      </span>
                    </div>
                    {appt.receipt_image_url && (
                      <img
                        src={appt.receipt_image_url}
                        alt="Comprobante"
                        className="max-h-56 w-full rounded-xl border border-slate-100 object-contain bg-slate-50"
                      />
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleApproveReceipt(appt)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Aprobar transferencia
                      </button>
                      <button
                        onClick={() => handleReject(appt)}
                        className="flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                      >
                        <XCircle className="h-4 w-4" /> Rechazar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-sm font-bold text-amber-900">
              2. Solicitudes sin cotizar ({pendingQuotes.length})
            </h3>
            {pendingQuotes.length === 0 ? (
              <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
                Todas las solicitudes tienen cotización autorizada.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {pendingQuotes.map((appt) => {
                  const draft = quoteDrafts[appt.id] || {};
                  return (
                    <div key={appt.id} className="space-y-3 rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
                      <div>
                        <p className="font-bold text-slate-900">{appt.client_name}</p>
                        <p className="text-xs text-slate-500">
                          {appt.appointment_date} · {slotLabel(appt.time_slot)} · {appt.client_phone}
                        </p>
                        <p className="mt-1 text-xs text-slate-700">
                          {serviceLabel(appt.selected_services)}
                          {appt.needs_removal ? ' + Retiro previo' : ''}
                        </p>
                        {appt.design_notes && (
                          <p className="mt-1 text-xs italic text-slate-500">"{appt.design_notes}"</p>
                        )}
                      </div>
                      {appt.reference_image_url && (
                        <img
                          src={appt.reference_image_url}
                          alt="Diseño referencia"
                          className="h-28 w-28 rounded-xl object-cover"
                        />
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          placeholder={`Total (${currency})`}
                          value={draft.total || ''}
                          onChange={(e) =>
                            setQuoteDrafts((p) => ({
                              ...p,
                              [appt.id]: { ...p[appt.id], total: e.target.value },
                            }))
                          }
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rosebrand-600"
                        />
                        <input
                          type="number"
                          placeholder={`Anticipo (${currency})`}
                          value={draft.deposit || ''}
                          onChange={(e) =>
                            setQuoteDrafts((p) => ({
                              ...p,
                              [appt.id]: { ...p[appt.id], deposit: e.target.value },
                            }))
                          }
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rosebrand-600"
                        />
                      </div>
                      <button
                        onClick={() => handleSendQuote(appt)}
                        className="w-full rounded-xl bg-rosebrand-700 py-2.5 text-xs font-semibold text-white hover:bg-rosebrand-900"
                      >
                        Autorizar y enviar cotización
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'agenda' && (
        <div className="space-y-3">
          {confirmedAppts.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
              No hay citas confirmadas en agenda todavía.
            </p>
          ) : (
            confirmedAppts.map((appt) => {
              const readyToComplete = canMarkCompleted(appt);
              return (
                <div
                  key={appt.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{appt.client_name}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_META.CONFIRMADA.badge}`}>
                        Confirmada
                      </span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600">
                      <Clock className="h-3.5 w-3.5" />
                      {appt.appointment_date} · {slotLabel(appt.time_slot)} · {currency} {Number(appt.quote_total || 0).toFixed(2)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {serviceLabel(appt.selected_services)}
                      {appt.needs_removal ? ' + Retiro' : ''}
                    </p>
                  </div>
                  <button
                    disabled={!readyToComplete}
                    onClick={() => handleComplete(appt)}
                    title={
                      readyToComplete
                        ? 'Marcar como completada y enviar agradecimiento'
                        : 'Solo se activa el día de la cita'
                    }
                    className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                      readyToComplete
                        ? 'bg-rosebrand-700 text-white hover:bg-rosebrand-900'
                        : 'cursor-not-allowed bg-slate-100 text-slate-400'
                    }`}
                  >
                    {readyToComplete ? 'Marcar completada' : `Activa el ${appt.appointment_date}`}
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'ingresos' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-rosebrand-100 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Ingreso generado</p>
              <p className="mt-1 text-2xl font-bold text-rosebrand-900">
                {currency} {totalRevenue.toFixed(2)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Trabajos completados</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{completedAppts.length}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Citas activas confirmadas</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">{confirmedAppts.length}</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Clienta</th>
                  <th className="px-4 py-3">Servicio</th>
                  <th className="px-4 py-3">Feedback</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {completedAppts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                      Aún no hay trabajos completados.
                    </td>
                  </tr>
                ) : (
                  completedAppts.map((a) => (
                    <tr key={a.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 text-xs text-slate-600">{a.appointment_date}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{a.client_name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{serviceLabel(a.selected_services)}</td>
                      <td className="px-4 py-3 text-xs italic text-slate-500">{a.feedback || 'Pendiente'}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {currency} {Number(a.quote_total || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'mensajes' && (
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Conversaciones
            </p>
            {conversations.length === 0 ? (
              <p className="text-xs text-slate-400">Sin mensajes registrados aún.</p>
            ) : (
              <div className="space-y-1.5">
                {conversations.map((c) => {
                  const selected = activeConv?.client_phone === c.client_phone;
                  return (
                    <button
                      key={c.id || c.client_phone}
                      onClick={() => setSelectedConvPhone(c.client_phone)}
                      className={`w-full rounded-xl p-2.5 text-left transition ${
                        selected ? 'bg-rosebrand-50 text-rosebrand-900' : 'hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-sm font-semibold">{c.client_name || c.client_phone}</p>
                      <p className="truncate text-xs text-slate-500">{c.last_message_preview}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:col-span-2">
            {!activeConv ? (
              <p className="my-auto text-center text-sm text-slate-400">
                Selecciona una conversación para ver los mensajes del bot y responder.
              </p>
            ) : (
              <>
                <div className="mb-3 border-b border-slate-100 pb-2">
                  <p className="font-bold text-slate-900">{activeConv.client_name}</p>
                  <p className="text-xs text-slate-500">{activeConv.client_phone}</p>
                </div>
                <div className="mb-3 max-h-80 flex-1 space-y-2 overflow-y-auto pr-1">
                  {(activeConv.messages || []).map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs ${
                        m.direction === 'inbound'
                          ? 'bg-slate-100 text-slate-800'
                          : 'ml-auto bg-rosebrand-700 text-white'
                      }`}
                    >
                      <p className="mb-0.5 text-[10px] opacity-70 uppercase">{m.sender}</p>
                      <p>{m.body}</p>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Responder por WhatsApp..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rosebrand-600"
                  />
                  <button
                    onClick={handleReply}
                    className="flex items-center gap-1 rounded-xl bg-rosebrand-700 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Send className="h-3.5 w-3.5" /> Enviar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'config' && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-bold text-slate-900">Cuentas bancarias visibles tras autorizar cotización</p>
          {bankDraft.map((b, idx) => (
            <div key={idx} className="grid gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:grid-cols-4">
              <input
                placeholder="Banco"
                value={b.bank}
                onChange={(e) => {
                  const copy = [...bankDraft];
                  copy[idx] = { ...copy[idx], bank: e.target.value };
                  setBankDraft(copy);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                placeholder="Tipo (Ahorros/Cheques)"
                value={b.type}
                onChange={(e) => {
                  const copy = [...bankDraft];
                  copy[idx] = { ...copy[idx], type: e.target.value };
                  setBankDraft(copy);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                placeholder="Número de cuenta"
                value={b.account}
                onChange={(e) => {
                  const copy = [...bankDraft];
                  copy[idx] = { ...copy[idx], account: e.target.value };
                  setBankDraft(copy);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                placeholder="Titular"
                value={b.holder}
                onChange={(e) => {
                  const copy = [...bankDraft];
                  copy[idx] = { ...copy[idx], holder: e.target.value };
                  setBankDraft(copy);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
          <div className="flex gap-2">
            <button
              onClick={() => setBankDraft((p) => [...p, { bank: '', type: 'Ahorros', account: '', holder: '' }])}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
            >
              + Agregar cuenta
            </button>
            <button
              disabled={savingSettings}
              onClick={handleSaveBanks}
              className="rounded-xl bg-rosebrand-700 px-4 py-2 text-xs font-semibold text-white"
            >
              {savingSettings ? 'Guardando...' : 'Guardar cuentas'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
