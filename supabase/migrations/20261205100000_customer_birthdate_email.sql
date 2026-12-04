-- Optional customer profile details: date of birth and email.
-- Apply after 20261205090000_secure_loyalty_operations.sql.
begin;

alter table public.customers
  add column if not exists birth_date date,
  add column if not exists email text;

-- Remove the previous two-argument overload to avoid ambiguity with defaults.
drop function if exists public.merchant_create_customer(text, text);

create or replace function public.merchant_create_customer(
  p_full_name text,
  p_phone text,
  p_birth_date date default null,
  p_email text default null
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
  v_email text;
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
  if p_birth_date is not null and (p_birth_date > current_date or p_birth_date < date '1900-01-01') then
    raise exception 'Invalid customer birth date' using errcode = '22023';
  end if;
  v_email := nullif(lower(trim(coalesce(p_email, ''))), '');
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[A-Za-z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$') then
    raise exception 'Invalid customer email' using errcode = '22023';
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

  insert into public.customers (tenant_id, full_name, phone, email, birth_date, created_by_user_id)
  values (v_tenant_id, trim(p_full_name), v_phone, v_email, p_birth_date, v_user_id)
  returning id into v_customer_id;

  insert into public.loyalty_cards (tenant_id, customer_id, loyalty_program_id)
  values (v_tenant_id, v_customer_id, v_program_id)
  returning id into v_card_id;
  return v_card_id;
end;
$customer$;

revoke all on function public.merchant_create_customer(text, text) from public, anon, authenticated;
revoke all on function public.merchant_create_customer(text, text, date, text) from public, anon;
grant execute on function public.merchant_create_customer(text, text, date, text) to authenticated;

commit;
