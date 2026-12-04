"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { createClient } from "@/lib/supabase/server";

export type CreateMerchantState = {
  success: boolean;
  message: string;
};

function normalizeTunisianPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 8) return `+216${digits}`;
  if (digits.length === 11 && digits.startsWith("216")) return `+${digits}`;
  return null;
}

function makeSlug(value: string): string {
  return value
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\\u0300-\\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

export async function createMerchantAction(
  _previousState: CreateMerchantState,
  formData: FormData,
): Promise<CreateMerchantState> {
  const authorized = await isPlatformAdmin();
  if (!authorized) return { success: false, message: "Accès refusé." };

  const merchantName = String(formData.get("merchantName") ?? "").trim();
  const ownerName = String(formData.get("ownerName") ?? "").trim();
  const phone = normalizeTunisianPhone(String(formData.get("phone") ?? ""));
  const programType = String(formData.get("programType") ?? "stamps");
  const programName = String(formData.get("programName") ?? "Programme de fidélité").trim();
  const rewardDescription = String(formData.get("rewardDescription") ?? "").trim();
  const pointsPerTnd = Number(formData.get("pointsPerTnd") ?? 1);
  const stampsTarget = Number(formData.get("stampsTarget") ?? 10);
  const slugInput = String(formData.get("slug") ?? "").trim();
  const slug = makeSlug(slugInput || merchantName);

  if (merchantName.length < 2 || merchantName.length > 120) {
    return { success: false, message: "Le nom du commerce doit contenir entre 2 et 120 caractères." };
  }
  if (!ownerName || ownerName.length > 120) {
    return { success: false, message: "Le nom du gérant est obligatoire." };
  }
  if (!phone) return { success: false, message: "Saisissez un numéro tunisien valide (+216)." };
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(slug)) {
    return { success: false, message: "L'identifiant doit contenir 3 à 64 caractères : lettres, chiffres et tirets." };
  }
  if (programType !== "points" && programType !== "stamps") {
    return { success: false, message: "Type de fidélité invalide." };
  }
  if (programName.length < 2 || programName.length > 120) {
    return { success: false, message: "Le nom du programme doit contenir entre 2 et 120 caractères." };
  }
  if (!Number.isInteger(pointsPerTnd) || pointsPerTnd < 1 || pointsPerTnd > 1000) {
    return { success: false, message: "Le nombre de points par dinar doit être compris entre 1 et 1000." };
  }
  if (!Number.isInteger(stampsTarget) || stampsTarget < 2 || stampsTarget > 100) {
    return { success: false, message: "L'objectif de tampons doit être compris entre 2 et 100." };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    return { success: false, message: "Configuration serveur manquante : SUPABASE_SERVICE_ROLE_KEY." };
  }

  const admin = createSupabaseClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: createdUser, error: createUserError } = await admin.auth.admin.createUser({
    phone,
    phone_confirm: false,
    user_metadata: { display_name: ownerName },
  });

  if (createUserError || !createdUser.user) {
    return { success: false, message: createUserError?.message ?? "Impossible de créer le compte propriétaire." };
  }

  const supabase = await createClient();
  const { error: rpcError } = await supabase.rpc("admin_create_merchant", {
    p_owner_user_id: createdUser.user.id,
    p_merchant_name: merchantName,
    p_merchant_slug: slug,
    p_program_type: programType,
    p_program_name: programName,
    p_points_per_tnd: pointsPerTnd,
    p_stamps_target: stampsTarget,
    p_reward_description: rewardDescription || null,
    p_owner_display_name: ownerName,
  });

  if (rpcError) {
    await admin.auth.admin.deleteUser(createdUser.user.id);
    if (rpcError.code === "23505") {
      return { success: false, message: "Cet identifiant de commerce ou ce numéro existe déjà." };
    }
    return { success: false, message: rpcError.message };
  }

  revalidatePath("/fr/super-admin");
  revalidatePath("/ar-TN/super-admin");
  return { success: true, message: "Le commerce et le compte de son gérant ont été créés. Le gérant pourra se connecter par SMS après confirmation de son numéro." };
}
