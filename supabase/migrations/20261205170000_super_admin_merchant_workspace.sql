-- Fidigo: explicit, audited Super Admin workspace access for merchant backoffices.
-- Apply after 20261205160000_subscription_offers_admin.sql.
-- Access is temporary, tenant-scoped, expires after two hours, and is never a
-- merchant credential/session. The temporary membership is explicitly tagged.

begin;

alter table public.tenant_members
  add column if not exists is_platform_admin_access boolean not null default false;

alter table public.tenant_members
  drop constraint if exists tenant_members_role_check;

alter table public.tenant_members
  add constraint tenant_members_role_check
  check (role in ('owner', 'manager', 'staff', 'platform_admin'));

alter table public.tenant_members
  drop constraint if exists tenant_members_platform_admin_access_check;

alter table public.tenant_members
  add constraint tenant_members_platform_admin_access_check
  check (is_platform_admin_access = (role = 'platform_admin'));

create table if not exists public.platform_admin_workspace_sessions (
  admin_user_id uuid primary key references auth.users(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  created_membership boolean not null default false,
  previous_role text,
  previous_status text,
  previous_created_at timestamptz,
  previous_is_platform_admin_access boolean,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint platform_admin_workspace_expiry_check check (expires_at > started_at)
);

create index if not exists platform_admin_workspace_tenant_idx
  on public.platform_admin_workspace_sessions (tenant_id, expires_at);

alter table public.platform_admin_workspace_sessions enable row level security;
revoke all on public.platform_admin_workspace_sessions from anon, authenticated;

-- An admin's temporary support membership is valid only while the matching
-- server-created workspace session is active and the admin account is enabled.
create or replace function public.is_active_tenant_member(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.tenant_members tm
      join public.tenants tenant on tenant.id = tm.tenant_id
     where tm.tenant_id = p_tenant_id
       and tm.user_id = auth.uid()
       and tm.status = 'active'
       and tenant.status = 'active'
       and (
         tm.is_platform_admin_access = false
         or (
           public.is_platform_admin()
           and exists (
             select 1
               from public.platform_admin_workspace_sessions session
              where session.admin_user_id = auth.uid()
                and session.tenant_id = p_tenant_id
                and session.expires_at > now()
           )
         )
       )
  );
$$;

revoke all on function public.is_active_tenant_member(uuid) from public, anon;
grant execute on function public.is_active_tenant_member(uuid) to authenticated;

create or replace function public.admin_start_merchant_workspace(p_tenant_id uuid)
returns table (tenant_id uuid, tenant_name text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin_id uuid := auth.uid();
  v_tenant_name text;
  v_existing_status text;
  v_existing_role text;
  v_existing_created_at timestamptz;
  v_existing_admin_access boolean;
  v_created_membership boolean := false;
  v_previous public.platform_admin_workspace_sessions%rowtype;
begin
  if v_admin_id is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if p_tenant_id is null then
    raise exception 'Merchant is required' using errcode = '22023';
  end if;

  select tenant.name into v_tenant_name
    from public.tenants tenant
   where tenant.id = p_tenant_id
     and tenant.status = 'active';
  if not found then
    raise exception 'Only active merchants can be opened from the workspace' using errcode = '42501';
  end if;

  select * into v_previous
    from public.platform_admin_workspace_sessions
   where admin_user_id = v_admin_id
   for update;

  if found then
    if v_previous.created_membership then
      delete from public.tenant_members as membership
       where membership.tenant_id = v_previous.tenant_id
         and membership.user_id = v_admin_id
         and membership.is_platform_admin_access = true;
    else
      update public.tenant_members as membership
         set role = v_previous.previous_role,
             status = v_previous.previous_status,
             created_at = v_previous.previous_created_at,
             is_platform_admin_access = coalesce(v_previous.previous_is_platform_admin_access, false)
       where membership.tenant_id = v_previous.tenant_id
         and membership.user_id = v_admin_id;
    end if;
  end if;
  delete from public.platform_admin_workspace_sessions
   where admin_user_id = v_admin_id;

  select membership.status, membership.role, membership.created_at, membership.is_platform_admin_access
    into v_existing_status, v_existing_role, v_existing_created_at, v_existing_admin_access
    from public.tenant_members membership
   where membership.tenant_id = p_tenant_id
     and membership.user_id = v_admin_id
   for update;

  -- Clean up a temporary support membership left behind after an expired session.
  if coalesce(v_existing_admin_access, false) then
    delete from public.tenant_members as membership
     where membership.tenant_id = p_tenant_id and membership.user_id = v_admin_id
       and membership.is_platform_admin_access = true;
    v_existing_status := null;
  end if;

  if v_existing_status is not null then
    if v_existing_status <> 'active' then
      raise exception 'An inactive membership already exists for this administrator and merchant' using errcode = '42501';
    end if;
    update public.tenant_members as membership
       set role = 'platform_admin', is_platform_admin_access = true, created_at = now()
     where membership.tenant_id = p_tenant_id and membership.user_id = v_admin_id;
  else
    insert into public.tenant_members (
      tenant_id, user_id, role, status, is_platform_admin_access
    ) values (
      p_tenant_id, v_admin_id, 'platform_admin', 'active', true
    );
    v_created_membership := true;
  end if;

  insert into public.platform_admin_workspace_sessions (
    admin_user_id, tenant_id, created_membership,
    previous_role, previous_status, previous_created_at, previous_is_platform_admin_access,
    expires_at
  ) values (
    v_admin_id, p_tenant_id, v_created_membership,
    case when v_created_membership then null else v_existing_role end,
    case when v_created_membership then null else v_existing_status end,
    case when v_created_membership then null else v_existing_created_at end,
    case when v_created_membership then null else coalesce(v_existing_admin_access, false) end,
    now() + interval '2 hours'
  );

  insert into public.platform_admin_audit_logs (
    actor_user_id, action, target_type, target_id, metadata
  ) values (
    v_admin_id, 'merchant.workspace_opened', 'tenant', p_tenant_id::text,
    jsonb_build_object('merchant_name', v_tenant_name, 'expires_in_minutes', 120)
  );

  return query
    select p_tenant_id, v_tenant_name, now() + interval '2 hours';
end;
$$;

create or replace function public.admin_get_active_merchant_workspace()
returns table (tenant_id uuid, tenant_name text, tenant_slug text, expires_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select tenant.id, tenant.name, tenant.slug, session.expires_at
    from public.platform_admin_workspace_sessions session
    join public.tenants tenant on tenant.id = session.tenant_id
   where session.admin_user_id = auth.uid()
     and session.expires_at > now()
     and tenant.status = 'active'
     and public.is_platform_admin();
$$;

create or replace function public.admin_end_merchant_workspace()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin_id uuid := auth.uid();
  v_session public.platform_admin_workspace_sessions%rowtype;
begin
  if v_admin_id is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;

  select * into v_session
    from public.platform_admin_workspace_sessions
   where admin_user_id = v_admin_id
   for update;

  if not found then
    return;
  end if;

  delete from public.platform_admin_workspace_sessions
   where admin_user_id = v_admin_id;

  if v_session.created_membership then
    delete from public.tenant_members as membership
     where membership.tenant_id = v_session.tenant_id
       and membership.user_id = v_admin_id
       and membership.is_platform_admin_access = true;
  else
    update public.tenant_members as membership
       set role = v_session.previous_role,
           status = v_session.previous_status,
           created_at = v_session.previous_created_at,
           is_platform_admin_access = coalesce(v_session.previous_is_platform_admin_access, false)
     where membership.tenant_id = v_session.tenant_id
       and membership.user_id = v_admin_id;
  end if;

  insert into public.platform_admin_audit_logs (
    actor_user_id, action, target_type, target_id, metadata
  ) values (
    v_admin_id, 'merchant.workspace_closed', 'tenant', v_session.tenant_id::text,
    jsonb_build_object('session_started_at', v_session.started_at, 'session_expired', v_session.expires_at <= now())
  );
end;
$$;

-- Feature entitlements now resolve from the selected, temporary admin membership
-- exactly as they do for a real merchant member.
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
       and public.is_active_tenant_member(tenant.id)
       and subscription.status = 'active'
       and offer.is_active = true
     order by membership.created_at desc
     limit 1
  ), '{}'::text[]);
$$;

revoke all on function public.admin_start_merchant_workspace(uuid) from public, anon;
revoke all on function public.admin_get_active_merchant_workspace() from public, anon;
revoke all on function public.admin_end_merchant_workspace() from public, anon;
grant execute on function public.admin_start_merchant_workspace(uuid) to authenticated;
grant execute on function public.admin_get_active_merchant_workspace() to authenticated;
grant execute on function public.admin_end_merchant_workspace() to authenticated;

revoke all on function public.merchant_get_feature_access() from public, anon;
grant execute on function public.merchant_get_feature_access() to authenticated;

commit;
