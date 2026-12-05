-- Fidigo: reusable, tenant-scoped marketing audience segments.
begin;

create table if not exists public.marketing_segments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 80),
  audience_filter jsonb not null check (jsonb_typeof(audience_filter) = 'object'),
  created_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, name)
);

alter table public.marketing_segments enable row level security;
revoke all on public.marketing_segments from anon, authenticated;

create or replace function public.merchant_save_marketing_segment(
  p_name text,
  p_audience_filter jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
  v_segment_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_name is null or char_length(trim(p_name)) not between 2 and 80
     or p_audience_filter is null or jsonb_typeof(p_audience_filter) <> 'object' then
    raise exception 'Invalid marketing segment' using errcode = '22023';
  end if;

  select membership.tenant_id into v_tenant_id
    from public.tenant_members membership
    join public.tenants tenant on tenant.id = membership.tenant_id and tenant.status = 'active'
   where membership.user_id = v_user_id
     and membership.status = 'active'
     and membership.role in ('owner', 'manager')
   order by membership.created_at desc
   limit 1;

  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'marketing_campaigns') then
    raise exception 'Marketing campaigns are not included in this offer' using errcode = '42501';
  end if;

  insert into public.marketing_segments (tenant_id, name, audience_filter, created_by_user_id)
  values (v_tenant_id, trim(p_name), p_audience_filter, v_user_id)
  returning id into v_segment_id;
  return v_segment_id;
end;
$$;

create or replace function public.merchant_list_marketing_segments()
returns table (id uuid, name text, audience_filter jsonb, created_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;

  select membership.tenant_id into v_tenant_id
    from public.tenant_members membership
    join public.tenants tenant on tenant.id = membership.tenant_id and tenant.status = 'active'
   where membership.user_id = v_user_id
     and membership.status = 'active'
     and membership.role in ('owner', 'manager')
   order by membership.created_at desc
   limit 1;

  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'marketing_campaigns') then
    raise exception 'Marketing campaigns are not included in this offer' using errcode = '42501';
  end if;

  return query
  select segment.id, segment.name, segment.audience_filter, segment.created_at
    from public.marketing_segments segment
   where segment.tenant_id = v_tenant_id
   order by segment.name asc
   limit 100;
end;
$$;

revoke all on function public.merchant_save_marketing_segment(text,jsonb) from public, anon;
grant execute on function public.merchant_save_marketing_segment(text,jsonb) to authenticated;
revoke all on function public.merchant_list_marketing_segments() from public, anon;
grant execute on function public.merchant_list_marketing_segments() to authenticated;

commit;
