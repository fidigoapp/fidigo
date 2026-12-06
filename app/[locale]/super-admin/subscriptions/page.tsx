import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { isLocale, locales } from "@/lib/i18n/config";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { getAdminDictionary } from "@/lib/i18n/admin-dictionaries";
import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { SubscriptionBillingManagement } from "@/features/super-admin/components/subscription-billing-management";
import { CommercialOperationLog } from "@/features/super-admin/components/commercial-operation-log";
import { BillingWorkspace } from "@/features/super-admin/components/billing-workspace";

type PageProps = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

async function SubscriptionBillingContent({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await connection();
  if (!(await isPlatformAdmin())) redirect(`/${locale}/super-admin/login`);

  const supabase = await createClient();
  const [
    { data: tenantRows, error: tenantsError },
    { data: subscriptionRows, error: subscriptionsError },
    { data: offerRows, error: offersError },
    { data: invoiceRows, error: invoicesError },
    { data: paymentRows, error: paymentsError },
    { data: operationLogRows, error: operationLogsError },
    { data: generationRunRows, error: generationRunsError },
  ] = await Promise.all([
    supabase.from("tenants").select("id,name,status,phone").order("name", { ascending: true }),
    supabase.from("tenant_subscriptions").select("tenant_id,offer_id,billing_interval,status,starts_on,contract_offer_name,contract_amount,contract_discount_percent,billing_anchor_day"),
    supabase.from("subscription_offers").select("id,name,monthly_price,annual_price,monthly_discount_percent,annual_discount_percent"),
    supabase.from("subscription_invoices").select("id,tenant_id,offer_name,billing_interval,period_start,period_end,due_date,subtotal,discount_percent,total_amount,status,generation_source").order("created_at", { ascending: false }),
    supabase.from("subscription_payments").select("id,invoice_id,amount,payment_method,reference,note,received_at,status,void_reason,voided_at,voided_by").order("received_at", { ascending: false }),
    supabase.from("commercial_operation_logs").select("id,tenant_id,actor_user_id,action,outcome,entity_type,entity_id,reason_code,message,details,created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("commercial_invoice_generation_runs").select("id,status,started_at,finished_at,merchants_checked,invoices_created,merchants_failed,summary").order("started_at", { ascending: false }).limit(10),
  ]);

  const error = tenantsError || subscriptionsError || offersError || invoicesError || paymentsError || operationLogsError || generationRunsError;
  const offersById = new Map((offerRows ?? []).map((offer) => [offer.id, offer]));
  const subscriptionsByTenant = new Map((subscriptionRows ?? []).map((subscription) => [subscription.tenant_id, subscription]));
  const paymentsByInvoice = new Map<string, NonNullable<typeof paymentRows>>();
  for (const payment of paymentRows ?? []) {
    const current = paymentsByInvoice.get(payment.invoice_id) ?? [];
    current.push(payment);
    paymentsByInvoice.set(payment.invoice_id, current);
  }
  const invoicesByTenant = new Map<string, NonNullable<typeof invoiceRows>>();
  for (const invoice of invoiceRows ?? []) {
    const current = invoicesByTenant.get(invoice.tenant_id) ?? [];
    current.push(invoice);
    invoicesByTenant.set(invoice.tenant_id, current);
  }

  const merchants = (tenantRows ?? []).map((tenant) => {
    const subscription = subscriptionsByTenant.get(tenant.id);
    const invoices = invoicesByTenant.get(tenant.id) ?? [];
    return {
      id: tenant.id,
      name: tenant.name,
      phone: tenant.phone ?? null,
      merchant_status: tenant.status,
      offer_name: subscription ? subscription.contract_offer_name ?? offersById.get(subscription.offer_id)?.name ?? null : null,
      offer_monthly_price: subscription ? Number(offersById.get(subscription.offer_id)?.monthly_price ?? 0) : null,
      offer_annual_price: subscription ? Number(offersById.get(subscription.offer_id)?.annual_price ?? 0) : null,
      monthly_discount_percent: subscription ? Number(offersById.get(subscription.offer_id)?.monthly_discount_percent ?? 0) : 0,
      annual_discount_percent: subscription ? Number(offersById.get(subscription.offer_id)?.annual_discount_percent ?? 0) : 0,
      billing_interval: (subscription?.billing_interval ?? "monthly") as "monthly" | "annual",
      subscription_status: (subscription?.status ?? null) as "active" | "suspended" | null,
      starts_on: subscription?.starts_on ?? null,
      contract_amount: subscription?.contract_amount === null || subscription?.contract_amount === undefined ? null : Number(subscription.contract_amount),
      contract_discount_percent: subscription?.contract_discount_percent === null || subscription?.contract_discount_percent === undefined ? null : Number(subscription.contract_discount_percent),
      billing_anchor_day: subscription?.billing_anchor_day ?? null,
      invoices: invoices.map((invoice) => ({
        ...invoice,
        generation_source: invoice.generation_source as "manual" | "assignment" | "recurring",
        subtotal: Number(invoice.subtotal),
        discount_percent: Number(invoice.discount_percent),
        total_amount: Number(invoice.total_amount),
        payments: (paymentsByInvoice.get(invoice.id) ?? []).map((payment) => ({
          ...payment,
          amount: Number(payment.amount),
          payment_method: payment.payment_method as "cash" | "bank_transfer",
          status: payment.status as "confirmed" | "voided",
        })),
      })),
    };
  });

  const merchantNames = new Map((tenantRows ?? []).map((tenant) => [tenant.id, tenant.name]));
  const actorIds = [...new Set((operationLogRows ?? []).map((log) => log.actor_user_id).filter((id): id is string => Boolean(id)))];
  const { data: actorRows } = actorIds.length > 0
    ? await supabase.from("profiles").select("id,display_name").in("id", actorIds)
    : { data: [] };
  const actorNames = new Map((actorRows ?? []).map((actor) => [actor.id, actor.display_name]));
  const generationRuns = (generationRunRows ?? []).map((run) => ({ ...run, status: run.status as "running" | "completed" | "partial" }));
  const operationLogs = (operationLogRows ?? []).map((log) => ({
    ...log,
    outcome: log.outcome as "ok" | "ko" | "review" | "system_error",
    details: (log.details ?? {}) as Record<string, unknown>,
    tenant_name: log.tenant_id ? merchantNames.get(log.tenant_id) ?? null : null,
    actor_name: log.actor_user_id ? actorNames.get(log.actor_user_id) ?? null : null,
  }));

  const t = getAdminDictionary(locale);


  return (
    <main className="min-h-screen bg-[#f7f9fc]" dir={locale === "ar-TN" ? "rtl" : "ltr"} lang={locale}>
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 flex-col bg-[#14213d] text-white lg:flex">
          <div className="flex h-20 items-center gap-3 border-b border-white/10 px-6">
            <div className="grid size-9 place-items-center rounded-lg bg-blue-600 text-lg font-bold">F.</div>
            <span className="text-lg font-semibold">Fidigo</span>
            <span className="ms-auto rounded-full bg-[#d6b56d] px-2 py-1 text-[10px] font-bold text-[#14213d]">ADMIN</span>
          </div>
          <nav className="flex-1 space-y-2 px-3 py-6">
            <Link href={`/${locale}/super-admin`} className="block rounded-lg px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10">{t.merchantsNav}</Link>
            <Link href={`/${locale}/super-admin/offers`} className="block rounded-lg px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10">{locale === "ar-TN" ? "إدارة العروض" : "Gestion des offres"}</Link>
            <Link href={`/${locale}/super-admin/subscriptions`} aria-current="page" className="block rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white">{t.subscriptionsNav}</Link>
            <div className="rounded-lg px-4 py-3 text-sm text-slate-300">{t.usersNav}</div>
            <div className="rounded-lg px-4 py-3 text-sm text-slate-300">{t.activityNav}</div>
            <div className="rounded-lg px-4 py-3 text-sm text-slate-300">{t.statisticsNav}</div>
            <Link href={`/${locale}/super-admin/help-center`} className="block rounded-lg px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10">{locale === "ar-TN" ? "مركز المساعدة" : "Centre d’aide"}</Link>
            <div className="rounded-lg px-4 py-3 text-sm text-slate-300">{t.settingsNav}</div>
          </nav>
          <div className="border-t border-white/10 p-4">
            <SignOutButton locale={locale} redirectTo={`/${locale}/super-admin/login`} label={t.signOut} />
          </div>
        </aside>
        <section className="min-w-0 flex-1">
          <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
            <div><p className="font-semibold text-slate-900">{t.eyebrow}</p><p className="text-xs text-slate-500">{t.platformOperational}</p></div>
            <div className="flex items-center gap-3">
              <span className="hidden text-right sm:block"><span className="block text-sm font-semibold text-slate-900">{t.superAdminBadge}</span><span className="block text-xs text-slate-500">{t.administratorRole}</span></span>
              <div className="grid size-10 place-items-center rounded-full bg-[#14213d] text-xs font-semibold text-white">SB</div>
              <div className="lg:hidden"><SignOutButton locale={locale} redirectTo={`/${locale}/super-admin/login`} label={t.signOut} /></div>
            </div>
          </header>
          <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-8">
            {error ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                {locale === "ar-TN" ? "تعذّر تحميل الاشتراكات. تأكد من تطبيق ترحيل المدفوعات." : "Impossible de charger les abonnements et paiements. Vérifiez que la migration de facturation est appliquée dans Supabase."}
              </div>
            ) : (
              <BillingWorkspace runs={generationRuns} incidentCount={operationLogs.filter((log) => log.outcome === "ko" || log.outcome === "system_error").length} locale={locale} merchantsContent={<SubscriptionBillingManagement merchants={merchants} locale={locale} />} logContent={<CommercialOperationLog logs={operationLogs} locale={locale} />} />
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

export default function SubscriptionBillingPage(props: PageProps) {
  return <Suspense fallback={<main className="min-h-screen bg-background" aria-label="Loading" />}><SubscriptionBillingContent {...props} /></Suspense>;
}
