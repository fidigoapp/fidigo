type OperationLog = {
  id: string;
  tenant_id: string | null;
  actor_user_id: string | null;
  actor_name: string | null;
  action: string;
  outcome: "ok" | "ko" | "review" | "system_error";
  entity_type: string | null;
  entity_id: string | null;
  reason_code: string | null;
  message: string;
  details: Record<string, unknown> | null;
  created_at: string;
  tenant_name: string | null;
};

export function CommercialOperationLog({ logs, locale }: { logs: OperationLog[]; locale: string }) {
  const isArabic = locale === "ar-TN";
  const labels = {
    title: isArabic ? "سجل العمليات التجارية" : "Journal des opérations commerciales",
    subtitle: isArabic ? "آخر العمليات والرفض والأحداث التي تستحق المراجعة" : "Dernières opérations, refus et événements à vérifier",
    empty: isArabic ? "لا توجد عمليات مسجلة بعد." : "Aucune opération enregistrée pour le moment.",
    ok: "OK",
    ko: "KO",
    review: isArabic ? "للمراجعة" : "À revoir",
    system_error: isArabic ? "خطأ تقني" : "Erreur système",
    unknown: isArabic ? "غير محدد" : "Non renseigné",
  };
  const outcomeStyle: Record<OperationLog["outcome"], string> = {
    ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
    ko: "border-rose-200 bg-rose-50 text-rose-800",
    review: "border-amber-200 bg-amber-50 text-amber-800",
    system_error: "border-red-300 bg-red-100 text-red-900",
  };

  return (
    <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4">
        <h2 className="text-lg font-bold text-slate-950">{labels.title}</h2>
        <p className="mt-1 text-sm text-slate-500">{labels.subtitle}</p>
      </div>
      {logs.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">{labels.empty}</p>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
            <article key={log.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{log.message}</p>
                  <p className="mt-1 text-xs text-slate-500">{log.tenant_name ?? labels.unknown} · {log.action}</p>
                </div>
                <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${outcomeStyle[log.outcome]}`}>{labels[log.outcome]}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>{new Intl.DateTimeFormat(isArabic ? "ar-TN" : "fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" }).format(new Date(log.created_at))}</span>
                {log.reason_code ? <span>{isArabic ? "السبب" : "Motif"} : {log.reason_code}</span> : null}
                {log.entity_type && log.entity_id ? <span>{log.entity_type} · {log.entity_id}</span> : null}
                {log.actor_user_id ? <span>{isArabic ? "المسؤول" : "Administrateur"} : {log.actor_name ?? log.actor_user_id}</span> : null}
              </div>
              {log.details && Object.keys(log.details).length > 0 ? (
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-semibold text-blue-700">{isArabic ? "تفاصيل العملية" : "Détails de l’opération"}</summary>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{JSON.stringify(log.details, null, 2)}</pre>
                </details>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
