"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { CalendarDays, Camera, Copy, Mail, Phone, UserRound } from "lucide-react";

function Accordion({ id, title, expanded, onToggle, children }: { id: string; title: string; expanded: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card">
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left font-semibold hover:bg-muted/40">
        <span>{title}</span><span className="text-xl text-primary">{expanded ? "−" : "+"}</span>
      </button>
      {expanded ? <div className="border-t border-border p-4">{children}</div> : null}
    </section>
  );
}

type Props = {
  locale: "fr" | "ar";
  tenantName: string;
  tenantSlug: string;
  programName: string | null;
  programType: "points" | "stamps" | null;
  stampsTarget: number;
};

export function MerchantEnrollmentCustomizer({ locale, tenantName, tenantSlug, programName, programType, stampsTarget }: Props) {
  const fr = locale === "fr";
  const [expanded, setExpanded] = useState("customize");
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [birthDateEnabled, setBirthDateEnabled] = useState(false);
  const [welcome, setWelcome] = useState(fr ? "Rejoignez notre programme de fidélité !" : "انضم لبرنامج الوفاء متاعنا!");
  const [logoPreview, setLogoPreview] = useState("");
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);

  const enrollmentUrl = useMemo(() => {
    const origin = typeof window === "undefined" ? "https://fidigo.app" : window.location.origin;
    return origin + "/" + locale + "/inscription/" + tenantSlug;
  }, [locale, tenantSlug]);

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(enrollmentUrl, { width: 240, margin: 1, color: { dark: "#172554", light: "#FFFFFF" } })
      .then((value) => { if (alive) setQr(value); })
      .catch(() => { if (alive) setQr(""); });
    return () => { alive = false; };
  }, [enrollmentUrl]);

  useEffect(() => () => {
    if (logoPreview.startsWith("blob:")) URL.revokeObjectURL(logoPreview);
  }, [logoPreview]);

  const labels = fr ? {
    title: "Personnaliser l’inscription client",
    intro: "Choisissez les informations demandées et voyez immédiatement le rendu du formulaire.",
    profile: "1. Identité du commerce",
    form: "2. Formulaire d’inscription",
    preview: "Aperçu en direct",
    logo: "Ajouter le logo du commerce",
    logoHint: "PNG, JPG ou WEBP — aperçu local uniquement pour le moment",
    welcome: "Message d’accueil",
    email: "Demander l’adresse e-mail",
    birth: "Demander la date de naissance",
    required: "Obligatoire",
    first: "Prénom",
    last: "Nom",
    phone: "Téléphone",
    emailLabel: "Adresse e-mail",
    birthLabel: "Date de naissance",
    link: "3. Lien et QR code du commerce",
    copy: "Copier le lien",
    copied: "Lien copié",
    linkNote: "Adresse proposée pour ce commerce. La page publique d’inscription sera activée dans la prochaine étape.",
    card: "Carte de fidélité",
    stamps: "Tampons",
    points: "Points",
    previewOnly: "Aperçu uniquement — les réglages et le logo ne sont pas encore enregistrés.",
  } : {
    title: "تخصيص تسجيل الحرفاء",
    intro: "اختار المعلومات اللي تحب تطلبها وشوف المعاينة مباشرة.",
    profile: "1. هوية المحل",
    form: "2. استمارة التسجيل",
    preview: "معاينة مباشرة",
    logo: "زيد لوغو المحل",
    logoHint: "PNG أو JPG أو WEBP — معاينة محلية فقط توّة",
    welcome: "كلمة الترحيب",
    email: "اطلب البريد الإلكتروني",
    birth: "اطلب تاريخ الولادة",
    required: "إجباري",
    first: "الاسم",
    last: "اللقب",
    phone: "التليفون",
    emailLabel: "البريد الإلكتروني",
    birthLabel: "تاريخ الولادة",
    link: "3. رابط و QR متاع المحل",
    copy: "انسخ الرابط",
    copied: "تنسخ الرابط",
    linkNote: "هذا رابط مقترح للمحل. صفحة التسجيل الحقيقية تتفعل في المرحلة الجاية.",
    card: "بطاقة الوفاء",
    stamps: "طوابع",
    points: "نقاط",
    previewOnly: "معاينة فقط — الإعدادات واللوغو مازال ما تسجلوش.",
  };

  return (
    <div className="space-y-4">
      <div><h3 className="text-base font-semibold">{labels.title}</h3><p className="mt-1 text-sm text-secondary-text">{labels.intro}</p></div>

      <Accordion id="customize" title={labels.profile} expanded={expanded === "customize"} onToggle={() => setExpanded(expanded === "customize" ? "" : "customize")}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-dashed border-border bg-muted">
            {logoPreview ? <img src={logoPreview} alt="Logo du commerce" className="size-full object-contain" /> : <Camera className="size-7 text-muted-foreground" />}
          </div>
          <div className="min-w-0 flex-1">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-medium hover:bg-muted">
              <Camera className="size-4" /> {labels.logo}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                if (file.size > 2 * 1024 * 1024) {
                  window.alert(fr ? "Le logo doit faire moins de 2 Mo." : "اللوغو لازم يكون أقل من 2 Mo.");
                  event.currentTarget.value = "";
                  return;
                }
                setLogoPreview(URL.createObjectURL(file));
              }} />
            </label>
            <p className="mt-2 text-xs text-secondary-text">{labels.logoHint}</p>
          </div>
        </div>
        <div className="mt-4"><label className="mb-1.5 block text-sm font-medium" htmlFor="fidigo-welcome">{labels.welcome}</label><input id="fidigo-welcome" value={welcome} onChange={(event) => setWelcome(event.target.value)} maxLength={100} className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/30" /></div>
      </Accordion>

      <Accordion id="fields" title={labels.form} expanded={expanded === "fields"} onToggle={() => setExpanded(expanded === "fields" ? "" : "fields")}>
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-border p-3"><span className="flex items-center gap-2 text-sm"><UserRound className="size-4" />{labels.first}</span><span className="text-xs font-semibold text-emerald-600">{labels.required}</span></div>
          <div className="flex items-center justify-between rounded-xl border border-border p-3"><span className="flex items-center gap-2 text-sm"><UserRound className="size-4" />{labels.last}</span><span className="text-xs font-semibold text-emerald-600">{labels.required}</span></div>
          <div className="flex items-center justify-between rounded-xl border border-border p-3"><span className="flex items-center gap-2 text-sm"><Phone className="size-4" />{labels.phone}</span><span className="text-xs font-semibold text-emerald-600">{labels.required}</span></div>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm"><span className="flex items-center gap-2"><Mail className="size-4" />{labels.email}</span><input type="checkbox" checked={emailEnabled} onChange={(event) => setEmailEnabled(event.target.checked)} className="size-4 accent-primary" /></label>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm"><span className="flex items-center gap-2"><CalendarDays className="size-4" />{labels.birth}</span><input type="checkbox" checked={birthDateEnabled} onChange={(event) => setBirthDateEnabled(event.target.checked)} className="size-4 accent-primary" /></label>
        </div>
      </Accordion>

      <Accordion id="link" title={labels.link} expanded={expanded === "link"} onToggle={() => setExpanded(expanded === "link" ? "" : "link")}>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="min-w-0"><p className="break-all rounded-lg bg-muted px-3 py-2 text-sm">{enrollmentUrl}</p><p className="mt-2 text-xs text-secondary-text">{labels.linkNote}</p><button type="button" onClick={async () => { try { await navigator.clipboard.writeText(enrollmentUrl); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); } }} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"><Copy className="size-4" />{copied ? labels.copied : labels.copy}</button></div>
          {qr ? <img src={qr} alt="QR code du lien d'inscription proposé" className="mx-auto size-36 rounded-xl border bg-white p-2" /> : null}
        </div>
      </Accordion>

      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
        <p className="mb-3 text-sm font-semibold">{labels.preview}</p>
        <div className="mx-auto max-w-sm rounded-2xl border border-border bg-background p-4 shadow-sm">
          <div className="mb-4 flex items-center gap-3"><div className="grid size-12 place-items-center overflow-hidden rounded-xl bg-muted">{logoPreview ? <img src={logoPreview} alt="" className="size-full object-contain" /> : <span className="font-bold text-primary">F</span>}</div><div><p className="font-semibold">{tenantName}</p><p className="text-xs text-secondary-text">{labels.card}</p></div></div>
          <p className="mb-3 text-sm font-medium">{welcome}</p>
          <div className="space-y-2">{[labels.first, labels.last, labels.phone, ...(emailEnabled ? [labels.emailLabel] : []), ...(birthDateEnabled ? [labels.birthLabel] : [])].map((label) => <div key={label} className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground">{label} *</div>)}</div>
          <div className="mt-4 rounded-xl bg-primary/5 p-3 text-xs text-secondary-text">{programName || labels.card} · {programType === "points" ? labels.points : labels.stamps} {programType === "stamps" ? "· " + stampsTarget : ""}</div>
        </div>
        <p className="mt-3 text-center text-xs text-secondary-text">{labels.previewOnly}</p>
      </div>
    </div>
  );
}
