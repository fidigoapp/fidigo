import type { Locale } from "@/lib/i18n/config";

export type HelpCategory = {
  id: string;
  slug: string;
  title_fr: string;
  title_ar: string | null;
  description_fr: string | null;
  description_ar: string | null;
  position: number;
  is_active?: boolean;
};

export type HelpArticle = {
  id: string;
  category_id: string;
  slug: string;
  title_fr: string;
  title_ar: string | null;
  summary_fr: string;
  summary_ar: string | null;
  content_fr: string;
  content_ar: string | null;
  tags: string[];
  status?: "draft" | "published";
  position: number;
  updated_at: string;
  category?: HelpCategory | null;
};

export function helpText(fr: string | null | undefined, ar: string | null | undefined, locale: Locale) {
  if (locale === "ar-TN") return ar?.trim() || fr || "";
  return fr || "";
}
