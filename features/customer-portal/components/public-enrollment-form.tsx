"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle, Sparkles } from "lucide-react";
import { registerPublicCustomerAction } from "@/features/customer-portal/actions/register-public-customer";
import type { MerchantBrandingSettings } from "@/features/settings/types/merchant-branding";
import type { Locale } from "@/lib/i18n/config";

type Props = {
  locale: Locale;
  slug: string;
  tenantName: string;
  programs: { id: string; name: string; programType: "points" | "stamps"; pointsPerTnd: number; stampsTarget: number; description: string | null; rewards: { name: string; description: string | null; pointsCost: number | null; stampsCost: number | null }[] }[];
  logoUrl: string | null;
  settings: MerchantBrandingSettings;
};

export function PublicEnrollmentForm({ locale, slug, tenantName, programs, logoUrl, settings }: Props) {
  const fr = locale === "fr";
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [selectedProgramIds, setSelectedProgramIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const radius = settings.cornerStyle === "square" ? "10px" : settings.cornerStyle === "soft" ? "18px" : "26px";
  const cardBackground = settings.cardStyle === "gradient"
    ? `linear-gradient(135deg, ${settings.brandColor}, ${settings.accentColor})`
    : settings.cardStyle === "classic" ? settings.brandColor : settings.backgroundColor;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    startTransition(async () => {
      const result = await registerPublicCustomerAction({ slug, fullName, phone, email, birthDate, programIds: selectedProgramIds });
      if (result.success) {
        router.push("/" + locale + "/carte/" + result.publicToken);
        return;
      }
      setMessage(result.message);
    });
  };

  const labels = fr
    ? { title: settings.welcomeTitle, intro: settings.welcomeMessage, join: "Créer ma carte", name: "Nom complet", phone: "Téléphone tunisien", email: "Adresse e-mail", birth: "Date de naissance", program: "Choisissez vos programmes", privacy: "Votre carte sera accessible avec un lien personnel à conserver précieusement.", submit: "Créer ma carte", loading: "Création…" }
    : { title: settings.welcomeTitle, intro: settings.welcomeMessage, join: "إنشاء بطاقتي", name: "الاسم واللقب", phone: "رقم التليفون", email: "البريد الإلكتروني", birth: "تاريخ الولادة", program: "اختار برامج الوفاء", privacy: "بطاقتك تفتح برابط شخصي، احتفظ به وما تشاركه كان مع شخص تثق فيه.", submit: "أنشئ بطاقتي", loading: "جاري الإنشاء…" };

  return (
    <main dir={fr ? "ltr" : "rtl"} className="min-h-screen px-4 py-8 sm:py-12" style={{ background: settings.backgroundColor, color: settings.textColor, fontFamily: settings.fontStyle === "classic" ? "Georgia, serif" : "inherit" }}>
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[.9fr_1.1fr] lg:items-start">
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            {logoUrl ? <img src={logoUrl} alt="" className="size-14 rounded-2xl bg-white object-contain p-1 shadow-sm" /> : <span className="grid size-14 place-items-center rounded-2xl text-xl font-black text-white" style={{ background: settings.brandColor }}>F</span>}
            <div><p className="text-xs font-semibold uppercase tracking-wider opacity-60">Fidigo</p><h1 className="text-xl font-bold">{tenantName}</h1></div>
          </div>
          <div className="rounded-3xl p-6 shadow-xl" style={{ background: cardBackground, color: settings.cardStyle === "minimal" ? settings.textColor : "#FFFFFF", borderRadius: radius }}>
            <div className="flex items-center gap-2 text-sm opacity-80"><Sparkles className="size-4" />{labels.program}</div>
            <h2 className="mt-4 text-3xl font-bold">{labels.title}</h2>
            <p className="mt-3 text-sm leading-6 opacity-90">{labels.intro}</p>
            <p className="mt-5 border-t border-white/20 pt-4 text-xs opacity-80">{fr ? "Une seule inscription pour rejoindre un ou plusieurs programmes." : "تسجيل واحد باش تنضم لبرنامج واحد أو أكثر."}</p>
          </div>
          <p className="rounded-2xl border border-border/70 bg-white/70 p-4 text-xs leading-5 opacity-80">{labels.privacy}</p>
        </section>

        <form onSubmit={submit} className="space-y-4 rounded-3xl border border-black/5 bg-white p-5 shadow-sm sm:p-7" style={{ borderRadius: radius }}>
          <div><h2 className="text-xl font-bold">{labels.join}</h2><p className="mt-1 text-sm text-slate-500">{fr ? "Quelques informations suffisent." : "شوية معلومات وبرك."}</p></div>
          <section className="space-y-3">
            <div><h3 className="text-sm font-bold">{labels.program}</h3><p className="mt-1 text-xs text-slate-500">{fr ? "Vous pouvez sélectionner plusieurs programmes. Chaque carte garde son propre solde." : "تنجم تختار أكثر من برنامج. كل بطاقة عندها رصيدها الخاص."}</p></div>
            {programs.length === 0 ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{fr ? "Aucun programme n'accepte actuellement de nouveaux clients. Contactez le commerce pour plus d'informations." : "ما فما حتى برنامج يقبل حرفاء جدد توّة. اتصل بالمحل لمزيد المعلومات."}</p> : null}
            {programs.map((program) => {
              const selected = selectedProgramIds.includes(program.id);
              return (
                <label key={program.id} className={"block cursor-pointer rounded-2xl border p-4 transition " + (selected ? "border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-200" : "border-slate-200 hover:border-slate-300")}>
                  <span className="flex items-start gap-3">
                    <input type="checkbox" checked={selected} onChange={(event) => setSelectedProgramIds((current) => event.target.checked ? [...current, program.id] : current.filter((id) => id !== program.id))} className="mt-1 size-4 accent-indigo-600" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-900">{program.name}</span>
                      <span className="mt-1 block text-xs font-medium text-indigo-700">{program.programType === "points" ? (fr ? program.pointsPerTnd + " point(s) par dinar dépensé" : program.pointsPerTnd + " نقطة لكل دينار") : (fr ? program.stampsTarget + " tampons pour la récompense" : program.stampsTarget + " طابع للمكافأة")}</span>
                      {program.description ? <span className="mt-2 block text-sm leading-5 text-slate-600">{program.description}</span> : null}
                      {program.rewards.length ? <span className="mt-2 block text-xs text-slate-500">{fr ? "Récompenses : " : "المكافآت: "}{program.rewards.map((reward) => reward.name + " (" + (program.programType === "points" ? reward.pointsCost : reward.stampsCost) + ")").join(" · ")}</span> : null}
                    </span>
                  </span>
                </label>
              );
            })}
          </section>
          <Field label={labels.name} value={fullName} onChange={setFullName} required autoComplete="name" />
          <Field label={labels.phone} value={phone} onChange={setPhone} required type="tel" placeholder="XX XXX XXX" />
          {settings.askEmail ? <Field label={labels.email} value={email} onChange={setEmail} required type="email" autoComplete="email" /> : null}
          {settings.askBirthDate ? <Field label={labels.birth} value={birthDate} onChange={setBirthDate} required type="date" /> : null}
          {message ? <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{message}</p> : null}
          <button type="submit" disabled={pending || selectedProgramIds.length === 0 || programs.length === 0} className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60" style={{ background: settings.brandColor }}>
            {pending ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
            {pending ? labels.loading : (fr ? (selectedProgramIds.length === 1 ? "Créer ma carte" : "Créer mes " + selectedProgramIds.length + " cartes") : (selectedProgramIds.length === 1 ? "إنشاء بطاقتي" : "إنشاء " + selectedProgramIds.length + " بطاقات"))}
          </button>
          <p className="text-center text-[11px] text-slate-400">{fr ? "Aucune application à télécharger." : "ما يلزمك حتى تطبيق تحمّلو."}</p>
        </form>
      </div>
    </main>
  );
}

function Field({ label, value, onChange, required, type = "text", placeholder, autoComplete }: {
  label: string; value: string; onChange: (value: string) => void; required: boolean;
  type?: string; placeholder?: string; autoComplete?: string;
}) {
  return <label className="block space-y-1.5"><span className="text-sm font-semibold text-slate-700">{label}{required ? " *" : ""}</span><input type={type} value={value} onChange={(event) => onChange(event.target.value)} required={required} placeholder={placeholder} autoComplete={autoComplete} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" /></label>;
}
