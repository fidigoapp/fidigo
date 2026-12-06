"use client";

import { useState, type ReactNode } from "react";
import { Activity, CheckCircle2, AlertCircle } from "lucide-react";

type GenerationRun = {
  id: string;
  status: "running" | "completed" | "partial";
  started_at: string;
  finished_at: string | null;
  merchants_checked: number;
  invoices_created: number;
  merchants_failed: number;
  summary: string | null;
};

export function BillingWorkspace({
  runs,
  incidentCount,
  locale,
  merchantsContent,
  logContent,
}: {
  runs: GenerationRun[];
  incidentCount: number;
  locale: string;
  merchantsContent: ReactNode;
  logContent: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<"merchants" | "logs">("merchants");
  const isArabic = locale === "ar-TN";
  const latest = runs[0] ?? null;
  const date = latest
    ? new Intl.DateTimeFormat(isArabic ? "ar-TN" : "fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" }).format(new Date(latest.started_at))
    : (isArabic ? "لا توجد بيانات" : "Aucune exécution");
  const status = latest?.status === "completed" ? (isArabic ? "مكتمل" : "Terminé") : latest?.status === "partial" ? (isArabic ? "جزئي" : "Partiel") : latest?.status === "running" ? (isArabic ? "قيد التنفيذ" : "En cours") : (isArabic ? "غير متاح" : "Non disponible");
  const statusStyle = latest?.status === "completed" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : latest?.status === "partial" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-amber-200 bg-amber-50 text-amber-700";
  const openLogs = () => setActiveTab("logs");

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm" aria-label={isArabic ? "مراقبة الفوترة الآلية" : "Surveillance de la facturation automatique"}>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
          <span className={"inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-bold " + statusStyle}><CheckCircle2 className="size-3.5" />{status}</span>
          {latest ? <>
            <span className="font-medium text-slate-700"><strong className="tabular-nums">{latest.merchants_checked}</strong> {isArabic ? "تجارة تم التحقق منها" : "commerces vérifiés"}</span>
            <span className="text-slate-300">·</span>
            <span className="font-medium text-slate-700"><strong className="tabular-nums">{latest.invoices_created}</strong> {isArabic ? "فاتورة منشأة" : "factures créées"}</span>
            <span className="text-slate-300">·</span>
            <span className={"font-semibold " + (latest.merchants_failed > 0 ? "text-rose-700" : "text-slate-600")}><strong className="tabular-nums">{latest.merchants_failed}</strong> {isArabic ? "خطأ" : "en erreur"}</span>
            <span className="text-slate-300">·</span>
            <span className="whitespace-nowrap text-slate-500">{date}</span>
          </> : <span className="text-slate-500">{isArabic ? "لم يتم تسجيل أي تشغيل بعد." : "Aucune exécution de facturation enregistrée."}</span>}
        </div>
        <button type="button" onClick={openLogs} className="inline-flex shrink-0 items-center gap-2 text-xs font-semibold text-primary hover:underline">
          <Activity className="size-3.5" />{isArabic ? "فتح سجل العمليات" : "Ouvrir le journal des opérations"}
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700"><AlertCircle className="size-3" />{incidentCount} KO</span>
        </button>
      </section>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200" role="tablist" aria-label={isArabic ? "أقسام الفوترة" : "Vues de facturation"}>
        <button type="button" role="tab" aria-selected={activeTab === "merchants"} onClick={() => setActiveTab("merchants")} className={"-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition " + (activeTab === "merchants" ? "border-primary text-primary" : "border-transparent text-slate-500 hover:text-slate-800")}>{isArabic ? "التجارات والفواتير" : "Commerces & factures"}</button>
        <button type="button" role="tab" aria-selected={activeTab === "logs"} onClick={() => setActiveTab("logs")} className={"-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition " + (activeTab === "logs" ? "border-primary text-primary" : "border-transparent text-slate-500 hover:text-slate-800")}>{isArabic ? "سجل العمليات" : "Journal des opérations"}<span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">{incidentCount} KO</span></button>
      </div>

      <div role="tabpanel">{activeTab === "merchants" ? merchantsContent : logContent}</div>
    </div>
  );
}
