-- Fidigo: commercial usage limits for loyalty programs and distinct customers.
-- NULL means unlimited. Existing contracts keep the limits captured at assignment.
-- Apply after 20261205230000_commercial_contracts_and_audit.sql.

begin;

alter table public.subscription_offers
  add column if not exists max_programs integer,
  add column if not exists max_customers integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'subscription_offers_max_programs_check'
       and conrelid = 'public.subscription_offers'::regclass
  ) then
    alter table public.subscription_offers
      add constraint subscription_offers_max_programs_check
      check (max_programs is null or max_programs between 1 and 1000000);
  end if;
  if not exists (
    select 1 from pg_constraint
     where conname = 'subscription_offers_max_customers_check'
       and conrelid = 'public.subscription_offers'::regclass
  ) then
    alter table public.subscription_offers
      add constraint subscription_offers_max_customers_check
      check (max_customers is null or max_customers between 1 and 100000000);
  end if;
end;
$$;

alter table public.tenant_subscriptions
  add column if not exists contract_max_programs integer,
  add column if not exists contract_max_customers integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'tenant_subscriptions_contract_max_programs_check'
       and conrelid = 'public.tenant_subscriptions'::regclass
  ) then
    alter table public.tenant_subscriptions
      add constraint tenant_subscriptions_contract_max_programs_check
      check (contract_max_programs is null or contract_max_programs between 1 and 1000000);
  end if;
  if not exists (
    select 1 from pg_constraint
     where conname = 'tenant_subscriptions_contract_max_customers_check'
       and conrelid = 'public.tenant_subscriptions'::regclass
  ) then
    alter table public.tenant_subscriptions
      add constraint tenant_subscriptions_contract_max_customers_check
      check (contract_max_customers is null or contract_max_customers between 1 and 100000000);
  end if;
end;
$$;

-- Backfill the currently agreed offer limits. NULL remains unlimited.
update public.tenant_subscriptions subscription
   set contract_max_programs = offer.max_programs,
       contract_max_customers = offer.max_customers
  from public.subscription_offers offer
 where offer.id = subscription.offer_id;

-- Capture quota limits whenever a new offer is assigned. Later edits to the
-- catalogue do not change an existing subscription contract.
create or replace function public.snapshot_subscription_usage_limits()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    select offer.max_programs, offer.max_customers
      into new.contract_max_programs, new.contract_max_customers
      from public.subscription_offers offer
     where offer.id = new.offer_id;
    if not found then
      raise exception 'Subscription offer not found' using errcode = 'P0002';
    end if;
  elsif new.offer_id is distinct from old.offer_id then
    select offer.max_programs, offer.max_customers
      into new.contract_max_programs, new.contract_max_customers
      from public.subscription_offers offer
     where offer.id = new.offer_id;
    if not found then
      raise exception 'Subscription offer not found' using errcode = 'P0002';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tenant_subscription_usage_limits_snapshot on public.tenant_subscriptions;
create trigger tenant_subscription_usage_limits_snapshot
  before insert or update of offer_id on public.tenant_subscriptions
  for each row execute function public.snapshot_subscription_usage_limits();

revoke all on function public.snapshot_subscription_usage_limits() from public, anon, authenticated;

-- Include the immutable limits in the new contract history snapshot.
create or replace function public.enrich_subscription_history_usage_limits()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_max_programs integer;
  v_max_customers integer;
begin
  select subscription.contract_max_programs, subscription.contract_max_customers
    into v_max_programs, v_max_customers
    from public.tenant_subscriptions subscription
   where subscription.tenant_id = new.tenant_id;

  new.new_snapshot := coalesce(new.new_snapshot, '{}'::jsonb) || jsonb_build_object(
    'contract_max_programs', v_max_programs,
    'contract_max_customers', v_max_customers
  );
  return new;
end;
$$;

drop trigger if exists tenant_subscription_history_usage_limits on public.tenant_subscription_history;
create trigger tenant_subscription_history_usage_limits
  before insert on public.tenant_subscription_history
  for each row execute function public.enrich_subscription_history_usage_limits();

revoke all on function public.enrich_subscription_history_usage_limits() from public, anon, authenticated;

-- Merchants can read only the two limits for their authenticated workspace.
-- The subscription table itself remains restricted to Super Admins.
create or replace function public.merchant_get_usage_limits()
returns table(max_programs integer, max_customers integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $
  select subscription.contract_max_programs, subscription.contract_max_customers
    from public.tenant_members membership
    join public.tenants tenant on tenant.id = membership.tenant_id
    join public.tenant_subscriptions subscription on subscription.tenant_id = tenant.id
   where membership.user_id = auth.uid()
     and membership.status = 'active'
     and tenant.status = 'active'
     and subscription.status = 'active'
     and subscription.starts_on <= (now() at time zone 'Africa/Tunis')::date
   order by membership.created_at desc
   limit 1;
$;

revoke all on function public.merchant_get_usage_limits() from public, anon;
grant execute on function public.merchant_get_usage_limits() to authenticated;

-- Serialize quota checks per tenant so concurrent requests cannot exceed a cap.
-- Every customer row is one distinct customer for the tenant, regardless of
-- how many loyalty cards/programs that customer may join.
create or replace function public.enforce_tenant_customer_quota()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer;
  v_count bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('fidigo-customers:' || new.tenant_id::text, 0));

  select subscription.contract_max_customers
    into v_limit
    from public.tenant_subscriptions subscription
   where subscription.tenant_id = new.tenant_id
     and subscription.status = 'active'
     and subscription.starts_on <= (now() at time zone 'Africa/Tunis')::date
   for update;

  if v_limit is null then
    return new;
  end if;

  select count(*) into v_count
    from public.customers customer
   where customer.tenant_id = new.tenant_id;

  if v_count >= v_limit then
    raise exception 'Customer quota reached for this merchant (maximum: %).', v_limit
      using errcode = 'P0001',
            detail = 'FIDIGO_CUSTOMER_QUOTA_REACHED';
  end if;

  return new;
end;
$$;

drop trigger if exists customers_enforce_subscription_quota on public.customers;
create trigger customers_enforce_subscription_quota
  before insert on public.customers
  for each row execute function public.enforce_tenant_customer_quota();

revoke all on function public.enforce_tenant_customer_quota() from public, anon, authenticated;

-- Disabled/archived programs still consume a slot. This prevents a merchant
-- from bypassing the commercial limit by repeatedly disabling programs.
create or replace function public.enforce_tenant_program_quota()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer;
  v_count bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('fidigo-programs:' || new.tenant_id::text, 0));

  select subscription.contract_max_programs
    into v_limit
    from public.tenant_subscriptions subscription
   where subscription.tenant_id = new.tenant_id
     and subscription.status = 'active'
     and subscription.starts_on <= (now() at time zone 'Africa/Tunis')::date
   for update;

  if v_limit is null then
    return new;
  end if;

  select count(*) into v_count
    from public.loyalty_programs program
   where program.tenant_id = new.tenant_id;

  if v_count >= v_limit then
    raise exception 'Loyalty program quota reached for this merchant (maximum: %).', v_limit
      using errcode = 'P0001',
            detail = 'FIDIGO_PROGRAM_QUOTA_REACHED';
  end if;

  return new;
end;
$$;

drop trigger if exists loyalty_programs_enforce_subscription_quota on public.loyalty_programs;
create trigger loyalty_programs_enforce_subscription_quota
  before insert on public.loyalty_programs
  for each row execute function public.enforce_tenant_program_quota();

revoke all on function public.enforce_tenant_program_quota() from public, anon, authenticated;

commit;
