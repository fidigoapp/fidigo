import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { LanguageSwitcher } from "@/components/language-switcher";
import { SuperAdminPasswordForm } from "@/features/auth/components/super-admin-password-form";
import { getDirection, isLocale, locales } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";

type SuperAdminLoginPageProps = {
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

async function SuperAdminLoginContent({ params }: SuperAdminLoginPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (data?.claims?.sub && (await isPlatformAdmin())) {
    redirect(`/${locale}/super-admin`);
  }

  const isArabic = locale === "ar-TN";

  return (
    <main
      className="flex min-h-screen flex-col bg-background px-4 py-6 sm:px-6"
      dir={getDirection(locale)}
      lang={locale}
    >
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <a aria-label="Fidigo" className="flex items-center gap-2" href={`/${locale}/super-admin/login`}>
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-base font-bold text-primary-foreground">f</span>
          <span className="font-heading text-2xl font-semibold tracking-tight text-primary">fidigo</span>
        </a>
        <LanguageSwitcher locale={locale} labels={{ french: t.frenchLanguage, tunisianArabic: t.arabicLanguage }} />
      </header>
      <section className="flex flex-1 items-center justify-center py-12">
        <div className="flex w-full flex-col items-center gap-5">
          <div className="max-w-md text-center">
            <p className="text-sm font-semibold text-primary">
              {isArabic ? "فضاء إدارة Fidigo" : "Administration Fidigo"}
            </p>
            <h1 className="mt-2 font-heading text-2xl font-semibold">
              {isArabic ? "دخول Super Admin" : "Connexion Super Admin"}
            </h1>
            <p className="mt-2 text-sm text-secondary-text">
              {isArabic
                ? "فضاء خاص بالمسؤولين المصرّح لهم. ما تنجمش تعمل حساب جديد من هنا."
                : "Espace privé réservé aux administrateurs autorisés. Aucun compte ne peut être créé depuis cette page."}
            </p>
          </div>
          <SuperAdminPasswordForm locale={locale} />
          <p className="max-w-md text-center text-xs leading-5 text-secondary-text">
            {isArabic
              ? "الحسابات يضيفها مسؤول موثوق من لوحة Supabase."
              : "Les comptes sont créés manuellement par un administrateur de confiance dans Supabase."}
          </p>
        </div>
      </section>
      <footer className="text-center text-xs text-secondary-text">© 2026 Fidigo · Administration</footer>
    </main>
  );
}

export default function SuperAdminLoginPage(props: SuperAdminLoginPageProps) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-background" aria-label="Chargement" />}>
      <SuperAdminLoginContent {...props} />
    </Suspense>
  );
}
