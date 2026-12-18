-- Bora: schema inicial
-- Valores monetários em centavos (inteiro) para evitar erro de arredondamento.

create extension if not exists pgcrypto;

-- ============================================================
-- Perfis de organizador (1:1 com auth.users)
-- ============================================================
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- Eventos
-- ============================================================
create type public.event_status as enum ('draft', 'published', 'canceled');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 80),
  title text not null check (length(title) between 3 and 120),
  description text not null default '' check (length(description) <= 5000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  venue_name text not null check (length(venue_name) between 2 and 120),
  venue_address text not null check (length(venue_address) between 5 and 250),
  city text not null check (length(city) between 2 and 80),
  image_path text,
  status public.event_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);

create index events_organizer_idx on public.events (organizer_id);

-- ============================================================
-- Tipos de ingresso
-- allows_half_price: reservado para meia-entrada (Lei 12.933/2013), fase futura.
-- ============================================================
create table public.ticket_types (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (length(name) between 2 and 80),
  description text not null default '' check (length(description) <= 500),
  price_cents integer not null check (price_cents = 0 or price_cents >= 100),
  quantity integer not null check (quantity between 1 and 100000),
  sold integer not null default 0 check (sold >= 0),
  max_per_order integer not null default 10 check (max_per_order between 1 and 50),
  allows_half_price boolean not null default false,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (sold <= quantity)
);

create index ticket_types_event_idx on public.ticket_types (event_id);

-- ============================================================
-- Pedidos, itens e ingressos (preenchidos só pelo servidor, com service role)
-- ============================================================
create type public.order_status as enum ('pending', 'paid', 'canceled', 'expired', 'refunded');
create type public.ticket_category as enum ('full', 'half');
create type public.ticket_status as enum ('valid', 'used', 'canceled');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete restrict,
  buyer_name text not null,
  buyer_email text not null,
  buyer_cpf text not null check (buyer_cpf ~ '^[0-9]{11}$'),
  status public.order_status not null default 'pending',
  subtotal_cents integer not null check (subtotal_cents >= 0),
  fee_cents integer not null check (fee_cents >= 0),
  total_cents integer not null check (total_cents = subtotal_cents + fee_cents),
  payment_provider text,
  payment_id text,
  payment_method text,
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index orders_event_idx on public.orders (event_id);
create unique index orders_payment_idx on public.orders (payment_provider, payment_id) where payment_id is not null;

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  ticket_type_id uuid not null references public.ticket_types (id) on delete restrict,
  category public.ticket_category not null default 'full',
  quantity integer not null check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0)
);

create index order_items_order_idx on public.order_items (order_id);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default encode(gen_random_bytes(16), 'hex'),
  order_id uuid not null references public.orders (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete restrict,
  ticket_type_id uuid not null references public.ticket_types (id) on delete restrict,
  category public.ticket_category not null default 'full',
  holder_name text not null,
  status public.ticket_status not null default 'valid',
  checked_in_at timestamptz,
  checked_in_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create index tickets_event_idx on public.tickets (event_id);
create index tickets_order_idx on public.tickets (order_id);

-- ============================================================
-- updated_at automático
-- ============================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();

-- Impede o organizador de mexer em colunas controladas pelo sistema.
create or replace function public.protect_ticket_type_sold()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.role() <> 'service_role' and new.sold is distinct from old.sold then
    raise exception 'sold é controlado pelo sistema';
  end if;
  if new.quantity < old.sold then
    raise exception 'quantidade não pode ser menor que o total já vendido (%)', old.sold;
  end if;
  return new;
end;
$$;

create trigger ticket_types_protect before update on public.ticket_types
  for each row execute function public.protect_ticket_type_sold();

create or replace function public.protect_ticket_type_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.role() <> 'service_role' then
    new.sold := 0;
  end if;
  return new;
end;
$$;

create trigger ticket_types_protect_insert before insert on public.ticket_types
  for each row execute function public.protect_ticket_type_insert();

-- Evento só pode ser publicado com ao menos um tipo de ingresso ativo.
create or replace function public.check_event_publish()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'published' and (old.status is distinct from 'published') then
    if not exists (
      select 1 from public.ticket_types t where t.event_id = new.id and t.is_active
    ) then
      raise exception 'Cadastre ao menos um tipo de ingresso antes de publicar';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end;
$$;

create trigger events_check_publish before update on public.events
  for each row execute function public.check_event_publish();

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.ticket_types enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.tickets enable row level security;

-- Helper: o usuário logado é dono do evento?
create or replace function public.is_event_owner(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event_id and e.organizer_id = (select auth.uid())
  );
$$;

-- profiles
create policy "perfil: dono lê" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "perfil: dono atualiza" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- events
create policy "eventos: público lê publicados" on public.events
  for select to anon, authenticated using (status = 'published');
create policy "eventos: dono lê" on public.events
  for select to authenticated using (organizer_id = (select auth.uid()));
create policy "eventos: dono cria" on public.events
  for insert to authenticated with check (organizer_id = (select auth.uid()));
create policy "eventos: dono atualiza" on public.events
  for update to authenticated
  using (organizer_id = (select auth.uid()))
  with check (organizer_id = (select auth.uid()));
create policy "eventos: dono apaga rascunho" on public.events
  for delete to authenticated using (organizer_id = (select auth.uid()) and status = 'draft');

-- ticket_types
create policy "ingressos: público lê de eventos publicados" on public.ticket_types
  for select to anon, authenticated using (
    is_active and exists (
      select 1 from public.events e where e.id = event_id and e.status = 'published'
    )
  );
create policy "ingressos: dono lê" on public.ticket_types
  for select to authenticated using (public.is_event_owner(event_id));
create policy "ingressos: dono cria" on public.ticket_types
  for insert to authenticated with check (public.is_event_owner(event_id));
create policy "ingressos: dono atualiza" on public.ticket_types
  for update to authenticated
  using (public.is_event_owner(event_id))
  with check (public.is_event_owner(event_id));
create policy "ingressos: dono apaga sem vendas" on public.ticket_types
  for delete to authenticated using (public.is_event_owner(event_id) and sold = 0);

-- orders / order_items / tickets: organizador só lê. Escrita só via service role (servidor).
create policy "pedidos: dono do evento lê" on public.orders
  for select to authenticated using (public.is_event_owner(event_id));
create policy "itens: dono do evento lê" on public.order_items
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and public.is_event_owner(o.event_id))
  );
create policy "ingressos emitidos: dono do evento lê" on public.tickets
  for select to authenticated using (public.is_event_owner(event_id));

-- ============================================================
-- Storage: imagens de evento (leitura pública, escrita na pasta do próprio usuário)
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-images', 'event-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "imagens: dono envia" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'event-images' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "imagens: dono atualiza" on storage.objects
  for update to authenticated using (
    bucket_id = 'event-images' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "imagens: dono apaga" on storage.objects
  for delete to authenticated using (
    bucket_id = 'event-images' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
