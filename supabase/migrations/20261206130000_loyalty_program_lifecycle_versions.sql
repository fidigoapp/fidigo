-- Fidigo: immutable loyalty-program rule versions and safe retirement.
-- Apply only after migrations 21-24 have been confirmed successful in Supabase.
begin;

alter table public.loyalty_programs
  add column if not exists program_family_id uuid,
  add column if not exists version_number integer,
  add column if not exists lifecycle_status text,
  add column if not exists accepts_new_members boolean,
  add column if not exists transition_ends_at timestamptz,
  add column if not exists closed_at timestamptz;

-- Every pre-existing program becomes the first version of its own family.
update public.loyalty_programs
   set program_family_id = coalesce(program_family_id, id),
       version_number = coalesce(version_number, 1),
       lifecycle_status = coalesce(
         lifecycle_status,
         case when is_active then 'active' else 'paused' end
       ),
       accepts_new_members = coalesce(accepts_new_members, is_active)
 where program_family_id is null
    or version_number is null
    or lifecycle_status is null
    or accepts_new_members is null;

alter table public.loyalty_programs
  alter column program_family_id set default gen_random_uuid(),
  alter column program_family_id set not null,
  alter column version_number set default 1,
  alter column version_number set not null,
  alter column lifecycle_status set default 'active',
  alter column lifecycle_status set not null,
  alter column accepts_new_members set default true,
  alter column accepts_new_members set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'loyalty_programs_lifecycle_status_check'
       and conrelid = 'public.loyalty_programs'::regclass
  ) then
    alter table public.loyalty_programs
      add constraint loyalty_programs_lifecycle_status_check
      check (lifecycle_status in ('active','paused','transitioning','closed','archived'));
  end if;
  if not exists (
    select 1 from pg_constraint
     where conname = 'loyalty_programs_version_positive_check'
       and conrelid = 'public.loyalty_programs'::regclass
  ) then
    alter table public.loyalty_programs
      add constraint loyalty_programs_version_positive_check
      check (version_number >= 1);
  end if;
  if not exists (
    select 1 from pg_constraint
     where conname = 'loyalty_programs_family_version_unique'
       and conrelid = 'public.loyalty_programs'::regclass
  ) then
    alter table public.loyalty_programs
      add constraint loyalty_programs_family_version_unique
      unique (tenant_id, program_family_id, version_number);
  end if;
end;
$$;

create index if not exists loyalty_programs_family_idx
  on public.loyalty_programs (tenant_id, program_family_id, version_number desc);
create index if not exists loyalty_programs_enrollment_idx
  on public.loyalty_programs (tenant_id, lifecycle_status, accepts_new_members)
  where is_active = true;

-- Quota is per program family. New versions do not consume additional slots.
create or replace function public.enforce_tenant_program_quota()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer;
  v_count bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('fidigo-programs:' || new.tenant_id::text, 0));

  select subscription.contract_max_programs
    into v_limit
    from public.tenant_subscriptions subscription
   where subscription.tenant_id = new.tenant_id
   for update;

  if v_limit is null then
    return new;
  end if;

  if new.program_family_id is not null and exists (
    select 1 from public.loyalty_programs existing
     where existing.tenant_id = new.tenant_id
       and existing.program_family_id = new.program_family_id
  ) then
    return new;
  end if;

  select count(distinct program.program_family_id) into v_count
    from public.loyalty_programs program
   where program.tenant_id = new.tenant_id;

  if v_count >= v_limit then
    raise exception 'Loyalty program quota reached for this merchant (maximum: %).', v_limit
      using errcode = 'P0001',
            detail = 'FIDIGO_PROGRAM_QUOTA_REACHED';
  end if;
  return new;
end;
$$;

-- Rule fields cannot be edited in place once cards or reward history exist.
-- A new version must be created instead.
create or replace function public.protect_used_loyalty_program_rules()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (new.program_type is distinct from old.program_type
      or new.points_per_tnd is distinct from old.points_per_tnd
      or new.stamps_target is distinct from old.stamps_target)
     and (old.lifecycle_status in ('transitioning','closed','archived')
       or 
       exists (select 1 from public.loyalty_cards c
                where c.tenant_id = old.tenant_id
                  and c.loyalty_program_id = old.id)
       or exists (select 1 from public.rewards r
                   where r.tenant_id = old.tenant_id
                     and r.loyalty_program_id = old.id)
       or exists (select 1 from public.loyalty_transactions tx
                   join public.loyalty_cards c
                     on c.tenant_id = tx.tenant_id and c.id = tx.loyalty_card_id
                  where tx.tenant_id = old.tenant_id
                    and c.loyalty_program_id = old.id)
     ) then
    raise exception 'Create a new program version to change active loyalty rules'
      using errcode = '23514',
            detail = 'FIDIGO_PROGRAM_VERSION_REQUIRED';
  end if;
  return new;
end;
$$;

drop trigger if exists loyalty_programs_protect_used_rules on public.loyalty_programs;
create trigger loyalty_programs_protect_used_rules
  before update of program_type, points_per_tnd, stamps_target
  on public.loyalty_programs
  for each row execute function public.protect_used_loyalty_program_rules();

revoke all on function public.protect_used_loyalty_program_rules() from public, anon, authenticated;

-- Last line of defense for every existing earning/redemption RPC:
-- a transition is usable only before its explicit deadline.
create or replace function public.enforce_loyalty_program_operation_window()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text;
  v_transition_end timestamptz;
  v_program_id uuid;
begin
  select card.loyalty_program_id
    into v_program_id
    from public.loyalty_cards card
   where card.tenant_id = new.tenant_id and card.id = new.loyalty_card_id;

  select program.lifecycle_status, program.transition_ends_at
    into v_status, v_transition_end
    from public.loyalty_programs program
   where program.tenant_id = new.tenant_id and program.id = v_program_id;

  if v_status = 'active' then
    return new;
  end if;

  if v_status = 'transitioning'
     and v_transition_end is not null
     and now() < v_transition_end then
    return new;
  end if;

  raise exception 'This loyalty program no longer accepts operations'
    using errcode = '23514',
          detail = 'FIDIGO_PROGRAM_CLOSED';
end;
$$;

drop trigger if exists loyalty_transactions_program_window on public.loyalty_transactions;
create trigger loyalty_transactions_program_window
  before insert on public.loyalty_transactions
  for each row execute function public.enforce_loyalty_program_operation_window();

revoke all on function public.enforce_loyalty_program_operation_window() from public, anon, authenticated;

create or replace function public.merchant_create_loyalty_program_version(
  p_program_id uuid,
  p_name text,
  p_program_type text,
  p_points_per_tnd integer,
  p_stamps_target integer,
  p_reward_description text default null,
  p_transition_days integer default 30
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_family_id uuid;
  v_next_version integer;
  v_old_type text;
  v_new_program_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_program_id is null
     or p_name is null or char_length(trim(p_name)) not between 2 and 120
     or p_program_type is null or p_program_type not in ('points','stamps')
     or p_points_per_tnd is null or p_points_per_tnd not between 1 and 1000
     or p_stamps_target is null or p_stamps_target not between 2 and 100
     or char_length(coalesce(p_reward_description,'')) > 500
     or p_transition_days is null or p_transition_days not between 1 and 90 then
    raise exception 'Invalid new program version settings' using errcode = '22023';
  end if;

  select membership.tenant_id
    into v_tenant_id
    from public.tenant_members membership
    join public.tenants tenant on tenant.id=membership.tenant_id and tenant.status='active'
   where membership.user_id=v_user_id
     and membership.status='active'
     and membership.role in ('owner','manager')
   order by membership.created_at desc
   limit 1;

  if v_tenant_id is null
     or not public.tenant_has_feature(v_tenant_id,'program')
     or not public.tenant_has_feature(v_tenant_id, case when p_program_type='points' then 'program_points' else 'program_stamps' end) then
    raise exception 'Merchant access or program feature denied' using errcode='42501';
  end if;

  select program.program_family_id, program.version_number, program.program_type
    into v_family_id, v_next_version, v_old_type
    from public.loyalty_programs program
   where program.id=p_program_id and program.tenant_id=v_tenant_id
     and program.lifecycle_status='active'
   for update;

  if not found then
    raise exception 'Only the current active program version can be changed' using errcode='23514';
  end if;

  v_next_version := v_next_version + 1;

  update public.loyalty_programs
     set lifecycle_status='transitioning',
         accepts_new_members=false,
         transition_ends_at=now() + make_interval(days => p_transition_days),
         updated_at=now()
   where id=p_program_id and tenant_id=v_tenant_id;

  insert into public.loyalty_programs (
    tenant_id, program_family_id, version_number, name, program_type,
    points_per_tnd, stamps_target, reward_description, is_active,
    setup_completed_at, lifecycle_status, accepts_new_members
  ) values (
    v_tenant_id, v_family_id, v_next_version, trim(p_name), p_program_type,
    p_points_per_tnd, p_stamps_target,
    nullif(trim(coalesce(p_reward_description,'')),''),
    true, now(), 'active', true
  ) returning id into v_new_program_id;

  -- Preserve the reward catalogue only when the earning currency is unchanged.
  -- If the mode changes, the merchant must define rewards with new costs.
  if v_old_type = p_program_type then
    insert into public.rewards (
      tenant_id, loyalty_program_id, name, description,
      points_cost, stamps_cost, is_active
    )
    select reward.tenant_id, v_new_program_id, reward.name, reward.description,
           reward.points_cost, reward.stamps_cost, reward.is_active
      from public.rewards reward
     where reward.tenant_id=v_tenant_id
       and reward.loyalty_program_id=p_program_id;
  end if;

  return v_new_program_id;
end;
$$;

create or replace function public.merchant_start_loyalty_program_closure(
  p_program_id uuid,
  p_transition_days integer default 30
)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tenant_id uuid;
  v_end timestamptz;
begin
  if auth.uid() is null or p_program_id is null
     or p_transition_days is null or p_transition_days not between 1 and 90 then
    raise exception 'Invalid program closure request' using errcode='22023';
  end if;

  select membership.tenant_id into v_tenant_id
    from public.tenant_members membership
    join public.tenants tenant on tenant.id=membership.tenant_id and tenant.status='active'
   where membership.user_id=auth.uid()
     and membership.status='active'
     and membership.role in ('owner','manager')
   order by membership.created_at desc limit 1;

  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id,'program') then
    raise exception 'Merchant access denied' using errcode='42501';
  end if;

  update public.loyalty_programs
     set lifecycle_status='transitioning',
         accepts_new_members=false,
         transition_ends_at=now() + make_interval(days => p_transition_days),
         updated_at=now()
   where id=p_program_id and tenant_id=v_tenant_id
     and lifecycle_status='active'
   returning transition_ends_at into v_end;

  if v_end is null then
    raise exception 'Only an active program can be stopped' using errcode='23514';
  end if;
  return v_end;
end;
$$;

create or replace function public.merchant_finalize_due_program_transitions()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  update public.loyalty_programs
     set lifecycle_status='closed',
         accepts_new_members=false,
         is_active=false,
         closed_at=coalesce(closed_at, transition_ends_at),
         updated_at=now()
   where lifecycle_status='transitioning'
     and transition_ends_at is not null
     and transition_ends_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.merchant_create_loyalty_program_version(uuid,text,text,integer,integer,text,integer) from public, anon;
revoke all on function public.merchant_start_loyalty_program_closure(uuid,integer) from public, anon;
revoke all on function public.merchant_finalize_due_program_transitions() from public, anon, authenticated;
grant execute on function public.merchant_create_loyalty_program_version(uuid,text,text,integer,integer,text,integer) to authenticated;
grant execute on function public.merchant_start_loyalty_program_closure(uuid,integer) to authenticated;

-- Idempotent scheduled closure. The RPC operation-window trigger remains the
-- authoritative deadline check even if pg_cron is delayed or unavailable.
do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname='fidigo-close-loyalty-program-transitions';
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'fidigo-close-loyalty-program-transitions',
    '*/5 * * * *',
    'select public.merchant_finalize_due_program_transitions();'
  );
end;
$$;

commit;
