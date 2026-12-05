-- Fidigo: contract price snapshots, subscription history and commercial event trail.
-- Apply after 20261205220000_merchant_contact_phone.sql.
-- This migration does not rewrite existing invoices or payments.

begin;

-- A cancelled invoice still reserves its period. Re-creating it silently would
-- hide a previous cancellation and could double-bill a merchant.
do $$
begin
  if exists (
    select 1 from public.subscription_invoices
     group by tenant_id, period_start, period_end
    having count(*) > 1
  ) then
    raise exception 'Duplicate invoice periods exist, including cancelled invoices. Reconcile them manually before applying commercial hardening.';
  end if;
  if exists (
    select 1
      from public.subscription_invoices first_invoice
      join public.subscription_invoices second_invoice
        on second_invoice.tenant_id = first_invoice.tenant_id
       and second_invoice.id > first_invoice.id
       and daterange(second_invoice.period_start, second_invoice.period_end, '[]')
           && daterange(first_invoice.period_start, first_invoice.period_end, '[]')
  ) then
    raise exception 'Overlapping invoice periods exist for at least one merchant. Reconcile invoice periods manually before applying commercial hardening.';
  end if;
end;
$$;
drop index if exists public.subscription_invoices_period_unique_idx;
create unique index subscription_invoices_period_unique_idx
  on public.subscription_invoices (tenant_id, period_start, period_end);

-- Preserve the original calendar anchor (e.g. the 31st) across short months.
alter table public.tenant_subscriptions
  add column if not exists billing_anchor_day smallint;
update public.tenant_subscriptions
   set billing_anchor_day = extract(day from starts_on)::smallint
 where billing_anchor_day is null;
alter table public.tenant_subscriptions
  alter column billing_anchor_day set default extract(day from current_date)::smallint,
  alter column billing_anchor_day set not null,
  add constraint tenant_subscriptions_billing_anchor_day_check
    check (billing_anchor_day between 1 and 31);

create or replace function public.subscription_period_end(
  p_period_start date,
  p_billing_interval text,
  p_anchor_day integer
)
returns date
language plpgsql
immutable
strict
set search_path = public, pg_temp
as $$
declare
  v_target_month date;
  v_target_year integer;
  v_target_month_number integer;
  v_last_day integer;
  v_next_start date;
begin
  if p_billing_interval not in ('monthly', 'annual')
     or p_anchor_day not between 1 and 31 then
    raise exception 'Invalid billing interval or anchor day' using errcode = '22023';
  end if;
  if p_billing_interval = 'monthly' then
    v_target_month := (date_trunc('month', p_period_start::timestamp) + interval '1 month')::date;
    v_target_year := extract(year from v_target_month)::integer;
    v_target_month_number := extract(month from v_target_month)::integer;
  else
    v_target_year := extract(year from p_period_start)::integer + 1;
    v_target_month_number := extract(month from p_period_start)::integer;
  end if;
  v_last_day := extract(day from (make_date(v_target_year, v_target_month_number, 1)
    + interval '1 month - 1 day'))::integer;
  v_next_start := make_date(v_target_year, v_target_month_number, least(p_anchor_day, v_last_day));
  return v_next_start - 1;
end;
$$;

-- Keep the original two-argument helper compatible while applying anchor-day rules.
create or replace function public.subscription_period_end(p_period_start date, p_billing_interval text)
returns date
language sql
immutable
strict
set search_path = public, pg_temp
as $$
  select public.subscription_period_end(p_period_start, p_billing_interval, extract(day from p_period_start)::integer);
$$;

-- Keep the agreed price stable even if the public offer catalogue changes later.
alter table public.tenant_subscriptions
  add column if not exists contract_offer_name text,
  add column if not exists contract_features text[],
  add column if not exists contract_amount numeric(12,3),
  add column if not exists contract_discount_percent numeric(5,2);

update public.tenant_subscriptions subscription
   set contract_offer_name = coalesce(subscription.contract_offer_name, offer.name),
       contract_features = coalesce(subscription.contract_features, offer.features),
       contract_amount = coalesce(subscription.contract_amount,
         case when subscription.billing_interval = 'annual' then offer.annual_price else offer.monthly_price end),
       contract_discount_percent = coalesce(subscription.contract_discount_percent,
         case when subscription.billing_interval = 'annual' then offer.annual_discount_percent else offer.monthly_discount_percent end)
  from public.subscription_offers offer
 where offer.id = subscription.offer_id
   and (subscription.contract_offer_name is null
     or subscription.contract_features is null
     or subscription.contract_amount is null
     or subscription.contract_discount_percent is null);

alter table public.tenant_subscriptions
  alter column contract_offer_name set not null,
  alter column contract_features set not null,
  alter column contract_amount set not null,
  alter column contract_discount_percent set not null;

alter table public.tenant_subscriptions
  add constraint tenant_subscriptions_contract_amount_check
    check (contract_amount is null or contract_amount >= 0),
  add constraint tenant_subscriptions_contract_discount_check
    check (contract_discount_percent is null or contract_discount_percent between 0 and 100);

create table if not exists public.tenant_subscription_history (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  event_type text not null check (event_type in ('assigned','changed','corrected')),
  previous_snapshot jsonb,
  new_snapshot jsonb not null,
  reason text,
  actor_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists tenant_subscription_history_tenant_idx
  on public.tenant_subscription_history (tenant_id, created_at desc);

alter table public.tenant_subscription_history enable row level security;
revoke all on public.tenant_subscription_history from anon, authenticated;
create policy "Platform admins read subscription history"
  on public.tenant_subscription_history for select to authenticated
  using (public.is_platform_admin());
grant select on public.tenant_subscription_history to authenticated;

-- One unified timeline for successful operations and explicitly recorded failures.
create table if not exists public.commercial_operation_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete set null,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  outcome text not null check (outcome in ('ok','ko','review','system_error')),
  entity_type text,
  entity_id text,
  reason_code text,
  message text not null,
  details jsonb not null default '{}'::jsonb,
  correlation_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists commercial_operation_logs_tenant_created_idx
  on public.commercial_operation_logs (tenant_id, created_at desc);
create index if not exists commercial_operation_logs_outcome_created_idx
  on public.commercial_operation_logs (outcome, created_at desc);
create index if not exists commercial_operation_logs_correlation_idx
  on public.commercial_operation_logs (correlation_id)
  where correlation_id is not null;

alter table public.commercial_operation_logs enable row level security;
revoke all on public.commercial_operation_logs from anon, authenticated;
create policy "Platform admins read commercial operation logs"
  on public.commercial_operation_logs for select to authenticated
  using (public.is_platform_admin());
grant select on public.commercial_operation_logs to authenticated;

create or replace function public.admin_log_commercial_operation(
  p_tenant_id uuid,
  p_action text,
  p_outcome text,
  p_message text,
  p_reason_code text default null,
  p_entity_type text default null,
  p_entity_id text default null,
  p_details jsonb default '{}'::jsonb,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_action is null or char_length(trim(p_action)) not between 2 and 100
     or p_outcome not in ('ok','ko','review','system_error')
     or p_message is null or char_length(trim(p_message)) not between 2 and 1000
     or (p_reason_code is not null and char_length(p_reason_code) > 100)
     or (p_details is not null and pg_column_size(p_details) > 16384) then
    raise exception 'Invalid commercial operation log details' using errcode = '22023';
  end if;
  if p_tenant_id is not null and not exists (select 1 from public.tenants where id = p_tenant_id) then
    raise exception 'Merchant not found' using errcode = 'P0002';
  end if;

  insert into public.commercial_operation_logs (
    tenant_id, actor_user_id, action, outcome, entity_type, entity_id,
    reason_code, message, details, correlation_id
  ) values (
    p_tenant_id, auth.uid(), trim(p_action), p_outcome, p_entity_type, p_entity_id,
    nullif(trim(coalesce(p_reason_code,'')),''), trim(p_message),
    coalesce(p_details,'{}'::jsonb), p_correlation_id
  ) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.admin_log_commercial_operation(uuid,text,text,text,text,text,text,jsonb,uuid) from public, anon;
grant execute on function public.admin_log_commercial_operation(uuid,text,text,text,text,text,text,jsonb,uuid) to authenticated;


-- Deactivating a catalogue offer prevents new assignments only. Existing
-- contracts keep their rights and recurring billing until explicitly changed.
create or replace function public.tenant_has_feature(p_tenant_id uuid, p_feature_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(exists (
    select 1
      from public.tenant_subscriptions subscription
      join public.subscription_offers offer on offer.id = subscription.offer_id
      join public.tenants tenant on tenant.id = subscription.tenant_id
     where subscription.tenant_id = p_tenant_id
       and subscription.status = 'active'
       and subscription.starts_on <= (now() at time zone 'Africa/Tunis')::date
       and tenant.status = 'active'
       and p_feature_key = any(subscription.contract_features)
  ), false);
$$;

create or replace function public.merchant_get_feature_access()
returns text[]
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select subscription.contract_features
      from public.tenant_members membership
      join public.tenants tenant on tenant.id = membership.tenant_id
      join public.tenant_subscriptions subscription on subscription.tenant_id = tenant.id
      join public.subscription_offers offer on offer.id = subscription.offer_id
     where membership.user_id = auth.uid()
       and membership.status = 'active'
       and tenant.status = 'active'
       and subscription.status = 'active'
       and subscription.starts_on <= (now() at time zone 'Africa/Tunis')::date
     order by membership.created_at desc
     limit 1
  ), '{}'::text[]);
$$;
revoke all on function public.tenant_has_feature(uuid,text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
grant execute on function public.tenant_has_feature(uuid,text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;

-- Preserve payment cancellation evidence as first-class payment data.
alter table public.subscription_payments
  add column if not exists void_reason text,
  add column if not exists voided_at timestamptz,
  add column if not exists voided_by uuid references auth.users(id) on delete set null;
alter table public.subscription_payments
  add constraint subscription_payment_void_reason_length
    check (void_reason is null or char_length(void_reason) between 3 and 500);

-- Every persisted invoice/payment change gets a timeline entry, including
-- automatic jobs where auth.uid() is null.
create or replace function public.log_commercial_financial_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tenant_id uuid;
  v_action text;
  v_message text;
  v_entity_type text;
  v_entity_id text;
  v_details jsonb;
begin
  if tg_table_name = 'subscription_invoices' then
    v_tenant_id := coalesce(new.tenant_id, old.tenant_id);
    v_entity_type := 'invoice';
    v_entity_id := coalesce(new.id, old.id)::text;
    v_action := case when tg_op = 'INSERT' then 'invoice.created' else 'invoice.updated' end;
    v_message := case when tg_op = 'INSERT' then 'Facture créée' else 'Facture mise à jour' end;
    v_details := jsonb_build_object(
      'status', coalesce(new.status, old.status),
      'total_amount', coalesce(new.total_amount, old.total_amount),
      'period_start', coalesce(new.period_start, old.period_start),
      'period_end', coalesce(new.period_end, old.period_end),
      'due_date', coalesce(new.due_date, old.due_date),
      'generation_source', case when tg_op = 'INSERT' then new.generation_source else old.generation_source end
    );
  else
    v_tenant_id := coalesce(new.tenant_id, old.tenant_id);
    v_entity_type := 'payment';
    v_entity_id := coalesce(new.id, old.id)::text;
    v_action := case when tg_op = 'INSERT' then 'payment.recorded' else 'payment.updated' end;
    v_message := case when tg_op = 'INSERT' then 'Paiement enregistré'\n      when new.status = 'voided' then 'Paiement annulé : ' || coalesce(new.void_reason, 'motif non renseigné')\n      else 'Paiement modifié' end;
    v_details := jsonb_build_object(
      'invoice_id', coalesce(new.invoice_id, old.invoice_id),
      'amount', coalesce(new.amount, old.amount),
      'payment_method', coalesce(new.payment_method, old.payment_method),
      'status', coalesce(new.status, old.status),
      'received_at', coalesce(new.received_at, old.received_at)
    );
  end if;

  insert into public.commercial_operation_logs (
    tenant_id, actor_user_id, action, outcome, entity_type, entity_id, message, details
  ) values (
    v_tenant_id, auth.uid(), v_action, 'ok', v_entity_type, v_entity_id, v_message, v_details
  );
  return new;
end;
$$;

drop trigger if exists subscription_invoices_commercial_log on public.subscription_invoices;
create trigger subscription_invoices_commercial_log
  after insert or update on public.subscription_invoices
  for each row execute function public.log_commercial_financial_change();

drop trigger if exists subscription_payments_commercial_log on public.subscription_payments;
create trigger subscription_payments_commercial_log
  after insert or update on public.subscription_payments
  for each row execute function public.log_commercial_financial_change();

-- Invoice creation now uses the subscription's immutable contract snapshot.
create or replace function public.create_subscription_invoice_internal(
  p_tenant_id uuid,
  p_period_start date,
  p_period_end date,
  p_generation_source text,
  p_actor uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_offer_id uuid;
  v_offer_name text;
  v_interval text;
  v_subtotal numeric(12,3);
  v_discount numeric(5,2);
  v_total numeric(12,3);
  v_invoice_id uuid;
begin
  if p_tenant_id is null or p_period_start is null or p_period_end is null
     or p_period_end <= p_period_start
     or p_generation_source not in ('assignment', 'recurring') then
    raise exception 'Invalid automatic invoice parameters' using errcode = '22023';
  end if;

  select subscription.offer_id,
         coalesce(subscription.contract_offer_name, offer.name),
         subscription.billing_interval,
         coalesce(subscription.contract_amount,
           case when subscription.billing_interval = 'annual' then offer.annual_price else offer.monthly_price end),
         coalesce(subscription.contract_discount_percent,
           case when subscription.billing_interval = 'annual' then offer.annual_discount_percent else offer.monthly_discount_percent end)
    into v_offer_id, v_offer_name, v_interval, v_subtotal, v_discount
    from public.tenant_subscriptions subscription
    join public.subscription_offers offer on offer.id = subscription.offer_id
    join public.tenants tenant on tenant.id = subscription.tenant_id
   where subscription.tenant_id = p_tenant_id
     and subscription.status = 'active'
   for update of subscription;

  if not found then
    raise exception 'No active subscription, offer or merchant found' using errcode = 'P0002';
  end if;
  if v_subtotal is null or v_discount is null then
    raise exception 'Subscription contract price is missing' using errcode = '23514';
  end if;

  v_total := round(v_subtotal * (1 - v_discount / 100), 3);

  insert into public.subscription_invoices (
    tenant_id, offer_id, offer_name, billing_interval, period_start, period_end,
    due_date, subtotal, discount_percent, total_amount, status, created_by, generation_source
  ) values (
    p_tenant_id, v_offer_id, v_offer_name, v_interval, p_period_start, p_period_end,
    p_period_end + 15, v_subtotal, v_discount, v_total,
    case when v_total = 0 then 'paid' else 'pending' end,
    p_actor, p_generation_source
  )
  on conflict (tenant_id, period_start, period_end) where status <> 'cancelled'
  do nothing
  returning id into v_invoice_id;

  if v_invoice_id is null then
    select invoice.id into v_invoice_id
      from public.subscription_invoices invoice
     where invoice.tenant_id = p_tenant_id
       and invoice.period_start = p_period_start
       and invoice.period_end = p_period_end
       and invoice.status <> 'cancelled'
     limit 1;
    return v_invoice_id;
  end if;

  if p_actor is not null then
    insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
    values (p_actor, 'subscription_invoice.created', 'subscription_invoice', v_invoice_id::text,
      jsonb_build_object('tenant_id', p_tenant_id, 'offer_id', v_offer_id,
        'total_amount', v_total, 'currency', 'TND',
        'period_start', p_period_start, 'period_end', p_period_end,
        'generation_source', p_generation_source));
  end if;
  return v_invoice_id;
end;
$$;

-- Re-apply contract snapshots on new assignments and preserve the prior contract.
create or replace function public.admin_assign_subscription_offer(
  p_tenant_id uuid,
  p_offer_id uuid,
  p_billing_interval text default 'monthly',
  p_start_date date default current_date
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_offer public.subscription_offers%rowtype;
  v_current public.tenant_subscriptions%rowtype;
  v_period_end date;
  v_event_type text := 'assigned';
  v_previous_snapshot jsonb;
begin
  if v_actor is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_tenant_id is null or p_offer_id is null or p_start_date is null then
    raise exception 'Merchant, offer and start date are required' using errcode = '22023';
  end if;
  if p_billing_interval is null or p_billing_interval not in ('monthly', 'annual') then
    raise exception 'Invalid billing interval' using errcode = '22023';
  end if;

  perform 1 from public.tenants where id = p_tenant_id for update;
  if not found then raise exception 'Merchant not found' using errcode = 'P0002'; end if;

  select * into v_offer from public.subscription_offers
   where id = p_offer_id and is_active = true and is_system = false
   for update;
  if not found then raise exception 'Active offer not found' using errcode = 'P0002'; end if;
  if v_offer.offer_type = 'custom' and v_offer.tenant_id <> p_tenant_id then
    raise exception 'This custom offer belongs to another merchant' using errcode = '42501';
  end if;

  v_period_end := public.subscription_period_end(p_start_date, p_billing_interval, extract(day from p_start_date)::integer);

  select * into v_current from public.tenant_subscriptions
   where tenant_id = p_tenant_id for update;

  -- Repeated submission of the same assignment is a no-op, not a new contract.
  if found and v_current.offer_id = p_offer_id
     and v_current.billing_interval = p_billing_interval
     and v_current.starts_on = p_start_date
     and v_current.status = 'active'
     and exists (
       select 1 from public.subscription_invoices invoice
        where invoice.tenant_id = p_tenant_id
          and invoice.period_start = p_start_date
          and invoice.period_end = v_period_end
          and invoice.status <> 'cancelled'
     ) then
    insert into public.commercial_operation_logs (
      tenant_id, actor_user_id, action, outcome, entity_type, entity_id, reason_code, message, details
    ) values (
      p_tenant_id, v_actor, 'subscription.assignment_repeated', 'review', 'subscription', p_tenant_id::text,
      'IDEMPOTENT_REPLAY', 'Affectation identique ignorée : aucune nouvelle facture créée.',
      jsonb_build_object('offer_id', p_offer_id, 'starts_on', p_start_date)
    );
    return;
  end if;

  if exists (
    select 1 from public.subscription_invoices invoice
     where invoice.tenant_id = p_tenant_id
       and invoice.status <> 'cancelled'
       and daterange(invoice.period_start, invoice.period_end, '[]')
           && daterange(p_start_date, v_period_end, '[]')
       and not (invoice.status <> 'cancelled'
         and invoice.period_start = p_start_date and invoice.period_end = v_period_end
         and invoice.offer_id = p_offer_id and invoice.billing_interval = p_billing_interval)
  ) then
    insert into public.commercial_operation_logs (
      tenant_id, actor_user_id, action, outcome, entity_type, entity_id, reason_code, message, details
    ) values (
      p_tenant_id, v_actor, 'subscription.assignment_rejected', 'ko', 'subscription', p_tenant_id::text,
      'INVOICED_PERIOD_OVERLAP', 'Affectation refusée : la période chevauche une période déjà facturée.',
      jsonb_build_object('offer_id', p_offer_id, 'starts_on', p_start_date, 'period_end', v_period_end)
    );
    raise exception 'The selected start date overlaps an already invoiced period. Start the new offer after the last billed period.'
      using errcode = '23P01';
  end if;

  if found then
    v_event_type := 'changed';
    v_previous_snapshot := jsonb_build_object(
      'offer_id', v_current.offer_id, 'billing_interval', v_current.billing_interval,
      'status', v_current.status, 'starts_on', v_current.starts_on,
      'offer_name', v_current.contract_offer_name, 'contract_features', v_current.contract_features, 'contract_amount', v_current.contract_amount,
      'contract_discount_percent', v_current.contract_discount_percent
    );
  end if;

  insert into public.tenant_subscriptions (
    tenant_id, offer_id, billing_interval, status, starts_on, billing_anchor_day, assigned_at, updated_at,
    contract_offer_name, contract_features, contract_amount, contract_discount_percent
  ) values (
    p_tenant_id, p_offer_id, p_billing_interval, 'active', p_start_date, extract(day from p_start_date)::smallint,
    (p_start_date::timestamp at time zone 'Africa/Tunis'), now(),
    v_offer.name, v_offer.features,
    case when p_billing_interval = 'annual' then v_offer.annual_price else v_offer.monthly_price end,
    case when p_billing_interval = 'annual' then v_offer.annual_discount_percent else v_offer.monthly_discount_percent end
  )
  on conflict (tenant_id) do update
    set offer_id = excluded.offer_id,
        billing_interval = excluded.billing_interval,
        status = 'active',
        starts_on = excluded.starts_on,
        billing_anchor_day = excluded.billing_anchor_day,
        assigned_at = excluded.assigned_at,
        updated_at = now(),
        contract_offer_name = excluded.contract_offer_name,
        contract_features = excluded.contract_features,
        contract_amount = excluded.contract_amount,
        contract_discount_percent = excluded.contract_discount_percent;

  perform public.create_subscription_invoice_internal(p_tenant_id, p_start_date, v_period_end, 'assignment', v_actor);

  insert into public.tenant_subscription_history (
    tenant_id, event_type, previous_snapshot, new_snapshot, actor_user_id
  )
  select p_tenant_id, v_event_type, v_previous_snapshot,
    jsonb_build_object('offer_id', p_offer_id, 'billing_interval', p_billing_interval,
      'status', 'active', 'starts_on', p_start_date, 'offer_name', v_offer.name,
      'contract_features', v_offer.features,
      'contract_amount', case when p_billing_interval = 'annual' then v_offer.annual_price else v_offer.monthly_price end,
      'contract_discount_percent', case when p_billing_interval = 'annual' then v_offer.annual_discount_percent else v_offer.monthly_discount_percent end),
    v_actor
  from public.tenant_subscriptions subscription
  where subscription.tenant_id = p_tenant_id;

  insert into public.commercial_operation_logs (
    tenant_id, actor_user_id, action, outcome, entity_type, entity_id, message, details
  ) values (
    p_tenant_id, v_actor, 'subscription.assigned', 'ok', 'subscription', p_tenant_id::text,
    'Offre affectée et première facture générée.',
    jsonb_build_object(
      'event_type', v_event_type,
      'previous_snapshot', v_previous_snapshot,
      'new_snapshot', jsonb_build_object(
        'offer_id', p_offer_id, 'offer_name', v_offer.name,
        'billing_interval', p_billing_interval, 'starts_on', p_start_date,
        'billing_anchor_day', extract(day from p_start_date)::integer,
        'contract_features', v_offer.features,
        'contract_amount', case when p_billing_interval = 'annual' then v_offer.annual_price else v_offer.monthly_price end,
        'contract_discount_percent', case when p_billing_interval = 'annual' then v_offer.annual_discount_percent else v_offer.monthly_discount_percent end
      ),
      'period_end', v_period_end
    )
  );
end;
$$;



-- A client retry must not record the same manual payment twice.
alter table public.subscription_payments
  add column if not exists idempotency_key uuid;
update public.subscription_payments
   set idempotency_key = gen_random_uuid()
 where idempotency_key is null;
alter table public.subscription_payments
  alter column idempotency_key set default gen_random_uuid(),
  alter column idempotency_key set not null;
create unique index if not exists subscription_payments_idempotency_key_uidx
  on public.subscription_payments (idempotency_key);

drop function if exists public.admin_record_subscription_payment(uuid,numeric,text,text,text,timestamptz);
create or replace function public.admin_record_subscription_payment(
  p_invoice_id uuid,
  p_idempotency_key uuid,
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
  v_existing_payment public.subscription_payments%rowtype;
  v_paid numeric(12,3);
  v_payment_id uuid;
begin
  if v_actor is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_invoice_id is null or p_idempotency_key is null
     or p_amount is null or p_amount <= 0 or p_amount > 100000000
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

  select * into v_existing_payment
    from public.subscription_payments
   where idempotency_key = p_idempotency_key;
  if found then
    if v_existing_payment.invoice_id <> p_invoice_id
       or v_existing_payment.amount <> round(p_amount, 3)
       or v_existing_payment.payment_method <> p_payment_method then
      raise exception 'Idempotency key already used for a different payment' using errcode = '23505';
    end if;
    insert into public.commercial_operation_logs (
      tenant_id, actor_user_id, action, outcome, entity_type, entity_id, reason_code, message, details
    ) values (
      v_invoice.tenant_id, v_actor, 'payment.idempotent_replay', 'review', 'payment',
      v_existing_payment.id::text, 'IDEMPOTENT_REPLAY',
      'Tentative de règlement répétée : le paiement déjà enregistré a été retourné.',
      jsonb_build_object('invoice_id', p_invoice_id, 'payment_id', v_existing_payment.id,
        'idempotency_key', p_idempotency_key)
    );
    return v_existing_payment.id;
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
    invoice_id, tenant_id, amount, payment_method, reference, note,
    received_at, recorded_by, idempotency_key
  ) values (
    p_invoice_id, v_invoice.tenant_id, round(p_amount, 3), p_payment_method,
    nullif(trim(coalesce(p_reference, '')), ''), nullif(trim(coalesce(p_note, '')), ''),
    p_received_at, v_actor, p_idempotency_key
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
      'amount', round(p_amount, 3), 'currency', 'TND', 'method', p_payment_method,
      'idempotency_key', p_idempotency_key));

  return v_payment_id;
end;
$$;
revoke all on function public.admin_record_subscription_payment(uuid,uuid,numeric,text,text,text,timestamptz) from public, anon;
grant execute on function public.admin_record_subscription_payment(uuid,uuid,numeric,text,text,text,timestamptz) to authenticated;


-- Observable, recoverable daily invoice generation with per-merchant isolation.
create table if not exists public.commercial_invoice_generation_runs (
  id uuid primary key default gen_random_uuid(),
  status text not null check (status in ('running','completed','partial')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  merchants_checked integer not null default 0,
  invoices_created integer not null default 0,
  merchants_failed integer not null default 0,
  summary text
);
create index if not exists commercial_invoice_generation_runs_started_idx
  on public.commercial_invoice_generation_runs (started_at desc);
alter table public.commercial_invoice_generation_runs enable row level security;
revoke all on public.commercial_invoice_generation_runs from anon, authenticated;
create policy "Platform admins read invoice generation runs"
  on public.commercial_invoice_generation_runs for select to authenticated
  using (public.is_platform_admin());
grant select on public.commercial_invoice_generation_runs to authenticated;

create or replace function public.generate_due_subscription_invoices()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_run_id uuid;
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_subscription record;
  v_latest_end date;
  v_next_start date;
  v_period_end date;
  v_invoice_id uuid;
  v_created integer := 0;
  v_checked integer := 0;
  v_failed integer := 0;
  v_existing boolean;
  v_cancelled boolean;
  v_error_message text;
  v_error_code text;
begin
  insert into public.commercial_invoice_generation_runs(status)
  values ('running') returning id into v_run_id;

  for v_subscription in
    select subscription.tenant_id, subscription.starts_on, subscription.billing_interval, subscription.billing_anchor_day
      from public.tenant_subscriptions subscription
      join public.subscription_offers offer on offer.id = subscription.offer_id
      join public.tenants tenant on tenant.id = subscription.tenant_id
     where subscription.status = 'active'
     order by subscription.tenant_id
     for update of subscription
  loop
    v_checked := v_checked + 1;
    begin
      select max(invoice.period_end)
        into v_latest_end
        from public.subscription_invoices invoice
       where invoice.tenant_id = v_subscription.tenant_id;

      v_next_start := coalesce(v_latest_end + 1, v_subscription.starts_on);

      while v_next_start <= v_today loop
        v_period_end := public.subscription_period_end(v_next_start, v_subscription.billing_interval, v_subscription.billing_anchor_day);

        select exists (
          select 1 from public.subscription_invoices invoice
           where invoice.tenant_id = v_subscription.tenant_id
             and invoice.period_start = v_next_start
             and invoice.period_end = v_period_end
        ), exists (
          select 1 from public.subscription_invoices invoice
           where invoice.tenant_id = v_subscription.tenant_id
             and invoice.period_start = v_next_start
             and invoice.period_end = v_period_end
             and invoice.status = 'cancelled'
        ) into v_existing, v_cancelled;

        if v_cancelled then
          insert into public.commercial_operation_logs (
            tenant_id, action, outcome, entity_type, message, reason_code, details
          ) values (
            v_subscription.tenant_id, 'invoice.generation_skipped', 'review',
            'invoice_period', 'Génération ignorée : une facture annulée réserve déjà cette période.',
            'CANCELLED_PERIOD_RESERVED',
            jsonb_build_object('period_start', v_next_start, 'period_end', v_period_end, 'run_id', v_run_id)
          );
        elsif not v_existing then
          v_invoice_id := null;
          v_invoice_id := public.create_subscription_invoice_internal(
            v_subscription.tenant_id, v_next_start, v_period_end, 'recurring', null
          );
          if v_invoice_id is not null then
            v_created := v_created + 1;
          end if;
        end if;

        v_next_start := v_period_end + 1;
      end loop;
    exception when others then
      get stacked diagnostics v_error_message = message_text, v_error_code = returned_sqlstate;
      v_failed := v_failed + 1;
      insert into public.commercial_operation_logs (
        tenant_id, action, outcome, entity_type, reason_code, message, details
      ) values (
        v_subscription.tenant_id, 'invoice.generation_failed', 'system_error',
        'invoice_generation', v_error_code, left(v_error_message, 1000),
        jsonb_build_object('run_id', v_run_id, 'sqlstate', v_error_code)
      );
    end;
  end loop;

  update public.commercial_invoice_generation_runs
     set status = case when v_failed > 0 then 'partial' else 'completed' end,
         finished_at = now(),
         merchants_checked = v_checked,
         invoices_created = v_created,
         merchants_failed = v_failed,
         summary = case when v_failed > 0
           then format('%s commerce(s) en erreur', v_failed)
           else 'Génération terminée sans erreur' end
   where id = v_run_id;

  return v_created;
end;
$$;
revoke all on function public.generate_due_subscription_invoices() from public, anon, authenticated;
grant execute on function public.generate_due_subscription_invoices() to postgres;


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

  perform 1 from public.subscription_invoices where id = v_payment.invoice_id for update;
  update public.subscription_payments
     set status = 'voided', void_reason = trim(p_reason), voided_at = now(), voided_by = v_actor
   where id = p_payment_id;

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
revoke all on function public.admin_void_subscription_payment(uuid,text) from public, anon;
grant execute on function public.admin_void_subscription_payment(uuid,text) to authenticated;

create or replace function public.admin_upsert_subscription_offer(
  p_offer_id uuid,
  p_name text,
  p_description text,
  p_features text[],
  p_monthly_price numeric,
  p_annual_price numeric,
  p_monthly_discount_percent numeric,
  p_annual_discount_percent numeric,
  p_offer_type text,
  p_tenant_id uuid,
  p_is_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_offer_id uuid;
  v_previous_type text;
  v_previous_tenant_id uuid;
  v_is_system boolean;
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_name is null or char_length(trim(p_name)) not between 2 and 120 then
    raise exception 'Offer name must contain between 2 and 120 characters' using errcode = '22023';
  end if;
  if p_description is null or char_length(p_description) > 1000 then
    raise exception 'Invalid offer description' using errcode = '22023';
  end if;
  if p_features is null or cardinality(p_features) > 30
     or exists (select 1 from unnest(p_features) as feature(feature_key) where feature.feature_key <> all(array['dashboard', 'program', 'program_points', 'program_stamps', 'customers', 'manual_customer_add', 'qr_enrollment', 'scanner', 'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install']::text[])) then
    raise exception 'Invalid offer features' using errcode = '22023';
  end if;
  if cardinality(p_features) <> (select count(distinct feature.feature_key) from unnest(p_features) as feature(feature_key)) then
    raise exception 'Duplicate offer features are not allowed' using errcode = '22023';
  end if;
  if 'manual_customer_add' = any(p_features) and not ('customers' = any(p_features)) then
    raise exception 'Manual customer creation requires customer management' using errcode = '22023';
  end if;
  if 'enrollment_customization' = any(p_features)
     and (not ('branding' = any(p_features)) or not ('qr_enrollment' = any(p_features))) then
    raise exception 'Enrollment customization requires branding and QR enrollment' using errcode = '22023';
  end if;
  if 'pwa_install' = any(p_features) and not ('branding' = any(p_features)) then
    raise exception 'PWA installation customization requires branding' using errcode = '22023';
  end if;
  if p_monthly_price is null or p_monthly_price < 0 or p_annual_price is null or p_annual_price < 0 then
    raise exception 'Prices must be zero or greater' using errcode = '22023';
  end if;
  if p_monthly_discount_percent is null or p_monthly_discount_percent not between 0 and 100
     or p_annual_discount_percent is null or p_annual_discount_percent not between 0 and 100 then
    raise exception 'Discounts must be between 0 and 100' using errcode = '22023';
  end if;
  if p_offer_type is null or p_offer_type not in ('standard', 'custom') then
    raise exception 'Invalid offer type' using errcode = '22023';
  end if;
  if (p_offer_type = 'standard' and p_tenant_id is not null)
     or (p_offer_type = 'custom' and p_tenant_id is null) then
    raise exception 'A custom offer must belong to one merchant; a standard offer must not' using errcode = '22023';
  end if;
  if p_tenant_id is not null and not exists (select 1 from public.tenants where id = p_tenant_id) then
    raise exception 'Merchant not found' using errcode = '22023';
  end if;

  if p_offer_id is null then
    insert into public.subscription_offers (
      name, description, features, monthly_price, annual_price,
      monthly_discount_percent, annual_discount_percent, offer_type, tenant_id, is_active
    ) values (
      trim(p_name), trim(p_description), p_features, p_monthly_price, p_annual_price,
      p_monthly_discount_percent, p_annual_discount_percent, p_offer_type, p_tenant_id, coalesce(p_is_active, true)
    ) returning id into v_offer_id;

    insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
    values (v_actor, 'subscription_offer.created', 'subscription_offer', v_offer_id::text,
      jsonb_build_object('name', trim(p_name), 'offer_type', p_offer_type, 'tenant_id', p_tenant_id));
  else
    select offer_type, tenant_id, is_system into v_previous_type, v_previous_tenant_id, v_is_system
      from public.subscription_offers where id = p_offer_id for update;
    if not found then
      raise exception 'Offer not found' using errcode = 'P0002';
    end if;
    if v_is_system then
      raise exception 'The legacy system offer cannot be edited' using errcode = '42501';
    end if;
    if exists (select 1 from public.tenant_subscriptions where offer_id = p_offer_id)
       and (p_offer_type <> v_previous_type or p_tenant_id is distinct from v_previous_tenant_id) then
      raise exception 'An assigned offer cannot change type or merchant ownership. Create a new offer and reassign contracts explicitly.'
        using errcode = '23514';
    end if;

    update public.subscription_offers
       set name = trim(p_name), description = trim(p_description), features = p_features,
           monthly_price = p_monthly_price, annual_price = p_annual_price,
           monthly_discount_percent = p_monthly_discount_percent,
           annual_discount_percent = p_annual_discount_percent,
           offer_type = p_offer_type, tenant_id = p_tenant_id,
           is_active = coalesce(p_is_active, true), updated_at = now()
     where id = p_offer_id returning id into v_offer_id;

    insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
    values (v_actor, 'subscription_offer.updated', 'subscription_offer', v_offer_id::text,
      jsonb_build_object('name', trim(p_name), 'offer_type', p_offer_type, 'tenant_id', p_tenant_id));
  end if;

  return v_offer_id;
end;
$$;
-- Custom offer creation and first assignment must commit or roll back together.
create or replace function public.admin_upsert_and_assign_custom_subscription_offer(
  p_offer_id uuid,
  p_name text,
  p_description text,
  p_features text[],
  p_monthly_price numeric,
  p_annual_price numeric,
  p_monthly_discount_percent numeric,
  p_annual_discount_percent numeric,
  p_offer_type text,
  p_tenant_id uuid,
  p_is_active boolean,
  p_billing_interval text,
  p_start_date date
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_offer_id uuid;
  v_previous_offer_id uuid;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_offer_type <> 'custom' or p_tenant_id is null or p_start_date is null
     or p_billing_interval not in ('monthly','annual') then
    raise exception 'Invalid custom offer assignment parameters' using errcode = '22023';
  end if;

  select subscription.offer_id into v_previous_offer_id
    from public.tenant_subscriptions subscription
   where subscription.tenant_id = p_tenant_id
   for update;

  v_offer_id := public.admin_upsert_subscription_offer(
    p_offer_id, p_name, p_description, p_features, p_monthly_price, p_annual_price,
    p_monthly_discount_percent, p_annual_discount_percent, p_offer_type, p_tenant_id, p_is_active
  );

  -- Editing an already assigned custom offer must not reset its contract price
  -- or start date. A new custom offer assignment remains fully atomic.
  if coalesce(p_is_active, true)
     and (v_previous_offer_id is null or v_previous_offer_id <> v_offer_id) then
    perform public.admin_assign_subscription_offer(
      p_tenant_id, v_offer_id, p_billing_interval, p_start_date
    );
  end if;
  return v_offer_id;
end;
$$;
revoke all on function public.admin_upsert_and_assign_custom_subscription_offer(uuid,text,text,text[],numeric,numeric,numeric,numeric,text,uuid,boolean,text,date) from public, anon;
grant execute on function public.admin_upsert_and_assign_custom_subscription_offer(uuid,text,text,text[],numeric,numeric,numeric,numeric,text,uuid,boolean,text,date) to authenticated;

revoke all on function public.subscription_period_end(date,text,integer) from public, anon, authenticated;
revoke all on function public.subscription_period_end(date,text) from public, anon, authenticated;
revoke all on function public.create_subscription_invoice_internal(uuid,date,date,text,uuid) from public, anon, authenticated;
grant execute on function public.admin_assign_subscription_offer(uuid,uuid,text,date) to authenticated;

commit;
