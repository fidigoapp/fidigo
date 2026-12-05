"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { LanguageSwitcher } from "@/components/language-switcher";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import type { MerchantFeatureKey } from "@/features/subscriptions/types/merchant-features";
import { cn } from "cn";

type MerchantShellProps = {
  children: ReactNode;
  locale: Locale;
  merchantName?: string | null;
  accountName?: string | null;
  features: MerchantFeatureKey[];
};

export function MerchantShell({ children, locale, merchantName, accountName, features }: MerchantShellProps) {
  const [isNavigationOpen, setIsNavigationOpen] = useState(false);
  const pathname = usePathname();
  const basePath = "/" + locale;
  const t = getDictionary(locale);
  const merchantLabel = merchantName?.trim() || t.merchantSpace;
  const accountLabel = accountName?.trim() || t.merchantAccount;
  const merchantInitial = merchantName?.trim().slice(0, 1) || "F";
  const accountInitial = accountName?.trim().slice(0, 1) || "F";
  const navigation = [
    { label: t.overview, href: basePath, icon: LayoutDashboard, feature: "dashboard" },
    { label: t.customers, href: basePath + "/customers", icon: UsersRound, feature: "customers" },
    { label: locale === "fr" ? "Scanner QR" : "مسح QR", href: basePath + "/scanner", icon: QrCode, feature: "scanner" },
    { label: t.rewards, href: basePath + "/rewards", icon: Gift, feature: "rewards" },
    { label: t.transactions, href: basePath + "/history", icon: History, feature: "history" },
    { label: t.program, href: basePath + "/program", icon: BadgeCheck, feature: "program" },
  ].filter((item) => features.includes(item.feature as MerchantFeatureKey));

  function closeNavigation() {
    setIsNavigationOpen(false);
  }

  return (
    <div lang={locale} dir={locale === "ar-TN" ? "rtl" : "ltr"} className="min-h-screen bg-background">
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
          <a
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-secondary-text transition-colors hover:bg-muted hover:text-foreground"
            href="#help"
            onClick={closeNavigation}
          >
            <CircleHelp aria-hidden="true" className="size-[18px]" />
            {t.help}
          </a>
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
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-card px-4 sm:px-6 lg:px-8">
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
            <LanguageSwitcher locale={locale} />
            <Button aria-label={t.notifications} className="relative" size="icon" variant="ghost">
              <Bell aria-hidden="true" />
              <span className="absolute end-2 top-2 size-2 rounded-full bg-accent" />
            </Button>
            <SignOutButton locale={locale} />
            <span className="hidden h-8 border-s border-border sm:block" />
            <span className="hidden text-sm font-medium sm:block">{accountLabel}</span>
            <span className="grid size-8 place-items-center rounded-full bg-primary-container text-xs font-semibold text-primary sm:hidden">{accountInitial}</span>
          </div>
        </header>
        <main className="me-auto ms-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
