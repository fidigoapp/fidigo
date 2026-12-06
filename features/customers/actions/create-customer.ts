"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";

export type CreateCustomerResult =
  | { success: true; cardId: string; message: string }
  | { success: false; message: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getCustomerCreationError(error: {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}) {
  const message = error.message ?? "";
  const details = error.details ?? "";
  const combined = `${message} ${details} ${error.hint ?? ""}`.toLowerCase();

  if (combined.includes("fidigo_customer_quota_reached") || combined.includes("customer quota reached")) {
    return "La limite de clients prévue par votre offre est atteinte. Contactez Fidigo pour augmenter votre quota.";
  }
  if (error.code === "23505" || combined.includes("already registered") || combined.includes("duplicate key")) {
    return "Ce numéro est déjà enregistré dans votre commerce. Recherchez le client pour lui ajouter un autre programme.";
  }
  if (combined.includes("could not find the function") || combined.includes("schema cache") || error.code === "PGRST202" || error.code === "42883") {
    return "La base de données n'est pas à jour : la migration 27 (adhésions multi-programmes) doit être appliquée avant de créer un client.";
  }
  if (combined.includes("select at least one loyalty program")) {
    return "Sélectionnez au moins un programme de fidélité.";
  }
  if (combined.includes("one or more selected programs are unavailable")) {
    return "Un des programmes sélectionnés n'accepte plus de nouveaux clients. Actualisez la page et réessayez.";
  }
  if (combined.includes("subscription does not include")) {
    return "Votre offre ne permet pas le type de programme sélectionné. Contactez Fidigo.";
  }
  if (combined.includes("no active merchant program found") || combined.includes("no active program")) {
    return "Aucun programme actif n'accepte actuellement de nouveaux clients. Activez ou créez un programme avant de continuer.";
  }
  if (combined.includes("authentication required") || combined.includes("merchant access denied")) {
    return "Votre session commerçant n'est plus valide ou votre compte n'a pas les droits nécessaires. Reconnectez-vous.";
  }
  if (combined.includes("invalid customer name")) {
    return "Le nom doit contenir entre 2 et 120 caractères.";
  }
  if (combined.includes("invalid tunisian phone number")) {
    return "Le numéro doit contenir exactement 8 chiffres tunisiens.";
  }
  if (combined.includes("invalid email address")) {
    return "L'adresse e-mail saisie n'est pas valide.";
  }
  if (combined.includes("invalid birth date")) {
    return "La date de naissance est invalide.";
  }
  if (combined.includes("fidigo_program_quota_reached") || combined.includes("program quota reached")) {
    return "La limite de programmes de votre offre est atteinte.";
  }

  return "La création du client a échoué. Vérifiez les informations et réessayez. Si le problème continue, communiquez le code d'erreur au support Fidigo.";
}

export async function createCustomerAction(input: {
  fullName: string;
  phone: string;
  birthDate: string;
  email?: string;
  programIds: string[];
}): Promise<CreateCustomerResult> {
  if (!(await merchantHasFeature("customers")) || !(await merchantHasFeature("manual_customer_add"))) {
    return { success: false, message: "La gestion et l'ajout manuel des clients ne sont pas inclus dans votre offre." };
  }

  const fullName = input.fullName.trim();
  const compactPhone = input.phone.trim().replace(/[\s-]/g, "");
  const phone = compactPhone.startsWith("+216") ? compactPhone.slice(4) : compactPhone;
  const birthDate = input.birthDate.trim();
  const email = input.email?.trim().toLowerCase() || null;
  const programIds = Array.isArray(input.programIds) ? [...new Set(input.programIds)] : [];

  if (fullName.length < 2 || fullName.length > 120) {
    return { success: false, message: "Saisissez un nom valide (2 à 120 caractères)." };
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
  if (programIds.length === 0) {
    return { success: false, message: "Sélectionnez au moins un programme de fidélité." };
  }
  if (programIds.some((id) => !UUID_PATTERN.test(id))) {
    return { success: false, message: "La sélection de programmes est invalide. Actualisez la page et réessayez." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_create_customer", {
    p_full_name: fullName,
    p_phone: phone,
    p_birth_date: birthDate,
    p_email: email,
    p_program_ids: programIds,
  });

  if (error || typeof data !== "string") {
    if (error) {
      // Keep database diagnostics in server logs; never expose raw SQL details to the browser.
      console.error("[createCustomerAction] merchant_create_customer RPC failed", {
        code: error.code,
        message: error.message,
      });
      return { success: false, message: getCustomerCreationError(error) };
    }
    console.error("[createCustomerAction] merchant_create_customer returned an unexpected result type");
    return { success: false, message: "La base de données a renvoyé une réponse inattendue. Réessayez et contactez le support si le problème persiste." };
  }

  revalidatePath("/fr");
  revalidatePath("/ar-TN");
  return { success: true, cardId: data, message: "Client créé et inscrit aux programmes sélectionnés." };
}
