import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

type Campaign = {
  id: string;
  tenant_id: string;
  title: string;
  message: string;
  target_url: string | null;
  audience_filter: {
    program_ids?: string[];
    customer_ids?: string[];
    inactive_days?: number;
    min_points?: number;
    max_points?: number;
    birthday_within_days?: number;
  };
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
  const [{ data: merchant }, { data: branding }] = await Promise.all([
    supabase.from("tenants").select("name").eq("id", typedCampaign.tenant_id).maybeSingle(),
    supabase.from("merchant_branding_settings").select("logo_url").eq("tenant_id", typedCampaign.tenant_id).maybeSingle(),
  ]);
  const merchantName = typeof merchant?.name === "string" && merchant.name.trim()
    ? merchant.name.trim()
    : "Fidigo";
  const merchantIcon = typeof branding?.logo_url === "string" && branding.logo_url.startsWith("https://")
    ? branding.logo_url
    : "/logo-symbole-only.svg";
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

  let recipients = (subscriptions ?? []) as PushSubscriptionRow[];
  const customerIds = [...new Set(recipients.map((row) => row.customer_id))];
  const explicitCustomerIds = Array.isArray(typedCampaign.audience_filter?.customer_ids)
    ? typedCampaign.audience_filter.customer_ids.filter((id) => typeof id === "string")
    : [];
  const inactiveDays = Number.isInteger(typedCampaign.audience_filter?.inactive_days)
    ? Number(typedCampaign.audience_filter.inactive_days)
    : null;
  const minPoints = Number.isInteger(typedCampaign.audience_filter?.min_points)
    ? Number(typedCampaign.audience_filter.min_points)
    : null;
  const maxPoints = Number.isInteger(typedCampaign.audience_filter?.max_points)
    ? Number(typedCampaign.audience_filter.max_points)
    : null;
  const birthdayWithinDays = Number.isInteger(typedCampaign.audience_filter?.birthday_within_days)
    ? Number(typedCampaign.audience_filter.birthday_within_days)
    : null;

  if (customerIds.length > 0 && (explicitCustomerIds.length > 0 || inactiveDays !== null || minPoints !== null || maxPoints !== null || birthdayWithinDays !== null)) {
    const allCardsResult = await supabase.from("loyalty_cards")
      .select("id, customer_id, points_balance, status")
      .eq("tenant_id", typedCampaign.tenant_id)
      .in("customer_id", customerIds);
    if (allCardsResult.error) throw allCardsResult.error;
    const allCards = allCardsResult.data ?? [];
    const cardIds = allCards.map((card) => card.id);
    const [customersResult, transactionsResult] = await Promise.all([
      supabase.from("customers").select("id, birth_date, created_at").eq("tenant_id", typedCampaign.tenant_id).in("id", customerIds),
      cardIds.length
        ? supabase.from("loyalty_transactions").select("created_at, loyalty_card_id").eq("tenant_id", typedCampaign.tenant_id).in("loyalty_card_id", cardIds).order("created_at", { ascending: false })
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (customersResult.error) throw customersResult.error;
    if (transactionsResult.error) throw transactionsResult.error;

    const customerById = new Map((customersResult.data ?? []).map((customer) => [customer.id, customer]));
    const pointsByCustomer = new Map<string, number>();
    for (const card of allCards) {
      if (card.status === "active") pointsByCustomer.set(card.customer_id, (pointsByCustomer.get(card.customer_id) ?? 0) + card.points_balance);
    }
    const lastVisitByCustomer = new Map<string, string>();
    const cardOwnerById = new Map<string, string>();
    for (const card of allCards) cardOwnerById.set(card.id, card.customer_id);
    for (const transaction of transactionsResult.data ?? []) {
      const ownerId = cardOwnerById.get(transaction.loyalty_card_id);
      if (ownerId && !lastVisitByCustomer.has(ownerId)) lastVisitByCustomer.set(ownerId, transaction.created_at);
    }

    const now = new Date();
    const birthdayMatches = (birthDate: string | null, days: number) => {
      if (!birthDate) return false;
      const [, monthText, dayText] = birthDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? [];
      if (!monthText || !dayText) return false;
      for (let offset = 0; offset <= days; offset += 1) {
        const candidate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset));
        if (candidate.getUTCMonth() + 1 === Number(monthText) && candidate.getUTCDate() === Number(dayText)) return true;
      }
      return false;
    };

    recipients = recipients.filter((recipient) => {
      const customer = customerById.get(recipient.customer_id);
      if (!customer) return false;
      if (explicitCustomerIds.length > 0 && !explicitCustomerIds.includes(recipient.customer_id)) return false;
      const points = pointsByCustomer.get(recipient.customer_id) ?? 0;
      if (minPoints !== null && points < minPoints) return false;
      if (maxPoints !== null && points > maxPoints) return false;
      if (inactiveDays !== null) {
        const lastVisit = lastVisitByCustomer.get(recipient.customer_id) ?? customer.created_at;
        if (new Date(lastVisit).getTime() > Date.now() - inactiveDays * 24 * 60 * 60 * 1000) return false;
      }
      if (birthdayWithinDays !== null && !birthdayMatches(customer.birth_date, birthdayWithinDays)) return false;
      return true;
    });
  }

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
          title: merchantName,
          body: typedCampaign.title + " — " + typedCampaign.message,
          icon: merchantIcon,
          // Always open the minimal public message page, never a merchant dashboard or arbitrary destination.\n          url: "/fr/notification/" + campaignId,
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
