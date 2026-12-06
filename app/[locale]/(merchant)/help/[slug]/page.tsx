import { connection } from "next/server";
import { notFound } from "next/navigation";
import { MerchantHelpArticle } from "@/features/help-center/components/merchant-help-article";
import type { HelpArticle, HelpCategory } from "@/features/help-center/types";
import { isLocale } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";

export default async function MerchantHelpArticlePage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  await connection();
  const supabase = await createClient();
  const { data: row, error } = await supabase.from("help_articles")
    .select("id,category_id,slug,title_fr,title_ar,summary_fr,summary_ar,content_fr,content_ar,tags,status,position,updated_at")
    .eq("slug", slug).eq("status", "published").maybeSingle();
  if (error || !row) notFound();

  const article = row as HelpArticle;
  const [{ data: categoryRow }, { data: relatedRows }] = await Promise.all([
    supabase.from("help_categories").select("id,slug,title_fr,title_ar,description_fr,description_ar,position").eq("id", article.category_id).maybeSingle(),
    supabase.from("help_articles").select("id,category_id,slug,title_fr,title_ar,summary_fr,summary_ar,content_fr,content_ar,tags,position,updated_at").eq("category_id", article.category_id).eq("status", "published").neq("id", article.id).order("position").limit(4),
  ]);
  return <MerchantHelpArticle locale={locale} article={article} category={(categoryRow as HelpCategory | null) ?? null} related={(relatedRows ?? []) as HelpArticle[]} />;
}
