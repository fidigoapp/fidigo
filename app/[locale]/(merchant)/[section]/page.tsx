import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { MerchantPageLoading } from "@/components/merchant-page-loading";
import { MerchantSectionPage, type MerchantSection } from "@/features/merchant/pages/merchant-section-page";
import { getMerchantDashboardData } from "@/features/dashboard/data/get-merchant-dashboard-data";
import { isLocale } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";

type Props = { params: Promise<{ locale: string; section: string }> };
const sections: MerchantSection[] = ["customers", "rewards", "history", "program", "settings", "scanner"];

async function SectionContent({ params }: Props) {
  const { locale, section } = await params;
  if (!isLocale(locale) || !sections.includes(section as MerchantSection)) notFound();

  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/" + locale + "/login");
  if (await isPlatformAdmin()) redirect("/" + locale + "/super-admin");

  const result = await getMerchantDashboardData(locale);
  return <MerchantSectionPage locale={locale} section={section as MerchantSection} data={result.status === "ready" ? result.data : null} />;
}

export default function MerchantSectionRoute(props: Props) {
  return (
    <Suspense fallback={<MerchantPageLoading />}>
      <SectionContent {...props} />
    </Suspense>
  );
}
