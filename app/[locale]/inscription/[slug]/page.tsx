import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isLocale } from "@/lib/i18n/config";
import { normalizeMerchantBranding } from "@/features/settings/types/merchant-branding";
import { PublicEnrollmentForm } from "@/features/customer-portal/components/public-enrollment-form";

type Props = { params: Promise<{ locale: string; slug: string }> };

export default async function PublicEnrollmentPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  await connection();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_get_enrollment_config", { p_slug: slug });
  if (error || !data || typeof data !== "object") notFound();

  const config = data as {
    tenantName: string; tenantSlug: string;
    programs: { id: string; name: string; programType: "points" | "stamps"; pointsPerTnd: number; stampsTarget: number; description: string | null; versionNumber: number; rewards: { name: string; description: string | null; pointsCost: number | null; stampsCost: number | null }[] }[];
    logoUrl: string | null; settings: unknown;
  };
  return <PublicEnrollmentForm locale={locale} slug={config.tenantSlug} tenantName={config.tenantName} programs={config.programs} logoUrl={config.logoUrl} settings={normalizeMerchantBranding(config.settings)} />;
}
