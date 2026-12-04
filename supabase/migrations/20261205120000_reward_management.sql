-- Merchant reward management: update, activate/deactivate, and safe deletion.
begin;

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
as $$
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
$$;

create or replace function public.merchant_delete_reward(p_reward_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
$$;

revoke all on function public.merchant_update_reward(uuid, text, text, integer, boolean) from public, anon;
revoke all on function public.merchant_delete_reward(uuid) from public, anon;
grant execute on function public.merchant_update_reward(uuid, text, text, integer, boolean) to authenticated;
grant execute on function public.merchant_delete_reward(uuid) to authenticated;

commit;
