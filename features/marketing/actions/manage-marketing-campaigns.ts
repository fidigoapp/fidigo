"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createMarketingCampaignAction(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const targetUrl = String(formData.get("target_url") ?? "").trim();
  const scheduleValue = String(formData.get("scheduled_at") ?? "").trim();
  const programIds = formData.getAll("program_ids").map(String).filter((value) => /^[0-9a-f-]{36}$/i.test(value));

  if (title.length < 2 || title.length > 80 || message.length < 2 || message.length > 240) {
    throw new Error("Le titre doit contenir 2 à 80 caractères et le message 2 à 240 caractères.");
  }
  if (targetUrl && (!targetUrl.startsWith("https://") || targetUrl.length > 2048)) {
    throw new Error("Le lien de destination doit être une URL HTTPS valide.");
  }
  const scheduledAt = scheduleValue ? new Date(scheduleValue) : null;
  if (scheduledAt && (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now())) {
    throw new Error("La date de programmation doit être dans le futur.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("merchant_create_marketing_campaign", {
    p_title: title,
    p_message: message,
    p_target_url: targetUrl || null,
    p_audience_filter: { program_ids: programIds },
    p_scheduled_at: scheduledAt?.toISOString() ?? null,
    p_campaign_id: null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/fr/campaigns");
  revalidatePath("/ar-TN/campaigns");
}

export async function cancelMarketingCampaignAction(formData: FormData) {
  const campaignId = String(formData.get("campaign_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) throw new Error("Campagne invalide.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_cancel_marketing_campaign", { p_campaign_id: campaignId });
  if (error || data !== true) throw new Error(error?.message ?? "Cette campagne ne peut plus être annulée.");
  revalidatePath("/fr/campaigns");
  revalidatePath("/ar-TN/campaigns");
}
