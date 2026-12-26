import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { SALON_NAME } from './lib/config';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { fetchAllData } from './lib/store';
import ClientView from './components/ClientView';
import AdminPanel from './components/AdminPanel';
import AdminAuthGate from './components/AdminAuthGate';

export default function App() {
  const [mode, setMode] = useState(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'client'
  );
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

  return (
    <div className="min-h-screen bg-cream">
      <header className="sticky top-0 z-20 border-b border-rosebrand-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rosebrand-700 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900">{SALON_NAME}</h1>
              <p className="text-[11px] text-slate-500">
                {isSupabaseConfigured ? 'Conectado a Supabase' : 'Modo demo local (sin .env)'}
              </p>
            </div>
          </div>

          <div className="flex rounded-xl bg-slate-100 p-1">
            <button
              onClick={() => setMode('client')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'client' ? 'bg-white text-rosebrand-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Clienta
            </button>
            <button
              onClick={() => setMode('admin')}
              className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'admin' ? 'bg-white text-rosebrand-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" /> Admin
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 py-5 safe-bottom">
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
              onRefresh={refresh}
            />
          </AdminAuthGate>
        )}
      </main>
    </div>
  );
}
