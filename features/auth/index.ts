/** Méthode d'authentification retenue pour le MVP commerçant. */
export type MerchantAuthMethod = "phone_otp";

export type AuthenticatedUser = {
  userId: string;
  phone: string;
};

export { PhoneOtpForm } from "./components/phone-otp-form";
export { SignOutButton } from "./components/sign-out-button";
