"use client";

import { useEffect, useState } from "react";
import { BellRing, CalendarClock, Megaphone, Send } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/config";
import { cancelMarketingCampaignAction, createMarketingCampaignAction, sendMarketingCampaignAction } from "../actions/manage-marketing-campaigns";

type Campaign = {
  id: string;
  title: string;
  message: string;
  target_url: string | null;
  audience_filter: { program_ids?: string[] };
  status: string;
  scheduled_at: string | null;
  sent_at: string | null;
  total_recipients: number;
  delivered_count: number;
  failed_count: number;
  created_at: string;
  active_subscriptions: number;
};

type Program = { id: string; name: string; programType: "points" | "stamps" };

export function MerchantMarketingCampaigns({ locale, campaigns, programs, stats }: {
  locale: Locale;
  campaigns: Campaign[];
  programs: Program[];
  stats: { active_subscriptions: number; total_campaigns: number; total_delivered: number } | null;
}) {
  const fr = locale === "fr";
  const [timezoneOffset, setTimezoneOffset] = useState(0);
  const [minimumSchedule, setMinimumSchedule] = useState("");
  useEffect(() => {
    setTimezoneOffset(new Date().getTimezoneOffset());
    const minimum = new Date(Date.now() + 60_000);
    setMinimumSchedule(new Date(minimum.getTime() - minimum.getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
  }, []);
  const statusLabels: Record<string, string> = fr ? {
    draft: "Brouillon", scheduled: "Programmée", sending: "En cours",
    sent: "Envoyée", partially_sent: "Partiellement envoyée",
    failed: "Échec", cancelled: "Annulée",
  } : {
    draft: "مسودة", scheduled: "مبرمجة", sending: "قاعدة تتبعث",
    sent: "تبعثت", partially_sent: "تبعثت جزئياً",
    failed: "فشل", cancelled: "تلغات",
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-sm font-medium text-primary">{fr ? "Marketing client" : "التسويق للحرفاء"}</p>
        <h1 className="font-heading text-2xl font-semibold">{fr ? "Web Push et campagnes" : "إشعارات الويب والحملات"}</h1>
        <p className="text-sm text-secondary-text">{fr ? "Préparez des messages pour les clients qui ont accepté les notifications de votre commerce." : "حضّر رسائل للحرفاء اللي وافقوا على إشعارات المحل."}</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardHeader className="pb-2"><CardDescription>{fr ? "Campagnes créées" : "الحملات المحضّرة"}</CardDescription><CardTitle className="text-2xl">{stats?.total_campaigns ?? campaigns.length}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>{fr ? "Abonnements actifs" : "اشتراكات نشيطة"}</CardDescription><CardTitle className="text-2xl">{stats?.active_subscriptions ?? 0}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>{fr ? "Notifications délivrées" : "الإشعارات اللي وصلوا"}</CardDescription><CardTitle className="text-2xl">{stats?.total_delivered ?? campaigns.reduce((sum, campaign) => sum + campaign.delivered_count, 0)}</CardTitle></CardHeader></Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Megaphone className="size-5 text-primary" />{fr ? "Créer une campagne" : "حضّر حملة جديدة"}</CardTitle>
          <CardDescription>{fr ? "Rédigez une notification et choisissez les programmes concernés. Sans sélection, tous les clients abonnés seront ciblés." : "اكتب الإشعار واختار البرامج المعنية. كان ما تختار حتى برنامج، الحملة تستهدف كل الحرفاء المشتركين."}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={createMarketingCampaignAction} className="grid gap-4">
            <input type="hidden" name="timezone_offset" value={timezoneOffset} />
            <label className="grid gap-1.5 text-sm font-medium">
              {fr ? "Titre de la notification" : "عنوان الإشعار"}
              <input name="title" required minLength={2} maxLength={80} placeholder={fr ? "Ex. Offre spéciale ce week-end" : "مثال: عرض خاص آخر الأسبوع"} className="h-11 rounded-lg border border-border bg-background px-3 font-normal" />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              {fr ? "Message" : "الرسالة"}
              <textarea name="message" required minLength={2} maxLength={240} rows={3} placeholder={fr ? "Votre message (240 caractères maximum)" : "رسالتك (240 حرف كحد أقصى)"} className="rounded-lg border border-border bg-background px-3 py-2 font-normal" />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              {fr ? "Lien HTTPS (facultatif)" : "رابط HTTPS (اختياري)"}
              <input name="target_url" type="url" placeholder="https://…" className="h-11 rounded-lg border border-border bg-background px-3 font-normal" />
            </label>
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">{fr ? "Cibler des programmes (facultatif)" : "اختار برامج معيّنة (اختياري)"}</legend>
              <p className="text-xs text-secondary-text">{fr ? "Aucune case cochée = tous les clients abonnés." : "كان ما تختار حتى برنامج = كل الحرفاء المشتركين."}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {programs.map((program) => <label key={program.id} className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm">
                  <input type="checkbox" name="program_ids" value={program.id} className="size-4 accent-primary" />
                  <span>{program.name}</span>
                  <span className="ms-auto text-xs text-secondary-text">{program.programType === "points" ? (fr ? "Points" : "نقاط") : (fr ? "Tampons" : "طوابع")}</span>
                </label>)}
              </div>
            </fieldset>
            <label className="grid gap-1.5 text-sm font-medium">
              <span className="flex items-center gap-2"><CalendarClock className="size-4" />{fr ? "Programmer l'envoi (heure locale de votre appareil, facultatif)" : "برمج وقت الإرسال (حسب توقيت جهازك، اختياري)"}</span>
              <input name="scheduled_at" type="datetime-local" min={minimumSchedule} className="h-11 rounded-lg border border-border bg-background px-3 font-normal" />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-secondary-text">{fr ? "L'envoi sera activé après configuration du service Web Push." : "الإرسال يتفعّل بعد إعداد خدمة Web Push."}</p>
              <Button type="submit" className="gap-2"><Send className="size-4" />{fr ? "Enregistrer la campagne" : "احفظ الحملة"}</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><BellRing className="size-5 text-primary" />{fr ? "Historique des campagnes" : "سجل الحملات"}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {campaigns.length === 0 ? <p className="rounded-lg bg-muted/50 p-5 text-sm text-secondary-text">{fr ? "Aucune campagne pour le moment." : "ما فما حتى حملة توّة."}</p> : campaigns.map((campaign) => (
            <article key={campaign.id} className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{campaign.title}</h3><span className="rounded-full bg-muted px-2.5 py-1 text-xs">{statusLabels[campaign.status] ?? campaign.status}</span></div>
                <p className="text-sm text-secondary-text">{campaign.message}</p>
                <p className="text-xs text-secondary-text">{campaign.scheduled_at ? (fr ? "Programmée le " : "مبرمجة في ") + new Date(campaign.scheduled_at).toLocaleString(fr ? "fr-FR" : "ar-TN") : new Date(campaign.created_at).toLocaleDateString(fr ? "fr-FR" : "ar-TN")}</p>
                {campaign.total_recipients > 0 ? <p className="text-xs text-secondary-text">{campaign.delivered_count} {fr ? "délivrées ·" : "وصلوا ·"} {campaign.failed_count} {fr ? "échecs" : "فشل"}</p> : null}
              </div>
              {campaign.status === "draft" || campaign.status === "scheduled" ? <div className="flex gap-2"><form action={sendMarketingCampaignAction}><input type="hidden" name="campaign_id" value={campaign.id} /><Button type="submit" size="sm" disabled={campaign.status !== "draft"}>{fr ? "Envoyer maintenant" : "ابعث توّة"}</Button></form><form action={cancelMarketingCampaignAction}><input type="hidden" name="campaign_id" value={campaign.id} /><Button type="submit" variant="outline" size="sm">{fr ? "Annuler" : "إلغاء"}</Button></form></div> : null}
            </article>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
