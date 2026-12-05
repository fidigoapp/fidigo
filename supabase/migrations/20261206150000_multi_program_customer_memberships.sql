-- Fidigo: one customer profile per merchant, with multiple independent program memberships.
-- Apply after migrations 21-26 have been successfully applied and verified.
begin;

-- A customer owns one QR identity and one private card URL per merchant.
-- Keep card-level tokens for backward compatibility with already printed cards/links.
alter table public.customers
  add column if not exists qr_token uuid,
  add column if not exists public_token uuid;

update public.customers customer
   set qr_token = coalesce(
         customer.qr_token,
         (select card.qr_token from public.loyalty_cards card
           where card.tenant_id = customer.tenant_id and card.customer_id = customer.id
           order by card.created_at asc limit 1),
         gen_random_uuid()
       ),
       public_token = coalesce(
         customer.public_token,
         (select card.public_token from public.loyalty_cards card
           where card.tenant_id = customer.tenant_id and card.customer_id = customer.id
           order by card.created_at asc limit 1),
         gen_random_uuid()
       )
 where customer.qr_token is null or customer.public_token is null;

alter table public.customers
  alter column qr_token set default gen_random_uuid(),
  alter column qr_token set not null,
  alter column public_token set default gen_random_uuid(),
  alter column public_token set not null;

create unique index if not exists customers_qr_token_uidx on public.customers(qr_token);
create unique index if not exists customers_public_token_uidx on public.customers(public_token);

-- A customer can have at most one independent card for a given program version.
create unique index if not exists loyalty_cards_customer_program_uidx
  on public.loyalty_cards(tenant_id, customer_id, loyalty_program_id);

-- Remove the original one-program-per-tenant constraint if it still exists.
do $$
declare
  v_constraint record;
begin
  for v_constraint in
    select constraint_row.conname
      from pg_constraint constraint_row
     where constraint_row.conrelid = 'public.loyalty_programs'::regclass
       and constraint_row.contype = 'u'
       and (
         select array_agg(attribute.attname order by key_column.ordinality)
           from unnest(constraint_row.conkey) with ordinality key_column(attnum, ordinality)
           join pg_attribute attribute
             on attribute.attrelid = constraint_row.conrelid
            and attribute.attnum = key_column.attnum
       ) = array['tenant_id']::name[]
  loop
    execute format('alter table public.loyalty_programs drop constraint %I', v_constraint.conname);
  end loop;
end;
$$;

-- A configured reward catalogue alone does not lock the rules before the first client joins.
-- Once at least one card exists, earning rules are immutable in place; create a new version.
create or replace function public.protect_used_loyalty_program_rules()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $
begin
  if (new.program_type is distinct from old.program_type
      or new.points_per_tnd is distinct from old.points_per_tnd
      or new.stamps_target is distinct from old.stamps_target)
     and (
       old.lifecycle_status in ('transitioning', 'closed', 'archived')
       or exists (
         select 1 from public.loyalty_cards card
          where card.tenant_id = old.tenant_id
            and card.loyalty_program_id = old.id
       )
       or exists (
         select 1
           from public.loyalty_transactions transaction_row
           join public.loyalty_cards card
             on card.tenant_id = transaction_row.tenant_id
            and card.id = transaction_row.loyalty_card_id
          where transaction_row.tenant_id = old.tenant_id
            and card.loyalty_program_id = old.id
       )
     ) then
    raise exception 'Create a new program version to change active loyalty rules'
      using errcode = '23514',
            detail = 'FIDIGO_PROGRAM_VERSION_REQUIRED';
  end if;
  return new;
end;
$;

revoke all on function public.protect_used_loyalty_program_rules() from public, anon, authenticated;

-- The RPC must follow the same zero-customer rule as the database trigger:
-- rewards configured before the first enrollment do not lock earning rules.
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
as $
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_program_id is null or p_name is null or char_length(trim(p_name)) not between 2 and 120
     or p_program_type is null or p_program_type not in ('points','stamps')
     or p_points_per_tnd is null or p_points_per_tnd not between 1 and 1000
     or p_stamps_target is null or p_stamps_target not between 2 and 100
     or char_length(coalesce(p_reward_description,'')) > 500 then
    raise exception 'Invalid loyalty program settings' using errcode = '22023';
  end if;

  select membership.tenant_id into v_tenant_id
    from public.tenant_members membership
    join public.tenants tenant on tenant.id = membership.tenant_id and tenant.status = 'active'
   where membership.user_id = v_user_id
     and membership.status = 'active'
     and membership.role in ('owner','manager')
   order by membership.created_at desc
   limit 1;

  if v_tenant_id is null
     or not public.tenant_has_feature(v_tenant_id, 'program')
     or not public.tenant_has_feature(v_tenant_id, case when p_program_type = 'points' then 'program_points' else 'program_stamps' end) then
    raise exception 'Merchant access or program feature denied' using errcode = '42501';
  end if;

  perform 1 from public.loyalty_programs
   where id = p_program_id and tenant_id = v_tenant_id
   for update;
  if not found then raise exception 'Loyalty program not found' using errcode = 'P0002'; end if;

  update public.loyalty_programs
     set name = trim(p_name),
         program_type = p_program_type,
         points_per_tnd = p_points_per_tnd,
         stamps_target = p_stamps_target,
         reward_description = nullif(trim(coalesce(p_reward_description,'')), ''),
         setup_completed_at = coalesce(setup_completed_at, now()),
         updated_at = now()
   where id = p_program_id and tenant_id = v_tenant_id;

  return p_program_id;
end;
$;

revoke all on function public.merchant_update_loyalty_program(uuid,text,text,integer,integer,text) from public, anon;
grant execute on function public.merchant_update_loyalty_program(uuid,text,text,integer,integer,text) to authenticated;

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
    'programs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', program.id,
        'name', program.name,
        'programType', program.program_type,
        'pointsPerTnd', program.points_per_tnd,
        'stampsTarget', program.stamps_target,
        'description', program.reward_description,
        'versionNumber', program.version_number,
        'rewards', coalesce((
          select jsonb_agg(jsonb_build_object(
            'name', reward.name,
            'description', reward.description,
            'pointsCost', reward.points_cost,
            'stampsCost', reward.stamps_cost
          ) order by reward.created_at asc)
          from public.rewards reward
          where reward.tenant_id = program.tenant_id
            and reward.loyalty_program_id = program.id
            and reward.is_active = true
        ), '[]'::jsonb)
      ) order by program.created_at asc)
      from public.loyalty_programs program
      where program.tenant_id = tenant.id
        and program.is_active = true
        and program.lifecycle_status = 'active'
        and program.accepts_new_members = true
        and public.tenant_has_feature(
          tenant.id,
          case when program.program_type = 'points' then 'program_points' else 'program_stamps' end
        )
    ), '[]'::jsonb),
    'logoUrl', branding.logo_url,
    'settings', coalesce(branding.settings, '{}'::jsonb)
  )
  into v_result
  from public.tenants tenant
  join public.merchant_branding_settings branding on branding.tenant_id = tenant.id
  where tenant.slug = lower(trim(p_slug))
    and tenant.status = 'active'
    and branding.enrollment_enabled = true
    and public.tenant_has_feature(tenant.id, 'qr_enrollment');

  if v_result is null or jsonb_array_length(coalesce(v_result->'programs', '[]'::jsonb)) = 0 then
    return null;
  end if;
  return v_result;
end;
$$;

drop function if exists public.public_register_customer(text, text, text, text, date);
create or replace function public.public_register_customer(
  p_slug text,
  p_full_name text,
  p_phone text,
  p_email text default null,
  p_birth_date date default null,
  p_program_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tenant_id uuid;
  v_settings jsonb;
  v_customer_id uuid;
  v_qr_token uuid;
  v_public_token uuid;
  v_selected_count integer;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_name text := trim(coalesce(p_full_name, ''));
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if char_length(v_name) not between 2 and 120 then
    raise exception 'Invalid customer name' using errcode = '22023';
  end if;
  if v_phone !~ '^[0-9]{8}$' then
    raise exception 'Invalid Tunisian phone number' using errcode = '22023';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$') then
    raise exception 'Invalid email address' using errcode = '22023';
  end if;
  if p_birth_date is not null and (p_birth_date > current_date or p_birth_date < date '1900-01-01') then
    raise exception 'Invalid birth date' using errcode = '22023';
  end if;

  select tenant.id, branding.settings
    into v_tenant_id, v_settings
    from public.tenants tenant
    join public.merchant_branding_settings branding on branding.tenant_id = tenant.id
   where tenant.slug = lower(trim(p_slug))
     and tenant.status = 'active'
     and branding.enrollment_enabled = true;

  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'qr_enrollment') then
    raise exception 'Enrollment is not available' using errcode = 'P0002';
  end if;
  if coalesce((v_settings->>'askEmail')::boolean, false) and v_email is null then
    raise exception 'Email is required' using errcode = '22023';
  end if;
  if coalesce((v_settings->>'askBirthDate')::boolean, false) and p_birth_date is null then
    raise exception 'Birth date is required' using errcode = '22023';
  end if;

  if coalesce(cardinality(p_program_ids), 0) = 0 then
    raise exception 'Select at least one loyalty program' using errcode = '22023';
  end if;

  select count(distinct selected.program_id) into v_selected_count
    from unnest(p_program_ids) selected(program_id)
    join public.loyalty_programs program
      on program.id = selected.program_id
     and program.tenant_id = v_tenant_id
     and program.is_active = true
     and program.lifecycle_status = 'active'
     and program.accepts_new_members = true;

  if v_selected_count <> cardinality(p_program_ids) then
    raise exception 'One or more selected programs are unavailable' using errcode = '22023';
  end if;

  if exists (
    select 1
      from public.loyalty_programs program
     where program.tenant_id = v_tenant_id
       and program.id = any(p_program_ids)
       and not public.tenant_has_feature(
         v_tenant_id,
         case when program.program_type = 'points' then 'program_points' else 'program_stamps' end
       )
  ) then
    raise exception 'Subscription does not include one of the selected program types' using errcode = '42501';
  end if;

  insert into public.customers (tenant_id, full_name, phone, email, birth_date)
  values (v_tenant_id, v_name, v_phone, v_email, p_birth_date)
  returning id, qr_token, public_token
    into v_customer_id, v_qr_token, v_public_token;

  insert into public.loyalty_cards (tenant_id, customer_id, loyalty_program_id)
  select v_tenant_id, v_customer_id, selected.program_id
    from (select distinct unnest(p_program_ids) as program_id) selected;

  return jsonb_build_object(
    'customerId', v_customer_id,
    'publicToken', v_public_token,
    'qrToken', v_qr_token,
    'cardCount', v_selected_count
  );
exception
  when unique_violation then
    raise exception 'This phone number is already registered for this merchant' using errcode = '23505';
end;
$$;

-- Merchant-created profiles use the same multi-program membership model.
drop function if exists public.merchant_create_customer(text, text);
drop function if exists public.merchant_create_customer(text, text, date, text);
create or replace function public.merchant_create_customer(
  p_full_name text,
  p_phone text,
  p_birth_date date,
  p_email text,
  p_program_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_customer_id uuid;
  v_first_card_id uuid;
  v_phone text;
  v_name text := trim(coalesce(p_full_name, ''));
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if char_length(v_name) not between 2 and 120 then
    raise exception 'Invalid customer name' using errcode = '22023';
  end if;
  v_phone := regexp_replace(trim(coalesce(p_phone, '')), '[[:space:]-]', '', 'g');
  if left(v_phone, 4) = '+216' then v_phone := substring(v_phone from 5); end if;
  if v_phone !~ '^[0-9]{8}$' then
    raise exception 'Invalid Tunisian phone number' using errcode = '22023';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$') then
    raise exception 'Invalid email address' using errcode = '22023';
  end if;
  if p_birth_date is null or p_birth_date > current_date or p_birth_date < date '1900-01-01' then
    raise exception 'Invalid birth date' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_program_ids), 0) = 0 then
    raise exception 'Select at least one loyalty program' using errcode = '22023';
  end if;

  select membership.tenant_id
    into v_tenant_id
    from public.tenant_members membership
    join public.tenants tenant on tenant.id = membership.tenant_id and tenant.status = 'active'
   where membership.user_id = v_user_id
     and membership.status = 'active'
     and membership.role in ('owner', 'manager')
   order by membership.created_at desc
   limit 1;

  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'customers')
     or not public.tenant_has_feature(v_tenant_id, 'manual_customer_add') then
    raise exception 'Merchant access denied' using errcode = '42501';
  end if;

  if exists (
    select 1
      from (select distinct unnest(p_program_ids) as program_id) selected
      left join public.loyalty_programs program
        on program.id = selected.program_id
       and program.tenant_id = v_tenant_id
       and program.is_active = true
       and program.lifecycle_status = 'active'
       and program.accepts_new_members = true
     where program.id is null
  ) then
    raise exception 'One or more selected programs are unavailable' using errcode = '22023';
  end if;

  if exists (
    select 1
      from public.loyalty_programs program
     where program.tenant_id = v_tenant_id
       and program.id = any(p_program_ids)
       and not public.tenant_has_feature(
         v_tenant_id,
         case when program.program_type = 'points' then 'program_points' else 'program_stamps' end
       )
  ) then
    raise exception 'Subscription does not include one of the selected program types' using errcode = '42501';
  end if;

  -- Reuse the existing merchant-scoped profile when the phone is already known.
  -- This keeps one customer row while allowing the merchant to add missing memberships.
  select customer.id into v_customer_id
    from public.customers customer
   where customer.tenant_id = v_tenant_id
     and customer.phone = v_phone
   for update;

  if v_customer_id is null then
    insert into public.customers (tenant_id, full_name, phone, email, birth_date, created_by_user_id)
    values (v_tenant_id, v_name, v_phone, v_email, p_birth_date, v_user_id)
    returning id into v_customer_id;
  end if;

  insert into public.loyalty_cards (tenant_id, customer_id, loyalty_program_id)
  select v_tenant_id, v_customer_id, selected.program_id
    from (select distinct unnest(p_program_ids) as program_id) selected
   where not exists (
     select 1 from public.loyalty_cards existing
      where existing.tenant_id = v_tenant_id
        and existing.customer_id = v_customer_id
        and existing.loyalty_program_id = selected.program_id
   )
   order by selected.program_id;

  select card.id into v_first_card_id
    from public.loyalty_cards card
   where card.tenant_id = v_tenant_id
     and card.customer_id = v_customer_id
     and card.loyalty_program_id = any(p_program_ids)
   order by card.created_at asc, card.id asc
   limit 1;

  return v_first_card_id;
end;
$$;

drop function if exists public.merchant_get_card_by_qr(uuid);
create function public.merchant_get_card_by_qr(p_qr_token uuid)
returns table (
  customer_id uuid,
  customer_name text,
  customer_phone text,
  customer_qr_token uuid,
  cards jsonb
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_qr_token is null then raise exception 'Invalid QR token' using errcode = '22023'; end if;

  return query
  select customer.id,
         customer.full_name,
         customer.phone,
         customer.qr_token,
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'cardId', card.id,
             'programId', program.id,
             'programName', program.name,
             'programType', program.program_type,
             'pointsBalance', card.points_balance,
             'stampsBalance', card.stamps_balance,
             'stampsTarget', program.stamps_target,
             'cardStatus', card.status,
             'programStatus', case
               when program.lifecycle_status = 'transitioning' and program.transition_ends_at <= now() then 'closed'
               else program.lifecycle_status
             end
           ) order by program.created_at asc)
           from public.loyalty_cards card
           join public.loyalty_programs program
             on program.id = card.loyalty_program_id and program.tenant_id = card.tenant_id
           where card.tenant_id = customer.tenant_id and card.customer_id = customer.id
         ), '[]'::jsonb)
    from public.customers customer
    join public.tenants tenant on tenant.id = customer.tenant_id and tenant.status = 'active'
    join public.tenant_members membership
      on membership.tenant_id = customer.tenant_id
     and membership.user_id = v_user_id
     and membership.status = 'active'
   where customer.qr_token = p_qr_token
      or exists (
        select 1 from public.loyalty_cards legacy_card
         where legacy_card.tenant_id = customer.tenant_id
           and legacy_card.customer_id = customer.id
           and legacy_card.qr_token = p_qr_token
      )
   limit 1;

  if not found then
    raise exception 'QR customer not found for this merchant' using errcode = 'P0002';
  end if;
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
    'qrToken', customer.qr_token,
    'logoUrl', branding.logo_url,
    'settings', coalesce(branding.settings, '{}'::jsonb),
    'cards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'cardId', card.id,
        'programId', program.id,
        'programName', program.name,
        'programType', program.program_type,
        'programVersion', program.version_number,
        'stampsTarget', program.stamps_target,
        'pointsBalance', card.points_balance,
        'stampsBalance', card.stamps_balance,
        'cardStatus', card.status,
        'programStatus', case
          when program.lifecycle_status = 'transitioning' and program.transition_ends_at <= now() then 'closed'
          else program.lifecycle_status
        end,
        'transitionEndsAt', program.transition_ends_at,
        'rewards', coalesce((
          select jsonb_agg(jsonb_build_object(
            'name', reward.name,
            'description', reward.description,
            'pointsCost', reward.points_cost,
            'stampsCost', reward.stamps_cost
          ) order by reward.created_at asc)
          from public.rewards reward
          where reward.tenant_id = card.tenant_id
            and reward.loyalty_program_id = card.loyalty_program_id
            and reward.is_active = true
        ), '[]'::jsonb)
      ) order by program.created_at asc)
      from public.loyalty_cards card
      join public.loyalty_programs program
        on program.id = card.loyalty_program_id and program.tenant_id = card.tenant_id
      where card.tenant_id = customer.tenant_id
        and card.customer_id = customer.id
    ), '[]'::jsonb)
  )
  from public.customers customer
  join public.tenants tenant on tenant.id = customer.tenant_id and tenant.status = 'active'
  left join public.merchant_branding_settings branding on branding.tenant_id = customer.tenant_id
  where customer.public_token = p_public_token
     or exists (
       select 1 from public.loyalty_cards legacy_card
        where legacy_card.tenant_id = customer.tenant_id
          and legacy_card.customer_id = customer.id
          and legacy_card.public_token = p_public_token
     )
  limit 1;
$$;

revoke all on function public.public_get_enrollment_config(text) from public;
revoke all on function public.public_register_customer(text, text, text, text, date, uuid[]) from public;
revoke all on function public.public_get_loyalty_card(uuid) from public;
revoke all on function public.merchant_create_customer(text, text, date, text, uuid[]) from public, anon;
revoke all on function public.merchant_get_card_by_qr(uuid) from public, anon;
grant execute on function public.public_get_enrollment_config(text) to anon, authenticated;
grant execute on function public.public_register_customer(text, text, text, text, date, uuid[]) to anon, authenticated;
grant execute on function public.public_get_loyalty_card(uuid) to anon, authenticated;
grant execute on function public.merchant_create_customer(text, text, date, text, uuid[]) to authenticated;
grant execute on function public.merchant_get_card_by_qr(uuid) to authenticated;

commit;
