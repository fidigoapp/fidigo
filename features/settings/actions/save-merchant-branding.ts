"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { normalizeMerchantBranding } from "@/features/settings/types/merchant-branding";
import { merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";

type ActionResult = { success: true; message: string } | { success: false; message: string };
type UploadAuthorization =
  | { success: true; path: string; token: string }
  | { success: false; message: string };

async function getActiveMerchantTenantId() {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (authError || !userId) return { supabase, tenantId: null };

  const { data: membership, error } = await supabase
    .from("tenant_members")
    .select("tenant_id")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return { supabase, tenantId: error ? null : membership?.tenant_id ?? null };
}

export async function saveMerchantBrandingAction(input: unknown): Promise<ActionResult> {
  const canBrand = await merchantHasFeature("branding");
  const canQrEnrollment = await merchantHasFeature("qr_enrollment");
  const canEnrollmentCustomization = canBrand && canQrEnrollment && await merchantHasFeature("enrollment_customization");
  const canInstall = canBrand && await merchantHasFeature("pwa_install");
  if (!canBrand && !canQrEnrollment && !canInstall) {
    return { success: false, message: "Aucune option de personnalisation n'est incluse dans votre offre." };
  }

  const { supabase, tenantId } = await getActiveMerchantTenantId();
  if (!tenantId) return { success: false, message: "Session commerçant invalide. Reconnectez-vous." };

  const payload = input && typeof input === "object" ? input as { settings?: unknown; logoUrl?: unknown } : {};
  const requested = normalizeMerchantBranding(payload.settings ?? input);
  const { data: currentRow, error: readError } = await supabase
    .from("merchant_branding_settings")
    .select("settings, logo_url")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (readError) return { success: false, message: "Impossible de charger les paramètres actuels du commerce." };

  const current = normalizeMerchantBranding(currentRow?.settings);
  const merged = { ...current };

  if (canBrand) {
    const keys = [
      "brandColor", "accentColor", "backgroundColor", "textColor", "cardStyle",
      "cardPattern", "cornerStyle", "fontStyle", "welcomeTitle", "welcomeMessage",
      "cardTitle", "cardFooter", "showLogoOnCard", "showQrOnCard", "showProgressOnCard",
    ] as const;
    for (const key of keys) merged[key] = requested[key] as never;
  }
  if (canQrEnrollment) merged.enrollmentEnabled = requested.enrollmentEnabled;
  if (canEnrollmentCustomization) {
    merged.askEmail = requested.askEmail;
    merged.askBirthDate = requested.askBirthDate;
  }
  if (canInstall) {
    const keys = [
      "showInstallButton", "installButtonText", "installInstalledText", "installHelpText",
      "installIosInstructions", "installAndroidInstructions", "installButtonTextAr",
      "installInstalledTextAr", "installHelpTextAr", "installIosInstructionsAr",
      "installAndroidInstructionsAr",
    ] as const;
    for (const key of keys) merged[key] = requested[key] as never;
  }

  const requestedLogoUrl = typeof payload.logoUrl === "string" && payload.logoUrl.length <= 2048
    ? payload.logoUrl
    : null;
  const logoUrl = canBrand ? requestedLogoUrl ?? currentRow?.logo_url ?? null : currentRow?.logo_url ?? null;

  const { error } = await supabase.from("merchant_branding_settings").upsert({
    tenant_id: tenantId,
    settings: merged as unknown as Record<string, unknown>,
    enrollment_enabled: merged.enrollmentEnabled,
    logo_url: logoUrl,
    updated_at: new Date().toISOString(),
  }, { onConflict: "tenant_id" });

  if (error) {
    return { success: false, message: "Impossible d'enregistrer les personnalisations. Vérifiez que la migration de personnalisation est appliquée." };
  }

  revalidatePath("/fr/settings/customer-enrollment");
  revalidatePath("/ar-TN/settings/customer-enrollment");
  return { success: true, message: "Personnalisations enregistrées." };
}

/**
 * Generates a short-lived, one-file upload authorization. The image bytes are
 * uploaded directly from the browser to Supabase Storage, never through a
 * Server Action request body.
 */
export async function createMerchantLogoUploadAction(extension: "png" | "jpg" | "webp"): Promise<UploadAuthorization> {
  if (!(await merchantHasFeature("branding"))) return { success: false, message: "Fonctionnalité non incluse dans votre offre." };
  const { supabase, tenantId } = await getActiveMerchantTenantId();
  if (!tenantId) return { success: false, message: "Session commerçant invalide. Reconnectez-vous." };

  if (!["png", "jpg", "webp"].includes(extension)) {
    return { success: false, message: "Formats acceptés : PNG, JPG et WEBP." };
  }

  const path = tenantId + "/logo-" + randomUUID() + "." + extension;
  const { data, error } = await supabase.storage
    .from("merchant-branding")
    .createSignedUploadUrl(path, { upsert: false });

  if (error || !data?.token) {
    // Surface the Storage API diagnostic so configuration and policy errors
    // can be distinguished instead of blaming the migration generically.
    console.error("[Fidigo] Logo signed-upload authorization failed", {
      code: error?.name ?? null,
      message: error?.message ?? "Supabase did not return an upload token.",
      status: error?.status ?? null,
    });
    const diagnostic = error?.message ?? "Supabase n'a pas retourné de jeton d'envoi.";
    return {
      success: false,
      message: "Supabase Storage : " + diagnostic,
    };
  }

  return { success: true, path, token: data.token };
}

/** Persists the public URL only after checking that the uploaded path belongs to the active merchant. */
export async function saveMerchantLogoUrlAction(path: string): Promise<{ success: true; url: string } | { success: false; message: string }> {
  if (!(await merchantHasFeature("branding"))) return { success: false, message: "Fonctionnalité non incluse dans votre offre." };
  const { supabase, tenantId } = await getActiveMerchantTenantId();
  if (!tenantId) return { success: false, message: "Session commerçant invalide. Reconnectez-vous." };

  const filename = typeof path === "string" ? path.slice(tenantId.length + 1) : "";
  const validFilename = /^logo-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|webp)$/i.test(filename);
  if (
    typeof path !== "string" ||
    !path.startsWith(tenantId + "/") ||
    !validFilename
  ) {
    return { success: false, message: "Chemin de logo invalide pour ce commerce." };
  }

  const { data } = supabase.storage.from("merchant-branding").getPublicUrl(path);
  const { error } = await supabase.from("merchant_branding_settings").upsert({
    tenant_id: tenantId,
    logo_url: data.publicUrl,
    updated_at: new Date().toISOString(),
  }, { onConflict: "tenant_id" });

  if (error) return { success: false, message: "Le logo est téléversé, mais son association au commerce a échoué." };

  revalidatePath("/fr/settings/customer-enrollment");
  revalidatePath("/ar-TN/settings/customer-enrollment");
  return { success: true, url: data.publicUrl };
}
