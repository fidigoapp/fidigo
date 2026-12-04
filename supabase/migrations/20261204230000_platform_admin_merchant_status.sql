-- Fidigo: secure merchant activation and suspension from the Super Admin.
-- Apply after 20261204220000_platform_admin_merchant_management.sql.

begin;

-- A tenant must be active before any ordinary member can access its data.
-- This makes suspension effective across all tenant-scoped RLS policies.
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
    join public.tenants t on t.id = tm.tenant_id
    where tm.tenant_id = p_tenant_id
      and tm.user_id = auth.uid()
      and tm.status = 'active'
      and t.status = 'active'
  );
$$;

revoke all on function public.is_active_tenant_member(uuid) from public, anon;
grant execute on function public.is_active_tenant_member(uuid) to authenticated;

create or replace function public.admin_set_merchant_status(
  p_tenant_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor_id uuid := auth.uid();
  v_previous_status text;
begin
  if v_actor_id is null or not public.is_platform_admin() then
    raise exception 'Platform admin access required' using errcode = '42501';
  end if;

  if p_tenant_id is null or p_status is null or p_status not in ('active', 'suspended') then
    raise exception 'Invalid merchant status' using errcode = '22023';
  end if;

  select status into v_previous_status
  from public.tenants
  where id = p_tenant_id
  for update;

  if not found then
    raise exception 'Merchant not found' using errcode = 'P0002';
  end if;

  update public.tenants
  set status = p_status,
      updated_at = now()
  where id = p_tenant_id;

  insert into public.platform_admin_audit_logs (
    actor_user_id, action, target_type, target_id, metadata
  )
  values (
    v_actor_id,
    case when p_status = 'active' then 'merchant.activated' else 'merchant.suspended' end,
    'tenant',
    p_tenant_id::text,
    jsonb_build_object('previous_status', v_previous_status, 'new_status', p_status)
  );
end;
$$;

revoke all on function public.admin_set_merchant_status(uuid, text) from public, anon;
grant execute on function public.admin_set_merchant_status(uuid, text) to authenticated;

commit;
