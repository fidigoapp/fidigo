import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MerchantCustomers } from "@/features/customers/components/merchant-customers";
import { MerchantHistory } from "@/features/transactions/components/merchant-history";
import { MerchantRewards } from "@/features/rewards/components/merchant-rewards";
import { MerchantSettings } from "@/features/settings/components/merchant-settings";
import { MerchantSettingsHub } from "@/features/settings/components/merchant-settings-hub";
import { MerchantQrScanner } from "@/features/transactions/components/merchant-qr-scanner";
import { MerchantPrimaryProgramSetup } from "@/features/loyalty-programs/components/merchant-primary-program-setup";
import type { Locale } from "@/lib/i18n/config";
import type { MerchantFeatureKey } from "@/features/subscriptions/types/merchant-features";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { MerchantCustomerPage, MerchantDashboardData, MerchantHistoryPage } from "@/features/dashboard/data/get-merchant-dashboard-data";

export type MerchantSection = "customers" | "rewards" | "history" | "program" | "settings" | "scanner";

export function MerchantSectionPage({ locale, data, section, features, customersPage, customerSearch, customerStatus, historyPage, historyFilters }: {
  locale: Locale;
  features: MerchantFeatureKey[];
  data: MerchantDashboardData | null;
  section: MerchantSection;
  customersPage: MerchantCustomerPage | null;
  customerSearch: string;
  customerStatus: string;
  historyPage: MerchantHistoryPage | null;
  historyFilters: { search: string; type: string; from: string; to: string };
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
  })[section];

  return (
    <>
      {!data ? (
        <Card><CardHeader><CardTitle>{t.merchantDashboardUnavailable}</CardTitle><CardDescription>{t.merchantDashboardUnavailableDescription}</CardDescription></CardHeader></Card>
      ) : section === "customers" ? (
        <MerchantCustomers locale={locale} programType={data.programType} stampsTarget={data.stampsTarget} customers={customersPage?.items ?? []} totalCustomers={customersPage?.total ?? 0} currentPage={customersPage?.page ?? 1} pageSize={customersPage?.pageSize ?? 10} initialSearch={customerSearch} initialStatus={customerStatus} canCreateCustomer={features.includes("manual_customer_add")} canUseScanner={features.includes("scanner") && (data.programType === "points" ? features.includes("program_points") : features.includes("program_stamps"))} canUseRewards={features.includes("rewards")} rewards={data.rewardsList.filter(reward => reward.isActive)} showRewardCreation={false} />
      ) : section === "rewards" ? (
        <MerchantRewards locale={locale} programType={data.programType} rewards={data.rewardsList} />
      ) : section === "history" ? (
        <section className="space-y-5">
          <div><p className="text-sm font-medium text-primary">{t.activity}</p><h1 className="mt-1 font-heading text-2xl font-semibold">{title}</h1><p className="mt-1 text-sm text-secondary-text">{fr ? "Recherchez une opération par client, type ou période." : "لوّج على عملية حسب الحريف أو النوع أو التاريخ."}</p></div>
          {historyPage ? <MerchantHistory locale={locale} pageData={historyPage} filters={historyFilters} /> : null}
        </section>
      ) : section === "program" ? (
        <MerchantPrimaryProgramSetup
          locale={locale}
          programName={data.programName}
          programType={data.programType}
          pointsPerTnd={data.pointsPerTnd}
          stampsTarget={data.stampsTarget}
          rewardDescription={data.programDescription}
        />
      ) : section === "settings" ? (
        <MerchantSettingsHub locale={locale} features={features} />
      ) : (
        <MerchantQrScanner locale={locale} />
      )}
    </>
  );
}
