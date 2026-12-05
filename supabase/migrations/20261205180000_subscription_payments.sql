-- Fidigo: manual subscription billing and payment tracking.
-- Apply after 20261205170000_super_admin_merchant_workspace.sql.
-- Payments are recorded by a Super Admin; no gateway or automatic suspension is included.

begin;

create table if not exists public.subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  offer_id uuid not null references public.subscription_offers(id) on delete restrict,
  offer_name text not null,
  billing_interval text not null check (billing_interval in ('monthly', 'annual')),
  period_start date not null,
  period_end date not null,
  due_date date not null,
  subtotal numeric(12,3) not null check (subtotal >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  total_amount numeric(12,3) not null check (total_amount >= 0),
  currency text not null default 'TND' check (currency = 'TND'),
  status text not null default 'pending' check (status in ('pending', 'partial', 'paid', 'cancelled')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_invoice_period_check check (period_end > period_start),
  constraint subscription_invoice_discount_total_check check (total_amount <= subtotal)
);

create unique index if not exists subscription_invoices_period_unique_idx
  on public.subscription_invoices (tenant_id, period_start, period_end)
  where status <> 'cancelled';
create index if not exists subscription_invoices_tenant_due_idx
  on public.subscription_invoices (tenant_id, due_date desc, created_at desc);

create table if not exists public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.subscription_invoices(id) on delete restrict,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  amount numeric(12,3) not null check (amount > 0),
  currency text not null default 'TND' check (currency = 'TND'),
  payment_method text not null check (payment_method in ('cash', 'bank_transfer')),
  reference text,
  note text,
  received_at timestamptz not null default now(),
  recorded_by uuid references auth.users(id) on delete set null,
  status text not null default 'confirmed' check (status in ('confirmed', 'voided')),
  created_at timestamptz not null default now(),
  constraint subscription_payment_reference_length check (reference is null or char_length(reference) <= 160),
  constraint subscription_payment_note_length check (note is null or char_length(note) <= 1000)
);
create index if not exists subscription_payments_invoice_idx
  on public.subscription_payments (invoice_id, received_at desc);
create index if not exists subscription_payments_tenant_idx
  on public.subscription_payments (tenant_id, received_at desc);

alter table public.subscription_invoices enable row level security;
alter table public.subscription_payments enable row level security;
revoke all on public.subscription_invoices from anon, authenticated;
revoke all on public.subscription_payments from anon, authenticated;
create policy "Platform admins read subscription invoices" on public.subscription_invoices
  for select to authenticated using (public.is_platform_admin());
create policy "Platform admins read subscription payments" on public.subscription_payments
  for select to authenticated using (public.is_platform_admin());
grant select on public.subscription_invoices, public.subscription_payments to authenticated;

create or replace function public.admin_create_subscription_invoice(
  p_tenant_id uuid,
  p_period_start date,
  p_period_end date,
  p_due_date date
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_offer_id uuid;
  v_offer_name text;
  v_interval text;
  v_subtotal numeric(12,3);
  v_discount numeric(5,2);
  v_total numeric(12,3);
  v_invoice_id uuid;
begin
  if v_actor is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_tenant_id is null or p_period_start is null or p_period_end is null or p_due_date is null
     or p_period_end <= p_period_start or p_due_date < p_period_start then
    raise exception 'Invalid invoice period or due date' using errcode = '22023';
  end if;

  select offer.id, offer.name, subscription.billing_interval,
         case when subscription.billing_interval = 'annual' then offer.annual_price else offer.monthly_price end,
         case when subscription.billing_interval = 'annual' then offer.annual_discount_percent else offer.monthly_discount_percent end
    into v_offer_id, v_offer_name, v_interval, v_subtotal, v_discount
    from public.tenant_subscriptions subscription
    join public.subscription_offers offer on offer.id = subscription.offer_id
   where subscription.tenant_id = p_tenant_id
     and subscription.status = 'active'
     and offer.is_active = true
   for update of subscription;

  if not found then
    raise exception 'No active subscription or offer found for this merchant' using errcode = 'P0002';
  end if;

  v_total := round(v_subtotal * (1 - v_discount / 100), 3);

  insert into public.subscription_invoices (
    tenant_id, offer_id, offer_name, billing_interval, period_start, period_end,
    due_date, subtotal, discount_percent, total_amount, status, created_by
  ) values (
    p_tenant_id, v_offer_id, v_offer_name, v_interval, p_period_start, p_period_end,
    p_due_date, v_subtotal, v_discount, v_total,
    case when v_total = 0 then 'paid' else 'pending' end, v_actor
  )
  returning id into v_invoice_id;

  insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
  values (v_actor, 'subscription_invoice.created', 'subscription_invoice', v_invoice_id::text,
    jsonb_build_object('tenant_id', p_tenant_id, 'offer_id', v_offer_id, 'total_amount', v_total,
      'currency', 'TND', 'period_start', p_period_start, 'period_end', p_period_end));

  return v_invoice_id;
exception
  when unique_violation then
    raise exception 'An invoice already exists for this merchant and period' using errcode = '23505';
end;
$$;

create or replace function public.admin_record_subscription_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_reference text default null,
  p_note text default null,
  p_received_at timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_invoice public.subscription_invoices%rowtype;
  v_paid numeric(12,3);
  v_payment_id uuid;
begin
  if v_actor is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_invoice_id is null or p_amount is null or p_amount <= 0 or p_amount > 100000000
     or p_payment_method is null or p_payment_method not in ('cash', 'bank_transfer')
     or p_received_at is null
     or char_length(coalesce(p_reference, '')) > 160
     or char_length(coalesce(p_note, '')) > 1000 then
    raise exception 'Invalid payment details' using errcode = '22023';
  end if;

  select * into v_invoice
    from public.subscription_invoices
   where id = p_invoice_id
   for update;
  if not found then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;
  if v_invoice.status = 'cancelled' then
    raise exception 'A cancelled invoice cannot receive payments' using errcode = '22023';
  end if;

  select coalesce(sum(payment.amount), 0)
    into v_paid
    from public.subscription_payments payment
   where payment.invoice_id = p_invoice_id
     and payment.status = 'confirmed';

  if round(v_paid + p_amount, 3) > v_invoice.total_amount then
    raise exception 'Payment exceeds the remaining invoice balance' using errcode = '22023';
  end if;

  insert into public.subscription_payments (
    invoice_id, tenant_id, amount, payment_method, reference, note, received_at, recorded_by
  ) values (
    p_invoice_id, v_invoice.tenant_id, round(p_amount, 3), p_payment_method,
    nullif(trim(coalesce(p_reference, '')), ''), nullif(trim(coalesce(p_note, '')), ''),
    p_received_at, v_actor
  )
  returning id into v_payment_id;

  v_paid := v_paid + round(p_amount, 3);
  update public.subscription_invoices
     set status = case when v_paid >= total_amount then 'paid' else 'partial' end,
         updated_at = now()
   where id = p_invoice_id;

  insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
  values (v_actor, 'subscription_payment.recorded', 'subscription_payment', v_payment_id::text,
    jsonb_build_object('invoice_id', p_invoice_id, 'tenant_id', v_invoice.tenant_id,
      'amount', round(p_amount, 3), 'currency', 'TND', 'method', p_payment_method));

  return v_payment_id;
end;
$$;

create or replace function public.admin_void_subscription_payment(p_payment_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_payment public.subscription_payments%rowtype;
  v_paid numeric(12,3);
begin
  if v_actor is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_payment_id is null or p_reason is null or char_length(trim(p_reason)) not between 3 and 500 then
    raise exception 'A reason is required to void a payment' using errcode = '22023';
  end if;

  select * into v_payment from public.subscription_payments where id = p_payment_id for update;
  if not found then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if v_payment.status = 'voided' then raise exception 'Payment is already voided' using errcode = '22023'; end if;

  -- Serialize voiding with payment recording on the parent invoice.
  perform 1 from public.subscription_invoices where id = v_payment.invoice_id for update;
  update public.subscription_payments set status = 'voided' where id = p_payment_id;

  select coalesce(sum(payment.amount), 0) into v_paid
    from public.subscription_payments payment
   where payment.invoice_id = v_payment.invoice_id and payment.status = 'confirmed';

  update public.subscription_invoices
     set status = case when status = 'cancelled' then 'cancelled'
                       when v_paid >= total_amount then 'paid'
                       when v_paid > 0 then 'partial'
                       else 'pending' end,
         updated_at = now()
   where id = v_payment.invoice_id;

  insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
  values (v_actor, 'subscription_payment.voided', 'subscription_payment', p_payment_id::text,
    jsonb_build_object('invoice_id', v_payment.invoice_id, 'tenant_id', v_payment.tenant_id, 'reason', trim(p_reason)));
end;
$$;

revoke all on function public.admin_create_subscription_invoice(uuid, date, date, date) from public, anon;
revoke all on function public.admin_record_subscription_payment(uuid, numeric, text, text, text, timestamptz) from public, anon;
revoke all on function public.admin_void_subscription_payment(uuid, text) from public, anon;
grant execute on function public.admin_create_subscription_invoice(uuid, date, date, date) to authenticated;
grant execute on function public.admin_record_subscription_payment(uuid, numeric, text, text, text, timestamptz) to authenticated;
grant execute on function public.admin_void_subscription_payment(uuid, text) to authenticated;

commit;
