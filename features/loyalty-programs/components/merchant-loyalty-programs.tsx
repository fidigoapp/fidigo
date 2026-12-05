"use client";

import { useActionState, useState, useTransition } from "react";
import { createLoyaltyProgramAction, updateLoyaltyProgramAction, setLoyaltyProgramStatusAction, createLoyaltyProgramVersionAction, startLoyaltyProgramClosureAction, type ProgramActionState } from "@/features/loyalty-programs/actions/manage-loyalty-programs";
import type { Locale } from "@/lib/i18n/config";

type Program = {
  id: string;
  name: string;
  programType: "points" | "stamps";
  pointsPerTnd: number;
  stampsTarget: number;
  rewardDescription: string | null;
  isActive: boolean;
  setupCompleted: boolean;
  rewardsCount: number;
  versionNumber: number;
  lifecycleStatus: "active" | "paused" | "transitioning" | "closed" | "archived";
  transitionEndsAt: string | null;
  acceptsNewMembers: boolean;
};

const initialState: ProgramActionState = { success: false, message: "" };
const fieldClass = "mt-1.5 h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";
const buttonClass = "inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

export function MerchantLoyaltyPrograms({ locale, programs, used, limit }: { locale: Locale; programs: Program[]; used: number; limit: number | null }) {
  const ar = locale === "ar-TN";
  const [selected, setSelected] = useState<Program | null>(() => programs.find(program => !program.setupCompleted) ?? null);
  const [showCreate, setShowCreate] = useState(false);
  const [showVersionFor, setShowVersionFor] = useState<Program | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const [createState, createAction, creating] = useActionState(createLoyaltyProgramAction, initialState);
  const [editState, editAction, editing] = useActionState(updateLoyaltyProgramAction, initialState);
  const [versionState, versionAction, creatingVersion] = useActionState(createLoyaltyProgramVersionAction, initialState);
  const [pending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState("");
  const countLabel = limit === null ? (ar ? "غير محدود" : "Illimité") : `${used} / ${limit}`;
  const canCreate = limit === null || used < limit;

  const t = ar ? {
    title: "برامج الوفاء متاعك", intro: "نظّم برامجك، شوف القواعد والمكافآت، وبدّل الإعدادات وقت يلزم.",
    create: "إنشاء برنامج", details: "التفاصيل", edit: "تعديل", active: "نشط", inactive: "متوقف",
    points: "نقاط", stamps: "طوابع", pointsRule: "نقطة لكل دينار", stampRule: "طابع لكل زيارة",
    reward: "المكافأة", noReward: "ما تحددتش مكافأة بعد", noPrograms: "ما عندك حتى برنامج. أنشئ أول برنامج وفاء.",
    quota: "استهلاك البرامج", limitReached: "وصلت للحدّ الأقصى في العرض متاعك.",
    createTitle: "برنامج جديد", editTitle: "تعديل البرنامج", versionTitle: "نسخة جديدة", name: "اسم البرنامج", mode: "طريقة الوفاء",
    pointsPerTnd: "عدد النقاط لكل دينار", target: "عدد الطوابع للحصول على المكافأة",
    rewardDescription: "وصف المكافأة", example: "مثال: قهوة مجانية", cancel: "إلغاء",
    save: "حفظ", saving: "جاري الحفظ...", activeHelp: "البرنامج النشط متاح للحرفاء.",
    inactiveHelp: "البرنامج المتوقف لا يقبل عمليات جديدة.", close: "إغلاق",
    typeWarning: "إذا الحرفاء بداو يستعملوا البرنامج، القواعد الأساسية تتقفل. اعمل نسخة جديدة باش تبدّلها وتحافظ على أرصدتهم.",
    versionInfo: "الحرفاء الحاليين يبقاو على النسخة القديمة خلال فترة الانتقال. الحرفاء الجدد ينضمّوا للنسخة الجديدة. ما يصير حتى تحويل آلي للأرصدة.",
    rewardsCount: "مكافأة", enable: "تفعيل", disable: "إيقاف", version: "نسخة", newVersion: "نسخة جديدة", stop: "إيقاف نهائي", transition: "في فترة انتقالية", closed: "مغلق", transitionDays: "أيام الانتقال",
  } : {
    title: "Mes programmes de fidélité", intro: "Organisez vos programmes, consultez leurs règles et récompenses, puis modifiez leurs paramètres.",
    create: "Créer un programme", details: "Détails", edit: "Modifier", active: "Actif", inactive: "Désactivé",
    points: "Points", stamps: "Tampons", pointsRule: "point(s) par dinar dépensé", stampRule: "tampon par visite",
    reward: "Récompense", noReward: "Aucune récompense définie pour le moment", noPrograms: "Vous n'avez pas encore de programme. Créez votre premier programme de fidélité.",
    quota: "Programmes utilisés", limitReached: "La limite de programmes de votre offre est atteinte.",
    createTitle: "Nouveau programme", editTitle: "Modifier le programme", versionTitle: "Nouvelle version", name: "Nom du programme", mode: "Mode de fidélité",
    pointsPerTnd: "Nombre de points par dinar dépensé", target: "Nombre de tampons pour obtenir la récompense",
    rewardDescription: "Description de la récompense", example: "Ex. : Un café offert", cancel: "Annuler",
    save: "Enregistrer", saving: "Enregistrement...", activeHelp: "Le programme actif est disponible pour les clients.",
    inactiveHelp: "Le programme désactivé n'accepte plus de nouvelles opérations.", close: "Fermer",
    typeWarning: "Si des clients utilisent déjà ce programme, ses règles principales sont verrouillées. Créez une nouvelle version pour les faire évoluer sans toucher à leurs soldes.",
    versionInfo: "Les clients actuels gardent leur ancienne version pendant la transition. Les nouveaux clients rejoignent la nouvelle version. Aucun solde n’est transféré automatiquement.",
    rewardsCount: "récompense(s)", enable: "Activer", disable: "Désactiver", version: "Version", newVersion: "Nouvelle version", stop: "Arrêter le programme", transition: "En transition", closed: "Clôturé", transitionDays: "Durée de transition (jours)",
  };

  function ProgramForm({ program, action, state, pending: isPending, onCancel, transitionDays }: { program?: Program; action: (formData: FormData) => void; state: ProgramActionState; pending: boolean; onCancel: () => void; transitionDays?: boolean }) {
    const [mode, setMode] = useState<"points" | "stamps">(program?.programType ?? "stamps");
    return (
      <form action={action} className="space-y-4" dir={ar ? "rtl" : "ltr"}>
        {program ? <input type="hidden" name="programId" value={program.id} /> : null}
        {transitionDays ? <label className="block text-sm font-medium">{t.transitionDays}<input name="transitionDays" type="number" min="1" max="90" defaultValue={30} required className={fieldClass} /></label> : null}
        <label className="block text-sm font-medium">{t.name}<input name="name" required minLength={2} maxLength={120} defaultValue={program?.name ?? ""} placeholder={ar ? "مثال: بطاقة القهوة" : "Ex. : Carte Café"} className={fieldClass} /></label>
        <label className="block text-sm font-medium">{t.mode}
          <select name="programType" value={mode} onChange={e => setMode(e.target.value as "points" | "stamps")} className={fieldClass}>
            <option value="stamps">{t.stamps}</option><option value="points">{t.points}</option>
          </select>
        </label>
        {mode === "points" ? <label className="block text-sm font-medium">{t.pointsPerTnd}<input name="pointsPerTnd" type="number" min="1" max="1000" required defaultValue={program?.pointsPerTnd ?? 1} className={fieldClass} /></label> : <input type="hidden" name="pointsPerTnd" value={program?.pointsPerTnd ?? 1} />}
        {mode === "stamps" ? <label className="block text-sm font-medium">{t.target}<input name="stampsTarget" type="number" min="2" max="100" required defaultValue={program?.stampsTarget ?? 10} className={fieldClass} /></label> : <input type="hidden" name="stampsTarget" value={program?.stampsTarget ?? 10} />}
        <label className="block text-sm font-medium">{t.rewardDescription}<textarea name="rewardDescription" maxLength={500} rows={3} defaultValue={program?.rewardDescription ?? ""} placeholder={t.example} className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary" /></label>
        <p className="text-xs leading-5 text-secondary-text">{t.typeWarning}</p>
        {transitionDays ? <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-5 text-amber-950">{t.versionInfo}</p> : null}
        {state.message ? <p role="status" className={state.success ? "rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" : "rounded-lg bg-red-50 p-3 text-sm text-red-800"}>{state.message}</p> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onCancel} className={buttonClass + " border border-border bg-background"}>{t.cancel}</button>
          <button type="submit" disabled={isPending} className={buttonClass + " bg-primary text-primary-foreground"}>{isPending ? t.saving : t.save}</button>
        </div>
      </form>
    );
  }

  return (
    <section className="space-y-6" dir={ar ? "rtl" : "ltr"}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm font-medium text-primary">{t.quota} · {countLabel}</p><h1 className="mt-1 font-heading text-2xl font-semibold">{t.title}</h1><p className="mt-1 max-w-2xl text-sm text-secondary-text">{t.intro}</p></div>
        <button type="button" disabled={!canCreate} onClick={() => setShowCreate(true)} className={buttonClass + " bg-primary text-primary-foreground"}>＋ {t.create}</button>
      </header>
      {!canCreate ? <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t.limitReached}</p> : null}
      {statusMessage ? <p role="status" className="text-sm text-secondary-text">{statusMessage}</p> : null}
      {programs.length === 0 ? <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-secondary-text">{t.noPrograms}</div> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {programs.map(program => (
            <article key={program.id} className="flex min-w-0 flex-col rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-heading text-lg font-semibold">{program.name}</h2><p className="mt-1 text-xs text-secondary-text">{program.programType === "stamps" ? t.stamps : t.points} · {t.version} {program.versionNumber}</p></div><span className={program.lifecycleStatus === "active" ? "rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800" : program.lifecycleStatus === "transitioning" ? "rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900" : "rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-secondary-text"}>{program.lifecycleStatus === "active" ? t.active : program.lifecycleStatus === "transitioning" ? t.transition : program.lifecycleStatus === "closed" ? t.closed : t.inactive}</span></div>
              <div className="mt-5 rounded-lg bg-muted/50 p-3 text-sm"><p className="font-medium">{program.programType === "stamps" ? `${program.stampsTarget} ${t.stamps} = 1 ${t.reward.toLowerCase()}` : `${program.pointsPerTnd} ${t.points} / TND`}</p><p className="mt-1 text-secondary-text">{program.rewardDescription || t.noReward}</p></div>
              <p className="mt-3 text-xs text-secondary-text">{program.rewardsCount} {t.rewardsCount}</p>{program.lifecycleStatus === "transitioning" && program.transitionEndsAt ? <p className="mt-1 text-xs text-amber-800">{t.transition} · {new Date(program.transitionEndsAt).toLocaleDateString(locale === "fr" ? "fr-FR" : "ar-TN", { timeZone: "Africa/Tunis" })}</p> : null}
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                <button type="button" onClick={() => { setSelected(program); setEditingDetails(false); }} className={buttonClass + " flex-1 border border-border bg-background"}>{t.details}</button>
                <button type="button" onClick={() => { setSelected(program); setEditingDetails(true); }} className={buttonClass + " bg-primary text-primary-foreground"}>{t.edit}</button>
                <button type="button" disabled={pending || program.lifecycleStatus !== "active"} onClick={() => setShowVersionFor(program)} className={buttonClass + " border border-border bg-background"}>{t.newVersion}</button>
                {program.lifecycleStatus === "active" ? <button type="button" disabled={pending} onClick={() => { if (window.confirm(ar ? "تأكد إيقاف البرنامج؟ الحرفاء الحاليين عندهم 30 يوم باش يكملوا ويستعملوا المكافآت." : "Arrêter ce programme ? Les clients existants auront 30 jours pour terminer leur carte et utiliser leurs récompenses.")) { startTransition(async () => { const result = await startLoyaltyProgramClosureAction(program.id, 30); setStatusMessage(result.message); }); } }} className={buttonClass + " border border-amber-300 bg-amber-50 text-amber-900"}>{t.stop}</button> : null}
                {program.lifecycleStatus === "paused" ? <button type="button" disabled={pending} onClick={() => startTransition(async () => { const result = await setLoyaltyProgramStatusAction(program.id, true); setStatusMessage(result.message); })} className={buttonClass + " border border-border bg-background"}>{t.enable}</button> : null}
              </div>
            </article>
          ))}
        </div>
      )}
      {showCreate || selected || showVersionFor ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) { setShowCreate(false); setSelected(null); setShowVersionFor(null); setEditingDetails(false); } }}>
          <section role="dialog" aria-modal="true" aria-labelledby="program-modal-title" className="my-auto max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between gap-3"><h2 id="program-modal-title" className="font-heading text-xl font-semibold">{showVersionFor ? t.versionTitle : selected ? t.editTitle : t.createTitle}</h2><button type="button" onClick={() => { setShowCreate(false); setSelected(null); setShowVersionFor(null); setEditingDetails(false); }} aria-label={t.close} className="rounded-lg px-3 py-2 text-secondary-text hover:bg-muted">✕</button></div>
            {showVersionFor ? <ProgramForm key={showVersionFor.id + "-version"} program={showVersionFor} action={versionAction} state={versionState} pending={creatingVersion} transitionDays onCancel={() => setShowVersionFor(null)} /> : selected && !editingDetails ? (
              <div className="space-y-5" dir={ar ? "rtl" : "ltr"}>
                <div className="rounded-xl bg-muted/50 p-4">
                  <p className="text-sm text-secondary-text">{selected.programType === "stamps" ? t.stamps : t.points}</p>
                  <h3 className="mt-1 text-lg font-semibold">{selected.name}</h3>
                  <p className="mt-3 text-sm">{selected.programType === "stamps" ? `${selected.stampsTarget} ${t.stamps} = 1 ${t.reward.toLowerCase()}` : `${selected.pointsPerTnd} ${t.points} / TND`}</p>
                  <p className="mt-2 text-sm text-secondary-text">{selected.rewardDescription || t.noReward}</p>
                </div>
                <p className="text-sm text-secondary-text">{selected.isActive ? t.activeHelp : t.inactiveHelp}</p>
                <p className="text-sm text-secondary-text">{selected.rewardsCount} {t.rewardsCount}</p>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setSelected(null)} className={buttonClass + " border border-border bg-background"}>{t.close}</button>
                  <button type="button" onClick={() => setEditingDetails(true)} className={buttonClass + " bg-primary text-primary-foreground"}>{t.edit}</button>
                </div>
              </div>
            ) : selected ? <ProgramForm key={selected.id} program={selected} action={editAction} state={editState} pending={editing} onCancel={() => { setEditingDetails(false); setSelected(null); }} /> : <ProgramForm action={createAction} state={createState} pending={creating} onCancel={() => setShowCreate(false)} />}
          </section>
        </div>
      ) : null}
    </section>
  );
}
