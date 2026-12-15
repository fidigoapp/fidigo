"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

function decodeVapidKey(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((character) => character.charCodeAt(0)));
}

type Props = { locale: string; publicToken: string; brandColor: string };

export function PushNotificationsConsent({ locale, publicToken, brandColor }: Props) {
  const isFrench = locale === "fr";
  const [supported, setSupported] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [device, setDevice] = useState<"ios" | "android" | "other">("other");
  const [browser, setBrowser] = useState("other");

  useEffect(() => {
    const userAgent = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    const browserName = /SamsungBrowser/i.test(userAgent) ? "Samsung Internet"
      : /EdgA?\//i.test(userAgent) ? "Microsoft Edge"
        : /Firefox\//i.test(userAgent) ? "Firefox"
          : /CriOS|Chrome\//i.test(userAgent) ? "Chrome"
            : /Safari\//i.test(userAgent) ? "Safari" : "ce navigateur";

    setDevice(ios ? "ios" : android ? "android" : "other");
    setBrowser(browserName);

    const available = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    setSupported(available);

    if (!available) {
      setShowHelp(true);
      setFeedback(
        isFrench
          ? ios && !standalone
            ? "Sur iPhone, ouvrez cette carte dans Safari, ajoutez-la à l’écran d’accueil, puis ouvrez-la depuis l’icône Fidigo. Les notifications Web nécessitent iOS/iPadOS 16.4 ou plus récent."
            : android
              ? "Les notifications ne sont pas disponibles dans ce navigateur ou ce mode d’ouverture. Ouvrez la carte dans Chrome ou Samsung Internet, ajoutez-la à l’écran d’accueil si le navigateur le propose, puis réessayez."
              : "Les notifications ne sont pas disponibles dans ce navigateur ou ce mode d’ouverture."
          : ios && !standalone
            ? "في iPhone، افتح البطاقة في Safari وزيدها للشاشة الرئيسية، وبعد افتحها من أيقونة Fidigo. إشعارات الويب تتطلب iOS/iPadOS 16.4 أو أحدث."
            : android
              ? "الإشعارات موش متوفرة في المتصفح أو طريقة الفتح هاذي. افتح البطاقة في Chrome أو Samsung Internet، وزيدها للشاشة الرئيسية كان المتصفح يقترح عليك، وبعد عاود جرّب."
              : "الإشعارات موش متوفرة في المتصفح أو طريقة الفتح هاذي.",
      );
      return;
    }

    setPermission(Notification.permission);
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
      .then(async (registration) => {
        await registration.update();
        const subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          setSubscribed(false);
          return;
        }
        const supabase = createClient();
        const { data } = await supabase.rpc("public_has_push_subscription", {
          p_public_token: publicToken,
          p_endpoint: subscription.endpoint,
        });
        setSubscribed(data === true);
      })
      .catch(() => setFeedback(isFrench ? "Impossible de préparer les notifications. Vérifiez votre connexion puis rechargez la page." : "ما نجّمنّاش نحضّروا الإشعارات. تثبّت من الاتصال وعاود حمّل الصفحة."));
  }, [isFrench, publicToken]);

  async function enable() {
    if (!supported) {
      setShowHelp(true);
      return;
    }
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) {
      setFeedback(isFrench ? "Le service de notifications n'est pas encore configuré sur Fidigo." : "خدمة الإشعارات مازالت موش مهيّأة في Fidigo.");
      return;
    }
    setBusy(true);
    setFeedback("");
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        setFeedback(result === "denied"
          ? isFrench
            ? device === "android"
              ? "L’autorisation est bloquée. Dans les paramètres Android, ouvrez Applications > votre navigateur > Notifications, puis autorisez les notifications pour Fidigo."
              : device === "ios"
                ? "L’autorisation est bloquée. Vérifiez Réglages iOS > Notifications > Fidigo."
                : "L’autorisation est bloquée dans les paramètres de votre navigateur."
            : device === "android"
              ? "الإذن مسكّر. من إعدادات Android افتح التطبيقات > المتصفح > الإشعارات، واسمح بإشعارات Fidigo."
              : device === "ios"
                ? "الإذن مسكّر. تثبّت من إعدادات iOS > الإشعارات > Fidigo."
                : "الإذن مسكّر من إعدادات المتصفح."
          : isFrench ? "Vous n'avez pas autorisé les notifications. Vous pourrez réessayer depuis les réglages du navigateur." : "ما عطيتش الإذن للإشعارات. تنجم تعاود من إعدادات المتصفح.");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const existingSubscription = await registration.pushManager.getSubscription();
      const subscription = existingSubscription ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidKey(vapidKey),
      });
      const json = subscription.toJSON();
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;
      if (!subscription.endpoint || !p256dh || !auth) throw new Error("INVALID_SUBSCRIPTION");
      const supabase = createClient();
      const { error } = await supabase.rpc("public_register_push_subscription", {
        p_public_token: publicToken,
        p_endpoint: subscription.endpoint,
        p_p256dh_key: p256dh,
        p_auth_key: auth,
        p_expiration_time: subscription.expirationTime ? Math.floor(subscription.expirationTime / 1000) : null,
        p_user_agent: navigator.userAgent,
      });
      if (error) throw error;
      setSubscribed(true);
      setFeedback(isFrench ? "Notifications activées pour ce commerce." : "الإشعارات تفعّلت للمحل هذا.");
    } catch (error) {
      console.error("[Fidigo] Web Push subscription failed", error);
      setFeedback(isFrench ? "Impossible d'activer les notifications. Vérifiez la configuration VAPID de Fidigo puis réessayez." : "ما نجّمنّاش نفعّلوا الإشعارات. تثبّت من إعدادات VAPID وعاود جرّب.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setFeedback("");
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const supabase = createClient();
        const { error } = await supabase.rpc("public_revoke_push_subscription", {
          p_public_token: publicToken,
          p_endpoint: subscription.endpoint,
        });
        if (error) throw error;
      }
      // A browser has one PushSubscription per origin. Keep the endpoint active
      // because the same browser may be subscribed to other Fidigo merchants.
      setSubscribed(false);
      setFeedback(isFrench ? "Notifications désactivées." : "الإشعارات تعطّلت.");
    } catch {
      setFeedback(isFrench ? "Impossible de désactiver les notifications." : "ما نجّمنّاش نعطّلوا الإشعارات.");
    } finally {
      setBusy(false);
    }
  }

  const handleClick = () => {
    if (!supported) {
      setShowHelp((current) => !current);
      return;
    }
    if (subscribed) void disable();
    else void enable();
  };

  return (
    <section className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl text-white" style={{ backgroundColor: brandColor }}>🔔</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-slate-900">{isFrench ? "Recevoir les nouveautés" : "وصلك الجديد متاع المحل"}</h2>
          <p className="mt-1 text-xs leading-5 text-slate-600">{isFrench ? "Recevez les offres et actualités de ce commerce. Vous pourrez désactiver les notifications à tout moment." : "استقبل العروض وأخبار المحل. تنجم تعطّل الإشعارات وقت ما تحب."}</p>
          <button type="button" disabled={busy || (supported && permission === "denied" && !subscribed)} onClick={handleClick} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: brandColor }}>
            {busy
              ? (isFrench ? "Veuillez patienter…" : "استنّى شوية…")
              : !supported
                ? (isFrench ? "Comment activer les notifications ?" : "كيفاش نفعّل الإشعارات؟")
                : subscribed
                  ? (isFrench ? "Désactiver les notifications" : "عطّل الإشعارات")
                  : (isFrench ? "Activer les notifications" : "فعّل الإشعارات")}
          </button>
          {permission === "denied" && !subscribed ? <p className="mt-2 text-[11px] text-slate-500">{feedback || (isFrench ? "L'autorisation est bloquée dans les réglages du navigateur." : "الإذن مسكّر من إعدادات المتصفح.")}</p> : null}
          {feedback && (showHelp || supported) ? <p role="status" className="mt-2 text-xs leading-5 text-slate-600">{feedback}</p> : null}
          {showHelp && !feedback ? <p className="mt-2 text-xs leading-5 text-slate-600">{isFrench ? "Navigateur détecté : " + browser + ". Ouvrez la carte depuis l'icône Fidigo après l'installation, puis revenez ici pour activer les notifications." : "المتصفح: " + browser + ". افتح البطاقة من أيقونة Fidigo بعد التثبيت، وبعد ارجع لهنا وفعّل الإشعارات."}</p> : null}
        </div>
      </div>
    </section>
  );
}
