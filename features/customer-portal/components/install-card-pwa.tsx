"use client";

import { useEffect, useState } from "react";
import type { MerchantBrandingSettings } from "@/features/settings/types/merchant-branding";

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

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    const userAgent = window.navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    setIsInstalled(standalone);
    setIsIos(ios);
    // iOS does not expose beforeinstallprompt. Show the Safari steps immediately
    // instead of making customers guess how to add the card to their Home Screen.
    if (ios && !standalone) setShowHelp(true);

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
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.error("Fidigo PWA service worker registration failed:", error);
      });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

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
  const instructions = isIos ? copy.ios : copy.android;

  if (!settings.showInstallButton) return null;

  if (isInstalled) {
    return <p className="rounded-xl px-3 py-2 text-center text-xs" style={{ color: settings.textColor, backgroundColor: settings.backgroundColor }}>{copy.installed}</p>;
  }

  const handleInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") setInstallPrompt(null);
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
      {showHelp ? <p className="rounded-xl p-3 text-xs leading-5" style={{ backgroundColor: settings.backgroundColor, color: settings.textColor }}>{instructions}</p> : null}
    </div>
  );
}
