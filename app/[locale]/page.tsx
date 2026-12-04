import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardPage } from "@/features/dashboard";
import { isLocale, locales } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";

type LocaleHomePageProps = {
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

async function LocaleHomePageContent({ params }: LocaleHomePageProps) {
  const { locale } = await params;

  if (!isLocale(locale)) {
    notFound();
  }

  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims?.sub) {
    redirect(`/${locale}/login`);
  }

  if (await isPlatformAdmin()) {
    redirect(`/${locale}/super-admin`);
  }

  return <DashboardPage locale={locale} />;
}

export default function LocaleHomePage(props: LocaleHomePageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background" aria-label="Chargement" />
      }
    >
      <LocaleHomePageContent {...props} />
    </Suspense>
  );
}
