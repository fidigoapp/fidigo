import { CreditCard, Gift, History, UsersRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MerchantShell } from "@/components/merchant-shell";
import { MerchantCustomers } from "@/features/customers/components/merchant-customers";
import { MerchantSettings } from "@/features/settings/components/merchant-settings";
import { PageHeader } from "@/components/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { MerchantDashboardData } from "../data/get-merchant-dashboard-data";

type DashboardPageProps = {
  locale: Locale;
  data: MerchantDashboardData | null;
};

export function DashboardPage({ locale, data }: DashboardPageProps) {
  const t = getDictionary(locale);

  const metrics = data
    ? [
        { label: t.totalCustomers, value: data.stats.customers, icon: UsersRound },
        { label: t.activeLoyaltyCards, value: data.stats.cards, icon: CreditCard },
        { label: t.activeRewards, value: data.stats.rewards, icon: Gift },
        { label: t.rewardsUsed, value: data.stats.redemptions, icon: History },
      ]
    : [];

  return (
    <MerchantShell locale={locale} merchantName={data?.tenantName} accountName={data?.accountName}>
      <div className="space-y-7" id="overview">
        <PageHeader
          description={data ? t.dashboardDescription : t.merchantDashboardUnavailableDescription}
          eyebrow={t.activity}
          title={data?.tenantName ?? t.dashboard}
        />

        {!data ? (
          <Card>
            <CardHeader>
              <CardTitle>{t.merchantDashboardUnavailable}</CardTitle>
              <CardDescription>{t.merchantDashboardUnavailableDescription}</CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <>
            <section aria-label={t.keyMetrics} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {metrics.map(({ label, value, icon: Icon }) => (
                <Card className="min-w-0" key={label}>
                  <CardHeader className="flex-row items-start justify-between gap-2 space-y-0 pb-2">
                    <CardDescription>{label}</CardDescription>
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-container text-primary">
                      <Icon aria-hidden="true" className="size-[18px]" />
                    </span>
                  </CardHeader>
                  <CardContent>
                    <p dir="ltr" className="font-heading text-3xl font-semibold tracking-tight">
                      {value.toLocaleString(locale === "fr" ? "fr-TN" : "ar-TN")}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </section>

            <MerchantCustomers
              locale={locale}
              programType={data.programType}
              stampsTarget={data.stampsTarget}
              customers={data.customersList}
              rewards={data.rewardsList}
            />

            <section id="rewards" className="scroll-mt-24 space-y-4">
              <div>
                <p className="text-sm font-medium text-primary">{t.rewards}</p>
                <h2 className="mt-1 font-heading text-xl font-semibold">{locale === "fr" ? "Récompenses disponibles" : "المكافآت المتاحة"}</h2>
                <p className="mt-1 text-sm text-secondary-text">{locale === "fr" ? "Les avantages proposés à vos clients dans le programme actif." : "المكافآت المتوفرة للحرفاء في البرنامج النشيط."}</p>
              </div>
              {data.rewardsList.length === 0 ? (
                <Card><CardContent className="py-8 text-center text-sm text-secondary-text">{locale === "fr" ? "Aucune récompense pour le moment. Ajoutez-en depuis la section Clients." : "ما فماش مكافآت توّة. زيد مكافأة من قسم الحرفاء."}</CardContent></Card>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {data.rewardsList.map((reward) => (
                    <Card key={reward.id} className="shadow-sm">
                      <CardContent className="flex items-start gap-3 p-4">
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-container text-primary"><Gift aria-hidden="true" className="size-5" /></span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{reward.name}</p>
                          {reward.description ? <p className="mt-1 text-sm text-secondary-text">{reward.description}</p> : null}
                          <Badge className="mt-3" variant="outline">
                            {data.programType === "points" ? reward.pointsCost + " " + (locale === "fr" ? "points" : "نقاط") : reward.stampsCost + " " + (locale === "fr" ? "tampons" : "طوابع")}
                          </Badge>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </section>

            <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
              <Card id="members">
                <CardHeader>
                  <CardTitle>{t.recentActivity}</CardTitle>
                  <CardDescription>{t.realRecentActivityDescription}</CardDescription>
                </CardHeader>
                <CardContent className="px-0 pb-0">
                  {data.recentActivity.length === 0 ? (
                    <p className="px-6 pb-6 text-sm text-secondary-text">{t.noLoyaltyActivity}</p>
                  ) : (
                    <Table id="transactions">
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>{t.member}</TableHead>
                          <TableHead>{t.activity}</TableHead>
                          <TableHead className="hidden sm:table-cell">{t.date}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.recentActivity.map((item) => (
                          <TableRow key={item.id}>
                            <TableCell>
                              <div className="min-w-32">
                                <p className="font-medium">{item.customerName}</p>
                                {item.customerPhone ? (
                                  <p dir="ltr" className="mt-1 text-start font-mono text-[11px] text-secondary-text">
                                    {item.customerPhone}
                                  </p>
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell>
                              <p className="font-medium">{item.action}</p>
                              <p className="mt-1 text-xs text-secondary-text">{item.detail}</p>
                            </TableCell>
                            <TableCell className="hidden whitespace-nowrap text-secondary-text sm:table-cell">
                              {item.date}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>

              <Card id="program" className="scroll-mt-24 shadow-sm">
                <CardHeader>
                  <CardTitle>{t.program}</CardTitle>
                  <CardDescription>{t.programPreview}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-xl bg-primary p-5 text-primary-foreground">
                    <p className="text-sm text-white/75">{t.merchantSpace}</p>
                    <p className="mt-2 text-xl font-semibold">{data.tenantName}</p>
                    {data.programName ? <p className="mt-2 text-sm text-white/80">{data.programName}</p> : null}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">{t.programType}</p>
                      <p className="mt-1 text-xs text-secondary-text">
                        {data.programType === "points" ? t.pointsProgram : data.programType === "stamps" ? t.stampsProgram : t.noActiveProgram}
                      </p>
                    </div>
                    {data.programType ? <Badge variant="success">{t.active}</Badge> : <Badge variant="outline">{t.noActiveProgram}</Badge>}
                  </div>
                  {data.programDescription ? (
                    <p className="text-sm text-secondary-text">{data.programDescription}</p>
                  ) : null}
                </CardContent>
              </Card>
            </section>

            <MerchantSettings
              locale={locale}
              tenantName={data.tenantName}
              accountName={data.accountName}
              accountEmail={data.accountEmail}
              accountPhone={data.accountPhone}
              programName={data.programName}
              programType={data.programType}
              stampsTarget={data.stampsTarget}
            />
          </>
        )}
      </div>
    </MerchantShell>
  );
}
