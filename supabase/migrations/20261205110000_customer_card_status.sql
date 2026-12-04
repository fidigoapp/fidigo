-- Allow merchants to block and unblock an individual loyalty card.
-- Balances and customer history are preserved; existing earning/redemption RPCs
-- already require card status = 'active'.

begin;

create or replace function public.merchant_set_loyalty_card_status(
  p_loyalty_card_id uuid,
  p_status text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_loyalty_card_id is null or p_status is null or p_status not in ('active', 'blocked') then
    raise exception 'Invalid loyalty card status request' using errcode = '22023';
  end if;

  select c.tenant_id
    into v_tenant_id
  from public.loyalty_cards c
  join public.tenants t
    on t.id = c.tenant_id and t.status = 'active'
  join public.tenant_members tm
    on tm.tenant_id = c.tenant_id
   and tm.user_id = v_user_id
   and tm.status = 'active'
  where c.id = p_loyalty_card_id
  for update of c;

  if not found then
    raise exception 'Loyalty card not found for this merchant' using errcode = '42501';
  end if;

  update public.loyalty_cards
  set status = p_status,
      updated_at = now()
  where id = p_loyalty_card_id
    and tenant_id = v_tenant_id;

  return p_loyalty_card_id;
end;
$$;

revoke all on function public.merchant_set_loyalty_card_status(uuid, text) from public, anon;
grant execute on function public.merchant_set_loyalty_card_status(uuid, text) to authenticated;

commit;
