-- Fidigo: secure Super Admin access to merchant records and merchant provisioning.
-- Apply after 20261204180000_collective_loyalty_networks.sql.
-- This migration does not create Supabase Auth users. The trusted server must
-- provision the owner in Supabase Auth first, then call the admin RPC below.

begin;

-- 1) Allow authenticated platform administrators to inspect all merchant data.
-- Ordinary merchant access remains governed by the existing tenant policies.
drop policy if exists "Platform admins read all profiles" on public.profiles;
create policy "Platform admins read all profiles"
  on public.profiles for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins read all tenants" on public.tenants;
create policy "Platform admins read all tenants"
  on public.tenants for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins read all tenant memberships" on public.tenant_members;
create policy "Platform admins read all tenant memberships"
  on public.tenant_members for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins read all loyalty programs" on public.loyalty_programs;
create policy "Platform admins read all loyalty programs"
  on public.loyalty_programs for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins read all customers" on public.customers;
create policy "Platform admins read all customers"
  on public.customers for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins read all loyalty cards" on public.loyalty_cards;
create policy "Platform admins read all loyalty cards"
  on public.loyalty_cards for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins read all rewards" on public.rewards;
create policy "Platform admins read all rewards"
  on public.rewards for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins read all loyalty transactions" on public.loyalty_transactions;
create policy "Platform admins read all loyalty transactions"
  on public.loyalty_transactions for select to authenticated
  using (public.is_platform_admin());

-- 2) Create a merchant for an already-provisioned Supabase Auth user.
-- The browser cannot choose an arbitrary owner unless the caller is a platform admin.
-- Tenant, owner membership, loyalty program and audit event are inserted atomically.
create or replace function public.admin_create_merchant(
  p_owner_user_id uuid,
  p_merchant_name text,
  p_merchant_slug text,
  p_program_type text default 'stamps',
  p_program_name text default 'Programme de fidélité',
  p_points_per_tnd integer default 1,
  p_stamps_target integer default 10,
  p_reward_description text default null,
  p_owner_display_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor_id uuid := auth.uid();
  v_tenant_id uuid;
begin
  if v_actor_id is null or not public.is_platform_admin() then
    raise exception 'Platform admin access required' using errcode = '42501';
  end if;

  if p_owner_user_id is null then
    raise exception 'Owner user is required' using errcode = '22023';
  end if;

  if p_merchant_name is null
     or char_length(trim(p_merchant_name)) not between 2 and 120 then
    raise exception 'Invalid merchant name' using errcode = '22023';
  end if;

  if p_merchant_slug is null
     or p_merchant_slug !~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$' then
    raise exception 'Invalid merchant slug' using errcode = '22023';
  end if;

  if p_program_type is null or p_program_type not in ('points', 'stamps') then
    raise exception 'Invalid loyalty program type' using errcode = '22023';
  end if;

  if p_program_name is null
     or char_length(trim(p_program_name)) not between 2 and 120 then
    raise exception 'Invalid loyalty program name' using errcode = '22023';
  end if;

  if p_points_per_tnd is null or p_points_per_tnd <= 0 then
    raise exception 'points_per_tnd must be greater than zero' using errcode = '22023';
  end if;

  if p_stamps_target is null or p_stamps_target not between 2 and 100 then
    raise exception 'stamps_target must be between 2 and 100' using errcode = '22023';
  end if;

  insert into public.tenants (name, slug, status)
  values (trim(p_merchant_name), p_merchant_slug, 'pending')
  returning id into v_tenant_id;

  insert into public.tenant_members (tenant_id, user_id, role, status)
  values (v_tenant_id, p_owner_user_id, 'owner', 'active');

  insert into public.loyalty_programs (
    tenant_id,
    name,
    program_type,
    points_per_tnd,
    stamps_target,
    reward_description,
    is_active
  )
  values (
    v_tenant_id,
    trim(p_program_name),
    p_program_type,
    p_points_per_tnd,
    p_stamps_target,
    nullif(trim(coalesce(p_reward_description, '')), ''),
    true
  );

  if p_owner_display_name is not null
     and char_length(trim(p_owner_display_name)) > 0 then
    update public.profiles
    set display_name = trim(p_owner_display_name),
        updated_at = now()
    where id = p_owner_user_id;
  end if;

  insert into public.platform_admin_audit_logs (
    actor_user_id,
    action,
    target_type,
    target_id,
    metadata
  )
  values (
    v_actor_id,
    'merchant.created',
    'tenant',
    v_tenant_id::text,
    jsonb_build_object(
      'merchant_name', trim(p_merchant_name),
      'merchant_slug', p_merchant_slug,
      'owner_user_id', p_owner_user_id,
      'program_type', p_program_type,
      'program_name', trim(p_program_name)
    )
  );

  return v_tenant_id;
end;
$$;

revoke all on function public.admin_create_merchant(
  uuid, text, text, text, text, integer, integer, text, text
) from public, anon;
grant execute on function public.admin_create_merchant(
  uuid, text, text, text, text, integer, integer, text, text
) to authenticated;

commit;
