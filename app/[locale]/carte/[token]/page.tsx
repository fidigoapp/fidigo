import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { isLocale } from "@/lib/i18n/config";
import { normalizeMerchantBranding } from "@/features/settings/types/merchant-branding";
import { InstallCardPwa } from "@/features/customer-portal/components/install-card-pwa";
import { PushNotificationsConsent } from "@/features/customer-portal/components/push-notifications-consent";

type Props = { params: Promise<{ locale: string; token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const { locale, token } = await params;
  if (!isLocale(locale) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
    return { title: "Carte de fidélité" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_get_loyalty_card", { p_public_token: token });
  if (error || !data || typeof data !== "object") return { title: "Carte de fidélité" };

  const profile = data as { tenantName?: unknown; logoUrl?: unknown };
  const merchantName = typeof profile.tenantName === "string" && profile.tenantName.trim()
    ? profile.tenantName.trim()
    : "Commerce";
  const logoUrl = typeof profile.logoUrl === "string" && /^https:\/\//i.test(profile.logoUrl)
    ? profile.logoUrl
    : "/logo-symbole-only.svg";
  const cardUrl = `/${locale}/carte/${token}`;

  return {
    title: `${merchantName} – Carte de fidélité`,
    description: `Retrouvez votre carte de fidélité chez ${merchantName}.`,
    applicationName: merchantName,
    manifest: `/${locale}/carte/${token}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: merchantName.slice(0, 30), statusBarStyle: "default" },
    icons: {
      icon: [{ url: logoUrl }],
      shortcut: [{ url: logoUrl }],
      apple: [{ url: logoUrl, sizes: "180x180" }],
    },
    alternates: { canonical: cardUrl },
  };
}

type CustomerProgramCard = {
  cardId: string;
  programId: string;
  programName: string | null;
  programType: "points" | "stamps";
  programVersion?: number;
  stampsTarget: number;
  pointsBalance: number;
  stampsBalance: number;
  cardStatus: string;
  programStatus: "active" | "paused" | "transitioning" | "closed" | "archived";
  transitionEndsAt: string | null;
  rewards: { name: string; description: string | null; pointsCost: number | null; stampsCost: number | null }[];
};

export default function CustomerLoyaltyCardPage({ params }: Props) {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center px-4 py-8"><p className="text-sm text-slate-500">Chargement de votre espace Fidigo…</p></main>}>
      <CustomerLoyaltyCardContent params={params} />
    </Suspense>
  );
}

async function CustomerLoyaltyCardContent({ params }: Props) {
  await connection();
  const { locale, token } = await params;
  if (!isLocale(locale) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_get_loyalty_card", { p_public_token: token });
  if (error || !data || typeof data !== "object") notFound();

  const { data: pushEnabled } = await supabase.rpc("public_push_notifications_enabled", { p_public_token: token });

  const profile = data as {
    tenantName: string;
    customerName: string;
    qrToken: string;
    logoUrl: string | null;
    settings: unknown;
    cards: CustomerProgramCard[];
  };
  if (!profile.qrToken || !profile.customerName || !Array.isArray(profile.cards) || profile.cards.length === 0) notFound();

  const settings = normalizeMerchantBranding(profile.settings);
  const qr = await QRCode.toDataURL(profile.qrToken, { width: 280, margin: 1, color: { dark: "#111827", light: "#FFFFFF" } });
  const isFrench = locale === "fr";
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
          {profile.logoUrl && settings.showLogoOnCard ? <img src={profile.logoUrl} alt="" className="size-12 rounded-xl bg-white object-contain p-1" /> : null}
          <div><p className="text-xs font-semibold uppercase tracking-wider opacity-50">Fidigo</p><p className="font-bold">{profile.tenantName}</p></div>
        </header>
        <InstallCardPwa locale={locale} settings={settings} />
        {pushEnabled === true ? <PushNotificationsConsent locale={locale} publicToken={token} brandColor={settings.brandColor} /> : null}
        <section className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <p className="text-sm font-bold">{isFrench ? "Bonjour" : "عسلامة"} {profile.customerName}</p>
          <p className="mt-1 text-xs text-slate-500">{isFrench ? "Votre espace fidélité pour ce commerce" : "فضاء الوفاء متاعك في المحل"}</p>
          {settings.showQrOnCard ? (
            <div className="mt-4 flex flex-col items-center gap-2 rounded-xl border border-black/5 p-3">
              <img src={qr} alt={isFrench ? "QR code unique du client pour tous ses programmes" : "رمز QR موحّد للحريف لكل برامج الوفاء"} className="size-40 rounded-lg bg-white p-1" />
              <p className="text-center text-xs text-slate-500">{isFrench ? "Un seul QR code pour toutes vos cartes dans ce commerce." : "رمز QR واحد لكل بطاقاتك في المحل هذا."}</p>
            </div>
          ) : null}
        </section>

        <section className="space-y-3">
          <div><h1 className="text-lg font-bold">{isFrench ? "Mes programmes de fidélité" : "برامج الوفاء متاعي"}</h1><p className="mt-1 text-xs text-slate-500">{profile.cards.length} {isFrench ? "carte(s) indépendante(s)" : "بطاقة مستقلة"}</p></div>
          {profile.cards.map((card) => {
            const balance = card.programType === "points"
              ? card.pointsBalance + (isFrench ? " points" : " نقاط")
              : card.stampsBalance + " / " + card.stampsTarget + (isFrench ? " tampons" : " طوابع");
            const progress = card.programType === "points"
              ? Math.min(100, Math.round((card.pointsBalance / Math.max(1, card.rewards[0]?.pointsCost ?? 100)) * 100))
              : Math.min(100, Math.round((card.stampsBalance / Math.max(1, card.stampsTarget)) * 100));
            return (
              <article key={card.cardId} className="overflow-hidden shadow-lg" style={{ background: cardBackground, backgroundImage: cardPattern, backgroundSize: settings.cardPattern === "dots" ? "14px 14px" : "auto", color: cardTextColor, borderRadius: radius, fontFamily: settings.fontStyle === "classic" ? "Georgia, serif" : "inherit" }}>
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-xs opacity-75">{profile.tenantName}</p><h2 className="mt-1 text-xl font-bold">{card.programName || (isFrench ? "Programme fidélité" : "برنامج الوفاء")}{card.programVersion ? " · v" + card.programVersion : ""}</h2><p className="mt-1 text-xs opacity-80">{card.programType === "points" ? (isFrench ? "Programme à points" : "برنامج نقاط") : (isFrench ? "Programme à tampons" : "برنامج طوابع")}</p></div>
                    {profile.logoUrl && settings.showLogoOnCard ? <img src={profile.logoUrl} alt="" className="size-10 rounded-lg bg-white object-contain p-1" /> : null}
                  </div>
                  <div className="mt-6"><p className="text-xs opacity-75">{isFrench ? "Votre solde" : "رصيدك"}</p><p className="mt-1 text-3xl font-extrabold tabular-nums">{balance}</p></div>
                  {settings.showProgressOnCard ? <div className="mt-4"><div className="h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: progress + "%" }} /></div><p className="mt-2 text-right text-[11px] opacity-80">{progress}%</p></div> : null}
                  {card.cardStatus === "blocked" ? <p className="mt-4 rounded-lg bg-black/10 p-3 text-xs">{isFrench ? "Cette carte est bloquée. Contactez le commerce." : "البطاقة موقوفة. اتصل بالمحل."}</p> : null}
                  {card.programStatus === "transitioning" ? <p className="mt-3 rounded-lg bg-black/10 p-3 text-xs leading-5">{isFrench ? "Programme en transition jusqu’au " + (card.transitionEndsAt ? new Date(card.transitionEndsAt).toLocaleDateString("fr-FR") : "la date annoncée") + ". Vous pouvez encore cumuler et utiliser vos avantages." : "البرنامج في فترة انتقالية وتنجم تواصل تجمع وتستعمل امتيازاتك."}</p> : null}
                  {card.programStatus === "closed" || card.programStatus === "archived" ? <p className="mt-3 rounded-lg bg-black/10 p-3 text-xs leading-5">{isFrench ? "Programme clôturé : votre solde et votre historique sont conservés, sans nouvelle opération." : "البرنامج تسكّر: رصيدك وتاريخك محفوظين، أما ما عادش تنجم تعمل عمليات."}</p> : null}
                  {card.programStatus === "paused" ? <p className="mt-3 rounded-lg bg-black/10 p-3 text-xs">{isFrench ? "Programme temporairement suspendu." : "البرنامج موقوف مؤقتا."}</p> : null}
                  <p className="mt-4 border-t border-white/20 pt-3 text-xs opacity-80">{settings.cardFooter}</p>
                </div>
              </article>
            );
          })}
        </section>

        {profile.cards.map((card) => (
          <section key={card.cardId} className="space-y-2">
            <h2 className="font-bold">{isFrench ? "Récompenses — " : "المكافآت — "}{card.programName}</h2>
            {card.rewards.length ? card.rewards.map((reward, index) => (
              <article key={index} className="rounded-xl border border-black/5 bg-white p-3">
                <p className="text-sm font-semibold">{reward.name}</p>
                {reward.description ? <p className="mt-1 text-xs text-slate-500">{reward.description}</p> : null}
                <p className="mt-2 text-xs font-medium" style={{ color: settings.brandColor }}>{reward.pointsCost ? reward.pointsCost + (isFrench ? " points" : " نقاط") : reward.stampsCost ? reward.stampsCost + (isFrench ? " tampons" : " طوابع") : ""}</p>
              </article>
            )) : <p className="rounded-xl bg-white p-3 text-xs text-slate-500">{isFrench ? "Aucune récompense publiée." : "ما فماش مكافآت منشورة."}</p>}
          </section>
        ))}
        <p className="rounded-xl border border-black/5 bg-white/70 p-3 text-center text-[11px] leading-5 opacity-70">{isFrench ? "Gardez ce lien personnel. Toute personne qui le possède peut consulter toutes vos cartes dans ce commerce." : "احتفظ بالرابط الشخصي. أي شخص عنده الرابط ينجم يشوف بطاقاتك في المحل هذا."}</p>
      </div>
    </main>
  );
}
