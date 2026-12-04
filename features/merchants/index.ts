export type MerchantCategory =
  | "cafe"
  | "restaurant"
  | "hair_salon"
  | "retail"
  | "pastry"
  | "other";

export type MerchantProfile = {
  id: string;
  name: string;
  category: MerchantCategory;
  address: string | null;
  phone: string | null;
  logoUrl: string | null;
};
