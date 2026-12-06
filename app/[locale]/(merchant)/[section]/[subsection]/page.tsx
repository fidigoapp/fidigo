import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { MerchantPageLoading } from "@/components/merchant-page-loading";
import { MerchantSettings } from "@/features/settings/components/merchant-settings";
import { getMerchantDashboardData } from "@/features/dashboard/data/get-merchant-dashboard-data";
import { isLocale } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { getAdminWorkspaceContext } from "@/lib/auth/admin-workspace";
import { DEFAULT_MERCHANT_BRANDING, normalizeMerchantBranding } from "@/features/settings/types/merchant-branding";
import { getMerchantFeatureAccess, merchantHasFeature } from "@/features/subscriptions/data/get-merchant-feature-access";

type Props = { params: Promise<{ locale: string; section: string; subsection: string }> };
const tabs = ["business", "account", "customer-enrollment", "program"] as const;

async function SettingsDetailContent({ params }: Props) {
  const { locale, section, subsection } = await params;
  if (!isLocale(locale) || section !== "settings" || !tabs.includes(subsection as (typeof tabs)[number])) notFound();

  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/" + locale + "/login");

  // Keep the merchant settings available to a Super Admin only inside the
  // explicit, database-verified support workspace.
  const platformAdmin = await isPlatformAdmin();
  if (platformAdmin && !(await getAdminWorkspaceContext())) {
    redirect("/" + locale + "/super-admin");
  }

  const features = await getMerchantFeatureAccess();
  if (subsection === "customer-enrollment" && !(
    features.includes("branding")
    || features.includes("qr_enrollment")
    || (features.includes("branding") && features.includes("pwa_install"))
  )) notFound();
  if (subsection === "program" && !(await merchantHasFeature("program"))) notFound();

  const result = await getMerchantDashboardData(locale);
  if (result.status !== "ready") notFound();
  const merchant = result.data;
  if (subsection === "program") {
    const programFeature = merchant.programType === "points" ? "program_points" : "program_stamps";
    if (!(await merchantHasFeature(programFeature))) notFound();
  }
  const { data: brandingRow } = await supabase
    .from("merchant_branding_settings")
    .select("settings, logo_url")
    .eq("tenant_id", merchant.tenantId)
    .maybeSingle();
  const initialBrandingSettings = (features.includes("branding") || features.includes("qr_enrollment")) && brandingRow?.settings
    ? normalizeMerchantBranding(brandingRow.settings)
    : DEFAULT_MERCHANT_BRANDING;
  const initialLogoUrl = features.includes("branding") ? brandingRow?.logo_url ?? null : null;

  return <MerchantSettings locale={locale} tab={subsection as (typeof tabs)[number]} initialBrandingSettings={initialBrandingSettings} initialLogoUrl={initialLogoUrl} features={features} tenantName={merchant.tenantName} tenantSlug={merchant.tenantSlug} accountName={merchant.accountName} accountEmail={merchant.accountEmail} accountPhone={merchant.accountPhone} programName={merchant.programName} programType={merchant.programType} stampsTarget={merchant.stampsTarget} />;
}

export default function MerchantSettingsDetailRoute(props: Props) {
  return <Suspense fallback={<MerchantPageLoading />}><SettingsDetailContent {...props} /></Suspense>;
}
