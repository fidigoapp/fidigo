"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  ArrowUpRight,
  Gift,
  History,
  Home,
  QrCode,
  Sparkles,
  Stamp,
  Wallet,
} from "lucide-react";

import type { Locale } from "@/lib/i18n/config";

type Props = { locale: Locale };

export function CustomerAccountPreview({ locale }: Props) {
  const [qr, setQr] = useState("");
  const fr = locale === "fr";

  useEffect(() => {
    let active = true;
    QRCode.toDataURL("FIDIGO-DEMO-CARD-NOT-VALID", {
      width: 280,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#172554", light: "#FFFFFF" },
    }).then((url) => {
      if (active) setQr(url);
    }).catch(() => {
      if (active) setQr("");
    });
    return () => { active = false; };
  }, []);

  const labels = fr
    ? {
        preview: "APERÇU DE L’ESPACE CLIENT",
        hello: "Bonjour Amira 👋",
        subtitle: "Votre fidélité, toujours avec vous.",
        card: "Ma carte fidélité",
        points: "Points disponibles",
        progress: "Votre prochaine récompense",
        progressDetail: "Encore 20 points pour votre café offert",
        rewards: "Mes récompenses",
        rewardName: "Café offert",
        rewardDetail: "Disponible à partir de 100 points",
        history: "Activité récente",
        historyItem: "Visite chez Café El Bey",
        historyDate: "Aujourd’hui · +10 points",
        home: "Accueil",
        cardTab: "Ma carte",
        gifts: "Récompenses",
        profile: "Profil",
        install: "Ajouter Fidigo à mon écran d’accueil",
        installHint: "Retrouvez votre carte en un geste, sans télécharger depuis un store.",
        demo: "Exemple visuel — cette carte et ces données ne sont pas réelles.",
        scan: "Présentez ce QR code au commerçant",
      }
    : {
        preview: "معاينة فضاء الحريف",
        hello: "عسلامة أميرة 👋",
        subtitle: "وفاءك ديما معاك.",
        card: "بطاقتي",
        points: "النقاط المتوفرة",
        progress: "المكافأة الجاية",
        progressDetail: "باقي 20 نقطة على قهوة هدية",
        rewards: "المكافآت متاعي",
        rewardName: "قهوة هدية",
        rewardDetail: "متوفرة من 100 نقطة",
        history: "آخر النشاطات",
        historyItem: "زيارة Café El Bey",
        historyDate: "اليوم · +10 نقاط",
        home: "الرئيسية",
        cardTab: "بطاقتي",
        gifts: "المكافآت",
        profile: "حسابي",
        install: "زيد Fidigo للشاشة الرئيسية",
        installHint: "بطاقتك ديما قريبة ليك، من غير تحميل من المتجر.",
        demo: "مثال للمعاينة — البطاقة والمعلومات موش حقيقية.",
        scan: "وري QR code هذا للتاجر",
      };

  return (
    <main className="min-h-screen bg-[#f4f7fc] px-3 pb-28 pt-5 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-md">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid size-10 place-items-center rounded-2xl bg-blue-600 text-white shadow-sm">
              <Stamp className="size-5" />
            </span>
            <span className="text-xl font-bold tracking-tight">Fidigo</span>
          </div>
          <span className="rounded-full border border-blue-100 bg-white px-3 py-1 text-[10px] font-bold tracking-wider text-blue-700">
            {labels.preview}
          </span>
        </div>

        <section className="mb-5">
          <h1 className="text-2xl font-bold tracking-tight">{labels.hello}</h1>
          <p className="mt-1 text-sm text-slate-500">{labels.subtitle}</p>
        </section>

        <section className="overflow-hidden rounded-[28px] bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 p-5 text-white shadow-xl shadow-blue-900/15">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-blue-100">{labels.card}</p>
              <h2 className="mt-1 text-xl font-bold">Café El Bey</h2>
              <p className="mt-1 text-xs text-blue-100">Programme fidélité · Tampons</p>
            </div>
            <span className="grid size-10 place-items-center rounded-xl border border-white/20 bg-white/10">
              <Stamp className="size-5" />
            </span>
          </div>
          <div className="mt-6 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-blue-100">{labels.points}</p>
              <p className="mt-1 text-4xl font-extrabold tabular-nums">8 <span className="text-base font-semibold">/ 10</span></p>
            </div>
            <div className="rounded-2xl bg-white p-2.5">
              {qr ? <img src={qr} alt="QR code de démonstration de la carte" className="size-[92px]" /> : <div className="size-[92px] animate-pulse rounded bg-slate-100" />}
            </div>
          </div>
          <p className="mt-3 text-[11px] text-blue-100">{labels.scan}</p>
        </section>

        <section className="mt-5 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-bold">{labels.progress}</p>
              <p className="mt-1 text-xs text-slate-500">{labels.progressDetail}</p>
            </div>
            <span className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-600">
              <Sparkles className="size-5" />
            </span>
          </div>
          <div className="mt-4 flex gap-1.5" aria-label="8 tampons sur 10">
            {Array.from({ length: 10 }, (_, index) => (
              <span key={index} className={`h-2.5 flex-1 rounded-full ${index < 8 ? "bg-blue-600" : "bg-slate-100"}`} />
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-slate-400">
            <span>8 / 10</span><span>100%</span>
          </div>
        </section>

        <section className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">{labels.rewards}</h2>
            <button type="button" className="text-xs font-semibold text-blue-700">{fr ? "Tout voir" : "شوف الكل"}</button>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <span className="grid size-12 place-items-center rounded-xl bg-amber-50 text-amber-600"><Gift className="size-6" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{labels.rewardName}</p>
              <p className="mt-1 text-xs text-slate-500">{labels.rewardDetail}</p>
            </div>
            <ArrowUpRight className="size-4 text-slate-400" />
          </div>
        </section>

        <section className="mt-5">
          <h2 className="mb-3 font-bold">{labels.history}</h2>
          <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><History className="size-5" /></span>
            <div className="flex-1">
              <p className="text-sm font-semibold">{labels.historyItem}</p>
              <p className="mt-1 text-xs text-slate-500">{labels.historyDate}</p>
            </div>
            <span className="text-sm font-bold text-emerald-600">+10</span>
          </div>
        </section>

        <section className="mt-5 flex items-center gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-blue-700"><Wallet className="size-5" /></span>
          <div>
            <p className="text-sm font-bold">{labels.install}</p>
            <p className="mt-1 text-xs leading-5 text-slate-600">{labels.installHint}</p>
          </div>
        </section>

        <p className="mt-5 rounded-xl bg-amber-50 px-3 py-2 text-center text-[11px] leading-5 text-amber-800">{labels.demo}</p>
      </div>

      <nav className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 px-5 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-around">
          {[{ icon: Home, label: labels.home, active: true }, { icon: QrCode, label: labels.cardTab }, { icon: Gift, label: labels.gifts }, { icon: Wallet, label: labels.profile }].map(({ icon: Icon, label, active }) => (
            <div key={label} className={`flex min-w-0 flex-col items-center gap-1 text-[10px] font-medium ${active ? "text-blue-700" : "text-slate-400"}`}>
              <Icon className="size-5" /><span>{label}</span>
            </div>
          ))}
        </div>
      </nav>
    </main>
  );
}
