-- Super Admin offer catalogue: standard offers and merchant-specific custom offers.
-- Apply this migration manually in Supabase SQL Editor after review.

begin;

create table if not exists public.subscription_offers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  features text[] not null default '{}'::text[],
  monthly_price numeric(10,3) not null check (monthly_price >= 0),
  annual_price numeric(10,3) not null check (annual_price >= 0),
  monthly_discount_percent numeric(5,2) not null default 0
    check (monthly_discount_percent between 0 and 100),
  annual_discount_percent numeric(5,2) not null default 0
    check (annual_discount_percent between 0 and 100),
  offer_type text not null default 'standard'
    check (offer_type in ('standard', 'custom')),
  tenant_id uuid references public.tenants(id) on delete cascade,
  is_active boolean not null default true,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_offers_custom_tenant_check
    check ((offer_type = 'standard' and tenant_id is null)
        or (offer_type = 'custom' and tenant_id is not null))
);

create index if not exists subscription_offers_active_type_idx
  on public.subscription_offers (is_active, offer_type, created_at desc);
create index if not exists subscription_offers_tenant_idx
  on public.subscription_offers (tenant_id)
  where tenant_id is not null;

-- A merchant has one effective subscription at a time. The offer itself stores
-- the feature keys; this relation assigns that offer to a tenant.
create table if not exists public.tenant_subscriptions (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  offer_id uuid not null references public.subscription_offers(id) on delete restrict,
  billing_interval text not null default 'monthly' check (billing_interval in ('monthly', 'annual')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  assigned_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tenant_subscriptions_offer_idx
  on public.tenant_subscriptions (offer_id, status);

alter table public.subscription_offers enable row level security;
alter table public.tenant_subscriptions enable row level security;

drop policy if exists "Platform admins read subscription offers" on public.subscription_offers;
create policy "Platform admins read subscription offers"
  on public.subscription_offers for select to authenticated
  using (public.is_platform_admin());

revoke all on public.subscription_offers from anon, authenticated;
grant select on public.subscription_offers to authenticated;

drop policy if exists "Platform admins read tenant subscriptions" on public.tenant_subscriptions;
create policy "Platform admins read tenant subscriptions"
  on public.tenant_subscriptions for select to authenticated
  using (public.is_platform_admin());
revoke all on public.tenant_subscriptions from anon, authenticated;
grant select on public.tenant_subscriptions to authenticated;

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
     or exists (
       select 1 from unnest(p_features) as feature_key
       where feature_key not in (
         'dashboard', 'program', 'program_points', 'program_stamps',
         'customers', 'manual_customer_add', 'qr_enrollment', 'scanner',
         'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install'
       )
     ) then
    raise exception 'Invalid offer features' using errcode = '22023';
  end if;
  if cardinality(p_features) <> (select count(distinct feature_key) from unnest(p_features) as feature_key) then
    raise exception 'Duplicate offer features are not allowed' using errcode = '22023';
  end if;
  if p_monthly_price is null or p_monthly_price < 0
     or p_annual_price is null or p_annual_price < 0 then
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
      monthly_discount_percent, annual_discount_percent,
      offer_type, tenant_id, is_active
    ) values (
      trim(p_name), trim(p_description), p_features, p_monthly_price, p_annual_price,
      p_monthly_discount_percent, p_annual_discount_percent,
      p_offer_type, p_tenant_id, coalesce(p_is_active, true)
    ) returning id into v_offer_id;

    insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
    values (v_actor, 'subscription_offer.created', 'subscription_offer', v_offer_id::text,
      jsonb_build_object('name', trim(p_name), 'offer_type', p_offer_type, 'tenant_id', p_tenant_id));
  else
    select offer_type into v_previous_type
      from public.subscription_offers
     where id = p_offer_id
     for update;

    update public.subscription_offers
       set name = trim(p_name),
           description = trim(p_description),
           features = p_features,
           monthly_price = p_monthly_price,
           annual_price = p_annual_price,
           monthly_discount_percent = p_monthly_discount_percent,
           annual_discount_percent = p_annual_discount_percent,
           offer_type = p_offer_type,
           tenant_id = p_tenant_id,
           is_active = coalesce(p_is_active, true),
           updated_at = now()
     where id = p_offer_id
     returning id into v_offer_id;

    if v_offer_id is null then
      raise exception 'Offer not found' using errcode = 'P0002';
    end if;

    insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
    values (v_actor, 'subscription_offer.updated', 'subscription_offer', v_offer_id::text,
      jsonb_build_object('name', trim(p_name), 'offer_type', p_offer_type, 'tenant_id', p_tenant_id));
  end if;

  -- A custom offer is directly attached to its merchant. Keep that merchant's
  -- subscription synchronized when the Super Admin edits or disables it.
  if p_offer_type = 'custom' then
    delete from public.tenant_subscriptions
     where offer_id = v_offer_id and tenant_id <> p_tenant_id;

    insert into public.tenant_subscriptions (tenant_id, offer_id, status)
    values (p_tenant_id, v_offer_id, case when coalesce(p_is_active, true) then 'active' else 'suspended' end)
    on conflict (tenant_id) do update
      set offer_id = excluded.offer_id,
          status = excluded.status,
          updated_at = now();
  elsif v_previous_type = 'custom' then
    delete from public.tenant_subscriptions where offer_id = v_offer_id;
  end if;

  return v_offer_id;
end;
$;

create or replace function public.admin_set_subscription_offer_status(
  p_offer_id uuid,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_name text;
begin
  if v_actor is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_is_active is null then
    raise exception 'Invalid offer status' using errcode = '22023';
  end if;

  update public.subscription_offers
     set is_active = p_is_active, updated_at = now()
   where id = p_offer_id
   returning name into v_name;

  if not found then
    raise exception 'Offer not found' using errcode = 'P0002';
  end if;

  update public.tenant_subscriptions
     set status = case when p_is_active then 'active' else 'suspended' end,
         updated_at = now()
   where offer_id = p_offer_id;

  insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
  values (v_actor, case when p_is_active then 'subscription_offer.activated' else 'subscription_offer.deactivated' end,
    'subscription_offer', p_offer_id::text, jsonb_build_object('name', v_name));
end;
$$;

create or replace function public.admin_delete_subscription_offer(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_name text;
  v_type text;
begin
  if v_actor is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;

  if exists (select 1 from public.tenant_subscriptions where offer_id = p_offer_id) then
    raise exception 'Offer is assigned to a merchant. Assign another offer before deleting it.' using errcode = '23503';
  end if;

  delete from public.subscription_offers
   where id = p_offer_id
   returning name, offer_type into v_name, v_type;

  if not found then
    raise exception 'Offer not found' using errcode = 'P0002';
  end if;

  insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
  values (v_actor, 'subscription_offer.deleted', 'subscription_offer', p_offer_id::text,
    jsonb_build_object('name', v_name, 'offer_type', v_type));
end;
$$;


-- Assign a standard offer to one merchant. Custom offers are assigned automatically
-- by admin_upsert_subscription_offer because they are merchant-specific.
create or replace function public.admin_assign_subscription_offer(
  p_tenant_id uuid,
  p_offer_id uuid,
  p_billing_interval text default 'monthly'
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_actor uuid := auth.uid();
  v_offer public.subscription_offers%rowtype;
begin
  if v_actor is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_billing_interval not in ('monthly', 'annual') then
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

  insert into public.tenant_subscriptions (tenant_id, offer_id, billing_interval, status)
  values (p_tenant_id, p_offer_id, p_billing_interval, 'active')
  on conflict (tenant_id) do update
    set offer_id = excluded.offer_id,
        billing_interval = excluded.billing_interval,
        status = 'active',
        assigned_at = now(),
        updated_at = now();

  insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
  values (v_actor, 'subscription_offer.assigned', 'tenant', p_tenant_id::text,
    jsonb_build_object('offer_id', p_offer_id, 'offer_name', v_offer.name, 'billing_interval', p_billing_interval));
end;
$;

-- Resolve the current user's feature keys from their active tenant membership.
-- No tenant identifier is accepted from the browser.
create or replace function public.merchant_get_feature_access()
returns text[]
language sql
stable
security definer
set search_path = public, pg_temp
as $
  select coalesce((
    select offer.features
      from public.tenant_members membership
      join public.tenants tenant on tenant.id = membership.tenant_id
      join public.tenant_subscriptions subscription on subscription.tenant_id = tenant.id
      join public.subscription_offers offer on offer.id = subscription.offer_id
     where membership.user_id = auth.uid()
       and membership.status = 'active'
       and tenant.status = 'active'
       and subscription.status = 'active'
       and offer.is_active = true
     order by membership.created_at desc
     limit 1
  ), '{}'::text[]);
$;

create or replace function public.merchant_has_feature(p_feature_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $
  select coalesce(p_feature_key = any(public.merchant_get_feature_access()), false);
$;


-- Re-define the merchant RPCs with database-level feature checks. These checks
-- cannot be bypassed by calling Supabase RPC endpoints directly.
create or replace function public.merchant_create_customer(
  p_full_name text,
  p_phone text,
  p_birth_date date default null,
  p_email text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $customer$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_program_id uuid;
  v_phone text;
  v_email text;
  v_customer_id uuid;
  v_card_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_full_name is null or char_length(trim(p_full_name)) not between 1 and 120 then
    raise exception 'Invalid customer name' using errcode = '22023';
  end if;
  v_phone := regexp_replace(trim(coalesce(p_phone, '')), '[[:space:]-]', '', 'g');
  if left(v_phone, 4) = '+216' then
    v_phone := substring(v_phone from 5);
  end if;
  if v_phone !~ '^[0-9]{8} when both the merchant enables it
-- and the active subscription contains the qr_enrollment entitlement.
create or replace function public.public_get_enrollment_config(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $
declare
  v_result jsonb;
begin
  if p_slug is null or char_length(trim(p_slug)) < 3 then
    return null;
  end if;

  select jsonb_build_object(
    'tenantName', t.name,
    'tenantSlug', t.slug,
    'programName', lp.name,
    'programType', lp.program_type,
    'stampsTarget', lp.stamps_target,
    'logoUrl', mbs.logo_url,
    'settings', coalesce(mbs.settings, '{}'::jsonb)
  )
  into v_result
  from public.tenants t
  join public.loyalty_programs lp on lp.tenant_id = t.id and lp.is_active = true
  join public.merchant_branding_settings mbs on mbs.tenant_id = t.id
  where t.slug = lower(trim(p_slug))
    and t.status = 'active'
    and mbs.enrollment_enabled = true
    and public.tenant_has_feature(t.id, 'qr_enrollment')
  order by lp.created_at asc
  limit 1;

  return v_result;
end;
$;

create or replace function public.public_register_customer(
  p_slug text,
  p_full_name text,
  p_phone text,
  p_email text default null,
  p_birth_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_tenant_id uuid;
  v_program_id uuid;
  v_settings jsonb;
  v_customer_id uuid;
  v_qr_token uuid;
  v_public_token uuid;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_name text := trim(coalesce(p_full_name, ''));
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if char_length(v_name) not between 2 and 120 then
    raise exception 'Invalid customer name' using errcode = '22023';
  end if;
  if v_phone !~ '^[0-9]{8} New merchants must receive
-- an explicitly selected offer from the Super Admin before feature access is granted.
insert into public.subscription_offers (
  name, description, features, monthly_price, annual_price,
  monthly_discount_percent, annual_discount_percent,
  offer_type, tenant_id, is_active, is_system
)
values (
  'Accès historique Fidigo',
  'Offre technique de transition pour les commerces déjà présents avant la gestion des abonnements.',
  array[
    'dashboard', 'program', 'program_points', 'program_stamps',
    'customers', 'manual_customer_add', 'qr_enrollment', 'scanner',
    'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install'
  ],
  0, 0, 0, 0, 'standard', null, true, true
)
on conflict do nothing;

insert into public.tenant_subscriptions (tenant_id, offer_id, status)
select tenant.id, offer.id, 'active'
  from public.tenants tenant
  cross join public.subscription_offers offer
 where offer.is_system = true
on conflict (tenant_id) do nothing;


revoke all on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) from public, anon;
revoke all on function public.admin_set_subscription_offer_status(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_subscription_offer(uuid) from public, anon;
revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
revoke all on function public.tenant_has_feature(uuid, text) from public, anon;
revoke all on function public.merchant_has_feature(text) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) to authenticated;
grant execute on function public.admin_set_subscription_offer_status(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_subscription_offer(uuid) to authenticated;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;
grant execute on function public.tenant_has_feature(uuid, text) to anon, authenticated;
grant execute on function public.merchant_has_feature(text) to authenticated;

commit;
 then
    raise exception 'Invalid Tunisian phone number' using errcode = '22023';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+ New merchants must receive
-- an explicitly selected offer from the Super Admin before feature access is granted.
insert into public.subscription_offers (
  name, description, features, monthly_price, annual_price,
  monthly_discount_percent, annual_discount_percent,
  offer_type, tenant_id, is_active, is_system
)
values (
  'Accès historique Fidigo',
  'Offre technique de transition pour les commerces déjà présents avant la gestion des abonnements.',
  array[
    'dashboard', 'program', 'program_points', 'program_stamps',
    'customers', 'manual_customer_add', 'qr_enrollment', 'scanner',
    'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install'
  ],
  0, 0, 0, 0, 'standard', null, true, true
)
on conflict do nothing;

insert into public.tenant_subscriptions (tenant_id, offer_id, status)
select tenant.id, offer.id, 'active'
  from public.tenants tenant
  cross join public.subscription_offers offer
 where offer.is_system = true
on conflict (tenant_id) do nothing;


revoke all on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) from public, anon;
revoke all on function public.admin_set_subscription_offer_status(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_subscription_offer(uuid) from public, anon;
revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
revoke all on function public.merchant_has_feature(text) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) to authenticated;
grant execute on function public.admin_set_subscription_offer_status(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_subscription_offer(uuid) to authenticated;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;
grant execute on function public.merchant_has_feature(text) to authenticated;

commit;
) then
    raise exception 'Invalid email address' using errcode = '22023';
  end if;
  if p_birth_date is not null and (p_birth_date > current_date or p_birth_date < date '1900-01-01') then
    raise exception 'Invalid birth date' using errcode = '22023';
  end if;

  select t.id, lp.id, mbs.settings
    into v_tenant_id, v_program_id, v_settings
  from public.tenants t
  join public.loyalty_programs lp on lp.tenant_id = t.id and lp.is_active = true
  join public.merchant_branding_settings mbs on mbs.tenant_id = t.id
  where t.slug = lower(trim(p_slug))
    and t.status = 'active'
    and mbs.enrollment_enabled = true
    and public.tenant_has_feature(t.id, 'qr_enrollment')
  order by lp.created_at asc
  limit 1;

  if v_tenant_id is null then
    raise exception 'Enrollment is not available' using errcode = 'P0002';
  end if;

  if coalesce((v_settings->>'askEmail')::boolean, false) and v_email is null then
    raise exception 'Email is required' using errcode = '22023';
  end if;
  if coalesce((v_settings->>'askBirthDate')::boolean, false) and p_birth_date is null then
    raise exception 'Birth date is required' using errcode = '22023';
  end if;

  insert into public.customers (tenant_id, full_name, phone, email, birth_date)
  values (v_tenant_id, v_name, v_phone, v_email, p_birth_date)
  returning id into v_customer_id;

  insert into public.loyalty_cards (tenant_id, customer_id, loyalty_program_id)
  values (v_tenant_id, v_customer_id, v_program_id)
  returning qr_token, public_token into v_qr_token, v_public_token;

  return jsonb_build_object('publicToken', v_public_token, 'qrToken', v_qr_token);
exception
  when unique_violation then
    raise exception 'This phone number is already registered for this merchant' using errcode = '23505';
end;
$;

create or replace function public.public_get_loyalty_card(p_public_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $
  select jsonb_build_object(
    'tenantName', t.name,
    'customerName', c.full_name,
    'programName', lp.name,
    'programType', lp.program_type,
    'stampsTarget', lp.stamps_target,
    'pointsBalance', lc.points_balance,
    'stampsBalance', lc.stamps_balance,
    'qrToken', lc.qr_token,
    'cardStatus', lc.status,
    'logoUrl', mbs.logo_url,
    'settings', case
      when public.tenant_has_feature(t.id, 'pwa_install') then coalesce(mbs.settings, '{}'::jsonb)
      else jsonb_set(coalesce(mbs.settings, '{}'::jsonb), '{showInstallButton}', 'false'::jsonb, true)
    end,
    'rewards', case when public.tenant_has_feature(t.id, 'rewards') then coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', r.name,
        'description', r.description,
        'pointsCost', r.points_cost,
        'stampsCost', r.stamps_cost
      ) order by r.created_at asc)
      from public.rewards r
      where r.tenant_id = lc.tenant_id
        and r.loyalty_program_id = lc.loyalty_program_id
        and r.is_active = true
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from public.loyalty_cards lc
  join public.customers c on c.id = lc.customer_id and c.tenant_id = lc.tenant_id
  join public.tenants t on t.id = lc.tenant_id and t.status = 'active'
  join public.loyalty_programs lp on lp.id = lc.loyalty_program_id and lp.tenant_id = lc.tenant_id
  left join public.merchant_branding_settings mbs on mbs.tenant_id = lc.tenant_id
  where lc.public_token = p_public_token
  limit 1;
$;

-- Preserve current merchants' access during rollout. New merchants must receive
-- an explicitly selected offer from the Super Admin before feature access is granted.
insert into public.subscription_offers (
  name, description, features, monthly_price, annual_price,
  monthly_discount_percent, annual_discount_percent,
  offer_type, tenant_id, is_active, is_system
)
values (
  'Accès historique Fidigo',
  'Offre technique de transition pour les commerces déjà présents avant la gestion des abonnements.',
  array[
    'dashboard', 'program', 'program_points', 'program_stamps',
    'customers', 'manual_customer_add', 'qr_enrollment', 'scanner',
    'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install'
  ],
  0, 0, 0, 0, 'standard', null, true, true
)
on conflict do nothing;

insert into public.tenant_subscriptions (tenant_id, offer_id, status)
select tenant.id, offer.id, 'active'
  from public.tenants tenant
  cross join public.subscription_offers offer
 where offer.is_system = true
on conflict (tenant_id) do nothing;


revoke all on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) from public, anon;
revoke all on function public.admin_set_subscription_offer_status(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_subscription_offer(uuid) from public, anon;
revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
revoke all on function public.merchant_has_feature(text) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) to authenticated;
grant execute on function public.admin_set_subscription_offer_status(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_subscription_offer(uuid) to authenticated;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;
grant execute on function public.merchant_has_feature(text) to authenticated;

commit;
 then
    raise exception 'Invalid Tunisian phone number' using errcode = '22023';
  end if;
  if p_birth_date is not null and (p_birth_date > current_date or p_birth_date < date '1900-01-01') then
    raise exception 'Invalid customer birth date' using errcode = '22023';
  end if;
  v_email := nullif(lower(trim(coalesce(p_email, ''))), '');
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[A-Za-z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+ when both the merchant enables it
-- and the active subscription contains the qr_enrollment entitlement.
create or replace function public.public_get_enrollment_config(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $
declare
  v_result jsonb;
begin
  if p_slug is null or char_length(trim(p_slug)) < 3 then
    return null;
  end if;

  select jsonb_build_object(
    'tenantName', t.name,
    'tenantSlug', t.slug,
    'programName', lp.name,
    'programType', lp.program_type,
    'stampsTarget', lp.stamps_target,
    'logoUrl', mbs.logo_url,
    'settings', coalesce(mbs.settings, '{}'::jsonb)
  )
  into v_result
  from public.tenants t
  join public.loyalty_programs lp on lp.tenant_id = t.id and lp.is_active = true
  join public.merchant_branding_settings mbs on mbs.tenant_id = t.id
  where t.slug = lower(trim(p_slug))
    and t.status = 'active'
    and mbs.enrollment_enabled = true
    and public.tenant_has_feature(t.id, 'qr_enrollment')
  order by lp.created_at asc
  limit 1;

  return v_result;
end;
$;

create or replace function public.public_register_customer(
  p_slug text,
  p_full_name text,
  p_phone text,
  p_email text default null,
  p_birth_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_tenant_id uuid;
  v_program_id uuid;
  v_settings jsonb;
  v_customer_id uuid;
  v_qr_token uuid;
  v_public_token uuid;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_name text := trim(coalesce(p_full_name, ''));
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if char_length(v_name) not between 2 and 120 then
    raise exception 'Invalid customer name' using errcode = '22023';
  end if;
  if v_phone !~ '^[0-9]{8} New merchants must receive
-- an explicitly selected offer from the Super Admin before feature access is granted.
insert into public.subscription_offers (
  name, description, features, monthly_price, annual_price,
  monthly_discount_percent, annual_discount_percent,
  offer_type, tenant_id, is_active, is_system
)
values (
  'Accès historique Fidigo',
  'Offre technique de transition pour les commerces déjà présents avant la gestion des abonnements.',
  array[
    'dashboard', 'program', 'program_points', 'program_stamps',
    'customers', 'manual_customer_add', 'qr_enrollment', 'scanner',
    'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install'
  ],
  0, 0, 0, 0, 'standard', null, true, true
)
on conflict do nothing;

insert into public.tenant_subscriptions (tenant_id, offer_id, status)
select tenant.id, offer.id, 'active'
  from public.tenants tenant
  cross join public.subscription_offers offer
 where offer.is_system = true
on conflict (tenant_id) do nothing;


revoke all on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) from public, anon;
revoke all on function public.admin_set_subscription_offer_status(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_subscription_offer(uuid) from public, anon;
revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
revoke all on function public.tenant_has_feature(uuid, text) from public, anon;
revoke all on function public.merchant_has_feature(text) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) to authenticated;
grant execute on function public.admin_set_subscription_offer_status(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_subscription_offer(uuid) to authenticated;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;
grant execute on function public.tenant_has_feature(uuid, text) to anon, authenticated;
grant execute on function public.merchant_has_feature(text) to authenticated;

commit;
 then
    raise exception 'Invalid Tunisian phone number' using errcode = '22023';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+ New merchants must receive
-- an explicitly selected offer from the Super Admin before feature access is granted.
insert into public.subscription_offers (
  name, description, features, monthly_price, annual_price,
  monthly_discount_percent, annual_discount_percent,
  offer_type, tenant_id, is_active, is_system
)
values (
  'Accès historique Fidigo',
  'Offre technique de transition pour les commerces déjà présents avant la gestion des abonnements.',
  array[
    'dashboard', 'program', 'program_points', 'program_stamps',
    'customers', 'manual_customer_add', 'qr_enrollment', 'scanner',
    'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install'
  ],
  0, 0, 0, 0, 'standard', null, true, true
)
on conflict do nothing;

insert into public.tenant_subscriptions (tenant_id, offer_id, status)
select tenant.id, offer.id, 'active'
  from public.tenants tenant
  cross join public.subscription_offers offer
 where offer.is_system = true
on conflict (tenant_id) do nothing;


revoke all on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) from public, anon;
revoke all on function public.admin_set_subscription_offer_status(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_subscription_offer(uuid) from public, anon;
revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
revoke all on function public.merchant_has_feature(text) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) to authenticated;
grant execute on function public.admin_set_subscription_offer_status(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_subscription_offer(uuid) to authenticated;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;
grant execute on function public.merchant_has_feature(text) to authenticated;

commit;
) then
    raise exception 'Invalid email address' using errcode = '22023';
  end if;
  if p_birth_date is not null and (p_birth_date > current_date or p_birth_date < date '1900-01-01') then
    raise exception 'Invalid birth date' using errcode = '22023';
  end if;

  select t.id, lp.id, mbs.settings
    into v_tenant_id, v_program_id, v_settings
  from public.tenants t
  join public.loyalty_programs lp on lp.tenant_id = t.id and lp.is_active = true
  join public.merchant_branding_settings mbs on mbs.tenant_id = t.id
  where t.slug = lower(trim(p_slug))
    and t.status = 'active'
    and mbs.enrollment_enabled = true
    and public.tenant_has_feature(t.id, 'qr_enrollment')
  order by lp.created_at asc
  limit 1;

  if v_tenant_id is null then
    raise exception 'Enrollment is not available' using errcode = 'P0002';
  end if;

  if coalesce((v_settings->>'askEmail')::boolean, false) and v_email is null then
    raise exception 'Email is required' using errcode = '22023';
  end if;
  if coalesce((v_settings->>'askBirthDate')::boolean, false) and p_birth_date is null then
    raise exception 'Birth date is required' using errcode = '22023';
  end if;

  insert into public.customers (tenant_id, full_name, phone, email, birth_date)
  values (v_tenant_id, v_name, v_phone, v_email, p_birth_date)
  returning id into v_customer_id;

  insert into public.loyalty_cards (tenant_id, customer_id, loyalty_program_id)
  values (v_tenant_id, v_customer_id, v_program_id)
  returning qr_token, public_token into v_qr_token, v_public_token;

  return jsonb_build_object('publicToken', v_public_token, 'qrToken', v_qr_token);
exception
  when unique_violation then
    raise exception 'This phone number is already registered for this merchant' using errcode = '23505';
end;
$;

create or replace function public.public_get_loyalty_card(p_public_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $
  select jsonb_build_object(
    'tenantName', t.name,
    'customerName', c.full_name,
    'programName', lp.name,
    'programType', lp.program_type,
    'stampsTarget', lp.stamps_target,
    'pointsBalance', lc.points_balance,
    'stampsBalance', lc.stamps_balance,
    'qrToken', lc.qr_token,
    'cardStatus', lc.status,
    'logoUrl', mbs.logo_url,
    'settings', case
      when public.tenant_has_feature(t.id, 'pwa_install') then coalesce(mbs.settings, '{}'::jsonb)
      else jsonb_set(coalesce(mbs.settings, '{}'::jsonb), '{showInstallButton}', 'false'::jsonb, true)
    end,
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', r.name,
        'description', r.description,
        'pointsCost', r.points_cost,
        'stampsCost', r.stamps_cost
      ) order by r.created_at asc)
      from public.rewards r
      where r.tenant_id = lc.tenant_id
        and r.loyalty_program_id = lc.loyalty_program_id
        and r.is_active = true
    ), '[]'::jsonb)
  )
  from public.loyalty_cards lc
  join public.customers c on c.id = lc.customer_id and c.tenant_id = lc.tenant_id
  join public.tenants t on t.id = lc.tenant_id and t.status = 'active'
  join public.loyalty_programs lp on lp.id = lc.loyalty_program_id and lp.tenant_id = lc.tenant_id
  left join public.merchant_branding_settings mbs on mbs.tenant_id = lc.tenant_id
  where lc.public_token = p_public_token
  limit 1;
$;

-- Preserve current merchants' access during rollout. New merchants must receive
-- an explicitly selected offer from the Super Admin before feature access is granted.
insert into public.subscription_offers (
  name, description, features, monthly_price, annual_price,
  monthly_discount_percent, annual_discount_percent,
  offer_type, tenant_id, is_active, is_system
)
values (
  'Accès historique Fidigo',
  'Offre technique de transition pour les commerces déjà présents avant la gestion des abonnements.',
  array[
    'dashboard', 'program', 'program_points', 'program_stamps',
    'customers', 'manual_customer_add', 'qr_enrollment', 'scanner',
    'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install'
  ],
  0, 0, 0, 0, 'standard', null, true, true
)
on conflict do nothing;

insert into public.tenant_subscriptions (tenant_id, offer_id, status)
select tenant.id, offer.id, 'active'
  from public.tenants tenant
  cross join public.subscription_offers offer
 where offer.is_system = true
on conflict (tenant_id) do nothing;


revoke all on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) from public, anon;
revoke all on function public.admin_set_subscription_offer_status(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_subscription_offer(uuid) from public, anon;
revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
revoke all on function public.merchant_has_feature(text) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) to authenticated;
grant execute on function public.admin_set_subscription_offer_status(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_subscription_offer(uuid) to authenticated;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;
grant execute on function public.merchant_has_feature(text) to authenticated;

commit;
) then
    raise exception 'Invalid customer email' using errcode = '22023';
  end if;

  select tm.tenant_id, lp.id
    into v_tenant_id, v_program_id
  from public.tenant_members tm
  join public.tenants t on t.id = tm.tenant_id and t.status = 'active'
  join public.loyalty_programs lp on lp.tenant_id = tm.tenant_id and lp.is_active
  where tm.user_id = v_user_id and tm.status = 'active'
  order by tm.created_at desc, lp.created_at asc
  limit 1;
  if not found then
    raise exception 'No active merchant program found' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'manual_customer_add') then
    raise exception 'Manual customer creation is not included in this offer' using errcode = '42501';
  end if;

  insert into public.customers (tenant_id, full_name, phone, email, birth_date, created_by_user_id)
  values (v_tenant_id, trim(p_full_name), v_phone, v_email, p_birth_date, v_user_id)
  returning id into v_customer_id;

  insert into public.loyalty_cards (tenant_id, customer_id, loyalty_program_id)
  values (v_tenant_id, v_customer_id, v_program_id)
  returning id into v_card_id;
  return v_card_id;
end;
$customer$;

create or replace function public.merchant_create_reward(
  p_name text,
  p_description text,
  p_cost integer
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $reward$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_program_id uuid;
  v_program_type text;
  v_reward_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_name is null or char_length(trim(p_name)) not between 1 and 120 then
    raise exception 'Invalid reward name' using errcode = '22023';
  end if;
  if p_cost is null or p_cost < 1 or p_cost > 1000000 then
    raise exception 'Invalid reward cost' using errcode = '22023';
  end if;

  select tm.tenant_id, lp.id, lp.program_type
    into v_tenant_id, v_program_id, v_program_type
  from public.tenant_members tm
  join public.tenants t on t.id = tm.tenant_id and t.status = 'active'
  join public.loyalty_programs lp on lp.tenant_id = tm.tenant_id and lp.is_active
  where tm.user_id = v_user_id and tm.status = 'active'
  order by tm.created_at desc, lp.created_at asc
  limit 1;
  if not found then
    raise exception 'No active merchant program found' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'rewards')
     or not public.tenant_has_feature(v_tenant_id, case when v_program_type = 'points' then 'program_points' else 'program_stamps' end) then
    raise exception 'Reward management is not included in this offer' using errcode = '42501';
  end if;

  insert into public.rewards (tenant_id, loyalty_program_id, name, description, points_cost, stamps_cost)
  values (
    v_tenant_id, v_program_id, trim(p_name),
    nullif(left(trim(coalesce(p_description, '')), 240), ''),
    case when v_program_type = 'points' then p_cost else null end,
    case when v_program_type = 'stamps' then p_cost else null end
  ) returning id into v_reward_id;
  return v_reward_id;
end;
$reward$;

create or replace function public.merchant_add_points(
  p_loyalty_card_id uuid,
  p_points integer,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_program_id uuid;
  v_transaction_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_loyalty_card_id is null or p_points is null or p_points <= 0 or p_points > 1000000 then
    raise exception 'Invalid points operation' using errcode = '22023';
  end if;

  select c.tenant_id, c.loyalty_program_id
    into v_tenant_id, v_program_id
  from public.loyalty_cards c
  join public.tenants t on t.id = c.tenant_id and t.status = 'active'
  join public.tenant_members tm on tm.tenant_id = c.tenant_id
    and tm.user_id = v_user_id and tm.status = 'active'
  join public.loyalty_programs lp on lp.id = c.loyalty_program_id
    and lp.tenant_id = c.tenant_id and lp.program_type = 'points' and lp.is_active
  where c.id = p_loyalty_card_id and c.status = 'active'
  for update of c;

  if not found then
    raise exception 'Active points card not found for this merchant' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'scanner') or not public.tenant_has_feature(v_tenant_id, 'program_points') then
    raise exception 'Points operations are not included in this offer' using errcode = '42501';
  end if;

  update public.loyalty_cards
  set points_balance = points_balance + p_points, updated_at = now()
  where id = p_loyalty_card_id and tenant_id = v_tenant_id;

  insert into public.loyalty_transactions (
    tenant_id, loyalty_card_id, transaction_type, points_delta,
    note, performed_by_user_id
  ) values (
    v_tenant_id, p_loyalty_card_id, 'earn_points', p_points,
    nullif(left(trim(coalesce(p_note, '')), 240), ''), v_user_id
  ) returning id into v_transaction_id;

  return v_transaction_id;
end;
$;

create or replace function public.merchant_add_stamp(
  p_loyalty_card_id uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_transaction_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_loyalty_card_id is null then
    raise exception 'Invalid loyalty card' using errcode = '22023';
  end if;

  select c.tenant_id into v_tenant_id
  from public.loyalty_cards c
  join public.tenants t on t.id = c.tenant_id and t.status = 'active'
  join public.tenant_members tm on tm.tenant_id = c.tenant_id
    and tm.user_id = v_user_id and tm.status = 'active'
  join public.loyalty_programs lp on lp.id = c.loyalty_program_id
    and lp.tenant_id = c.tenant_id and lp.program_type = 'stamps' and lp.is_active
  where c.id = p_loyalty_card_id and c.status = 'active'
  for update of c;

  if not found then
    raise exception 'Active stamps card not found for this merchant' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'scanner') or not public.tenant_has_feature(v_tenant_id, 'program_stamps') then
    raise exception 'Stamp operations are not included in this offer' using errcode = '42501';
  end if;

  update public.loyalty_cards
  set stamps_balance = stamps_balance + 1, updated_at = now()
  where id = p_loyalty_card_id and tenant_id = v_tenant_id;

  insert into public.loyalty_transactions (
    tenant_id, loyalty_card_id, transaction_type, stamps_delta,
    note, performed_by_user_id
  ) values (
    v_tenant_id, p_loyalty_card_id, 'earn_stamp', 1,
    nullif(left(trim(coalesce(p_note, '')), 240), ''), v_user_id
  ) returning id into v_transaction_id;

  return v_transaction_id;
end;
$;

create or replace function public.merchant_redeem_reward(
  p_loyalty_card_id uuid,
  p_reward_id uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_program_id uuid;
  v_program_type text;
  v_points_cost integer;
  v_stamps_cost integer;
  v_transaction_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_loyalty_card_id is null or p_reward_id is null then
    raise exception 'Invalid redemption request' using errcode = '22023';
  end if;

  select c.tenant_id, c.loyalty_program_id, lp.program_type
    into v_tenant_id, v_program_id, v_program_type
  from public.loyalty_cards c
  join public.tenants t on t.id = c.tenant_id and t.status = 'active'
  join public.tenant_members tm on tm.tenant_id = c.tenant_id
    and tm.user_id = v_user_id and tm.status = 'active'
  join public.loyalty_programs lp on lp.id = c.loyalty_program_id
    and lp.tenant_id = c.tenant_id and lp.is_active
  where c.id = p_loyalty_card_id and c.status = 'active'
  for update of c;

  if not found then
    raise exception 'Active loyalty card not found for this merchant' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'scanner')
     or not public.tenant_has_feature(v_tenant_id, 'rewards')
     or not public.tenant_has_feature(v_tenant_id, case when v_program_type = 'points' then 'program_points' else 'program_stamps' end) then
    raise exception 'Reward redemption is not included in this offer' using errcode = '42501';
  end if;

  select r.points_cost, r.stamps_cost
    into v_points_cost, v_stamps_cost
  from public.rewards r
  where r.id = p_reward_id
    and r.tenant_id = v_tenant_id
    and r.loyalty_program_id = v_program_id
    and r.is_active
  for update;

  if not found then
    raise exception 'Active reward not found for this loyalty program' using errcode = 'P0002';
  end if;

  if v_program_type = 'points' then
    if v_points_cost is null then
      raise exception 'Reward is not configured for points' using errcode = '22023';
    end if;
    update public.loyalty_cards
    set points_balance = points_balance - v_points_cost, updated_at = now()
    where id = p_loyalty_card_id and tenant_id = v_tenant_id
      and points_balance >= v_points_cost;
    if not found then
      raise exception 'Insufficient points balance' using errcode = '22023';
    end if;
  elsif v_program_type = 'stamps' then
    if v_stamps_cost is null then
      raise exception 'Reward is not configured for stamps' using errcode = '22023';
    end if;
    update public.loyalty_cards
    set stamps_balance = stamps_balance - v_stamps_cost, updated_at = now()
    where id = p_loyalty_card_id and tenant_id = v_tenant_id
      and stamps_balance >= v_stamps_cost;
    if not found then
      raise exception 'Insufficient stamps balance' using errcode = '22023';
    end if;
  else
    raise exception 'Unsupported loyalty program type' using errcode = '22023';
  end if;

  insert into public.loyalty_transactions (
    tenant_id, loyalty_card_id, reward_id, transaction_type,
    points_delta, stamps_delta, note, performed_by_user_id
  ) values (
    v_tenant_id, p_loyalty_card_id, p_reward_id, 'redeem',
    case when v_program_type = 'points' then -v_points_cost else 0 end,
    case when v_program_type = 'stamps' then -v_stamps_cost else 0 end,
    nullif(left(trim(coalesce(p_note, '')), 240), ''), v_user_id
  ) returning id into v_transaction_id;

  return v_transaction_id;
end;
$;

create or replace function public.merchant_set_loyalty_card_status(
  p_loyalty_card_id uuid,
  p_status text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_loyalty_card_id is null or p_status is null or p_status not in ('active', 'blocked') then
    raise exception 'Invalid loyalty card status request' using errcode = '22023';
  end if;

  select c.tenant_id
    into v_tenant_id
  from public.loyalty_cards c
  join public.tenants t
    on t.id = c.tenant_id and t.status = 'active'
  join public.tenant_members tm
    on tm.tenant_id = c.tenant_id
   and tm.user_id = v_user_id
   and tm.status = 'active'
  where c.id = p_loyalty_card_id
  for update of c;

  if not found then
    raise exception 'Loyalty card not found for this merchant' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'customers') then
    raise exception 'Customer management is not included in this offer' using errcode = '42501';
  end if;

  update public.loyalty_cards
  set status = p_status,
      updated_at = now()
  where id = p_loyalty_card_id
    and tenant_id = v_tenant_id;

  return p_loyalty_card_id;
end;
$;

create or replace function public.merchant_update_reward(
  p_reward_id uuid,
  p_name text,
  p_description text,
  p_cost integer,
  p_is_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_program_id uuid;
  v_program_type text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_reward_id is null
    or p_name is null
    or char_length(trim(p_name)) not between 1 and 120
    or p_cost is null or p_cost < 1 or p_cost > 1000000
    or p_is_active is null then
    raise exception 'Invalid reward details' using errcode = '22023';
  end if;

  select r.tenant_id, r.loyalty_program_id, lp.program_type
    into v_tenant_id, v_program_id, v_program_type
  from public.rewards r
  join public.tenants t on t.id = r.tenant_id and t.status = 'active'
  join public.tenant_members tm on tm.tenant_id = r.tenant_id
    and tm.user_id = v_user_id and tm.status = 'active'
  join public.loyalty_programs lp on lp.id = r.loyalty_program_id
    and lp.tenant_id = r.tenant_id
  where r.id = p_reward_id
  for update of r;

  if not found then
    raise exception 'Reward not found for this merchant' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'rewards') then
    raise exception 'Reward management is not included in this offer' using errcode = '42501';
  end if;

  update public.rewards
  set name = trim(p_name),
      description = nullif(left(trim(coalesce(p_description, '')), 240), ''),
      points_cost = case when v_program_type = 'points' then p_cost else null end,
      stamps_cost = case when v_program_type = 'stamps' then p_cost else null end,
      is_active = p_is_active,
      updated_at = now()
  where id = p_reward_id and tenant_id = v_tenant_id
    and loyalty_program_id = v_program_id;

  return p_reward_id;
end;
$;

create or replace function public.merchant_delete_reward(p_reward_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_reward_id is null then
    raise exception 'Invalid reward' using errcode = '22023';
  end if;

  select r.tenant_id into v_tenant_id
  from public.rewards r
  join public.tenants t on t.id = r.tenant_id and t.status = 'active'
  join public.tenant_members tm on tm.tenant_id = r.tenant_id
    and tm.user_id = v_user_id and tm.status = 'active'
  where r.id = p_reward_id
  for update of r;

  if not found then
    raise exception 'Reward not found for this merchant' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'rewards') then
    raise exception 'Reward management is not included in this offer' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.loyalty_transactions lt
    where lt.tenant_id = v_tenant_id and lt.reward_id = p_reward_id
  ) then
    raise exception 'Reward has transaction history; deactivate it instead of deleting' using errcode = '23503';
  end if;

  delete from public.rewards
  where id = p_reward_id and tenant_id = v_tenant_id;

  return p_reward_id;
end;
$;

create or replace function public.merchant_get_card_by_qr(p_qr_token uuid)
returns table (
  card_id uuid,
  customer_name text,
  customer_phone text,
  points_balance integer,
  stamps_balance integer,
  card_status text,
  program_type text,
  stamps_target integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_qr_token is null then
    raise exception 'Invalid QR token' using errcode = '22023';
  end if;

  return query
  select c.id, cu.full_name, cu.phone, c.points_balance, c.stamps_balance,
         c.status, lp.program_type, lp.stamps_target
  from public.loyalty_cards c
  join public.customers cu on cu.id = c.customer_id and cu.tenant_id = c.tenant_id
  join public.loyalty_programs lp on lp.id = c.loyalty_program_id and lp.tenant_id = c.tenant_id
  join public.tenants t on t.id = c.tenant_id and t.status = 'active'
  join public.tenant_members tm on tm.tenant_id = c.tenant_id
    and tm.user_id = v_user_id and tm.status = 'active'
  where c.qr_token = p_qr_token
    and public.tenant_has_feature(c.tenant_id, 'scanner')
    and public.tenant_has_feature(c.tenant_id, case when lp.program_type = 'points' then 'program_points' else 'program_stamps' end)
  limit 1;

  if not found then
    raise exception 'QR card not found for this merchant' using errcode = 'P0002';
  end if;
end;
$;

-- Public QR enrollment is available only when both the merchant enables it
-- and the active subscription contains the qr_enrollment entitlement.
create or replace function public.public_get_enrollment_config(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $
declare
  v_result jsonb;
begin
  if p_slug is null or char_length(trim(p_slug)) < 3 then
    return null;
  end if;

  select jsonb_build_object(
    'tenantName', t.name,
    'tenantSlug', t.slug,
    'programName', lp.name,
    'programType', lp.program_type,
    'stampsTarget', lp.stamps_target,
    'logoUrl', mbs.logo_url,
    'settings', coalesce(mbs.settings, '{}'::jsonb)
  )
  into v_result
  from public.tenants t
  join public.loyalty_programs lp on lp.tenant_id = t.id and lp.is_active = true
  join public.merchant_branding_settings mbs on mbs.tenant_id = t.id
  where t.slug = lower(trim(p_slug))
    and t.status = 'active'
    and mbs.enrollment_enabled = true
    and public.tenant_has_feature(t.id, 'qr_enrollment')
  order by lp.created_at asc
  limit 1;

  return v_result;
end;
$;

create or replace function public.public_register_customer(
  p_slug text,
  p_full_name text,
  p_phone text,
  p_email text default null,
  p_birth_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_tenant_id uuid;
  v_program_id uuid;
  v_settings jsonb;
  v_customer_id uuid;
  v_qr_token uuid;
  v_public_token uuid;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_name text := trim(coalesce(p_full_name, ''));
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if char_length(v_name) not between 2 and 120 then
    raise exception 'Invalid customer name' using errcode = '22023';
  end if;
  if v_phone !~ '^[0-9]{8} New merchants must receive
-- an explicitly selected offer from the Super Admin before feature access is granted.
insert into public.subscription_offers (
  name, description, features, monthly_price, annual_price,
  monthly_discount_percent, annual_discount_percent,
  offer_type, tenant_id, is_active, is_system
)
values (
  'Accès historique Fidigo',
  'Offre technique de transition pour les commerces déjà présents avant la gestion des abonnements.',
  array[
    'dashboard', 'program', 'program_points', 'program_stamps',
    'customers', 'manual_customer_add', 'qr_enrollment', 'scanner',
    'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install'
  ],
  0, 0, 0, 0, 'standard', null, true, true
)
on conflict do nothing;

insert into public.tenant_subscriptions (tenant_id, offer_id, status)
select tenant.id, offer.id, 'active'
  from public.tenants tenant
  cross join public.subscription_offers offer
 where offer.is_system = true
on conflict (tenant_id) do nothing;


revoke all on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) from public, anon;
revoke all on function public.admin_set_subscription_offer_status(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_subscription_offer(uuid) from public, anon;
revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
revoke all on function public.tenant_has_feature(uuid, text) from public, anon;
revoke all on function public.merchant_has_feature(text) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) to authenticated;
grant execute on function public.admin_set_subscription_offer_status(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_subscription_offer(uuid) to authenticated;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;
grant execute on function public.tenant_has_feature(uuid, text) to anon, authenticated;
grant execute on function public.merchant_has_feature(text) to authenticated;

commit;
 then
    raise exception 'Invalid Tunisian phone number' using errcode = '22023';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+ New merchants must receive
-- an explicitly selected offer from the Super Admin before feature access is granted.
insert into public.subscription_offers (
  name, description, features, monthly_price, annual_price,
  monthly_discount_percent, annual_discount_percent,
  offer_type, tenant_id, is_active, is_system
)
values (
  'Accès historique Fidigo',
  'Offre technique de transition pour les commerces déjà présents avant la gestion des abonnements.',
  array[
    'dashboard', 'program', 'program_points', 'program_stamps',
    'customers', 'manual_customer_add', 'qr_enrollment', 'scanner',
    'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install'
  ],
  0, 0, 0, 0, 'standard', null, true, true
)
on conflict do nothing;

insert into public.tenant_subscriptions (tenant_id, offer_id, status)
select tenant.id, offer.id, 'active'
  from public.tenants tenant
  cross join public.subscription_offers offer
 where offer.is_system = true
on conflict (tenant_id) do nothing;


revoke all on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) from public, anon;
revoke all on function public.admin_set_subscription_offer_status(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_subscription_offer(uuid) from public, anon;
revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
revoke all on function public.merchant_has_feature(text) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) to authenticated;
grant execute on function public.admin_set_subscription_offer_status(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_subscription_offer(uuid) to authenticated;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;
grant execute on function public.merchant_has_feature(text) to authenticated;

commit;
) then
    raise exception 'Invalid email address' using errcode = '22023';
  end if;
  if p_birth_date is not null and (p_birth_date > current_date or p_birth_date < date '1900-01-01') then
    raise exception 'Invalid birth date' using errcode = '22023';
  end if;

  select t.id, lp.id, mbs.settings
    into v_tenant_id, v_program_id, v_settings
  from public.tenants t
  join public.loyalty_programs lp on lp.tenant_id = t.id and lp.is_active = true
  join public.merchant_branding_settings mbs on mbs.tenant_id = t.id
  where t.slug = lower(trim(p_slug))
    and t.status = 'active'
    and mbs.enrollment_enabled = true
    and public.tenant_has_feature(t.id, 'qr_enrollment')
  order by lp.created_at asc
  limit 1;

  if v_tenant_id is null then
    raise exception 'Enrollment is not available' using errcode = 'P0002';
  end if;

  if coalesce((v_settings->>'askEmail')::boolean, false) and v_email is null then
    raise exception 'Email is required' using errcode = '22023';
  end if;
  if coalesce((v_settings->>'askBirthDate')::boolean, false) and p_birth_date is null then
    raise exception 'Birth date is required' using errcode = '22023';
  end if;

  insert into public.customers (tenant_id, full_name, phone, email, birth_date)
  values (v_tenant_id, v_name, v_phone, v_email, p_birth_date)
  returning id into v_customer_id;

  insert into public.loyalty_cards (tenant_id, customer_id, loyalty_program_id)
  values (v_tenant_id, v_customer_id, v_program_id)
  returning qr_token, public_token into v_qr_token, v_public_token;

  return jsonb_build_object('publicToken', v_public_token, 'qrToken', v_qr_token);
exception
  when unique_violation then
    raise exception 'This phone number is already registered for this merchant' using errcode = '23505';
end;
$;

create or replace function public.public_get_loyalty_card(p_public_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $
  select jsonb_build_object(
    'tenantName', t.name,
    'customerName', c.full_name,
    'programName', lp.name,
    'programType', lp.program_type,
    'stampsTarget', lp.stamps_target,
    'pointsBalance', lc.points_balance,
    'stampsBalance', lc.stamps_balance,
    'qrToken', lc.qr_token,
    'cardStatus', lc.status,
    'logoUrl', mbs.logo_url,
    'settings', case
      when public.tenant_has_feature(t.id, 'pwa_install') then coalesce(mbs.settings, '{}'::jsonb)
      else jsonb_set(coalesce(mbs.settings, '{}'::jsonb), '{showInstallButton}', 'false'::jsonb, true)
    end,
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', r.name,
        'description', r.description,
        'pointsCost', r.points_cost,
        'stampsCost', r.stamps_cost
      ) order by r.created_at asc)
      from public.rewards r
      where r.tenant_id = lc.tenant_id
        and r.loyalty_program_id = lc.loyalty_program_id
        and r.is_active = true
    ), '[]'::jsonb)
  )
  from public.loyalty_cards lc
  join public.customers c on c.id = lc.customer_id and c.tenant_id = lc.tenant_id
  join public.tenants t on t.id = lc.tenant_id and t.status = 'active'
  join public.loyalty_programs lp on lp.id = lc.loyalty_program_id and lp.tenant_id = lc.tenant_id
  left join public.merchant_branding_settings mbs on mbs.tenant_id = lc.tenant_id
  where lc.public_token = p_public_token
  limit 1;
$;

-- Preserve current merchants' access during rollout. New merchants must receive
-- an explicitly selected offer from the Super Admin before feature access is granted.
insert into public.subscription_offers (
  name, description, features, monthly_price, annual_price,
  monthly_discount_percent, annual_discount_percent,
  offer_type, tenant_id, is_active, is_system
)
values (
  'Accès historique Fidigo',
  'Offre technique de transition pour les commerces déjà présents avant la gestion des abonnements.',
  array[
    'dashboard', 'program', 'program_points', 'program_stamps',
    'customers', 'manual_customer_add', 'qr_enrollment', 'scanner',
    'rewards', 'history', 'branding', 'enrollment_customization', 'pwa_install'
  ],
  0, 0, 0, 0, 'standard', null, true, true
)
on conflict do nothing;

insert into public.tenant_subscriptions (tenant_id, offer_id, status)
select tenant.id, offer.id, 'active'
  from public.tenants tenant
  cross join public.subscription_offers offer
 where offer.is_system = true
on conflict (tenant_id) do nothing;


revoke all on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) from public, anon;
revoke all on function public.admin_set_subscription_offer_status(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_subscription_offer(uuid) from public, anon;
revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
revoke all on function public.merchant_has_feature(text) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) to authenticated;
grant execute on function public.admin_set_subscription_offer_status(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_subscription_offer(uuid) to authenticated;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;
grant execute on function public.merchant_has_feature(text) to authenticated;

commit;
