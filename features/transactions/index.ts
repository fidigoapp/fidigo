export type LoyaltyTransactionType =
  | "points_added"
  | "stamp_added"
  | "reward_redeemed"
  | "adjustment";

export type LoyaltyTransaction = {
  id: string;
  cardId: string;
  type: LoyaltyTransactionType;
  amount: number;
  createdAt: string;
  createdBy: string;
};
