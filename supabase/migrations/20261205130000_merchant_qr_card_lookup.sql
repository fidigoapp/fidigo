-- Resolve a loyalty card from its unguessable QR token within the authenticated merchant tenant.
begin;

create or replace function public.merchant_get_card_by_qr(p_qr_token uuid)
returns table (
  card_id uuid,
  customer_name text,
  customer_phone text,
  points_balance integer,
  stamps_balance integer,
  card_status text,
  program_type text,
  stamps_target integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_qr_token is null then
    raise exception 'Invalid QR token' using errcode = '22023';
  end if;

  return query
  select c.id, cu.full_name, cu.phone, c.points_balance, c.stamps_balance,
         c.status, lp.program_type, lp.stamps_target
  from public.loyalty_cards c
  join public.customers cu on cu.id = c.customer_id and cu.tenant_id = c.tenant_id
  join public.loyalty_programs lp on lp.id = c.loyalty_program_id and lp.tenant_id = c.tenant_id
  join public.tenants t on t.id = c.tenant_id and t.status = 'active'
  join public.tenant_members tm on tm.tenant_id = c.tenant_id
    and tm.user_id = v_user_id and tm.status = 'active'
  where c.qr_token = p_qr_token
  limit 1;

  if not found then
    raise exception 'QR card not found for this merchant' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.merchant_get_card_by_qr(uuid) from public, anon;
grant execute on function public.merchant_get_card_by_qr(uuid) to authenticated;

commit;
