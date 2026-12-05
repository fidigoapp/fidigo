"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Banknote, CalendarDays, CheckCircle2, ChevronDown, CircleDollarSign, Search, Store, Wallet, XCircle } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";
import { updateMerchantPhoneAction } from "@/features/super-admin/actions/manage-merchant-contact";
import {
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
  void_reason: string | null;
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
  generation_source: "manual" | "assignment" | "recurring";
  payments: Payment[];
};
type Merchant = {
  id: string;
  name: string;
  phone: string | null;
  merchant_status: string;
  offer_name: string | null;
  offer_monthly_price: number | null;
  offer_annual_price: number | null;
  monthly_discount_percent: number;
  annual_discount_percent: number;
  billing_interval: "monthly" | "annual";
  subscription_status: "active" | "suspended" | null;
  starts_on: string | null;
  contract_amount: number | null;
  contract_discount_percent: number | null;
  billing_anchor_day: number | null;
  invoices: Invoice[];
};

const inputClass = "h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-slate-600";

function addDays(value: string, days: number) {
  const date = new Date(value + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function todayTunis() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function SubscriptionBillingManagement({
  merchants, locale,
}: {
  merchants: Merchant[];
  locale: Locale;
}) {
  const router = useRouter();
  const isArabic = locale === "ar-TN";
  const t = isArabic ? {
    title: "متابعة الاشتراكات والخلاصات", subtitle: "اختار المحل باش تشوف الاشتراك والفواتير والخلاصات متاعو.",
    merchants: "المحلات", active: "اشتراكات نشطة", unpaid: "فواتير غير مخلّصة", overdue: "فواتير متأخرة",
    search: "فتّش باسم المحل...", allOffers: "كل العروض", allStatuses: "كل الحالات",
    activeStatus: "نشط", suspended: "معلّق", noOffer: "من غير عرض", unpaidStatus: "عليه خلاص",
    noMerchants: "ما فماش محلات تطابق البحث.", selectMerchant: "اختار محل من القائمة",
    offer: "العرض", monthly: "شهري", annual: "سنوي", startsOn: "بداية الاشتراك",
    subscription: "الاشتراك", invoices: "الفواتير", noOfferAssigned: "المحل هذا ما عندوش عرض معيّن.",
    assignOffer: "تعيين عرض",
    total: "المبلغ", paid: "المخلّص", remaining: "الباقي",
    pending: "في الانتظار", partial: "خلاص جزئي", paidStatusLabel: "مخلّصة", overdueLabel: "متأخرة", cancelled: "ملغاة",
    recordPayment: "تسجيل خلاص", amount: "المبلغ (د.ت)", method: "طريقة الخلاص", cash: "كاش", transfer: "تحويل بنكي",
    receivedAt: "تاريخ الخلاص", reference: "مرجع / وصل", note: "ملاحظة داخلية", save: "تسجيل الخلاص",
    history: "سجل الخلاص", noPayments: "ما فماش خلاصات مسجّلة.", void: "إلغاء التسجيل",
    voidConfirm: "اكتب سبب إلغاء هذا الخلاص:", voided: "ملغى", noInvoices: "ما فماش فواتير بعد.",
    loading: "جاري الحفظ...", success: "تمت العملية.", error: "صار خطأ. عاود حاول.",
    billingPeriod: "فترة الفوترة", invoice: "فاتورة", due: "آخر أجل", chooseMerchant: "اختار محل",
    goOffers: "امشي لإدارة العروض", cancel: "إلغاء",
    details: "تفاصيل الاشتراك", phone: "رقم الهاتف", call: "اتصل", noPhone: "غير مسجل", automaticInvoice: "فاتورة آلية", manualInvoice: "فاتورة يدوية",
  } : {
    title: "Suivi des abonnements et paiements", subtitle: "Sélectionnez un commerce pour gérer son offre, ses factures et ses règlements.",
    merchants: "Commerces", active: "Abonnements actifs", unpaid: "Factures à régler", overdue: "Factures en retard",
    search: "Rechercher un commerce...", allOffers: "Toutes les offres", allStatuses: "Tous les statuts",
    activeStatus: "Actif", suspended: "Suspendu", noOffer: "Sans offre", unpaidStatus: "À régler",
    noMerchants: "Aucun commerce ne correspond à ces filtres.", selectMerchant: "Sélectionnez un commerce dans la liste",
    offer: "Offre", monthly: "Mensuel", annual: "Annuel", startsOn: "Début de l’abonnement",
    subscription: "Abonnement", invoices: "Factures", noOfferAssigned: "Aucune offre n’est attribuée à ce commerce.",
    assignOffer: "Attribuer une offre",
    total: "Montant", paid: "Payé", remaining: "Reste à payer",
    pending: "En attente", partial: "Partiel", paidStatusLabel: "Payée", overdueLabel: "En retard", cancelled: "Annulée",
    recordPayment: "Enregistrer un paiement", amount: "Montant (TND)", method: "Mode de paiement", cash: "Espèces", transfer: "Virement bancaire",
    receivedAt: "Date de réception", reference: "Référence / reçu", note: "Note interne", save: "Enregistrer le paiement",
    history: "Historique des règlements", noPayments: "Aucun règlement enregistré.", void: "Annuler l’écriture",
    voidConfirm: "Indiquez le motif de l’annulation :", voided: "Annulé", noInvoices: "Aucune facture pour le moment.",
    loading: "Enregistrement...", success: "Opération effectuée.", error: "Une erreur est survenue. Réessayez.",
    billingPeriod: "Période de facturation", invoice: "Facture", due: "À payer avant le", chooseMerchant: "Choisir un commerce",
    goOffers: "Gérer les offres", cancel: "Annuler",
    details: "Détails de l’abonnement", phone: "Téléphone du commerce", call: "Appeler", noPhone: "Non renseigné", automaticInvoice: "Facture automatique", manualInvoice: "Facture manuelle",
  };

  const [search, setSearch] = useState("");
  const [offerFilter, setOfferFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedMerchantId, setSelectedMerchantId] = useState<string | null>(null);
  const [selectedOverdueInvoiceId, setSelectedOverdueInvoiceId] = useState<string | null>(null);
  const [showOverdueModal, setShowOverdueModal] = useState(false);
  const [openPaymentFor, setOpenPaymentFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [paymentRequestKey, setPaymentRequestKey] = useState("");

  const today = todayTunis();
  const offers = useMemo(() => [...new Set(merchants.map((merchant) => merchant.offer_name).filter((value): value is string => Boolean(value)))].sort(), [merchants]);
  function paidAmount(invoice: Invoice) {
    return invoice.payments.filter((payment) => payment.status === "confirmed").reduce((sum, payment) => sum + Number(payment.amount), 0);
  }
  function remainingAmount(invoice: Invoice) {
    return Math.max(0, invoice.total_amount - paidAmount(invoice));
  }
  function daysLate(invoice: Invoice) {
    if (invoice.due_date >= today || remainingAmount(invoice) <= 0 || invoice.status === "cancelled") return 0;
    return Math.floor((Date.parse(today + "T12:00:00Z") - Date.parse(invoice.due_date + "T12:00:00Z")) / 86400000);
  }
  function invoiceStatus(invoice: Invoice) {
    if (invoice.status === "cancelled") return "cancelled";
    if (remainingAmount(invoice) <= 0) return "paid";
    if (daysLate(invoice) > 0) return "overdue";
    return invoice.status;
  }
  function statusLabel(status: string) {
    return status === "paid" ? t.paidStatusLabel : status === "partial" ? t.partial : status === "overdue" ? t.overdueLabel : status === "cancelled" ? t.cancelled : t.pending;
  }
  function money(value: number) {
    return new Intl.NumberFormat(isArabic ? "ar-TN" : "fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value);
  }
  function date(value: string) {
    return new Intl.DateTimeFormat(isArabic ? "ar-TN" : "fr-FR", { dateStyle: "medium", timeZone: "Africa/Tunis" }).format(new Date(value + (value.length === 10 ? "T12:00:00" : "")));
  }


  const filteredMerchants = useMemo(() => merchants.filter((merchant) => {
    const matchesSearch = merchant.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
    const matchesOffer = offerFilter === "all" || merchant.offer_name === offerFilter;
    const hasUnpaid = merchant.invoices.some((invoice) => ["pending", "partial"].includes(invoice.status) && invoice.status !== "cancelled");
    const hasOverdue = merchant.invoices.some((invoice) => invoice.status !== "cancelled" && invoice.status !== "paid" && invoice.due_date < today);
    const matchesStatus = statusFilter === "all"
      || (statusFilter === "active" && merchant.subscription_status === "active")
      || (statusFilter === "suspended" && merchant.subscription_status === "suspended")
      || (statusFilter === "no_offer" && !merchant.offer_name)
      || (statusFilter === "unpaid" && hasUnpaid)
      || (statusFilter === "overdue" && hasOverdue);
    return matchesSearch && matchesOffer && matchesStatus;
  }), [merchants, search, offerFilter, statusFilter, today]);

  const selectedMerchant = merchants.find((merchant) => merchant.id === selectedMerchantId) ?? null;
  const selectedOverdueInvoice = selectedMerchant?.invoices.find((invoice) => invoice.id === selectedOverdueInvoiceId) ?? null;
  const activeCount = merchants.filter((merchant) => merchant.subscription_status === "active").length;
  const unpaidCount = merchants.reduce((count, merchant) => count + merchant.invoices.filter((invoice) => ["pending", "partial"].includes(invoice.status)).length, 0);
  const overdueInvoices = merchants.flatMap((merchant) => merchant.invoices.filter((invoice) => invoiceStatus(invoice) === "overdue").map((invoice) => ({ merchant, invoice, remaining: remainingAmount(invoice), days: daysLate(invoice) }))).sort((a, b) => b.days - a.days);
  const overdueCount = overdueInvoices.length;
  const overdueTotal = overdueInvoices.reduce((sum, item) => sum + item.remaining, 0);
  const outstandingTotal = merchants.reduce((sum, merchant) => sum + merchant.invoices.filter((invoice) => invoice.status !== "cancelled").reduce((subtotal, invoice) => subtotal + remainingAmount(invoice), 0), 0);
  const upcomingTotal = merchants.reduce((sum, merchant) => sum + merchant.invoices.filter((invoice) => invoice.status !== "cancelled" && remainingAmount(invoice) > 0 && invoice.due_date >= today && invoice.due_date <= addDays(today, 7)).reduce((subtotal, invoice) => subtotal + remainingAmount(invoice), 0), 0);
  const receivedTotal = merchants.reduce((sum, merchant) => sum + merchant.invoices.reduce((subtotal, invoice) => subtotal + paidAmount(invoice), 0), 0);

  async function submitAction(event: FormEvent<HTMLFormElement>, action: (data: FormData) => Promise<{ success: boolean; message: string }>, invoiceId?: string) {
    event.preventDefault();
    setBusy(true); setFeedback("");
    const result = await action(new FormData(event.currentTarget));
    setBusy(false); setFeedback(result.message || t.error);
    if (result.success) {
      if (invoiceId) { setOpenPaymentFor(null); setPaymentRequestKey(crypto.randomUUID()); }
      router.refresh();
    }
  }
  async function voidPayment(payment: Payment) {
    const reason = window.prompt(t.voidConfirm);
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    const result = await voidSubscriptionPaymentAction(payment.id, reason);
    setBusy(false); setFeedback(result.message || t.error);
    if (result.success) router.refresh();
  }

  return (
    <main className="space-y-6" dir={isArabic ? "rtl" : "ltr"}>
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700"><CircleDollarSign className="size-4" /> Fidigo · Super Admin</div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{t.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
          <p className="mt-2 text-xs font-medium text-emerald-700">{isArabic ? "الفواتير تتخلق آلياً عند تعيين العرض وبعد كل فترة فوترة." : "Les factures sont créées automatiquement à l’attribution de l’offre puis à chaque période de renouvellement."}</p>
        </div>
        <Link href={`/${locale}/super-admin/offers`} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Wallet className="size-4" /> {t.goOffers}</Link>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label={t.merchants} value={merchants.length} icon={<Store className="size-4" />} />
        <Metric label={t.active} value={activeCount} icon={<CheckCircle2 className="size-4" />} />
        <Metric label={t.unpaid} value={unpaidCount} icon={<Wallet className="size-4" />} />
        <Metric label={t.overdue} value={overdueCount} icon={<CalendarDays className="size-4" />} />
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MoneyMetric label="Total restant à récupérer" value={money(outstandingTotal) + " TND"} />
        <MoneyMetric label="Total encaissé" value={money(receivedTotal) + " TND"} />
        <MoneyMetric label="À échéance sous 7 jours" value={money(upcomingTotal) + " TND"} />
        <MoneyMetric label="En retard" value={money(overdueTotal) + " TND"} danger={overdueCount > 0} />
      </section>

      {overdueCount > 0 ? (
        <section className="overflow-hidden rounded-xl border border-rose-200 bg-white">
          <div className="flex flex-col justify-between gap-3 border-b border-rose-100 bg-rose-50 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-rose-100 text-rose-700"><AlertTriangle className="size-5" /></span>
              <div><h2 className="font-bold text-rose-900">Alertes — factures en retard</h2><p className="mt-1 text-sm text-rose-800">{overdueCount} facture(s) dépassée(s) · {money(overdueTotal)} TND restant(s) à récupérer</p></div>
            </div>
            <span className="w-fit rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">{overdueCount > 0 ? "Action requise" : "Aucun retard"}</span>
          </div>
          {overdueInvoices.length === 0 ? <p className="p-5 text-sm text-slate-500">Aucune facture impayée au-delà de sa date limite.</p> : <div className="divide-y divide-rose-100">
            {overdueInvoices.map(({ merchant, invoice, remaining, days }) => <article key={invoice.id} className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,0.7fr))_auto] lg:items-center">
              <div className="min-w-0"><p className="font-semibold text-slate-900">{merchant.name}</p><p className="text-xs text-slate-500">Facture {date(invoice.period_start)} – {date(invoice.period_end)} · {invoice.offer_name}</p></div>
              <div><p className="text-[10px] text-slate-400">Montant facture</p><p className="text-sm font-semibold">{money(invoice.total_amount)} TND</p></div>
              <div><p className="text-[10px] text-slate-400">Déjà payé</p><p className="text-sm font-semibold">{money(paidAmount(invoice))} TND</p></div>
              <div><p className="text-[10px] text-slate-400">Reste · échéance</p><p className="text-sm font-bold text-rose-700">{money(remaining)} TND</p><p className="text-xs text-slate-500">{date(invoice.due_date)} · {days} j de retard</p></div>
              <button type="button" onClick={() => { setSelectedMerchantId(merchant.id); setSelectedOverdueInvoiceId(invoice.id); setOpenPaymentFor(invoice.id); setFeedback(""); setPhoneDraft(merchant.phone ?? ""); setPaymentRequestKey(crypto.randomUUID()); setShowOverdueModal(true); }} className="inline-flex h-9 items-center justify-center rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50">Voir le détail</button>
            </article>)}
          </div>}
        </section>
      ) : null}

      {showOverdueModal && selectedMerchant && selectedOverdueInvoice ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowOverdueModal(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="overdue-modal-title" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white/95 p-5 backdrop-blur">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-rose-600">Alerte de paiement · {daysLate(selectedOverdueInvoice)} jour(s) de retard</p>
                <h2 id="overdue-modal-title" className="mt-1 text-xl font-bold text-slate-950">{selectedMerchant.name}</h2>
                <p className="mt-1 text-sm text-slate-500">Détail du commerce et de l’échéance impayée</p>
              </div>
              <button type="button" aria-label="Fermer" onClick={() => setShowOverdueModal(false)} className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-xl text-slate-500 hover:bg-slate-50">×</button>
            </header>
            <div className="space-y-5 p-5">
              <section>
                <h3 className="mb-3 text-sm font-bold text-slate-900">Informations du commerce</h3>
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                  <Info label="Commerce" value={selectedMerchant.name} />
                  <Info label="Référence du commerce" value={selectedMerchant.id} />
                  <Info label="Offre" value={selectedMerchant.offer_name ?? "Aucune offre"} />
                  <Info label="Périodicité" value={selectedMerchant.billing_interval === "annual" ? "Annuelle" : "Mensuelle"} />
                  <Info label={isArabic ? "السعر التعاقدي" : "Tarif contractuel"} value={selectedMerchant.contract_amount !== null ? money(selectedMerchant.contract_amount) + " TND" : (isArabic ? "غير محدد" : "Non renseigné")} />
                  <Info label={isArabic ? "التخفيض التعاقدي" : "Remise contractuelle"} value={selectedMerchant.contract_discount_percent !== null ? selectedMerchant.contract_discount_percent + " %" : (isArabic ? "غير محدد" : "Non renseignée")} />
                  <Info label={isArabic ? "يوم التجديد" : "Jour d’ancrage"} value={selectedMerchant.billing_anchor_day ? String(selectedMerchant.billing_anchor_day) : "—"} />
                  <Info label="Statut de l’abonnement" value={selectedMerchant.subscription_status === "active" ? "Actif" : selectedMerchant.subscription_status === "suspended" ? "Suspendu" : "Non attribué"} />
                  <Info label="Début de l’abonnement" value={selectedMerchant.starts_on ? date(selectedMerchant.starts_on) : "Non renseigné"} />
                  <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-white p-3">
                    <p className="text-xs font-medium text-slate-500">{t.phone}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input dir="ltr" inputMode="tel" value={phoneDraft} onChange={(event) => setPhoneDraft(event.target.value)} placeholder="+216 20 123 456" className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm" />
                      <button type="button" onClick={async () => { setBusy(true); const result = await updateMerchantPhoneAction(selectedMerchant.id, phoneDraft); setBusy(false); setFeedback(result.message); if (result.success) router.refresh(); }} disabled={busy} className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 disabled:opacity-50">{isArabic ? "حفظ الرقم" : "Enregistrer"}</button>
                      {phoneDraft.trim() ? <a href={"tel:" + phoneDraft.replace(/[^+0-9]/g, "")} className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700">{t.call}</a> : null}
                    </div>
                    <p className="mt-2 text-xs text-slate-400">{isArabic ? "يمكنك تعديل الرقم ثم الاتصال مباشرة." : "Modifiez le numéro si nécessaire, puis appelez directement."}</p>
                  </div>
                </div>
              </section>

              <section>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Détail de l’échéance</h3>
                  <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-700">En retard de {daysLate(selectedOverdueInvoice)} jour(s)</span>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Info label="Offre facturée" value={selectedOverdueInvoice.offer_name} />
                    <Info label="Facture" value={selectedOverdueInvoice.id} />
                    <Info label="Période facturée" value={date(selectedOverdueInvoice.period_start) + " – " + date(selectedOverdueInvoice.period_end)} />
                    <Info label="Date limite de paiement" value={date(selectedOverdueInvoice.due_date)} />
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-3 border-t border-rose-200 pt-4 sm:grid-cols-3">
                    <Amount label="Montant initial" value={money(selectedOverdueInvoice.total_amount) + " TND"} />
                    <Amount label="Déjà payé" value={money(paidAmount(selectedOverdueInvoice)) + " TND"} />
                    <div><p className="text-[10px] font-semibold text-rose-700">Reste à payer</p><p className="mt-0.5 text-xl font-bold tabular-nums text-rose-700">{money(remainingAmount(selectedOverdueInvoice))} TND</p></div>
                  </div>
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-bold text-slate-900">Historique des paiements</h3>
                {selectedOverdueInvoice.payments.length === 0 ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Aucun paiement enregistré pour cette échéance.</p> : <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
                  {selectedOverdueInvoice.payments.map((payment) => <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div><p className="font-semibold text-slate-800">{money(payment.amount)} TND · {payment.payment_method === "cash" ? "Espèces" : "Virement bancaire"}</p><p className="text-xs text-slate-500">{date(payment.received_at.slice(0, 10))}{payment.reference ? " · " + payment.reference : ""}</p></div>
                    <span className={"rounded-full px-2 py-1 text-xs font-semibold " + (payment.status === "confirmed" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500")}>{payment.status === "confirmed" ? "Confirmé" : "Annulé"}</span>
                  </div>)}
                </div>}
              </section>

              {remainingAmount(selectedOverdueInvoice) > 0 && selectedOverdueInvoice.status !== "cancelled" ? (
                <section className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                  <h3 className="mb-3 text-sm font-bold text-slate-900">Enregistrer un règlement</h3>
                  <form onSubmit={(event) => submitAction(event, recordSubscriptionPaymentAction, selectedOverdueInvoice.id)} className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="invoiceId" value={selectedOverdueInvoice.id} />
                    <input type="hidden" name="idempotencyKey" value={paymentRequestKey} />
                    <label className={labelClass}>Montant à recevoir (TND)<input className={inputClass} type="number" name="amount" min="0.001" max={remainingAmount(selectedOverdueInvoice).toFixed(3)} step="0.001" defaultValue={remainingAmount(selectedOverdueInvoice).toFixed(3)} required /></label>
                    <label className={labelClass}>Mode de paiement<select className={inputClass} name="paymentMethod" defaultValue="cash"><option value="cash">Espèces</option><option value="bank_transfer">Virement bancaire</option></select></label>
                    <label className={labelClass}>Date de réception<input className={inputClass} type="datetime-local" name="receivedAt" /></label>
                    <label className={labelClass}>Référence / reçu<input className={inputClass} name="reference" maxLength={160} /></label>
                    <label className={labelClass + " sm:col-span-2"}>Note interne<input className={inputClass} name="note" maxLength={1000} /></label>
                    <div className="flex justify-end gap-2 sm:col-span-2">
                      <button type="button" onClick={() => setShowOverdueModal(false)} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600">Fermer</button>
                      <button disabled={busy} className="h-10 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white disabled:opacity-50">{busy ? t.loading : "Enregistrer le paiement"}</button>
                    </div>
                  </form>
                </section>
              ) : <p className="rounded-lg bg-emerald-50 p-4 text-sm font-medium text-emerald-800">Cette échéance est intégralement réglée ou annulée.</p>}
            </div>
          </section>
        </div>
      ) : null}

      {feedback ? <p role="status" className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">{feedback}</p> : null}

      <section className="grid min-h-[620px] gap-4 xl:grid-cols-[minmax(300px,0.82fr)_minmax(0,1.55fr)]">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="space-y-3 border-b border-slate-100 p-4">
            <div className="flex items-center justify-between"><h2 className="font-semibold text-slate-900">{t.merchants}</h2><span className="text-xs text-slate-500">{filteredMerchants.length} / {merchants.length}</span></div>
            <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3"><Search className="size-4 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} className="min-w-0 flex-1 text-sm outline-none" /></label>
            <div className="grid grid-cols-2 gap-2">
              <select aria-label={t.allOffers} value={offerFilter} onChange={(event) => setOfferFilter(event.target.value)} className={inputClass}>
                <option value="all">{t.allOffers}</option>{offers.map((offer) => <option key={offer} value={offer}>{offer}</option>)}
              </select>
              <select aria-label={t.allStatuses} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={inputClass}>
                <option value="all">{t.allStatuses}</option><option value="active">{t.activeStatus}</option><option value="suspended">{t.suspended}</option><option value="no_offer">{t.noOffer}</option><option value="unpaid">{t.unpaidStatus}</option><option value="overdue">{t.overdueLabel}</option>
              </select>
            </div>
          </div>
          <div className="max-h-[720px] overflow-y-auto divide-y divide-slate-100">
            {filteredMerchants.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">{t.noMerchants}</p> : filteredMerchants.map((merchant) => {
              const due = merchant.invoices.filter((invoice) => ["pending", "partial"].includes(invoice.status)).length;
              const selected = selectedMerchant?.id === merchant.id;
              return <button key={merchant.id} type="button" onClick={() => { setSelectedMerchantId(merchant.id); setOpenPaymentFor(null); setFeedback(""); }} className={"w-full p-4 text-start transition hover:bg-slate-50 " + (selected ? "bg-blue-50/70 ring-1 ring-inset ring-blue-200" : "bg-white")}>
                <div className="flex items-start justify-between gap-3"><span className="min-w-0 truncate text-sm font-semibold text-slate-900">{merchant.name}</span><span className={"shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold " + (merchant.subscription_status === "active" ? "bg-emerald-50 text-emerald-700" : merchant.offer_name ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-700")}>{merchant.subscription_status === "active" ? t.activeStatus : merchant.offer_name ? t.suspended : t.noOffer}</span></div>
                <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500"><span className="truncate">{merchant.offer_name ?? t.noOffer}</span><span>{due > 0 ? `${due} · ${t.unpaidStatus}` : ""}</span></div>
              </button>;
            })}
          </div>
        </div>

        <div className="min-w-0">
          {!selectedMerchant ? (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <Store className="mb-3 size-8 text-slate-300" /><h2 className="font-semibold text-slate-800">{t.selectMerchant}</h2><p className="mt-1 max-w-sm text-sm text-slate-500">{t.subtitle}</p>
            </div>
          ) : (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <header className="border-b border-slate-100 p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t.details}</p><h2 className="mt-1 text-xl font-bold text-slate-950">{selectedMerchant.name}</h2><p className="mt-1 text-sm text-slate-500">{selectedMerchant.offer_name ?? t.noOffer} {selectedMerchant.offer_name ? `· ${selectedMerchant.billing_interval === "annual" ? t.annual : t.monthly}` : ""}</p></div>
                  {selectedMerchant.subscription_status === "active" ? <span className="w-fit rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">{t.activeStatus}</span> : <span className="w-fit rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">{selectedMerchant.offer_name ? t.suspended : t.noOffer}</span>}
                </div>
                {selectedMerchant.starts_on ? <p className="mt-3 flex items-center gap-2 text-xs text-slate-500"><CalendarDays className="size-3.5" /> {t.startsOn}: {date(selectedMerchant.starts_on)}</p> : null}
                {!selectedMerchant.offer_name ? <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{t.noOfferAssigned} <Link className="ms-1 font-semibold underline" href={`/${locale}/super-admin/offers`}>{t.assignOffer}</Link></div> : null}
              </header>



              <div className="p-5">
                <div className="mb-4 flex items-center justify-between"><h3 className="font-semibold text-slate-900">{t.invoices}</h3><span className="text-xs text-slate-500">{selectedMerchant.invoices.length}</span></div>
                {selectedMerchant.invoices.length === 0 ? <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">{t.noInvoices}</p> : <div className="space-y-3">
                  {selectedMerchant.invoices.map((invoice) => {
                    const paid = paidAmount(invoice); const remaining = Math.max(0, invoice.total_amount - paid); const status = invoiceStatus(invoice);
                    const statusClass = status === "paid" ? "bg-emerald-50 text-emerald-700" : status === "overdue" ? "bg-rose-50 text-rose-700" : status === "partial" ? "bg-amber-50 text-amber-700" : status === "cancelled" ? "bg-slate-100 text-slate-500" : "bg-blue-50 text-blue-700";
                    return <article key={invoice.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-slate-900">{t.invoice} · {invoice.offer_name}</span><span className="rounded-full bg-sky-50 px-2 py-1 text-[10px] font-semibold text-sky-700">{invoice.generation_source === "manual" ? t.manualInvoice : t.automaticInvoice}</span><span className={"rounded-full px-2 py-1 text-[10px] font-semibold " + statusClass}>{statusLabel(status)}</span></div><p className="mt-1 text-xs text-slate-500">{date(invoice.period_start)} – {date(invoice.period_end)} · {t.due} {date(invoice.due_date)}</p></div>
                        <div className="grid grid-cols-3 gap-3 text-start sm:min-w-[280px]"><Amount label={t.total} value={money(invoice.total_amount)} /><Amount label={t.paid} value={money(paid)} /><Amount label={t.remaining} value={money(remaining)} /></div>
                      </div>
                      {invoice.payments.length > 0 ? <div className="mt-4 border-t border-slate-100 pt-3"><p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">{t.history}</p><div className="space-y-2">{invoice.payments.map((payment) => <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><div className="flex flex-wrap items-center gap-2">{payment.status === "confirmed" ? <CheckCircle2 className="size-3.5 text-emerald-600" /> : <XCircle className="size-3.5 text-slate-400" />}<strong className="text-slate-800">{money(payment.amount)} TND</strong><span className="text-slate-500">{payment.payment_method === "cash" ? t.cash : t.transfer}</span><span className="text-slate-400">{date(payment.received_at.slice(0, 10))}</span>{payment.reference ? <span className="text-slate-500">{payment.reference}</span> : null}{payment.status === "voided" ? <span className="text-rose-600">{t.voided}{payment.void_reason ? " · " + payment.void_reason : ""}</span> : null}</div>{payment.status === "confirmed" ? <button type="button" disabled={busy} onClick={() => voidPayment(payment)} className="font-semibold text-rose-600 hover:underline">{t.void}</button> : null}</div>)}</div></div> : null}
                      {remaining > 0 && invoice.status !== "cancelled" ? <div className="mt-4"><button type="button" onClick={() => setOpenPaymentFor(openPaymentFor === invoice.id ? null : invoice.id)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-blue-200 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50"><Banknote className="size-4" /> {t.recordPayment}<ChevronDown className="size-3.5" /></button>
                        {openPaymentFor === invoice.id ? <form onSubmit={(event) => submitAction(event, recordSubscriptionPaymentAction, invoice.id)} className="mt-3 grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2"><input type="hidden" name="invoiceId" value={invoice.id} />
                          <label className={labelClass}>{t.amount}<input className={inputClass} type="number" name="amount" min="0.001" max={remaining.toFixed(3)} step="0.001" defaultValue={remaining.toFixed(3)} required /></label>
                          <label className={labelClass}>{t.method}<select className={inputClass} name="paymentMethod" defaultValue="cash"><option value="cash">{t.cash}</option><option value="bank_transfer">{t.transfer}</option></select></label>
                          <label className={labelClass}>{t.receivedAt}<input className={inputClass} type="datetime-local" name="receivedAt" /></label>
                          <label className={labelClass}>{t.reference}<input className={inputClass} name="reference" maxLength={160} /></label>
                          <label className={labelClass + " sm:col-span-2"}>{t.note}<input className={inputClass} name="note" maxLength={1000} /></label>
                          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setOpenPaymentFor(null)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600">{t.cancel}</button><button disabled={busy} className="h-9 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white disabled:opacity-50">{busy ? t.loading : t.save}</button></div>
                        </form> : null}</div> : null}
                    </article>;
                  })}
                </div>}
              </div>
            </section>
          )}
        </div>
      </section>
      <p className="text-xs leading-5 text-slate-400">{isArabic ? "الفواتير هنا سجلات داخلية لمتابعة الخلاص، موش فواتير جبائية. الدفع المتاح حالياً: كاش أو تحويل بنكي." : "Les factures sont des enregistrements internes de suivi, pas des factures fiscales. Les modes de paiement disponibles actuellement sont les espèces et le virement bancaire."}</p>
    </main>
  );
}

function Metric({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
  return <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4"><div className="grid size-9 place-items-center rounded-lg bg-slate-50 text-slate-500">{icon}</div><div><p className="text-xs text-slate-500">{label}</p><p className="mt-0.5 text-xl font-bold tabular-nums text-slate-950">{value}</p></div></div>;
}
function MoneyMetric({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return <div className={"rounded-xl border p-4 " + (danger ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-white")}><p className={"text-xs " + (danger ? "text-rose-700" : "text-slate-500")}>{label}</p><p className={"mt-1 text-xl font-bold tabular-nums " + (danger ? "text-rose-700" : "text-slate-950")}>{value}</p></div>;
}
function Info({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-semibold text-slate-800">{value}</p></div>;
}
function Amount({ label, value }: { label: string; value: string }) {
  return <div><p className="text-[10px] text-slate-400">{label}</p><p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{value}</p></div>;
}
