"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type SetLoyaltyCardStatusResult =
  | { success: true; message: string }
  | { success: false; message: string };

export async function setLoyaltyCardStatusAction(input: {
  loyaltyCardId: string;
  status: "active" | "blocked";
}): Promise<SetLoyaltyCardStatusResult> {
  if (!(await merchantHasFeature("customers"))) return { success: false, message: "Cette fonctionnalité n'est pas incluse dans votre offre." };
  if (!UUID_PATTERN.test(input.loyaltyCardId) || !["active", "blocked"].includes(input.status)) {
    return { success: false, message: "Carte ou statut invalide." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_set_loyalty_card_status", {
    p_loyalty_card_id: input.loyaltyCardId,
    p_status: input.status,
  });

  if (error || typeof data !== "string") {
    if (error?.message.includes("Authentication") || error?.message.includes("merchant")) {
      return { success: false, message: "Votre session ou l'accès à ce commerce n'est plus valide." };
    }
    return { success: false, message: "Impossible de modifier le statut de cette carte." };
  }

  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  return {
    success: true,
    message: input.status === "blocked" ? "Carte bloquée. Le solde et l'historique sont conservés." : "Carte débloquée. Elle peut de nouveau être utilisée.",
  };
}
