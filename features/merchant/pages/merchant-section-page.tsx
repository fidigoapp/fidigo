import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MerchantShell } from "@/components/merchant-shell";
import { MerchantCustomers } from "@/features/customers/components/merchant-customers";
import { MerchantRewards } from "@/features/rewards/components/merchant-rewards";
import { MerchantSettings } from "@/features/settings/components/merchant-settings";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { MerchantDashboardData } from "@/features/dashboard/data/get-merchant-dashboard-data";

export type MerchantSection = "customers" | "rewards" | "history" | "program" | "settings" | "scanner";

export function MerchantSectionPage({ locale, data, section }: {
  locale: Locale;
  data: MerchantDashboardData | null;
  section: MerchantSection;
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
    <MerchantShell locale={locale} merchantName={data?.tenantName} accountName={data?.accountName}>
      {!data ? (
        <Card><CardHeader><CardTitle>{t.merchantDashboardUnavailable}</CardTitle><CardDescription>{t.merchantDashboardUnavailableDescription}</CardDescription></CardHeader></Card>
      ) : section === "customers" ? (
        <MerchantCustomers locale={locale} programType={data.programType} stampsTarget={data.stampsTarget} customers={data.customersList} rewards={data.rewardsList} showRewardCreation={false} />
      ) : section === "rewards" ? (
        <MerchantRewards locale={locale} programType={data.programType} rewards={data.rewardsList} />
      ) : section === "history" ? (
        <section className="space-y-5">
          <div><p className="text-sm font-medium text-primary">{t.activity}</p><h1 className="mt-1 font-heading text-2xl font-semibold">{title}</h1><p className="mt-1 text-sm text-secondary-text">{fr ? "Consultez les dernières opérations enregistrées sur vos cartes." : "تابع آخر العمليات المسجّلة على بطاقات الوفاء."}</p></div>
          <Card><CardContent className="p-0">
            {data.recentActivity.length === 0 ? <p className="p-8 text-center text-sm text-secondary-text">{t.noLoyaltyActivity}</p> : (
              <Table><TableHeader><TableRow><TableHead>{t.member}</TableHead><TableHead>{t.activity}</TableHead><TableHead>{t.date}</TableHead></TableRow></TableHeader><TableBody>
                {data.recentActivity.map(item => <TableRow key={item.id}><TableCell><p className="font-medium">{item.customerName}</p>{item.customerPhone ? <p dir="ltr" className="text-xs text-secondary-text">{item.customerPhone}</p> : null}</TableCell><TableCell><p className="font-medium">{item.action}</p><p className="text-xs text-secondary-text">{item.detail}</p></TableCell><TableCell className="whitespace-nowrap text-secondary-text">{item.date}</TableCell></TableRow>)}
              </TableBody></Table>
            )}
          </CardContent></Card>
        </section>
      ) : section === "program" ? (
        <section className="space-y-5">
          <div><p className="text-sm font-medium text-primary">{t.program}</p><h1 className="mt-1 font-heading text-2xl font-semibold">{title}</h1><p className="mt-1 text-sm text-secondary-text">{fr ? "Consultez la configuration de votre programme de fidélité." : "شوف إعدادات برنامج الوفاء متاعك."}</p></div>
          <Card><CardHeader><CardTitle>{data.programName ?? t.noActiveProgram}</CardTitle><CardDescription>{data.programDescription ?? (fr ? "Aucune description disponible." : "ما فماش وصف متوفر.")}</CardDescription></CardHeader><CardContent className="flex flex-wrap items-center gap-3"><Badge variant={data.programType ? "success" : "outline"}>{data.programType === "points" ? t.pointsProgram : data.programType === "stamps" ? t.stampsProgram : t.noActiveProgram}</Badge>{data.programType === "stamps" ? <Badge variant="outline">{data.stampsTarget} {fr ? "tampons requis" : "طوابع مطلوبة"}</Badge> : null}</CardContent></Card>
        </section>
      ) : section === "settings" ? (
        <MerchantSettings locale={locale} tenantName={data.tenantName} accountName={data.accountName} accountEmail={data.accountEmail} accountPhone={data.accountPhone} programName={data.programName} programType={data.programType} stampsTarget={data.stampsTarget} />
      ) : (
        <section className="space-y-5">
          <div><p className="text-sm font-medium text-primary">{t.merchantSpace}</p><h1 className="mt-1 font-heading text-2xl font-semibold">{title}</h1><p className="mt-1 text-sm text-secondary-text">{fr ? "Le lecteur QR par caméra sera activé dans cette page." : "قارئ QR بالكاميرا باش يتفعّل في الصفحة هاذي."}</p></div>
          <Card><CardHeader><CardTitle>{fr ? "Scanner les cartes clients" : "امسح بطاقات الحرفاء"}</CardTitle><CardDescription>{fr ? "La page est séparée et prête à accueillir le scanner. La lecture caméra n’est pas encore branchée." : "الصفحة مستقلة، أما الكاميرا مازالت موش مربوطة."}</CardDescription></CardHeader></Card>
        </section>
      )}
    </MerchantShell>
  );
}
