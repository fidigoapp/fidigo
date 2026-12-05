-- Fidigo: patch ambiguous tenant_members references in Super Admin workspace RPCs.
-- Apply after 20261205180000_subscription_payments.sql.
-- Migration 14 may already have been applied; this migration replaces the affected
-- function bodies without asking the operator to rerun an already-applied migration.

begin;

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

revoke all on function public.admin_start_merchant_workspace(uuid) from public, anon;
revoke all on function public.admin_end_merchant_workspace() from public, anon;
grant execute on function public.admin_start_merchant_workspace(uuid) to authenticated;
grant execute on function public.admin_end_merchant_workspace() to authenticated;

commit;
