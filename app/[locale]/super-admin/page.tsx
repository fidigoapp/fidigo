import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { isLocale, locales } from "@/lib/i18n/config";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { getAdminDictionary } from "@/lib/i18n/admin-dictionaries";
import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { MerchantsManagement, type AdminMerchant } from "@/features/super-admin/components/merchants-management";

type SuperAdminPageProps = {
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

async function SuperAdminContent({ params }: SuperAdminPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  // Supabase auth/session data is request-specific; keep this page out of prerendering.
  await connection();

  if (!(await isPlatformAdmin())) redirect(`/${locale}/super-admin/login`);

  const supabase = await createClient();
  const [
    { data: tenants, error: tenantsError },
    { data: memberships, error: membershipsError },
    { data: programs, error: programsError },
    { data: customerRows, error: customersError },
    { count: transactionCount, error: transactionsError },
    { count: redemptionCount, error: redemptionsError },
    { count: activeProgramCount, error: activeProgramsError },
    { data: subscriptionRows, error: subscriptionsError },
    { data: offerRows, error: offersError },
  ] = await Promise.all([
    supabase.from("tenants").select("id,name,slug,status,created_at").order("created_at", { ascending: false }),
    supabase.from("tenant_members").select("tenant_id,user_id,role,status").eq("role", "owner"),
    supabase.from("loyalty_programs").select("tenant_id,name,program_type,is_active"),
    supabase.from("customers").select("tenant_id"),
    supabase.from("loyalty_transactions").select("id", { count: "exact", head: true }),
    supabase.from("loyalty_transactions").select("id", { count: "exact", head: true }).eq("transaction_type", "redeem"),
    supabase.from("loyalty_programs").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("tenant_subscriptions").select("tenant_id,offer_id,billing_interval,status"),
    supabase.from("subscription_offers").select("id,name,offer_type,tenant_id,is_active").eq("is_active", true).eq("is_system", false),
  ]);

  const queryError = tenantsError || membershipsError || programsError || customersError || transactionsError || redemptionsError || activeProgramsError || subscriptionsError || offersError;
  const subscriptionsByTenant = new Map((subscriptionRows ?? []).map((row) => [row.tenant_id, row]));
  const offersById = new Map((offerRows ?? []).map((offer) => [offer.id, offer]));
  let profilesById = new Map<string, string>();
  const ownerIds = [...new Set((memberships ?? []).map((member) => member.user_id))];
  if (ownerIds.length > 0) {
    const { data: profiles } = await supabase.from("profiles").select("id,display_name").in("id", ownerIds);
    profilesById = new Map((profiles ?? []).map((profile) => [profile.id, profile.display_name?.trim() || "—"]));
  }

  const merchants: AdminMerchant[] = (tenants ?? []).map((tenant) => {
    const owner = (memberships ?? []).find((member) => member.tenant_id === tenant.id);
    const program = (programs ?? []).find((item) => item.tenant_id === tenant.id);
    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status,
      createdAt: tenant.created_at,
      ownerName: owner ? profilesById.get(owner.user_id) ?? "—" : "—",
      ownerStatus: owner?.status ?? "—",
      programName: program?.name ?? "—",
      programType: program?.program_type ?? null,
      programActive: program?.is_active ?? false,
      customerCount: (customerRows ?? []).filter((row) => row.tenant_id === tenant.id).length,
      subscriptionOfferId: subscriptionsByTenant.get(tenant.id)?.offer_id ?? "",
      subscriptionOfferName: offersById.get(subscriptionsByTenant.get(tenant.id)?.offer_id ?? "")?.name ?? null,
      billingInterval: subscriptionsByTenant.get(tenant.id)?.billing_interval ?? "monthly",
      subscriptionStatus: subscriptionsByTenant.get(tenant.id)?.status ?? "suspended",
    };
  });

  const platformStats = {
    totalCustomers: customerRows?.length ?? 0,
    totalTransactions: transactionCount ?? 0,
    totalRedemptions: redemptionCount ?? 0,
    activePrograms: activeProgramCount ?? 0,
  };

  const t = getAdminDictionary(locale);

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
            <div className="rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white">{t.merchantsNav}</div>
            <Link href={`/${locale}/super-admin/offers`} className="block rounded-lg px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10">{locale === "ar-TN" ? "إدارة العروض" : "Gestion des offres"}</Link>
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
            {queryError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                {t.merchantLoadError}
              </div>
            ) : (
              <MerchantsManagement
                merchants={merchants}
                locale={locale}
                platformStats={platformStats}
                assignableOffers={(offerRows ?? []).filter((offer) => offer.offer_type === "standard").map((offer) => ({ id: offer.id, name: offer.name, offerType: "standard" as const, tenantId: null }))}
                customOffers={(offerRows ?? []).filter((offer) => offer.offer_type === "custom").map((offer) => ({ id: offer.id, name: offer.name, offerType: "custom" as const, tenantId: offer.tenant_id }))}
                defaultStartDate={new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}
              />
            )}
          </div>
        </section>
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
