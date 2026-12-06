-- Fidigo: correct email validation for manual merchant customer creation.
-- Safe to apply after migration 27; redefines the existing RPC without changing its contract.
begin;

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
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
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

revoke all on function public.merchant_create_customer(text,text,date,text,uuid[]) from public, anon;
grant execute on function public.merchant_create_customer(text,text,date,text,uuid[]) to authenticated;

commit;
