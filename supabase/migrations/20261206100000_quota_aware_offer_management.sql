-- Fidigo: quota-aware Super Admin offer management RPCs.
-- Apply after 20261206090000_subscription_usage_limits.sql.

begin;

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
  p_is_active boolean,
  p_max_programs integer,
  p_max_customers integer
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
  if p_max_programs is not null and p_max_programs not between 1 and 1000000 then
    raise exception 'Maximum program count must be between 1 and 1000000, or NULL for unlimited' using errcode = '22023';
  end if;
  if p_max_customers is not null and p_max_customers not between 1 and 100000000 then
    raise exception 'Maximum customer count must be between 1 and 100000000, or NULL for unlimited' using errcode = '22023';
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
      monthly_discount_percent, annual_discount_percent, offer_type, tenant_id,
      is_active, max_programs, max_customers
    ) values (
      trim(p_name), trim(p_description), p_features, p_monthly_price, p_annual_price,
      p_monthly_discount_percent, p_annual_discount_percent, p_offer_type, p_tenant_id,
      coalesce(p_is_active, true), p_max_programs, p_max_customers
    ) returning id into v_offer_id;

    insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
    values (v_actor, 'subscription_offer.created', 'subscription_offer', v_offer_id::text,
      jsonb_build_object('name', trim(p_name), 'offer_type', p_offer_type, 'tenant_id', p_tenant_id,
        'max_programs', p_max_programs, 'max_customers', p_max_customers));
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
           is_active = coalesce(p_is_active, true),
           max_programs = p_max_programs,
           max_customers = p_max_customers,
           updated_at = now()
     where id = p_offer_id returning id into v_offer_id;

    insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
    values (v_actor, 'subscription_offer.updated', 'subscription_offer', v_offer_id::text,
      jsonb_build_object('name', trim(p_name), 'offer_type', p_offer_type, 'tenant_id', p_tenant_id,
        'max_programs', p_max_programs, 'max_customers', p_max_customers));
  end if;

  return v_offer_id;
end;
$$;

revoke all on function public.admin_upsert_subscription_offer(uuid,text,text,text[],numeric,numeric,numeric,numeric,text,uuid,boolean,integer,integer) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid,text,text,text[],numeric,numeric,numeric,numeric,text,uuid,boolean,integer,integer) to authenticated;

-- Keep custom-offer creation and its initial subscription assignment atomic.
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
  p_start_date date,
  p_max_programs integer,
  p_max_customers integer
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
    p_monthly_discount_percent, p_annual_discount_percent, p_offer_type, p_tenant_id,
    p_is_active, p_max_programs, p_max_customers
  );

  if coalesce(p_is_active, true)
     and (v_previous_offer_id is null or v_previous_offer_id <> v_offer_id) then
    perform public.admin_assign_subscription_offer(
      p_tenant_id, v_offer_id, p_billing_interval, p_start_date
    );
  end if;
  return v_offer_id;
end;
$$;

revoke all on function public.admin_upsert_and_assign_custom_subscription_offer(uuid,text,text,text[],numeric,numeric,numeric,numeric,text,uuid,boolean,text,date,integer,integer) from public, anon;
grant execute on function public.admin_upsert_and_assign_custom_subscription_offer(uuid,text,text,text[],numeric,numeric,numeric,numeric,text,uuid,boolean,text,date,integer,integer) to authenticated;

commit;
