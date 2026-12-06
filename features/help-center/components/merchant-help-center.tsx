"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, CircleHelp, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { Locale } from "@/lib/i18n/config";
import { helpText, type HelpArticle, type HelpCategory } from "@/features/help-center/types";

export function MerchantHelpCenter({ locale, categories, articles }: {
  locale: Locale;
  categories: HelpCategory[];
  articles: HelpArticle[];
}) {
  const isArabic = locale === "ar-TN";
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return articles.filter((article) => {
      const matchesCategory = activeCategory === "all" || article.category_id === activeCategory;
      if (!matchesCategory) return false;
      if (!normalized) return true;
      const searchable = [
        article.title_fr, article.title_ar, article.summary_fr, article.summary_ar,
        article.content_fr, article.content_ar, ...(article.tags ?? []),
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      return searchable.includes(normalized);
    });
  }, [activeCategory, articles, query]);

  const text = isArabic ? {
    eyebrow: "مركز المساعدة",
    title: "كيفاش نعاونك اليوم؟",
    description: "قلّب على إجابة أو اختار موضوع باش تلقى خطوات واضحة لاستعمال Fidigo.",
    search: "قلّب في المقالات والأسئلة...",
    all: "الكل",
    articles: "مقالات",
    noResults: "ما لقيناش نتائج. جرّب كلمات أخرى.",
    read: "اقرأ المقال",
    popular: "دليل الاستعمال",
  } : {
    eyebrow: "CENTRE D’AIDE",
    title: "Comment pouvons-nous vous aider ?",
    description: "Recherchez une réponse ou choisissez un sujet pour découvrir les étapes d’utilisation de Fidigo.",
    search: "Rechercher dans les articles et FAQ…",
    all: "Tout",
    articles: "articles",
    noResults: "Aucun résultat. Essayez d’autres mots-clés.",
    read: "Lire l’article",
    popular: "Guides et réponses",
  };

  return (
    <main className="mx-auto max-w-[1180px] space-y-8 px-4 py-8 sm:px-6 lg:px-8" lang={locale} dir={isArabic ? "rtl" : "ltr"}>
      <section className="overflow-hidden rounded-2xl bg-primary px-6 py-10 text-primary-foreground sm:px-10">
        <p className="text-xs font-semibold tracking-[0.18em] text-primary-foreground/70">{text.eyebrow}</p>
        <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">{text.title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-primary-foreground/80">{text.description}</p>
        <div className="relative mt-7 max-w-2xl">
          <Search aria-hidden="true" className={`absolute top-1/2 size-5 -translate-y-1/2 text-muted-foreground ${isArabic ? "right-4" : "left-4"}`} />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={text.search}
            aria-label={text.search}
            className={`h-12 border border-input bg-card text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary ${isArabic ? "pr-12" : "pl-12"}`}
          />
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-primary">{text.popular}</p>
            <h2 className="mt-1 text-xl font-semibold">{isArabic ? "اختار الموضوع" : "Parcourir par rubrique"}</h2>
          </div>
          <Badge variant="outline">{articles.length} {text.articles}</Badge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((category) => {
            const count = articles.filter((article) => article.category_id === category.id).length;
            const selected = activeCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setActiveCategory(selected ? "all" : category.id)}
                aria-pressed={selected}
                className={`rounded-xl border p-4 text-start transition hover:border-primary/40 hover:bg-accent/40 ${selected ? "border-primary bg-primary text-primary-foreground ring-1 ring-primary/20" : "border-border bg-card"}`}
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="font-semibold">{helpText(category.title_fr, category.title_ar, locale)}</span>
                  <BookOpen className={`size-4 shrink-0 ${selected ? "text-primary-foreground" : "text-primary"}`} aria-hidden="true" />
                </span>
                <span className={`mt-2 block text-sm ${selected ? "text-primary-foreground/80" : "text-secondary-text"}`}>{helpText(category.description_fr, category.description_ar, locale)}</span>
                <span className={`mt-3 block text-xs ${selected ? "text-primary-foreground/80" : "text-secondary-text"}`}>{count} {text.articles}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{isArabic ? "المقالات والإجابات" : "Articles et réponses"}</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setActiveCategory("all")} aria-pressed={activeCategory === "all"} className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${activeCategory === "all" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-muted text-secondary-text hover:border-primary/40"}`}>{text.all}</button>
            {categories.map((category) => (
              <button key={category.id} type="button" onClick={() => setActiveCategory(category.id)} aria-pressed={activeCategory === category.id} className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${activeCategory === category.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-muted text-secondary-text hover:border-primary/40"}`}>
                {helpText(category.title_fr, category.title_ar, locale)}
              </button>
            ))}
          </div>
        </div>
        {filtered.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {filtered.map((article) => (
              <Link key={article.id} href={`/${locale}/help/${article.slug}`} className="group rounded-xl border border-border bg-card p-5 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center text-primary"><CircleHelp className="size-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-6">{helpText(article.title_fr, article.title_ar, locale)}</span>
                    <span className="mt-1 block text-sm leading-6 text-secondary-text">{helpText(article.summary_fr, article.summary_ar, locale)}</span>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">{text.read}<ArrowRight className={`size-3.5 transition-transform group-hover:translate-x-1 ${isArabic ? "rotate-180" : ""}`} /></span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-secondary-text">{text.noResults}</div>
        )}
      </section>
    </main>
  );
}
