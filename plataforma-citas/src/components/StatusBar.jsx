import React from 'react';
import { CheckCircle2, Clock, FileCheck2, Sparkles, Upload } from 'lucide-react';
import { STATUS_META } from '../lib/config';

const STEPS = [
  { key: 1, label: 'Solicitud', icon: Clock },
  { key: 2, label: 'Cotización', icon: FileCheck2 },
  { key: 3, label: 'Validación', icon: Upload },
  { key: 4, label: 'Confirmada', icon: CheckCircle2 },
  { key: 5, label: 'Completada', icon: Sparkles },
];

export default function StatusBar({ status }) {
  const currentStep = STATUS_META[status]?.step ?? 1;
  const meta = STATUS_META[status] || STATUS_META.SOLICITUD_RECIBIDA;

  return (
    <div className="rounded-2xl border border-rosebrand-100 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
          Estado de tu cita
        </span>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${meta.badge}`}>
          {meta.label}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const done = currentStep >= s.key;
          const active = currentStep === s.key;
          return (
            <div key={s.key} className="flex flex-col items-center text-center">
              <div
                className={`mb-1.5 flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                  done
                    ? active
                      ? 'bg-rosebrand-700 text-white ring-4 ring-rosebrand-100'
                      : 'bg-rosebrand-600 text-white'
                    : 'bg-slate-100 text-slate-400'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <span
                className={`text-[11px] leading-tight ${
                  done ? 'font-semibold text-rosebrand-900' : 'text-slate-400'
                }`}
              >
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
