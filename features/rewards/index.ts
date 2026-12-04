import type { LoyaltyMode } from "@/features/loyalty-programs";

export type LoyaltyReward = {
  id: string;
  programId: string;
  name: string;
  description: string | null;
  mode: LoyaltyMode;
  requiredBalance: number;
  isActive: boolean;
};
