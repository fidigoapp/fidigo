import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

type Campaign = {
  id: string;
  tenant_id: string;
  title: string;
  message: string;
  target_url: string | null;
  audience_filter: { program_ids?: string[] };
  status: string;
  scheduled_at: string | null;
};

type PushSubscriptionRow = {
  id: string;
  customer_id: string;
  endpoint: string;
  p256dh_key: string;
  auth_key: string;
};

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "mailto:notifications@fidigo.app";

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

async function sendCampaign(campaignId: string) {
  const { data: campaign, error: campaignError } = await supabase
    .from("marketing_campaigns")
    .select("id, tenant_id, title, message, target_url, audience_filter, status, scheduled_at")
    .eq("id", campaignId)
    .maybeSingle();

  if (campaignError || !campaign) throw new Error("CAMPAIGN_NOT_FOUND");
  const typedCampaign = campaign as Campaign;
  if (!["draft", "scheduled"].includes(typedCampaign.status)) {
    return { campaign_id: campaignId, skipped: true, reason: "INVALID_STATUS" };
  }
  if (typedCampaign.status === "scheduled" && typedCampaign.scheduled_at && new Date(typedCampaign.scheduled_at) > new Date()) {
    return { campaign_id: campaignId, skipped: true, reason: "NOT_DUE" };
  }

  // Claim the campaign before delivery. Only one worker can move it to sending.
  const { data: claimed, error: claimError } = await supabase
    .from("marketing_campaigns")
    .update({ status: "sending", updated_at: new Date().toISOString() })
    .eq("id", campaignId)
    .in("status", ["draft", "scheduled"])
    .select("id")
    .maybeSingle();

  if (claimError || !claimed) return { campaign_id: campaignId, skipped: true, reason: "ALREADY_CLAIMED" };

  let subscriptionsQuery = supabase
    .from("customer_push_subscriptions")
    .select("id, customer_id, endpoint, p256dh_key, auth_key")
    .eq("tenant_id", typedCampaign.tenant_id)
    .is("revoked_at", null);

  const programIds = Array.isArray(typedCampaign.audience_filter?.program_ids)
    ? typedCampaign.audience_filter.program_ids.filter((id) => typeof id === "string")
    : [];

  if (programIds.length > 0) {
    const { data: cards, error: cardsError } = await supabase
      .from("loyalty_cards")
      .select("customer_id")
      .eq("tenant_id", typedCampaign.tenant_id)
      .eq("status", "active")
      .in("loyalty_program_id", programIds);

    if (cardsError) throw cardsError;
    const customerIds = [...new Set((cards ?? []).map((card) => card.customer_id))];
    if (customerIds.length === 0) {
      await supabase.from("marketing_campaigns").update({
        status: "sent", total_recipients: 0, delivered_count: 0, failed_count: 0,
        sent_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq("id", campaignId);
      return { campaign_id: campaignId, total: 0, delivered: 0, failed: 0 };
    }
    subscriptionsQuery = subscriptionsQuery.in("customer_id", customerIds);
  }

  const { data: subscriptions, error: subscriptionsError } = await subscriptionsQuery;
  if (subscriptionsError) throw subscriptionsError;

  const recipients = (subscriptions ?? []) as PushSubscriptionRow[];
  const { data: previousDeliveries, error: previousError } = await supabase
    .from("push_campaign_deliveries")
    .select("subscription_id")
    .eq("tenant_id", typedCampaign.tenant_id)
    .eq("campaign_id", campaignId)
    .eq("status", "sent");

  if (previousError) throw previousError;
  const alreadySent = new Set((previousDeliveries ?? []).map((row) => row.subscription_id));
  const pending = recipients.filter((row) => !alreadySent.has(row.id));

  let delivered = alreadySent.size;
  let failed = 0;

  for (const subscription of pending) {
    try {
      await webpush.sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh_key, auth: subscription.auth_key } },
        JSON.stringify({
          title: typedCampaign.title,
          body: typedCampaign.message,
          url: typedCampaign.target_url ?? "/",
          tag: "fidigo-campaign-" + campaignId,
        }),
        { TTL: 60 * 60 * 24 },
      );
      delivered += 1;
      await supabase.from("push_campaign_deliveries").upsert({
        tenant_id: typedCampaign.tenant_id,
        campaign_id: campaignId,
        subscription_id: subscription.id,
        status: "sent",
        sent_at: new Date().toISOString(),
        error_code: null,
      }, { onConflict: "campaign_id,subscription_id" });
    } catch (error) {
      failed += 1;
      const statusCode = typeof error === "object" && error !== null && "statusCode" in error
        ? Number((error as { statusCode: unknown }).statusCode)
        : null;
      const expired = statusCode === 404 || statusCode === 410;
      await supabase.from("push_campaign_deliveries").upsert({
        tenant_id: typedCampaign.tenant_id,
        campaign_id: campaignId,
        subscription_id: subscription.id,
        status: expired ? "expired" : "failed",
        provider_status: statusCode,
        error_code: expired ? "SUBSCRIPTION_EXPIRED" : "PUSH_DELIVERY_FAILED",
      }, { onConflict: "campaign_id,subscription_id" });

      if (expired) {
        await supabase.from("customer_push_subscriptions")
          .update({ revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq("id", subscription.id);
      }
    }
  }

  const total = recipients.length;
  const status = failed === 0 ? "sent" : delivered > 0 ? "partially_sent" : "failed";
  const { error: updateError } = await supabase.from("marketing_campaigns").update({
    status,
    total_recipients: total,
    delivered_count: delivered,
    failed_count: failed,
    sent_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", campaignId);

  if (updateError) throw updateError;
  return { campaign_id: campaignId, total, delivered, failed, status };
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey) {
    return Response.json({ error: "PUSH_SERVICE_NOT_CONFIGURED" }, { status: 500 });
  }
  if (request.headers.get("authorization") !== "Bearer " + serviceRoleKey) {
    return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await request.json();
    if (body?.dispatch_due === true) {
      const { data: dueCampaigns, error } = await supabase
        .from("marketing_campaigns")
        .select("id")
        .eq("status", "scheduled")
        .lte("scheduled_at", new Date().toISOString())
        .order("scheduled_at", { ascending: true })
        .limit(25);
      if (error) throw error;
      const results = [];
      for (const campaign of dueCampaigns ?? []) {
        try {
          results.push(await sendCampaign(campaign.id));
        } catch {
          results.push({ campaign_id: campaign.id, error: "DELIVERY_FAILED" });
        }
      }
      return Response.json({ processed: results.length, results });
    }

    if (typeof body?.campaign_id !== "string") {
      return Response.json({ error: "CAMPAIGN_ID_REQUIRED" }, { status: 400 });
    }
    return Response.json(await sendCampaign(body.campaign_id));
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";
    return Response.json({ error: message }, { status: 500 });
  }
});
