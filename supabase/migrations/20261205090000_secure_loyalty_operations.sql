-- Fidigo: atomic, tenant-scoped individual loyalty operations.
-- Apply after 20261204230000_platform_admin_merchant_status.sql.
-- All writes are performed through authenticated SECURITY DEFINER RPCs.

begin;


-- The core schema creates one loyalty program per tenant. Link each reward to
-- that program before enforcing the relationship used by reward redemption.
alter table public.rewards add column if not exists loyalty_program_id uuid;

update public.rewards r
set loyalty_program_id = lp.id
from public.loyalty_programs lp
where lp.tenant_id = r.tenant_id
  and r.loyalty_program_id is null
  and (select count(*) from public.loyalty_programs lp2 where lp2.tenant_id = r.tenant_id) = 1;

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'rewards_tenant_program_fkey'
      and conrelid = 'public.rewards'::regclass
  ) then
    alter table public.rewards
      add constraint rewards_tenant_program_fkey
      foreign key (tenant_id, loyalty_program_id)
      references public.loyalty_programs (tenant_id, id)
      on delete restrict;
  end if;
end;
$migration$;

-- Create the customer and loyalty card from the authenticated merchant context.
-- The browser never supplies a tenant or program identifier.
create or replace function public.merchant_create_customer(
  p_full_name text,
  p_phone text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $customer$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_program_id uuid;
  v_phone text;
  v_customer_id uuid;
  v_card_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_full_name is null or char_length(trim(p_full_name)) not between 1 and 120 then
    raise exception 'Invalid customer name' using errcode = '22023';
  end if;
  v_phone := regexp_replace(trim(coalesce(p_phone, '')), '[[:space:]-]', '', 'g');
  if left(v_phone, 4) = '+216' then
    v_phone := substring(v_phone from 5);
  end if;
  if v_phone !~ '^[0-9]{8}$' then
    raise exception 'Invalid Tunisian phone number' using errcode = '22023';
  end if;

  select tm.tenant_id, lp.id
    into v_tenant_id, v_program_id
  from public.tenant_members tm
  join public.tenants t on t.id = tm.tenant_id and t.status = 'active'
  join public.loyalty_programs lp on lp.tenant_id = tm.tenant_id and lp.is_active
  where tm.user_id = v_user_id and tm.status = 'active'
  order by tm.created_at desc, lp.created_at asc
  limit 1;
  if not found then
    raise exception 'No active merchant program found' using errcode = '42501';
  end if;

  insert into public.customers (tenant_id, full_name, phone, created_by_user_id)
  values (v_tenant_id, trim(p_full_name), v_phone, v_user_id)
  returning id into v_customer_id;

  insert into public.loyalty_cards (tenant_id, customer_id, loyalty_program_id)
  values (v_tenant_id, v_customer_id, v_program_id)
  returning id into v_card_id;
  return v_card_id;
end;
$customer$;

revoke all on function public.merchant_create_customer(text, text) from public, anon;
grant execute on function public.merchant_create_customer(text, text) to authenticated;

-- Create a reward for the merchant's first active program.
create or replace function public.merchant_create_reward(
  p_name text,
  p_description text,
  p_cost integer
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $reward$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_program_id uuid;
  v_program_type text;
  v_reward_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_name is null or char_length(trim(p_name)) not between 1 and 120 then
    raise exception 'Invalid reward name' using errcode = '22023';
  end if;
  if p_cost is null or p_cost < 1 or p_cost > 1000000 then
    raise exception 'Invalid reward cost' using errcode = '22023';
  end if;

  select tm.tenant_id, lp.id, lp.program_type
    into v_tenant_id, v_program_id, v_program_type
  from public.tenant_members tm
  join public.tenants t on t.id = tm.tenant_id and t.status = 'active'
  join public.loyalty_programs lp on lp.tenant_id = tm.tenant_id and lp.is_active
  where tm.user_id = v_user_id and tm.status = 'active'
  order by tm.created_at desc, lp.created_at asc
  limit 1;
  if not found then
    raise exception 'No active merchant program found' using errcode = '42501';
  end if;

  insert into public.rewards (tenant_id, loyalty_program_id, name, description, points_cost, stamps_cost)
  values (
    v_tenant_id, v_program_id, trim(p_name),
    nullif(left(trim(coalesce(p_description, '')), 240), ''),
    case when v_program_type = 'points' then p_cost else null end,
    case when v_program_type = 'stamps' then p_cost else null end
  ) returning id into v_reward_id;
  return v_reward_id;
end;
$reward$;

revoke all on function public.merchant_create_reward(text, text, integer) from public, anon;
grant execute on function public.merchant_create_reward(text, text, integer) to authenticated;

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
 then
    raise exception 'Invalid Tunisian phone number' using errcode = '22023';
  end if;

  select tm.tenant_id, lp.id
    into v_tenant_id, v_program_id
  from public.tenant_members tm
  join public.tenants t on t.id = tm.tenant_id and t.status = 'active'
  join public.loyalty_programs lp on lp.tenant_id = tm.tenant_id and lp.is_active
  where tm.user_id = v_user_id and tm.status = 'active'
  order by tm.created_at desc
  limit 1;

  if not found then
    raise exception 'No active merchant program found' using errcode = '42501';
  end if;

  insert into public.customers (tenant_id, full_name, phone, created_by_user_id)
  values (v_tenant_id, trim(p_full_name), v_phone, v_user_id)
  returning id into v_customer_id;

  insert into public.loyalty_cards (tenant_id, customer_id, loyalty_program_id)
  values (v_tenant_id, v_customer_id, v_program_id)
  returning id into v_card_id;

  return v_card_id;
end;
$;

revoke all on function public.merchant_create_customer(text, text) from public, anon;
grant execute on function public.merchant_create_customer(text, text) to authenticated;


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
