"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";

export type LoyaltyOperationResult =
  | { success: true; transactionId: string; message: string }
  | { success: false; message: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function cleanNote(note?: string): string | null {
  const value = (note ?? "").trim().slice(0, 240);
  return value.length ? value : null;
}

function operationError(message?: string): string {
  if (!message) return "L'opération n'a pas pu être effectuée.";
  if (message.includes("Insufficient")) return "Le solde du client est insuffisant.";
  if (message.includes("not found") || message.includes("not found for this")) {
    return "Carte ou récompense introuvable, inactive ou non liée à ce commerce.";
  }
  if (message.includes("Authentication") || message.includes("access") || message.includes("merchant")) {
    return "Votre session ou l'accès à ce commerce n'est plus valide.";
  }
  return "Impossible d'effectuer cette opération. Vérifiez la carte et le programme.";
}

async function callLoyaltyRpc(
  functionName: "merchant_add_points" | "merchant_add_stamp" | "merchant_redeem_reward",
  args: Record<string, string | number | null>,
): Promise<LoyaltyOperationResult> {
  if (!(await merchantHasFeature("scanner"))) return { success: false, message: "Les opérations de fidélité ne sont pas incluses dans votre offre." };
  if (functionName === "merchant_add_points" && !(await merchantHasFeature("program_points"))) return { success: false, message: "Le programme à points n'est pas inclus dans votre offre." };
  if (functionName === "merchant_add_stamp" && !(await merchantHasFeature("program_stamps"))) return { success: false, message: "Le programme à tampons n'est pas inclus dans votre offre." };
  if (functionName === "merchant_redeem_reward" && !(await merchantHasFeature("rewards"))) return { success: false, message: "La gestion des récompenses n'est pas incluse dans votre offre." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(functionName, args);

  if (error || typeof data !== "string") {
    return { success: false, message: operationError(error?.message) };
  }

  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  return {
    success: true,
    transactionId: data,
    message: "Opération enregistrée avec succès.",
  };
}

export async function addPointsAction(input: {
  loyaltyCardId: string;
  points: number;
  note?: string;
}): Promise<LoyaltyOperationResult> {
  if (!validateUuid(input.loyaltyCardId)) {
    return { success: false, message: "Carte invalide." };
  }
  if (!Number.isSafeInteger(input.points) || input.points < 1 || input.points > 1_000_000) {
    return { success: false, message: "Le nombre de points doit être un entier positif." };
  }

  return callLoyaltyRpc("merchant_add_points", {
    p_loyalty_card_id: input.loyaltyCardId,
    p_points: input.points,
    p_note: cleanNote(input.note),
  });
}

export async function addStampAction(input: {
  loyaltyCardId: string;
  note?: string;
}): Promise<LoyaltyOperationResult> {
  if (!validateUuid(input.loyaltyCardId)) {
    return { success: false, message: "Carte invalide." };
  }

  return callLoyaltyRpc("merchant_add_stamp", {
    p_loyalty_card_id: input.loyaltyCardId,
    p_note: cleanNote(input.note),
  });
}

export async function redeemRewardAction(input: {
  loyaltyCardId: string;
  rewardId: string;
  note?: string;
}): Promise<LoyaltyOperationResult> {
  if (!validateUuid(input.loyaltyCardId) || !validateUuid(input.rewardId)) {
    return { success: false, message: "Carte ou récompense invalide." };
  }

  return callLoyaltyRpc("merchant_redeem_reward", {
    p_loyalty_card_id: input.loyaltyCardId,
    p_reward_id: input.rewardId,
    p_note: cleanNote(input.note),
  });
}
