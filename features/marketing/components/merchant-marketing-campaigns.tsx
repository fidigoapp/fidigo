"use client";

import { type FormEvent, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, BellRing, CalendarClock, Loader2, Megaphone, Plus, Search, Send, Users, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/config";
import { archiveMarketingCampaignAction, cancelMarketingCampaignAction, createMarketingCampaignAction, restoreMarketingCampaignAction, sendMarketingCampaignAction } from "../actions/manage-marketing-campaigns";

type Campaign = {
  id: string; title: string; message: string; target_url: string | null;
  audience_filter: { program_ids?: string[]; customer_ids?: string[]; inactive_days?: number; min_points?: number; max_points?: number; birthday_within_days?: number };
  status: string; archived_at: string | null; scheduled_at: string | null; sent_at: string | null;
  total_recipients: number; delivered_count: number; failed_count: number; created_at: string; active_subscriptions: number;
};
type Program = { id: string; name: string; programType: "points" | "stamps" };
type Customer = { id: string; full_name: string; phone: string; birth_date: string | null };
type Segment = { id: string; name: string; audience_filter: Record<string, unknown>; created_at: string };

export function MerchantMarketingCampaigns({ locale, campaigns, programs, customers, segments, stats }: {
  locale: Locale; campaigns: Campaign[]; programs: Program[]; customers: Customer[]; segments: Segment[];
  stats: { active_subscriptions: number; total_campaigns: number; total_delivered: number } | null;
}) {
  const fr = locale === "fr";
  const [open, setOpen] = useState(false);
  const [timezoneOffset, setTimezoneOffset] = useState(0);
  const [minimumSchedule, setMinimumSchedule] = useState("");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [campaignRequestId, setCampaignRequestId] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyCampaignId, setBusyCampaignId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const openCampaignModal = () => {
    setCampaignRequestId(crypto.randomUUID());
    setActionError("");
    setOpen(true);
  };

  const handleCreateCampaign = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creating || !campaignRequestId) return;
    setCreating(true);
    setActionError("");
    const formData = new FormData(event.currentTarget);
    formData.set("campaign_id", campaignRequestId);
    startTransition(async () => {
      try {
        await createMarketingCampaignAction(formData);
        setOpen(false);
        setSelectedCustomerIds([]);
        router.refresh();
      } catch (error) {
        setActionError(error instanceof Error ? error.message : (fr ? "La création a échoué." : "فشل إنشاء الحملة."));
      } finally {
        setCreating(false);
      }
    });
  };

  const handleCampaignAction = (campaignId: string, action: "cancel" | "send" | "archive" | "restore") => {
    if (busyCampaignId) return;
    setBusyCampaignId(campaignId);
    setActionError("");
    const formData = new FormData();
    formData.set("campaign_id", campaignId);
    startTransition(async () => {
      try {
        if (action === "cancel") await cancelMarketingCampaignAction(formData);
        else if (action === "send") await sendMarketingCampaignAction(formData);
        else if (action === "archive") await archiveMarketingCampaignAction(formData);
        else await restoreMarketingCampaignAction(formData);
        router.refresh();
      } catch (error) {
        setActionError(error instanceof Error ? error.message : (fr ? "L'opération a échoué." : "فشلت العملية."));
      } finally {
        setBusyCampaignId(null);
      }
    });
  };
  useEffect(() => {
    setTimezoneOffset(new Date().getTimezoneOffset());
    const minimum = new Date(Date.now() + 60_000);
    setMinimumSchedule(new Date(minimum.getTime() - minimum.getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
  }, []);

  const statusLabels: Record<string, string> = fr ? {
    draft: "Brouillon", scheduled: "Programmée", sending: "En cours", sent: "Envoyée",
    partially_sent: "Partiellement envoyée", failed: "Échec", cancelled: "Annulée",
  } : {
    draft: "مسودة", scheduled: "مبرمجة", sending: "قاعدة تتبعث", sent: "تبعثت",
    partially_sent: "تبعثت جزئياً", failed: "فشل", cancelled: "تلغات",
  };
  const filtered = useMemo(() => campaigns.filter((campaign) =>
    Boolean(campaign.archived_at) === showArchived &&
    (status === "all" || campaign.status === status) &&
    (campaign.title.toLowerCase().includes(search.toLowerCase()) || campaign.message.toLowerCase().includes(search.toLowerCase()))
  ), [campaigns, search, status, showArchived]);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const filteredCustomers = customers.filter((customer) =>
    (customer.full_name + " " + customer.phone).toLowerCase().includes(customerSearch.toLowerCase())
  );
  const formatDate = (value: string) => new Date(value).toLocaleString(fr ? "fr-FR" : "ar-TN");

  return (
    <div className="space-y-6">
      {actionError ? <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{actionError}</div> : null}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm font-medium text-primary">{fr ? "Marketing client" : "التسويق للحرفاء"}</p>
          <h1 className="font-heading text-2xl font-semibold">{fr ? "Campagnes marketing" : "الحملات التسويقية"}</h1>
          <p className="text-sm text-secondary-text">{fr ? "Créez des campagnes ciblées et suivez leurs résultats." : "حضّر حملات موجّهة وتابع نتائجها."}</p>
        </div>
        <Button onClick={openCampaignModal} className="gap-2"><Plus className="size-4" />{fr ? "Créer une campagne" : "إنشاء حملة"}</Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardHeader className="pb-2"><CardDescription>{fr ? "Campagnes créées" : "الحملات المحضّرة"}</CardDescription><CardTitle className="text-2xl">{stats?.total_campaigns ?? campaigns.length}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>{fr ? "Abonnements actifs" : "اشتراكات نشيطة"}</CardDescription><CardTitle className="text-2xl">{stats?.active_subscriptions ?? 0}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>{fr ? "Notifications délivrées" : "الإشعارات اللي وصلوا"}</CardDescription><CardTitle className="text-2xl">{stats?.total_delivered ?? campaigns.reduce((sum, item) => sum + item.delivered_count, 0)}</CardTitle></CardHeader></Card>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-4">
            <div>
              <CardTitle className="flex items-center gap-2"><BellRing className="size-5 shrink-0 text-primary" />{fr ? "Historique des campagnes" : "سجل الحملات"}</CardTitle>
              <CardDescription>{fr ? "Consultez, filtrez et gérez vos campagnes." : "شوف وصفّي وتصرّف في حملاتك."}</CardDescription>
            </div>
            <div className="grid w-full grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(220px,1fr)_auto_minmax(180px,200px)]">
              <div className="relative min-w-0">
                <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={fr ? "Rechercher..." : "بحث..."} className="h-10 w-full rounded-lg border border-border bg-background ps-9 pe-3 text-sm" />
              </div>
              <Button type="button" size="sm" variant={showArchived ? "default" : "outline"} onClick={() => { setShowArchived((value) => !value); setPage(1); }} className="h-10 w-full justify-center gap-2 whitespace-nowrap sm:w-auto"><Archive className="size-4" />{showArchived ? (fr ? "Voir les actives" : "الحملات النشيطة") : (fr ? "Archives" : "الأرشيف")}</Button>
              <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm">
                <option value="all">{fr ? "Tous les statuts" : "كل الحالات"}</option>
                {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {visible.length === 0 ? <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center"><Megaphone className="mx-auto mb-3 size-8 text-muted-foreground" /><p className="font-medium">{fr ? (showArchived ? "Aucune campagne archivée" : "Aucune campagne trouvée") : (showArchived ? "ما فماش حملات في الأرشيف" : "ما لقيناش حملات")}</p><p className="mt-1 text-sm text-secondary-text">{fr ? (showArchived ? "Les campagnes archivées apparaîtront ici." : "Créez votre première campagne avec le bouton en haut.") : (showArchived ? "الحملات المؤرشفة تظهر هنا." : "أنشئ أول حملة من الزر اللي فوق.")}</p></div> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead><tr className="border-b border-border text-start text-xs text-secondary-text"><th className="px-3 py-3 font-medium">{fr ? "Campagne" : "الحملة"}</th><th className="px-3 py-3 font-medium">{fr ? "Cible" : "الفئة"}</th><th className="px-3 py-3 font-medium">{fr ? "Date" : "التاريخ"}</th><th className="px-3 py-3 font-medium">{fr ? "Statut" : "الحالة"}</th><th className="px-3 py-3 font-medium">{fr ? "Résultats" : "النتائج"}</th><th className="px-3 py-3 text-end font-medium">{fr ? "Actions" : "إجراءات"}</th></tr></thead>
                <tbody>{visible.map((campaign) => {
                  const filter = campaign.audience_filter ?? {};
                  const targetParts = [];
                  if (filter.customer_ids?.length) targetParts.push(fr ? filter.customer_ids.length + " client(s)" : filter.customer_ids.length + " حريف");
                  if (filter.program_ids?.length) targetParts.push(fr ? filter.program_ids.length + " programme(s)" : filter.program_ids.length + " برنامج");
                  if (filter.inactive_days) targetParts.push(fr ? "Inactifs " + filter.inactive_days + " j" : "غايبين " + filter.inactive_days + " يوم");
                  if (filter.min_points !== undefined || filter.max_points !== undefined) targetParts.push(fr ? "Solde points" : "رصيد النقاط");
                  if (filter.birthday_within_days !== undefined) targetParts.push(fr ? "Anniversaire ≤ " + filter.birthday_within_days + " j" : "عيد ميلاد خلال " + filter.birthday_within_days + " يوم");
                  return <tr key={campaign.id} className="border-b border-border/70 align-top last:border-0">
                    <td className="px-3 py-4"><p className="font-semibold">{campaign.title}</p><p className="mt-1 max-w-xs truncate text-xs text-secondary-text">{campaign.message}</p></td>
                    <td className="px-3 py-4 text-secondary-text">{targetParts.length ? targetParts.join(" · ") : (fr ? "Tous les abonnés" : "كل المشتركين")}</td>
                    <td className="px-3 py-4 whitespace-nowrap text-secondary-text">{formatDate(campaign.scheduled_at ?? campaign.created_at)}</td>
                    <td className="px-3 py-4"><span className="inline-flex rounded-full bg-muted px-2.5 py-1 text-xs">{statusLabels[campaign.status] ?? campaign.status}</span></td>
                    <td className="px-3 py-4 whitespace-nowrap text-secondary-text">{campaign.total_recipients > 0 ? <>{campaign.delivered_count} {fr ? "envoyées" : "وصلوا"}<br />{campaign.failed_count} {fr ? "échecs" : "فشل"}</> : "—"}</td>
                    <td className="px-3 py-4"><div className="flex justify-end gap-2">
                      {!showArchived && campaign.status === "draft" ? <Button type="button" size="sm" disabled={busyCampaignId !== null || isPending} onClick={() => handleCampaignAction(campaign.id, "send")}>{busyCampaignId === campaign.id && isPending ? <Loader2 className="me-1 size-3 animate-spin" /> : <Send className="me-1 size-3" />}{busyCampaignId === campaign.id && isPending ? (fr ? "Envoi…" : "جاري الإرسال…") : (fr ? "Envoyer" : "ابعث")}</Button> : null}
                      {!showArchived && (campaign.status === "draft" || campaign.status === "scheduled") ? <Button type="button" size="sm" variant="outline" disabled={busyCampaignId !== null || isPending} onClick={() => handleCampaignAction(campaign.id, "cancel")}>{busyCampaignId === campaign.id && isPending ? <Loader2 className="me-1 size-3 animate-spin" /> : null}{busyCampaignId === campaign.id && isPending ? (fr ? "Annulation…" : "جاري الإلغاء…") : (fr ? "Annuler" : "إلغاء")}</Button> : null}
                      {showArchived ? <Button type="button" size="sm" variant="outline" disabled={busyCampaignId !== null || isPending} onClick={() => handleCampaignAction(campaign.id, "restore")}><ArchiveRestore className="me-1 size-3" />{fr ? "Restaurer" : "استرجاع"}</Button> : null}
                      {!showArchived && ["sent", "partially_sent", "failed", "cancelled"].includes(campaign.status) ? <Button type="button" size="sm" variant="outline" disabled={busyCampaignId !== null || isPending} onClick={() => handleCampaignAction(campaign.id, "archive")}><Archive className="me-1 size-3" />{fr ? "Archiver" : "أرشف"}</Button> : null}
                    </div></td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
          )}
          <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-secondary-text">{fr ? (filtered.length ? "Affichage " + ((page - 1) * pageSize + 1) + "–" + Math.min(page * pageSize, filtered.length) + " sur " + filtered.length : "0 résultat") : (filtered.length ? "عرض " + ((page - 1) * pageSize + 1) + "–" + Math.min(page * pageSize, filtered.length) + " من " + filtered.length : "0 نتيجة")}</p>
            <div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>{fr ? "Précédent" : "السابق"}</Button><span className="text-xs text-secondary-text">{page} / {pageCount}</span><Button variant="outline" size="sm" disabled={page >= pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))}>{fr ? "Suivant" : "التالي"}</Button></div>
          </div>
        </CardContent>
      </Card>

      {open ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="campaign-modal-title" className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl">
          <header className="flex items-start justify-between border-b border-border p-5"><div><h2 id="campaign-modal-title" className="text-lg font-semibold">{fr ? "Créer une campagne" : "إنشاء حملة"}</h2><p className="mt-1 text-sm text-secondary-text">{fr ? "Définissez le message, la cible et la date d'envoi." : "حدّد الرسالة والفئة ووقت الإرسال."}</p></div><Button type="button" variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label={fr ? "Fermer" : "إغلاق"}><X className="size-4" /></Button></header>
          <form onSubmit={handleCreateCampaign} className="min-h-0 space-y-5 overflow-y-auto p-5">
            {actionError ? <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{actionError}</div> : null}
            <input type="hidden" name="campaign_id" value={campaignRequestId} />
            <input type="hidden" name="timezone_offset" value={timezoneOffset} />
            {selectedCustomerIds.map((id) => <input key={id} type="hidden" name="customer_ids" value={id} />)}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-medium">{fr ? "Titre" : "العنوان"}<input name="title" required minLength={2} maxLength={80} placeholder={fr ? "Ex. Offre spéciale ce week-end" : "عرض خاص آخر الأسبوع"} className="h-10 rounded-lg border border-border bg-background px-3 font-normal" /></label>

            </div>
            <label className="grid gap-1.5 text-sm font-medium">{fr ? "Message (240 caractères maximum)" : "الرسالة (240 حرف كحد أقصى)"}<textarea name="message" required minLength={2} maxLength={240} rows={3} className="rounded-lg border border-border bg-background px-3 py-2 font-normal" placeholder={fr ? "Votre message..." : "اكتب رسالتك..."} /></label>

            <section className="space-y-3 rounded-xl border border-border p-4">
              <div className="flex items-center gap-2 font-semibold"><Users className="size-4" />{fr ? "Ciblage de l'audience" : "اختيار الفئة المستهدفة"}</div>
              <p className="text-xs text-secondary-text">{fr ? "Les critères sélectionnés se cumulent : un client doit respecter tous les critères pour recevoir la campagne. Seuls les clients ayant accepté les notifications seront contactés." : "المعايير المختارة تتجمع: الحريف لازم يستجيب لكل الشروط. الإشعارات تمشي كان للي وافقوا عليها."}</p>
              {segments.length ? <label className="grid gap-1.5 text-sm font-medium">{fr ? "Réutiliser un segment enregistré (facultatif)" : "استعمال فئة محفوظة (اختياري)"}<select name="segment_id" defaultValue="" className="h-10 rounded-lg border border-border bg-background px-3 font-normal"><option value="">{fr ? "Construire une nouvelle cible" : "اختار فئة جديدة"}</option>{segments.map((segment) => <option key={segment.id} value={segment.id}>{segment.name}</option>)}</select></label> : null}
              <div className="grid gap-3 sm:grid-cols-2">
                <fieldset className="space-y-2"><legend className="text-sm font-medium">{fr ? "Programmes" : "البرامج"}</legend>{programs.length ? programs.map((program) => <label key={program.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="program_ids" value={program.id} className="size-4 accent-primary" />{program.name}<span className="ms-auto text-xs text-secondary-text">{program.programType === "points" ? "Points" : "Tampons"}</span></label>) : <p className="text-xs text-secondary-text">{fr ? "Aucun programme" : "ما فماش برامج"}</p>}</fieldset>
                <fieldset className="space-y-2"><legend className="text-sm font-medium">{fr ? "Clients précis" : "حرفاء معيّنين"}</legend><input value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} placeholder={fr ? "Rechercher un client..." : "ابحث عن حريف..."} className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm" /><div className="max-h-40 space-y-2 overflow-y-auto rounded-lg border border-border p-2">{filteredCustomers.length ? filteredCustomers.map((customer) => <label key={customer.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedCustomerIds.includes(customer.id)} onChange={(event) => setSelectedCustomerIds((current) => event.target.checked ? [...current, customer.id] : current.filter((id) => id !== customer.id))} className="size-4 accent-primary" /><span className="min-w-0 flex-1 truncate">{customer.full_name}</span><span className="text-xs text-secondary-text">{customer.phone}</span></label>) : <p className="p-2 text-xs text-secondary-text">{fr ? "Aucun client trouvé" : "ما لقيناش حريف"}</p>}</div><p className="text-xs text-secondary-text">{fr ? "Laisser vide pour ne pas limiter à des clients précis." : "خليه فارغ إذا ما تحبش تحدد حرفاء بالاسم."}</p></fieldset>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium">{fr ? "Dernière visite" : "آخر زيارة"}<select name="inactive_days" defaultValue="" className="h-10 rounded-lg border border-border bg-background px-3 font-normal"><option value="">{fr ? "Sans filtre" : "بدون تصفية"}</option><option value="7">{fr ? "Aucune visite depuis 7 jours" : "ما زارش من 7 أيام"}</option><option value="15">{fr ? "Depuis 15 jours" : "من 15 يوم"}</option><option value="30">{fr ? "Depuis 30 jours" : "من 30 يوم"}</option><option value="60">{fr ? "Depuis 60 jours" : "من 60 يوم"}</option><option value="90">{fr ? "Depuis 90 jours" : "من 90 يوم"}</option><option value="180">{fr ? "Depuis 180 jours" : "من 180 يوم"}</option></select></label>
                <div className="grid grid-cols-2 gap-2"><label className="grid gap-1.5 text-sm font-medium">{fr ? "Points minimum" : "أقل نقاط"}<input name="min_points" type="number" min="0" max="10000000" placeholder="0" className="h-10 rounded-lg border border-border bg-background px-3 font-normal" /></label><label className="grid gap-1.5 text-sm font-medium">{fr ? "Points maximum" : "أقصى نقاط"}<input name="max_points" type="number" min="0" max="10000000" placeholder="—" className="h-10 rounded-lg border border-border bg-background px-3 font-normal" /></label></div>
                <label className="grid gap-1.5 text-sm font-medium">{fr ? "Anniversaire" : "عيد الميلاد"}<select name="birthday_within_days" defaultValue="" className="h-10 rounded-lg border border-border bg-background px-3 font-normal"><option value="">{fr ? "Sans filtre" : "بدون تصفية"}</option><option value="0">{fr ? "Aujourd'hui" : "اليوم"}</option><option value="7">{fr ? "Dans les 7 prochains jours" : "خلال 7 أيام"}</option><option value="15">{fr ? "Dans les 15 prochains jours" : "خلال 15 يوم"}</option><option value="30">{fr ? "Dans les 30 prochains jours" : "خلال 30 يوم"}</option></select></label>
              </div>
              <div className="space-y-2 rounded-lg bg-muted/40 p-3">
                <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="save_segment" value="true" className="size-4 accent-primary" />{fr ? "Enregistrer cette cible comme segment réutilisable" : "احفظ الفئة هاذي باش تستعملها مرة أخرى"}</label>
                <input name="segment_name" minLength={2} maxLength={80} placeholder={fr ? "Nom du segment (ex. Clients inactifs)" : "اسم الفئة (مثال: حرفاء غايبين)"} className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" />
              </div>
            </section>

            <label className="grid gap-1.5 text-sm font-medium"><span className="flex items-center gap-2"><CalendarClock className="size-4" />{fr ? "Programmer l'envoi (facultatif)" : "برمجة الإرسال (اختياري)"}</span><input name="scheduled_at" type="datetime-local" min={minimumSchedule} className="h-10 rounded-lg border border-border bg-background px-3 font-normal" /></label>
            <footer className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end"><Button type="button" variant="outline" onClick={() => setOpen(false)}>{fr ? "Fermer" : "إغلاق"}</Button><Button type="submit" disabled={creating || isPending} className="gap-2">{creating || isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}{creating || isPending ? (fr ? "Création en cours…" : "جاري الإنشاء…") : (fr ? "Enregistrer la campagne" : "حفظ الحملة")}</Button></footer>
          </form>
        </section>
      </div> : null}
    </div>
  );
}
