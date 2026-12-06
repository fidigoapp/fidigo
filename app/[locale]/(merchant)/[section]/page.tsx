import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { MerchantPageLoading } from "@/components/merchant-page-loading";
import { MerchantSectionPage, type MerchantSection } from "@/features/merchant/pages/merchant-section-page";
import {
  getMerchantDashboardData,
  getMerchantCustomersPage,
  getMerchantHistoryPage,
} from "@/features/dashboard/data/get-merchant-dashboard-data";
import { isLocale } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { getAdminWorkspaceContext } from "@/lib/auth/admin-workspace";
import { getMerchantFeatureAccess } from "@/features/subscriptions/data/get-merchant-feature-access";
import type { MerchantFeatureKey } from "@/features/subscriptions/types/merchant-features";

type SearchParams = Record<string, string | string[] | undefined>;
type Props = {
  params: Promise<{ locale: string; section: string }>;
  searchParams: Promise<SearchParams>;
};
const sections: MerchantSection[] = ["customers", "rewards", "history", "program", "settings", "scanner", "campaigns"];

function valueOf(params: SearchParams, key: string) {
  const value = params[key];
  return typeof value === "string" ? value : "";
}

function pageOf(value: string) {
  const page = Number.parseInt(value, 10);
  return Number.isFinite(page) && page > 0 ? Math.min(page, 100000) : 1;
}

async function SectionContent({ params, searchParams }: Props) {
  const [{ locale, section }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale) || !sections.includes(section as MerchantSection)) notFound();

  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/" + locale + "/login");

  // A platform admin may browse merchant routes only while an explicit,
  // database-verified workspace session is active. Do not redirect an active
  // support session back to the Super Admin dashboard on every section route.
  const platformAdmin = await isPlatformAdmin();
  if (platformAdmin && !(await getAdminWorkspaceContext())) {
    redirect("/" + locale + "/super-admin");
  }

  const features = await getMerchantFeatureAccess();
  const requiredFeature: Partial<Record<MerchantSection, MerchantFeatureKey>> = {
    customers: "customers",
    rewards: "rewards",
    history: "history",
    program: "program",
    scanner: "scanner",
    campaigns: "marketing_campaigns",
  };
  const sectionFeature = requiredFeature[section as MerchantSection];
  if (sectionFeature && !features.includes(sectionFeature)) notFound();

  const [result, customersPage, historyPage, campaignsResult, marketingStatsResult, campaignCustomersResult, campaignSegmentsResult] = await Promise.all([
    getMerchantDashboardData(locale),
    section === "customers"
      ? getMerchantCustomersPage(pageOf(valueOf(query, "clientPage")), valueOf(query, "clientSearch"), valueOf(query, "clientStatus") || "all")
      : Promise.resolve(null),
    section === "history"
      ? getMerchantHistoryPage(pageOf(valueOf(query, "historyPage")), {
          search: valueOf(query, "historySearch"),
          type: valueOf(query, "historyType"),
          from: valueOf(query, "historyFrom"),
          to: valueOf(query, "historyTo"),
        }, locale)
      : Promise.resolve(null),
    section === "campaigns"
      ? supabase.rpc("merchant_list_marketing_campaigns")
      : Promise.resolve({ data: [], error: null }),
    section === "campaigns"
      ? supabase.rpc("merchant_get_marketing_stats").maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    section === "campaigns"
      ? supabase.from("customers").select("id, full_name, phone, birth_date").order("full_name", { ascending: true }).limit(500)
      : Promise.resolve({ data: [], error: null }),
    section === "campaigns"
      ? supabase.rpc("merchant_list_marketing_segments")
      : Promise.resolve({ data: [], error: null }),
  ]);

  if ((section === "program" || section === "scanner") && result.status === "ready") {
    const programFeature = result.data.programType === "points" ? "program_points" : "program_stamps";
    if (!features.includes(programFeature)) notFound();
  }

  const marketingStats = marketingStatsResult.data as {
    active_subscriptions: number;
    total_campaigns: number;
    total_delivered: number;
  } | null;

  return (
    <MerchantSectionPage
      locale={locale}
      features={features}
      section={section as MerchantSection}
      data={result.status === "ready" ? result.data : null}
      customersPage={customersPage}
      customerSearch={valueOf(query, "clientSearch")}
      customerStatus={valueOf(query, "clientStatus") || "all"}
      historyPage={historyPage}
      campaigns={(campaignsResult.data ?? []) as Parameters<typeof MerchantSectionPage>[0]["campaigns"]}
      marketingStats={marketingStats}
      campaignCustomers={(campaignCustomersResult.data ?? []) as Parameters<typeof MerchantSectionPage>[0]["campaignCustomers"]}
      campaignSegments={(campaignSegmentsResult.data ?? []) as Parameters<typeof MerchantSectionPage>[0]["campaignSegments"]}
      historyFilters={{
        search: valueOf(query, "historySearch"),
        type: valueOf(query, "historyType"),
        from: valueOf(query, "historyFrom"),
        to: valueOf(query, "historyTo"),
      }}
    />
  );
}

export default function MerchantSectionRoute(props: Props) {
  return (
    <Suspense fallback={<MerchantPageLoading />}>
      <SectionContent {...props} />
    </Suspense>
  );
}
