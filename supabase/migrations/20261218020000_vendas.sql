-- Etapa 2: vendas, reserva de estoque, emissão de ingressos e conta Mercado Pago do organizador.

-- ============================================================
-- Conta Mercado Pago do organizador (tokens criptografados pela aplicação).
-- Sem policies: nenhum acesso pelo navegador, só pelo servidor (service role).
-- ============================================================
create table public.payment_accounts (
  organizer_id uuid primary key references public.profiles (id) on delete cascade,
  provider text not null default 'mercadopago' check (provider = 'mercadopago'),
  provider_user_id text not null,
  access_token_enc text not null,
  refresh_token_enc text,
  public_key text,
  live_mode boolean not null default false,
  token_expires_at timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.payment_accounts enable row level security;

create trigger payment_accounts_updated_at before update on public.payment_accounts
  for each row execute function public.set_updated_at();

-- ============================================================
-- Pedidos: token de acesso do comprador e dados do pagamento
-- ============================================================
alter table public.orders
  add column access_token text not null default encode(gen_random_bytes(24), 'hex'),
  add column provider_preference_id text,
  add column checkout_url text,
  add column paid_amount_cents integer,
  add column email_sent_at timestamptz,
  add column needs_refund boolean not null default false;

create index orders_pending_idx on public.orders (event_id, expires_at) where status = 'pending';

-- ============================================================
-- Libera estoque de pedidos pendentes vencidos de um evento (ou de todos).
-- ============================================================
create or replace function public.release_expired_orders(p_event_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_count integer := 0;
begin
  for v_order in
    select id from public.orders
    where status = 'pending' and expires_at < now()
      and (p_event_id is null or event_id = p_event_id)
    for update skip locked
  loop
    update public.ticket_types t
       set sold = t.sold - i.quantity
      from public.order_items i
     where i.order_id = v_order.id and t.id = i.ticket_type_id;
    update public.orders set status = 'expired' where id = v_order.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- ============================================================
-- Emite os ingressos de um pedido pago (idempotente).
-- ============================================================
create or replace function public.issue_tickets(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_count integer;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.status <> 'paid' then
    raise exception 'pedido % não está pago', p_order_id;
  end if;
  if exists (select 1 from public.tickets where order_id = p_order_id) then
    return 0;
  end if;
  insert into public.tickets (order_id, event_id, ticket_type_id, category, holder_name)
  select v_order.id, v_order.event_id, i.ticket_type_id, i.category, v_order.buyer_name
    from public.order_items i
    cross join lateral generate_series(1, i.quantity)
   where i.order_id = v_order.id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ============================================================
-- Cria pedido reservando estoque de forma atômica.
-- p_items: [{"ticket_type_id": "...", "quantity": 2}, ...]
-- Taxa: round(preço * bps / 10000) por ingresso pago (igual a src/lib/fees.ts).
-- ============================================================
create or replace function public.create_order(
  p_event_id uuid,
  p_items jsonb,
  p_buyer_name text,
  p_buyer_email text,
  p_buyer_cpf text,
  p_fee_bps integer,
  p_ttl_minutes integer default 30
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_item jsonb;
  v_tt public.ticket_types;
  v_qty integer;
  v_subtotal integer := 0;
  v_fee integer := 0;
  v_order_id uuid;
  v_total_qty integer := 0;
begin
  if p_fee_bps < 0 or p_fee_bps > 3000 then
    raise exception 'taxa inválida';
  end if;

  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null or v_event.status <> 'published' then
    raise exception 'EVENTO_INDISPONIVEL';
  end if;
  if coalesce(v_event.ends_at, v_event.starts_at + interval '6 hours') < now() then
    raise exception 'EVENTO_ENCERRADO';
  end if;

  perform public.release_expired_orders(p_event_id);

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'SEM_ITENS';
  end if;

  insert into public.orders (event_id, buyer_name, buyer_email, buyer_cpf, subtotal_cents, fee_cents, total_cents, expires_at)
  values (p_event_id, p_buyer_name, lower(p_buyer_email), p_buyer_cpf, 0, 0, 0, now() + make_interval(mins => p_ttl_minutes))
  returning id into v_order_id;

  -- Ordena por id para travar linhas sempre na mesma ordem (evita deadlock).
  for v_item in
    select value from jsonb_array_elements(p_items) order by value ->> 'ticket_type_id'
  loop
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty < 1 then
      raise exception 'QUANTIDADE_INVALIDA';
    end if;

    select * into v_tt from public.ticket_types
     where id = (v_item ->> 'ticket_type_id')::uuid and event_id = p_event_id
     for update;
    if v_tt.id is null or not v_tt.is_active then
      raise exception 'INGRESSO_INDISPONIVEL';
    end if;
    if v_qty > v_tt.max_per_order then
      raise exception 'LIMITE_POR_PEDIDO:%', v_tt.name;
    end if;
    if v_tt.sold + v_qty > v_tt.quantity then
      raise exception 'ESGOTADO:%', v_tt.name;
    end if;

    update public.ticket_types set sold = sold + v_qty where id = v_tt.id;
    insert into public.order_items (order_id, ticket_type_id, category, quantity, unit_price_cents)
    values (v_order_id, v_tt.id, 'full', v_qty, v_tt.price_cents);

    v_subtotal := v_subtotal + v_tt.price_cents * v_qty;
    if v_tt.price_cents > 0 then
      v_fee := v_fee + round(v_tt.price_cents * p_fee_bps / 10000.0)::integer * v_qty;
    end if;
    v_total_qty := v_total_qty + v_qty;
  end loop;

  if v_total_qty > 50 then
    raise exception 'QUANTIDADE_INVALIDA';
  end if;

  update public.orders
     set subtotal_cents = v_subtotal, fee_cents = v_fee, total_cents = v_subtotal + v_fee
   where id = v_order_id;

  -- Pedido gratuito: confirma e emite na hora.
  if v_subtotal = 0 then
    update public.orders set status = 'paid', paid_at = now(), paid_amount_cents = 0, expires_at = null
     where id = v_order_id;
    perform public.issue_tickets(v_order_id);
  end if;

  return v_order_id;
end;
$$;

-- ============================================================
-- Confirma pagamento aprovado. Se o pedido já tinha expirado, tenta reservar de novo;
-- sem estoque, marca para reembolso. Retorna: 'paid' | 'already_paid' | 'needs_refund' | 'ignored'.
-- ============================================================
create or replace function public.confirm_order_payment(
  p_order_id uuid,
  p_payment_id text,
  p_method text,
  p_amount_cents integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_ok boolean := true;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    return 'ignored';
  end if;
  if v_order.status = 'paid' then
    return 'already_paid';
  end if;
  if p_amount_cents <> v_order.total_cents then
    raise exception 'valor pago (%) diferente do pedido (%)', p_amount_cents, v_order.total_cents;
  end if;

  if v_order.status in ('expired', 'canceled') then
    -- Reserva de novo, se ainda houver estoque.
    if exists (
      select 1 from public.order_items i join public.ticket_types t on t.id = i.ticket_type_id
       where i.order_id = p_order_id and t.sold + i.quantity > t.quantity
    ) then
      v_ok := false;
    else
      update public.ticket_types t set sold = t.sold + i.quantity
        from public.order_items i where i.order_id = p_order_id and t.id = i.ticket_type_id;
    end if;
  end if;

  if not v_ok then
    update public.orders
       set needs_refund = true, payment_provider = 'mercadopago', payment_id = p_payment_id,
           payment_method = p_method, paid_amount_cents = p_amount_cents
     where id = p_order_id;
    return 'needs_refund';
  end if;

  update public.orders
     set status = 'paid', paid_at = now(), payment_provider = 'mercadopago', payment_id = p_payment_id,
         payment_method = p_method, paid_amount_cents = p_amount_cents, expires_at = null
   where id = p_order_id;
  perform public.issue_tickets(p_order_id);
  return 'paid';
end;
$$;

-- ============================================================
-- Cancela pedido pendente (pagamento recusado/cancelado) e devolve o estoque.
-- ============================================================
create or replace function public.cancel_pending_order(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.orders where id = p_order_id and status = 'pending' for update;
  if not found then
    return false;
  end if;
  update public.ticket_types t set sold = t.sold - i.quantity
    from public.order_items i where i.order_id = p_order_id and t.id = i.ticket_type_id;
  update public.orders set status = 'canceled' where id = p_order_id;
  return true;
end;
$$;

-- Só o servidor (service role) pode chamar estas funções.
revoke all on function public.release_expired_orders(uuid) from public, anon, authenticated;
revoke all on function public.issue_tickets(uuid) from public, anon, authenticated;
revoke all on function public.create_order(uuid, jsonb, text, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.confirm_order_payment(uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.cancel_pending_order(uuid) from public, anon, authenticated;
grant execute on function public.release_expired_orders(uuid) to service_role;
grant execute on function public.issue_tickets(uuid) to service_role;
grant execute on function public.create_order(uuid, jsonb, text, text, text, integer, integer) to service_role;
grant execute on function public.confirm_order_payment(uuid, text, text, integer) to service_role;
grant execute on function public.cancel_pending_order(uuid) to service_role;

-- O organizador não deve ver o CPF nem o token de acesso do comprador pelo navegador.
-- Expõe uma view enxuta para o painel (respeita RLS de orders via security_invoker).
create view public.event_buyers with (security_invoker = true) as
select o.id as order_id, o.event_id, o.buyer_name, o.buyer_email, o.status, o.total_cents, o.subtotal_cents,
       o.fee_cents, o.payment_method, o.paid_at, o.created_at,
       (select coalesce(sum(i.quantity), 0) from public.order_items i where i.order_id = o.id)::integer as tickets
  from public.orders o;
grant select on public.event_buyers to authenticated;

-- Organizador lê pedidos só nas colunas sem CPF e sem token de acesso do comprador.
revoke select on public.orders from authenticated, anon;
grant select (id, event_id, buyer_name, buyer_email, status, subtotal_cents, fee_cents, total_cents,
              payment_method, paid_at, created_at) on public.orders to authenticated;
