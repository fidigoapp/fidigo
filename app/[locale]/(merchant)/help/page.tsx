import { connection } from "next/server";
import { notFound } from "next/navigation";
import { MerchantHelpCenter } from "@/features/help-center/components/merchant-help-center";
import type { HelpArticle, HelpCategory } from "@/features/help-center/types";
import { isLocale } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";

export default async function MerchantHelpPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await connection();
  const supabase = await createClient();
  const [{ data: categoryRows, error: categoryError }, { data: articleRows, error: articleError }] = await Promise.all([
    supabase.from("help_categories").select("id,slug,title_fr,title_ar,description_fr,description_ar,position").eq("is_active", true).order("position"),
    supabase.from("help_articles").select("id,category_id,slug,title_fr,title_ar,summary_fr,summary_ar,content_fr,content_ar,tags,status,position,updated_at").eq("status", "published").order("position").order("title_fr"),
  ]);
  if (categoryError || articleError) {
    return <main className="mx-auto max-w-3xl px-4 py-16 text-center"><h1 className="text-xl font-semibold">{locale === "fr" ? "Centre d’aide momentanément indisponible" : "مركز المساعدة موش متاح توّة"}</h1><p className="mt-2 text-sm text-secondary-text">{locale === "fr" ? "Vérifiez que la migration du Centre d’aide a été appliquée dans Supabase." : "تثبّت اللي migration متاع مركز المساعدة تطبّقت في Supabase."}</p></main>;
  }
  const categories = (categoryRows ?? []) as HelpCategory[];
  const articles = (articleRows ?? []) as HelpArticle[];
  return <MerchantHelpCenter locale={locale} categories={categories} articles={articles} />;
}
