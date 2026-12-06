import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { isLocale, locales } from "@/lib/i18n/config";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { getAdminDictionary } from "@/lib/i18n/admin-dictionaries";
import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { SubscriptionOffersManagement } from "@/features/super-admin/components/subscription-offers-management";

type PageProps = { params: Promise<{ locale: string }>; searchParams: Promise<{ tenantId?: string }> };

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

async function SubscriptionOffersContent({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await connection();
  const { tenantId: requestedTenantId } = await searchParams;

  if (!(await isPlatformAdmin())) redirect(`/${locale}/super-admin/login`);

  const supabase = await createClient();
  const [{ data: offerRows, error: offersError }, { data: tenantRows, error: tenantsError }, { data: subscriptionRows, error: subscriptionsError }] = await Promise.all([
    supabase
      .from("subscription_offers")
      .select("id,name,description,features,monthly_price,annual_price,monthly_discount_percent,annual_discount_percent,max_programs,max_customers,offer_type,tenant_id,is_active,created_at,is_system")
      .eq("is_system", false)
      .order("created_at", { ascending: false }),
    supabase.from("tenants").select("id,name").order("name", { ascending: true }),
    supabase.from("tenant_subscriptions").select("tenant_id,offer_id,billing_interval,status,starts_on,assigned_at"),
  ]);

  const t = getAdminDictionary(locale);
  const tenantNames = new Map((tenantRows ?? []).map((tenant) => [tenant.id, tenant.name]));
  const offers = (offerRows ?? []).map((offer) => ({
    ...offer,
    features: Array.isArray(offer.features) ? offer.features : [],
    monthly_price: Number(offer.monthly_price),
    annual_price: Number(offer.annual_price),
    monthly_discount_percent: Number(offer.monthly_discount_percent ?? 0),
    annual_discount_percent: Number(offer.annual_discount_percent ?? 0),
    offer_type: offer.offer_type as "standard" | "custom",
    tenant_name: offer.tenant_id ? tenantNames.get(offer.tenant_id) ?? null : null,
  }));

  const assignments = (subscriptionRows ?? []).map((subscription) => ({
    ...subscription,
    tenant_name: tenantNames.get(subscription.tenant_id) ?? "Commerce",
  }));

  return (
    <main className="min-h-screen bg-[#f7f9fc]" dir={locale === "ar-TN" ? "rtl" : "ltr"} lang={locale}>
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 flex-col bg-[#14213d] text-white lg:flex">
          <div className="flex h-20 items-center gap-3 border-b border-white/10 px-6">
            <div className="grid size-9 place-items-center rounded-lg bg-blue-600 text-lg font-bold">F.</div>
            <span className="text-lg font-semibold">Fidigo</span>
            <span className="ms-auto rounded-full bg-[#d6b56d] px-2 py-1 text-[10px] font-bold text-[#14213d]">ADMIN</span>
          </div>
          <nav className="flex-1 space-y-2 px-3 py-6">
            <div className="rounded-lg px-4 py-3 text-sm text-slate-300">{t.overviewNav}</div>
            <Link href={`/${locale}/super-admin`} className="block rounded-lg px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10">{t.merchantsNav}</Link>
            <Link href={`/${locale}/super-admin/offers`} aria-current="page" className="block rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white">{locale === "ar-TN" ? "إدارة العروض" : "Gestion des offres"}</Link>
            <Link href={`/${locale}/super-admin/subscriptions`} className="block rounded-lg px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10">{t.subscriptionsNav}</Link>
            <div className="rounded-lg px-4 py-3 text-sm text-slate-300">{t.usersNav}</div>
            <div className="rounded-lg px-4 py-3 text-sm text-slate-300">{t.activityNav}</div>
            <div className="rounded-lg px-4 py-3 text-sm text-slate-300">{t.statisticsNav}</div>
            <Link href={`/${locale}/super-admin/help-center`} className="block rounded-lg px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10">{locale === "ar-TN" ? "مركز المساعدة" : "Centre d’aide"}</Link>
            <div className="rounded-lg px-4 py-3 text-sm text-slate-300">{t.settingsNav}</div>
          </nav>
          <div className="border-t border-white/10 p-4">
            <SignOutButton locale={locale} redirectTo={`/${locale}/super-admin/login`} label={t.signOut} />
          </div>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
            <div>
              <p className="font-semibold text-slate-900">{t.eyebrow}</p>
              <p className="text-xs text-slate-500">{t.platformOperational}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden text-right sm:block">
                <span className="block text-sm font-semibold text-slate-900">{t.superAdminBadge}</span>
                <span className="block text-xs text-slate-500">{t.administratorRole}</span>
              </span>
              <div className="grid size-10 place-items-center rounded-full bg-[#14213d] text-xs font-semibold text-white">SB</div>
              <div className="lg:hidden">
                <SignOutButton locale={locale} redirectTo={`/${locale}/super-admin/login`} label={t.signOut} />
              </div>
            </div>
          </header>
          <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-8">
            {offersError || tenantsError || subscriptionsError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                {locale === "ar-TN" ? "تعذّر تحميل العروض. تأكد من تطبيق ترحيل قاعدة البيانات." : "Impossible de charger les offres. Vérifiez que la migration de gestion des offres est appliquée dans Supabase."}
              </div>
            ) : (
              <SubscriptionOffersManagement
                offers={offers}
                merchants={(tenantRows ?? []).map((tenant) => ({ id: tenant.id, name: tenant.name }))}
                assignments={assignments}
                defaultStartDate={new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}
                locale={locale}
                initialCustomTenantId={(tenantRows ?? []).some((tenant) => tenant.id === requestedTenantId) ? requestedTenantId : null}
              />
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

export default function SubscriptionOffersPage(props: PageProps) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-background" aria-label="Loading" />}>
      <SubscriptionOffersContent {...props} />
    </Suspense>
  );
}
