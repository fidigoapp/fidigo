import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getDirection, isLocale, locales } from "@/lib/i18n/config";

type LocaleLayoutProps = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  return (
    <div lang={localeParam} dir={getDirection(localeParam)} className="min-h-full">
      {children}
    </div>
  );
}
