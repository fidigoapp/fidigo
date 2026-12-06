-- Fidigo: reversible archive for completed merchant marketing campaigns.
-- Apply after migration 33 (public marketing notification page).

begin;

alter table public.marketing_campaigns
  add column if not exists archived_at timestamptz;

create index if not exists marketing_campaigns_archived_idx
  on public.marketing_campaigns (tenant_id, archived_at desc)
  where archived_at is not null;

drop function if exists public.merchant_list_marketing_campaigns();

create function public.merchant_list_marketing_campaigns()
returns table (
  id uuid,
  title text,
  message text,
  target_url text,
  audience_filter jsonb,
  status text,
  archived_at timestamptz,
  scheduled_at timestamptz,
  sent_at timestamptz,
  total_recipients integer,
  delivered_count integer,
  failed_count integer,
  created_at timestamptz,
  active_subscriptions bigint
)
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
   where membership.user_id = v_user_id
     and membership.status = 'active'
     and membership.role in ('owner', 'manager')
   order by membership.created_at desc
   limit 1;
  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'marketing_campaigns') then
    raise exception 'Marketing campaigns are not included in this offer' using errcode = '42501';
  end if;
  return query
  select campaign.id, campaign.title, campaign.message, campaign.target_url,
         campaign.audience_filter, campaign.status, campaign.archived_at,
         campaign.scheduled_at, campaign.sent_at, campaign.total_recipients,
         campaign.delivered_count, campaign.failed_count, campaign.created_at,
         (select count(*) from public.customer_push_subscriptions subscription
           where subscription.tenant_id = campaign.tenant_id
             and subscription.revoked_at is null)
    from public.marketing_campaigns campaign
   where campaign.tenant_id = v_tenant_id
   order by campaign.created_at desc
   limit 100;
end;
$$;

revoke all on function public.merchant_list_marketing_campaigns() from public, anon;
grant execute on function public.merchant_list_marketing_campaigns() to authenticated;

create or replace function public.merchant_archive_marketing_campaign(p_campaign_id uuid)
returns boolean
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
   where membership.user_id = v_user_id and membership.status = 'active'
     and membership.role in ('owner', 'manager')
   order by membership.created_at desc limit 1;
  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'marketing_campaigns') then
    raise exception 'Marketing campaigns are not included in this offer' using errcode = '42501';
  end if;
  update public.marketing_campaigns
     set archived_at = now(), updated_at = now()
   where tenant_id = v_tenant_id and id = p_campaign_id
     and status in ('sent', 'partially_sent', 'failed', 'cancelled')
     and archived_at is null;
  return found;
end;
$$;

create or replace function public.merchant_restore_marketing_campaign(p_campaign_id uuid)
returns boolean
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
   where membership.user_id = v_user_id and membership.status = 'active'
     and membership.role in ('owner', 'manager')
   order by membership.created_at desc limit 1;
  if v_tenant_id is null or not public.tenant_has_feature(v_tenant_id, 'marketing_campaigns') then
    raise exception 'Marketing campaigns are not included in this offer' using errcode = '42501';
  end if;
  update public.marketing_campaigns
     set archived_at = null, updated_at = now()
   where tenant_id = v_tenant_id and id = p_campaign_id and archived_at is not null;
  return found;
end;
$$;

revoke all on function public.merchant_archive_marketing_campaign(uuid) from public, anon;
grant execute on function public.merchant_archive_marketing_campaign(uuid) to authenticated;
revoke all on function public.merchant_restore_marketing_campaign(uuid) from public, anon;
grant execute on function public.merchant_restore_marketing_campaign(uuid) to authenticated;

commit;
