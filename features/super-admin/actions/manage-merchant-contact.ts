"use server";

import { revalidatePath } from "next/cache";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { createClient } from "@/lib/supabase/server";

export async function updateMerchantPhoneAction(tenantId: string, phone: string) {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  const value = phone.trim();
  if (value.length > 30) return { success: false, message: "Le numéro est trop long." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_merchant_phone", { p_tenant_id: tenantId, p_phone: value || null });
  if (error) return { success: false, message: error.message };
  revalidatePath("/fr/super-admin/subscriptions");
  revalidatePath("/ar-TN/super-admin/subscriptions");
  return { success: true, message: "Numéro de téléphone mis à jour." };
}
