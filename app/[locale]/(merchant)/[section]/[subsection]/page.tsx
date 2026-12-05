import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { MerchantPageLoading } from "@/components/merchant-page-loading";
import { MerchantSettings } from "@/features/settings/components/merchant-settings";
import { getMerchantDashboardData } from "@/features/dashboard/data/get-merchant-dashboard-data";
import { isLocale } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";

type Props = { params: Promise<{ locale: string; section: string; subsection: string }> };
const tabs = ["business", "account", "customer-enrollment", "program"] as const;

async function SettingsDetailContent({ params }: Props) {
  const { locale, section, subsection } = await params;
  if (!isLocale(locale) || section !== "settings" || !tabs.includes(subsection as (typeof tabs)[number])) notFound();

  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/" + locale + "/login");
  if (await isPlatformAdmin()) redirect("/" + locale + "/super-admin");

  const result = await getMerchantDashboardData(locale);
  if (result.status !== "ready") notFound();
  const merchant = result.data;

  return <MerchantSettings locale={locale} tab={subsection as (typeof tabs)[number]} tenantName={merchant.tenantName} tenantSlug={merchant.tenantSlug} accountName={merchant.accountName} accountEmail={merchant.accountEmail} accountPhone={merchant.accountPhone} programName={merchant.programName} programType={merchant.programType} stampsTarget={merchant.stampsTarget} />;
}

export default function MerchantSettingsDetailRoute(props: Props) {
  return <Suspense fallback={<MerchantPageLoading />}><SettingsDetailContent {...props} /></Suspense>;
}
