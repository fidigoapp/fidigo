"use server";

import { revalidatePath } from "next/cache";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { createClient } from "@/lib/supabase/server";

type ActionResult = { success: boolean; message: string };

type CategoryInput = {
  id?: string;
  slug: string;
  titleFr: string;
  titleAr: string;
  descriptionFr: string;
  descriptionAr: string;
  position: number;
  isActive: boolean;
};

type ArticleInput = {
  id?: string;
  categoryId: string;
  slug: string;
  titleFr: string;
  titleAr: string;
  summaryFr: string;
  summaryAr: string;
  contentFr: string;
  contentAr: string;
  tags: string[];
  status: "draft" | "published";
  position: number;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function clean(value: string, max: number) {
  return value.trim().slice(0, max);
}

function refreshHelpPaths() {
  revalidatePath("/fr/help");
  revalidatePath("/ar-TN/help");
  revalidatePath("/fr/super-admin/help-center");
  revalidatePath("/ar-TN/super-admin/help-center");
}

export async function saveHelpCategoryAction(input: CategoryInput): Promise<ActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  const slug = clean(input.slug, 80);
  const titleFr = clean(input.titleFr, 120);
  if (!slugPattern.test(slug)) return { success: false, message: "Le slug doit contenir uniquement des lettres minuscules, chiffres et tirets." };
  if (titleFr.length < 2) return { success: false, message: "Le nom français de la catégorie est obligatoire." };
  if (!Number.isInteger(input.position) || input.position < 0 || input.position > 10000) return { success: false, message: "Ordre de catégorie invalide." };
  if (input.id && !uuidPattern.test(input.id)) return { success: false, message: "Identifiant de catégorie invalide." };

  const supabase = await createClient();
  const values = {
    slug,
    title_fr: titleFr,
    title_ar: clean(input.titleAr, 120) || null,
    description_fr: clean(input.descriptionFr, 500) || null,
    description_ar: clean(input.descriptionAr, 500) || null,
    position: input.position,
    is_active: input.isActive,
    updated_at: new Date().toISOString(),
  };
  const result = input.id
    ? await supabase.from("help_categories").update(values).eq("id", input.id)
    : await supabase.from("help_categories").insert(values);
  if (result.error) {
    console.error("[Fidigo] Help category save failed:", result.error);
    return { success: false, message: result.error.code === "23505" ? "Ce slug existe déjà." : "Impossible d’enregistrer la catégorie." };
  }
  refreshHelpPaths();
  return { success: true, message: "Catégorie enregistrée." };
}

export async function deleteHelpCategoryAction(id: string): Promise<ActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  if (!uuidPattern.test(id)) return { success: false, message: "Identifiant de catégorie invalide." };
  const supabase = await createClient();
  const { error } = await supabase.from("help_categories").delete().eq("id", id);
  if (error) {
    console.error("[Fidigo] Help category delete failed:", error);
    return { success: false, message: error.code === "23503" ? "Cette catégorie contient encore des articles. Déplacez-les avant de la supprimer." : "Impossible de supprimer cette catégorie." };
  }
  refreshHelpPaths();
  return { success: true, message: "Catégorie supprimée." };
}

export async function saveHelpArticleAction(input: ArticleInput): Promise<ActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  const slug = clean(input.slug, 120);
  const titleFr = clean(input.titleFr, 180);
  const summaryFr = clean(input.summaryFr, 500);
  const contentFr = input.contentFr.trim();
  if (input.id && !uuidPattern.test(input.id)) return { success: false, message: "Identifiant d’article invalide." };
  if (!uuidPattern.test(input.categoryId)) return { success: false, message: "Choisissez une catégorie valide." };
  if (!slugPattern.test(slug)) return { success: false, message: "Le slug doit contenir uniquement des lettres minuscules, chiffres et tirets." };
  if (titleFr.length < 3) return { success: false, message: "Le titre français doit contenir au moins 3 caractères." };
  if (contentFr.length < 10 || contentFr.length > 30000) return { success: false, message: "Le contenu doit contenir entre 10 et 30 000 caractères." };
  if (input.status !== "draft" && input.status !== "published") return { success: false, message: "Statut d’article invalide." };
  if (!Number.isInteger(input.position) || input.position < 0 || input.position > 10000) return { success: false, message: "Ordre d’article invalide." };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = typeof claims?.claims?.sub === "string" ? claims.claims.sub : null;
  const values = {
    category_id: input.categoryId,
    slug,
    title_fr: titleFr,
    title_ar: clean(input.titleAr, 180) || null,
    summary_fr: summaryFr,
    summary_ar: clean(input.summaryAr, 500) || null,
    content_fr: contentFr,
    content_ar: input.contentAr.trim().slice(0, 30000) || null,
    tags: [...new Set(input.tags.map((tag) => clean(tag, 40).toLowerCase()).filter(Boolean))].slice(0, 20),
    status: input.status,
    position: input.position,
    updated_by: userId,
    published_at: input.status === "published" ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };
  const result = input.id
    ? await supabase.from("help_articles").update(values).eq("id", input.id)
    : await supabase.from("help_articles").insert({ ...values, created_by: userId });
  if (result.error) {
    console.error("[Fidigo] Help article save failed:", result.error);
    return { success: false, message: result.error.code === "23505" ? "Ce slug existe déjà." : "Impossible d’enregistrer l’article. Vérifiez la catégorie et le contenu." };
  }
  refreshHelpPaths();
  return { success: true, message: input.status === "published" ? "Article publié." : "Brouillon enregistré." };
}

export async function deleteHelpArticleAction(id: string): Promise<ActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  if (!uuidPattern.test(id)) return { success: false, message: "Identifiant d’article invalide." };
  const supabase = await createClient();
  const { error } = await supabase.from("help_articles").delete().eq("id", id);
  if (error) {
    console.error("[Fidigo] Help article delete failed:", error);
    return { success: false, message: "Impossible de supprimer cet article." };
  }
  refreshHelpPaths();
  return { success: true, message: "Article supprimé." };
}
