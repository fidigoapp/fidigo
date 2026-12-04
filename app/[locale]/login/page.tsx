import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { PhoneOtpForm } from "@/features/auth/components/phone-otp-form";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getDirection, isLocale, locales } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";

type LoginPageProps = {
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

async function LoginPageContent({ params }: LoginPageProps) {
  const { locale: localeParam } = await params;
  if (!isLocale(localeParam)) notFound();

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) {
    redirect((await isPlatformAdmin()) ? `/${localeParam}/super-admin` : `/${localeParam}`);
  }

  const t = getDictionary(localeParam);

  return (
    <main
      className="flex min-h-screen flex-col bg-background px-4 py-6 sm:px-6"
      dir={getDirection(localeParam)}
      lang={localeParam}
    >
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <a aria-label="Fidigo" className="flex items-center gap-2" href={`/${localeParam}/login`}>
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-base font-bold text-primary-foreground">f</span>
          <span className="font-heading text-2xl font-semibold tracking-tight text-primary">fidigo</span>
        </a>
        <LanguageSwitcher locale={localeParam} />
      </header>
      <section className="flex flex-1 items-center justify-center py-12">
        <div className="flex w-full flex-col items-center gap-5">
          <div className="text-center">
            <p className="text-sm font-medium text-primary">{t.merchantSpace}</p>
            <p className="mt-2 text-sm text-secondary-text">{t.loginIntro}</p>
          </div>
          <PhoneOtpForm locale={localeParam} />
          <p className="max-w-md text-center text-xs leading-5 text-secondary-text">{t.loginSecurityNote}</p>
        </div>
      </section>
      <footer className="text-center text-xs text-secondary-text">© 2026 Fidigo</footer>
    </main>
  );
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-background" aria-label="Chargement" />}>
      <LoginPageContent {...props} />
    </Suspense>
  );
}
