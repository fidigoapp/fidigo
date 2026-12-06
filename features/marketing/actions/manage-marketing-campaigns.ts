"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createMarketingCampaignAction(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const targetUrl = String(formData.get("target_url") ?? "").trim();
  const scheduleValue = String(formData.get("scheduled_at") ?? "").trim();
  const timezoneOffset = Number(formData.get("timezone_offset") ?? 0);
  const programIds = [...new Set(formData.getAll("program_ids").map(String).filter((value) => /^[0-9a-f-]{36}$/i.test(value)))];
  const customerIds = [...new Set(formData.getAll("customer_ids").map(String).filter((value) => /^[0-9a-f-]{36}$/i.test(value)))];
  const inactiveDaysValue = String(formData.get("inactive_days") ?? "").trim();
  const minPointsValue = String(formData.get("min_points") ?? "").trim();
  const maxPointsValue = String(formData.get("max_points") ?? "").trim();
  const birthdayDaysValue = String(formData.get("birthday_within_days") ?? "").trim();
  const inactiveDays = inactiveDaysValue ? Number(inactiveDaysValue) : null;
  const minPoints = minPointsValue ? Number(minPointsValue) : null;
  const maxPoints = maxPointsValue ? Number(maxPointsValue) : null;
  const birthdayWithinDays = birthdayDaysValue ? Number(birthdayDaysValue) : null;

  if (title.length < 2 || title.length > 80 || message.length < 2 || message.length > 240) {
    throw new Error("Le titre doit contenir 2 à 80 caractères et le message 2 à 240 caractères.");
  }
  if (targetUrl && (!targetUrl.startsWith("https://") || targetUrl.length > 2048)) {
    throw new Error("Le lien de destination doit être une URL HTTPS valide.");
  }
  if (inactiveDays !== null && (!Number.isInteger(inactiveDays) || inactiveDays < 1 || inactiveDays > 3650)) throw new Error("Délai d’inactivité invalide.");
  if (minPoints !== null && (!Number.isInteger(minPoints) || minPoints < 0 || minPoints > 10000000)) throw new Error("Solde minimum invalide.");
  if (maxPoints !== null && (!Number.isInteger(maxPoints) || maxPoints < 0 || maxPoints > 10000000)) throw new Error("Solde maximum invalide.");
  if (minPoints !== null && maxPoints !== null && minPoints > maxPoints) throw new Error("Le minimum de points doit être inférieur ou égal au maximum.");
  if (birthdayWithinDays !== null && (!Number.isInteger(birthdayWithinDays) || birthdayWithinDays < 0 || birthdayWithinDays > 30)) throw new Error("Période d’anniversaire invalide.");
  if (!Number.isInteger(timezoneOffset) || timezoneOffset < -840 || timezoneOffset > 840) {
    throw new Error("Fuseau horaire invalide.");
  }
  const localAsUtc = scheduleValue ? new Date(scheduleValue + ":00Z") : null;
  const scheduledAt = localAsUtc ? new Date(localAsUtc.getTime() + timezoneOffset * 60_000) : null;
  if (scheduledAt && (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now())) {
    throw new Error("La date de programmation doit être dans le futur.");
  }

  const supabase = await createClient();
  let audienceFilter: Record<string, unknown> = {
    program_ids: programIds,
    customer_ids: customerIds,
    ...(inactiveDays !== null ? { inactive_days: inactiveDays } : {}),
    ...(minPoints !== null ? { min_points: minPoints } : {}),
    ...(maxPoints !== null ? { max_points: maxPoints } : {}),
    ...(birthdayWithinDays !== null ? { birthday_within_days: birthdayWithinDays } : {}),
  };

  const selectedSegmentId = String(formData.get("segment_id") ?? "").trim();
  if (selectedSegmentId) {
    if (!/^[0-9a-f-]{36}$/i.test(selectedSegmentId)) throw new Error("Segment invalide.");
    const { data: savedSegments, error: segmentsError } = await supabase.rpc("merchant_list_marketing_segments");
    if (segmentsError) throw new Error(segmentsError.message);
    const selectedSegment = Array.isArray(savedSegments)
      ? savedSegments.find((segment: { id?: string; audience_filter?: Record<string, unknown> }) => segment.id === selectedSegmentId)
      : null;
    if (!selectedSegment?.audience_filter) throw new Error("Ce segment n'est pas disponible.");
    const savedFilter = selectedSegment.audience_filter;
    audienceFilter = {
      ...savedFilter,
      ...audienceFilter,
      program_ids: [...new Set([...(Array.isArray(savedFilter.program_ids) ? savedFilter.program_ids as string[] : []), ...programIds])],
      customer_ids: [...new Set([...(Array.isArray(savedFilter.customer_ids) ? savedFilter.customer_ids as string[] : []), ...customerIds])],
      ...(inactiveDays === null && savedFilter.inactive_days !== undefined ? { inactive_days: savedFilter.inactive_days } : {}),
      ...(minPoints === null && savedFilter.min_points !== undefined ? { min_points: savedFilter.min_points } : {}),
      ...(maxPoints === null && savedFilter.max_points !== undefined ? { max_points: savedFilter.max_points } : {}),
      ...(birthdayWithinDays === null && savedFilter.birthday_within_days !== undefined ? { birthday_within_days: savedFilter.birthday_within_days } : {}),
    };
  }

  if (formData.get("save_segment") === "true") {
    const segmentName = String(formData.get("segment_name") ?? "").trim();
    if (segmentName.length < 2 || segmentName.length > 80) throw new Error("Le nom du segment doit contenir 2 à 80 caractères.");
    const { error: saveSegmentError } = await supabase.rpc("merchant_save_marketing_segment", {
      p_name: segmentName,
      p_audience_filter: audienceFilter,
    });
    if (saveSegmentError) throw new Error(saveSegmentError.message);
  }

  const campaignId = String(formData.get("campaign_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) throw new Error("Identifiant de création invalide.");

  const { error } = await supabase.rpc("merchant_create_marketing_campaign", {
    p_title: title,
    p_message: message,
    p_target_url: targetUrl || null,
    p_audience_filter: audienceFilter,
    p_scheduled_at: scheduledAt?.toISOString() ?? null,
    p_campaign_id: campaignId,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/fr/campaigns");
  revalidatePath("/ar-TN/campaigns");
  return { success: true, campaign_id: campaignId };
}

export async function cancelMarketingCampaignAction(formData: FormData) {
  const campaignId = String(formData.get("campaign_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) throw new Error("Campagne invalide.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_cancel_marketing_campaign", { p_campaign_id: campaignId });
  if (error || data !== true) throw new Error(error?.message ?? "Cette campagne ne peut plus être annulée.");
  revalidatePath("/fr/campaigns");
  revalidatePath("/ar-TN/campaigns");
  return { success: true };
}


export async function archiveMarketingCampaignAction(formData: FormData) {
  const campaignId = String(formData.get("campaign_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) throw new Error("Campagne invalide.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_archive_marketing_campaign", { p_campaign_id: campaignId });
  if (error || data !== true) throw new Error(error?.message ?? "Cette campagne ne peut pas être archivée.");
  revalidatePath("/fr/campaigns");
  revalidatePath("/ar-TN/campaigns");
  return { success: true };
}

export async function restoreMarketingCampaignAction(formData: FormData) {
  const campaignId = String(formData.get("campaign_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) throw new Error("Campagne invalide.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_restore_marketing_campaign", { p_campaign_id: campaignId });
  if (error || data !== true) throw new Error(error?.message ?? "Cette campagne ne peut pas être restaurée.");
  revalidatePath("/fr/campaigns");
  revalidatePath("/ar-TN/campaigns");
  return { success: true };
}

export async function sendMarketingCampaignAction(formData: FormData) {
  const campaignId = String(formData.get("campaign_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) throw new Error("Campagne invalide.");

  const supabase = await createClient();
  const { data: campaigns, error: listError } = await supabase.rpc("merchant_list_marketing_campaigns");
  if (listError) throw new Error(listError.message);
  const campaign = Array.isArray(campaigns)
    ? campaigns.find((item: { id?: string; status?: string }) => item.id === campaignId && item.status === "draft")
    : null;
  if (!campaign) throw new Error("Cette campagne n'est pas disponible pour l'envoi.");

  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!projectUrl || !serviceRoleKey) {
    throw new Error("Le service d'envoi Web Push n'est pas configuré côté serveur.");
  }

  const supabaseBaseUrl = projectUrl.endsWith("/") ? projectUrl.slice(0, -1) : projectUrl;
  const response = await fetch(supabaseBaseUrl + "/functions/v1/send-push-campaign", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + serviceRoleKey,
    },
    body: JSON.stringify({ campaign_id: campaignId }),
    cache: "no-store",
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(typeof result?.error === "string" ? result.error : "L'envoi de la campagne a échoué.");
  }

  revalidatePath("/fr/campaigns");
  revalidatePath("/ar-TN/campaigns");
  return { success: true };
}
