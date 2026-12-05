"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";

type RewardActionResult = { success: true; message: string } | { success: false; message: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateRewardInput(input: { id: string; name: string; description?: string; cost: number; isActive: boolean }) {
  return UUID_PATTERN.test(input.id)
    && input.name.trim().length >= 1
    && input.name.trim().length <= 120
    && Number.isSafeInteger(input.cost)
    && input.cost >= 1
    && input.cost <= 1_000_000
    && typeof input.isActive === "boolean";
}

export async function updateRewardAction(input: {
  id: string;
  name: string;
  description?: string;
  cost: number;
  isActive: boolean;
}): Promise<RewardActionResult> {
  if (!(await merchantHasFeature("rewards"))) return { success: false, message: "Cette fonctionnalité n'est pas incluse dans votre offre." };
  if (!validateRewardInput(input)) {
    return { success: false, message: "Vérifiez le nom et le coût de la récompense." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_update_reward", {
    p_reward_id: input.id,
    p_name: input.name.trim(),
    p_description: (input.description ?? "").trim().slice(0, 240) || null,
    p_cost: input.cost,
    p_is_active: input.isActive,
  });

  if (error || data !== input.id) {
    return { success: false, message: "Impossible de modifier cette récompense. Vérifiez vos droits et le programme." };
  }

  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  return { success: true, message: "Récompense mise à jour." };
}

export async function deleteRewardAction(id: string): Promise<RewardActionResult> {
  if (!(await merchantHasFeature("rewards"))) return { success: false, message: "Fonctionnalité non incluse dans votre offre." };
  if (!UUID_PATTERN.test(id)) {
    return { success: false, message: "Récompense invalide." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_delete_reward", { p_reward_id: id });

  if (error || data !== id) {
    const message = error?.message.includes("transaction history")
      ? "Cette récompense a déjà été utilisée. Désactivez-la plutôt que de la supprimer."
      : "Impossible de supprimer cette récompense.";
    return { success: false, message };
  }

  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  return { success: true, message: "Récompense supprimée." };
}
