"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Banknote, CheckCircle2, CircleDollarSign, FilePlus2, Search, Store, XCircle } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";
import {
  createSubscriptionInvoiceAction,
  recordSubscriptionPaymentAction,
  voidSubscriptionPaymentAction,
} from "@/features/super-admin/actions/manage-subscription-billing";

type Payment = {
  id: string;
  amount: number;
  payment_method: "cash" | "bank_transfer";
  reference: string | null;
  note: string | null;
  received_at: string;
  status: "confirmed" | "voided";
};

type Invoice = {
  id: string;
  tenant_id: string;
  offer_name: string;
  billing_interval: "monthly" | "annual";
  period_start: string;
  period_end: string;
  due_date: string;
  subtotal: number;
  discount_percent: number;
  total_amount: number;
  status: "pending" | "partial" | "paid" | "cancelled";
  payments: Payment[];
};

type Merchant = {
  id: string;
  name: string;
  merchant_status: string;
  offer_name: string | null;
  billing_interval: "monthly" | "annual";
  subscription_status: "active" | "suspended" | null;
  invoices: Invoice[];
};

const inputClass = "h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "flex min-w-0 flex-col gap-2 text-sm font-semibold text-slate-700";

export function SubscriptionBillingManagement({
  merchants,
  locale,
  defaultPeriodStart,
  defaultPeriodEnd,
  defaultDueDate,
}: {
  merchants: Merchant[];
  locale: Locale;
  defaultPeriodStart: string;
  defaultPeriodEnd: string;
  defaultDueDate: string;
}) {
  const router = useRouter();
  const isArabic = locale === "ar-TN";
  const t = isArabic ? {
    title: "الاشتراكات والمدفوعات",
    subtitle: "تابع الفواتير والخلاصات متاع كل محل.",
    workflowTitle: "كيفاش تخدم متابعة الاشتراك؟",
    workflowCopy: "العرض يحدّد السعر والفترة. الفاتورة تسجّل المبلغ المطلوب، وبعدها تسجّل الخلاص كي تقبض الفلوس.",
    step1Title: "1. العرض",
    step1Copy: "تثبّت من العرض المعيّن للمحل والسعر الشهري أو السنوي.",
    step2Title: "2. الفاتورة",
    step2Copy: "أنشئ فاتورة لفترة محدّدة. النظام يحسب السعر والخصم من العرض.",
    step3Title: "3. الخلاص",
    step3Copy: "سجّل المبلغ المقبوض. تنجم تسجّل خلاص جزئي وبعد تكمل الباقي.",
    internalNote: "ملاحظة: الفاتورة هنا سجلّ داخلي لمتابعة الخلاص، ما تتبعثش آلياً للمحل وماهيش فاتورة جبائية.",
    search: "فتّش على محل...",
    noMerchant: "ما فماش محلات.",
    noOffer: "ما فماش عرض معيّن",
    intervalMonthly: "شهري",
    intervalAnnual: "سنوي",
    createInvoice: "إنشاء الفاتورة",
    billingIntro: "الفاتورة هاذي تغطي فترة الاشتراك. حدّد بداية ونهاية الفترة، وبعد اختار آخر أجل للخلاص.",
    periodStart: "بداية الفترة المغطّاة",
    periodEnd: "نهاية الفترة",
    dueDate: "آخر أجل للخلاص",
    periodHelp: "الفترة اللي باش يتحسب عليها الاشتراك.",
    dueHelp: "التاريخ الأقصى اللي يلزم الخلاص يتم قبلو.",
    invoice: "الفاتورة",
    period: "الفترة",
    due: "آخر أجل",
    total: "المجموع",
    paid: "المخلّص",
    remaining: "الباقي",
    status: "الحالة",
    pending: "في الانتظار",
    partial: "خلاص جزئي",
    paidStatus: "مخلّصة",
    overdue: "متأخرة",
    cancelled: "ملغاة",
    recordPayment: "تسجيل خلاص",
    amount: "المبلغ (د.ت)",
    method: "طريقة الخلاص",
    cash: "كاش",
    transfer: "تحويل بنكي",
    reference: "مرجع / رقم وصل",
    note: "ملاحظة",
    receivedAt: "تاريخ الخلاص",
    save: "تسجيل",
    cancel: "إلغاء",
    history: "سجل الخلاص",
    noPayments: "ما فماش خلاصات مسجّلة.",
    void: "إلغاء التسجيل",
    voidConfirm: "اكتب سبب إلغاء هذا الخلاص:",
    voided: "ملغى",
    active: "نشط",
    suspended: "معلّق",
    noInvoices: "ما فما حتى فاتورة مسجّلة توّة. أنشئ فاتورة من الفوق باش تبدأ تتابع الخلاصات.",
    loading: "جاري الحفظ...",
    success: "تمت العملية.",
    error: "صار خطأ. عاود حاول.",
    methodCash: "نقداً",
    methodTransfer: "تحويل بنكي",
    offer: "العرض",
    noSubscription: "يلزم تعيين عرض نشط قبل إنشاء فاتورة.",
  } : {
    title: "Abonnements et paiements",
    subtitle: "Suivez les échéances, les règlements et les soldes de chaque commerce.",
    workflowTitle: "Comment gérer un abonnement ?",
    workflowCopy: "L’offre définit le prix et la fréquence. La facture enregistre ce que le commerçant doit payer. Vous enregistrez ensuite chaque règlement reçu.",
    step1Title: "1. Vérifier l’offre",
    step1Copy: "Vérifiez l’offre attribuée au commerce et son tarif mensuel ou annuel.",
    step2Title: "2. Créer une facture",
    step2Copy: "Choisissez la période à facturer. Le montant et la remise sont calculés depuis l’offre.",
    step3Title: "3. Enregistrer le paiement",
    step3Copy: "Saisissez le montant réellement reçu. Vous pouvez enregistrer un paiement partiel puis le solde plus tard.",
    internalNote: "Important : cette facture est un suivi interne des paiements. Elle n’est pas envoyée automatiquement au commerçant et ne remplace pas une facture fiscale.",
    search: "Rechercher un commerce...",
    noMerchant: "Aucun commerce trouvé.",
    noOffer: "Aucune offre attribuée",
    intervalMonthly: "Mensuel",
    intervalAnnual: "Annuel",
    createInvoice: "Créer la facture",
    billingIntro: "Cette facture correspond à une période d’abonnement. Choisissez les dates couvertes, puis la date limite à laquelle le commerçant doit payer.",
    periodStart: "Début de la période facturée",
    periodEnd: "Fin de période",
    dueDate: "Paiement à effectuer avant le",
    periodHelp: "La période d’abonnement facturée, selon l’offre mensuelle ou annuelle.",
    dueHelp: "La date limite pour régler cette facture. Elle peut être antérieure à la fin de la période.",
    invoice: "Facture",
    period: "Période",
    due: "Échéance",
    total: "Total",
    paid: "Payé",
    remaining: "Reste à payer",
    status: "Statut",
    pending: "En attente",
    partial: "Partiel",
    paidStatus: "Payé",
    overdue: "En retard",
    cancelled: "Annulé",
    recordPayment: "Enregistrer un paiement",
    amount: "Montant (TND)",
    method: "Mode de paiement",
    cash: "Espèces",
    transfer: "Virement bancaire",
    reference: "Référence / reçu",
    note: "Note interne",
    receivedAt: "Date de réception",
    save: "Enregistrer",
    cancel: "Annuler",
    history: "Historique des règlements",
    noPayments: "Aucun règlement enregistré.",
    void: "Annuler l'écriture",
    voidConfirm: "Indiquez le motif de l'annulation :",
    voided: "Annulé",
    active: "Actif",
    suspended: "Suspendu",
    noInvoices: "Aucune facture créée pour le moment. Créez-en une ci-dessus pour commencer à suivre les paiements.",
    loading: "Enregistrement...",
    success: "Opération effectuée.",
    error: "Une erreur est survenue. Réessayez.",
    methodCash: "Espèces",
    methodTransfer: "Virement bancaire",
    offer: "Offre",
    noSubscription: "Attribuez une offre active avant de créer une échéance.",
  };

  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [openPaymentFor, setOpenPaymentFor] = useState<string | null>(null);
  const visibleMerchants = useMemo(() => merchants.filter((merchant) =>
    merchant.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  ), [merchants, search]);

  function money(value: number) {
    return new Intl.NumberFormat(isArabic ? "ar-TN" : "fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value);
  }
  function date(value: string) {
    return new Intl.DateTimeFormat(isArabic ? "ar-TN" : "fr-FR", { dateStyle: "medium", timeZone: "Africa/Tunis" }).format(new Date(value + (value.length === 10 ? "T12:00:00" : "")));
  }
  function paidAmount(invoice: Invoice) {
    return invoice.payments.filter((payment) => payment.status === "confirmed").reduce((sum, payment) => sum + Number(payment.amount), 0);
  }
  function invoiceStatus(invoice: Invoice) {
    if (invoice.status === "cancelled") return "cancelled";
    if (invoice.status === "paid") return "paid";
    if (invoice.due_date < new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" })) return "overdue";
    return invoice.status;
  }
  function statusLabel(status: string) {
    return status === "paid" ? t.paidStatus : status === "partial" ? t.partial : status === "overdue" ? t.overdue : status === "cancelled" ? t.cancelled : t.pending;
  }
  function statusClass(status: string) {
    return status === "paid" ? "bg-emerald-50 text-emerald-700" : status === "overdue" ? "bg-rose-50 text-rose-700" : status === "partial" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-700";
  }

  async function submitAction(event: FormEvent<HTMLFormElement>, action: (data: FormData) => Promise<{success:boolean;message:string}>, closeInvoiceId?: string) {
    event.preventDefault();
    setBusy(true);
    setFeedback("");
    const formData = new FormData(event.currentTarget);
    const result = await action(formData);
    setBusy(false);
    setFeedback(result.message || t.error);
    if (result.success) {
      if (closeInvoiceId) setOpenPaymentFor(null);
      router.refresh();
    }
  }

  async function voidPayment(payment: Payment) {
    const reason = window.prompt(t.voidConfirm);
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    const result = await voidSubscriptionPaymentAction(payment.id, reason);
    setBusy(false);
    setFeedback(result.message || t.error);
    if (result.success) router.refresh();
  }

  return (
    <main className="space-y-7" dir={isArabic ? "rtl" : "ltr"}>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700"><CircleDollarSign className="size-4" /> Fidigo · Super Admin</div>
          <h1 className="text-3xl font-bold tracking-tight text-[#102033]">{t.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
        </div>
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute start-3 top-3 size-4 text-slate-400" />
          <input className={inputClass + " ps-9"} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} />
        </div>
      </div>

      {feedback ? <p role="status" className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">{feedback}</p> : null}

      <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-slate-900">{t.workflowTitle}</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">{t.workflowCopy}</p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {[
            { title: t.step1Title, copy: t.step1Copy },
            { title: t.step2Title, copy: t.step2Copy },
            { title: t.step3Title, copy: t.step3Copy },
          ].map((step) => (
            <div key={step.title} className="rounded-xl bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-800">{step.title}</h3>
              <p className="mt-1 text-sm leading-5 text-slate-600">{step.copy}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">{t.internalNote}</p>
      </section>

      <div className="grid gap-5">
        {visibleMerchants.length === 0 ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">{t.noMerchant}</div> : null}
        {visibleMerchants.map((merchant) => (
          <section key={merchant.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><Store className="size-5" /></div>
                <div>
                  <h2 className="font-semibold text-slate-900">{merchant.name}</h2>
                  <p className="mt-0.5 text-xs text-slate-500">{t.offer}: {merchant.offer_name ?? t.noOffer} · {merchant.billing_interval === "annual" ? t.intervalAnnual : t.intervalMonthly}</p>
                </div>
              </div>
              <span className={"inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold " + (merchant.subscription_status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600")}>
                {merchant.subscription_status === "active" ? t.active : t.suspended}
              </span>
            </div>

            {merchant.subscription_status === "active" && merchant.offer_name ? (
              <form onSubmit={(event) => submitAction(event, createSubscriptionInvoiceAction)} className="border-b border-slate-100 p-5">
                <input type="hidden" name="tenantId" value={merchant.id} />
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5">
                  <div className="mb-4 flex items-start gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700"><FilePlus2 className="size-5" /></div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900">{t.createInvoice}</h3>
                      <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">{t.billingIntro}</p>
                    </div>
                  </div>
                  <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <label className={labelClass}>
                      <span>{t.periodStart}</span>
                      <input className={inputClass} name="periodStart" type="date" defaultValue={defaultPeriodStart} required />
                      <span className="text-xs font-normal leading-5 text-slate-500">{t.periodHelp}</span>
                    </label>
                    <label className={labelClass}>
                      <span>{t.periodEnd}</span>
                      <input className={inputClass} name="periodEnd" type="date" defaultValue={defaultPeriodEnd} required />
                      <span className="text-xs font-normal leading-5 text-slate-500">{t.periodHelp}</span>
                    </label>
                    <label className={labelClass}>
                      <span>{t.dueDate}</span>
                      <input className={inputClass} name="dueDate" type="date" defaultValue={defaultDueDate} required />
                      <span className="text-xs font-normal leading-5 text-slate-500">{t.dueHelp}</span>
                    </label>
                    <div className="flex h-full items-end">
                      <button disabled={busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
                        <FilePlus2 className="size-4" /> {busy ? t.loading : t.createInvoice}
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            ) : <p className="border-b border-slate-100 px-5 py-4 text-sm text-amber-700">{t.noSubscription}</p>}

            <div className="divide-y divide-slate-100">
              {merchant.invoices.length === 0 ? <p className="px-5 py-5 text-sm text-slate-500">{t.noInvoices}</p> : merchant.invoices.map((invoice) => {
                const paid = paidAmount(invoice);
                const remaining = Math.max(0, Number(invoice.total_amount) - paid);
                const status = invoiceStatus(invoice);
                return (
                  <article key={invoice.id} className="p-5">
                    <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{t.invoice} · {invoice.offer_name}</span>
                          <span className={"rounded-full px-2.5 py-1 text-[11px] font-semibold " + statusClass(status)}>{statusLabel(status)}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">{t.period}: {date(invoice.period_start)} – {date(invoice.period_end)} · {t.due}: {date(invoice.due_date)}</p>
                      </div>
                      <div className="grid grid-cols-3 gap-4 text-start lg:min-w-[390px]">
                        <div><p className="text-[11px] text-slate-500">{t.total}</p><p className="font-semibold tabular-nums text-slate-900">{money(Number(invoice.total_amount))} TND</p></div>
                        <div><p className="text-[11px] text-slate-500">{t.paid}</p><p className="font-semibold tabular-nums text-emerald-700">{money(paid)} TND</p></div>
                        <div><p className="text-[11px] text-slate-500">{t.remaining}</p><p className="font-semibold tabular-nums text-slate-900">{money(remaining)} TND</p></div>
                      </div>
                    </div>

                    {invoice.payments.length > 0 ? (
                      <div className="mt-4 rounded-xl bg-slate-50 p-4">
                        <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">{t.history}</h3>
                        <div className="space-y-2">
                          {invoice.payments.map((payment) => (
                            <div key={payment.id} className="flex flex-col justify-between gap-2 text-sm sm:flex-row sm:items-center">
                              <div className="flex items-center gap-2">
                                {payment.status === "confirmed" ? <CheckCircle2 className="size-4 text-emerald-600" /> : <XCircle className="size-4 text-slate-400" />}
                                <span className="font-semibold text-slate-800">{money(Number(payment.amount))} TND</span>
                                <span className="text-slate-500">{payment.payment_method === "cash" ? t.methodCash : t.methodTransfer}</span>
                                <span className="text-xs text-slate-400">{new Intl.DateTimeFormat(isArabic ? "ar-TN" : "fr-FR", { dateStyle: "medium", timeZone: "Africa/Tunis" }).format(new Date(payment.received_at))}</span>
                                {payment.reference ? <span className="text-xs text-slate-500">· {payment.reference}</span> : null}
                                {payment.status === "voided" ? <span className="text-xs text-rose-600">{t.voided}</span> : null}
                              </div>
                              {payment.status === "confirmed" ? <button type="button" disabled={busy} onClick={() => voidPayment(payment)} className="text-xs font-semibold text-rose-600 hover:underline">{t.void}</button> : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {remaining > 0 && invoice.status !== "cancelled" ? (
                      <div className="mt-4">
                        <button type="button" onClick={() => setOpenPaymentFor(openPaymentFor === invoice.id ? null : invoice.id)} className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"><Banknote className="size-4" /> {t.recordPayment}</button>
                        {openPaymentFor === invoice.id ? (
                          <form onSubmit={(event) => submitAction(event, recordSubscriptionPaymentAction, invoice.id)} className="mt-3 grid gap-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4 sm:grid-cols-2 lg:grid-cols-3">
                            <input type="hidden" name="invoiceId" value={invoice.id} />
                            <label className={labelClass}>{t.amount}<input className={inputClass} type="number" name="amount" min="0.001" max={remaining.toFixed(3)} step="0.001" defaultValue={remaining.toFixed(3)} required /></label>
                            <label className={labelClass}>{t.method}<select className={inputClass} name="paymentMethod" defaultValue="cash"><option value="cash">{t.cash}</option><option value="bank_transfer">{t.transfer}</option></select></label>
                            <label className={labelClass}>{t.receivedAt}<input className={inputClass} type="datetime-local" name="receivedAt" /></label>
                            <label className={labelClass}>{t.reference}<input className={inputClass} name="reference" maxLength={160} /></label>
                            <label className={labelClass + " sm:col-span-2"}>{t.note}<input className={inputClass} name="note" maxLength={1000} /></label>
                            <div className="flex items-end gap-2"><button disabled={busy} className="h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white disabled:opacity-60">{busy ? t.loading : t.save}</button><button type="button" onClick={() => setOpenPaymentFor(null)} className="h-10 rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{t.cancel}</button></div>
                          </form>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
