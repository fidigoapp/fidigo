export type MerchantBrandingSettings = {
  brandColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  cardStyle: "classic" | "gradient" | "minimal";
  cardPattern: "none" | "dots" | "stripes";
  cornerStyle: "rounded" | "soft" | "square";
  fontStyle: "modern" | "classic";
  welcomeTitle: string;
  welcomeMessage: string;
  cardTitle: string;
  cardFooter: string;
  showLogoOnCard: boolean;
  showQrOnCard: boolean;
  showProgressOnCard: boolean;
  askEmail: boolean;
  askBirthDate: boolean;
  enrollmentEnabled: boolean;
};

export const DEFAULT_MERCHANT_BRANDING: MerchantBrandingSettings = {
  brandColor: "#4F46E5",
  accentColor: "#14B8A6",
  backgroundColor: "#F5F6FA",
  textColor: "#172033",
  cardStyle: "gradient",
  cardPattern: "none",
  cornerStyle: "rounded",
  fontStyle: "modern",
  welcomeTitle: "Bienvenue !",
  welcomeMessage: "Rejoignez notre programme de fidélité et profitez de vos avantages.",
  cardTitle: "Ma carte fidélité",
  cardFooter: "Merci de votre fidélité",
  showLogoOnCard: true,
  showQrOnCard: true,
  showProgressOnCard: true,
  askEmail: false,
  askBirthDate: false,
  enrollmentEnabled: false,
};

export function normalizeMerchantBranding(value: unknown): MerchantBrandingSettings {
  const input = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const defaults = DEFAULT_MERCHANT_BRANDING;
  const color = (key: keyof MerchantBrandingSettings, fallback: string) =>
    typeof input[key] === "string" && /^#[0-9a-fA-F]{6}$/.test(input[key] as string)
      ? input[key] as string
      : fallback;
  const choice = <T extends string>(key: keyof MerchantBrandingSettings, allowed: readonly T[], fallback: T): T =>
    typeof input[key] === "string" && allowed.includes(input[key] as T) ? input[key] as T : fallback;
  const message = (key: keyof MerchantBrandingSettings, fallback: string, max: number) =>
    typeof input[key] === "string" ? (input[key] as string).trim().slice(0, max) : fallback;

  return {
    brandColor: color("brandColor", defaults.brandColor),
    accentColor: color("accentColor", defaults.accentColor),
    backgroundColor: color("backgroundColor", defaults.backgroundColor),
    textColor: color("textColor", defaults.textColor),
    cardStyle: choice("cardStyle", ["classic", "gradient", "minimal"] as const, defaults.cardStyle),
    cardPattern: choice("cardPattern", ["none", "dots", "stripes"] as const, defaults.cardPattern),
    cornerStyle: choice("cornerStyle", ["rounded", "soft", "square"] as const, defaults.cornerStyle),
    fontStyle: choice("fontStyle", ["modern", "classic"] as const, defaults.fontStyle),
    welcomeTitle: message("welcomeTitle", defaults.welcomeTitle, 80),
    welcomeMessage: message("welcomeMessage", defaults.welcomeMessage, 220),
    cardTitle: message("cardTitle", defaults.cardTitle, 60),
    cardFooter: message("cardFooter", defaults.cardFooter, 100),
    showLogoOnCard: typeof input.showLogoOnCard === "boolean" ? input.showLogoOnCard : defaults.showLogoOnCard,
    showQrOnCard: typeof input.showQrOnCard === "boolean" ? input.showQrOnCard : defaults.showQrOnCard,
    showProgressOnCard: typeof input.showProgressOnCard === "boolean" ? input.showProgressOnCard : defaults.showProgressOnCard,
    askEmail: typeof input.askEmail === "boolean" ? input.askEmail : defaults.askEmail,
    askBirthDate: typeof input.askBirthDate === "boolean" ? input.askBirthDate : defaults.askBirthDate,
    enrollmentEnabled: typeof input.enrollmentEnabled === "boolean" ? input.enrollmentEnabled : defaults.enrollmentEnabled,
  };
}
