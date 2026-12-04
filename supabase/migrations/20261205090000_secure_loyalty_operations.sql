-- Fidigo: atomic, tenant-scoped individual loyalty operations.
-- Apply after 20261204230000_platform_admin_merchant_status.sql.
-- All writes are performed through authenticated SECURITY DEFINER RPCs.

begin;

create or replace function public.merchant_add_points(
  p_loyalty_card_id uuid,
  p_points integer,
  p_note text default null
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
$$;

create or replace function public.merchant_add_stamp(
  p_loyalty_card_id uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
$$;

create or replace function public.merchant_redeem_reward(
  p_loyalty_card_id uuid,
  p_reward_id uuid,
  p_note text default null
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
$$;

revoke all on function public.merchant_add_points(uuid, integer, text) from public, anon;
revoke all on function public.merchant_add_stamp(uuid, text) from public, anon;
revoke all on function public.merchant_redeem_reward(uuid, uuid, text) from public, anon;

grant execute on function public.merchant_add_points(uuid, integer, text) to authenticated;
grant execute on function public.merchant_add_stamp(uuid, text) to authenticated;
grant execute on function public.merchant_redeem_reward(uuid, uuid, text) to authenticated;

commit;
