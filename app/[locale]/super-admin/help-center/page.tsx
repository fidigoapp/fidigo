import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { isLocale, locales } from "@/lib/i18n/config";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { getAdminDictionary } from "@/lib/i18n/admin-dictionaries";
import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { HelpCenterManagement } from "@/features/help-center/components/help-center-management";
import type { HelpArticle, HelpCategory } from "@/features/help-center/types";

type PageProps = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

async function HelpCenterAdminContent({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await connection();
  if (!(await isPlatformAdmin())) redirect(`/${locale}/super-admin/login`);

  const supabase = await createClient();
  const [{ data: categoryRows, error: categoryError }, { data: articleRows, error: articleError }] = await Promise.all([
    supabase.from("help_categories").select("id,slug,title_fr,title_ar,description_fr,description_ar,position,is_active").order("position"),
    supabase.from("help_articles").select("id,category_id,slug,title_fr,title_ar,summary_fr,summary_ar,content_fr,content_ar,tags,status,position,updated_at").order("position").order("title_fr"),
  ]);
  const t = getAdminDictionary(locale);
  const isArabic = locale === "ar-TN";

  return (
    <main className="min-h-screen bg-[#f7f9fc]" dir={isArabic ? "rtl" : "ltr"} lang={locale}>
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 flex-col bg-[#14213d] text-white lg:flex">
          <div className="flex h-20 items-center gap-3 border-b border-white/10 px-6"><div className="grid size-9 place-items-center rounded-lg bg-blue-600 text-lg font-bold">F.</div><span className="text-lg font-semibold">Fidigo</span><span className="ms-auto rounded-full bg-[#d6b56d] px-2 py-1 text-[10px] font-bold text-[#14213d]">ADMIN</span></div>
          <nav className="flex-1 space-y-2 px-3 py-6">
            <Link href={`/${locale}/super-admin`} className="block rounded-lg px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10">{t.merchantsNav}</Link>
            <Link href={`/${locale}/super-admin/offers`} className="block rounded-lg px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10">{isArabic ? "إدارة العروض" : "Gestion des offres"}</Link>
            <Link href={`/${locale}/super-admin/subscriptions`} className="block rounded-lg px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10">{t.subscriptionsNav}</Link>
            <Link href={`/${locale}/super-admin/help-center`} aria-current="page" className="block rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white">{isArabic ? "مركز المساعدة" : "Centre d’aide"}</Link>
          </nav>
          <div className="border-t border-white/10 p-4"><SignOutButton locale={locale} redirectTo={`/${locale}/super-admin/login`} label={t.signOut} /></div>
        </aside>
        <section className="min-w-0 flex-1">
          <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
            <div><p className="font-semibold text-slate-900">{t.eyebrow}</p><p className="text-xs text-slate-500">{isArabic ? "إدارة محتوى مساعدة Fidigo" : "Gestion du contenu d’aide Fidigo"}</p></div>
            <div className="flex items-center gap-3"><span className="hidden text-end sm:block"><span className="block text-sm font-semibold text-slate-900">{t.superAdminBadge}</span><span className="block text-xs text-slate-500">{t.administratorRole}</span></span><div className="grid size-10 place-items-center rounded-full bg-[#14213d] text-xs font-semibold text-white">SB</div><div className="lg:hidden"><SignOutButton locale={locale} redirectTo={`/${locale}/super-admin/login`} label={t.signOut} /></div></div>
          </header>
          {categoryError || articleError ? (
            <div className="mx-auto max-w-3xl px-4 py-12"><div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{isArabic ? "تعذّر تحميل مركز المساعدة. تثبّت من تطبيق migration." : "Impossible de charger le Centre d’aide. Vérifiez que la migration 20261207090000_help_center.sql est appliquée dans Supabase."}</div></div>
          ) : (
            <HelpCenterManagement locale={locale} categories={(categoryRows ?? []) as HelpCategory[]} articles={(articleRows ?? []) as HelpArticle[]} />
          )}
        </section>
      </div>
    </main>
  );
}

export default function HelpCenterAdminPage(props: PageProps) {
  return <Suspense fallback={<main className="min-h-screen bg-background" aria-label="Chargement" />}><HelpCenterAdminContent {...props} /></Suspense>;
}
