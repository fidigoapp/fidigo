import { ArrowDownRight, ArrowUpRight, Gift, UsersRound, Wallet } from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Locale } from "@/lib/i18n/config";
import { getDirection } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";

type DashboardPageProps = {
  locale: Locale;
};

export function DashboardPage({ locale }: DashboardPageProps) {
  const t = getDictionary(locale);
  const metrics = [
    { label: t.activeMembers, value: "1 284", change: "+12,8 %", icon: UsersRound, positive: true },
    { label: t.visitsThisMonth, value: "846", change: "+8,2 %", icon: ArrowUpRight, positive: true },
    { label: t.rewardsRedeemed, value: "124", change: "+4,6 %", icon: Gift, positive: true },
    { label: t.revenue, value: "4 260 TND", change: "-2,1 %", icon: Wallet, positive: false },
  ];

  return (
    <main dir={getDirection(locale)} lang={locale} className="min-h-screen bg-background">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-card px-5 py-4 sm:px-8">
        <a href={`/${locale}`} className="flex items-center gap-3" aria-label="Fidigo">
          <span className="grid size-9 place-items-center rounded-xl bg-primary font-bold text-primary-foreground">f</span>
          <span className="font-heading text-xl font-bold text-primary">{t.appName}</span>
        </a>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-secondary-text sm:inline">{t.language}</span>
          <LanguageSwitcher locale={locale} />
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-medium text-accent">{t.merchantSpace}</p>
            <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground">{t.dashboard}</h1>
            <p className="mt-2 text-sm text-secondary-text">{t.dashboardDescription}</p>
          </div>
          <a
            href="#customers"
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t.addCustomer}
          </a>
        </div>

        <nav aria-label={t.merchantSpace} className="flex flex-wrap gap-2">
          {[t.overview, t.customers, t.rewards, t.transactions, t.settings].map((item, index) => (
            <span
              key={item}
              aria-current={index === 0 ? "page" : undefined}
              className={index === 0
                ? "rounded-lg bg-primary-container px-3 py-2 text-sm font-medium text-primary"
                : "rounded-lg px-3 py-2 text-sm text-secondary-text"}
            >
              {item}
            </span>
          ))}
        </nav>

        <section aria-label={t.dashboard} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map(({ label, value, change, icon: Icon, positive }) => (
            <Card key={label}>
              <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
                <CardDescription>{label}</CardDescription>
                <span className="grid size-9 place-items-center rounded-lg bg-primary-container text-primary">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
              </CardHeader>
              <CardContent>
                <CardTitle dir="ltr" className="text-start text-2xl tabular-nums">{value}</CardTitle>
                <p className={`mt-3 flex items-center gap-1 text-xs font-medium ${positive ? "text-success" : "text-error"}`}>
                  {positive ? <ArrowUpRight aria-hidden="true" className="size-3.5" /> : <ArrowDownRight aria-hidden="true" className="size-3.5" />}
                  <span dir="ltr">{change}</span>
                </p>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader>
              <CardTitle>{t.recentActivity}</CardTitle>
              <CardDescription>{t.dashboardDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-3 rounded-lg bg-muted p-4">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-primary-container text-primary">
                    <UsersRound aria-hidden="true" className="size-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{t.membersRegistered}</p>
                    <p className="text-xs text-secondary-text">{t.welcome}</p>
                  </div>
                </div>
                <span dir="ltr" className="font-heading text-xl font-semibold">1 284</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t.program}</CardTitle>
              <CardDescription>{t.programStatus}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl bg-primary p-5 text-primary-foreground">
                <p className="text-sm text-white/75">{t.membersRegistered}</p>
                <p dir="ltr" className="mt-2 text-3xl font-semibold">1 284</p>
                <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full w-[72%] rounded-full bg-white" />
                </div>
                <p className="mt-2 text-xs text-white/75">72 % {t.monthlyGoal}</p>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">{t.stampProgram}</span>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">{t.active}</span>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </main>
  );
}
