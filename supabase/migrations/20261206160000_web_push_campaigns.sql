-- Fidigo Web Push subscriptions and merchant marketing campaigns.
-- Apply after migration 27. This migration creates the secure data foundation;
-- delivery is performed by the dedicated Supabase Edge Function.

begin;

create table if not exists public.customer_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  customer_id uuid not null,
  endpoint text not null,
  p256dh_key text not null,
  auth_key text not null,
  expiration_time bigint,
  user_agent text,
  consented_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, customer_id)
    references public.customers (tenant_id, id) on delete cascade,
  unique (tenant_id, id),
  unique (tenant_id, customer_id, endpoint),
  check (endpoint ~ '^https://'),
  check (char_length(p256dh_key) between 20 and 200),
  check (char_length(auth_key) between 8 and 100)
);

create index if not exists customer_push_subscriptions_customer_idx
  on public.customer_push_subscriptions (tenant_id, customer_id)
  where revoked_at is null;

create table if not exists public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 80),
  message text not null check (char_length(trim(message)) between 2 and 240),
  target_url text,
  audience_filter jsonb not null default '{}'::jsonb
    check (jsonb_typeof(audience_filter) = 'object'),
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'sending', 'sent', 'partially_sent', 'failed', 'cancelled')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  total_recipients integer not null default 0 check (total_recipients >= 0),
  delivered_count integer not null default 0 check (delivered_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  created_by_user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  check (target_url is null or target_url ~ '^https://')
);

create index if not exists marketing_campaigns_tenant_created_idx
  on public.marketing_campaigns (tenant_id, created_at desc);

create index if not exists marketing_campaigns_scheduled_idx
  on public.marketing_campaigns (scheduled_at)
  where status = 'scheduled';

create table if not exists public.push_campaign_deliveries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  campaign_id uuid not null,
  subscription_id uuid not null,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed', 'expired')),
  provider_status integer,
  error_code text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, campaign_id)
    references public.marketing_campaigns (tenant_id, id) on delete cascade,
  foreign key (tenant_id, subscription_id)
    references public.customer_push_subscriptions (tenant_id, id) on delete cascade,
  unique (campaign_id, subscription_id)
);

create index if not exists push_campaign_deliveries_campaign_idx
  on public.push_campaign_deliveries (tenant_id, campaign_id, status);

alter table public.customer_push_subscriptions enable row level security;
alter table public.marketing_campaigns enable row level security;
alter table public.push_campaign_deliveries enable row level security;

-- No direct table access is granted to browser roles. All writes/reads go
-- through narrowly scoped SECURITY DEFINER RPCs or the trusted Edge Function.
revoke all on public.customer_push_subscriptions from anon, authenticated;
revoke all on public.marketing_campaigns from anon, authenticated;
revoke all on public.push_campaign_deliveries from anon, authenticated;

create or replace function public.public_register_push_subscription(
  p_public_token uuid,
  p_endpoint text,
  p_p256dh_key text,
  p_auth_key text,
  p_expiration_time bigint default null,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_customer_id uuid;
  v_tenant_id uuid;
  v_subscription_id uuid;
begin
  if p_public_token is null
     or p_endpoint is null or p_endpoint !~ '^https://'
     or char_length(p_endpoint) > 2048
     or p_p256dh_key is null or char_length(p_p256dh_key) not between 20 and 200
     or p_auth_key is null or char_length(p_auth_key) not between 8 and 100 then
    raise exception 'Invalid push subscription' using errcode = '22023';
  end if;

  select customer.id, customer.tenant_id
    into v_customer_id, v_tenant_id
    from public.customers customer
   where customer.public_token = p_public_token
   limit 1;

  if v_customer_id is null or v_tenant_id is null then
    raise exception 'Customer card not found' using errcode = 'P0002';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'marketing_campaigns') then
    raise exception 'Web Push is not included in this merchant offer' using errcode = '42501';
  end if;

  insert into public.customer_push_subscriptions (
    tenant_id, customer_id, endpoint, p256dh_key, auth_key,
    expiration_time, user_agent, revoked_at, updated_at
  )
  values (
    v_tenant_id, v_customer_id, p_endpoint, p_p256dh_key, p_auth_key,
    p_expiration_time, left(coalesce(p_user_agent, ''), 500), null, now()
  )
  on conflict (tenant_id, customer_id, endpoint) do update
    set tenant_id = excluded.tenant_id,
        customer_id = excluded.customer_id,
        p256dh_key = excluded.p256dh_key,
        auth_key = excluded.auth_key,
        expiration_time = excluded.expiration_time,
        user_agent = excluded.user_agent,
        revoked_at = null,
        updated_at = now()
  returning id into v_subscription_id;

  return v_subscription_id;
end;
$$;

create or replace function public.public_push_notifications_enabled(p_public_token uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.customers customer
     where customer.public_token = p_public_token
       and public.tenant_has_feature(customer.tenant_id, 'marketing_campaigns')
  );
$$;

create or replace function public.public_has_push_subscription(
  p_public_token uuid,
  p_endpoint text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.customers customer
      join public.customer_push_subscriptions subscription
        on subscription.tenant_id = customer.tenant_id
       and subscription.customer_id = customer.id
     where customer.public_token = p_public_token
       and subscription.endpoint = p_endpoint
       and subscription.revoked_at is null
  );
$$;

create or replace function public.public_revoke_push_subscription(
  p_public_token uuid,
  p_endpoint text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_customer_id uuid;
  v_tenant_id uuid;
begin
  select customer.id, customer.tenant_id
    into v_customer_id, v_tenant_id
    from public.customers customer
   where customer.public_token = p_public_token
   limit 1;

  if v_customer_id is null then return false; end if;

  update public.customer_push_subscriptions
     set revoked_at = now(), updated_at = now()
   where tenant_id = v_tenant_id
     and customer_id = v_customer_id
     and endpoint = p_endpoint
     and revoked_at is null;

  return found;
end;
$$;

create or replace function public.merchant_create_marketing_campaign(
  p_title text,
  p_message text,
  p_target_url text default null,
  p_audience_filter jsonb default '{}'::jsonb,
  p_scheduled_at timestamptz default null,
  p_campaign_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_campaign_id uuid := coalesce(p_campaign_id, gen_random_uuid());
  v_status text := case when p_scheduled_at is null then 'draft' else 'scheduled' end;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_title is null or char_length(trim(p_title)) not between 2 and 80
     or p_message is null or char_length(trim(p_message)) not between 2 and 240
     or (p_target_url is not null and (p_target_url !~ '^https://' or char_length(p_target_url) > 2048))
     or p_audience_filter is null or jsonb_typeof(p_audience_filter) <> 'object'
     or (p_scheduled_at is not null and p_scheduled_at <= now()) then
    raise exception 'Invalid campaign settings' using errcode = '22023';
  end if;

  select membership.tenant_id into v_tenant_id
    from public.tenant_members membership
    join public.tenants tenant on tenant.id = membership.tenant_id and tenant.status = 'active'
   where membership.user_id = v_user_id
     and membership.status = 'active'
     and membership.role in ('owner', 'manager')
   order by membership.created_at desc
   limit 1;

  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'marketing_campaigns') then
    raise exception 'Marketing campaigns are not included in this offer' using errcode = '42501';
  end if;

  insert into public.marketing_campaigns (
    id, tenant_id, title, message, target_url, audience_filter,
    status, scheduled_at, created_by_user_id
  )
  values (
    v_campaign_id, v_tenant_id, trim(p_title), trim(p_message),
    nullif(trim(coalesce(p_target_url, '')), ''), p_audience_filter,
    v_status, p_scheduled_at, v_user_id
  )
  on conflict (tenant_id, id) do update
    set title = excluded.title,
        message = excluded.message,
        target_url = excluded.target_url,
        audience_filter = excluded.audience_filter,
        status = excluded.status,
        scheduled_at = excluded.scheduled_at,
        updated_at = now()
    where marketing_campaigns.status in ('draft', 'scheduled');

  return v_campaign_id;
end;
$$;

create or replace function public.merchant_list_marketing_campaigns()
returns table (
  id uuid,
  title text,
  message text,
  target_url text,
  audience_filter jsonb,
  status text,
  scheduled_at timestamptz,
  sent_at timestamptz,
  total_recipients integer,
  delivered_count integer,
  failed_count integer,
  created_at timestamptz,
  active_subscriptions bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;

  select membership.tenant_id into v_tenant_id
    from public.tenant_members membership
   where membership.user_id = v_user_id
     and membership.status = 'active'
     and membership.role in ('owner', 'manager')
   order by membership.created_at desc
   limit 1;

  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'marketing_campaigns') then
    raise exception 'Marketing campaigns are not included in this offer' using errcode = '42501';
  end if;

  return query
  select campaign.id, campaign.title, campaign.message, campaign.target_url,
         campaign.audience_filter, campaign.status, campaign.scheduled_at,
         campaign.sent_at, campaign.total_recipients, campaign.delivered_count,
         campaign.failed_count, campaign.created_at,
         (select count(*) from public.customer_push_subscriptions subscription
           where subscription.tenant_id = campaign.tenant_id
             and subscription.revoked_at is null)
    from public.marketing_campaigns campaign
   where campaign.tenant_id = v_tenant_id
   order by campaign.created_at desc
   limit 100;
end;
$$;

create or replace function public.merchant_get_marketing_stats()
returns table (
  active_subscriptions bigint,
  total_campaigns bigint,
  total_delivered bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;

  select membership.tenant_id into v_tenant_id
    from public.tenant_members membership
   where membership.user_id = v_user_id
     and membership.status = 'active'
     and membership.role in ('owner', 'manager')
   order by membership.created_at desc
   limit 1;

  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'marketing_campaigns') then
    raise exception 'Marketing campaigns are not included in this offer' using errcode = '42501';
  end if;

  return query
  select
    (select count(*) from public.customer_push_subscriptions subscription
      where subscription.tenant_id = v_tenant_id and subscription.revoked_at is null),
    (select count(*) from public.marketing_campaigns campaign
      where campaign.tenant_id = v_tenant_id),
    (select coalesce(sum(campaign.delivered_count), 0)::bigint from public.marketing_campaigns campaign
      where campaign.tenant_id = v_tenant_id);
end;
$$;

create or replace function public.merchant_cancel_marketing_campaign(p_campaign_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;

  select membership.tenant_id into v_tenant_id
    from public.tenant_members membership
   where membership.user_id = v_user_id
     and membership.status = 'active'
     and membership.role in ('owner', 'manager')
   order by membership.created_at desc
   limit 1;

  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'marketing_campaigns') then
    raise exception 'Marketing campaigns are not included in this offer' using errcode = '42501';
  end if;

  update public.marketing_campaigns
     set status = 'cancelled', updated_at = now()
   where tenant_id = v_tenant_id
     and id = p_campaign_id
     and status in ('draft', 'scheduled');

  return found;
end;
$$;

revoke all on function public.public_register_push_subscription(uuid,text,text,text,bigint,text) from public;
grant execute on function public.public_register_push_subscription(uuid,text,text,text,bigint,text) to anon, authenticated;
revoke all on function public.public_push_notifications_enabled(uuid) from public;\ngrant execute on function public.public_push_notifications_enabled(uuid) to anon, authenticated;\nrevoke all on function public.public_has_push_subscription(uuid,text) from public;\ngrant execute on function public.public_has_push_subscription(uuid,text) to anon, authenticated;\nrevoke all on function public.public_revoke_push_subscription(uuid,text) from public;
grant execute on function public.public_revoke_push_subscription(uuid,text) to anon, authenticated;
revoke all on function public.merchant_create_marketing_campaign(text,text,text,jsonb,timestamptz,uuid) from public, anon;
grant execute on function public.merchant_create_marketing_campaign(text,text,text,jsonb,timestamptz,uuid) to authenticated;
revoke all on function public.merchant_list_marketing_campaigns() from public, anon;\ngrant execute on function public.merchant_list_marketing_campaigns() to authenticated;\nrevoke all on function public.merchant_get_marketing_stats() from public, anon;\ngrant execute on function public.merchant_get_marketing_stats() to authenticated;\nrevoke all on function public.merchant_cancel_marketing_campaign(uuid) from public, anon;
grant execute on function public.merchant_cancel_marketing_campaign(uuid) to authenticated;

commit;
