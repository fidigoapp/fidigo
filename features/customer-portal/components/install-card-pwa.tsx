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
  const [isDesktop, setIsDesktop] = useState(false);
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
    // Detect common full browsers and embedded social-app browsers. User-Agent
    // strings are not standardized, so unknown browsers keep a safe generic guide.
    const browserName = /FBAN|FBAV|FB_IAB|Instagram|TikTok|Twitter|Line\/|WhatsApp|LinkedInApp|Snapchat/i.test(userAgent) ? "in-app"
      : /SamsungBrowser/i.test(userAgent) ? "samsung"
        : /EdgiOS|EdgA?\//i.test(userAgent) ? "edge"
          : /FxiOS|Firefox\//i.test(userAgent) ? "firefox"
            : /OPiOS|OPR\//i.test(userAgent) ? "opera"
              : /CriOS|Chrome\//i.test(userAgent) ? "chrome"
                : /DuckDuckGo/i.test(userAgent) ? "duckduckgo"
                  : /Brave/i.test(userAgent) ? "brave"
                    : /Vivaldi/i.test(userAgent) ? "vivaldi"
                      : /Aloha/i.test(userAgent) ? "aloha"
                        : /Ecosia/i.test(userAgent) ? "ecosia"
                          : /Qwant/i.test(userAgent) ? "qwant"
                            : /Orion/i.test(userAgent) ? "orion"
                              : /Arc/i.test(userAgent) ? "arc"
                                : /Onion/i.test(userAgent) ? "onion"
                                  : /Safari\//i.test(userAgent) ? "safari" : "other";

    setIsInstalled(standalone);
    setIsIos(ios);
    setIsAndroid(android);
    setIsDesktop(!ios && !android);
    setBrowser(browserName);

    // Show the installation guide once on the first mobile visit. The user can
    // reopen it later from the install button.
    if (!standalone && (ios || android)) {
      try {
        const key = "fidigo-install-guide-seen-v2";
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
    ? isDesktop
      ? browser === "safari"
        ? "Safari sur Mac : dans la barre de menus, ouvrez Fichier puis « Ajouter au Dock » (Safari 17 ou plus récent)."
        : browser === "edge"
          ? "Microsoft Edge sur ordinateur : ouvrez le menu ⋯, choisissez Applications, puis « Installer ce site en tant qu’application » si l’option est proposée."
          : browser === "chrome"
            ? "Google Chrome sur ordinateur : utilisez l’icône Installer dans la barre d’adresse ou le menu ⋮, puis « Installer Fidigo » si l’option est proposée."
            : browser === "firefox"
              ? "Firefox sur ordinateur ne propose pas l’installation PWA classique sur tous les systèmes. Ajoutez Fidigo aux favoris ou ouvrez le site dans Chrome ou Edge pour l’installer."
              : "Sur ordinateur, ouvrez le menu du navigateur et cherchez « Installer cette page comme application ». Si l’option n’existe pas, ajoutez Fidigo aux favoris."
    : isDesktop
      ? browser === "safari"
        ? "Safari sur Mac: من القائمة Fichier اختار «Ajouter au Dock» (يلزم Safari 17 أو أحدث)."
        : browser === "edge"
          ? "Microsoft Edge على الكمبيوتر: افتح القائمة ⋯، اختار Applications، وبعد «Installer ce site en tant qu’application» كان الاختيار موجود."
          : browser === "chrome"
            ? "Google Chrome على الكمبيوتر: اضغط على أيقونة التثبيت في شريط العنوان أو افتح القائمة ⋮ وقلّب على «Installer Fidigo»."
            : browser === "firefox"
              ? "Firefox على الكمبيوتر ما يدعمش تثبيت PWA بالطريقة العادية على كل الأنظمة. زيد Fidigo للمفضلة أو افتحو في Chrome أو Edge."
              : "على الكمبيوتر، افتح قائمة المتصفح وقلّب على «تثبيت الصفحة كتطبيق». كان الاختيار موش موجود، زيد Fidigo للمفضلة."
      : isIos
      ? browser === "in-app"
        ? "Cette page est ouverte dans une application (par exemple Instagram ou Facebook). Ouvrez son menu de partage puis choisissez « Ouvrir dans le navigateur » ou « Ouvrir dans Safari ». Dans le navigateur, utilisez Partager puis « Sur l’écran d’accueil »."
        : "Sur iPhone/iPad : ouvrez le menu de partage de ce navigateur, choisissez « Ajouter à l’écran d’accueil » (ou « Sur l’écran d’accueil »), puis « Ajouter ». Si cette option n’existe pas, ouvrez le lien dans Safari et recommencez. Sur iOS 16.4 ou plus récent, plusieurs navigateurs iPhone proposent aussi cette option."
      : browser === "in-app"
        ? "Cette page est ouverte dans une application. Ouvrez son menu ⋯ ou Partager, puis choisissez « Ouvrir dans le navigateur » pour continuer dans Chrome, Samsung Internet ou Edge."
        : browser === "samsung"
          ? "Samsung Internet : ouvrez le menu ☰, choisissez « Ajouter page à », puis « Écran d’accueil »."
          : browser === "edge"
            ? "Microsoft Edge : ouvrez le menu ⋯, choisissez « Ajouter au téléphone » ou « Installer », puis confirmez."
            : browser === "firefox"
              ? "Firefox : ouvrez le menu ⋮ et choisissez « Installer » ou « Ajouter à l’écran d’accueil » si l’option est proposée. Sinon, essayez Chrome ou Samsung Internet."
              : browser === "chrome"
                ? "Chrome : touchez le menu ⋮, puis « Installer l’application » ou « Ajouter à l’écran d’accueil », et confirmez."
                : browser === "opera"
                  ? "Opera : ouvrez le menu du navigateur et cherchez « Ajouter à l’écran d’accueil »."
                  : browser === "brave"
                    ? "Brave : ouvrez le menu ⋮ et cherchez « Ajouter à l’écran d’accueil »."
                    : browser === "vivaldi"
                      ? "Vivaldi : ouvrez le menu du navigateur et cherchez « Ajouter à l’écran d’accueil »."
                      : browser === "duckduckgo"
                        ? "DuckDuckGo : ouvrez le menu de partage ou le menu de la page. Si l’ajout à l’écran d’accueil n’est pas proposé, ouvrez le lien dans Chrome ou Safari selon votre appareil."
                        : browser === "safari"
                          ? "Safari : ouvrez le menu de partage, choisissez « Ajouter à l’écran d’accueil », puis confirmez."
                          : "Ouvrez le menu ou le partage de votre navigateur et cherchez « Installer » ou « Ajouter à l’écran d’accueil ». Le nom exact dépend du navigateur et de l’appareil."
    : isIos
      ? browser === "in-app"
        ? "الصفحة محلولة داخل تطبيق آخر. افتح قائمة المشاركة واختار «فتح في المتصفح» أو «فتح في Safari»، وبعد استعمل «إضافة إلى الشاشة الرئيسية»."
        : "في iPhone أو iPad: افتح قائمة المشاركة في المتصفح، اختار «إضافة إلى الشاشة الرئيسية»، وبعد أكّد بـ«إضافة». كان الاختيار موش موجود، افتح الرابط في Safari وعاود. في iOS 16.4 أو أحدث، برشا متصفحات iPhone تدعم الإضافة."
      : browser === "in-app"
        ? "الصفحة محلولة داخل تطبيق آخر. افتح القائمة ⋯ أو المشاركة واختار «فتح في المتصفح» باش تكمل في Chrome أو Samsung Internet أو Edge."
        : browser === "samsung"
          ? "Samsung Internet: افتح القائمة ☰، اختار «إضافة الصفحة إلى»، وبعد «الشاشة الرئيسية»."
          : browser === "edge"
            ? "Microsoft Edge: افتح القائمة ⋯، اختار «إضافة إلى الهاتف» أو «تثبيت»، وبعد أكّد."
            : browser === "firefox"
              ? "Firefox: افتح القائمة ⋮ واختار «تثبيت» أو «إضافة إلى الشاشة الرئيسية» كان الاختيار موجود. وإلا جرّب Chrome أو Samsung Internet."
              : browser === "chrome"
                ? "Chrome: اضغط على القائمة ⋮، اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»، وبعد أكّد."
                : browser === "opera"
                  ? "Opera: افتح قائمة المتصفح وقلّب على «إضافة إلى الشاشة الرئيسية»."
                  : browser === "brave"
                    ? "Brave: افتح القائمة ⋮ وقلّب على «إضافة إلى الشاشة الرئيسية»."
                    : browser === "vivaldi"
                      ? "Vivaldi: افتح قائمة المتصفح وقلّب على «إضافة إلى الشاشة الرئيسية»."
                      : browser === "duckduckgo"
                        ? "DuckDuckGo: افتح قائمة المشاركة أو قائمة الصفحة. كان ما لقيتش الإضافة، افتح الرابط في Chrome أو Safari حسب جهازك."
                        : browser === "safari"
                          ? "Safari: افتح قائمة المشاركة، اختار «إضافة إلى الشاشة الرئيسية»، وبعد أكّد."
                          : "افتح قائمة المتصفح أو المشاركة وقلّب على «تثبيت» أو «إضافة إلى الشاشة الرئيسية». الاسم يختلف حسب المتصفح.";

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
