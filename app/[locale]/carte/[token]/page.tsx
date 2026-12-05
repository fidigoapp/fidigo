import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { isLocale } from "@/lib/i18n/config";
import { normalizeMerchantBranding } from "@/features/settings/types/merchant-branding";
import { InstallCardPwa } from "@/features/customer-portal/components/install-card-pwa";

type Props = { params: Promise<{ locale: string; token: string }> };

export default function CustomerLoyaltyCardPage({ params }: Props) {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center px-4 py-8"><p className="text-sm text-slate-500">Chargement de votre carte Fidigo…</p></main>}>
      <CustomerLoyaltyCardContent params={params} />
    </Suspense>
  );
}

async function CustomerLoyaltyCardContent({ params }: Props) {
  // This route contains request-specific data (a private customer-card token,
  // Supabase data and a generated QR). Keep it behind Suspense so Next.js can
  // stream the static shell instead of blocking prerendering/navigation.
  await connection();
  const { locale, token } = await params;
  if (!isLocale(locale) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_get_loyalty_card", { p_public_token: token });
  if (error || !data || typeof data !== "object") notFound();

  const card = data as {
    tenantName: string; customerName: string; programName: string | null; programType: "points" | "stamps";
    stampsTarget: number; pointsBalance: number; stampsBalance: number; qrToken: string; cardStatus: string;
    programVersion?: number; programStatus?: "active" | "paused" | "transitioning" | "closed" | "archived"; transitionEndsAt?: string | null;
    logoUrl: string | null; settings: unknown;
    rewards: { name: string; description: string | null; pointsCost: number | null; stampsCost: number | null }[];
  };
  if (!card.qrToken || !card.customerName) notFound();
  const settings = normalizeMerchantBranding(card.settings);
  const qr = await QRCode.toDataURL(card.qrToken, { width: 280, margin: 1, color: { dark: "#111827", light: "#FFFFFF" } });
  const isFrench = locale === "fr";
  const balance = card.programType === "points"
    ? `${card.pointsBalance} ${isFrench ? "points" : "نقاط"}`
    : `${card.stampsBalance} / ${card.stampsTarget} ${isFrench ? "tampons" : "طوابع"}`;
  const progress = card.programType === "points"
    ? Math.min(100, Math.round((card.pointsBalance / Math.max(1, card.rewards[0]?.pointsCost ?? 100)) * 100))
    : Math.min(100, Math.round((card.stampsBalance / Math.max(1, card.stampsTarget)) * 100));
  const cardBackground = settings.cardStyle === "gradient"
    ? `linear-gradient(135deg, ${settings.brandColor}, ${settings.accentColor})`
    : settings.cardStyle === "classic" ? settings.brandColor : settings.backgroundColor;
  const radius = settings.cornerStyle === "square" ? "10px" : settings.cornerStyle === "soft" ? "18px" : "28px";
  const cardTextColor = settings.cardStyle === "minimal" ? settings.textColor : "#FFFFFF";
  const cardPattern = settings.cardPattern === "dots"
    ? "radial-gradient(rgba(255,255,255,.2) 1px, transparent 1px)"
    : settings.cardPattern === "stripes"
      ? "repeating-linear-gradient(135deg, transparent, transparent 12px, rgba(255,255,255,.08) 12px, rgba(255,255,255,.08) 24px)"
      : "none";

  return (
    <main className="min-h-screen px-4 py-8" style={{ background: settings.backgroundColor, color: settings.textColor }}>
      <div className="mx-auto max-w-md space-y-5">
        <header className="flex items-center gap-3">
          {card.logoUrl && settings.showLogoOnCard ? <img src={card.logoUrl} alt="" className="size-12 rounded-xl bg-white object-contain p-1" /> : null}
          <div><p className="text-xs font-semibold uppercase tracking-wider opacity-50">Fidigo</p><p className="font-bold">{card.tenantName}</p></div>
        </header>
        <InstallCardPwa locale={locale} settings={settings} />
        <section className="overflow-hidden p-5 shadow-xl" style={{ background: cardBackground, backgroundImage: cardPattern, backgroundSize: settings.cardPattern === "dots" ? "14px 14px" : "auto", color: cardTextColor, borderRadius: radius, fontFamily: settings.fontStyle === "classic" ? "Georgia, serif" : "inherit" }}>
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs opacity-75">{card.tenantName}</p><h1 className="mt-1 text-2xl font-bold">{settings.cardTitle}</h1><p className="mt-1 text-xs opacity-80">{card.programName || (isFrench ? "Programme fidélité" : "برنامج الوفاء")}{card.programVersion ? ` · v${card.programVersion}` : ""}</p></div>
            {card.logoUrl && settings.showLogoOnCard ? <img src={card.logoUrl} alt="" className="size-12 rounded-xl bg-white object-contain p-1" /> : null}
          </div>
          <div className="mt-7 flex items-end justify-between gap-3">
            <div><p className="text-xs opacity-75">{isFrench ? "Votre solde" : "رصيدك"}</p><p className="mt-1 text-3xl font-extrabold tabular-nums">{balance}</p></div>
            {settings.showQrOnCard ? <img src={qr} alt="QR code personnel à présenter au commerçant" className="size-24 rounded-xl bg-white p-1.5" /> : null}
          </div>
          {settings.showProgressOnCard ? <div className="mt-5"><div className="h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: progress + "%" }} /></div><p className="mt-2 text-right text-[11px] opacity-80">{progress}%</p></div> : null}
          <p className="mt-4 border-t border-white/20 pt-3 text-xs opacity-80">{settings.cardFooter}</p>
        </section>
        <section className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <p className="text-sm font-bold">{isFrench ? "Bonjour" : "عسلامة"} {card.customerName}</p>
          <p className="mt-1 text-xs text-slate-500">{isFrench ? "Carte de fidélité personnelle" : "بطاقة الوفاء الشخصية"}</p>
          {card.cardStatus === "blocked" ? <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{isFrench ? "Cette carte est actuellement bloquée. Contactez le commerce." : "البطاقة موقوفة حاليا. اتصل بالمحل."}</p> : null}
          {card.programStatus === "transitioning" ? <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">{isFrench ? `Ce programme est en période de transition. Vous pouvez encore cumuler et utiliser vos avantages jusqu’au ${card.transitionEndsAt ? new Date(card.transitionEndsAt).toLocaleDateString("fr-FR") : "la date annoncée par le commerce"}.` : `البرنامج في فترة انتقالية. تنجم تواصل تجمع وتستعمل امتيازاتك حتى ${card.transitionEndsAt ? new Date(card.transitionEndsAt).toLocaleDateString("ar-TN") : "التاريخ اللي أعلن عليه المحل"}.`}</p> : null}
          {card.programStatus === "closed" || card.programStatus === "archived" ? <p className="mt-3 rounded-xl bg-slate-100 p-3 text-xs leading-5 text-slate-700">{isFrench ? "Ce programme est clôturé. Votre carte et son historique sont conservés, mais aucune nouvelle opération n’est possible." : "البرنامج تسكّر. بطاقتك وتاريخ العمليات محفوظين، أما ما عادش تنجم تعمل عمليات جديدة."}</p> : null}
          {card.programStatus === "paused" ? <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{isFrench ? "Ce programme est temporairement suspendu." : "البرنامج موقوف مؤقتا."}</p> : null}
        </section>
        <section className="space-y-3">
          <h2 className="font-bold">{isFrench ? "Récompenses disponibles" : "المكافآت المتوفرة"}</h2>
          {card.rewards.length ? card.rewards.map((reward, index) => <article key={index} className="rounded-2xl border border-black/5 bg-white p-4"><p className="font-semibold">{reward.name}</p>{reward.description ? <p className="mt-1 text-xs text-slate-500">{reward.description}</p> : null}<p className="mt-2 text-xs font-medium" style={{ color: settings.brandColor }}>{reward.pointsCost ? reward.pointsCost + (isFrench ? " points" : " نقاط") : reward.stampsCost ? reward.stampsCost + (isFrench ? " tampons" : " طوابع") : ""}</p></article>) : <p className="rounded-xl bg-white p-4 text-sm text-slate-500">{isFrench ? "Aucune récompense publiée pour le moment." : "ما فماش مكافآت منشورة توّة."}</p>}
        </section>
        <p className="rounded-xl border border-black/5 bg-white/70 p-3 text-center text-[11px] leading-5 opacity-70">{isFrench ? "Gardez ce lien personnel. Toute personne qui le possède peut consulter cette carte." : "احتفظ بالرابط الشخصي. أي شخص عنده الرابط ينجم يشوف البطاقة."}</p>
      </div>
    </main>
  );
}
