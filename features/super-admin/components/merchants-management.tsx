"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createMerchantAction, type CreateMerchantState } from "@/features/super-admin/actions/create-merchant";
import { updateMerchantStatusAction, type UpdateMerchantStatusState } from "@/features/super-admin/actions/update-merchant-status";
import { assignSubscriptionOfferAction } from "@/features/super-admin/actions/manage-subscription-offers";
import { startAdminMerchantWorkspaceAction } from "@/features/super-admin/actions/merchant-workspace";
import { Search, Store, ShieldCheck, Clock3, Ban, X, Users, ExternalLink, Activity, Gift, Layers3 } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";
import { getAdminDictionary } from "@/lib/i18n/admin-dictionaries";

export type AdminMerchant = {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string;
  ownerName: string;
  ownerStatus: string;
  programName: string;
  programType: string | null;
  programActive: boolean;
  customerCount: number;
  subscriptionOfferId: string;
  subscriptionOfferName: string | null;
  billingInterval: string;
  subscriptionStatus: string;
};

type AdminOfferOption = { id: string; name: string; offerType: "standard" | "custom"; tenantId: string | null };

type PlatformStats = {
  totalCustomers: number;
  totalTransactions: number;
  totalRedemptions: number;
  activePrograms: number;
};

export function MerchantsManagement({ merchants, locale, platformStats, assignableOffers, customOffers, defaultStartDate }: { merchants: AdminMerchant[]; locale: Locale; platformStats: PlatformStats; assignableOffers: AdminOfferOption[]; customOffers: AdminOfferOption[]; defaultStartDate: string }) {
  const t = getAdminDictionary(locale);
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [offerTypeDraft, setOfferTypeDraft] = useState<"standard" | "custom">("standard");
  const initialCreateState: CreateMerchantState = { success: false, message: "" };
  const [createState, createAction, isCreating] = useActionState(createMerchantAction, initialCreateState);
  const [refreshPending, startRefresh] = useTransition();
  const initialStatusState: UpdateMerchantStatusState = { success: false, message: "" };
  const [statusState, statusAction, isUpdatingStatus] = useActionState(updateMerchantStatusAction, initialStatusState);
  useEffect(() => {
    if (createState.success) {
      startRefresh(() => router.refresh());
      setDialogOpen(false);
    }
  }, [createState.success, router]);
  useEffect(() => {
    if (statusState.success) startRefresh(() => router.refresh());
  }, [statusState.success, router]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [programFilter, setProgramFilter] = useState("all");
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerFeedback, setOfferFeedback] = useState("");
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [workspaceFeedback, setWorkspaceFeedback] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(merchants[0]?.id ?? null);
  const filtered = useMemo(() => merchants.filter((merchant) => {
    const term = search.trim().toLocaleLowerCase();
    const matchesSearch = !term || [merchant.name, merchant.slug, merchant.ownerName].some((value) => value.toLocaleLowerCase().includes(term));
    const matchesStatus = statusFilter === "all" || merchant.status === statusFilter;
    const matchesProgram = programFilter === "all" || merchant.programType === programFilter;
    return matchesSearch && matchesStatus && matchesProgram;
  }), [merchants, search, statusFilter, programFilter]);
  const selected = filtered.find((merchant) => merchant.id === selectedId) ?? filtered[0] ?? null;
  const availableOffersForSelected = selected
    ? [...assignableOffers, ...customOffers.filter((offer) => offer.tenantId === selected.id)]
    : [];
  const counts = {
    total: merchants.length,
    active: merchants.filter((merchant) => merchant.status === "active").length,
    pending: merchants.filter((merchant) => merchant.status === "pending").length,
    suspended: merchants.filter((merchant) => merchant.status === "suspended").length,
  };

  async function openSelectedMerchantWorkspace() {
    if (!selected) return;
    setWorkspaceBusy(true);
    setWorkspaceFeedback("");
    const result = await startAdminMerchantWorkspaceAction(selected.id);
    setWorkspaceBusy(false);
    if (result.success) {
      router.push("/" + locale);
      router.refresh();
    } else {
      setWorkspaceFeedback(result.message);
    }
  }

  async function assignOfferToSelected(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setOfferBusy(true);
    setOfferFeedback("");
    const result = await assignSubscriptionOfferAction(new FormData(event.currentTarget));
    setOfferBusy(false);
    setOfferFeedback(result.message);
    if (result.success) startRefresh(() => router.refresh());
  }

  function statusLabel(status: string) {
    if (status === "active") return t.statusActive;
    if (status === "pending") return t.statusPending;
    if (status === "suspended") return t.statusSuspended;
    return status;
  }

  function programLabel(type: string | null) {
    if (type === "points") return t.pointsProgram;
    if (type === "stamps") return t.stampsProgram;
    return "—";
  }

  return (
    <div>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#102033]">{t.merchantsTitle}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.merchantsPageDescription}</p>
        </div>
        <button type="button" onClick={() => { setOfferTypeDraft("standard"); setDialogOpen(true); }} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700">
          <Store aria-hidden="true" className="size-4" /> {t.addMerchant}
        </button>
      </div>


      {dialogOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isCreating) setDialogOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="create-merchant-title" className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div><h2 id="create-merchant-title" className="text-xl font-bold text-slate-900">{t.createMerchantTitle}</h2><p className="mt-1 text-sm text-slate-500">{t.createMerchantDescription}</p></div>
              <button type="button" disabled={isCreating} onClick={() => setDialogOpen(false)} aria-label={t.close} className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><X className="size-4" /></button>
            </div>
            <form action={createAction} className="space-y-5">
              <input type="hidden" name="programType" value="stamps" />
              <input type="hidden" name="programName" value="Programme de fidélité" />
              <input type="hidden" name="pointsPerTnd" value="1" />
              <input type="hidden" name="stampsTarget" value="10" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.merchantNameLabel}><input name="merchantName" required minLength={2} maxLength={120} className={fieldClass} placeholder={t.merchantNamePlaceholder} /></Field>
                <Field label={t.merchantSlugLabel}><input name="slug" minLength={3} maxLength={64} pattern="[a-z0-9][a-z0-9-]{1,62}[a-z0-9]" className={fieldClass} placeholder={t.merchantSlugPlaceholder} /></Field>
                <Field label={t.ownerNameLabel}><input name="ownerName" required maxLength={120} className={fieldClass} placeholder={t.ownerNamePlaceholder} /></Field>
                <Field label={t.ownerPhoneLabel}><input name="phone" required inputMode="tel" dir="ltr" className={fieldClass} placeholder="20 123 456" /></Field>
              </div>

              <section className="rounded-xl border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-slate-900">{locale === "ar-TN" ? "العرض التجاري والاشتراك" : "Offre commerciale et abonnement"}</h3>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <Field label={locale === "ar-TN" ? "نوع العرض" : "Type d'offre"}>
                    <select name="offerType" value={offerTypeDraft} onChange={(event) => setOfferTypeDraft(event.target.value as "standard" | "custom")} className={fieldClass}>
                      <option value="standard">{locale === "ar-TN" ? "عرض قياسي" : "Offre standard"}</option>
                      <option value="custom">{locale === "ar-TN" ? "عرض مخصص" : "Offre personnalisée"}</option>
                    </select>
                  </Field>
                  {offerTypeDraft === "standard" ? (
                    <Field label={locale === "ar-TN" ? "اختيار العرض" : "Offre à attribuer"}>
                      <select name="offerId" required defaultValue="" className={fieldClass}>
                        <option value="" disabled>{locale === "ar-TN" ? "اختار عرض" : "Choisir une offre"}</option>
                        {assignableOffers.map((offer) => <option key={offer.id} value={offer.id}>{offer.name}</option>)}
                      </select>
                    </Field>
                  ) : (
                    <Field label={locale === "ar-TN" ? "اسم العرض المخصص" : "Nom de l'offre personnalisée"}>
                      <input name="customOfferName" required minLength={2} maxLength={120} className={fieldClass} placeholder={locale === "ar-TN" ? "مثال: عرض خاص" : "Ex. Offre sur mesure"} />
                    </Field>
                  )}
                  <Field label={locale === "ar-TN" ? "الفوترة" : "Périodicité"}>
                    <select name="billingInterval" defaultValue="monthly" className={fieldClass}>
                      <option value="monthly">{locale === "ar-TN" ? "شهري" : "Mensuelle"}</option>
                      <option value="annual">{locale === "ar-TN" ? "سنوي" : "Annuelle"}</option>
                    </select>
                  </Field>
                  <Field label={locale === "ar-TN" ? "تاريخ بداية الاشتراك" : "Date de début de l'abonnement"}>
                    <input type="date" name="startsOn" required defaultValue={defaultStartDate} className={fieldClass} />
                  </Field>
                </div>

                {offerTypeDraft === "custom" ? (
                  <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                    <Field label={locale === "ar-TN" ? "الوصف" : "Description"}>
                      <textarea name="customOfferDescription" rows={2} maxLength={1000} className={fieldClass} />
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={locale === "ar-TN" ? "السعر الشهري (د.ت)" : "Prix mensuel (TND)"}><input name="customMonthlyPrice" type="number" min="0" max="1000000" step="0.001" required className={fieldClass} defaultValue="0" /></Field>
                      <Field label={locale === "ar-TN" ? "السعر السنوي (د.ت)" : "Prix annuel (TND)"}><input name="customAnnualPrice" type="number" min="0" max="1000000" step="0.001" required className={fieldClass} defaultValue="0" /></Field>
                      <Field label={locale === "ar-TN" ? "تخفيض الشهري (%)" : "Remise mensuelle (%)"}><input name="customMonthlyDiscount" type="number" min="0" max="100" step="0.01" className={fieldClass} defaultValue="0" /></Field>
                      <Field label={locale === "ar-TN" ? "تخفيض السنوي (%)" : "Remise annuelle (%)"}><input name="customAnnualDiscount" type="number" min="0" max="100" step="0.01" className={fieldClass} defaultValue="0" /></Field>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <Field label={locale === "ar-TN" ? "أقصى عدد برامج الوفاء" : "Nombre maximum de programmes"}><input name="customMaxPrograms" type="number" min="1" max="1000000" step="1" defaultValue="1" className={fieldClass} /></Field>
                        <label className="mt-2 flex items-center gap-2 text-sm text-slate-600"><input name="customMaxProgramsUnlimited" type="checkbox" value="true" className="size-4 rounded border-slate-300 text-blue-600" />{locale === "ar-TN" ? "غير محدود" : "Illimité"}</label>
                      </div>
                      <div>
                        <Field label={locale === "ar-TN" ? "أقصى عدد حرفاء" : "Nombre maximum de clients"}><input name="customMaxCustomers" type="number" min="1" max="100000000" step="1" defaultValue="100" className={fieldClass} /></Field>
                        <label className="mt-2 flex items-center gap-2 text-sm text-slate-600"><input name="customMaxCustomersUnlimited" type="checkbox" value="true" className="size-4 rounded border-slate-300 text-blue-600" />{locale === "ar-TN" ? "غير محدود" : "Illimité"}</label>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500">{locale === "ar-TN" ? "العرض المخصص يشمل جميع الخصائص المتاحة في Fidigo." : "L'offre personnalisée inclut toutes les fonctionnalités actuellement disponibles dans Fidigo."}</p>
                  </div>
                ) : null}
                {offerTypeDraft === "standard" && assignableOffers.length === 0 ? <p className="mt-3 text-xs text-amber-700">{locale === "ar-TN" ? "ما فماش عروض قياسية نشطة. أنشئ عرضاً في إدارة العروض." : "Aucune offre standard active. Créez d'abord une offre dans Gestion des offres."}</p> : null}
              </section>
              {createState.message ? <p role="alert" className={createState.success ? "rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" : "rounded-lg bg-red-50 p-3 text-sm text-red-800"}>{createState.message}</p> : null}
              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 pt-4 sm:flex-row">
                <button type="button" disabled={isCreating} onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">{t.cancel}</button>
                <button type="submit" disabled={isCreating || refreshPending || (offerTypeDraft === "standard" && assignableOffers.length === 0)} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{isCreating ? t.creatingMerchant : t.confirmCreateMerchant}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      <section className="mb-7">
        <div className="mb-4">
          <h2 className="text-xl font-bold tracking-tight text-[#102033]">{t.platformOverviewTitle}</h2>
          <p className="mt-1 text-sm text-slate-500">{t.platformOverviewDescription}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={t.totalCustomersPlatform} value={platformStats.totalCustomers} icon={<Users className="size-5 text-blue-600" />} />
          <StatCard label={t.totalTransactions} value={platformStats.totalTransactions} icon={<Activity className="size-5 text-violet-600" />} />
          <StatCard label={t.totalRedemptions} value={platformStats.totalRedemptions} icon={<Gift className="size-5 text-amber-600" />} />
          <StatCard label={t.activePrograms} value={platformStats.activePrograms} icon={<Layers3 className="size-5 text-emerald-600" />} />
        </div>
      </section>

      <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t.totalMerchants} value={counts.total} icon={<Store className="size-5 text-blue-600" />} />
        <StatCard label={t.activeMerchants} value={counts.active} icon={<ShieldCheck className="size-5 text-emerald-600" />} />
        <StatCard label={t.pendingMerchants} value={counts.pending} icon={<Clock3 className="size-5 text-amber-600" />} />
        <StatCard label={t.suspendedMerchants} value={counts.suspended} icon={<Ban className="size-5 text-red-600" />} />
      </section>

      <div className="mb-6 grid gap-3 xl:grid-cols-[minmax(0,1.5fr)_minmax(180px,.8fr)_minmax(180px,.8fr)]">
        <label className="flex h-12 items-center gap-3 rounded-lg border border-slate-200 bg-white px-4">
          <Search aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.searchMerchants} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400" />
        </label>
        <div className="relative">
          <select aria-label={t.filterByProgram} value={programFilter} onChange={(event) => setProgramFilter(event.target.value)} className="h-12 w-full appearance-none rounded-lg border border-slate-200 bg-white px-4 pe-10 text-sm text-slate-800 outline-none">
            <option value="all">{t.allPrograms}</option>
            <option value="points">{t.pointsProgram}</option>
            <option value="stamps">{t.stampsProgram}</option>
          </select>
        </div>
        <div className="relative">
          <select aria-label={t.filterByStatus} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-12 w-full appearance-none rounded-lg border border-slate-200 bg-white px-4 pe-10 text-sm text-slate-800 outline-none">
            <option value="all">{t.allStatuses}</option>
            <option value="active">{t.statusActive}</option>
            <option value="pending">{t.statusPending}</option>
            <option value="suspended">{t.statusSuspended}</option>
          </select>
        </div>
      </div>

      <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,.9fr)]">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-4">{t.merchantColumn}</th>
                  <th className="px-4 py-4">{t.ownerColumn}</th>
                  <th className="px-4 py-4">{t.programColumn}</th>
                  <th className="px-4 py-4">{t.customersColumn}</th>
                  <th className="px-4 py-4">{t.statusColumn}</th>
                  <th className="px-4 py-4">{t.actionColumn}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((merchant) => (
                  <tr key={merchant.id} onClick={() => setSelectedId(merchant.id)} className={`cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50 ${selected?.id === merchant.id ? "bg-blue-50/40" : ""}`}>
                    <td className="px-4 py-4">
                      <p className="font-semibold text-slate-900">{merchant.name}</p>
                      <p className="mt-1 text-xs text-slate-500">{merchant.slug}</p>
                    </td>
                    <td className="px-4 py-4 text-slate-600">{merchant.ownerName}</td>
                    <td className="px-4 py-4">
                      <p className="text-slate-800">{merchant.programName}</p>
                      <p className="mt-1 text-xs text-slate-500">{programLabel(merchant.programType)}</p>
                    </td>
                    <td className="px-4 py-4 tabular-nums text-slate-700">{merchant.customerCount.toLocaleString(locale === "ar-TN" ? "ar-TN" : "fr-FR")}</td>
                    <td className="px-4 py-4"><StatusPill status={merchant.status} label={statusLabel(merchant.status)} /></td>
                    <td className="px-4 py-4"><button type="button" onClick={(event) => { event.stopPropagation(); setSelectedId(merchant.id); }} className="font-semibold text-blue-600 hover:text-blue-800">{t.inspect}</button></td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">{t.noMerchantsFound}</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">{t.merchantCount.replace("{count}", String(filtered.length))}</div>
        </div>

        <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {selected ? (
            <>
              <div className="mb-5 flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="grid size-12 shrink-0 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-blue-700"><Store className="size-5" /></div>
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-slate-900">{selected.name}</h2>
                    <p className="break-all text-xs text-slate-500">{selected.slug}</p>
                  </div>
                </div>
                <button type="button" aria-label={t.clearSelection} onClick={() => setSelectedId(null)} className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><X className="size-4" /></button>
              </div>
              <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                <Detail label={t.ownerColumn} value={selected.ownerName} />
                <Detail label={t.statusColumn} value={statusLabel(selected.status)} />
                <Detail label={t.programColumn} value={selected.programName} />
                <Detail label={t.programTypeLabel} value={programLabel(selected.programType)} />
                <Detail label={t.customersColumn} value={selected.customerCount.toLocaleString(locale === "ar-TN" ? "ar-TN" : "fr-FR")} />
                <Detail label={locale === "ar-TN" ? "العرض الحالي" : "Offre actuelle"} value={selected.subscriptionOfferName ?? (locale === "ar-TN" ? "ما فماش عرض" : "Aucune offre")} />
                <Detail label={locale === "ar-TN" ? "الفوترة" : "Facturation"} value={selected.billingInterval === "annual" ? (locale === "ar-TN" ? "سنوي" : "Annuelle") : (locale === "ar-TN" ? "شهرية" : "Mensuelle")} />
                <Detail label={t.programStateLabel} value={selected.programActive ? t.programActive : t.programInactive} />
                <Detail label={t.createdAtLabel} value={new Date(selected.createdAt).toLocaleDateString(locale === "ar-TN" ? "ar-TN" : "fr-FR")} />
              </div>
              <Link href={`/${locale}/super-admin/offers?tenantId=${selected.id}`} className="mt-4 inline-flex w-full items-center justify-center rounded-lg border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm font-semibold text-violet-800 transition hover:bg-violet-100">
                {locale === "ar-TN" ? "إنشاء عرض مخصص لهذا التاجر" : "Créer une offre personnalisée pour ce commerçant"}
              </Link>
              <form key={selected.id + selected.subscriptionOfferId} onSubmit={assignOfferToSelected} className="mt-5 rounded-xl border border-blue-100 bg-blue-50/60 p-4">
                <h3 className="text-sm font-bold text-slate-900">{locale === "ar-TN" ? "تغيير عرض الاشتراك" : "Modifier l'offre du commerçant"}</h3>
                <p className="mt-1 text-xs leading-5 text-slate-600">{locale === "ar-TN" ? "اختار عرض عام أو عرض مخصص للمحل هذا." : "Choisissez une offre standard ou une offre personnalisée créée pour ce commerce."}</p>
                <input type="hidden" name="tenantId" value={selected.id} />
                <label className="mt-3 block text-xs font-medium text-slate-700">{locale === "ar-TN" ? "العرض" : "Offre"}
                  <select name="offerId" required defaultValue={selected.subscriptionOfferId} className={fieldClass}>
                    <option value="" disabled>{locale === "ar-TN" ? "اختار عرض" : "Choisir une offre"}</option>
                    {availableOffersForSelected.map((offer) => <option key={offer.id} value={offer.id}>{offer.name}{offer.offerType === "custom" ? (locale === "ar-TN" ? " · مخصص" : " · Personnalisée") : ""}</option>)}
                  </select>
                </label>
                <label className="mt-3 block text-xs font-medium text-slate-700">{locale === "ar-TN" ? "الفوترة" : "Facturation"}
                  <select name="billingInterval" defaultValue={selected.billingInterval} className={fieldClass}>
                    <option value="monthly">{locale === "ar-TN" ? "شهري" : "Mensuelle"}</option>
                    <option value="annual">{locale === "ar-TN" ? "سنوي" : "Annuelle"}</option>
                  </select>
                </label>
                <label className="mt-3 block text-xs font-medium text-slate-700">{locale === "ar-TN" ? "تاريخ بداية الاشتراك" : "Date de début de l’abonnement"}
                  <input type="date" name="startsOn" required defaultValue={defaultStartDate} className={fieldClass} />
                </label>
                <button type="submit" disabled={offerBusy || refreshPending || availableOffersForSelected.length === 0} className="mt-3 w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{offerBusy ? (locale === "ar-TN" ? "جاري الحفظ..." : "Enregistrement...") : (locale === "ar-TN" ? "تطبيق العرض" : "Appliquer l'offre")}</button>
                {offerFeedback ? <p role="status" className={`mt-3 rounded-lg p-3 text-xs ${offerFeedback.includes("succès") || offerFeedback.includes("affectée") ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>{offerFeedback}</p> : null}
                {availableOffersForSelected.length === 0 ? <p className="mt-2 text-xs text-amber-700">{locale === "ar-TN" ? "ما فماش عروض نشطة. أنشئ عرض في إدارة العروض." : "Aucune offre active disponible. Créez une offre dans Gestion des offres."}</p> : null}
              </form>
              <button type="button" onClick={openSelectedMerchantWorkspace} disabled={workspaceBusy || selected.status !== "active"} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#14213d] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#20365f] disabled:cursor-not-allowed disabled:opacity-50">
                <ExternalLink className="size-4" /> {workspaceBusy ? (locale === "ar-TN" ? "جاري الدخول..." : "Ouverture...") : (locale === "ar-TN" ? "الدخول إلى فضاء التاجر" : "Accès à l’espace commerçant")}
              </button>
              {workspaceFeedback ? <p role="alert" className="mt-2 rounded-lg bg-red-50 p-3 text-xs text-red-800">{workspaceFeedback}</p> : null}
              {selected.status !== "active" ? <p className="mt-2 text-xs text-amber-700">{locale === "ar-TN" ? "يلزم تفعيل التاجر قبل الدخول إلى فضائه." : "Le commerçant doit être actif pour ouvrir son espace."}</p> : null}
              <p className="mt-3 text-xs leading-5 text-slate-500">{t.detailSecurityNote}</p>
              <form action={statusAction} className="mt-5 border-t border-slate-100 pt-5">
                <input type="hidden" name="tenantId" value={selected.id} />
                <input type="hidden" name="status" value={selected.status === "active" ? "suspended" : "active"} />
                <button type="submit" disabled={isUpdatingStatus || refreshPending} className={selected.status === "active" ? "w-full rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50" : "w-full rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"}>
                  {isUpdatingStatus ? t.updatingMerchantStatus : selected.status === "active" ? t.suspendMerchant : t.activateMerchant}
                </button>
                {statusState.message ? <p role="status" className={`mt-3 rounded-lg p-3 text-sm ${statusState.success ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{statusState.message}</p> : null}
              </form>
            </>
          ) : (
            <div className="flex min-h-56 flex-col items-center justify-center text-center text-slate-500">
              <Users className="mb-3 size-8" />
              <p className="text-sm">{t.selectMerchant}</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

const fieldClass = "mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>; }

function StatCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex items-center justify-between gap-3"><p className="text-sm font-medium text-slate-500">{label}</p>{icon}</div>
    <p className="mt-3 text-3xl font-bold tracking-tight text-[#102033] tabular-nums">{value.toLocaleString("fr-FR")}</p>
  </article>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 break-words font-medium text-slate-800">{value}</p></div>;
}

function StatusPill({ status, label }: { status: string; label: string }) {
  const classes = status === "active" ? "bg-emerald-100 text-emerald-800" : status === "pending" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${classes}`}>{label}</span>;
}
