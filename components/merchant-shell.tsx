"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  Bell,
  BadgeCheck,
  ChevronDown,
  CircleHelp,
  Gift,
  LayoutDashboard,
  Menu,
  Settings,
  UsersRound,
  X,
  History,
  QrCode,
  Megaphone,
  Copy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { LanguageSwitcher } from "@/components/language-switcher";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { endAdminMerchantWorkspaceAction, switchAdminMerchantWorkspaceAction } from "@/features/super-admin/actions/merchant-workspace";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import type { MerchantFeatureKey } from "@/features/subscriptions/types/merchant-features";
import QRCode from "qrcode";
import { ScanLine } from "lucide-react";
import { MerchantQrScanner } from "@/features/transactions/components/merchant-qr-scanner";
import { cn } from "cn";

type MerchantShellProps = {
  children: ReactNode;
  locale: Locale;
  merchantName?: string | null;
  accountName?: string | null;
  features: MerchantFeatureKey[];
  enrollmentEnabled: boolean;
  tenantSlug?: string | null;
  adminWorkspace?: { activeTenantId: string; merchants: { id: string; name: string }[] } | null;
};

export function MerchantShell({ children, locale, merchantName, accountName, features, enrollmentEnabled, tenantSlug, adminWorkspace }: MerchantShellProps) {
  const [isNavigationOpen, setIsNavigationOpen] = useState(false);
  const [workspaceBusy, startWorkspaceTransition] = useTransition();
  const [workspaceFeedback, setWorkspaceFeedback] = useState("");
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [scannerDialogOpen, setScannerDialogOpen] = useState(false);
  const [enrollmentQr, setEnrollmentQr] = useState("");
  const [enrollmentUrl, setEnrollmentUrl] = useState("");
  const [qrCopied, setQrCopied] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const basePath = "/" + locale;
  const t = getDictionary(locale);
  const merchantLabel = merchantName?.trim() || t.merchantSpace;
  const accountLabel = accountName?.trim() || t.merchantAccount;
  const merchantInitial = merchantName?.trim().slice(0, 1) || "F";
  const accountInitial = accountName?.trim().slice(0, 1) || "F";

  useEffect(() => {
    if (!tenantSlug) return;
    const url = window.location.origin + "/" + locale + "/inscription/" + tenantSlug;
    setEnrollmentUrl(url);
    let alive = true;
    QRCode.toDataURL(url, { width: 420, margin: 2, color: { dark: "#111827", light: "#FFFFFF" } })
      .then((value) => { if (alive) setEnrollmentQr(value); })
      .catch(() => { if (alive) setEnrollmentQr(""); });
    return () => { alive = false; };
  }, [locale, tenantSlug]);
  const navigation = [
    { label: t.overview, href: basePath, icon: LayoutDashboard, feature: "dashboard" },
    { label: t.customers, href: basePath + "/customers", icon: UsersRound, feature: "customers" },
    { label: locale === "fr" ? "Scanner QR" : "مسح QR", href: basePath + "/scanner", icon: QrCode, feature: "scanner" },
    { label: t.rewards, href: basePath + "/rewards", icon: Gift, feature: "rewards" },
    { label: t.transactions, href: basePath + "/history", icon: History, feature: "history" },
    { label: t.program, href: basePath + "/program", icon: BadgeCheck, feature: "program" },
    { label: locale === "fr" ? "Campagnes" : "الحملات", href: basePath + "/campaigns", icon: Megaphone, feature: "marketing_campaigns" },
  ].filter((item) => features.includes(item.feature as MerchantFeatureKey));

  function closeNavigation() {
    setIsNavigationOpen(false);
  }

  return (
    <div lang={locale} dir={locale === "ar-TN" ? "rtl" : "ltr"} className="min-h-screen bg-background">
      {adminWorkspace ? (
        <section aria-label={locale === "fr" ? "Mode Super Admin" : "وضع المشرف العام"} className="sticky top-0 z-50 border-b border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 shadow-sm sm:px-6">
          <div className="mx-auto flex max-w-[1600px] flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-bold"><span className="inline-block size-2 rounded-full bg-amber-600" />{locale === "fr" ? "Mode Super Admin actif" : "وضع المشرف العام مفعّل"}</p>
              <p className="mt-0.5 text-xs text-amber-900/80">{locale === "fr" ? "Vous consultez et gérez cet espace avec votre identité Super Admin. Les opérations sensibles restent associées à votre compte." : "أنت تتصفح وتدير هذا الفضاء بحساب المشرف العام. يتم تسجيل العمليات."}</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="flex items-center gap-2 text-xs font-semibold">
                <span className="shrink-0">{locale === "fr" ? "Commerçant" : "التاجر"}</span>
                <select aria-label={locale === "fr" ? "Changer de commerçant" : "تغيير التاجر"} disabled={workspaceBusy} value={adminWorkspace.activeTenantId} onChange={(event) => { const nextTenantId = event.target.value; if (!nextTenantId || nextTenantId === adminWorkspace.activeTenantId) return; setWorkspaceFeedback(""); startWorkspaceTransition(async () => { const result = await switchAdminMerchantWorkspaceAction(nextTenantId); if (result.success) { router.replace(basePath); router.refresh(); } else { setWorkspaceFeedback(result.message); } }); }} className="h-10 min-w-0 rounded-lg border border-amber-300 bg-white px-3 text-sm text-slate-900 disabled:opacity-60 sm:min-w-64">
                  {adminWorkspace.merchants.map((merchant) => <option key={merchant.id} value={merchant.id}>{merchant.name}</option>)}
                </select>
              </label>
              <Button type="button" disabled={workspaceBusy} onClick={() => { setWorkspaceFeedback(""); startWorkspaceTransition(async () => { const result = await endAdminMerchantWorkspaceAction(); if (result.success) { router.push(basePath + "/super-admin"); router.refresh(); } else { setWorkspaceFeedback(result.message); } }); }} className="h-10 bg-[#14213d] text-white hover:bg-[#20365f] disabled:opacity-60">
                {workspaceBusy ? (locale === "fr" ? "Veuillez patienter…" : "يرجى الانتظار…") : (locale === "fr" ? "Retour à l’administration" : "العودة إلى الإدارة")}
              </Button>
            </div>
            {workspaceFeedback ? <p role="status" className="text-xs text-red-800 lg:basis-full">{workspaceFeedback}</p> : null}
          </div>
        </section>
      ) : null}
      {isNavigationOpen ? (
        <button
          aria-label={t.closeMenu}
          className="fixed inset-0 z-30 bg-primary/30 md:hidden"
          onClick={closeNavigation}
          type="button"
        />
      ) : null}

      <aside
        aria-label={t.mainNavigation}
        id="merchant-navigation"
        className={cn(
          "fixed inset-y-0 start-0 z-40 w-64 flex-col border-e border-border bg-card transition-transform md:translate-x-0",
          isNavigationOpen
            ? "flex translate-x-0"
            : "hidden -translate-x-full md:flex md:translate-x-0",
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <Link
            aria-label="Fidigo"
            className="flex items-center"
            href={basePath}
            onClick={closeNavigation}
          >
            <Image src="/logo.svg" alt="Fidigo" width={160} height={52} priority className="h-8 w-auto object-contain" />
          </Link>
          <Button
            aria-label={t.closeMenu}
            className="md:hidden"
            onClick={closeNavigation}
            size="icon"
            variant="ghost"
          >
            <X aria-hidden="true" />
          </Button>
        </div>

        <div className="border-b border-border p-4">
          <div className="flex w-full items-center gap-3 rounded-lg border border-border p-3 text-start">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-container text-sm font-semibold text-primary">{merchantInitial}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{merchantLabel}</span>
              <span className="block truncate text-xs text-secondary-text">{t.merchantSpace}</span>
            </span>
            <ChevronDown aria-hidden="true" className="size-4 text-secondary-text" />
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          <p className="px-3 pb-2 pt-3 text-xs font-medium text-secondary-text">{t.merchantSpace}</p>
          {navigation.map(({ label, href, icon: Icon }) => (
            <Link
              aria-current={pathname === href || (href !== basePath && pathname.startsWith(href + "/")) ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                pathname === href || (href !== basePath && pathname.startsWith(href + "/"))
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-secondary-text hover:bg-muted hover:text-foreground",
              )}
              href={href}
              key={label}
              onClick={closeNavigation}
              prefetch
            >
              <Icon aria-hidden="true" className="size-[18px]" />
              {label}
            </Link>
          ))}
          <div className="my-4 border-t border-border" />
          <Link
            aria-current={pathname === basePath + "/settings" ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              pathname === basePath + "/settings"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-secondary-text hover:bg-muted hover:text-foreground",
            )}
            href={basePath + "/settings"}
            onClick={closeNavigation}
            prefetch
          >
            <Settings aria-hidden="true" className="size-[18px]" />
            {t.settings}
          </Link>
        </nav>

        <div className="border-t border-border p-4">
          <Link
            aria-current={pathname === basePath + "/help" || pathname.startsWith(basePath + "/help/") ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-secondary-text transition-colors hover:bg-muted hover:text-foreground",
              pathname === basePath + "/help" || pathname.startsWith(basePath + "/help/") ? "bg-primary text-primary-foreground shadow-sm" : "hover:bg-muted hover:text-foreground",
            )}
            href={basePath + "/help"}
            onClick={closeNavigation}
            prefetch
          >
            <CircleHelp aria-hidden="true" className="size-[18px]" />
            {t.help}
          </Link>
          <div className="mt-4 flex items-center gap-3 rounded-lg bg-muted p-3">
            <span className="grid size-9 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{accountInitial}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{accountLabel}</span>
              <span className="block truncate text-xs text-secondary-text">{t.merchantAccount}</span>
            </span>
            <ChevronDown aria-hidden="true" className="size-4 text-secondary-text" />
          </div>
        </div>
      </aside>

      <div className="md:ps-64">
        <header className={cn(
          "sticky z-20 flex h-16 items-center justify-between border-b border-border bg-card px-4 sm:px-6 lg:px-8",
          adminWorkspace ? "top-[104px] sm:top-[76px]" : "top-0",
        )}>
          <div className="flex items-center gap-3">
            <Button
              aria-controls="merchant-navigation"
              aria-expanded={isNavigationOpen}
              aria-label={isNavigationOpen ? t.closeMenu : t.openMenu}
              className="md:hidden"
              onClick={() => setIsNavigationOpen(!isNavigationOpen)}
              size="icon"
              variant="ghost"
            >
              <Menu aria-hidden="true" />
            </Button>
            <p className="hidden text-sm text-secondary-text sm:block">
              {t.merchantSpace} <span aria-hidden="true" className="px-1">/</span>{" "}
              <span className="font-medium text-foreground">{navigation.find((item) => item.href === pathname)?.label ?? (pathname === basePath + "/settings" || pathname.startsWith(basePath + "/settings/") ? t.settings : t.overview)}</span>
            </p>
            <Image src="/logo.svg" alt="Fidigo" width={120} height={39} className="h-6 w-auto object-contain sm:hidden" />
          </div>
          <div className="flex items-center gap-2">
            {enrollmentEnabled ? (
              <Button type="button" onClick={() => setQrDialogOpen(true)} title={locale === "fr" ? "Afficher le QR code d'inscription" : "عرض QR code التسجيل"} className="inline-flex h-9 items-center gap-2 border border-primary/25 bg-primary/5 px-3 text-sm font-semibold text-primary shadow-none transition-colors hover:bg-primary/10 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary">
                <QrCode aria-hidden="true" className="size-4" />
                <span className="hidden sm:inline">{locale === "fr" ? "QR inscription" : "QR التسجيل"}</span>
              </Button>
            ) : null}
            {features.includes("scanner") ? (
              <Button type="button" onClick={() => setScannerDialogOpen(true)} title={locale === "fr" ? "Ouvrir le scanner caméra" : "فتح ماسح الكاميرا"} className="inline-flex h-9 items-center gap-2 border border-emerald-600/25 bg-emerald-600/5 px-3 text-sm font-semibold text-emerald-700 shadow-none transition-colors hover:bg-emerald-600/10 hover:text-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-600">
                <ScanLine aria-hidden="true" className="size-4" />
                <span className="hidden sm:inline">{locale === "fr" ? "Scanner" : "مسح"}</span>
              </Button>
            ) : null}
            <LanguageSwitcher locale={locale} />
            <Button aria-label={t.notifications} className="relative" size="icon" variant="ghost">
              <Bell aria-hidden="true" />
              <span className="absolute end-2 top-2 size-2 rounded-full bg-accent" />
            </Button>
            {!adminWorkspace ? <SignOutButton locale={locale} /> : null}
            <span className="hidden h-8 border-s border-border sm:block" />
            <span className="hidden text-sm font-medium sm:block">{accountLabel}</span>
            <span className="grid size-8 place-items-center rounded-full bg-primary-container text-xs font-semibold text-primary sm:hidden">{accountInitial}</span>
          </div>
        </header>
        {scannerDialogOpen ? (
          <div role="dialog" aria-modal="true" aria-labelledby="merchant-quick-scanner-title" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3 sm:p-5" onClick={() => setScannerDialogOpen(false)}>
            <section className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-background shadow-2xl" onClick={(event) => event.stopPropagation()}>
              <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
                <div>
                  <h2 id="merchant-quick-scanner-title" className="text-lg font-bold">{locale === "fr" ? "Scanner un client" : "مسح حريف"}</h2>
                  <p className="text-xs text-secondary-text">{merchantLabel}</p>
                </div>
                <Button type="button" size="icon" variant="ghost" aria-label={locale === "fr" ? "Fermer le scanner" : "إغلاق الماسح"} onClick={() => setScannerDialogOpen(false)}><X aria-hidden="true" /></Button>
              </div>
              <div className="overflow-y-auto p-4 sm:p-5">
                <MerchantQrScanner locale={locale} autoStartCamera compact />
              </div>
            </section>
          </div>
        ) : null}
        {qrDialogOpen ? (
          <div role="dialog" aria-modal="true" aria-labelledby="merchant-enrollment-qr-title" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onClick={() => setQrDialogOpen(false)}>
            <section className="w-full max-w-md rounded-3xl bg-background p-6 text-center shadow-2xl" onClick={(event) => event.stopPropagation()}>
              <div className="flex items-center justify-between gap-3 text-start">
                <div>
                  <h2 id="merchant-enrollment-qr-title" className="text-lg font-bold">{locale === "fr" ? "QR code d'inscription" : "QR code التسجيل"}</h2>
                  <p className="mt-1 text-sm text-secondary-text">{merchantLabel}</p>
                </div>
                <Button type="button" size="icon" variant="ghost" aria-label={locale === "fr" ? "Fermer" : "إغلاق"} onClick={() => setQrDialogOpen(false)}><X aria-hidden="true" /></Button>
              </div>
              <div className="mx-auto mt-5 flex aspect-square w-full max-w-[300px] items-center justify-center rounded-2xl border border-border bg-white p-3">
                {enrollmentQr ? <img src={enrollmentQr} alt={locale === "fr" ? "QR code pour inscrire un nouveau client" : "QR code لتسجيل حريف جديد"} className="size-full object-contain" /> : <span className="text-sm text-slate-500">{locale === "fr" ? "Chargement du QR code…" : "جاري تحميل QR code…"}</span>}
              </div>
              <p className="mt-4 text-sm text-secondary-text">{locale === "fr" ? "Faites scanner ce code à vos clients pour qu'ils s'inscrivent à votre programme de fidélité." : "خلّي حرفاءك يمسحوا الكود باش يسجلوا في برنامج الوفاء."}</p>
              <p className="mt-3 break-all rounded-lg bg-muted px-3 py-2 text-xs text-secondary-text">{enrollmentUrl}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button type="button" variant="outline" disabled={!enrollmentUrl} onClick={async () => { try { await navigator.clipboard.writeText(enrollmentUrl); setQrCopied(true); window.setTimeout(() => setQrCopied(false), 1600); } catch { setQrCopied(false); } }}>
                  <Copy aria-hidden="true" className="me-2 size-4" />{qrCopied ? (locale === "fr" ? "Lien copié" : "تم نسخ الرابط") : (locale === "fr" ? "Copier le lien" : "نسخ الرابط")}
                </Button>
                <Button type="button" onClick={() => { if (!enrollmentQr) return; const popup = window.open("", "_blank", "width=640,height=760"); if (!popup) return; const title = popup.document.createElement("h1"); title.textContent = merchantLabel; const image = popup.document.createElement("img"); image.src = enrollmentQr; image.alt = "QR code"; image.style.width = "360px"; image.style.height = "360px"; const link = popup.document.createElement("p"); link.textContent = enrollmentUrl; popup.document.body.style.cssText = "font-family:Arial,sans-serif;text-align:center;padding:36px"; popup.document.body.append(title, image, link); popup.document.title = "QR code - " + merchantLabel; popup.focus(); popup.print(); }} disabled={!enrollmentQr}>
                  <QrCode aria-hidden="true" className="me-2 size-4" />{locale === "fr" ? "Imprimer" : "طباعة"}
                </Button>
              </div>
            </section>
          </div>
        ) : null}
        <main className="me-auto ms-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
