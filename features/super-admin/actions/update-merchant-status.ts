"use server";

import { revalidatePath } from "next/cache";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { createClient } from "@/lib/supabase/server";

export type UpdateMerchantStatusState = {
  success: boolean;
  message: string;
};

export async function updateMerchantStatusAction(
  _previousState: UpdateMerchantStatusState,
  formData: FormData,
): Promise<UpdateMerchantStatusState> {
  if (!(await isPlatformAdmin())) {
    return { success: false, message: "Accès refusé." };
  }

  const tenantId = String(formData.get("tenantId") ?? "");
  const status = String(formData.get("status") ?? "");

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) {
    return { success: false, message: "Commerce invalide." };
  }
  if (status !== "active" && status !== "suspended") {
    return { success: false, message: "Statut invalide." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_merchant_status", {
    p_tenant_id: tenantId,
    p_status: status,
  });

  if (error) {
    return { success: false, message: "Impossible de modifier le statut du commerce. Vérifiez que la migration de gestion des statuts est appliquée." };
  }

  revalidatePath("/fr/super-admin");
  revalidatePath("/ar-TN/super-admin");
  return {
    success: true,
    message: status === "active" ? "Le commerce est maintenant actif." : "Le commerce a été suspendu.",
  };
}
