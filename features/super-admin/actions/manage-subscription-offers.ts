"use server";

import { revalidatePath } from "next/cache";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { createClient } from "@/lib/supabase/server";
import { isMerchantFeatureKey } from "@/features/subscriptions/types/merchant-features";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export type OfferActionResult = { success: boolean; message: string };

function friendlyAssignmentError(error: { code?: string; message?: string }) {
  if (error.code === "23P01" || error.message?.toLowerCase().includes("overlaps an already invoiced period")) {
    return "Affectation refusée : la période choisie chevauche une période déjà facturée ou annulée. Choisissez une date après la dernière période réservée.";
  }
  if (error.code === "42501") return "Affectation refusée : cette offre n’est pas autorisée pour ce commerce ou votre accès administrateur est insuffisant.";
  if (error.code === "P0002") return "Affectation refusée : le commerce ou l’offre est introuvable ou inactive.";
  if (error.code === "23505") return "Affectation refusée : une facture existe déjà pour cette période. Vérifiez l’historique avant de réessayer.";
  return "Impossible d’affecter cette offre. Consultez le journal commercial pour le motif et la référence technique.";
}


async function logCommercialOutcome(tenantId: string | null, action: string, outcome: "ok" | "ko" | "review" | "system_error", message: string, reasonCode: string, details: Record<string, unknown> = {}) {
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_log_commercial_operation", {
      p_tenant_id: tenantId, p_action: action, p_outcome: outcome,
      p_message: message.slice(0, 1000), p_reason_code: reasonCode,
      p_entity_type: "subscription", p_entity_id: tenantId,
      p_details: details, p_correlation_id: null,
    });
    if (error) console.error("[Fidigo] Commercial audit log failed:", error);
  } catch (error) {
    console.error("[Fidigo] Commercial audit log failed:", error);
  }
}


export async function saveSubscriptionOfferAction(formData: FormData): Promise<OfferActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };

  const idValue = String(formData.get("offerId") ?? "").trim();
  const offerId = idValue || null;
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const selectedFeatures = new Set(formData.getAll("features").map((item) => String(item).trim()).filter(Boolean));
  if (selectedFeatures.has("enrollment_customization")) {
    selectedFeatures.add("branding");
    selectedFeatures.add("qr_enrollment");
  }
  if (selectedFeatures.has("pwa_install")) selectedFeatures.add("branding");
  if (selectedFeatures.has("manual_customer_add")) selectedFeatures.add("customers");
  selectedFeatures.add("dashboard");
  const features = [...selectedFeatures];
  const monthlyPrice = Number(formData.get("monthlyPrice"));
  const annualPrice = Number(formData.get("annualPrice"));
  const monthlyDiscount = Number(formData.get("monthlyDiscount") || 0);
  const annualDiscount = Number(formData.get("annualDiscount") || 0);
  const maxProgramsUnlimited = String(formData.get("maxProgramsUnlimited") ?? "") === "true";
  const maxCustomersUnlimited = String(formData.get("maxCustomersUnlimited") ?? "") === "true";
  const maxPrograms = maxProgramsUnlimited ? null : Number(formData.get("maxPrograms"));
  const maxCustomers = maxCustomersUnlimited ? null : Number(formData.get("maxCustomers"));
  const offerType = String(formData.get("offerType") ?? "standard");
  const tenantValue = String(formData.get("tenantId") ?? "").trim();
  const tenantId = tenantValue || null;
  const isActive = String(formData.get("isActive") ?? "true") === "true";
  const startsOn = String(formData.get("startsOn") ?? "").trim();
  const billingInterval = String(formData.get("billingInterval") ?? "monthly");

  if (offerId && !uuidPattern.test(offerId)) { await logCommercialOutcome(tenantId, "offer.save", "ko", "Offre invalide.", "INVALID_OFFER_ID"); return { success: false, message: "Offre invalide." }; }
  if (name.length < 2 || name.length > 120) { await logCommercialOutcome(tenantId, "offer.save", "ko", "Nom d’offre invalide.", "INVALID_OFFER_NAME"); return { success: false, message: "Le nom doit contenir entre 2 et 120 caractères." }; }
  if (description.length > 1000) { await logCommercialOutcome(tenantId, "offer.save", "ko", "Description trop longue.", "DESCRIPTION_TOO_LONG"); return { success: false, message: "La description est trop longue (1 000 caractères maximum)." }; }
  if (features.length > 30 || features.some((item) => !isMerchantFeatureKey(item))) {
    await logCommercialOutcome(tenantId, "offer.save", "ko", "Fonctionnalités non autorisées.", "INVALID_OFFER_FEATURES");
    return { success: false, message: "Sélectionnez uniquement les fonctionnalités proposées par Fidigo." };
  }
  if (![monthlyPrice, annualPrice].every((value) => Number.isFinite(value) && value >= 0 && value <= 1000000)) {
    await logCommercialOutcome(tenantId, "offer.save", "ko", "Prix invalide.", "INVALID_OFFER_PRICE");
    return { success: false, message: "Les prix doivent être des montants valides en TND." };
  }
  if (![monthlyDiscount, annualDiscount].every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) {
    await logCommercialOutcome(tenantId, "offer.save", "ko", "Pourcentage de remise invalide.", "INVALID_OFFER_DISCOUNT");
    return { success: false, message: "Les réductions doivent être comprises entre 0 et 100 %." };
  }
  if ((maxPrograms !== null && (!Number.isInteger(maxPrograms) || maxPrograms < 1 || maxPrograms > 1000000)) || (maxCustomers !== null && (!Number.isInteger(maxCustomers) || maxCustomers < 1 || maxCustomers > 100000000))) {
    await logCommercialOutcome(tenantId, "offer.save", "ko", "Limites d’utilisation invalides.", "INVALID_OFFER_LIMITS");
    return { success: false, message: "Les limites doivent être des nombres entiers positifs ou être définies sur illimité." };
  }
  if (offerType !== "standard" && offerType !== "custom") { await logCommercialOutcome(tenantId, "offer.save", "ko", "Type d’offre invalide.", "INVALID_OFFER_TYPE"); return { success: false, message: "Type d'offre invalide." }; }
  if ((offerType === "custom" && !uuidPattern.test(tenantId ?? "")) || (offerType === "standard" && tenantId)) {
    await logCommercialOutcome(tenantId, "offer.save", "ko", "Une offre personnalisée doit être associée à un commerce.", "INVALID_CUSTOM_OFFER_TENANT");
    return { success: false, message: "Une offre personnalisée doit être associée à un commerce." };
  }

  if (offerType === "custom" && (!isValidDateOnly(startsOn) || (billingInterval !== "monthly" && billingInterval !== "annual"))) {
    await logCommercialOutcome(tenantId, "offer.save", "ko", "Date de début ou périodicité invalide.", "INVALID_CUSTOM_OFFER_START");
    return { success: false, message: "La date de début ou la périodicité de l’offre personnalisée est invalide." };
  }

  const supabase = await createClient();
  let error;
  let savedOfferId: string | null = null;
  if (offerType === "custom" && isActive) {
    const result = await supabase.rpc("admin_upsert_and_assign_custom_subscription_offer", {
      p_offer_id: offerId,
      p_name: name,
      p_description: description,
      p_features: features,
      p_monthly_price: monthlyPrice,
      p_annual_price: annualPrice,
      p_monthly_discount_percent: monthlyDiscount,
      p_annual_discount_percent: annualDiscount,
      p_offer_type: offerType,
      p_tenant_id: tenantId,
      p_is_active: isActive,
      p_billing_interval: billingInterval,
      p_start_date: startsOn,
      p_max_programs: maxPrograms,
      p_max_customers: maxCustomers,
    });
    savedOfferId = result.data;
    error = result.error;
  } else {
    const result = await supabase.rpc("admin_upsert_subscription_offer", {
      p_offer_id: offerId,
      p_name: name,
      p_description: description,
      p_features: features,
      p_monthly_price: monthlyPrice,
      p_annual_price: annualPrice,
      p_monthly_discount_percent: monthlyDiscount,
      p_annual_discount_percent: annualDiscount,
      p_offer_type: offerType,
      p_tenant_id: tenantId,
      p_is_active: isActive,
      p_max_programs: maxPrograms,
      p_max_customers: maxCustomers,
    });
    savedOfferId = result.data;
    error = result.error;
  }

  if (error) {
    console.error("[Fidigo] Save subscription offer failed:", error);
    const outcome = ["22023", "23514", "42501", "P0002", "23P01"].includes(error.code ?? "") ? "ko" : "system_error";
    const friendlyMessage = error.code === "23P01" ? friendlyAssignmentError(error) : (error.message || "Impossible d’enregistrer cette offre.");
    await logCommercialOutcome(tenantId, "offer.save", outcome, friendlyMessage, error.code || "OFFER_SAVE_FAILED", { offer_type: offerType, offer_id: offerId, database_message: error.message });
    return { success: false, message: friendlyMessage };
  }

  await logCommercialOutcome(tenantId, "offer.save", "ok", offerId ? "Offre mise à jour." : "Offre créée.", "OFFER_SAVED", { offer_id: savedOfferId, offer_type: offerType, is_active: isActive });
  revalidatePath("/fr/super-admin/offers");
  revalidatePath("/ar-TN/super-admin/offers");
  return { success: true, message: offerId ? "Offre mise à jour." : "Offre créée." };
}

export async function setSubscriptionOfferStatusAction(offerId: string, isActive: boolean): Promise<OfferActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  if (!uuidPattern.test(offerId)) { await logCommercialOutcome(null, "offer.status", "ko", "Identifiant d’offre invalide.", "INVALID_OFFER_ID"); return { success: false, message: "Offre invalide." }; }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_subscription_offer_status", {
    p_offer_id: offerId,
    p_is_active: isActive,
  });
  if (error) {
    console.error("[Fidigo] Update subscription offer status failed:", error);
    await logCommercialOutcome(null, "offer.status", "system_error", error.message || "Impossible de modifier le statut.", error.code || "OFFER_STATUS_FAILED", { offer_id: offerId, is_active: isActive });
    return { success: false, message: error.message || "Impossible de modifier le statut." };
  }

  await logCommercialOutcome(null, "offer.status", "ok", isActive ? "Offre activée dans le catalogue." : "Offre retirée des nouvelles affectations.", "OFFER_STATUS_UPDATED", { offer_id: offerId, is_active: isActive });
  revalidatePath("/fr/super-admin/offers");
  revalidatePath("/ar-TN/super-admin/offers");
  return { success: true, message: isActive ? "Offre activée." : "Offre désactivée." };
}

export async function deleteSubscriptionOfferAction(offerId: string): Promise<OfferActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  if (!uuidPattern.test(offerId)) { await logCommercialOutcome(null, "offer.delete", "ko", "Identifiant d’offre invalide.", "INVALID_OFFER_ID"); return { success: false, message: "Offre invalide." }; }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_subscription_offer", { p_offer_id: offerId });
  if (error) {
    console.error("[Fidigo] Delete subscription offer failed:", error);
    await logCommercialOutcome(null, "offer.delete", "ko", error.message || "Impossible de supprimer cette offre.", error.code || "OFFER_DELETE_REJECTED", { offer_id: offerId });
    return { success: false, message: error.message || "Impossible de supprimer cette offre." };
  }

  await logCommercialOutcome(null, "offer.delete", "ok", "Offre supprimée du catalogue.", "OFFER_DELETED", { offer_id: offerId });
  revalidatePath("/fr/super-admin/offers");
  revalidatePath("/ar-TN/super-admin/offers");
  return { success: true, message: "Offre supprimée." };
}

export async function assignSubscriptionOfferAction(formData: FormData): Promise<OfferActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };

  const tenantId = String(formData.get("tenantId") ?? "").trim();
  const offerId = String(formData.get("offerId") ?? "").trim();
  const billingInterval = String(formData.get("billingInterval") ?? "monthly");
  const startsOn = String(formData.get("startsOn") ?? "").trim();
  if (!uuidPattern.test(tenantId) || !uuidPattern.test(offerId)) {
    await logCommercialOutcome(uuidPattern.test(tenantId) ? tenantId : null, "subscription.assign", "ko", "Commerce ou offre invalide.", "INVALID_ASSIGNMENT_TARGET");
    return { success: false, message: "Commerce ou offre invalide." };
  }
  if (!isValidDateOnly(startsOn)) {
    await logCommercialOutcome(tenantId, "subscription.assign", "ko", "La date de début est invalide.", "INVALID_START_DATE", { starts_on: startsOn });
    return { success: false, message: "La date de début est invalide." };
  }
  if (billingInterval !== "monthly" && billingInterval !== "annual") {
    await logCommercialOutcome(tenantId, "subscription.assign", "ko", "Période de facturation invalide.", "INVALID_BILLING_INTERVAL", { billing_interval: billingInterval });
    return { success: false, message: "Période de facturation invalide." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_assign_subscription_offer", {
    p_tenant_id: tenantId,
    p_offer_id: offerId,
    p_billing_interval: billingInterval,
    p_start_date: startsOn,
  });
  if (error) {
    console.error("[Fidigo] Assign subscription offer failed:", error);
    const friendlyMessage = friendlyAssignmentError(error);
    await logCommercialOutcome(tenantId, "subscription.assign", "ko", friendlyMessage, error.code || "ASSIGNMENT_REJECTED", { offer_id: offerId, billing_interval: billingInterval, starts_on: startsOn, database_message: error.message });
    return { success: false, message: friendlyMessage };
  }

  revalidatePath("/fr/super-admin/offers");
  revalidatePath("/ar-TN/super-admin/offers");
  return { success: true, message: "Offre affectée au commerce." };
}
