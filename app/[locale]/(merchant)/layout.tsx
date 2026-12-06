import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { MerchantShell } from "@/components/merchant-shell";
import { getMerchantDashboardData } from "@/features/dashboard/data/get-merchant-dashboard-data";
import { isLocale } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { getMerchantFeatureAccess } from "@/features/subscriptions/data/get-merchant-feature-access";
import { getAdminWorkspaceContext } from "@/lib/auth/admin-workspace";

type Props = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

function MerchantLayoutFallback() {
  return (
    <div className="min-h-screen bg-background" role="status" aria-live="polite" aria-label="Chargement de votre espace commerçant">
      <div className="fixed inset-y-0 start-0 hidden w-64 border-e border-border bg-card p-5 md:block">
        <div className="h-9 w-36 animate-pulse rounded-lg bg-muted" />
        <div className="mt-10 space-y-3">
          {Array.from({ length: 7 }).map((_, index) => (
            <div key={index} className="h-10 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      </div>
      <div className="md:ps-64">
        <div className="flex h-16 items-center justify-between border-b border-border bg-card px-6">
          <div className="h-4 w-40 animate-pulse rounded bg-muted" />
          <div className="h-9 w-28 animate-pulse rounded-lg bg-muted" />
        </div>
        <main className="mx-auto max-w-[1280px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <div className="h-8 w-56 animate-pulse rounded bg-muted" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-28 animate-pulse rounded-xl border border-border bg-card" />
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-xl border border-border bg-card" />
        </main>
      </div>
      <span className="sr-only">Chargement en cours…</span>
    </div>
  );
}

async function MerchantLayoutContent({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  // Session and tenant data are request-time data. Keep them behind Suspense
  // so Next.js can prerender the shell fallback without blocking navigation.
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/" + locale + "/login");
  const platformAdmin = await isPlatformAdmin();
  const adminWorkspace = platformAdmin ? await getAdminWorkspaceContext() : null;
  if (platformAdmin && !adminWorkspace) redirect("/" + locale + "/super-admin");

  const result = await getMerchantDashboardData(locale);
  const merchant = result.status === "ready" ? result.data : null;
  const features = await getMerchantFeatureAccess();
  if (!platformAdmin && !features.includes("dashboard")) redirect(`/${locale}/abonnement-requis`);
  const enrollmentSetup = features.includes("qr_enrollment") && merchant
    ? await Promise.all([
        supabase.from("merchant_branding_settings").select("settings").eq("tenant_id", merchant.tenantId).maybeSingle(),
        supabase.from("tenants").select("status").eq("id", merchant.tenantId).maybeSingle(),
      ])
    : null;
  const enrollmentEnabled = Boolean(
    enrollmentSetup
    && enrollmentSetup[0].data?.settings
    && (enrollmentSetup[0].data.settings as { enrollmentEnabled?: unknown }).enrollmentEnabled === true
    && enrollmentSetup[1].data?.status === "active"
    && merchant?.programs.some((program) => {
      const typeFeature = program.programType === "points" ? "program_points" : "program_stamps";
      return program.isActive && program.lifecycleStatus === "active" && program.acceptsNewMembers && features.includes(typeFeature);
    }),
  );
  const adminMerchantsResult = platformAdmin
    ? await supabase.from("tenants").select("id,name").eq("status", "active").order("name", { ascending: true })
    : null;

  return (
    <MerchantShell
      locale={locale}
      merchantName={merchant?.tenantName}
      tenantSlug={merchant?.tenantSlug}
      accountName={merchant?.accountName}
      features={features}
      enrollmentEnabled={enrollmentEnabled}
      adminWorkspace={adminWorkspace ? {
        activeTenantId: adminWorkspace.tenantId,
        merchants: adminMerchantsResult?.data ?? [{ id: adminWorkspace.tenantId, name: adminWorkspace.tenantName }],
      } : null}
    >
      {children}
    </MerchantShell>
  );
}

export default function MerchantLayout(props: Props) {
  return (
    <Suspense fallback={<MerchantLayoutFallback />}>
      <MerchantLayoutContent {...props} />
    </Suspense>
  );
}
