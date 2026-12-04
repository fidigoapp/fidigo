"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/lib/i18n/config";

type LanguageSwitcherProps = {
  locale: Locale;
  labels?: { french: string; tunisianArabic: string };
};

export function LanguageSwitcher({ locale, labels }: LanguageSwitcherProps) {
  const pathname = usePathname();
  const otherLocale = locale === "fr" ? "ar-TN" : "fr";
  const segments = pathname.split("/");
  segments[1] = otherLocale;
  const href = segments.join("/") || `/${otherLocale}`;
  const label = locale === "fr" ? (labels?.tunisianArabic ?? "العربية التونسية") : (labels?.french ?? "Français");

  return (
    <Link
      href={href}
      hrefLang={otherLocale}
      lang={otherLocale}
      className="inline-flex min-h-9 items-center rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
    >
      {label}
    </Link>
  );
}
