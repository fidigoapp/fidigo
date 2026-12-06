-- Fidigo: complete merchant-side management for independent loyalty programs.
-- Apply after 20261206110000_merchant_primary_program_setup.sql.
begin;

create or replace function public.merchant_create_loyalty_program(
  p_name text,
  p_program_type text,
  p_points_per_tnd integer,
  p_stamps_target integer,
  p_reward_description text default null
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
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_name is null or char_length(trim(p_name)) not between 2 and 120 then
    raise exception 'Program name must contain between 2 and 120 characters' using errcode = '22023';
  end if;
  if p_program_type is null or p_program_type is null or p_program_type not in ('points','stamps') then
    raise exception 'Invalid loyalty program type' using errcode = '22023';
  end if;
  if p_points_per_tnd not between 1 and 1000 or p_stamps_target not between 2 and 100 then
    raise exception 'Invalid loyalty program rules' using errcode = '22023';
  end if;
  if char_length(coalesce(p_reward_description,'')) > 500 then
    raise exception 'Reward description is too long' using errcode = '22023';
  end if;

  select tm.tenant_id into v_tenant_id
    from public.tenant_members tm
    join public.tenants t on t.id = tm.tenant_id and t.status = 'active'
   where tm.user_id = v_user_id and tm.status = 'active'
     and tm.role in ('owner','manager')
   order by tm.created_at desc limit 1;
  if v_tenant_id is null then
    raise exception 'Active merchant membership not found' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'program')
     or not public.tenant_has_feature(v_tenant_id, case when p_program_type='points' then 'program_points' else 'program_stamps' end) then
    raise exception 'Subscription does not include this program type' using errcode = '42501';
  end if;

  insert into public.loyalty_programs
    (tenant_id, name, program_type, points_per_tnd, stamps_target, reward_description, is_active, setup_completed_at)
  values
    (v_tenant_id, trim(p_name), p_program_type, p_points_per_tnd, p_stamps_target,
     nullif(trim(coalesce(p_reward_description,'')),''), true, now())
  returning id into v_program_id;
  return v_program_id;
end;
$$;

create or replace function public.merchant_update_loyalty_program(
  p_program_id uuid,
  p_name text,
  p_program_type text,
  p_points_per_tnd integer,
  p_stamps_target integer,
  p_reward_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_has_activity boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_program_id is null or p_name is null or char_length(trim(p_name)) not between 2 and 120
     or p_program_type not in ('points','stamps')
     or p_points_per_tnd not between 1 and 1000 or p_stamps_target not between 2 and 100
     or char_length(coalesce(p_reward_description,'')) > 500 then
    raise exception 'Invalid loyalty program settings' using errcode = '22023';
  end if;

  select tm.tenant_id into v_tenant_id
    from public.tenant_members tm
    join public.tenants t on t.id = tm.tenant_id and t.status = 'active'
   where tm.user_id = v_user_id and tm.status = 'active'
     and tm.role in ('owner','manager')
   order by tm.created_at desc limit 1;
  if v_tenant_id is null then
    raise exception 'Active merchant membership not found' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'program')
     or not public.tenant_has_feature(v_tenant_id, case when p_program_type='points' then 'program_points' else 'program_stamps' end) then
    raise exception 'Subscription does not include this program type' using errcode = '42501';
  end if;

  perform 1 from public.loyalty_programs
   where id = p_program_id and tenant_id = v_tenant_id
   for update;
  if not found then
    raise exception 'Loyalty program not found' using errcode = 'P0002';
  end if;

  select (
    exists (select 1 from public.loyalty_cards c where c.tenant_id=v_tenant_id and c.loyalty_program_id=p_program_id)
    or exists (select 1 from public.rewards r where r.tenant_id=v_tenant_id and r.loyalty_program_id=p_program_id)
  ) into v_has_activity;

  if v_has_activity and exists (
    select 1 from public.loyalty_programs lp where lp.id=p_program_id and lp.program_type<>p_program_type
  ) then
    raise exception 'Program type cannot change after cards or rewards exist' using errcode = '23514';
  end if;

  update public.loyalty_programs
     set name=trim(p_name), program_type=p_program_type, points_per_tnd=p_points_per_tnd,
         stamps_target=p_stamps_target,
         reward_description=nullif(trim(coalesce(p_reward_description,'')),''),
         setup_completed_at=coalesce(setup_completed_at,now()), updated_at=now()
   where id=p_program_id and tenant_id=v_tenant_id;
  return p_program_id;
end;
$$;

create or replace function public.merchant_set_loyalty_program_status(
  p_program_id uuid,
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
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select tm.tenant_id into v_tenant_id
    from public.tenant_members tm join public.tenants t on t.id=tm.tenant_id and t.status='active'
   where tm.user_id=v_user_id and tm.status='active' and tm.role in ('owner','manager')
   order by tm.created_at desc limit 1;
  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id,'program') then
    raise exception 'Merchant access denied' using errcode='42501';
  end if;
  if not p_is_active and (
    select count(*) from public.loyalty_programs
     where tenant_id=v_tenant_id and is_active=true and id<>p_program_id
  ) = 0 then
    raise exception 'At least one active loyalty program must remain available' using errcode='23514';
  end if;
  update public.loyalty_programs set is_active=p_is_active, updated_at=now()
   where id=p_program_id and tenant_id=v_tenant_id returning id into v_program_id;
  if v_program_id is null then raise exception 'Loyalty program not found' using errcode='P0002'; end if;
  return v_program_id;
end;
$$;

revoke all on function public.merchant_create_loyalty_program(text,text,integer,integer,text) from public, anon;
revoke all on function public.merchant_update_loyalty_program(uuid,text,text,integer,integer,text) from public, anon;
revoke all on function public.merchant_set_loyalty_program_status(uuid,boolean) from public, anon;
grant execute on function public.merchant_create_loyalty_program(text,text,integer,integer,text) to authenticated;
grant execute on function public.merchant_update_loyalty_program(uuid,text,text,integer,integer,text) to authenticated;
grant execute on function public.merchant_set_loyalty_program_status(uuid,boolean) to authenticated;

commit;
