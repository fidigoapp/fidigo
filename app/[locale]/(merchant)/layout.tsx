import type { ReactNode } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { MerchantShell } from "@/components/merchant-shell";
import { getMerchantDashboardData } from "@/features/dashboard/data/get-merchant-dashboard-data";
import { isLocale } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";

type Props = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

export default async function MerchantLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/" + locale + "/login");
  if (await isPlatformAdmin()) redirect("/" + locale + "/super-admin");

  const result = await getMerchantDashboardData(locale);
  const merchant = result.status === "ready" ? result.data : null;

  return (
    <MerchantShell locale={locale} merchantName={merchant?.tenantName} accountName={merchant?.accountName}>
      {children}
    </MerchantShell>
  );
}
