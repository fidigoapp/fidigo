"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type CreateCustomerResult =
  | { success: true; cardId: string; message: string }
  | { success: false; message: string };

export async function createCustomerAction(input: {
  fullName: string;
  phone: string;
}): Promise<CreateCustomerResult> {
  const fullName = input.fullName.trim();
  const compactPhone = input.phone.trim().replace(/[\\s-]/g, "");
  const phone = compactPhone.startsWith("+216") ? compactPhone.slice(4) : compactPhone;

  if (fullName.length < 1 || fullName.length > 120) {
    return { success: false, message: "Saisissez un nom valide (120 caractères maximum)." };
  }
  if (!/^[0-9]{8}$/.test(phone)) {
    return { success: false, message: "Saisissez un numéro tunisien de 8 chiffres." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_create_customer", {
    p_full_name: fullName,
    p_phone: phone,
  });

  if (error || typeof data !== "string") {
    if (error?.message.includes("duplicate key")) {
      return { success: false, message: "Ce numéro est déjà inscrit dans votre commerce." };
    }
    if (error?.message.includes("Authentication") || error?.message.includes("merchant")) {
      return { success: false, message: "Votre session commerçant n'est plus valide." };
    }
    return { success: false, message: "Impossible de créer la carte. Vérifiez les informations et réessayez." };
  }

  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  return { success: true, cardId: data, message: "Client ajouté et carte de fidélité créée." };
}
