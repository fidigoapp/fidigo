"use server";

import { createClient } from "@/lib/supabase/server";
import { merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";

export type ScannedProgramCard = {
  cardId: string;
  programId: string;
  programName: string;
  programType: "points" | "stamps";
  pointsBalance: number;
  stampsBalance: number;
  stampsTarget: number;
  cardStatus: string;
  programStatus: string;
};

export type ScannedLoyaltyCard = {
  customerId: string;
  customerName: string;
  customerPhone: string;
  qrToken: string;
  cards: ScannedProgramCard[];
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function extractQrToken(value: string): string | null {
  const raw = value.trim();
  if (UUID_PATTERN.test(raw)) return raw;

  try {
    const url = new URL(raw);
    const token = url.searchParams.get("token") ?? url.searchParams.get("qr");
    return token && UUID_PATTERN.test(token) ? token : null;
  } catch {
    return null;
  }
}

export async function lookupScannedCardAction(value: string): Promise<
  | { success: true; card: ScannedLoyaltyCard; message: string }
  | { success: false; message: string }
> {
  if (!(await merchantHasFeature("scanner"))) return { success: false, message: "Le scanner QR n'est pas inclus dans votre offre." };
  const token = extractQrToken(value);
  if (!token) {
    return { success: false, message: "QR code invalide. Scannez le QR de la carte Fidigo." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_get_card_by_qr", {
    p_qr_token: token,
  });

  if (error || !Array.isArray(data) || !data[0]) {
    const message = error?.message ?? "";
    if (message.includes("not found")) {
      return { success: false, message: "Ce client n'appartient pas à votre commerce ou n'existe plus." };
    }
    if (message.includes("Authentication")) {
      return { success: false, message: "Votre session commerçant n'est plus valide." };
    }
    return { success: false, message: "Impossible de lire ce QR code. Réessayez." };
  }

  const row = data[0] as {
    customer_id: string;
    customer_name: string;
    customer_phone: string;
    customer_qr_token: string;
    cards: ScannedProgramCard[];
  };
  if (!Array.isArray(row.cards) || row.cards.length === 0) {
    return { success: false, message: "Ce client ne possède aucune carte de fidélité." };
  }

  return {
    success: true,
    card: {
      customerId: row.customer_id,
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      qrToken: row.customer_qr_token,
      cards: row.cards,
    },
    message: "Client trouvé. Sélectionnez le programme à créditer.",
  };
}
