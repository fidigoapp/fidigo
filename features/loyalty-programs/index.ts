export type LoyaltyMode = "points" | "stamps";

export type LoyaltyProgram = {
  id: string;
  merchantId: string;
  name: string;
  mode: LoyaltyMode;
  isActive: boolean;
};
