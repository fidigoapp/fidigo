"use client";

import { useMemo, useState } from "react";

export type OperationLog = {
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
  const [filter, setFilter] = useState<"all" | "ko" | "ok">("all");
  const labels = {
    title: isArabic ? "سجل العمليات التجارية" : "Journal des opérations",
    subtitle: isArabic ? "آخر 100 عملية مسجلة" : "Les 100 dernières opérations enregistrées",
    empty: isArabic ? "لا توجد عمليات تطابق هذا الفلتر." : "Aucune opération ne correspond à ce filtre.",
    all: isArabic ? "الكل" : "Tout",
    koFilter: isArabic ? "الأخطاء" : "Erreurs KO",
    okFilter: isArabic ? "النجاح" : "Succès OK",
    status: isArabic ? "الحالة" : "Statut",
    operation: isArabic ? "العملية" : "Opération",
    merchant: isArabic ? "التجارة" : "Commerce",
    timestamp: isArabic ? "التاريخ والوقت" : "Horodatage",
    details: isArabic ? "التفاصيل" : "Détails",
    unknown: isArabic ? "غير محدد" : "Non renseigné",
    review: isArabic ? "À revoir" : "À revoir",
    systemError: isArabic ? "Erreur système" : "Erreur système",
    reason: isArabic ? "Motif" : "Motif",
    actor: isArabic ? "Admin" : "Admin",
    entity: isArabic ? "Objet" : "Objet",
    technicalId: isArabic ? "ID" : "ID",
    showDetails: isArabic ? "Afficher" : "Afficher",
  };
  const filteredLogs = useMemo(() => logs.filter((log) => filter === "all" || (filter === "ok" ? log.outcome === "ok" : log.outcome !== "ok")), [logs, filter]);
  const dateFormatter = new Intl.DateTimeFormat(isArabic ? "ar-TN" : "fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" });
  const statusLabel = (outcome: OperationLog["outcome"]) => outcome === "ok" ? "OK" : outcome === "ko" ? "KO" : outcome === "system_error" ? labels.systemError : labels.review;
  const statusStyle = (outcome: OperationLog["outcome"]) => outcome === "ok" ? "bg-emerald-50 text-emerald-700" : outcome === "ko" || outcome === "system_error" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700";

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" dir={isArabic ? "rtl" : "ltr"}>
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
        <div><h2 className="text-lg font-bold text-slate-950">{labels.title}</h2><p className="mt-1 text-xs text-slate-500">{labels.subtitle}</p></div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={isArabic ? "تصفية العمليات" : "Filtrer les opérations"}>
          {(["all", "ko", "ok"] as const).map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={"rounded-lg border px-3 py-2 text-xs font-semibold transition " + (filter === value ? "border-primary bg-primary text-primary-foreground" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}>{value === "all" ? labels.all : value === "ko" ? labels.koFilter : labels.okFilter}</button>)}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] table-fixed text-start text-xs">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="w-28 px-3 py-3 font-semibold">{labels.status}</th>
              <th className="w-[22%] px-3 py-3 font-semibold">{labels.operation}</th>
              <th className="w-[18%] px-3 py-3 font-semibold">{labels.merchant}</th>
              <th className="w-40 px-3 py-3 font-semibold">{labels.timestamp}</th>
              <th className="px-3 py-3 font-semibold">{labels.details}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredLogs.length === 0 ? <tr><td colSpan={5} className="p-8 text-center text-sm text-slate-500">{labels.empty}</td></tr> : filteredLogs.map((log) => (
              <tr key={log.id} className="align-top hover:bg-slate-50/70">
                <td className="px-3 py-3"><span className={"inline-flex rounded-full px-2 py-1 text-[10px] font-bold " + statusStyle(log.outcome)}>{statusLabel(log.outcome)}</span></td>
                <td className="px-3 py-3"><p className="font-semibold text-slate-800">{log.action}</p><p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{log.message}</p></td>
                <td className="px-3 py-3"><p className="truncate font-medium text-slate-700">{log.tenant_name ?? labels.unknown}</p>{log.tenant_id ? <code className="mt-1 block truncate text-[10px] text-slate-400" title={log.tenant_id}>{log.tenant_id}</code> : null}</td>
                <td className="px-3 py-3 whitespace-nowrap text-slate-600">{dateFormatter.format(new Date(log.created_at))}</td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
                    {log.reason_code ? <span>{labels.reason}: <code>{log.reason_code}</code></span> : null}
                    {log.entity_type ? <span>{labels.entity}: <code>{log.entity_type}</code></span> : null}
                    {log.entity_id ? <code className="max-w-32 truncate" title={log.entity_id}>{log.entity_id}</code> : null}
                    {log.actor_user_id ? <span>{labels.actor}: <code title={log.actor_user_id}>{log.actor_name ?? log.actor_user_id.slice(0, 8)}</code></span> : null}
                  </div>
                  {log.details && Object.keys(log.details).length > 0 ? <details className="mt-2"><summary className="cursor-pointer font-semibold text-primary">{labels.showDetails}</summary><pre className="mt-1 max-h-40 overflow-auto rounded bg-slate-50 p-2 text-[10px] text-slate-600">{JSON.stringify(log.details, null, 2)}</pre></details> : <span className="text-slate-300">—</span>}
                  <code className="mt-1 block max-w-48 truncate text-[9px] text-slate-300" title={log.id}>{labels.technicalId}: {log.id}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
