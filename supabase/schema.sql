-- =====================================================================
-- Plataforma de Citas - Salón de Uñas (Supabase / PostgreSQL)
-- Ejecutar completo en el SQL Editor de Supabase
-- =====================================================================

create extension if not exists "pgcrypto";

-- 1. Configuración general del salón
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  salon_name text not null default '[Nombre del Salón]',
  currency_symbol text not null default 'L.',
  bank_accounts jsonb not null default '[
    {"bank": "[Banco 1]", "account": "[Número de cuenta]", "holder": "[Titular]", "type": "Ahorros"}
  ]'::jsonb,
  deposit_note text not null default 'El anticipo reserva tu espacio y se descuenta del total el día de la cita.',
  updated_at timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

-- 2. Catálogo base de servicios
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (category in ('manos', 'pies', 'combo', 'retiro', 'extra')),
  description text,
  base_price numeric(10,2),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.services (name, category, description, base_price) values
  ('Manicure / Acrílicas o Gel (Manos)', 'manos', 'Diseño según largo y decoración', null),
  ('Pedicure / Gel (Pies)', 'pies', 'Limpieza y esmaltado en gel', null),
  ('Servicio completo (Manos y Pies)', 'combo', 'Combo completo con variantes a cotizar', null),
  ('Retiro de uñas anteriores', 'retiro', 'Remoción segura de acrílico o gel previo', null)
on conflict do nothing;

-- 3. Citas con máquina de estados estricta
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  access_token text not null unique default encode(gen_random_bytes(16), 'hex'),
  client_name text not null,
  client_phone text not null,
  appointment_date date not null,
  time_slot text not null check (time_slot in ('08:00', '12:00', '14:00', '17:00')),
  selected_services jsonb not null default '[]'::jsonb,
  needs_removal boolean not null default false,
  design_notes text,
  reference_image_url text,
  status text not null default 'SOLICITUD_RECIBIDA' check (status in (
    'SOLICITUD_RECIBIDA',
    'COTIZACION_ENVIADA',
    'COMPROBANTE_EN_VALIDACION',
    'CONFIRMADA',
    'COMPLETADA',
    'RECHAZADA'
  )),
  quote_total numeric(10,2),
  deposit_amount numeric(10,2),
  admin_note text,
  receipt_image_url text,
  receipt_uploaded_at timestamptz,
  quoted_at timestamptz,
  approved_at timestamptz,
  reminded_at timestamptz,
  completed_at timestamptz,
  feedback text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Solo Lunes (1) a Sábado (6)
  constraint chk_mon_to_sat check (extract(isodow from appointment_date) between 1 and 6)
);

-- Evita doble reserva en el mismo día y bloque mientras la cita esté activa
create unique index if not exists idx_unique_active_slot
  on public.appointments (appointment_date, time_slot)
  where status in ('SOLICITUD_RECIBIDA', 'COTIZACION_ENVIADA', 'COMPROBANTE_EN_VALIDACION', 'CONFIRMADA');

create index if not exists idx_appointments_status on public.appointments (status, appointment_date);
create index if not exists idx_appointments_date on public.appointments (appointment_date);

-- 4. Conversaciones y mensajes unificados (Chatbot WhatsApp)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  client_phone text not null unique,
  client_name text,
  last_message_preview text,
  last_message_at timestamptz not null default now(),
  unread_count int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  sender text not null check (sender in ('client', 'bot', 'admin')),
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation on public.messages (conversation_id, created_at);

-- Trigger updated_at
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_appointments_updated_at on public.appointments;
create trigger trg_appointments_updated_at
  before update on public.appointments
  for each row execute function public.handle_updated_at();

-- =====================================================================
-- Row Level Security (RLS)
-- =====================================================================
alter table public.settings enable row level security;
alter table public.services enable row level security;
alter table public.appointments enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Catálogo visible públicamente
create policy "services_public_read" on public.services for select using (active = true);

-- Admin autenticado tiene acceso total
create policy "admin_settings_all" on public.settings for all to authenticated using (true) with check (true);
create policy "admin_services_all" on public.services for all to authenticated using (true) with check (true);
-- Nota: la tabla appointments NO tiene políticas para el rol anon.
-- Las clientas leen su cita y suben su comprobante vía /api/appointment-by-token (service_role + access_token).
create policy "admin_appointments_all" on public.appointments for all to authenticated using (true) with check (true);
create policy "admin_conversations_all" on public.conversations for all to authenticated using (true) with check (true);
create policy "admin_messages_all" on public.messages for all to authenticated using (true) with check (true);

-- Bucket de Storage para comprobantes y fotos de referencia (sin acceso directo para anon)
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy "admin_receipts_storage_all" on storage.objects
  for all to authenticated
  using (bucket_id = 'receipts')
  with check (bucket_id = 'receipts');

-- =====================================================================
-- Realtime para actualizar la barra de estado en vivo
-- =====================================================================
alter publication supabase_realtime add table public.appointments;
alter publication supabase_realtime add table public.messages;
