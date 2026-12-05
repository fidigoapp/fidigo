-- Fidigo: merchant self-service setup for the initial loyalty program.
-- Apply after 20261206100000_quota_aware_offer_management.sql.

begin;

alter table public.loyalty_programs
  add column if not exists setup_completed_at timestamptz;

-- Existing programs are treated as already configured; only new default programs
-- created after this migration receive the first-login setup prompt.
update public.loyalty_programs
   set setup_completed_at = created_at
 where setup_completed_at is null;

create or replace function public.merchant_update_primary_loyalty_program(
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
  v_has_activity boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_name is null or char_length(trim(p_name)) not between 2 and 120 then
    raise exception 'Program name must contain between 2 and 120 characters' using errcode = '22023';
  end if;
  if p_program_type is null or p_program_type not in ('points','stamps') then
    raise exception 'Invalid loyalty program type' using errcode = '22023';
  end if;
  if p_points_per_tnd is null or p_points_per_tnd not between 1 and 1000 then
    raise exception 'Points per TND must be between 1 and 1000' using errcode = '22023';
  end if;
  if p_stamps_target is null or p_stamps_target not between 2 and 100 then
    raise exception 'Stamp target must be between 2 and 100' using errcode = '22023';
  end if;
  if char_length(coalesce(p_reward_description,'')) > 500 then
    raise exception 'Reward description is too long' using errcode = '22023';
  end if;

  select membership.tenant_id into v_tenant_id
    from public.tenant_members membership
    join public.tenants tenant on tenant.id = membership.tenant_id
   where membership.user_id = v_user_id
     and membership.status = 'active'
     and membership.role in ('owner','manager')
     and tenant.status = 'active'
   order by membership.created_at desc
   limit 1;

  if v_tenant_id is null then
    raise exception 'Active merchant membership not found' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, 'program') then
    raise exception 'Your subscription does not include program management' using errcode = '42501';
  end if;
  if not public.tenant_has_feature(v_tenant_id, case when p_program_type = 'points' then 'program_points' else 'program_stamps' end) then
    raise exception 'Your subscription does not include this program type' using errcode = '42501';
  end if;

  select program.id into v_program_id
    from public.loyalty_programs program
   where program.tenant_id = v_tenant_id
     and program.is_active = true
   order by program.created_at asc
   limit 1
   for update;

  if v_program_id is null then
    raise exception 'No active loyalty program found' using errcode = 'P0002';
  end if;

  select (
    exists (
      select 1
        from public.loyalty_cards card
       where card.tenant_id = v_tenant_id
         and card.loyalty_program_id = v_program_id
    )
    or exists (
      select 1
        from public.rewards reward
       where reward.tenant_id = v_tenant_id
         and reward.loyalty_program_id = v_program_id
    )
  ) into v_has_activity;

  if v_has_activity and exists (
    select 1 from public.loyalty_programs program
     where program.id = v_program_id
       and program.program_type <> p_program_type
  ) then
    raise exception 'The program type cannot be changed after customer cards have been issued' using errcode = '23514';
  end if;

  update public.loyalty_programs
     set name = trim(p_name),
         program_type = p_program_type,
         points_per_tnd = p_points_per_tnd,
         stamps_target = p_stamps_target,
         reward_description = nullif(trim(coalesce(p_reward_description,'')), ''),
         setup_completed_at = coalesce(setup_completed_at, now()),
         updated_at = now()
   where id = v_program_id
     and tenant_id = v_tenant_id;

  return v_program_id;
end;
$$;

revoke all on function public.merchant_update_primary_loyalty_program(text,text,integer,integer,text) from public, anon;
grant execute on function public.merchant_update_primary_loyalty_program(text,text,integer,integer,text) to authenticated;

commit;
