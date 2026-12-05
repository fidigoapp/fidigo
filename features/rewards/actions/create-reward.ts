"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";

export type CreateRewardResult =
  | { success: true; rewardId: string; message: string }
  | { success: false; message: string };

export async function createRewardAction(input: {
  name: string;
  description?: string;
  cost: number;
}): Promise<CreateRewardResult> {
  if (!(await merchantHasFeature("rewards"))) return { success: false, message: "Cette fonctionnalité n'est pas incluse dans votre offre." };
  const name = input.name.trim();
  if (name.length < 1 || name.length > 120) {
    return { success: false, message: "Saisissez un nom de récompense valide." };
  }
  if (!Number.isSafeInteger(input.cost) || input.cost < 1 || input.cost > 1_000_000) {
    return { success: false, message: "Le coût doit être un nombre entier positif." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_create_reward", {
    p_name: name,
    p_description: (input.description ?? "").trim().slice(0, 240) || null,
    p_cost: input.cost,
  });

  if (error || typeof data !== "string") {
    return { success: false, message: "Impossible de créer la récompense. Vérifiez le programme actif." };
  }

  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  return { success: true, rewardId: data, message: "Récompense créée avec succès." };
}
