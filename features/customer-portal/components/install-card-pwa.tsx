"use client";

import { useEffect, useState } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type Props = { locale: string };

export function InstallCardPwa({ locale }: Props) {
  const isFrench = locale === "fr";
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    setIsInstalled(standalone);
    const userAgent = window.navigator.userAgent;
    setIsIos(/iPad|iPhone|iPod/.test(userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.error("Fidigo PWA service worker registration failed:", error);
      });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (isInstalled) {
    return <p className="text-center text-xs text-slate-500">{isFrench ? "Fidigo est installé sur votre téléphone." : "Fidigo مثبت على هاتفك."}</p>;
  }

  const handleInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") setInstallPrompt(null);
      return;
    }
    setShowIosHelp((current) => !current);
  };

  return (
    <div className="space-y-2">
      <button type="button" onClick={handleInstall} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#172554] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#243b78]">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 16V3m0 0L7 8m5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {isFrench ? "Ajouter ma carte à l'écran d'accueil" : "أضف بطاقتي إلى الشاشة الرئيسية"}
      </button>
      {showIosHelp ? (
        <p className="rounded-xl bg-slate-100 p-3 text-xs leading-5 text-slate-600">
          {isIos
            ? (isFrench ? "Sur Safari : touchez Partager, puis « Sur l’écran d’accueil » et enfin « Ajouter »." : "في Safari: اضغط على مشاركة، ثم «إضافة إلى الشاشة الرئيسية»، وبعدها «إضافة»." )
            : (isFrench ? "Ouvrez cette page dans Safari (iPhone) ou Chrome (Android), puis utilisez le menu de partage ou du navigateur pour l'ajouter à l'écran d'accueil." : "افتح الصفحة في Safari أو Chrome، ثم استعمل قائمة المتصفح لإضافتها إلى الشاشة الرئيسية.")}
        </p>
      ) : null}
      {!installPrompt && !isIos ? <p className="text-center text-[11px] text-slate-500">{isFrench ? "Si l'installation n'est pas proposée, ouvrez le menu de votre navigateur." : "إذا لم يظهر التثبيت، افتح قائمة المتصفح."}</p> : null}
    </div>
  );
}
