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
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const available = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    setSupported(available);
    if (!available) return;
    setPermission(Notification.permission);
    navigator.serviceWorker.register("/sw.js")
      .then(async (registration) => {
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
      .catch(() => setFeedback(isFrench ? "Les notifications ne sont pas disponibles sur ce navigateur." : "الإشعارات موش متوفرة على المتصفح هذا."));
  }, [isFrench]);

  async function enable() {
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) {
      setFeedback(isFrench ? "Le service de notifications n'est pas encore configuré." : "خدمة الإشعارات مازالت موش مهيّأة.");
      return;
    }
    setBusy(true);
    setFeedback("");
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        setFeedback(isFrench ? "Vous n'avez pas autorisé les notifications." : "ما عطيتش الإذن للإشعارات.");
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
    } catch {
      setFeedback(isFrench ? "Impossible d'activer les notifications. Réessayez." : "ما نجّمنّاش نفعّلوا الإشعارات. عاود جرّب.");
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
        await supabase.rpc("public_revoke_push_subscription", {
          p_public_token: publicToken,
          p_endpoint: subscription.endpoint,
        });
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

  if (!supported) return null;

  return (
    <section className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl text-white" style={{ backgroundColor: brandColor }}>🔔</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-slate-900">{isFrench ? "Recevoir les nouveautés" : "وصلك الجديد متاع المحل"}</h2>
          <p className="mt-1 text-xs leading-5 text-slate-600">{isFrench ? "Recevez les offres et actualités de ce commerce. Vous pourrez désactiver les notifications à tout moment." : "استقبل العروض وأخبار المحل. تنجم تعطّل الإشعارات وقت ما تحب."}</p>
          <button type="button" disabled={busy || (permission === "denied" && !subscribed)} onClick={subscribed ? disable : enable} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: brandColor }}>
            {busy ? (isFrench ? "Veuillez patienter…" : "استنّى شوية…") : subscribed ? (isFrench ? "Désactiver les notifications" : "عطّل الإشعارات") : (isFrench ? "Activer les notifications" : "فعّل الإشعارات")}
          </button>
          {permission === "denied" && !subscribed ? <p className="mt-2 text-[11px] text-slate-500">{isFrench ? "L'autorisation est bloquée dans les réglages du navigateur." : "الإذن مسكّر من إعدادات المتصفح."}</p> : null}
          {feedback ? <p role="status" className="mt-2 text-xs text-slate-600">{feedback}</p> : null}
        </div>
      </div>
    </section>
  );
}
