-- Public customer enrollment and bearer-link digital loyalty cards.
-- Apply after 20261205140000_merchant_branding_settings.sql.

begin;

alter table public.merchant_branding_settings
  add column if not exists enrollment_enabled boolean not null default false;

alter table public.loyalty_cards
  add column if not exists public_token uuid not null default gen_random_uuid();

create unique index if not exists loyalty_cards_public_token_uidx
  on public.loyalty_cards(public_token);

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
  if p_slug is null or char_length(trim(p_slug)) < 3 then
    return null;
  end if;

  select jsonb_build_object(
    'tenantName', t.name,
    'tenantSlug', t.slug,
    'programName', lp.name,
    'programType', lp.program_type,
    'stampsTarget', lp.stamps_target,
    'logoUrl', mbs.logo_url,
    'settings', coalesce(mbs.settings, '{}'::jsonb)
  )
  into v_result
  from public.tenants t
  join public.loyalty_programs lp on lp.tenant_id = t.id and lp.is_active = true
  join public.merchant_branding_settings mbs on mbs.tenant_id = t.id
  where t.slug = lower(trim(p_slug))
    and t.status = 'active'
    and mbs.enrollment_enabled = true
  order by lp.created_at asc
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
    raise exception 'Invalid customer name' using errcode = '22023';
  end if;
  if v_phone !~ '^[0-9]{8}$' then
    raise exception 'Invalid Tunisian phone number' using errcode = '22023';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
    raise exception 'Invalid email address' using errcode = '22023';
  end if;
  if p_birth_date is not null and (p_birth_date > current_date or p_birth_date < date '1900-01-01') then
    raise exception 'Invalid birth date' using errcode = '22023';
  end if;

  select t.id, lp.id, mbs.settings
    into v_tenant_id, v_program_id, v_settings
  from public.tenants t
  join public.loyalty_programs lp on lp.tenant_id = t.id and lp.is_active = true
  join public.merchant_branding_settings mbs on mbs.tenant_id = t.id
  where t.slug = lower(trim(p_slug))
    and t.status = 'active'
    and mbs.enrollment_enabled = true
  order by lp.created_at asc
  limit 1;

  if v_tenant_id is null then
    raise exception 'Enrollment is not available' using errcode = 'P0002';
  end if;

  if coalesce((v_settings->>'askEmail')::boolean, false) and v_email is null then
    raise exception 'Email is required' using errcode = '22023';
  end if;
  if coalesce((v_settings->>'askBirthDate')::boolean, false) and p_birth_date is null then
    raise exception 'Birth date is required' using errcode = '22023';
  end if;

  insert into public.customers (tenant_id, full_name, phone, email, birth_date)
  values (v_tenant_id, v_name, v_phone, v_email, p_birth_date)
  returning id into v_customer_id;

  insert into public.loyalty_cards (tenant_id, customer_id, loyalty_program_id)
  values (v_tenant_id, v_customer_id, v_program_id)
  returning qr_token, public_token into v_qr_token, v_public_token;

  return jsonb_build_object('publicToken', v_public_token, 'qrToken', v_qr_token);
exception
  when unique_violation then
    raise exception 'This phone number is already registered for this merchant' using errcode = '23505';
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
    'tenantName', t.name,
    'customerName', c.full_name,
    'programName', lp.name,
    'programType', lp.program_type,
    'stampsTarget', lp.stamps_target,
    'pointsBalance', lc.points_balance,
    'stampsBalance', lc.stamps_balance,
    'qrToken', lc.qr_token,
    'cardStatus', lc.status,
    'logoUrl', mbs.logo_url,
    'settings', coalesce(mbs.settings, '{}'::jsonb),
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', r.name,
        'description', r.description,
        'pointsCost', r.points_cost,
        'stampsCost', r.stamps_cost
      ) order by r.created_at asc)
      from public.rewards r
      where r.tenant_id = lc.tenant_id
        and r.loyalty_program_id = lc.loyalty_program_id
        and r.is_active = true
    ), '[]'::jsonb)
  )
  from public.loyalty_cards lc
  join public.customers c on c.id = lc.customer_id and c.tenant_id = lc.tenant_id
  join public.tenants t on t.id = lc.tenant_id and t.status = 'active'
  join public.loyalty_programs lp on lp.id = lc.loyalty_program_id and lp.tenant_id = lc.tenant_id
  left join public.merchant_branding_settings mbs on mbs.tenant_id = lc.tenant_id
  where lc.public_token = p_public_token
  limit 1;
$$;

revoke all on function public.public_get_enrollment_config(text) from public;
revoke all on function public.public_register_customer(text, text, text, text, date) from public;
revoke all on function public.public_get_loyalty_card(uuid) from public;
grant execute on function public.public_get_enrollment_config(text) to anon, authenticated;
grant execute on function public.public_register_customer(text, text, text, text, date) to anon, authenticated;
grant execute on function public.public_get_loyalty_card(uuid) to anon, authenticated;

commit;
