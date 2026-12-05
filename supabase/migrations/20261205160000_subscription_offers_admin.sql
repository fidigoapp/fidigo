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

alter table public.subscription_offers enable row level security;

drop policy if exists "Platform admins read subscription offers" on public.subscription_offers;
create policy "Platform admins read subscription offers"
  on public.subscription_offers for select to authenticated
  using (public.is_platform_admin());

revoke all on public.subscription_offers from anon, authenticated;
grant select on public.subscription_offers to authenticated;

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
     or exists (select 1 from unnest(p_features) f where char_length(trim(f)) not between 1 and 120) then
    raise exception 'Invalid offer features' using errcode = '22023';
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

  return v_offer_id;
end;
$$;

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

revoke all on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) from public, anon;
revoke all on function public.admin_set_subscription_offer_status(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_subscription_offer(uuid) from public, anon;
grant execute on function public.admin_upsert_subscription_offer(uuid, text, text, text[], numeric, numeric, numeric, numeric, text, uuid, boolean) to authenticated;
grant execute on function public.admin_set_subscription_offer_status(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_subscription_offer(uuid) to authenticated;

commit;
