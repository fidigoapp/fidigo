import { notFound } from "next/navigation";
import { CustomerAccountPreview } from "@/features/customer-portal/components/customer-account-preview";
import { isLocale } from "@/lib/i18n/config";

export default async function CustomerPreviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return <CustomerAccountPreview locale={locale} />;
}
