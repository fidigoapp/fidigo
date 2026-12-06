"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Check, Edit3, FilePlus2, FolderPlus, Plus, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Locale } from "@/lib/i18n/config";
import type { HelpArticle, HelpCategory } from "@/features/help-center/types";
import { deleteHelpArticleAction, deleteHelpCategoryAction, saveHelpArticleAction, saveHelpCategoryAction } from "@/features/help-center/actions/manage-help-center";

type CategoryDraft = { id: string; slug: string; titleFr: string; titleAr: string; descriptionFr: string; descriptionAr: string; position: string; isActive: boolean };
type ArticleDraft = { id: string; categoryId: string; slug: string; titleFr: string; titleAr: string; summaryFr: string; summaryAr: string; contentFr: string; contentAr: string; tags: string; status: "draft" | "published"; position: string };
const emptyCategory: CategoryDraft = { id: "", slug: "", titleFr: "", titleAr: "", descriptionFr: "", descriptionAr: "", position: "100", isActive: true };
const emptyArticle: ArticleDraft = { id: "", categoryId: "", slug: "", titleFr: "", titleAr: "", summaryFr: "", summaryAr: "", contentFr: "", contentAr: "", tags: "", status: "draft", position: "100" };
const fieldClass = "mt-1.5 min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "block text-sm font-medium text-slate-700";

export function HelpCenterManagement({ locale, categories, articles }: {
  locale: Locale;
  categories: HelpCategory[];
  articles: HelpArticle[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"articles" | "categories">("articles");
  const [articleDraft, setArticleDraft] = useState<ArticleDraft>({ ...emptyArticle, categoryId: categories[0]?.id ?? "" });
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft>(emptyCategory);
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isPending, startTransition] = useTransition();
  const fr = locale === "fr";
  const t = fr ? {
    title: "Centre d’aide",
    subtitle: "Rédigez, classez et publiez les guides visibles par les commerçants connectés.",
    articles: "Articles",
    categories: "Catégories",
    newArticle: "Nouvel article",
    newCategory: "Nouvelle catégorie",
    search: "Rechercher un article…",
    titleFr: "Titre en français",
    titleAr: "Titre en arabe tunisien",
    slug: "Identifiant URL (slug)",
    summaryFr: "Résumé en français",
    summaryAr: "Résumé en arabe",
    contentFr: "Contenu en français",
    contentAr: "Contenu en arabe",
    category: "Catégorie",
    tags: "Mots-clés séparés par des virgules",
    status: "Publication",
    draft: "Brouillon",
    published: "Publié",
    position: "Ordre d’affichage",
    active: "Catégorie active",
    descriptionFr: "Description en français",
    descriptionAr: "Description en arabe",
    save: "Enregistrer",
    cancel: "Réinitialiser",
    edit: "Modifier",
    remove: "Supprimer",
    noArticles: "Aucun article trouvé.",
    noCategories: "Aucune catégorie.",
    markdown: "Texte simple accepté. Utilisez des lignes commençant par - pour les listes et **texte** pour le gras.",
    warning: "La version arabe reste facultative ; si elle est vide, le Centre d’aide affiche le texte français.",
    confirmDelete: "Confirmer la suppression de cet élément ?",
  } : {
    title: "مركز المساعدة",
    subtitle: "اكتب ورتّب وانشر الأدلة اللي يشوفوها التجار المسجّلين.",
    articles: "المقالات",
    categories: "الأقسام",
    newArticle: "مقال جديد",
    newCategory: "قسم جديد",
    search: "قلّب على مقال...",
    titleFr: "العنوان بالفرنسية",
    titleAr: "العنوان بالتونسي",
    slug: "رابط المقال (slug)",
    summaryFr: "ملخّص بالفرنسية",
    summaryAr: "ملخّص بالعربية",
    contentFr: "المحتوى بالفرنسية",
    contentAr: "المحتوى بالعربية",
    category: "القسم",
    tags: "كلمات مفتاحية مفصولة بفواصل",
    status: "النشر",
    draft: "مسودة",
    published: "منشور",
    position: "ترتيب العرض",
    active: "قسم نشيط",
    descriptionFr: "الوصف بالفرنسية",
    descriptionAr: "الوصف بالعربية",
    save: "حفظ",
    cancel: "إعادة",
    edit: "تعديل",
    remove: "حذف",
    noArticles: "ما فماش مقالات.",
    noCategories: "ما فماش أقسام.",
    markdown: "تنجم تستعمل نص عادي، والسطور اللي تبدأ بـ - للقوائم و **النص** للخط العريض.",
    warning: "النسخة العربية اختيارية؛ إذا فارغة يظهر النص الفرنسي.",
    confirmDelete: "تأكيد حذف العنصر؟",
  };
  const filteredArticles = useMemo(() => {
    const value = search.trim().toLocaleLowerCase();
    return articles.filter((article) => !value || [article.title_fr, article.title_ar, article.slug, article.summary_fr, ...(article.tags ?? [])].filter(Boolean).join(" ").toLocaleLowerCase().includes(value));
  }, [articles, search]);

  function editArticle(article: HelpArticle) {
    setTab("articles");
    setArticleDraft({
      id: article.id, categoryId: article.category_id, slug: article.slug,
      titleFr: article.title_fr, titleAr: article.title_ar ?? "",
      summaryFr: article.summary_fr, summaryAr: article.summary_ar ?? "",
      contentFr: article.content_fr.replace(/\\n/g, "\n"), contentAr: (article.content_ar ?? "").replace(/\\n/g, "\n"),
      tags: (article.tags ?? []).join(", "), status: article.status ?? "draft", position: String(article.position),
    });
  }

  function submitArticle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    startTransition(async () => {
      const result = await saveHelpArticleAction({
        id: articleDraft.id || undefined, categoryId: articleDraft.categoryId, slug: articleDraft.slug,
        titleFr: articleDraft.titleFr, titleAr: articleDraft.titleAr, summaryFr: articleDraft.summaryFr,
        summaryAr: articleDraft.summaryAr, contentFr: articleDraft.contentFr, contentAr: articleDraft.contentAr,
        tags: articleDraft.tags.split(",").map((tag) => tag.trim()).filter(Boolean), status: articleDraft.status,
        position: Number(articleDraft.position),
      });
      setFeedback(result.message);
      if (result.success) { setArticleDraft({ ...emptyArticle, categoryId: categories[0]?.id ?? "" }); router.refresh(); }
    });
  }

  function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    startTransition(async () => {
      const result = await saveHelpCategoryAction({
        id: categoryDraft.id || undefined, slug: categoryDraft.slug, titleFr: categoryDraft.titleFr,
        titleAr: categoryDraft.titleAr, descriptionFr: categoryDraft.descriptionFr, descriptionAr: categoryDraft.descriptionAr,
        position: Number(categoryDraft.position), isActive: categoryDraft.isActive,
      });
      setFeedback(result.message);
      if (result.success) { setCategoryDraft(emptyCategory); router.refresh(); }
    });
  }

  function removeArticle(id: string) {
    if (!window.confirm(t.confirmDelete)) return;
    startTransition(async () => { const result = await deleteHelpArticleAction(id); setFeedback(result.message); if (result.success) router.refresh(); });
  }
  function removeCategory(id: string) {
    if (!window.confirm(t.confirmDelete)) return;
    startTransition(async () => { const result = await deleteHelpCategoryAction(id); setFeedback(result.message); if (result.success) router.refresh(); });
  }

  return (
    <main className="mx-auto max-w-[1450px] space-y-6 px-4 py-8 sm:px-6 lg:px-8" lang={locale} dir={fr ? "ltr" : "rtl"}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm font-semibold text-primary">FIDIGO · SUPER ADMIN</p><h1 className="mt-1 text-3xl font-semibold">{t.title}</h1><p className="mt-2 max-w-2xl text-sm text-secondary-text">{t.subtitle}</p></div>
        <div className="flex gap-2"><Button type="button" variant={tab === "articles" ? "default" : "outline"} onClick={() => setTab("articles")}><BookOpen className="me-2 size-4" />{t.articles}</Button><Button type="button" variant={tab === "categories" ? "default" : "outline"} onClick={() => setTab("categories")}><FolderPlus className="me-2 size-4" />{t.categories}</Button></div>
      </header>
      {feedback ? <p role="status" className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">{feedback}</p> : null}
      {tab === "articles" ? (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(420px,0.9fr)]">
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">{t.articles} ({articles.length})</h2><div className="relative w-full max-w-xs"><Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-secondary-text" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} className="ps-9" /></div></div>
            <div className="space-y-2">
              {filteredArticles.map((article) => <div key={article.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{article.title_fr}</p><Badge variant={article.status === "published" ? "success" : "warning"}>{article.status === "published" ? t.published : t.draft}</Badge></div><p className="mt-1 text-xs text-secondary-text">{categories.find((category) => category.id === article.category_id)?.title_fr ?? "—"} · /{article.slug}</p></div><div className="flex gap-1"><Button type="button" size="sm" variant="outline" onClick={() => editArticle(article)}><Edit3 className="me-1 size-3.5" />{t.edit}</Button><Button type="button" size="icon" variant="ghost" aria-label={t.remove} onClick={() => removeArticle(article.id)}><Trash2 className="size-4 text-red-600" /></Button></div></div>)}
              {!filteredArticles.length ? <p className="py-8 text-center text-sm text-secondary-text">{t.noArticles}</p> : null}
            </div>
          </section>
          <form onSubmit={submitArticle} className="space-y-4 rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">{articleDraft.id ? t.edit : t.newArticle}</h2><Button type="button" variant="ghost" size="sm" onClick={() => setArticleDraft({ ...emptyArticle, categoryId: categories[0]?.id ?? "" })}>{t.cancel}</Button></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>{t.titleFr}<Input required maxLength={180} value={articleDraft.titleFr} onChange={(event) => setArticleDraft({ ...articleDraft, titleFr: event.target.value })} /></label>
              <label className={labelClass}>{t.titleAr}<Input value={articleDraft.titleAr} onChange={(event) => setArticleDraft({ ...articleDraft, titleAr: event.target.value })} /></label>
            </div>
            <label className={labelClass}>{t.slug}<Input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={articleDraft.slug} onChange={(event) => setArticleDraft({ ...articleDraft, slug: event.target.value })} placeholder="mon-guide-fidigo" /></label>
            <label className={labelClass}>{t.category}<select required value={articleDraft.categoryId} onChange={(event) => setArticleDraft({ ...articleDraft, categoryId: event.target.value })} className={fieldClass}><option value="">{t.category}</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.title_fr}</option>)}</select></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>{t.summaryFr}<textarea rows={3} maxLength={500} value={articleDraft.summaryFr} onChange={(event) => setArticleDraft({ ...articleDraft, summaryFr: event.target.value })} className={fieldClass} /></label><label className={labelClass}>{t.summaryAr}<textarea rows={3} maxLength={500} value={articleDraft.summaryAr} onChange={(event) => setArticleDraft({ ...articleDraft, summaryAr: event.target.value })} className={fieldClass} /></label></div>
            <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>{t.contentFr}<textarea required rows={10} value={articleDraft.contentFr} onChange={(event) => setArticleDraft({ ...articleDraft, contentFr: event.target.value })} className={fieldClass} /></label><label className={labelClass}>{t.contentAr}<textarea rows={10} value={articleDraft.contentAr} onChange={(event) => setArticleDraft({ ...articleDraft, contentAr: event.target.value })} className={fieldClass} /></label></div>
            <p className="text-xs text-secondary-text">{t.markdown} {t.warning}</p>
            <label className={labelClass}>{t.tags}<Input value={articleDraft.tags} onChange={(event) => setArticleDraft({ ...articleDraft, tags: event.target.value })} /></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>{t.status}<select value={articleDraft.status} onChange={(event) => setArticleDraft({ ...articleDraft, status: event.target.value as "draft" | "published" })} className={fieldClass}><option value="draft">{t.draft}</option><option value="published">{t.published}</option></select></label><label className={labelClass}>{t.position}<Input type="number" min="0" max="10000" value={articleDraft.position} onChange={(event) => setArticleDraft({ ...articleDraft, position: event.target.value })} /></label></div>
            <Button type="submit" disabled={isPending || !categories.length} className="w-full">{isPending ? "…" : <><Check className="me-2 size-4" />{t.save}</>}</Button>
          </form>
        </div>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(380px,0.8fr)]">
          <section className="rounded-xl border border-border bg-card p-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">{t.categories} ({categories.length})</h2><Button type="button" size="sm" variant="outline" onClick={() => setCategoryDraft(emptyCategory)}><Plus className="me-1 size-4" />{t.newCategory}</Button></div><div className="space-y-2">{categories.map((category) => <div key={category.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"><div><p className="font-medium">{category.title_fr}</p><p className="text-xs text-secondary-text">{category.slug} · {articles.filter((article) => article.category_id === category.id).length} {t.articles}</p></div><div className="flex items-center gap-2"><Badge variant={category.is_active === false ? "warning" : "success"}>{category.is_active === false ? "Inactive" : t.active}</Badge><Button type="button" size="sm" variant="outline" onClick={() => setCategoryDraft({ id: category.id, slug: category.slug, titleFr: category.title_fr, titleAr: category.title_ar ?? "", descriptionFr: category.description_fr ?? "", descriptionAr: category.description_ar ?? "", position: String(category.position), isActive: category.is_active !== false })}><Edit3 className="me-1 size-3.5" />{t.edit}</Button><Button type="button" size="icon" variant="ghost" aria-label={t.remove} onClick={() => removeCategory(category.id)}><Trash2 className="size-4 text-red-600" /></Button></div></div>)}{!categories.length ? <p className="py-8 text-center text-sm text-secondary-text">{t.noCategories}</p> : null}</div></section>
          <form onSubmit={submitCategory} className="space-y-4 rounded-xl border border-border bg-card p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">{categoryDraft.id ? t.edit : t.newCategory}</h2><Button type="button" variant="ghost" size="sm" onClick={() => setCategoryDraft(emptyCategory)}>{t.cancel}</Button></div>
            <label className={labelClass}>{t.titleFr}<Input required value={categoryDraft.titleFr} onChange={(event) => setCategoryDraft({ ...categoryDraft, titleFr: event.target.value })} /></label><label className={labelClass}>{t.titleAr}<Input value={categoryDraft.titleAr} onChange={(event) => setCategoryDraft({ ...categoryDraft, titleAr: event.target.value })} /></label><label className={labelClass}>{t.slug}<Input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={categoryDraft.slug} onChange={(event) => setCategoryDraft({ ...categoryDraft, slug: event.target.value })} /></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>{t.descriptionFr}<textarea rows={3} value={categoryDraft.descriptionFr} onChange={(event) => setCategoryDraft({ ...categoryDraft, descriptionFr: event.target.value })} className={fieldClass} /></label><label className={labelClass}>{t.descriptionAr}<textarea rows={3} value={categoryDraft.descriptionAr} onChange={(event) => setCategoryDraft({ ...categoryDraft, descriptionAr: event.target.value })} className={fieldClass} /></label></div>
            <label className={labelClass}>{t.position}<Input type="number" min="0" max="10000" value={categoryDraft.position} onChange={(event) => setCategoryDraft({ ...categoryDraft, position: event.target.value })} /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={categoryDraft.isActive} onChange={(event) => setCategoryDraft({ ...categoryDraft, isActive: event.target.checked })} />{t.active}</label>
            <Button type="submit" disabled={isPending} className="w-full">{isPending ? "…" : <><Check className="me-2 size-4" />{t.save}</>}</Button>
          </form>
        </div>
      )}
    </main>
  );
}
