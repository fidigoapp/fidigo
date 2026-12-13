"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { DEFAULT_MERCHANT_BRANDING, type MerchantBrandingSettings } from "@/features/settings/types/merchant-branding";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type Props = { locale: string; settings: MerchantBrandingSettings };

export function InstallCardPwa({ locale, settings }: Props) {
  const isFrench = locale === "fr";
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [browser, setBrowser] = useState("other");
  const [guideIsFrench, setGuideIsFrench] = useState(isFrench);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    const userAgent = window.navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(userAgent);
    const deviceLanguage = navigator.language.toLowerCase();
    setGuideIsFrench(deviceLanguage.startsWith("ar") ? false : deviceLanguage.startsWith("fr") ? true : isFrench);
    const browserName = /SamsungBrowser/i.test(userAgent) ? "samsung"
      : /EdgA?\//i.test(userAgent) ? "edge"
        : /Firefox\//i.test(userAgent) ? "firefox"
          : /CriOS|Chrome\//i.test(userAgent) ? "chrome"
            : /Safari\//i.test(userAgent) ? "safari" : "other";

    setIsInstalled(standalone);
    setIsIos(ios);
    setIsAndroid(android);
    setBrowser(browserName);

    // Show the installation guide once on the first mobile visit. The user can
    // reopen it later from the install button.
    if (!standalone && (ios || android)) {
      try {
        const key = "fidigo-install-guide-seen-v1";
        if (!window.localStorage.getItem(key)) {
          setShowHelp(true);
          window.localStorage.setItem(key, "1");
        }
      } catch {
        setShowHelp(true);
      }
    }

    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setShowHelp(false);
    };

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
        .then((registration) => registration.update())
        .catch((error) => console.error("Fidigo PWA service worker registration failed:", error));
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, [isFrench]);

  const buttonRadius = settings.cornerStyle === "square" ? "8px" : settings.cornerStyle === "soft" ? "18px" : "28px";
  const copy = isFrench ? {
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

  const browserInstructions = guideIsFrench
    ? isIos
      ? "Sur iPhone/iPad : ouvrez cette page dans Safari, touchez Partager, choisissez « Sur l’écran d’accueil », puis « Ajouter ». Ouvrez ensuite Fidigo depuis l’icône créée."
      : browser === "samsung"
        ? "Samsung Internet : ouvrez le menu ☰, choisissez « Ajouter page à », puis « Écran d’accueil »."
        : browser === "edge"
          ? "Microsoft Edge : ouvrez le menu ⋯, choisissez « Ajouter au téléphone » ou « Installer », puis confirmez."
          : browser === "firefox"
            ? "Firefox : ouvrez le menu ⋮ et cherchez « Installer » ou « Ajouter à l’écran d’accueil ». Si l’option n’apparaît pas, ouvrez ce lien dans Chrome."
            : browser === "chrome"
              ? "Chrome : touchez le menu ⋮, puis « Installer l’application » ou « Ajouter à l’écran d’accueil », et confirmez."
              : "Ouvrez le menu de votre navigateur et choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ». Le nom exact dépend du navigateur."
    : isIos
      ? "في iPhone أو iPad: افتح الصفحة في Safari، اضغط على مشاركة، اختار «إضافة إلى الشاشة الرئيسية»، وبعد «إضافة». افتح Fidigo من الأيقونة الجديدة."
      : browser === "samsung"
        ? "Samsung Internet: افتح القائمة ☰، اختار «إضافة الصفحة إلى»، وبعد «الشاشة الرئيسية»."
        : browser === "edge"
          ? "Microsoft Edge: افتح القائمة ⋯، اختار «إضافة إلى الهاتف» أو «تثبيت»، وبعد أكّد."
          : browser === "firefox"
            ? "Firefox: افتح القائمة ⋮ وقلّب على «تثبيت» أو «إضافة إلى الشاشة الرئيسية». كان ما لقيتهاش، افتح الرابط في Chrome."
            : browser === "chrome"
              ? "Chrome: اضغط على القائمة ⋮، اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»، وبعد أكّد."
              : "افتح قائمة المتصفح واختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». الاسم ينجم يختلف حسب المتصفح.";

  if (!settings.showInstallButton) return null;

  if (isInstalled) {
    return <p className="rounded-xl px-3 py-2 text-center text-xs" style={{ color: settings.textColor, backgroundColor: settings.backgroundColor }}>{copy.installed}</p>;
  }

  const handleInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
        setShowHelp(false);
      }
      return;
    }
    setShowHelp((current) => !current);
  };

  return (
    <div className="space-y-2">
      <button type="button" onClick={handleInstall} className="flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2" style={{ backgroundColor: settings.brandColor, borderRadius: buttonRadius, fontFamily: settings.fontStyle === "classic" ? "Georgia, serif" : "inherit" }}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 16V3m0 0L7 8m5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {copy.button}
      </button>
      {copy.help ? <p className="text-center text-[11px] leading-5" style={{ color: settings.textColor, opacity: 0.72 }}>{copy.help}</p> : null}
      {showHelp ? (
        <div className="rounded-xl p-3 text-xs leading-5" style={{ backgroundColor: settings.backgroundColor, color: settings.textColor }}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="font-semibold">{guideIsFrench ? "Ajouter Fidigo à l’écran d’accueil" : "زيد Fidigo للشاشة الرئيسية"}</p>
            <button type="button" onClick={() => setShowHelp(false)} aria-label={guideIsFrench ? "Fermer les instructions" : "سكر التعليمات"} className="rounded-md p-1 opacity-70 hover:opacity-100"><X className="size-4" /></button>
          </div>
          <p>{browserInstructions}</p>
          {isAndroid && installPrompt ? <p className="mt-2 font-medium">{guideIsFrench ? "Vous pouvez aussi utiliser le bouton ci-dessus pour lancer l’installation directement." : "تنجم زادة تضغط على الزر اللي فوق باش تبدأ التثبيت مباشرة."}</p> : null}
          {isIos && copy.ios && copy.ios.trim() !== (isFrench ? DEFAULT_MERCHANT_BRANDING.installIosInstructions : DEFAULT_MERCHANT_BRANDING.installIosInstructionsAr)
            ? <p className="mt-2 opacity-80">{copy.ios}</p> : null}
          {!isIos && copy.android && copy.android.trim() !== (isFrench ? DEFAULT_MERCHANT_BRANDING.installAndroidInstructions : DEFAULT_MERCHANT_BRANDING.installAndroidInstructionsAr)
            ? <p className="mt-2 opacity-80">{copy.android}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
