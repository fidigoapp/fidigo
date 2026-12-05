-- Fidigo: make enrollment and merchant defaults select only the current program version.
-- Apply after 20261206130000_loyalty_program_lifecycle_versions.sql.
begin;

create or replace function public.public_get_enrollment_config(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  if p_slug is null or char_length(trim(p_slug)) < 3 then return null; end if;

  select jsonb_build_object(
    'tenantName', tenant.name,
    'tenantSlug', tenant.slug,
    'programName', program.name,
    'programType', program.program_type,
    'stampsTarget', program.stamps_target,
    'logoUrl', branding.logo_url,
    'settings', coalesce(branding.settings, '{}'::jsonb)
  )
  into v_result
  from public.tenants tenant
  join public.loyalty_programs program
    on program.tenant_id=tenant.id
   and program.is_active=true
   and program.lifecycle_status='active'
   and program.accepts_new_members=true
  join public.merchant_branding_settings branding on branding.tenant_id=tenant.id
  where tenant.slug=lower(trim(p_slug))
    and tenant.status='active'
    and branding.enrollment_enabled=true
  order by program.created_at desc
  limit 1;
  return v_result;
end;
$$;

create or replace function public.public_register_customer(
  p_slug text,
  p_full_name text,
  p_phone text,
  p_email text default null,
  p_birth_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tenant_id uuid;
  v_program_id uuid;
  v_settings jsonb;
  v_customer_id uuid;
  v_qr_token uuid;
  v_public_token uuid;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_name text := trim(coalesce(p_full_name, ''));
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if char_length(v_name) not between 2 and 120 then
    raise exception 'Invalid customer name' using errcode='22023';
  end if;
  if v_phone !~ '^[0-9]{8}$' then
    raise exception 'Invalid Tunisian phone number' using errcode='22023';
  end if;
  if v_email is not null and (char_length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
    raise exception 'Invalid email address' using errcode='22023';
  end if;
  if p_birth_date is not null and (p_birth_date>current_date or p_birth_date<date '1900-01-01') then
    raise exception 'Invalid birth date' using errcode='22023';
  end if;

  select tenant.id, program.id, branding.settings
    into v_tenant_id, v_program_id, v_settings
  from public.tenants tenant
  join public.loyalty_programs program
    on program.tenant_id=tenant.id
   and program.is_active=true
   and program.lifecycle_status='active'
   and program.accepts_new_members=true
  join public.merchant_branding_settings branding on branding.tenant_id=tenant.id
  where tenant.slug=lower(trim(p_slug))
    and tenant.status='active'
    and branding.enrollment_enabled=true
  order by program.created_at desc
  limit 1;

  if v_tenant_id is null then
    raise exception 'Enrollment is not available' using errcode='P0002';
  end if;
  if coalesce((v_settings->>'askEmail')::boolean,false) and v_email is null then
    raise exception 'Email is required' using errcode='22023';
  end if;
  if coalesce((v_settings->>'askBirthDate')::boolean,false) and p_birth_date is null then
    raise exception 'Birth date is required' using errcode='22023';
  end if;

  insert into public.customers (tenant_id,full_name,phone,email,birth_date)
  values (v_tenant_id,v_name,v_phone,v_email,p_birth_date)
  returning id into v_customer_id;

  insert into public.loyalty_cards (tenant_id,customer_id,loyalty_program_id)
  values (v_tenant_id,v_customer_id,v_program_id)
  returning qr_token,public_token into v_qr_token,v_public_token;

  return jsonb_build_object('publicToken',v_public_token,'qrToken',v_qr_token);
exception
  when unique_violation then
    raise exception 'This phone number is already registered for this merchant' using errcode='23505';
end;
$$;

create or replace function public.merchant_create_customer(
  p_full_name text,
  p_phone text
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
  v_phone text;
  v_customer_id uuid;
  v_card_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_full_name is null or char_length(trim(p_full_name)) not between 1 and 120 then
    raise exception 'Invalid customer name' using errcode='22023';
  end if;
  v_phone := regexp_replace(trim(coalesce(p_phone,'')), '[[:space:]-]', '', 'g');
  if left(v_phone,4)='+216' then v_phone:=substring(v_phone from 5); end if;
  if v_phone !~ '^[0-9]{8}$' then
    raise exception 'Invalid Tunisian phone number' using errcode='22023';
  end if;

  select membership.tenant_id, program.id
    into v_tenant_id, v_program_id
  from public.tenant_members membership
  join public.tenants tenant on tenant.id=membership.tenant_id and tenant.status='active'
  join public.loyalty_programs program
    on program.tenant_id=membership.tenant_id
   and program.is_active=true
   and program.lifecycle_status='active'
   and program.accepts_new_members=true
  where membership.user_id=v_user_id and membership.status='active'
  order by membership.created_at desc, program.created_at desc
  limit 1;

  if not found then raise exception 'No active merchant program found' using errcode='42501'; end if;

  insert into public.customers (tenant_id,full_name,phone,created_by_user_id)
  values (v_tenant_id,trim(p_full_name),v_phone,v_user_id)
  returning id into v_customer_id;

  insert into public.loyalty_cards (tenant_id,customer_id,loyalty_program_id)
  values (v_tenant_id,v_customer_id,v_program_id)
  returning id into v_card_id;
  return v_card_id;
end;
$$;

create or replace function public.merchant_create_reward(
  p_name text,
  p_description text,
  p_cost integer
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
  v_reward_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_name is null or char_length(trim(p_name)) not between 1 and 120
     or p_cost is null or p_cost<1 or p_cost>1000000 then
    raise exception 'Invalid reward details' using errcode='22023';
  end if;

  select membership.tenant_id, program.id, program.program_type
    into v_tenant_id, v_program_id, v_program_type
  from public.tenant_members membership
  join public.tenants tenant on tenant.id=membership.tenant_id and tenant.status='active'
  join public.loyalty_programs program
    on program.tenant_id=membership.tenant_id
   and program.is_active=true
   and program.lifecycle_status='active'
   and program.accepts_new_members=true
  where membership.user_id=v_user_id and membership.status='active'
  order by membership.created_at desc, program.created_at desc
  limit 1;

  if not found then raise exception 'No active merchant program found' using errcode='42501'; end if;

  insert into public.rewards (
    tenant_id,loyalty_program_id,name,description,points_cost,stamps_cost
  ) values (
    v_tenant_id,v_program_id,trim(p_name),
    nullif(left(trim(coalesce(p_description,'')),240),''),
    case when v_program_type='points' then p_cost else null end,
    case when v_program_type='stamps' then p_cost else null end
  ) returning id into v_reward_id;
  return v_reward_id;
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
  v_tenant_id uuid;
  v_program_id uuid;
begin
  if auth.uid() is null or p_program_id is null or p_is_active is null then
    raise exception 'Invalid program status request' using errcode='22023';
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

  if p_is_active then
    if exists (
      select 1 from public.loyalty_programs current_program
       where current_program.tenant_id=v_tenant_id
         and current_program.program_family_id=(select target.program_family_id from public.loyalty_programs target where target.id=p_program_id and target.tenant_id=v_tenant_id)
         and current_program.is_active=true and current_program.id<>p_program_id
    ) then
      raise exception 'Another active version already exists for this program family' using errcode='23514';
    end if;
    update public.loyalty_programs
       set is_active=true, lifecycle_status='active', accepts_new_members=true,
           transition_ends_at=null, closed_at=null, updated_at=now()
     where id=p_program_id and tenant_id=v_tenant_id
       and lifecycle_status='paused'
       and version_number=(
         select max(latest.version_number) from public.loyalty_programs latest
          where latest.tenant_id=v_tenant_id
            and latest.program_family_id=public.loyalty_programs.program_family_id
       )
     returning id into v_program_id;
  else
    if (select count(*) from public.loyalty_programs
         where tenant_id=v_tenant_id and is_active=true and id<>p_program_id) = 0 then
      raise exception 'At least one active program must remain' using errcode='23514';
    end if;
    update public.loyalty_programs
       set is_active=false, lifecycle_status='paused', accepts_new_members=false,
           updated_at=now()
     where id=p_program_id and tenant_id=v_tenant_id
       and lifecycle_status='active'
     returning id into v_program_id;
  end if;

  if v_program_id is null then
    raise exception 'Program not found or cannot be reactivated from its current lifecycle state' using errcode='P0002';
  end if;
  return v_program_id;
end;
$$;

create or replace function public.public_get_loyalty_card(p_public_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'tenantName', tenant.name,
    'customerName', customer.full_name,
    'programName', program.name,
    'programType', program.program_type,
    'programVersion', program.version_number,
    'stampsTarget', program.stamps_target,
    'pointsBalance', card.points_balance,
    'stampsBalance', card.stamps_balance,
    'qrToken', card.qr_token,
    'cardStatus', card.status,
    'programStatus', case
      when program.lifecycle_status='transitioning' and program.transition_ends_at<=now() then 'closed'
      else program.lifecycle_status
    end,
    'transitionEndsAt', program.transition_ends_at,
    'logoUrl', branding.logo_url,
    'settings', coalesce(branding.settings,'{}'::jsonb),
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', reward.name,
        'description', reward.description,
        'pointsCost', reward.points_cost,
        'stampsCost', reward.stamps_cost
      ) order by reward.created_at asc)
      from public.rewards reward
      where reward.tenant_id=card.tenant_id
        and reward.loyalty_program_id=card.loyalty_program_id
        and reward.is_active=true
    ),'[]'::jsonb)
  )
  from public.loyalty_cards card
  join public.customers customer on customer.id=card.customer_id and customer.tenant_id=card.tenant_id
  join public.tenants tenant on tenant.id=card.tenant_id and tenant.status='active'
  join public.loyalty_programs program on program.id=card.loyalty_program_id and program.tenant_id=card.tenant_id
  left join public.merchant_branding_settings branding on branding.tenant_id=card.tenant_id
  where card.public_token=p_public_token
  limit 1;
$$;

revoke all on function public.public_get_enrollment_config(text) from public;
revoke all on function public.public_register_customer(text,text,text,text,date) from public;
revoke all on function public.public_get_loyalty_card(uuid) from public;
grant execute on function public.public_get_enrollment_config(text) to anon,authenticated;
grant execute on function public.public_register_customer(text,text,text,text,date) to anon,authenticated;
grant execute on function public.public_get_loyalty_card(uuid) to anon,authenticated;

revoke all on function public.merchant_create_customer(text,text) from public,anon;
revoke all on function public.merchant_create_reward(text,text,integer) from public,anon;
revoke all on function public.merchant_set_loyalty_program_status(uuid,boolean) from public,anon;
grant execute on function public.merchant_create_customer(text,text) to authenticated;
grant execute on function public.merchant_create_reward(text,text,integer) to authenticated;
grant execute on function public.merchant_set_loyalty_program_status(uuid,boolean) to authenticated;

commit;
