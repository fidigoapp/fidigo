"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type MerchantWorkspaceActionResult = { success: boolean; message: string };

export async function startAdminMerchantWorkspaceAction(tenantId: string): Promise<MerchantWorkspaceActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès réservé au Super Admin." };
  if (!uuidPattern.test(tenantId)) return { success: false, message: "Commerçant invalide." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_start_merchant_workspace", { p_tenant_id: tenantId });
  if (error) {
    console.error("[Fidigo] Start admin merchant workspace failed:", error);
    return { success: false, message: error.message || "Impossible d'ouvrir cet espace commerçant." };
  }

  revalidatePath("/", "layout");
  return { success: true, message: "Espace commerçant ouvert." };
}

export async function switchAdminMerchantWorkspaceAction(tenantId: string): Promise<MerchantWorkspaceActionResult> {
  return startAdminMerchantWorkspaceAction(tenantId);
}

export async function endAdminMerchantWorkspaceAction(): Promise<MerchantWorkspaceActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès réservé au Super Admin." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_end_merchant_workspace");
  if (error) {
    console.error("[Fidigo] End admin merchant workspace failed:", error);
    return { success: false, message: error.message || "Impossible de quitter l'espace commerçant." };
  }

  revalidatePath("/", "layout");
  return { success: true, message: "Retour à l'administration." };
}
