-- Merchant contact phone for Super Admin billing follow-up.
begin;
alter table public.tenants add column if not exists phone text;
update public.tenants t set phone = u.phone from public.tenant_members tm join auth.users u on u.id = tm.user_id where tm.tenant_id = t.id and tm.role = 'owner' and nullif(trim(coalesce(u.phone,'')), '') is not null and nullif(trim(coalesce(t.phone,'')), '') is null;
create or replace function public.admin_update_merchant_phone(p_tenant_id uuid, p_phone text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_phone text := nullif(trim(p_phone), '');
begin
 if not public.is_platform_admin() then raise exception 'Platform admin access required' using errcode = '42501'; end if;
 if v_phone is not null and char_length(v_phone) > 30 then raise exception 'Phone number is too long' using errcode = '22023'; end if;
 update public.tenants set phone = v_phone, updated_at = now() where id = p_tenant_id;
 if not found then raise exception 'Merchant not found' using errcode = 'P0002'; end if;
 insert into public.platform_admin_audit_logs (actor_user_id, action, target_type, target_id, metadata) values (auth.uid(), 'merchant_phone_updated', 'tenant', p_tenant_id::text, jsonb_build_object('phone_updated', v_phone is not null));
end; $$;
revoke all on function public.admin_update_merchant_phone(uuid,text) from public, anon;
grant execute on function public.admin_update_merchant_phone(uuid,text) to authenticated;
commit;
