import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarCheck2,
  ClipboardList,
  DollarSign,
  Inbox,
  Menu,
  MessageSquare,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { SALON_NAME, getTodayISO } from './lib/config';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { fetchAllData } from './lib/store';
import ClientView from './components/ClientView';
import AdminPanel from './components/AdminPanel';
import AdminAuthGate from './components/AdminAuthGate';

export default function App() {
  const [mode, setMode] = useState(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'client'
  );
  const [adminTab, setAdminTab] = useState('prioridad');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeToken, setActiveToken] = useState(() =>
    new URLSearchParams(window.location.search).get('token')
  );
  const [data, setData] = useState({ settings: null, appointments: [], conversations: [] });

  const refresh = useCallback(async () => {
    const next = await fetchAllData();
    setData(next);
  }, []);

  useEffect(() => {
    refresh();
    if (!isSupabaseConfigured || !supabase) return;
    const channel = supabase
      .channel('live-citas')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, refresh)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [refresh]);

  const adminCounts = useMemo(() => {
    const pendingReceipts = data.appointments.filter(
      (a) => a.status === 'COMPROBANTE_EN_VALIDACION'
    ).length;
    const pendingQuotes = data.appointments.filter(
      (a) => a.status === 'SOLICITUD_RECIBIDA'
    ).length;
    const confirmed = data.appointments.filter((a) => a.status === 'CONFIRMADA').length;
    return {
      prioridad: pendingReceipts + pendingQuotes,
      agenda: confirmed,
      mensajes: data.conversations.length,
    };
  }, [data.appointments, data.conversations]);

  const adminTabs = [
    { id: 'prioridad', label: 'Prioridad', icon: Inbox, count: adminCounts.prioridad },
    { id: 'agenda', label: 'Activas', icon: CalendarCheck2, count: adminCounts.agenda },
    { id: 'ingresos', label: 'Ingresos', icon: DollarSign },
    { id: 'mensajes', label: 'Mensajería', icon: MessageSquare, count: adminCounts.mensajes },
    { id: 'config', label: 'Cuentas', icon: Settings },
  ];

  function handleSelectMode(nextMode) {
    setMode(nextMode);
    setMobileMenuOpen(false);
  }

  function handleSelectAdminTab(tabId) {
    setAdminTab(tabId);
    setMobileMenuOpen(false);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white/70 px-4 py-5 backdrop-blur-xl">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rosebrand-600 to-rosebrand-700 text-white shadow-md shadow-rosebrand-700/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900">{SALON_NAME}</h1>
              <p className="text-[11px] text-slate-500">
                {isSupabaseConfigured ? 'Conectado a Supabase' : 'Modo demo local (sin .env)'}
              </p>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/70 hover:text-slate-600 md:hidden"
            aria-label="Cerrar menú"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div>
          <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Vista
          </p>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/70 bg-rosebrand-50/60 p-1 backdrop-blur-sm">
            <button
              onClick={() => handleSelectMode('client')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                mode === 'client' ? 'bg-white/90 text-rosebrand-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <User className="h-3.5 w-3.5" /> Clienta
            </button>
            <button
              onClick={() => handleSelectMode('admin')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                mode === 'admin' ? 'bg-white/90 text-rosebrand-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" /> Admin
            </button>
          </div>
        </div>

        <nav className="space-y-1">
          <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {mode === 'admin' ? 'Administración' : 'Navegación'}
          </p>

          {mode === 'admin' ? (
            adminTabs.map((t) => {
              const Icon = t.icon;
              const active = adminTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => handleSelectAdminTab(t.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-rosebrand-700 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-rosebrand-50 hover:text-rosebrand-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    <span>{t.label}</span>
                  </span>
                  {typeof t.count === 'number' && t.count > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        active ? 'bg-white/20 text-white' : 'bg-rosebrand-100 text-rosebrand-900'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })
          ) : (
            <div className="space-y-1">
              <button
                onClick={() => {
                  onSelectClientNew();
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  !activeToken
                    ? 'bg-rosebrand-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-rosebrand-50 hover:text-rosebrand-900'
                }`}
              >
                <Calendar className="h-4 w-4" />
                <span>Apartar cita</span>
              </button>
              {activeToken && (
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-xl bg-rosebrand-700 px-3 py-2.5 text-sm font-medium text-white shadow-sm transition"
                >
                  <ClipboardList className="h-4 w-4" />
                  <span>Estado de mi cita</span>
                </button>
              )}
            </div>
          )}
        </nav>
      </div>

      <div className="rounded-xl border border-white/80 bg-white/60 p-3 text-xs text-slate-600 shadow-sm backdrop-blur-md">
        <p className="font-semibold text-rosebrand-900">Horario del salón</p>
        <p className="mt-0.5 text-[11px] text-slate-500">Lunes a Sábado · 4 bloques</p>
        <p className="mt-1 text-[11px] text-slate-400">Hoy: {getTodayISO()}</p>
      </div>
    </div>
  );

  function onSelectClientNew() {
    setActiveToken(null);
    setMobileMenuOpen(false);
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      {/* Ambient background orbs for glassmorphism depth */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-rosebrand-200/45 blur-3xl" />
        <div className="absolute right-0 top-1/4 h-96 w-96 rounded-full bg-rosebrand-100/60 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-pink-100/50 blur-3xl" />
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-64 md:flex-col md:border-r md:border-white/70 md:shadow-[4px_0_24px_rgba(157,23,77,0.05)]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[85vw] border-r border-white/70 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/70 bg-white/70 px-4 py-3 backdrop-blur-xl md:hidden">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-xl border border-white/80 bg-white/75 p-2 text-slate-600 shadow-sm backdrop-blur-md hover:bg-white"
            aria-label="Abrir menú lateral"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-sm font-bold text-slate-900">{SALON_NAME}</h1>
            <p className="text-[11px] text-slate-500">
              {mode === 'admin' ? 'Panel Administrador' : 'Vista Clienta'}
            </p>
          </div>
        </div>

        <div className="flex rounded-xl border border-white/70 bg-rosebrand-50/60 p-1 backdrop-blur-sm">
          <button
            onClick={() => handleSelectMode('client')}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              mode === 'client' ? 'bg-white/90 text-rosebrand-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            Clienta
          </button>
          <button
            onClick={() => handleSelectMode('admin')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              mode === 'admin' ? 'bg-white/90 text-rosebrand-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Admin
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="md:pl-64">
        <main className="px-4 py-5 pb-24 md:px-8 md:py-7 md:pb-8">
          {mode === 'client' ? (
            <ClientView
              appointments={data.appointments}
              settings={data.settings}
              activeToken={activeToken}
              onSelectToken={setActiveToken}
              onRefresh={refresh}
            />
          ) : (
            <AdminAuthGate>
              <AdminPanel
                appointments={data.appointments}
                conversations={data.conversations}
                settings={data.settings}
                tab={adminTab}
                onTabChange={setAdminTab}
                onRefresh={refresh}
              />
            </AdminAuthGate>
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav Bar for Admin */}
      {mode === 'admin' && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/70 bg-white/75 backdrop-blur-xl safe-bottom md:hidden">
          <div className="grid grid-cols-5 gap-1 px-1 pt-1.5">
            {adminTabs.map((t) => {
              const Icon = t.icon;
              const active = adminTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => handleSelectAdminTab(t.id)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
                    active ? 'text-rosebrand-700' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <div className="relative">
                    <Icon className="h-4 w-4" />
                    {typeof t.count === 'number' && t.count > 0 && (
                      <span className="absolute -right-2.5 -top-1.5 rounded-full bg-rosebrand-700 px-1 text-[9px] font-bold text-white">
                        {t.count}
                      </span>
                    )}
                  </div>
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
