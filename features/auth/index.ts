/** Méthode d'authentification retenue pour le MVP commerçant. */
export type MerchantAuthMethod = "phone_otp";

export type AuthenticatedUser = {
  userId: string;
  phone: string;
};
