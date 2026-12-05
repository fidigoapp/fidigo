-- Fidigo: automatic subscription invoice generation.
-- Apply after 20261205200000_subscription_start_dates_and_access_gate.sql.
-- First invoice is created atomically when an offer is assigned. Recurring
-- invoices are generated daily by Supabase pg_cron on the day after each period.

begin;

alter table public.subscription_invoices
  add column if not exists generation_source text not null default 'manual'
    check (generation_source in ('manual', 'assignment', 'recurring'));

create or replace function public.subscription_period_end(
  p_period_start date,
  p_billing_interval text
)
returns date
language plpgsql
immutable
strict
set search_path = public, pg_temp
as $$
declare
  v_months integer;
begin
  if p_billing_interval not in ('monthly', 'annual') then
    raise exception 'Invalid billing interval' using errcode = '22023';
  end if;
  v_months := case when p_billing_interval = 'annual' then 12 else 1 end;
  return ((p_period_start + make_interval(months => v_months))::date - 1);
end;
$$;

-- Internal helper shared by offer assignment and the scheduled generator.
-- Prices and discounts are always read from the current subscription offer.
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

  select offer.id, offer.name, subscription.billing_interval,
         case when subscription.billing_interval = 'annual' then offer.annual_price else offer.monthly_price end,
         case when subscription.billing_interval = 'annual' then offer.annual_discount_percent else offer.monthly_discount_percent end
    into v_offer_id, v_offer_name, v_interval, v_subtotal, v_discount
    from public.tenant_subscriptions subscription
    join public.subscription_offers offer on offer.id = subscription.offer_id
    join public.tenants tenant on tenant.id = subscription.tenant_id
   where subscription.tenant_id = p_tenant_id
     and subscription.status = 'active'
     and offer.is_active = true
   for update of subscription;

  if not found then
    raise exception 'No active subscription, offer or merchant found' using errcode = 'P0002';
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

  -- Idempotency: a repeated assignment/job returns the existing invoice.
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
      jsonb_build_object(
        'tenant_id', p_tenant_id,
        'offer_id', v_offer_id,
        'total_amount', v_total,
        'currency', 'TND',
        'period_start', p_period_start,
        'period_end', p_period_end,
        'generation_source', p_generation_source
      ));
  end if;

  return v_invoice_id;
end;
$$;

-- Re-define the assignment RPC so the first invoice is part of the same
-- transaction as the offer assignment (including custom-offer assignment).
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
  v_period_end date;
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

  select * into v_offer
    from public.subscription_offers
   where id = p_offer_id and is_active = true and is_system = false;
  if not found then
    raise exception 'Active offer not found' using errcode = 'P0002';
  end if;
  if v_offer.offer_type = 'custom' and v_offer.tenant_id <> p_tenant_id then
    raise exception 'This custom offer belongs to another merchant' using errcode = '42501';
  end if;
  if not exists (select 1 from public.tenants where id = p_tenant_id) then
    raise exception 'Merchant not found' using errcode = 'P0002';
  end if;

  v_period_end := public.subscription_period_end(p_start_date, p_billing_interval);

  -- Never create overlapping billed periods when an offer is changed.
  -- Repeating the exact same assignment remains idempotent.
  if exists (
    select 1
      from public.subscription_invoices invoice
     where invoice.tenant_id = p_tenant_id
       and invoice.status <> 'cancelled'
       and daterange(invoice.period_start, invoice.period_end, '[]')
           && daterange(p_start_date, v_period_end, '[]')
       and not (
         invoice.period_start = p_start_date
         and invoice.period_end = v_period_end
         and invoice.offer_id = p_offer_id
         and invoice.billing_interval = p_billing_interval
       )
  ) then
    raise exception 'The selected start date overlaps an already invoiced period. Start the new offer after the last billed period.'
      using errcode = '23P01';
  end if;

  insert into public.tenant_subscriptions (
    tenant_id, offer_id, billing_interval, status, starts_on, assigned_at, updated_at
  ) values (
    p_tenant_id, p_offer_id, p_billing_interval, 'active', p_start_date,
    (p_start_date::timestamp at time zone 'Africa/Tunis'), now()
  )
  on conflict (tenant_id) do update
    set offer_id = excluded.offer_id,
        billing_interval = excluded.billing_interval,
        status = 'active',
        starts_on = excluded.starts_on,
        assigned_at = excluded.assigned_at,
        updated_at = now();
  perform public.create_subscription_invoice_internal(
    p_tenant_id, p_start_date, v_period_end, 'assignment', v_actor
  );

  insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
  values (v_actor, 'subscription_offer.assigned', 'tenant', p_tenant_id::text,
    jsonb_build_object(
      'offer_id', p_offer_id,
      'offer_name', v_offer.name,
      'billing_interval', p_billing_interval,
      'starts_on', p_start_date,
      'first_invoice_period_end', v_period_end
    ));
end;
$$;

-- Daily catch-up job. It can safely run more than once: the invoice-period
-- unique index and internal helper prevent duplicates. Unpaid prior invoices
-- do not stop the next cycle from being generated.
create or replace function public.generate_due_subscription_invoices()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_subscription record;
  v_latest_end date;
  v_next_start date;
  v_period_end date;
  v_invoice_id uuid;
  v_created integer := 0;
  v_existing boolean;
begin
  for v_subscription in
    select subscription.tenant_id, subscription.starts_on, subscription.billing_interval
      from public.tenant_subscriptions subscription
      join public.subscription_offers offer on offer.id = subscription.offer_id
      join public.tenants tenant on tenant.id = subscription.tenant_id
     where subscription.status = 'active'
       and offer.is_active = true
     order by subscription.tenant_id
     for update of subscription
  loop
    select max(invoice.period_end)
      into v_latest_end
      from public.subscription_invoices invoice
     where invoice.tenant_id = v_subscription.tenant_id
       and invoice.status <> 'cancelled';

    v_next_start := coalesce(v_latest_end + 1, v_subscription.starts_on);

    while v_next_start <= v_today loop
      v_period_end := public.subscription_period_end(v_next_start, v_subscription.billing_interval);

      select exists (
        select 1 from public.subscription_invoices invoice
         where invoice.tenant_id = v_subscription.tenant_id
           and invoice.period_start = v_next_start
           and invoice.period_end = v_period_end
           and invoice.status <> 'cancelled'
      ) into v_existing;

      v_invoice_id := public.create_subscription_invoice_internal(
        v_subscription.tenant_id,
        v_next_start,
        v_period_end,
        'recurring',
        null
      );

      if not v_existing and v_invoice_id is not null then
        v_created := v_created + 1;
      end if;

      v_next_start := v_period_end + 1;
    end loop;
  end loop;

  return v_created;
end;
$$;

revoke all on function public.subscription_period_end(date, text) from public, anon, authenticated;
revoke all on function public.create_subscription_invoice_internal(uuid, date, date, text, uuid) from public, anon, authenticated;
revoke all on function public.generate_due_subscription_invoices() from public, anon, authenticated;
revoke all on function public.admin_create_subscription_invoice(uuid, date, date, date) from public, anon, authenticated;
revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text, date) from public, anon;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text, date) to authenticated;
grant execute on function public.generate_due_subscription_invoices() to postgres;

-- Supabase's pg_cron runs at 00:10 UTC (01:10 in Tunisia during winter).
create extension if not exists pg_cron with schema pg_catalog;
do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
    from cron.job
   where jobname = 'fidigo-generate-subscription-invoices-daily'
   limit 1;
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'fidigo-generate-subscription-invoices-daily',
    '10 0 * * *',
    'select public.generate_due_subscription_invoices();'
  );
end;
$$;

commit;
