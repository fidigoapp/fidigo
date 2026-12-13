"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import QRCode from "qrcode";
import { useEffect } from "react";
import { Check, Copy, ImagePlus, LoaderCircle, Printer, RotateCcw, Save, Sparkles, X } from "lucide-react";
import { createMerchantLogoUploadAction, saveMerchantBrandingAction, saveMerchantLogoUrlAction } from "@/features/settings/actions/save-merchant-branding";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_MERCHANT_BRANDING, normalizeMerchantBranding, type MerchantBrandingSettings } from "@/features/settings/types/merchant-branding";
import type { Locale } from "@/lib/i18n/config";
import type { MerchantFeatureKey } from "@/features/subscriptions/types/merchant-features";

type Props = {
  locale: Locale;
  tenantName: string;
  tenantSlug: string;
  programName: string | null;
  programType: "points" | "stamps" | null;
  stampsTarget: number;
  initialSettings: MerchantBrandingSettings;
  initialLogoUrl: string | null;
  features: MerchantFeatureKey[];
};

const colorFields = [
  ["brandColor", "Couleur principale", "اللون الرئيسي"],
  ["accentColor", "Couleur secondaire", "اللون الثانوي"],
  ["backgroundColor", "Arrière-plan", "الخلفية"],
  ["textColor", "Couleur du texte", "لون الكتابة"],
] as const;

export function MerchantEnrollmentCustomizer({
  locale, tenantName, tenantSlug, programName, programType, stampsTarget, initialSettings, initialLogoUrl, features,
}: Props) {
  const fr = locale === "fr";
  const canBrand = features.includes("branding");
  const canEnrollment = features.includes("qr_enrollment");
  const canCustomizeEnrollment = features.includes("branding") && features.includes("qr_enrollment") && features.includes("enrollment_customization");
  const canInstall = features.includes("branding") && features.includes("pwa_install");
  const [settings, setSettings] = useState<MerchantBrandingSettings>(() => normalizeMerchantBranding(initialSettings));
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl ?? "");
  const [logoPreviewUrl, setLogoPreviewUrl] = useState(initialLogoUrl ?? "");
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const logoPreviewObjectUrl = useRef<string | null>(null);
  const [qrExpanded, setQrExpanded] = useState(false);
  const [section, setSection] = useState<"identity" | "colors" | "card" | "form" | "install">(() => canBrand ? "identity" : canEnrollment ? "form" : "install");
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [logoPending, startLogoTransition] = useTransition();
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("https://fidigo.app");

  useEffect(() => {
    setOrigin(window.location.origin);
    return () => {
      if (logoPreviewObjectUrl.current) URL.revokeObjectURL(logoPreviewObjectUrl.current);
    };
  }, []);

  const enrollmentUrl = useMemo(() => origin + "/" + locale + "/inscription/" + tenantSlug, [origin, locale, tenantSlug]);

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(enrollmentUrl, { width: 240, margin: 1, color: { dark: settings.brandColor, light: "#FFFFFF" } })
      .then((value) => { if (alive) setQr(value); })
      .catch(() => { if (alive) setQr(""); });
    return () => { alive = false; };
  }, [enrollmentUrl, settings.brandColor]);

  const update = <K extends keyof MerchantBrandingSettings>(key: K, value: MerchantBrandingSettings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
    setSaved(false);
    setMessage("");
  };

  const save = () => {
    startTransition(async () => {
      const result = await saveMerchantBrandingAction({ settings, logoUrl });
      setMessage(result.message);
      setSaved(result.success);
    });
  };

  const uploadLogo = (file?: File) => {
    if (!file) return;
    if (file.size < 1 || file.size > 2 * 1024 * 1024) {
      setMessage(fr ? "Le logo doit peser moins de 2 Mo." : "حجم اللوغو لازم يكون أقل من 2 Mo.");
      return;
    }

    const extensionByType: Record<string, "png" | "jpg" | "webp"> = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    };
    const extension = extensionByType[file.type];
    if (!extension) {
      setMessage(fr ? "Formats acceptés : PNG, JPG et WEBP." : "الصيغ المقبولة: PNG وJPG وWEBP.");
      return;
    }

    if (logoPreviewObjectUrl.current) URL.revokeObjectURL(logoPreviewObjectUrl.current);
    const localPreviewUrl = URL.createObjectURL(file);
    logoPreviewObjectUrl.current = localPreviewUrl;
    setLogoPreviewUrl(localPreviewUrl);
    setLogoLoadFailed(false);
    startLogoTransition(async () => {
      try {
        // Only a short-lived upload token crosses the Server Action boundary.
        // The image bytes travel directly from this browser to Supabase Storage.
        const authorization = await createMerchantLogoUploadAction(extension);
        if (!authorization.success) {
          setMessage(authorization.message);
          return;
        }

        const supabase = createClient();
        const { error: uploadError } = await supabase.storage
          .from("merchant-branding")
          .uploadToSignedUrl(authorization.path, authorization.token, file, {
            contentType: file.type,
            cacheControl: "3600",
          });

        if (uploadError) {
          console.error("[Fidigo] Logo upload failed", uploadError);
          setMessage((fr ? "Échec Supabase Storage : " : "فشل الرفع: ") + uploadError.message);
          return;
        }

        const persisted = await saveMerchantLogoUrlAction(authorization.path);
        if (!persisted.success) {
          setMessage(persisted.message);
          return;
        }

        setLogoUrl(persisted.url);
        setLogoPreviewUrl(persisted.url);
        if (logoPreviewObjectUrl.current) {
          URL.revokeObjectURL(logoPreviewObjectUrl.current);
          logoPreviewObjectUrl.current = null;
        }
        setMessage(fr ? "Logo enregistré et aperçu actualisé." : "تم حفظ الشعار وتحديث المعاينة.");
        setSaved(false);
      } catch {
        setMessage(fr ? "Une erreur est survenue pendant le téléversement." : "صار خطأ وقت رفع اللوغو.");
      }
    });
  };

  const reset = () => {
    setSettings(DEFAULT_MERCHANT_BRANDING);
    setSaved(false);
    setMessage(fr ? "Valeurs par défaut chargées. Enregistrez pour les appliquer." : "تم تحميل الإعدادات الأصلية. احفظ للتطبيق.");
  };

  const labels = fr ? {
    title: "Studio de personnalisation",
    subtitle: "Créez une identité cohérente entre votre inscription et votre carte de fidélité.",
    live: "Aperçu en direct",
    identity: "Identité",
    colors: "Couleurs & style",
    card: "Carte fidélité",
    form: "Inscription",
    install: "Installation de la carte",
    logo: "Logo du commerce",
    logoHint: "PNG, JPG ou WEBP · 2 Mo maximum",
    upload: "Choisir un logo",
    welcomeTitle: "Titre d'accueil",
    welcomeMessage: "Message de bienvenue",
    cardTitle: "Titre affiché sur la carte",
    cardFooter: "Texte en bas de carte",
    primary: "Couleur principale",
    secondary: "Couleur secondaire",
    background: "Arrière-plan",
    text: "Texte",
    cardStyle: "Style de carte",
    classic: "Classique",
    gradient: "Dégradé",
    minimal: "Minimal",
    pattern: "Motif",
    none: "Aucun",
    dots: "Points",
    stripes: "Rayures",
    corners: "Arrondis",
    rounded: "Très arrondis",
    soft: "Doux",
    square: "Carrés",
    typography: "Typographie",
    modern: "Moderne",
    elegant: "Élégante",
    showLogo: "Afficher le logo sur la carte",
    showQr: "Afficher le QR code personnel",
    showProgress: "Afficher la progression",
    askEmail: "Demander l'adresse e-mail",
    askBirth: "Demander la date de naissance",
    enrollmentEnabled: "Activer l'inscription publique",
    enrollmentHint: "Quand cette option est activée, le lien et le QR code permettent aux clients de s'inscrire.",
    save: "Enregistrer les personnalisations",
    saving: "Enregistrement…",
    reset: "Réinitialiser",
    saved: "Tout est enregistré",
    pending: "Les changements ne sont pas encore enregistrés",
    copy: "Copier le lien",
    copied: "Lien copié",
    linkNote: settings.enrollmentEnabled ? "Sur Android, scannez le QR avec l’appareil photo puis touchez la bannière ou le lien affiché pour ouvrir le formulaire dans le navigateur." : "Activez l'inscription publique dans l'onglet Inscription pour rendre ce lien accessible.",
    program: "Programme de fidélité",
    balance: programType === "points" ? "250 points" : "6 / " + stampsTarget + " tampons",
    reward: "Prochaine récompense",
    previewForm: "Aperçu du formulaire client",
    firstName: "Prénom et nom",
    phone: "Téléphone",
    email: "Adresse e-mail",
    birth: "Date de naissance",
    secure: "Chaque commerce conserve ses propres réglages.",
    installButton: "Texte du bouton d’installation",
    installInstalled: "Message lorsque la carte est installée",
    installHelp: "Message d’aide sous le bouton",
    installIos: "Instructions pour iPhone / Safari",
    installAndroid: "Instructions pour Android / navigateur",
    showInstall: "Afficher le bouton d’ajout à l’écran d’accueil",
    installPreview: "Aperçu du bouton d’installation",
  } : {
    title: "فضاء التخصيص",
    subtitle: "اعمل هوية متناسقة بين التسجيل وبطاقة الوفاء.",
    live: "معاينة مباشرة",
    identity: "الهوية",
    colors: "الألوان والتصميم",
    card: "بطاقة الوفاء",
    form: "التسجيل",
    install: "تثبيت البطاقة",
    logo: "لوغو المحل",
    logoHint: "PNG أو JPG أو WEBP · أقصى حد 2 Mo",
    upload: "اختار لوغو",
    welcomeTitle: "عنوان الترحيب",
    welcomeMessage: "رسالة الترحيب",
    cardTitle: "عنوان البطاقة",
    cardFooter: "النص أسفل البطاقة",
    primary: "اللون الرئيسي",
    secondary: "اللون الثانوي",
    background: "الخلفية",
    text: "الكتابة",
    cardStyle: "تصميم البطاقة",
    classic: "كلاسيكي",
    gradient: "متدرج",
    minimal: "بسيط",
    pattern: "النقشة",
    none: "بدون",
    dots: "نقاط",
    stripes: "خطوط",
    corners: "الحواف",
    rounded: "مدورة برشة",
    soft: "ناعمة",
    square: "مربعة",
    typography: "الخط",
    modern: "عصري",
    elegant: "أنيق",
    showLogo: "إظهار اللوغو على البطاقة",
    showQr: "إظهار QR الشخصي",
    showProgress: "إظهار التقدم",
    askEmail: "طلب البريد الإلكتروني",
    askBirth: "طلب تاريخ الولادة",
    enrollmentEnabled: "تفعيل التسجيل العمومي",
    enrollmentHint: "وقت تفعّل الاختيار هذا، الحرفاء ينجموا يسجلوا بالرابط والـ QR.",
    save: "احفظ التخصيصات",
    saving: "جاري الحفظ…",
    reset: "رجّع الإعدادات الأصلية",
    saved: "كل شيء محفوظ",
    pending: "التغييرات مازالت موش محفوظة",
    copy: "انسخ الرابط",
    copied: "تم النسخ",
    linkNote: settings.enrollmentEnabled ? "في Android، امسح QR بالكاميرا واضغط على الرابط اللي يظهر باش تفتح استمارة التسجيل في المتصفح." : "فعّل التسجيل العمومي من قسم التسجيل باش الرابط يخدم.",
    program: "برنامج الوفاء",
    balance: programType === "points" ? "250 نقطة" : "6 / " + stampsTarget + " طوابع",
    reward: "المكافأة القادمة",
    previewForm: "معاينة استمارة الحريف",
    firstName: "الاسم واللقب",
    phone: "رقم التليفون",
    email: "البريد الإلكتروني",
    birth: "تاريخ الولادة",
    secure: "كل محل عنده إعداداته الخاصة.",
    installButton: "النص على زر التثبيت",
    installInstalled: "الرسالة بعد تثبيت البطاقة",
    installHelp: "رسالة المساعدة تحت الزر",
    installIos: "تعليمات iPhone وSafari",
    installAndroid: "تعليمات Android والمتصفح",
    showInstall: "إظهار زر إضافة البطاقة للشاشة الرئيسية",
    installPreview: "معاينة زر التثبيت",
  };

  const installCopy = fr ? {
    button: settings.installButtonText,
    installed: settings.installInstalledText,
    help: settings.installHelpText,
    ios: settings.installIosInstructions,
    android: settings.installAndroidInstructions,
  } : {
    button: settings.installButtonTextAr,
    installed: settings.installInstalledTextAr,
    help: settings.installHelpTextAr,
    ios: settings.installIosInstructionsAr,
    android: settings.installAndroidInstructionsAr,
  };

  const nav = [
    ...(canBrand ? [
      { id: "identity" as const, label: labels.identity },
      { id: "colors" as const, label: labels.colors },
      { id: "card" as const, label: labels.card },
    ] : []),
    ...(canEnrollment ? [{ id: "form" as const, label: labels.form }] : []),
    ...(canInstall ? [{ id: "install" as const, label: labels.install }] : []),
  ];

  const cardBackground = settings.cardStyle === "gradient"
    ? `linear-gradient(135deg, ${settings.brandColor}, ${settings.accentColor})`
    : settings.cardStyle === "classic" ? settings.brandColor : settings.backgroundColor;
  const cornerRadius = settings.cornerStyle === "square" ? "8px" : settings.cornerStyle === "soft" ? "18px" : "28px";
  const pattern = settings.cardPattern === "dots"
    ? "radial-gradient(rgba(255,255,255,.2) 1px, transparent 1px)"
    : settings.cardPattern === "stripes"
      ? "repeating-linear-gradient(135deg, transparent, transparent 12px, rgba(255,255,255,.08) 12px, rgba(255,255,255,.08) 24px)"
      : "none";

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <div className="flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="size-4" /> Fidigo Studio</div>
        <h3 className="text-xl font-semibold tracking-tight">{labels.title}</h3>
        <p className="text-sm text-secondary-text">{labels.subtitle}</p>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <nav className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label={labels.title}>
            {nav.map((item) => (
              <button key={item.id} type="button" onClick={() => setSection(item.id)} className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${section === item.id ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-card hover:bg-muted"}`}>
                {item.label}
              </button>
            ))}
          </nav>

          {section === "identity" ? (
            <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <div><h4 className="font-semibold">{labels.identity}</h4><p className="text-sm text-secondary-text">{tenantName}</p></div>
              <div className="flex flex-wrap items-center gap-4">
                <div className="grid size-20 place-items-center overflow-hidden rounded-2xl border border-dashed border-border bg-muted">
                  {logoPreviewUrl && !logoLoadFailed ? <img src={logoPreviewUrl} alt="Logo du commerce" onError={() => setLogoLoadFailed(true)} className="size-full object-contain" /> : <ImagePlus className="size-7 text-muted-foreground" />}
                </div>
                <div className="space-y-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-semibold hover:bg-muted">
                    <ImagePlus className="size-4" /> {logoPending ? "…" : labels.upload}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={logoPending} onChange={(event) => { uploadLogo(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
                  </label>
                  <p className="text-xs text-secondary-text">{labels.logoHint}</p>
                  {logoPending ? <p className="text-xs font-medium text-primary">{fr ? "Téléversement en cours…" : "جاري رفع اللوغو…"}</p> : null}
                  {logoLoadFailed ? <p className="text-xs text-destructive">{fr ? "Aperçu indisponible. Vérifiez le fichier ou réessayez." : "المعاينة غير متوفرة. تثبّت من الملف وعاود."}</p> : null}
                </div>
              </div>
              <Field label={labels.welcomeTitle} value={settings.welcomeTitle} onChange={(value) => update("welcomeTitle", value)} />
              <Field label={labels.welcomeMessage} value={settings.welcomeMessage} onChange={(value) => update("welcomeMessage", value)} multiline />
            </section>
          ) : null}

          {section === "colors" ? (
            <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <h4 className="font-semibold">{labels.colors}</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {colorFields.map(([key, frLabel, arLabel]) => (
                  <label key={key} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <span className="text-sm font-medium">{fr ? frLabel : arLabel}</span>
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-xs text-secondary-text">{settings[key]}</span>
                      <input type="color" value={settings[key]} onChange={(event) => update(key, event.target.value)} aria-label={fr ? frLabel : arLabel} className="size-9 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
                    </span>
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {[["Indigo", "#4F46E5", "#14B8A6"], ["Corail", "#E85D75", "#F5A65B"], ["Émeraude", "#047857", "#A3E635"], ["Nuit", "#172554", "#38BDF8"], ["Terracotta", "#B45309", "#FBBF24"]].map(([name, primary, accent]) => (
                  <button key={name} type="button" onClick={() => { update("brandColor", primary); update("accentColor", accent); }} className="flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted">
                    <span className="size-3 rounded-full" style={{ background: primary }} /><span className="size-3 rounded-full" style={{ background: accent }} />{name}
                  </button>
                ))}
              </div>
              <Choice label={labels.cardStyle} value={settings.cardStyle} options={[["classic", labels.classic], ["gradient", labels.gradient], ["minimal", labels.minimal]]} onChange={(value) => update("cardStyle", value as MerchantBrandingSettings["cardStyle"])} />
              <Choice label={labels.pattern} value={settings.cardPattern} options={[["none", labels.none], ["dots", labels.dots], ["stripes", labels.stripes]]} onChange={(value) => update("cardPattern", value as MerchantBrandingSettings["cardPattern"])} />
              <Choice label={labels.corners} value={settings.cornerStyle} options={[["rounded", labels.rounded], ["soft", labels.soft], ["square", labels.square]]} onChange={(value) => update("cornerStyle", value as MerchantBrandingSettings["cornerStyle"])} />
              <Choice label={labels.typography} value={settings.fontStyle} options={[["modern", labels.modern], ["classic", labels.elegant]]} onChange={(value) => update("fontStyle", value as MerchantBrandingSettings["fontStyle"])} />
            </section>
          ) : null}

          {section === "card" ? (
            <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <h4 className="font-semibold">{labels.card}</h4>
              <Field label={labels.cardTitle} value={settings.cardTitle} onChange={(value) => update("cardTitle", value)} />
              <Field label={labels.cardFooter} value={settings.cardFooter} onChange={(value) => update("cardFooter", value)} />
              <Toggle label={labels.showLogo} checked={settings.showLogoOnCard} onChange={(value) => update("showLogoOnCard", value)} />
              <Toggle label={labels.showQr} checked={settings.showQrOnCard} onChange={(value) => update("showQrOnCard", value)} />
              <Toggle label={labels.showProgress} checked={settings.showProgressOnCard} onChange={(value) => update("showProgressOnCard", value)} />
            </section>
          ) : null}

          {section === "form" ? (
            <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <h4 className="font-semibold">{labels.form}</h4>
              <Toggle label={labels.enrollmentEnabled} checked={settings.enrollmentEnabled} onChange={(value) => update("enrollmentEnabled", value)} />
              <p className="text-xs text-secondary-text">{labels.enrollmentHint}</p>
              {canCustomizeEnrollment ? (
                <>
                  <Toggle label={labels.askEmail} checked={settings.askEmail} onChange={(value) => update("askEmail", value)} />
                  <Toggle label={labels.askBirth} checked={settings.askBirthDate} onChange={(value) => update("askBirthDate", value)} />
                  <div className="rounded-xl bg-muted/60 p-3 text-xs leading-5 text-secondary-text">{labels.secure}</div>
                </>
              ) : (
                <p className="rounded-xl bg-muted/60 p-3 text-xs leading-5 text-secondary-text">
                  {fr ? "La personnalisation des champs du formulaire est disponible dans une offre supérieure." : "تخصيص خانات الاستمارة متوفر في عرض أعلى."}
                </p>
              )}
            </section>
          ) : null}

          {section === "install" ? (
            <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <div><h4 className="font-semibold">{labels.install}</h4><p className="mt-1 text-sm text-secondary-text">{fr ? "Personnalisez le bouton et les consignes affichés sur la carte de fidélité du client." : "خصص الزر والتعليمات اللي يظهروا في بطاقة الحريف."}</p></div>
              <Toggle label={labels.showInstall} checked={settings.showInstallButton} onChange={(value) => update("showInstallButton", value)} />
              <Field label={labels.installButton} value={installCopy.button} onChange={(value) => update(fr ? "installButtonText" : "installButtonTextAr", value)} />
              <Field label={labels.installInstalled} value={installCopy.installed} onChange={(value) => update(fr ? "installInstalledText" : "installInstalledTextAr", value)} />
              <Field label={labels.installHelp} value={installCopy.help} onChange={(value) => update(fr ? "installHelpText" : "installHelpTextAr", value)} multiline />
              <Field label={labels.installIos} value={installCopy.ios} onChange={(value) => update(fr ? "installIosInstructions" : "installIosInstructionsAr", value)} multiline />
              <Field label={labels.installAndroid} value={installCopy.android} onChange={(value) => update(fr ? "installAndroidInstructions" : "installAndroidInstructionsAr", value)} multiline />
              <div className="space-y-2 rounded-xl bg-muted/50 p-3">
                <p className="text-xs font-semibold">{labels.installPreview}</p>
                {settings.showInstallButton ? <div className="rounded-xl px-4 py-3 text-center text-sm font-semibold text-white shadow-sm" style={{ background: settings.brandColor, borderRadius: cornerRadius, fontFamily: settings.fontStyle === "classic" ? "Georgia, serif" : "inherit" }}>{installCopy.button || (fr ? DEFAULT_MERCHANT_BRANDING.installButtonText : DEFAULT_MERCHANT_BRANDING.installButtonTextAr)}</div> : <p className="text-xs text-secondary-text">{fr ? "Le bouton est masqué." : "الزر مخفي."}</p>}
                <p className="text-center text-xs text-secondary-text">{installCopy.help}</p>
              </div>
            </section>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold">{saved ? labels.saved : labels.pending}</p>
              {message ? <p className="mt-1 text-xs text-secondary-text" role="status">{message}</p> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={reset} disabled={isPending} className="inline-flex items-center gap-2 rounded-xl border border-border px-3 py-2.5 text-sm font-semibold hover:bg-muted disabled:opacity-50"><RotateCcw className="size-4" />{labels.reset}</button>
              <button type="button" onClick={save} disabled={isPending || logoPending} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-60">{isPending ? <LoaderCircle className="size-4 animate-spin" /> : saved ? <Check className="size-4" /> : <Save className="size-4" />}{isPending ? labels.saving : labels.save}</button>
            </div>
          </div>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between"><h4 className="text-sm font-semibold">{labels.live}</h4><span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">LIVE</span></div>
            <div className="space-y-3 rounded-2xl p-3" style={{ background: settings.backgroundColor, color: settings.textColor }}>
              <div className="text-center">
                {settings.showLogoOnCard && logoPreviewUrl && !logoLoadFailed ? <img src={logoPreviewUrl} alt="" onError={() => setLogoLoadFailed(true)} className="mx-auto mb-2 size-12 rounded-xl bg-white object-contain p-1" /> : null}
                <p className="text-lg font-bold" style={{ fontFamily: settings.fontStyle === "classic" ? "Georgia, serif" : "inherit" }}>{settings.welcomeTitle}</p>
                <p className="mt-1 text-xs opacity-70">{settings.welcomeMessage}</p>
              </div>
              <div className="overflow-hidden p-4 shadow-lg" style={{ background: cardBackground, backgroundImage: pattern, backgroundSize: settings.cardPattern === "dots" ? "14px 14px" : "auto", color: settings.cardStyle === "minimal" ? settings.textColor : "#FFFFFF", borderRadius: cornerRadius, fontFamily: settings.fontStyle === "classic" ? "Georgia, serif" : "inherit" }}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[.18em] opacity-80">{tenantName}</p>
                    <p className="mt-1 text-lg font-bold">{settings.cardTitle}</p>
                  </div>
                  {settings.showLogoOnCard && logoPreviewUrl && !logoLoadFailed ? <img src={logoPreviewUrl} alt="" onError={() => setLogoLoadFailed(true)} className="size-10 rounded-lg bg-white object-contain p-1" /> : <span className="rounded-lg bg-white/15 px-2 py-1 text-xs font-bold">F</span>}
                </div>
                <div className="mt-7 flex items-end justify-between gap-3">
                  <div><p className="text-[10px] opacity-75">{programName || labels.program}</p><p className="mt-1 text-xl font-bold">{labels.balance}</p></div>
                  {settings.showQrOnCard ? <div className="grid size-12 place-items-center rounded-lg bg-white text-slate-900"><span className="text-[9px] font-bold">QR</span></div> : null}
                </div>
                {settings.showProgressOnCard ? <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/25"><div className="h-full w-3/5 rounded-full bg-white" /></div> : null}
                <p className="mt-3 text-[10px] opacity-80">{settings.cardFooter}</p>
              </div>
              {canEnrollment ? <div className="rounded-xl bg-white p-3 shadow-sm">
                <p className="text-xs font-semibold">{labels.previewForm}</p>
                {[labels.firstName, labels.phone, ...(settings.askEmail ? [labels.email] : []), ...(settings.askBirthDate ? [labels.birth] : [])].map((label) => <div key={label} className="mt-2 rounded-lg border border-slate-200 px-3 py-2 text-[11px] text-slate-400">{label}</div>)}
                <div className="mt-3 rounded-lg px-3 py-2 text-center text-xs font-semibold text-white" style={{ background: settings.brandColor }}>Continuer</div>
              </div> : null}
            </div>
            <p className="mt-3 text-xs text-secondary-text">{labels.program} · {programType === "points" ? "Points" : programType === "stamps" ? "Tampons · " + stampsTarget : "—"}</p>
            {canInstall && settings.showInstallButton ? <div className="mt-4 space-y-2"><div className="rounded-xl px-3 py-3 text-center text-xs font-semibold text-white" style={{ background: settings.brandColor, borderRadius: cornerRadius }}>{settings.installButtonText || DEFAULT_MERCHANT_BRANDING.installButtonText}</div><p className="text-center text-[10px] leading-4 opacity-70">{settings.installHelpText}</p></div> : null}
          </section>

          {canEnrollment ? <section id="qr-code" className="scroll-mt-24 rounded-2xl border border-border bg-card p-4">
            <h4 className="text-sm font-semibold">QR code d'inscription</h4>
            <div className="mt-3 flex items-center gap-3">
              {qr ? <button type="button" onClick={() => setQrExpanded(true)} aria-label={fr ? "Agrandir le QR code" : "تكبير QR code"} className="shrink-0 rounded-xl border bg-white p-1 transition hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><img src={qr} alt="QR code d'inscription" className="size-28" /></button> : <div className="grid size-28 shrink-0 place-items-center rounded-xl bg-muted text-xs text-secondary-text">{fr ? "QR indisponible" : "QR غير متوفر"}</div>}
              <div className="min-w-0 flex-1">
                <p className="break-all text-xs text-secondary-text">{enrollmentUrl}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(enrollmentUrl); setCopied(true); window.setTimeout(() => setCopied(false), 1600); } catch { setCopied(false); } }} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-muted"><Copy className="size-3.5" />{copied ? labels.copied : labels.copy}</button>
                  <button type="button" disabled={!qr} onClick={() => { const printWindow = window.open("", "_blank", "width=640,height=760"); if (!printWindow) { setMessage(fr ? "Autorisez les fenêtres pop-up pour imprimer le QR code." : "فعّل النوافذ المنبثقة باش تطبع QR code."); return; } const doc = printWindow.document; doc.title = "QR code - " + tenantName; const style = doc.createElement("style"); style.textContent = "body{font-family:Arial,sans-serif;text-align:center;padding:36px;color:#111}img{width:360px;height:360px;image-rendering:pixelated}h1{font-size:28px}p{font-size:14px;overflow-wrap:anywhere}@media print{button{display:none}}"; const heading = doc.createElement("h1"); heading.textContent = tenantName; const image = doc.createElement("img"); image.src = qr; image.alt = "QR code d'inscription"; const caption = doc.createElement("p"); caption.textContent = fr ? "Scannez ce QR code, puis touchez le lien proposé par votre téléphone pour ouvrir l’inscription." : "امسح QR واضغط على الرابط اللي يقترحو تليفونك باش تفتح التسجيل."; const link = doc.createElement("p"); link.textContent = enrollmentUrl; const printButton = doc.createElement("button"); printButton.textContent = fr ? "Imprimer" : "طباعة"; printButton.onclick = () => printWindow.print(); doc.head.appendChild(style); doc.body.append(heading, image, caption, link, printButton); printWindow.focus(); }} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50"><Printer className="size-3.5" />{fr ? "Imprimer" : "طباعة"}</button>
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs text-secondary-text">{labels.linkNote}</p>
            {qrExpanded ? <div role="dialog" aria-modal="true" aria-label={fr ? "QR code d'inscription agrandi" : "QR code للتسجيل"} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onClick={() => setQrExpanded(false)}><div className="w-full max-w-md rounded-2xl bg-white p-5 text-center text-slate-900 shadow-2xl" onClick={(event) => event.stopPropagation()}><div className="mb-3 flex items-center justify-between"><h5 className="font-semibold">{tenantName}</h5><button type="button" onClick={() => setQrExpanded(false)} aria-label={fr ? "Fermer" : "إغلاق"} className="rounded-lg p-2 hover:bg-slate-100"><X className="size-5" /></button></div>{qr ? <img src={qr} alt="QR code d'inscription à scanner" className="mx-auto aspect-square w-full max-w-[340px] rounded-xl object-contain" /> : null}<p className="mt-3 text-sm font-medium">{fr ? "Scannez ce QR code, puis touchez le lien proposé par votre téléphone pour ouvrir l’inscription." : "امسح QR واضغط على الرابط اللي يقترحو تليفونك باش تفتح التسجيل."}</p><p className="mt-2 break-all text-xs text-slate-500">{enrollmentUrl}</p><button type="button" onClick={() => { setQrExpanded(false); const printWindow = window.open("", "_blank", "width=640,height=760"); if (!printWindow) { setMessage(fr ? "Autorisez les fenêtres pop-up pour imprimer le QR code." : "فعّل النوافذ المنبثقة باش تطبع QR code."); return; } const doc = printWindow.document; doc.title = "QR code - " + tenantName; const style = doc.createElement("style"); style.textContent = "body{font-family:Arial,sans-serif;text-align:center;padding:36px;color:#111}img{width:360px;height:360px;image-rendering:pixelated}h1{font-size:28px}p{font-size:14px;overflow-wrap:anywhere}"; const heading = doc.createElement("h1"); heading.textContent = tenantName; const image = doc.createElement("img"); image.src = qr; image.alt = "QR code d'inscription"; const caption = doc.createElement("p"); caption.textContent = fr ? "Scannez ce QR code, puis touchez le lien proposé par votre téléphone pour ouvrir l’inscription." : "امسح QR واضغط على الرابط اللي يقترحو تليفونك باش تفتح التسجيل."; const link = doc.createElement("p"); link.textContent = enrollmentUrl; doc.head.appendChild(style); doc.body.append(heading, image, caption, link); printWindow.focus(); printWindow.print(); }} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white"><Printer className="size-4" />{fr ? "Imprimer le QR code" : "طباعة QR code"}</button></div></div> : null}
          </section> : null}
        </aside>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, multiline = false }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean }) {
  return <label className="block space-y-1.5"><span className="text-sm font-medium">{label}</span>{multiline ? <textarea value={value} onChange={(event) => onChange(event.target.value)} maxLength={220} rows={3} className="w-full resize-y rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/30" /> : <input value={value} onChange={(event) => onChange(event.target.value)} maxLength={80} className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/30" />}</label>;
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border px-3 py-3 text-sm"><span>{label}</span><input type="checkbox" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} className="size-4 accent-primary" /></label>;
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return <div className="space-y-2"><p className="text-sm font-medium">{label}</p><div className="flex flex-wrap gap-2">{options.map(([option, title]) => <button key={option} type="button" onClick={() => onChange(option)} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${value === option ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}>{title}</button>)}</div></div>;
}
