"use server";

import { createClient } from "@/lib/supabase/server";

export type PublicEnrollmentResult =
  | { success: true; publicToken: string }
  | { success: false; message: string };

export async function registerPublicCustomerAction(input: {
  slug: string;
  fullName: string;
  phone: string;
  email?: string;
  birthDate?: string;
}): Promise<PublicEnrollmentResult> {
  const slug = input.slug.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const compactPhone = input.phone.trim().replace(/[^0-9]/g, "");
  const phone = compactPhone.startsWith("216") && compactPhone.length === 11 ? compactPhone.slice(3) : compactPhone;
  const email = input.email?.trim().toLowerCase() || null;
  const birthDate = input.birthDate?.trim() || null;

  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(slug)) {
    return { success: false, message: "Lien d'inscription invalide." };
  }
  if (fullName.length < 2 || fullName.length > 120) {
    return { success: false, message: "Saisissez votre nom complet." };
  }
  if (!/^[0-9]{8}$/.test(phone)) {
    return { success: false, message: "Saisissez un numéro tunisien de 8 chiffres." };
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { success: false, message: "Saisissez une adresse e-mail valide." };
  }
  if (birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    return { success: false, message: "Saisissez une date de naissance valide." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_register_customer", {
    p_slug: slug,
    p_full_name: fullName,
    p_phone: phone,
    p_email: email,
    p_birth_date: birthDate,
  });

  if (error || !data || typeof data !== "object" || typeof (data as { publicToken?: unknown }).publicToken !== "string") {
    if (error?.code === "23505" || error?.message.includes("already registered")) {
      return { success: false, message: "Ce numéro est déjà inscrit dans ce commerce. Retrouvez votre carte avec votre lien personnel." };
    }
    if (error?.message.includes("Enrollment is not available")) {
      return { success: false, message: "Les inscriptions sont momentanément désactivées pour ce commerce." };
    }
    if (error?.message.includes("Email is required")) return { success: false, message: "L'adresse e-mail est obligatoire." };
    if (error?.message.includes("Birth date is required")) return { success: false, message: "La date de naissance est obligatoire." };
    return { success: false, message: "Impossible de créer votre carte. Vérifiez les informations et réessayez." };
  }

  return { success: true, publicToken: (data as { publicToken: string }).publicToken };
}
