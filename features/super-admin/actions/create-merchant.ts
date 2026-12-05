"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { createClient } from "@/lib/supabase/server";

export type CreateMerchantState = {
  success: boolean;
  message: string;
};

function normalizeTunisianPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 8) return `+216${digits}`;
  if (digits.length === 11 && digits.startsWith("216")) return `+${digits}`;
  return null;
}

function makeSlug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

export async function createMerchantAction(
  _previousState: CreateMerchantState,
  formData: FormData,
): Promise<CreateMerchantState> {
  const authorized = await isPlatformAdmin();
  if (!authorized) return { success: false, message: "Accès refusé." };

  const merchantName = String(formData.get("merchantName") ?? "").trim();
  const ownerName = String(formData.get("ownerName") ?? "").trim();
  const phone = normalizeTunisianPhone(String(formData.get("phone") ?? ""));
  // The merchant configures the loyalty program after the commercial account is created.
  const programType = "stamps";
  const programName = "Programme de fidélité";
  const rewardDescription = "";
  const pointsPerTnd = 1;
  const stampsTarget = 10;
  const slugInput = String(formData.get("slug") ?? "").trim();
  const slug = makeSlug(slugInput || merchantName);
  const offerType = String(formData.get("offerType") ?? "standard");
  const offerId = String(formData.get("offerId") ?? "").trim();
  const billingInterval = String(formData.get("billingInterval") ?? "monthly");
  const startsOn = String(formData.get("startsOn") ?? "").trim();
  const customOfferName = String(formData.get("customOfferName") ?? "").trim();
  const customOfferDescription = String(formData.get("customOfferDescription") ?? "").trim();
  const customMonthlyPrice = Number(formData.get("customMonthlyPrice"));
  const customAnnualPrice = Number(formData.get("customAnnualPrice"));
  const customMonthlyDiscount = Number(formData.get("customMonthlyDiscount") || 0);
  const customAnnualDiscount = Number(formData.get("customAnnualDiscount") || 0);
  const customMaxProgramsUnlimited = String(formData.get("customMaxProgramsUnlimited") ?? "") === "true";
  const customMaxCustomersUnlimited = String(formData.get("customMaxCustomersUnlimited") ?? "") === "true";
  const customMaxPrograms = customMaxProgramsUnlimited ? null : Number(formData.get("customMaxPrograms"));
  const customMaxCustomers = customMaxCustomersUnlimited ? null : Number(formData.get("customMaxCustomers"));

  if (merchantName.length < 2 || merchantName.length > 120) {
    return { success: false, message: "Le nom du commerce doit contenir entre 2 et 120 caractères." };
  }
  if (!ownerName || ownerName.length > 120) {
    return { success: false, message: "Le nom du gérant est obligatoire." };
  }
  if (!phone) return { success: false, message: "Saisissez un numéro tunisien valide (+216)." };
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(slug)) {
    return { success: false, message: "L'identifiant doit contenir 3 à 64 caractères : lettres, chiffres et tirets." };
  }
  if (offerType !== "standard" && offerType !== "custom") {
    return { success: false, message: "Sélectionnez une offre commerciale valide." };
  }
  if (billingInterval !== "monthly" && billingInterval !== "annual") {
    return { success: false, message: "Sélectionnez une périodicité valide." };
  }
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(startsOn) || Number.isNaN(new Date(`${startsOn}T00:00:00.000Z`).getTime()) || new Date(`${startsOn}T00:00:00.000Z`).toISOString().slice(0, 10) !== startsOn) {
    return { success: false, message: "Saisissez une date de début valide." };
  }
  if (offerType === "standard" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(offerId)) {
    return { success: false, message: "Choisissez une offre standard active." };
  }
  if (offerType === "custom") {
    if (customOfferName.length < 2 || customOfferName.length > 120) return { success: false, message: "Le nom de l'offre personnalisée doit contenir entre 2 et 120 caractères." };
    if (customOfferDescription.length > 1000) return { success: false, message: "La description de l'offre est trop longue." };
    if (![customMonthlyPrice, customAnnualPrice].every((value) => Number.isFinite(value) && value >= 0 && value <= 1000000)) return { success: false, message: "Les prix personnalisés doivent être des montants valides en TND." };
    if (![customMonthlyDiscount, customAnnualDiscount].every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) return { success: false, message: "Les remises doivent être comprises entre 0 et 100 %." };
    if ((customMaxPrograms !== null && (!Number.isInteger(customMaxPrograms) || customMaxPrograms < 1 || customMaxPrograms > 1000000)) || (customMaxCustomers !== null && (!Number.isInteger(customMaxCustomers) || customMaxCustomers < 1 || customMaxCustomers > 100000000))) return { success: false, message: "Les limites personnalisées doivent être des entiers positifs ou illimitées." };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    return { success: false, message: "Configuration serveur manquante : SUPABASE_SERVICE_ROLE_KEY." };
  }

  const admin = createSupabaseClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: createdUser, error: createUserError } = await admin.auth.admin.createUser({
    phone,
    phone_confirm: false,
    user_metadata: { display_name: ownerName },
  });

  if (createUserError || !createdUser.user) {
    return { success: false, message: createUserError?.message ?? "Impossible de créer le compte propriétaire." };
  }

  const supabase = await createClient();
  const { data: tenantId, error: rpcError } = await supabase.rpc("admin_create_merchant", {
    p_owner_user_id: createdUser.user.id,
    p_merchant_name: merchantName,
    p_merchant_slug: slug,
    p_program_type: programType,
    p_program_name: programName,
    p_points_per_tnd: pointsPerTnd,
    p_stamps_target: stampsTarget,
    p_reward_description: rewardDescription || null,
    p_owner_display_name: ownerName,
  });

  if (rpcError || typeof tenantId !== "string") {
    await admin.auth.admin.deleteUser(createdUser.user.id);
    if (rpcError?.code === "23505") {
      return { success: false, message: "Cet identifiant de commerce ou ce numéro existe déjà." };
    }
    return { success: false, message: rpcError?.message ?? "Impossible de créer le commerce." };
  }

  let assignmentError: { message: string; code?: string } | null = null;
  if (offerType === "standard") {
    const result = await supabase.rpc("admin_assign_subscription_offer", {
      p_tenant_id: tenantId,
      p_offer_id: offerId,
      p_billing_interval: billingInterval,
      p_start_date: startsOn,
    });
    assignmentError = result.error;
  } else {
    const result = await supabase.rpc("admin_upsert_and_assign_custom_subscription_offer", {
      p_offer_id: null,
      p_name: customOfferName,
      p_description: customOfferDescription,
      p_features: ["dashboard", "program", "program_points", "program_stamps", "customers", "manual_customer_add", "qr_enrollment", "scanner", "rewards", "history", "branding", "enrollment_customization", "pwa_install"],
      p_monthly_price: customMonthlyPrice,
      p_annual_price: customAnnualPrice,
      p_monthly_discount_percent: customMonthlyDiscount,
      p_annual_discount_percent: customAnnualDiscount,
      p_offer_type: "custom",
      p_tenant_id: tenantId,
      p_is_active: true,
      p_billing_interval: billingInterval,
      p_start_date: startsOn,
      p_max_programs: customMaxPrograms,
      p_max_customers: customMaxCustomers,
    });
    assignmentError = result.error;
  }

  if (assignmentError) {
    const { error: cleanupError } = await admin.from("tenants").delete().eq("id", tenantId);
    await admin.auth.admin.deleteUser(createdUser.user.id);
    if (cleanupError) {
      console.error("[Fidigo] Merchant cleanup after offer assignment failure failed:", cleanupError);
      return { success: false, message: "Le compte n'a pas pu recevoir son offre et le nettoyage automatique a échoué. Vérifiez le commerce dans le Super Admin." };
    }
    return { success: false, message: assignmentError.message || "Impossible d'affecter l'offre et de générer la première facture." };
  }

  revalidatePath("/fr/super-admin");
  revalidatePath("/ar-TN/super-admin");
  return { success: true, message: "Le commerce a été créé, son offre a été affectée et la première facture a été générée. Le commerçant pourra configurer son programme après sa première connexion." };
}
