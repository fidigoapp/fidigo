-- Fidigo: synchronize subscribed merchants' feature entitlements when an offer changes.
-- Standard offers update every subscribed merchant. Custom offers are tenant-specific,
-- so only their assigned merchant is affected. Contract price/discount snapshots stay unchanged.

begin;

create or replace function public.sync_subscription_features_after_offer_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_subscription public.tenant_subscriptions%rowtype;
begin
  if new.features is not distinct from old.features then
    return new;
  end if;

  for v_subscription in
    select subscription.*
      from public.tenant_subscriptions subscription
     where subscription.offer_id = new.id
       and subscription.contract_features is distinct from new.features
     for update
  loop
    update public.tenant_subscriptions
       set contract_features = new.features,
           updated_at = now()
     where tenant_id = v_subscription.tenant_id;

    insert into public.tenant_subscription_history (
      tenant_id, event_type, previous_snapshot, new_snapshot, actor_user_id, reason
    ) values (
      v_subscription.tenant_id,
      'changed',
      jsonb_build_object(
        'offer_id', v_subscription.offer_id,
        'offer_name', v_subscription.contract_offer_name,
        'contract_features', v_subscription.contract_features
      ),
      jsonb_build_object(
        'offer_id', v_subscription.offer_id,
        'offer_name', v_subscription.contract_offer_name,
        'contract_features', new.features
      ),
      auth.uid(),
      'Synchronisation automatique des fonctionnalités après modification de l’offre'
    );

    insert into public.commercial_operation_logs (
      tenant_id, actor_user_id, action, outcome, entity_type, entity_id,
      reason_code, message, details
    ) values (
      v_subscription.tenant_id,
      auth.uid(),
      'subscription.features_synchronized',
      'ok',
      'subscription',
      v_subscription.tenant_id::text,
      'OFFER_FEATURES_UPDATED',
      'Les fonctionnalités du contrat ont été synchronisées avec l’offre.',
      jsonb_build_object(
        'offer_id', new.id,
        'enabled_features', new.features,
        'previous_features', v_subscription.contract_features
      )
    );
  end loop;

  return new;
end;
$$;

revoke all on function public.sync_subscription_features_after_offer_change() from public, anon, authenticated;

drop trigger if exists subscription_offer_sync_features on public.subscription_offers;
create trigger subscription_offer_sync_features
after update of features on public.subscription_offers
for each row
execute function public.sync_subscription_features_after_offer_change();

commit;
