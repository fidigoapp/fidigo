export const MERCHANT_FEATURES = [
  { key: "dashboard", fr: "Tableau de bord", ar: "لوحة القيادة", descriptionFr: "Vue d'ensemble et indicateurs du commerce." },
  { key: "program", fr: "Configuration du programme", ar: "إعداد برنامج الوفاء", descriptionFr: "Consulter et gérer le programme de fidélité." },
  { key: "program_points", fr: "Programme à points", ar: "برنامج النقاط", descriptionFr: "Utiliser un programme basé sur les points." },
  { key: "program_stamps", fr: "Programme à tampons", ar: "برنامج الطوابع", descriptionFr: "Utiliser un programme basé sur les tampons." },
  { key: "customers", fr: "Gestion des clients", ar: "إدارة الحرفاء", descriptionFr: "Consulter les clients et leurs cartes." },
  { key: "manual_customer_add", fr: "Ajout manuel de clients", ar: "إضافة حريف يدوياً", descriptionFr: "Créer une fiche client depuis le back-office." },
  { key: "qr_enrollment", fr: "Inscription par QR code", ar: "التسجيل عبر QR", descriptionFr: "Permettre aux clients de s'inscrire eux-mêmes." },
  { key: "scanner", fr: "Scanner QR", ar: "ماسح QR", descriptionFr: "Scanner une carte pour créditer ou utiliser une récompense." },
  { key: "rewards", fr: "Gestion des récompenses", ar: "إدارة المكافآت", descriptionFr: "Créer, modifier et gérer les récompenses." },
  { key: "history", fr: "Historique des opérations", ar: "سجل العمليات", descriptionFr: "Consulter les opérations de fidélité." },
  { key: "branding", fr: "Personnalisation de la carte", ar: "تخصيص البطاقة", descriptionFr: "Personnaliser le logo, les couleurs et le style de la carte." },
  { key: "enrollment_customization", fr: "Personnalisation de l'inscription", ar: "تخصيص التسجيل", descriptionFr: "Personnaliser le formulaire et les informations demandées." },
  { key: "pwa_install", fr: "Installation sur l'écran d'accueil", ar: "التثبيت على الشاشة الرئيسية", descriptionFr: "Afficher le bouton et les instructions d'installation." },
  { key: "marketing_campaigns", fr: "Web Push et campagnes marketing", ar: "إشعارات الويب والحملات التسويقية", descriptionFr: "Collecter le consentement, gérer les abonnements push et envoyer des campagnes ciblées aux clients." },
] as const;

export type MerchantFeatureKey = (typeof MERCHANT_FEATURES)[number]["key"];

export const MERCHANT_FEATURE_KEYS = MERCHANT_FEATURES.map((feature) => feature.key) as MerchantFeatureKey[];

export function isMerchantFeatureKey(value: string): value is MerchantFeatureKey {
  return MERCHANT_FEATURE_KEYS.includes(value as MerchantFeatureKey);
}
