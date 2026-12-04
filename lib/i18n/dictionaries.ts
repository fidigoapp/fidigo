import type { Locale } from "./config";

export const dictionaries = {
  fr: {
    appName: "Fidigo",
    dashboard: "Vue d’ensemble",
    dashboardDescription: "Retrouvez les chiffres clés de votre programme de fidélité.",
    merchantSpace: "Espace commerçant",
    overview: "Vue d’ensemble",
    customers: "Clients",
    rewards: "Récompenses",
    transactions: "Historique",
    settings: "Paramètres",
    help: "Centre d’aide",
    activeMembers: "Membres actifs",
    visitsThisMonth: "Visites ce mois",
    rewardsRedeemed: "Récompenses utilisées",
    revenue: "Chiffre d’affaires",
    recentActivity: "Activité récente",
    program: "Votre programme",
    language: "Langue",
    french: "Français",
    tunisianArabic: "العربية التونسية",
    welcome: "Bienvenue sur Fidigo",
    chooseLanguage: "Choisissez votre langue",
  },
  "ar-TN": {
    appName: "فيديقو",
    dashboard: "نظرة عامة",
    dashboardDescription: "تابع أرقام برنامج الوفاء متاع حانوتك.",
    merchantSpace: "فضاء التاجر",
    overview: "نظرة عامة",
    customers: "الحرفاء",
    rewards: "المكافآت",
    transactions: "سجلّ العمليات",
    settings: "الإعدادات",
    help: "المساعدة",
    activeMembers: "الحرفاء النشيطين",
    visitsThisMonth: "الزيارات الشهر هذا",
    rewardsRedeemed: "المكافآت المستعملة",
    revenue: "المداخيل",
    recentActivity: "آخر النشاطات",
    program: "برنامج الوفاء متاعك",
    language: "اللغة",
    french: "Français",
    tunisianArabic: "العربية التونسية",
    welcome: "مرحبا بيك في فيديقو",
    chooseLanguage: "اختار اللغة",
  },
} as const;

export type Dictionary = (typeof dictionaries)[Locale];

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}
