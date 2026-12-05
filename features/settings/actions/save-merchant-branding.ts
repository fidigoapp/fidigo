"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { normalizeMerchantBranding } from "@/features/settings/types/merchant-branding";

type ActionResult = { success: true; message: string } | { success: false; message: string };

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
  const { supabase, tenantId } = await getActiveMerchantTenantId();
  if (!tenantId) return { success: false, message: "Session commerçant invalide. Reconnectez-vous." };

  const payload = input && typeof input === "object" ? input as { settings?: unknown; logoUrl?: unknown } : {};
  const settings = normalizeMerchantBranding(payload.settings ?? input);
  const logoUrl = typeof payload.logoUrl === "string" && payload.logoUrl.length <= 2048 ? payload.logoUrl : null;
  const { error } = await supabase.from("merchant_branding_settings").upsert({
    tenant_id: tenantId,
    settings: settings as unknown as Record<string, unknown>,
    enrollment_enabled: settings.enrollmentEnabled,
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

export async function uploadMerchantLogoAction(formData: FormData): Promise<{ success: true; url: string } | { success: false; message: string }> {
  const file = formData.get("logo");
  if (!(file instanceof File)) return { success: false, message: "Sélectionnez un fichier image." };
  if (file.size < 1 || file.size > 2 * 1024 * 1024) return { success: false, message: "Le logo doit peser moins de 2 Mo." };
  const allowed = new Map([["image/png", "png"], ["image/jpeg", "jpg"], ["image/webp", "webp"]]);
  const extension = allowed.get(file.type);
  if (!extension) return { success: false, message: "Formats acceptés : PNG, JPG et WEBP." };

  const { supabase, tenantId } = await getActiveMerchantTenantId();
  if (!tenantId) return { success: false, message: "Session commerçant invalide. Reconnectez-vous." };

  const path = tenantId + "/logo." + extension;
  const { error } = await supabase.storage.from("merchant-branding").upload(path, file, {
    upsert: true,
    contentType: file.type,
    cacheControl: "3600",
  });
  if (error) return { success: false, message: "Le téléversement du logo a échoué. Vérifiez la migration et réessayez." };

  const { data } = supabase.storage.from("merchant-branding").getPublicUrl(path);
  const { data: existing } = await supabase.from("merchant_branding_settings").select("tenant_id").eq("tenant_id", tenantId).maybeSingle();
  const persist = existing
    ? await supabase.from("merchant_branding_settings").update({ logo_url: data.publicUrl, updated_at: new Date().toISOString() }).eq("tenant_id", tenantId)
    : await supabase.from("merchant_branding_settings").insert({ tenant_id: tenantId, logo_url: data.publicUrl, settings: {} });
  if (persist.error) return { success: false, message: "Le logo est téléversé mais son association au commerce a échoué. Enregistrez vos réglages puis réessayez." };
  return { success: true, url: data.publicUrl };
}
