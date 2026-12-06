-- Public, minimal landing page opened from a marketing notification.
-- Exposes only the delivered campaign copy and merchant identity, never audience data.

begin;

create or replace function public.public_get_marketing_campaign_notification(p_campaign_id uuid)
returns table (
  title text,
  message text,
  merchant_name text,
  merchant_logo_url text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select campaign.title,
         campaign.message,
         tenant.name,
         branding.logo_url
    from public.marketing_campaigns campaign
    join public.tenants tenant on tenant.id = campaign.tenant_id
    left join public.merchant_branding_settings branding on branding.tenant_id = campaign.tenant_id
   where campaign.id = p_campaign_id
     and campaign.status in ('sending', 'sent', 'partially_sent')
   limit 1;
$$;

revoke all on function public.public_get_marketing_campaign_notification(uuid) from public;
grant execute on function public.public_get_marketing_campaign_notification(uuid) to anon, authenticated;

commit;
