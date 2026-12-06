import { CreditCard, Gift, History, UsersRound, Settings2 } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import type { MerchantFeatureKey } from "@/features/subscriptions/types/merchant-features";

type DashboardPageProps = {
  locale: Locale;
  data: MerchantDashboardData | null;
  features: MerchantFeatureKey[];
};

export function DashboardPage({ locale, data, features }: DashboardPageProps) {
  const t = getDictionary(locale);

  const metrics = data
    ? [
        ...(features.includes("customers") ? [{ label: t.totalCustomers, value: data.stats.customers, icon: UsersRound }] : []),
        ...(features.includes("customers") || features.includes("scanner") ? [{ label: t.activeLoyaltyCards, value: data.stats.cards, icon: CreditCard }] : []),
        ...(features.includes("rewards") ? [{ label: t.activeRewards, value: data.stats.rewards, icon: Gift }] : []),
        ...(features.includes("rewards") || features.includes("history") ? [{ label: t.rewardsUsed, value: data.stats.redemptions, icon: History }] : []),
      ]
    : [];

  return (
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

            <section className="grid gap-4 md:grid-cols-2" aria-label={locale === "fr" ? "Utilisation de votre offre" : "استهلاك العرض"}>
              <UsageLimitCard
                label={locale === "fr" ? "Programmes de fidélité" : "برامج الوفاء"}
                used={data.usage.programs}
                limit={data.usage.maxPrograms}
                locale={locale}
              />
              <UsageLimitCard
                label={locale === "fr" ? "Clients inscrits" : "الحرفاء المسجلين"}
                used={data.usage.customers}
                limit={data.usage.maxCustomers}
                locale={locale}
              />
            </section>

            {!data.programSetupCompleted ? (
              <Card className="border-primary/20 bg-primary/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><Settings2 className="size-5 text-primary" />{locale === "fr" ? "Bienvenue sur Fidigo : configurez votre programme" : "مرحبا بيك في Fidigo: حضّر برنامج الوفاء متاعك"}</CardTitle>
                  <CardDescription>{locale === "fr" ? "Avant d'inscrire vos premiers clients, choisissez votre mode de fidélité, donnez un nom à votre programme et définissez votre récompense." : "قبل ما تسجل أول حرفاءك، اختار طريقة الوفاء واسم البرنامج والمكافأة."}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Link href={`/${locale}/program`} className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90">
                    {locale === "fr" ? "Configurer mon programme" : "إعداد برنامج الوفاء"}
                  </Link>
                </CardContent>
              </Card>
            ) : null}

            {features.includes("history") ? <section className="grid gap-4">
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

            </section> : null}


          </>
        )}
      </div>
  );
}


function UsageLimitCard({ label, used, limit, locale }: { label: string; used: number; limit: number | null; locale: Locale }) {
  const numberLocale = locale === "fr" ? "fr-TN" : "ar-TN";
  const percentage = limit === null ? null : Math.min(100, Math.round((used / Math.max(limit, 1)) * 100));
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">
          {used.toLocaleString(numberLocale)} / {limit === null ? (locale === "fr" ? "Illimité" : "غير محدود") : limit.toLocaleString(numberLocale)}
        </CardTitle>
      </CardHeader>
      {percentage !== null ? (
        <CardContent>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percentage}%` }} />
          </div>
          <p className="mt-2 text-xs text-secondary-text">{percentage}% {locale === "fr" ? "utilisé" : "مستعمل"}</p>
        </CardContent>
      ) : null}
    </Card>
  );
}
