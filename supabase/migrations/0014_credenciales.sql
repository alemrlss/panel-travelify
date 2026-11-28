-- Accesos de cada cliente (2026-11-28): web, hosting, redes, GHL, etc.
-- La contraseña NUNCA se guarda en claro: la cifra el servidor con AES-256-GCM
-- (lib/cifrado.ts, clave en CREDENCIALES_KEY) antes de insertarla. Sin esa
-- clave, lo que hay en password_cifrada no se puede leer.

create table public.cliente_credenciales (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  servicio text not null check (length(trim(servicio)) > 0),
  url text,
  usuario text,
  password_cifrada text,
  notas text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index cliente_credenciales_cliente_idx on public.cliente_credenciales (cliente_id, servicio);

alter table public.cliente_credenciales enable row level security;

create policy "cliente_credenciales: administrador acceso total"
  on public.cliente_credenciales for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
