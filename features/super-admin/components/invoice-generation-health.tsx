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

export function InvoiceGenerationHealth({ runs, locale }: { runs: GenerationRun[]; locale: string }) {
  const isArabic = locale === "ar-TN";
  const latest = runs[0];
  const title = isArabic ? "مراقبة إنشاء الفواتير الآلي" : "Surveillance de la facturation automatique";
  if (!latest) {
    return <section className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <h2 className="font-bold">{title}</h2>
      <p className="mt-1">{isArabic ? "لم يتم تسجيل أي تشغيل بعد. تحقق من مهمة pg_cron وتطبيق الترحيل." : "Aucune exécution enregistrée. Vérifiez le job pg_cron et l’application de la migration."}</p>
    </section>;
  }
  const stale = Date.now() - new Date(latest.started_at).getTime() > 36 * 60 * 60 * 1000;
  const statusLabel = latest.status === "completed" ? (isArabic ? "ناجح" : "Terminé") : latest.status === "partial" ? (isArabic ? "جزئي" : "Partiel") : (isArabic ? "قيد التشغيل" : "En cours");
  const statusClass = latest.status === "completed" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : latest.status === "partial" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-800";
  return (
    <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-slate-900">{title}</h2>
        <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${statusClass}`}>{statusLabel}</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div><p className="text-xs text-slate-500">{isArabic ? "التجارات المفحوصة" : "Commerces vérifiés"}</p><p className="text-lg font-bold tabular-nums">{latest.merchants_checked}</p></div>
        <div><p className="text-xs text-slate-500">{isArabic ? "الفواتير المنشأة" : "Factures créées"}</p><p className="text-lg font-bold tabular-nums">{latest.invoices_created}</p></div>
        <div><p className="text-xs text-slate-500">{isArabic ? "الأخطاء" : "Commerces en erreur"}</p><p className="text-lg font-bold tabular-nums">{latest.merchants_failed}</p></div>
        <div><p className="text-xs text-slate-500">{isArabic ? "بداية التشغيل" : "Début de l’exécution"}</p><p className="text-sm font-semibold">{new Intl.DateTimeFormat(isArabic ? "ar-TN" : "fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" }).format(new Date(latest.started_at))}</p></div>
      </div>
      {latest.summary ? <p className="mt-3 text-sm text-slate-600">{latest.summary}</p> : null}
      {stale ? <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{isArabic ? "لم يتم تسجيل تشغيل خلال آخر 36 ساعة. تحقق من pg_cron." : "Aucune exécution enregistrée depuis plus de 36 heures. Vérifiez le job pg_cron dans Supabase."}</p> : null}
      <p className="mt-2 text-xs text-slate-400">{isArabic ? "آخر 10 تشغيلات متاحة في السجل." : "Les 10 dernières exécutions sont conservées dans cette vue."}</p>
    </section>
  );
}
