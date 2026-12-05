"use server";

import { revalidatePath } from "next/cache";
import { merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";
import { createClient } from "@/lib/supabase/server";

export type UpdatePrimaryProgramState = { success: boolean; message: string };

export async function updatePrimaryProgramAction(
  _previousState: UpdatePrimaryProgramState,
  formData: FormData,
): Promise<UpdatePrimaryProgramState> {
  const name = String(formData.get("name") ?? "").trim();
  const programType = String(formData.get("programType") ?? "");
  const pointsPerTnd = Number(formData.get("pointsPerTnd") ?? 1);
  const stampsTarget = Number(formData.get("stampsTarget") ?? 10);
  const rewardDescription = String(formData.get("rewardDescription") ?? "").trim();

  if (name.length < 2 || name.length > 120) {
    return { success: false, message: "Le nom du programme doit contenir entre 2 et 120 caractères." };
  }
  if (programType !== "points" && programType !== "stamps") {
    return { success: false, message: "Choisissez un mode de fidélité valide." };
  }
  if (!Number.isInteger(pointsPerTnd) || pointsPerTnd < 1 || pointsPerTnd > 1000) {
    return { success: false, message: "Le nombre de points par dinar doit être compris entre 1 et 1000." };
  }
  if (!Number.isInteger(stampsTarget) || stampsTarget < 2 || stampsTarget > 100) {
    return { success: false, message: "L'objectif de tampons doit être compris entre 2 et 100." };
  }
  if (rewardDescription.length > 500) {
    return { success: false, message: "La description de la récompense ne peut pas dépasser 500 caractères." };
  }
  if (!(await merchantHasFeature("program")) || !(await merchantHasFeature(programType === "points" ? "program_points" : "program_stamps"))) {
    return { success: false, message: "Votre offre ne permet pas de configurer ce type de programme." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("merchant_update_primary_loyalty_program", {
    p_name: name,
    p_program_type: programType,
    p_points_per_tnd: pointsPerTnd,
    p_stamps_target: stampsTarget,
    p_reward_description: rewardDescription || null,
  });

  if (error) {
    if (error.code === "23514") return { success: false, message: "Le mode de fidélité ne peut plus être modifié après l'émission de cartes clients." };
    if (error.code === "42501") return { success: false, message: "Votre abonnement ne permet pas cette configuration ou votre session n'est plus valide." };
    return { success: false, message: "Impossible d'enregistrer le programme. Vérifiez les informations et réessayez." };
  }

  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  revalidatePath("/fr/program");
  revalidatePath("/ar-TN/program");
  return { success: true, message: "Votre programme de fidélité a été enregistré." };
}
