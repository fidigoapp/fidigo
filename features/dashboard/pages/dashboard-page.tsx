import { ArrowDownRight, ArrowUpRight, Gift, UsersRound, Wallet } from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Locale } from "@/lib/i18n/config";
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
    <main dir={locale === "ar-TN" ? "rtl" : "ltr"} lang={locale} className="min-h-screen bg-background">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-card px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-xl bg-primary font-bold text-primary-foreground">f</span>
          <span className="font-heading text-xl font-bold text-primary">{t.appName}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-secondary-text">{t.language}</span>
          <LanguageSwitcher locale={locale} />
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-8">
        <div>
          <p className="mb-2 text-sm font-medium text-accent">{t.merchantSpace}</p>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground">{t.dashboard}</h1>
          <p className="mt-2 text-sm text-secondary-text">{t.dashboardDescription}</p>
        </div>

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
                <CardTitle className="text-2xl">{value}</CardTitle>
                <p className={`mt-3 flex items-center gap-1 text-xs font-medium ${positive ? "text-success" : "text-error"}`}>
                  {positive ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                  {change}
                </p>
              </CardContent>
            </Card>
          ))}
        </section>

        <Card>
          <CardHeader>
            <CardTitle>{t.program}</CardTitle>
            <CardDescription>{t.recentActivity}</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-secondary-text">{t.welcome}</p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
