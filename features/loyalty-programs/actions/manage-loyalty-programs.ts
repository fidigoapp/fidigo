"use server";

import { revalidatePath } from "next/cache";
import { merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";
import { createClient } from "@/lib/supabase/server";

export type ProgramActionState = { success: boolean; message: string };

function readProgram(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    programType: String(formData.get("programType") ?? ""),
    pointsPerTnd: Number(formData.get("pointsPerTnd") ?? 1),
    stampsTarget: Number(formData.get("stampsTarget") ?? 10),
    rewardDescription: String(formData.get("rewardDescription") ?? "").trim(),
  };
}

function validateProgram(input: ReturnType<typeof readProgram>): string | null {
  if (input.name.length < 2 || input.name.length > 120) return "Le nom doit contenir entre 2 et 120 caractères.";
  if (input.programType !== "points" && input.programType !== "stamps") return "Choisissez un mode de fidélité valide.";
  if (!Number.isInteger(input.pointsPerTnd) || input.pointsPerTnd < 1 || input.pointsPerTnd > 1000) return "Les points par dinar doivent être compris entre 1 et 1000.";
  if (!Number.isInteger(input.stampsTarget) || input.stampsTarget < 2 || input.stampsTarget > 100) return "L'objectif de tampons doit être compris entre 2 et 100.";
  if (input.rewardDescription.length > 500) return "La description ne peut pas dépasser 500 caractères.";
  return null;
}

async function saveProgram(formData: FormData, programId?: string): Promise<ProgramActionState> {
  const input = readProgram(formData);
  const validation = validateProgram(input);
  if (validation) return { success: false, message: validation };
  if (!(await merchantHasFeature("program")) || !(await merchantHasFeature(input.programType === "points" ? "program_points" : "program_stamps"))) {
    return { success: false, message: "Votre offre ne permet pas ce type de programme." };
  }

  const supabase = await createClient();
  const { error } = programId
    ? await supabase.rpc("merchant_update_loyalty_program", {
        p_program_id: programId,
        p_name: input.name,
        p_program_type: input.programType,
        p_points_per_tnd: input.pointsPerTnd,
        p_stamps_target: input.stampsTarget,
        p_reward_description: input.rewardDescription || null,
      })
    : await supabase.rpc("merchant_create_loyalty_program", {
        p_name: input.name,
        p_program_type: input.programType,
        p_points_per_tnd: input.pointsPerTnd,
        p_stamps_target: input.stampsTarget,
        p_reward_description: input.rewardDescription || null,
      });

  if (error) {
    if (error.code === "23505") return { success: false, message: "Un programme porte déjà ce nom. Choisissez un autre nom." };
    if (error.code === "23514" && (error.message?.includes("FIDIGO_PROGRAM_VERSION_REQUIRED") || error.details?.includes("FIDIGO_PROGRAM_VERSION_REQUIRED"))) return { success: false, message: "Ce programme a déjà des clients ou de l’activité. Créez une nouvelle version pour changer ses règles." };
    if (error.code === "23514") return { success: false, message: "Cette modification n’est pas autorisée pour le statut actuel du programme." };
    if (error.code === "P0001" || error.message?.includes("FIDIGO_PROGRAM_QUOTA_REACHED")) return { success: false, message: "La limite de programmes de votre offre est atteinte." };
    if (error.code === "42501") return { success: false, message: "Votre offre ne permet pas cette opération ou votre session n'est plus valide." };
    return { success: false, message: "Impossible d'enregistrer le programme. Vérifiez les informations et réessayez." };
  }
  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  revalidatePath("/fr/program");
  revalidatePath("/ar-TN/program");
  return { success: true, message: programId ? "Programme modifié avec succès." : "Programme créé avec succès." };
}

export async function createLoyaltyProgramAction(_state: ProgramActionState, formData: FormData) {
  return saveProgram(formData);
}

export async function updateLoyaltyProgramAction(_state: ProgramActionState, formData: FormData) {
  const id = String(formData.get("programId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { success: false, message: "Programme invalide." };
  return saveProgram(formData, id);
}

export async function setLoyaltyProgramStatusAction(programId: string, isActive: boolean): Promise<ProgramActionState> {
  if (!/^[0-9a-f-]{36}$/i.test(programId)) return { success: false, message: "Programme invalide." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("merchant_set_loyalty_program_status", { p_program_id: programId, p_is_active: isActive });
  if (error) return { success: false, message: "Impossible de modifier le statut du programme." };
  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  return { success: true, message: isActive ? "Programme activé." : "Programme désactivé." };
}


export async function createLoyaltyProgramVersionAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const programId = String(formData.get("programId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(programId)) return { success: false, message: "Programme invalide." };
  const input = readProgram(formData);
  const validation = validateProgram(input);
  if (validation) return { success: false, message: validation };
  const transitionDays = Number(formData.get("transitionDays") ?? 30);
  if (!Number.isInteger(transitionDays) || transitionDays < 1 || transitionDays > 90) {
    return { success: false, message: "La période de transition doit être comprise entre 1 et 90 jours." };
  }
  if (!(await merchantHasFeature("program")) || !(await merchantHasFeature(input.programType === "points" ? "program_points" : "program_stamps"))) {
    return { success: false, message: "Votre offre ne permet pas ce type de programme." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("merchant_create_loyalty_program_version", {
    p_program_id: programId,
    p_name: input.name,
    p_program_type: input.programType,
    p_points_per_tnd: input.pointsPerTnd,
    p_stamps_target: input.stampsTarget,
    p_reward_description: input.rewardDescription || null,
    p_transition_days: transitionDays,
  });
  if (error) {
    if (error.code === "42501") return { success: false, message: "Votre offre ne permet pas cette opération ou votre session n’est plus valide." };
    if (error.code === "P0001" || error.message?.includes("FIDIGO_PROGRAM_QUOTA_REACHED")) return { success: false, message: "La limite de programmes de votre offre est atteinte." };
    return { success: false, message: "Impossible de créer la nouvelle version. Vérifiez le programme et réessayez." };
  }
  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  revalidatePath("/fr/program");
  revalidatePath("/ar-TN/program");
  return { success: true, message: "Nouvelle version créée. Les clients existants conservent leur ancienne carte pendant la transition." };
}

export async function startLoyaltyProgramClosureAction(programId: string, transitionDays = 30): Promise<ProgramActionState> {
  if (!/^[0-9a-f-]{36}$/i.test(programId)) return { success: false, message: "Programme invalide." };
  if (!Number.isInteger(transitionDays) || transitionDays < 1 || transitionDays > 90) return { success: false, message: "La transition doit durer entre 1 et 90 jours." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_start_loyalty_program_closure", {
    p_program_id: programId,
    p_transition_days: transitionDays,
  });
  if (error) return { success: false, message: "Impossible de programmer la clôture du programme." };
  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  return { success: true, message: `Programme en transition jusqu’au ${new Date(data).toLocaleDateString("fr-FR", { timeZone: "Africa/Tunis" })}.` };
}
