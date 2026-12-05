"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";

export type CreateCustomerResult =
  | { success: true; cardId: string; message: string }
  | { success: false; message: string };

export async function createCustomerAction(input: {
  fullName: string;
  phone: string;
  birthDate: string;
  email?: string;
  programIds: string[];
}): Promise<CreateCustomerResult> {
  if (!(await merchantHasFeature("customers")) || !(await merchantHasFeature("manual_customer_add"))) return { success: false, message: "La gestion et l'ajout manuel des clients ne sont pas inclus dans votre offre." };
  const fullName = input.fullName.trim();
  const compactPhone = input.phone.trim().replace(/[\s-]/g, "");
  const phone = compactPhone.startsWith("+216") ? compactPhone.slice(4) : compactPhone;
  const birthDate = input.birthDate.trim();
  const email = input.email?.trim().toLowerCase() || null;

  if (fullName.length < 1 || fullName.length > 120) {
    return { success: false, message: "Saisissez un nom valide (120 caractères maximum)." };
  }
  if (!/^[0-9]{8}$/.test(phone)) {
    return { success: false, message: "Saisissez un numéro tunisien de 8 chiffres." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    return { success: false, message: "Saisissez une date de naissance valide." };
  }
  const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number);
  const parsedBirthDate = new Date(Date.UTC(birthYear, birthMonth - 1, birthDay));
  const isCalendarDateValid =
    parsedBirthDate.getUTCFullYear() === birthYear &&
    parsedBirthDate.getUTCMonth() === birthMonth - 1 &&
    parsedBirthDate.getUTCDate() === birthDay;
  const tunisianTodayParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Tunis",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const tunisianToday = `${tunisianTodayParts.find((part) => part.type === "year")?.value}-${tunisianTodayParts.find((part) => part.type === "month")?.value}-${tunisianTodayParts.find((part) => part.type === "day")?.value}`;
  if (!isCalendarDateValid || birthDate > tunisianToday || birthDate < "1900-01-01") {
    return { success: false, message: "La date de naissance doit être valide et ne pas être dans le futur." };
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { success: false, message: "Saisissez une adresse e-mail valide ou laissez le champ vide." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_create_customer", {
    p_full_name: fullName,
    p_phone: phone,
    p_birth_date: birthDate,
    p_email: email,
    p_program_ids: input.programIds,
  });

  if (error || typeof data !== "string") {
    if (error?.message.toLowerCase().includes("customer quota reached") || error?.details?.includes("FIDIGO_CUSTOMER_QUOTA_REACHED")) {
      return { success: false, message: "La limite de clients de votre offre est atteinte. Contactez Fidigo pour faire évoluer votre abonnement." };
    }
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
  return { success: true, cardId: data, message: "Inscription du client aux programmes sélectionnés enregistrée." };
}
