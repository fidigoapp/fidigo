-- Fidigo: explicit subscription start dates and strict offer entitlement.
-- Apply after 20261205190000_fix_admin_workspace_tenant_ambiguity.sql.

begin;

alter table public.tenant_subscriptions
  add column if not exists starts_on date;

update public.tenant_subscriptions
   set starts_on = coalesce(starts_on, (assigned_at at time zone 'Africa/Tunis')::date, current_date)
 where starts_on is null;

-- Remove the hidden transition entitlement: every existing merchant must now
-- receive a visible commercial offer before entering the merchant workspace.
delete from public.tenant_subscriptions subscription
 using public.subscription_offers offer
 where offer.id = subscription.offer_id
   and offer.is_system = true;

update public.subscription_offers
   set features = array['dashboard']::text[] || features
 where not ('dashboard' = any(features));

alter table public.tenant_subscriptions
  alter column starts_on set default current_date,
  alter column starts_on set not null;

drop function if exists public.admin_assign_subscription_offer(uuid, uuid, text);

create function public.admin_assign_subscription_offer(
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

  insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata)
  values (v_actor, 'subscription_offer.assigned', 'tenant', p_tenant_id::text,
    jsonb_build_object(
      'offer_id', p_offer_id,
      'offer_name', v_offer.name,
      'billing_interval', p_billing_interval,
      'starts_on', p_start_date
    ));
end;
$$;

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
       and offer.is_active = true
       and tenant.status = 'active'
       and p_feature_key = any(offer.features)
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
    select offer.features
      from public.tenant_members membership
      join public.tenants tenant on tenant.id = membership.tenant_id
      join public.tenant_subscriptions subscription on subscription.tenant_id = tenant.id
      join public.subscription_offers offer on offer.id = subscription.offer_id
     where membership.user_id = auth.uid()
       and membership.status = 'active'
       and tenant.status = 'active'
       and subscription.status = 'active'
       and subscription.starts_on <= (now() at time zone 'Africa/Tunis')::date
       and offer.is_active = true
     order by membership.created_at desc
     limit 1
  ), '{}'::text[]);
$$;

revoke all on function public.admin_assign_subscription_offer(uuid, uuid, text, date) from public, anon;
revoke all on function public.tenant_has_feature(uuid, text) from public, anon;
revoke all on function public.merchant_get_feature_access() from public, anon;
grant execute on function public.admin_assign_subscription_offer(uuid, uuid, text, date) to authenticated;
grant execute on function public.tenant_has_feature(uuid, text) to authenticated;
grant execute on function public.merchant_get_feature_access() to authenticated;

commit;
