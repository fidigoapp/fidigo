import type { LoyaltyMode } from "@/features/loyalty-programs";

export type CustomerLoyaltyCard = {
  id: string;
  customerId: string;
  programId: string;
  /** Jeton aléatoire opaque : ne jamais y placer de données personnelles. */
  qrToken: string;
  mode: LoyaltyMode;
  balance: number;
  isActive: boolean;
};
