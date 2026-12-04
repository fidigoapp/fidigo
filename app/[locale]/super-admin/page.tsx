import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { ShieldCheck, Store, Users, CreditCard, Activity } from "lucide-react";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { isLocale, locales } from "@/lib/i18n/config";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";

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

  const isArabic = locale === "ar-TN";
  const items = [
    { icon: Store, title: isArabic ? "إدارة التجّار" : "Gestion des commerces", description: isArabic ? "عرض ومتابعة حسابات التجّار" : "Consulter et gérer les comptes des commerces" },
    { icon: Users, title: isArabic ? "المسؤولون" : "Super Admins", description: isArabic ? "إدارة المسؤولين المصرّح لهم" : "Gérer les administrateurs autorisés" },
    { icon: CreditCard, title: isArabic ? "الاشتراكات والمدفوعات" : "Abonnements et paiements", description: isArabic ? "متابعة الاشتراكات والفواتير" : "Suivre les abonnements et les factures" },
    { icon: Activity, title: isArabic ? "النشاط العام" : "Activité de la plateforme", description: isArabic ? "متابعة نشاط Fidigo" : "Suivre l'activité globale de Fidigo" },
  ];

  return (
    <main className="min-h-screen bg-background" dir={isArabic ? "rtl" : "ltr"} lang={locale}>
      <header className="flex h-16 items-center justify-between border-b border-border bg-card px-4 sm:px-8">
        <a className="flex items-center gap-2" href={`/${locale}/super-admin`}>
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-base font-bold text-primary-foreground">f</span>
          <span className="font-heading text-xl font-semibold text-primary">fidigo</span>
          <span className="rounded-md bg-primary-container px-2 py-1 text-xs font-semibold text-primary">SUPER ADMIN</span>
        </a>
        <SignOutButton locale={locale} redirectTo={`/${locale}/super-admin/login`} />
      </header>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
        <div className="flex items-start gap-3">
          <span className="grid size-12 place-items-center rounded-xl bg-primary-container text-primary">
            <ShieldCheck aria-hidden="true" className="size-6" />
          </span>
          <div>
            <h1 className="font-heading text-2xl font-semibold">
              {isArabic ? "فضاء إدارة Fidigo" : "Administration de Fidigo"}
            </h1>
            <p className="mt-1 text-sm text-secondary-text">
              {isArabic ? "تم التثبت من صلاحياتك. هذا الفضاء مخصّص لإدارة المنصة." : "Votre autorisation a été vérifiée. Cet espace est réservé à la gestion de la plateforme."}
            </p>
          </div>
        </div>

        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          {items.map(({ icon: Icon, title, description }) => (
            <article key={title} className="rounded-xl border border-border bg-card p-5">
              <Icon aria-hidden="true" className="size-5 text-primary" />
              <h2 className="mt-4 font-semibold">{title}</h2>
              <p className="mt-1 text-sm text-secondary-text">{description}</p>
              <p className="mt-4 text-xs font-medium text-secondary-text">
                {isArabic ? "سيتم تفعيل هذه الوحدة في المرحلة القادمة" : "Module à développer dans la prochaine étape"}
              </p>
            </article>
          ))}
        </section>

        <p className="mt-8 rounded-lg border border-border bg-muted/50 p-4 text-sm text-secondary-text">
          {isArabic
            ? "حماية الحسابات: لا يمكن إضافة مسؤول جديد من هذه الواجهة. تتم إضافة المسؤولين يدوياً من لوحة Supabase وفق إجراءات موثوقة."
            : "Sécurité : aucun Super Admin ne peut être ajouté depuis cette interface pour le moment. Les comptes autorisés sont provisionnés manuellement dans Supabase par un opérateur de confiance."}
        </p>
      </div>
    </main>
  );
}

export default function SuperAdminPage(props: SuperAdminPageProps) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-background" aria-label="Chargement" />}>
      <SuperAdminContent {...props} />
    </Suspense>
  );
}
