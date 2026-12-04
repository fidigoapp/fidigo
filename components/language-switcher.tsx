import Link from "next/link";
import type { Locale } from "@/lib/i18n/config";

type LanguageSwitcherProps = {
  locale: Locale;
};

export function LanguageSwitcher({ locale }: LanguageSwitcherProps) {
  const otherLocale = locale === "fr" ? "ar-TN" : "fr";
  const label = locale === "fr" ? "العربية التونسية" : "Français";

  return (
    <Link
      href={`/${otherLocale}`}
      hrefLang={otherLocale}
      lang={otherLocale}
      className="inline-flex min-h-9 items-center rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
    >
      {label}
    </Link>
  );
}
