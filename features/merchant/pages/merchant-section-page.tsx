import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MerchantCustomers } from "@/features/customers/components/merchant-customers";
import { MerchantHistory } from "@/features/transactions/components/merchant-history";
import { MerchantRewards } from "@/features/rewards/components/merchant-rewards";
import { MerchantSettings } from "@/features/settings/components/merchant-settings";
import { MerchantSettingsHub } from "@/features/settings/components/merchant-settings-hub";
import { MerchantQrScanner } from "@/features/transactions/components/merchant-qr-scanner";
import { MerchantLoyaltyPrograms } from "@/features/loyalty-programs/components/merchant-loyalty-programs";
import { MerchantMarketingCampaigns } from "@/features/marketing/components/merchant-marketing-campaigns";
import type { Locale } from "@/lib/i18n/config";
import type { MerchantFeatureKey } from "@/features/subscriptions/types/merchant-features";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { MerchantCustomerPage, MerchantDashboardData, MerchantHistoryPage } from "@/features/dashboard/data/get-merchant-dashboard-data";

export type MerchantSection = "customers" | "rewards" | "history" | "program" | "settings" | "scanner" | "campaigns";

export function MerchantSectionPage({ locale, data, section, features, customersPage, customerSearch, customerStatus, historyPage, historyFilters, campaigns, marketingStats, campaignCustomers, campaignSegments }: {
  locale: Locale;
  features: MerchantFeatureKey[];
  data: MerchantDashboardData | null;
  section: MerchantSection;
  customersPage: MerchantCustomerPage | null;
  customerSearch: string;
  customerStatus: string;
  historyPage: MerchantHistoryPage | null;
  historyFilters: { search: string; type: string; from: string; to: string };
  campaigns?: Parameters<typeof MerchantMarketingCampaigns>[0]["campaigns"];
  marketingStats?: { active_subscriptions: number; total_campaigns: number; total_delivered: number } | null;
  campaignCustomers?: { id: string; full_name: string; phone: string; birth_date: string | null }[];
  campaignSegments?: { id: string; name: string; audience_filter: Record<string, unknown>; created_at: string }[];
}) {
  const t = getDictionary(locale);
  const fr = locale === "fr";
  const title = ({
    customers: t.customers,
    rewards: t.rewards,
    history: t.transactions,
    program: t.program,
    settings: t.settings,
    scanner: fr ? "Scanner QR" : "مسح QR",
    campaigns: fr ? "Campagnes marketing" : "الحملات التسويقية",
  })[section];

  return (
    <>
      {!data ? (
        <Card><CardHeader><CardTitle>{t.merchantDashboardUnavailable}</CardTitle><CardDescription>{t.merchantDashboardUnavailableDescription}</CardDescription></CardHeader></Card>
      ) : section === "customers" ? (
        <MerchantCustomers locale={locale} programOptions={data.programs.filter(program => program.isActive && program.lifecycleStatus === "active" && program.acceptsNewMembers && features.includes(program.programType === "points" ? "program_points" : "program_stamps")).map(program => ({ id: program.id, name: program.name, programType: program.programType, pointsPerTnd: program.pointsPerTnd, stampsTarget: program.stampsTarget, description: program.rewardDescription, rewards: program.rewards }))} programType={data.programType} stampsTarget={data.stampsTarget} customers={customersPage?.items ?? []} totalCustomers={customersPage?.total ?? 0} currentPage={customersPage?.page ?? 1} pageSize={customersPage?.pageSize ?? 10} initialSearch={customerSearch} initialStatus={customerStatus} canCreateCustomer={features.includes("manual_customer_add")} canUseScanner={features.includes("scanner") && (data.programType === "points" ? features.includes("program_points") : features.includes("program_stamps"))} canUseRewards={features.includes("rewards")} rewards={data.rewardsList.filter(reward => reward.isActive)} showRewardCreation={false} />
      ) : section === "rewards" ? (
        <MerchantRewards locale={locale} programType={data.programType} rewards={data.rewardsList} />
      ) : section === "history" ? (
        <section className="space-y-5">
          <div><p className="text-sm font-medium text-primary">{t.activity}</p><h1 className="mt-1 font-heading text-2xl font-semibold">{title}</h1><p className="mt-1 text-sm text-secondary-text">{fr ? "Recherchez une opération par client, type ou période." : "لوّج على عملية حسب الحريف أو النوع أو التاريخ."}</p></div>
          {historyPage ? <MerchantHistory locale={locale} pageData={historyPage} filters={historyFilters} /> : null}
        </section>
      ) : section === "program" ? (
        <MerchantLoyaltyPrograms
          locale={locale}
          programs={data.programs}
          used={data.usage.programs}
          limit={data.usage.maxPrograms}
        />
      ) : section === "campaigns" ? (
        <MerchantMarketingCampaigns locale={locale} campaigns={campaigns ?? []} stats={marketingStats ?? null} programs={data.programs.map(program => ({ id: program.id, name: program.name, programType: program.programType }))} customers={campaignCustomers ?? []} segments={campaignSegments ?? []} />
      ) : section === "settings" ? (
        <MerchantSettingsHub locale={locale} features={features} />
      ) : (
        <MerchantQrScanner locale={locale} />
      )}
    </>
  );
}
