"use client";

import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BadgePercent, Check, CircleDollarSign, Edit3, Gift, Plus, Search, Store, Tag, Trash2, X } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";
import { MERCHANT_FEATURES } from "@/features/subscriptions/types/merchant-features";
import {
  assignSubscriptionOfferAction,
  deleteSubscriptionOfferAction,
  saveSubscriptionOfferAction,
  setSubscriptionOfferStatusAction,
} from "@/features/super-admin/actions/manage-subscription-offers";

type AdminOffer = {
  id: string;
  name: string;
  description: string;
  features: string[];
  monthly_price: number;
  annual_price: number;
  monthly_discount_percent: number;
  annual_discount_percent: number;
  max_programs: number | null;
  max_customers: number | null;
  offer_type: "standard" | "custom";
  tenant_id: string | null;
  tenant_name: string | null;
  is_active: boolean;
  created_at: string;
};

type MerchantOption = { id: string; name: string };
type OfferAssignment = { tenant_id: string; offer_id: string; billing_interval: "monthly" | "annual"; status: "active" | "suspended"; starts_on: string; assigned_at: string; tenant_name: string };

type Draft = {
  id: string;
  name: string;
  description: string;
  features: string[];
  monthlyPrice: string;
  annualPrice: string;
  monthlyDiscount: string;
  annualDiscount: string;
  maxPrograms: string;
  maxCustomers: string;
  maxProgramsUnlimited: boolean;
  maxCustomersUnlimited: boolean;
  offerType: "standard" | "custom";
  tenantId: string;
  billingInterval: "monthly" | "annual";
  startsOn: string;
  isActive: boolean;
};

const emptyDraft: Draft = {
  id: "",
  name: "",
  description: "",
  features: ["dashboard"],
  monthlyPrice: "0",
  annualPrice: "0",
  monthlyDiscount: "0",
  annualDiscount: "0",
  maxPrograms: "1",
  maxCustomers: "100",
  maxProgramsUnlimited: false,
  maxCustomersUnlimited: false,
  offerType: "standard",
  tenantId: "",
  billingInterval: "monthly",
  startsOn: "",
  isActive: true,
};

const inputClass = "mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "block text-sm font-medium text-slate-700";

export function SubscriptionOffersManagement({
  offers,
  merchants,
  assignments,
  defaultStartDate,
  locale,
  initialCustomTenantId = null,
}: {
  offers: AdminOffer[];
  merchants: MerchantOption[];
  assignments: OfferAssignment[];
  defaultStartDate: string;
  locale: Locale;
  initialCustomTenantId?: string | null;
}) {
  const router = useRouter();
  const isArabic = locale === "ar-TN";
  const t = isArabic ? {
    title: "إدارة العروض",
    subtitle: "أنشئ عروض الاشتراك وعدّلها وتصرّف فيها.",
    add: "إضافة عرض",
    standard: "عرض عام",
    custom: "عرض مخصّص",
    active: "نشط",
    inactive: "معطّل",
    all: "الكل",
    search: "ابحث عن عرض...",
    noOffers: "ما فماش عروض. أضف أول عرض.",
    edit: "تعديل",
    disable: "تعطيل",
    enable: "تفعيل",
    remove: "حذف",
    monthly: "شهري",
    annual: "سنوي",
    features: "الخصائص",
    limits: "حدود الاستعمال",
    maxPrograms: "أقصى عدد برامج الوفاء",
    maxCustomers: "أقصى عدد حرفاء مسجلين",
    unlimited: "غير محدود",
    unlimitedHint: "فعّل الاختيار هذا باش ما يكونش فما سقف.",
    noFeatures: "ما فماش خصائص مضافة.",
    createTitle: "إنشاء عرض",
    editTitle: "تعديل العرض",
    name: "اسم العرض",
    description: "الوصف",
    featuresHelp: "اختار الخصائص اللي يشملها العرض. إضافة الحريف يدوياً تستحق إدارة الحرفاء. تخصيص التسجيل يستحق زادة تخصيص البطاقة والتسجيل عبر QR، والتثبيت يستحق تخصيص البطاقة.",
    assign: "تعيين العرض",
    assignToMerchant: "تعيين لتاجر",
    billingInterval: "طريقة الدفع",
    monthlyPrice: "السعر الشهري (د.ت)",
    annualPrice: "السعر السنوي (د.ت)",
    monthlyDiscount: "تخفيض الشهري (%)",
    annualDiscount: "تخفيض السنوي (%)",
    discountHint: "خليها 0 كان ما فماش تخفيض.",
    type: "نوع العرض",
    chooseMerchant: "اختار المحل",
    status: "الحالة",
    publish: "نشط",
    save: "حفظ العرض",
    saving: "جاري الحفظ...",
    cancel: "إلغاء",
    deleteConfirm: "تحب تحذف العرض هذا نهائياً؟",
    success: "تمت العملية بنجاح.",
    standardHint: "عرض ينجم يكون متاح لكل التجار في مرحلة عرض الأسعار.",
    customHint: "عرض خاص بمحل واحد، يتفعّل آلياً للمحل وما يظهرش ضمن العروض العامة.",
    priceAfter: "بعد التخفيض",
    monthlyOffers: "العروض",
    activeCount: "عروض نشطة",
    customCount: "عروض مخصّصة",
    error: "صار خطأ. عاود حاول.",
    assignedMerchants: "المحلات المرتبطة بالعرض",
    filterByOffer: "تصفية حسب العرض",
    allOffers: "كل العروض",
    noAssignedMerchants: "ما فما حتى محل مربوط بالعرض هذا.",
    startDate: "تاريخ بداية الاشتراك",
    assignOfferTitle: "تعيين عرض لمحل",
    assignOfferHelp: "اختار المحل والعرض وفترة الاشتراك وتاريخ البداية. العرض الجديد يعوّض العرض الحالي.",
    linkedShops: "المحلات المرتبطة",
    assignNew: "تعيين عرض",
    noMerchantsAvailable: "ما فماش محلات متاحة.",
  } : {
    title: "Gestion des offres",
    subtitle: "Créez, personnalisez et gérez les offres d'abonnement Fidigo.",
    add: "Créer une offre",
    standard: "Offre standard",
    custom: "Offre personnalisée",
    active: "Active",
    inactive: "Désactivée",
    all: "Toutes",
    search: "Rechercher une offre...",
    noOffers: "Aucune offre pour le moment. Créez votre première offre.",
    edit: "Modifier",
    disable: "Désactiver",
    enable: "Activer",
    remove: "Supprimer",
    monthly: "Mensuel",
    annual: "Annuel",
    features: "Fonctionnalités",
    limits: "Limites d'utilisation",
    maxPrograms: "Nombre maximum de programmes de fidélité",
    maxCustomers: "Nombre maximum de clients inscrits",
    unlimited: "Illimité",
    unlimitedHint: "Cochez cette option pour ne fixer aucune limite.",
    noFeatures: "Aucune fonctionnalité renseignée.",
    createTitle: "Créer une offre",
    editTitle: "Modifier l'offre",
    name: "Nom de l'offre",
    description: "Description",
    featuresHelp: "Cochez uniquement les fonctionnalités incluses. L'ajout manuel nécessite la gestion des clients. La personnalisation de l'inscription nécessite aussi la personnalisation de la carte et l'inscription QR ; l'installation nécessite la personnalisation de la carte.",
    assign: "Affecter",
    assignToMerchant: "Affecter à un commerce",
    billingInterval: "Facturation",
    monthlyPrice: "Prix mensuel (TND)",
    annualPrice: "Prix annuel (TND)",
    monthlyDiscount: "Remise mensuelle (%)",
    annualDiscount: "Remise annuelle (%)",
    discountHint: "Laissez 0 si aucune remise ne s'applique.",
    type: "Type d'offre",
    chooseMerchant: "Choisir un commerce",
    status: "Statut",
    publish: "Offre active",
    save: "Enregistrer l'offre",
    saving: "Enregistrement...",
    cancel: "Annuler",
    deleteConfirm: "Supprimer définitivement cette offre ?",
    success: "Opération effectuée.",
    standardHint: "Offre générale qui pourra être affichée à tous les commerçants.",
    customHint: "Offre réservée à un seul commerce : elle lui est affectée automatiquement et reste invisible dans le catalogue public.",
    priceAfter: "Prix remisé",
    monthlyOffers: "Offres",
    activeCount: "Offres actives",
    customCount: "Offres personnalisées",
    error: "Une erreur est survenue. Réessayez.",
    assignedMerchants: "Commerces abonnés à cette offre",
    filterByOffer: "Filtrer par offre",
    allOffers: "Toutes les offres",
    noAssignedMerchants: "Aucun commerce n’est encore associé à cette offre.",
    startDate: "Date de début de l’abonnement",
    assignOfferTitle: "Attribuer une offre à un commerce",
    assignOfferHelp: "Choisissez le commerce, l’offre, la périodicité et la date de début. Cette affectation remplacera l’offre actuelle du commerce.",
    linkedShops: "Commerces associés",
    assignNew: "Attribuer une offre",
    noMerchantsAvailable: "Aucun commerce disponible.",
  };

  const [dialogOpen, setDialogOpen] = useState(false);
  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const [expandedOfferId, setExpandedOfferId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("all");
  const [selectedOfferId, setSelectedOfferId] = useState("all");

  const visibleOffers = offers.filter((offer) => {
    const matchesSearch = [offer.name, offer.description, offer.tenant_name ?? ""]
      .some((value) => value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
    const matchesFilter = filter === "all" || (filter === "active" ? offer.is_active : !offer.is_active);
    return matchesSearch && matchesFilter && (selectedOfferId === "all" || offer.id === selectedOfferId);
  });

  const activeCount = offers.filter((offer) => offer.is_active).length;
  const customCount = offers.filter((offer) => offer.offer_type === "custom").length;

  function openCreate() {
    setDraft({
      ...emptyDraft,
      offerType: initialCustomTenantId ? "custom" : "standard",
      tenantId: initialCustomTenantId ?? "",
      startsOn: defaultStartDate,
    });
    setFeedback("");
    setDialogOpen(true);
  }

  function openEdit(offer: AdminOffer) {
    setDraft({
      id: offer.id,
      name: offer.name,
      description: offer.description,
      features: [...(offer.features ?? [])],
      monthlyPrice: String(offer.monthly_price),
      annualPrice: String(offer.annual_price),
      monthlyDiscount: String(offer.monthly_discount_percent ?? 0),
      annualDiscount: String(offer.annual_discount_percent ?? 0),
      maxPrograms: offer.max_programs == null ? "" : String(offer.max_programs),
      maxCustomers: offer.max_customers == null ? "" : String(offer.max_customers),
      maxProgramsUnlimited: offer.max_programs == null,
      maxCustomersUnlimited: offer.max_customers == null,
      offerType: offer.offer_type,
      tenantId: offer.tenant_id ?? "",
      billingInterval: assignments.find((item) => item.offer_id === offer.id)?.billing_interval ?? "monthly",
      startsOn: assignments.find((item) => item.offer_id === offer.id)?.starts_on ?? defaultStartDate,
      isActive: offer.is_active,
    });
    setFeedback("");
    setDialogOpen(true);
  }

  async function submitOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback("");
    const formData = new FormData(event.currentTarget);
    formData.set("offerId", draft.id);
    const result = await saveSubscriptionOfferAction(formData);
    setBusy(false);
    setFeedback(result.message || t.error);
    if (result.success) {
      setDialogOpen(false);
      router.refresh();
    }
  }

  async function changeStatus(offer: AdminOffer) {
    setBusy(true);
    const result = await setSubscriptionOfferStatusAction(offer.id, !offer.is_active);
    setBusy(false);
    setFeedback(result.message || t.error);
    if (result.success) router.refresh();
  }

  async function removeOffer(offer: AdminOffer) {
    if (!window.confirm(t.deleteConfirm)) return;
    setBusy(true);
    const result = await deleteSubscriptionOfferAction(offer.id);
    setBusy(false);
    setFeedback(result.message || t.error);
    if (result.success) router.refresh();
  }

  async function assignOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback("");
    const formData = new FormData(event.currentTarget);
    const result = await assignSubscriptionOfferAction(formData);
    setBusy(false);
    setFeedback(result.message || t.error);
    if (result.success) { setAssignmentOpen(false); router.refresh(); }
  }

  function toggleFeature(key: (typeof MERCHANT_FEATURES)[number]["key"], checked: boolean) {
    if (key === "dashboard" && !checked) return;
    setDraft((current) => {
      const next = new Set(current.features);
      if (checked) next.add(key);
      else next.delete(key);

      if (checked && key === "enrollment_customization") {
        next.add("branding");
        next.add("qr_enrollment");
      }
      if (checked && key === "pwa_install") next.add("branding");
      if (checked && key === "manual_customer_add") next.add("customers");
      if (!checked && key === "branding") {
        next.delete("enrollment_customization");
        next.delete("pwa_install");
      }
      if (!checked && key === "customers") next.delete("manual_customer_add");
      if (!checked && key === "qr_enrollment") next.delete("enrollment_customization");

      return { ...current, features: [...next] };
    });
  }

  function featureLabel(key: string) {
    const feature = MERCHANT_FEATURES.find((item) => item.key === key);
    return feature ? (isArabic ? feature.ar : feature.fr) : key;
  }

  function money(value: number) {
    return new Intl.NumberFormat(isArabic ? "ar-TN" : "fr-TN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    }).format(Number(value));
  }

  function discounted(price: number, discount: number) {
    return price * (1 - discount / 100);
  }

  return (
    <main className="space-y-7" dir={isArabic ? "rtl" : "ltr"}>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700"><Tag className="size-4" /> Fidigo · Super Admin</div>
          <h1 className="text-3xl font-bold tracking-tight text-[#102033]">{t.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setAssignmentOpen(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-blue-200 bg-white px-4 text-sm font-semibold text-blue-700 transition hover:bg-blue-50">
            <Store className="size-4" /> {t.assignNew}
          </button>
          <button type="button" onClick={openCreate} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700">
            <Plus className="size-4" /> {t.add}
          </button>
        </div>
      </div>

      {feedback && !dialogOpen ? <p role="status" className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">{feedback}</p> : null}

      <section className="grid gap-4 sm:grid-cols-3">
        <SummaryCard icon={<Gift className="size-5 text-blue-600" />} label={t.monthlyOffers} value={offers.length} />
        <SummaryCard icon={<Check className="size-5 text-emerald-600" />} label={t.activeCount} value={activeCount} />
        <SummaryCard icon={<Store className="size-5 text-violet-600" />} label={t.customCount} value={customCount} />
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="flex h-11 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3">
            <Search className="size-4 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <div className="relative sm:w-48">
            <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)} className={inputClass + " mt-0 appearance-none"}>
              <option value="all">{t.all}</option>
              <option value="active">{t.active}</option>
              <option value="inactive">{t.inactive}</option>
            </select>
          </div>
          <div className="relative sm:w-56">
            <select value={selectedOfferId} onChange={(event) => setSelectedOfferId(event.target.value)} className={inputClass + " mt-0 appearance-none"}>
              <option value="all">{t.filterByOffer}: {t.allOffers}</option>
              {offers.map((offer) => <option key={offer.id} value={offer.id}>{offer.name}</option>)}
            </select>
          </div>
        </div>

        {visibleOffers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center text-sm text-slate-500">{t.noOffers}</div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {visibleOffers.map((offer) => {
              const monthlyFinal = discounted(Number(offer.monthly_price), Number(offer.monthly_discount_percent));
              const annualFinal = discounted(Number(offer.annual_price), Number(offer.annual_discount_percent));
              return (
                <article key={offer.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className={offer.offer_type === "custom" ? "rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700" : "rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700"}>
                          {offer.offer_type === "custom" ? t.custom : t.standard}
                        </span>
                        <span className={offer.is_active ? "rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700" : "rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600"}>
                          {offer.is_active ? t.active : t.inactive}
                        </span>
                      </div>
                      <h2 className="text-lg font-bold text-slate-900">{offer.name}</h2>
                      {offer.offer_type === "custom" && offer.tenant_name ? <p className="mt-1 flex items-center gap-1 text-xs font-medium text-violet-700"><Store className="size-3.5" /> {offer.tenant_name}</p> : null}
                    </div>
                    <button type="button" onClick={() => openEdit(offer)} aria-label={t.edit} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><Edit3 className="size-4" /></button>
                  </div>
                  {offer.description ? <p className="mt-3 text-sm leading-6 text-slate-600">{offer.description}</p> : null}
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <PriceBox label={t.monthly} price={Number(offer.monthly_price)} discount={Number(offer.monthly_discount_percent)} finalPrice={monthlyFinal} money={money} />
                    <PriceBox label={t.annual} price={Number(offer.annual_price)} discount={Number(offer.annual_discount_percent)} finalPrice={annualFinal} money={money} />
                  </div>
                  <div className="mt-4 grid gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 sm:grid-cols-2 text-sm">
                    <p><span className="font-medium text-slate-600">{t.maxPrograms} :</span> <span className="font-semibold text-slate-900">{offer.max_programs == null ? t.unlimited : offer.max_programs.toLocaleString(isArabic ? "ar-TN" : "fr-FR")}</span></p>
                    <p><span className="font-medium text-slate-600">{t.maxCustomers} :</span> <span className="font-semibold text-slate-900">{offer.max_customers == null ? t.unlimited : offer.max_customers.toLocaleString(isArabic ? "ar-TN" : "fr-FR")}</span></p>
                  </div>
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t.features}</p>
                    {offer.features?.length ? (
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {offer.features.map((feature) => <li key={feature} className="flex items-start gap-2 text-sm text-slate-700"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />{featureLabel(feature)}</li>)}
                      </ul>
                    ) : <p className="text-sm text-slate-400">{t.noFeatures}</p>}
                  </div>
                  <div className="mt-5 flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-700">{t.linkedShops}</p>
                      <p className="text-xs text-slate-500">{assignments.filter((item) => item.offer_id === offer.id).length} · {t.assignedMerchants}</p>
                    </div>
                    <button type="button" onClick={() => setExpandedOfferId(expandedOfferId === offer.id ? null : offer.id)} className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                      {expandedOfferId === offer.id ? t.cancel : t.linkedShops}
                    </button>
                  </div>
                  {expandedOfferId === offer.id ? (
                    <div className="mt-2 rounded-lg border border-slate-100 p-3">
                      {assignments.some((item) => item.offer_id === offer.id) ? (
                        <ul className="space-y-2">
                          {assignments.filter((item) => item.offer_id === offer.id).map((item) => (
                            <li key={item.tenant_id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                              <span className="flex min-w-0 items-center gap-2 font-medium text-slate-800"><Store className="size-3.5 shrink-0 text-slate-400" />{item.tenant_name}</span>
                              <span className="text-xs text-slate-500">{item.billing_interval === "annual" ? t.annual : t.monthly} · {item.starts_on}</span>
                              <span className={item.status === "active" ? "rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700" : "rounded-full bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700"}>{item.status === "active" ? t.active : t.inactive}</span>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="text-sm text-slate-500">{t.noAssignedMerchants}</p>}
                    </div>
                  ) : null}
                  <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                    <button type="button" disabled={busy} onClick={() => void changeStatus(offer)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{offer.is_active ? t.disable : t.enable}</button>
                    <button type="button" disabled={busy} onClick={() => void removeOffer(offer)} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="size-3.5" /> {t.remove}</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {assignmentOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setAssignmentOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="assign-dialog-title" className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div><h2 id="assign-dialog-title" className="text-xl font-bold text-slate-900">{t.assignOfferTitle}</h2><p className="mt-1 text-sm leading-6 text-slate-500">{t.assignOfferHelp}</p></div>
              <button type="button" disabled={busy} onClick={() => setAssignmentOpen(false)} aria-label={t.cancel} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="size-5" /></button>
            </div>
            <form onSubmit={assignOffer} className="space-y-4">
              <label className={labelClass}>{t.chooseMerchant}
                <select name="tenantId" required defaultValue="" className={inputClass}><option value="" disabled>{t.chooseMerchant}</option>{merchants.map((merchant) => <option key={merchant.id} value={merchant.id}>{merchant.name}</option>)}</select>
              </label>
              <label className={labelClass}>{t.filterByOffer}
                <select name="offerId" required defaultValue="" className={inputClass}><option value="" disabled>{t.allOffers}</option>{offers.filter((offer) => offer.offer_type === "standard" && offer.is_active).map((offer) => <option key={offer.id} value={offer.id}>{offer.name} · {money(discounted(offer.monthly_price, offer.monthly_discount_percent))} TND / mois</option>)}</select>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>{t.billingInterval}<select name="billingInterval" defaultValue="monthly" className={inputClass}><option value="monthly">{t.monthly}</option><option value="annual">{t.annual}</option></select></label>
                <label className={labelClass}>{t.startDate}<input type="date" name="startsOn" required defaultValue={defaultStartDate} className={inputClass} /></label>
              </div>
              {feedback ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{feedback}</p> : null}
              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 pt-4 sm:flex-row">
                <button type="button" disabled={busy} onClick={() => setAssignmentOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">{t.cancel}</button>
                <button type="submit" disabled={busy || !merchants.length || !offers.some((offer) => offer.offer_type === "standard" && offer.is_active)} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? t.saving : t.assign}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {dialogOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setDialogOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="offer-dialog-title" className="my-5 max-h-[calc(100vh-2.5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
            <div className="mb-6 flex items-start justify-between gap-3">
              <div>
                <h2 id="offer-dialog-title" className="text-xl font-bold text-slate-900">{draft.id ? t.editTitle : t.createTitle}</h2>
                <p className="mt-1 text-sm text-slate-500">{draft.offerType === "custom" ? t.customHint : t.standardHint}</p>
              </div>
              <button type="button" disabled={busy} onClick={() => setDialogOpen(false)} aria-label={t.cancel} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="size-5" /></button>
            </div>

            <form onSubmit={submitOffer} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>{t.type}
                  <select name="offerType" value={draft.offerType} onChange={(event) => setDraft((current) => ({ ...current, offerType: event.target.value as Draft["offerType"], tenantId: event.target.value === "standard" ? "" : current.tenantId }))} className={inputClass}>
                    <option value="standard">{t.standard}</option>
                    <option value="custom">{t.custom}</option>
                  </select>
                </label>
                {draft.offerType === "custom" ? (
                  <label className={labelClass}>{t.chooseMerchant}
                    <select name="tenantId" required value={draft.tenantId} onChange={(event) => setDraft((current) => ({ ...current, tenantId: event.target.value }))} className={inputClass}>
                      <option value="">{t.chooseMerchant}</option>
                      {merchants.map((merchant) => <option key={merchant.id} value={merchant.id}>{merchant.name}</option>)}
                    </select>
                  </label>
                ) : <input type="hidden" name="tenantId" value="" />}
                {draft.offerType === "custom" ? (
                  <>
                    <label className={labelClass}>{t.billingInterval}
                      <select name="billingInterval" value={draft.billingInterval} onChange={(event) => setDraft((current) => ({ ...current, billingInterval: event.target.value as Draft["billingInterval"] }))} className={inputClass}>
                        <option value="monthly">{t.monthly}</option>
                        <option value="annual">{t.annual}</option>
                      </select>
                    </label>
                    <label className={labelClass}>{t.startDate}
                      <input type="date" name="startsOn" required value={draft.startsOn} onChange={(event) => setDraft((current) => ({ ...current, startsOn: event.target.value }))} className={inputClass} />
                    </label>
                  </>
                ) : <input type="hidden" name="startsOn" value={defaultStartDate} />}
                <label className={labelClass + " sm:col-span-2"}>{t.name}
                  <input name="name" required minLength={2} maxLength={120} value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} className={inputClass} />
                </label>
                <label className={labelClass + " sm:col-span-2"}>{t.description}
                  <textarea name="description" rows={3} maxLength={1000} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                </label>
                <fieldset className="sm:col-span-2 rounded-xl border border-slate-200 p-4">
                  <legend className={labelClass + " px-1"}>{t.features}</legend>
                  <p className="mb-3 text-xs text-slate-500">{t.featuresHelp}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {MERCHANT_FEATURES.map((feature) => (
                      <label key={feature.key} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-100 p-3 text-sm text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/40">
                        <input
                          type="checkbox"
                          name="features"
                          value={feature.key}
                          checked={draft.features.includes(feature.key)}
                          onChange={(event) => toggleFeature(feature.key, event.target.checked)}
                          className="mt-0.5 size-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="min-w-0">
                          <span className="block font-medium">{isArabic ? feature.ar : feature.fr}</span>
                          {!isArabic ? <span className="mt-0.5 block text-xs text-slate-500">{feature.descriptionFr}</span> : null}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>

              <fieldset className="rounded-xl border border-slate-200 p-4">
                <legend className={labelClass + " px-1"}>{t.limits}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>{t.maxPrograms}
                      <input name="maxPrograms" type="number" min="1" max="1000000" step="1" value={draft.maxPrograms} disabled={draft.maxProgramsUnlimited} onChange={(event) => setDraft((current) => ({ ...current, maxPrograms: event.target.value }))} className={inputClass} />
                    </label>
                    <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">
                      <input name="maxProgramsUnlimited" type="checkbox" value="true" checked={draft.maxProgramsUnlimited} onChange={(event) => setDraft((current) => ({ ...current, maxProgramsUnlimited: event.target.checked }))} className="size-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                      {t.unlimited}
                    </label>
                  </div>
                  <div>
                    <label className={labelClass}>{t.maxCustomers}
                      <input name="maxCustomers" type="number" min="1" max="100000000" step="1" value={draft.maxCustomers} disabled={draft.maxCustomersUnlimited} onChange={(event) => setDraft((current) => ({ ...current, maxCustomers: event.target.value }))} className={inputClass} />
                    </label>
                    <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">
                      <input name="maxCustomersUnlimited" type="checkbox" value="true" checked={draft.maxCustomersUnlimited} onChange={(event) => setDraft((current) => ({ ...current, maxCustomersUnlimited: event.target.checked }))} className="size-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                      {t.unlimited}
                    </label>
                  </div>
                </div>
                <p className="mt-3 text-xs text-slate-500">{t.unlimitedHint}</p>
              </fieldset>

              <div className="rounded-xl border border-slate-200 p-4">
                <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800"><CircleDollarSign className="size-4 text-blue-600" /> {t.monthly} / {t.annual}</div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelClass}>{t.monthlyPrice}
                    <input name="monthlyPrice" type="number" min="0" max="1000000" step="0.001" required value={draft.monthlyPrice} onChange={(event) => setDraft((current) => ({ ...current, monthlyPrice: event.target.value }))} className={inputClass} />
                  </label>
                  <label className={labelClass}>{t.annualPrice}
                    <input name="annualPrice" type="number" min="0" max="1000000" step="0.001" required value={draft.annualPrice} onChange={(event) => setDraft((current) => ({ ...current, annualPrice: event.target.value }))} className={inputClass} />
                  </label>
                  <label className={labelClass}><span className="flex items-center gap-1.5"><BadgePercent className="size-4 text-emerald-600" /> {t.monthlyDiscount}</span>
                    <input name="monthlyDiscount" type="number" min="0" max="100" step="0.01" value={draft.monthlyDiscount} onChange={(event) => setDraft((current) => ({ ...current, monthlyDiscount: event.target.value }))} className={inputClass} />
                  </label>
                  <label className={labelClass}><span className="flex items-center gap-1.5"><BadgePercent className="size-4 text-emerald-600" /> {t.annualDiscount}</span>
                    <input name="annualDiscount" type="number" min="0" max="100" step="0.01" value={draft.annualDiscount} onChange={(event) => setDraft((current) => ({ ...current, annualDiscount: event.target.value }))} className={inputClass} />
                  </label>
                </div>
                <p className="mt-3 text-xs text-slate-500">{t.discountHint}</p>
              </div>

              <label className="flex items-center gap-3 rounded-lg bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700">
                <input type="hidden" name="isActive" value={String(draft.isActive)} />
                <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft((current) => ({ ...current, isActive: event.target.checked }))} className="size-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                {t.publish}
              </label>
              {feedback ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{feedback}</p> : null}
              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 pt-4 sm:flex-row">
                <button type="button" disabled={busy} onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">{t.cancel}</button>
                <button type="submit" disabled={busy || (draft.offerType === "custom" && !draft.tenantId)} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? t.saving : t.save}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </main>
  );
}

function SummaryCard({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-3">{icon}</div><p className="text-2xl font-bold tabular-nums text-slate-900">{value}</p><p className="mt-1 text-sm text-slate-500">{label}</p></div>;
}

function PriceBox({ label, price, discount, finalPrice, money }: { label: string; price: number; discount: number; finalPrice: number; money: (value: number) => string }) {
  return <div className="rounded-lg bg-slate-50 p-3">
    <p className="text-xs font-medium text-slate-500">{label}</p>
    {discount > 0 ? <><p className="mt-1 text-xs text-slate-400 line-through">{money(price)} TND</p><p className="text-lg font-bold text-slate-900">{money(finalPrice)} <span className="text-xs font-medium">TND</span></p><span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><BadgePercent className="size-3.5" /> -{discount}%</span></> : <p className="mt-1 text-lg font-bold text-slate-900">{money(price)} <span className="text-xs font-medium">TND</span></p>}
  </div>;
}
