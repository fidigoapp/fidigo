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
  showInstallButton: boolean;
  installButtonText: string;
  installInstalledText: string;
  installHelpText: string;
  installIosInstructions: string;
  installAndroidInstructions: string;
  installButtonTextAr: string;
  installInstalledTextAr: string;
  installHelpTextAr: string;
  installIosInstructionsAr: string;
  installAndroidInstructionsAr: string;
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
  showInstallButton: true,
  installButtonText: "Ajouter ma carte à l’écran d’accueil",
  installInstalledText: "Fidigo est installé sur votre téléphone.",
  installHelpText: "Si l’installation n’est pas proposée, suivez les instructions ci-dessous.",
  installIosInstructions: "Sur Safari : touchez Partager, puis « Sur l’écran d’accueil » et enfin « Ajouter ».",
  installAndroidInstructions: "Si l’installation n’est pas proposée, ouvrez le menu de votre navigateur et choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ». ",
  installButtonTextAr: "أضف بطاقتي إلى الشاشة الرئيسية",
  installInstalledTextAr: "Fidigo مثبتة على هاتفك.",
  installHelpTextAr: "إذا ما ظهرش التثبيت، اتبع التعليمات الموجودة بالأسفل.",
  installIosInstructionsAr: "في Safari: اضغط على مشاركة، ثم «إضافة إلى الشاشة الرئيسية»، وبعدها «إضافة».",
  installAndroidInstructionsAr: "إذا ما ظهرش التثبيت، افتح قائمة المتصفح واختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».",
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
    showInstallButton: typeof input.showInstallButton === "boolean" ? input.showInstallButton : defaults.showInstallButton,
    installButtonText: message("installButtonText", defaults.installButtonText, 60),
    installInstalledText: message("installInstalledText", defaults.installInstalledText, 100),
    installHelpText: message("installHelpText", defaults.installHelpText, 180),
    installIosInstructions: message("installIosInstructions", defaults.installIosInstructions, 220),
    installAndroidInstructions: message("installAndroidInstructions", defaults.installAndroidInstructions, 220),
    installButtonTextAr: message("installButtonTextAr", defaults.installButtonTextAr, 60),
    installInstalledTextAr: message("installInstalledTextAr", defaults.installInstalledTextAr, 100),
    installHelpTextAr: message("installHelpTextAr", defaults.installHelpTextAr, 180),
    installIosInstructionsAr: message("installIosInstructionsAr", defaults.installIosInstructionsAr, 220),
    installAndroidInstructionsAr: message("installAndroidInstructionsAr", defaults.installAndroidInstructionsAr, 220),
  };
}
