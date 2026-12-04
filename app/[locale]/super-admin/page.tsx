import { Suspense } from "react";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { ShieldCheck, Store, Users, CreditCard, Activity } from "lucide-react";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { isLocale, locales } from "@/lib/i18n/config";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { getAdminDictionary } from "@/lib/i18n/admin-dictionaries";

type SuperAdminPageProps = {
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

async function SuperAdminContent({ params }: SuperAdminPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  if (!(await isPlatformAdmin())) redirect(`/${locale}/super-admin/login`);

  const t = getAdminDictionary(locale);
  const items = [
    { icon: Store, title: t.merchantsTitle, description: t.merchantsDescription },
    { icon: Users, title: t.adminsTitle, description: t.adminsDescription },
    { icon: CreditCard, title: t.subscriptionsTitle, description: t.subscriptionsDescription },
    { icon: Activity, title: t.activityTitle, description: t.activityDescription },
  ];

  return (
    <main className="min-h-screen bg-background" dir={locale === "ar-TN" ? "rtl" : "ltr"} lang={locale}>
      <header className="flex h-16 items-center justify-between border-b border-border bg-card px-4 sm:px-8">
        <a className="inline-flex items-center gap-2 rounded-xl border border-slate-100 bg-white px-2.5 py-1.5 shadow-sm" href={`/${locale}/super-admin`}>
          <Image src="/logo.svg" alt="Fidigo" width={150} height={49} priority className="h-7 w-auto object-contain" />
          <span className="rounded-md bg-primary-container px-2 py-1 text-xs font-semibold text-primary">{t.superAdminBadge}</span>
        </a>
        <SignOutButton locale={locale} redirectTo={`/${locale}/super-admin/login`} label={t.signOut} />
      </header>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
        <div className="flex items-start gap-3">
          <span className="grid size-12 place-items-center rounded-xl bg-primary-container text-primary">
            <ShieldCheck aria-hidden="true" className="size-6" />
          </span>
          <div>
            <h1 className="font-heading text-2xl font-semibold">{t.dashboardTitle}</h1>
            <p className="mt-1 text-sm text-secondary-text">{t.dashboardDescription}</p>
          </div>
        </div>

        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          {items.map(({ icon: Icon, title, description }) => (
            <article key={title} className="rounded-xl border border-border bg-card p-5">
              <Icon aria-hidden="true" className="size-5 text-primary" />
              <h2 className="mt-4 font-semibold">{title}</h2>
              <p className="mt-1 text-sm text-secondary-text">{description}</p>
              <p className="mt-4 text-xs font-medium text-secondary-text">{t.comingSoon}</p>
            </article>
          ))}
        </section>

        <p className="mt-8 rounded-lg border border-border bg-muted/50 p-4 text-sm text-secondary-text">
          {t.securityNotice}
        </p>
      </div>
    </main>
  );
}

export default function SuperAdminPage(props: SuperAdminPageProps) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-background" aria-label="Loading" />}>
      <SuperAdminContent {...props} />
    </Suspense>
  );
}
