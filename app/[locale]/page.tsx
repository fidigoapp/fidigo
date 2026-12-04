import { notFound } from "next/navigation";
import { DashboardPage } from "@/features/dashboard";
import { isLocale } from "@/lib/i18n/config";

type LocaleHomePageProps = {
  params: Promise<{ locale: string }>;
};

export default async function LocaleHomePage({ params }: LocaleHomePageProps) {
  const { locale } = await params;

  if (!isLocale(locale)) {
    notFound();
  }

  return <DashboardPage locale={locale} />;
}
