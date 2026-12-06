import Link from "next/link";
import { ArrowLeft, BookOpen, Clock3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Locale } from "@/lib/i18n/config";
import { helpText, type HelpArticle, type HelpCategory } from "@/features/help-center/types";

function inlineText(value: string) {
  return value.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**")
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : part
  );
}

function ArticleContent({ content }: { content: string }) {
  const lines = content.replace(/\\n/g, "\n").split("\n");
  const blocks: { type: "paragraph" | "ul" | "ol" | "heading"; lines: string[] }[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const type = line.startsWith("## ") ? "heading" : /^-\s+/.test(line) ? "ul" : /^\d+\.\s+/.test(line) ? "ol" : "paragraph";
    const current = blocks[blocks.length - 1];
    if (current?.type === type && type !== "heading" && type !== "paragraph") current.lines.push(line);
    else blocks.push({ type, lines: [line] });
  }
  return (
    <div className="space-y-5 text-[15px] leading-7 text-foreground">
      {blocks.map((block, index) => {
        if (block.type === "ul") return <ul key={index} className="list-disc space-y-2 ps-6">{block.lines.map((line, itemIndex) => <li key={itemIndex}>{inlineText(line.replace(/^-\s+/, ""))}</li>)}</ul>;
        if (block.type === "ol") return <ol key={index} className="list-decimal space-y-2 ps-6">{block.lines.map((line, itemIndex) => <li key={itemIndex}>{inlineText(line.replace(/^\d+\.\s+/, ""))}</li>)}</ol>;
        if (block.type === "heading") return <h2 key={index} className="pt-2 text-xl font-semibold">{inlineText(block.lines[0].replace(/^##\s+/, ""))}</h2>;
        return <p key={index}>{inlineText(block.lines[0])}</p>;
      })}
    </div>
  );
}

export function MerchantHelpArticle({ locale, article, category, related }: {
  locale: Locale;
  article: HelpArticle;
  category: HelpCategory | null;
  related: HelpArticle[];
}) {
  const isArabic = locale === "ar-TN";
  const content = helpText(article.content_fr, article.content_ar, locale);
  const title = helpText(article.title_fr, article.title_ar, locale);
  const summary = helpText(article.summary_fr, article.summary_ar, locale);
  return (
    <main className="mx-auto max-w-[900px] space-y-7 px-4 py-8 sm:px-6 lg:px-8" lang={locale} dir={isArabic ? "rtl" : "ltr"}>
      <Link href={`/${locale}/help`} className="inline-flex items-center gap-2 text-sm font-medium text-secondary-text hover:text-primary">
        <ArrowLeft className={`size-4 ${isArabic ? "rotate-180" : ""}`} />{isArabic ? "الرجوع لمركز المساعدة" : "Retour au Centre d’aide"}
      </Link>
      <article className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-9">
        <div className="flex flex-wrap items-center gap-2">
          {category ? <Badge variant="outline">{helpText(category.title_fr, category.title_ar, locale)}</Badge> : null}
          {isArabic && !article.content_ar?.trim() ? <Badge variant="warning">المحتوى متوفر بالفرنسية</Badge> : null}
          <span className="inline-flex items-center gap-1 text-xs text-secondary-text"><Clock3 className="size-3.5" />{isArabic ? "دليل Fidigo" : "Guide Fidigo"}</span>
        </div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">{title}</h1>
        {summary ? <p className="mt-3 border-s-2 border-primary ps-4 text-base leading-7 text-secondary-text">{summary}</p> : null}
        <div className="mt-8 border-t border-border pt-7"><ArticleContent content={content} /></div>
      </article>
      {related.length ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{isArabic ? "مقالات أخرى" : "À lire aussi"}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {related.map((item) => <Link key={item.id} href={`/${locale}/help/${item.slug}`} className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 hover:border-primary/40"><BookOpen className="size-4 shrink-0 text-primary" /><span className="text-sm font-medium">{helpText(item.title_fr, item.title_ar, locale)}</span></Link>)}
          </div>
        </section>
      ) : null}
    </main>
  );
}
