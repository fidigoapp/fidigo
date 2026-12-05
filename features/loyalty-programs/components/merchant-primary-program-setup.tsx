"use client";

import { useActionState, useState } from "react";
import { updatePrimaryProgramAction, type UpdatePrimaryProgramState } from "@/features/loyalty-programs/actions/update-primary-program";
import type { Locale } from "@/lib/i18n/config";

const initialState: UpdatePrimaryProgramState = { success: false, message: "" };
const fieldClass = "mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

export function MerchantPrimaryProgramSetup({
  locale,
  programName,
  programType,
  pointsPerTnd,
  stampsTarget,
  rewardDescription,
}: {
  locale: Locale;
  programName: string | null;
  programType: "points" | "stamps" | null;
  pointsPerTnd: number;
  stampsTarget: number;
  rewardDescription: string | null;
}) {
  const isArabic = locale === "ar-TN";
  const [state, action, pending] = useActionState(updatePrimaryProgramAction, initialState);
  const [mode, setMode] = useState<"points" | "stamps">(programType ?? "stamps");

  const t = isArabic ? {
    title: "إعداد برنامج الوفاء",
    description: "حضّر أول برنامج وفاء لمحلّك. تنجم تبدّل الاسم والقواعد قبل ما تبدأ تسجيل الحرفاء.",
    name: "اسم البرنامج",
    namePlaceholder: "مثال: بطاقة القهوة",
    mode: "طريقة الوفاء",
    points: "نقاط",
    stamps: "طوابع",
    pointsPerTnd: "عدد النقاط لكل دينار",
    stampsTarget: "عدد الطوابع للحصول على المكافأة",
    reward: "وصف المكافأة",
    rewardPlaceholder: "مثال: قهوة مجانية",
    save: "حفظ البرنامج",
    saving: "جاري الحفظ...",
    success: "تم حفظ البرنامج.",
    note: "بعد إصدار أول بطاقة، ما عادش تنجم تبدّل نوع البرنامج باش ما تضيعش أرصدة الحرفاء.",
  } : {
    title: "Configurer votre programme de fidélité",
    description: "Préparez le premier programme de votre commerce. Définissez son nom, son mode et ses règles avant d'inscrire vos clients.",
    name: "Nom du programme",
    namePlaceholder: "Ex. Carte Café",
    mode: "Mode de fidélité",
    points: "Points",
    stamps: "Tampons",
    pointsPerTnd: "Nombre de points par dinar dépensé",
    stampsTarget: "Nombre de tampons pour obtenir la récompense",
    reward: "Description de la récompense",
    rewardPlaceholder: "Ex. Un café offert",
    save: "Enregistrer le programme",
    saving: "Enregistrement...",
    success: "Programme de fidélité enregistré.",
    note: "Après l'émission de la première carte client, le mode de fidélité ne pourra plus être changé afin de protéger les soldes.",
  };

  return (
    <section className="space-y-5">
      <div>
        <p className="text-sm font-medium text-primary">{t.title}</p>
        <p className="mt-1 text-sm text-secondary-text">{t.description}</p>
      </div>
      <form action={action} className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm" dir={isArabic ? "rtl" : "ltr"}>
        <label className="block text-sm font-medium">{t.name}
          <input name="name" required minLength={2} maxLength={120} defaultValue={programName ?? ""} placeholder={t.namePlaceholder} className={fieldClass} />
        </label>
        <label className="block text-sm font-medium">{t.mode}
          <select name="programType" value={mode} onChange={(event) => setMode(event.target.value as "points" | "stamps")} className={fieldClass}>
            <option value="stamps">{t.stamps}</option>
            <option value="points">{t.points}</option>
          </select>
        </label>
        {mode === "points" ? (
          <label className="block text-sm font-medium">{t.pointsPerTnd}
            <input name="pointsPerTnd" type="number" min="1" max="1000" step="1" defaultValue={pointsPerTnd} required className={fieldClass} />
          </label>
        ) : <input type="hidden" name="pointsPerTnd" value={pointsPerTnd} />}
        {mode === "stamps" ? (
          <label className="block text-sm font-medium">{t.stampsTarget}
            <input name="stampsTarget" type="number" min="2" max="100" step="1" defaultValue={stampsTarget} required className={fieldClass} />
          </label>
        ) : <input type="hidden" name="stampsTarget" value={stampsTarget} />}
        <label className="block text-sm font-medium">{t.reward}
          <textarea name="rewardDescription" maxLength={500} rows={3} defaultValue={rewardDescription ?? ""} placeholder={t.rewardPlaceholder} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
        </label>
        <p className="text-xs leading-5 text-secondary-text">{t.note}</p>
        {state.message ? <p role="status" className={state.success ? "rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" : "rounded-lg bg-red-50 p-3 text-sm text-red-800"}>{state.message}</p> : null}
        <button type="submit" disabled={pending} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">{pending ? t.saving : t.save}</button>
      </form>
    </section>
  );
}
