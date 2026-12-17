import { apiClient } from "./axios-instance";

/**
 * The guide (HELP_CENTER_PLAN.md). Readers: `/help-center/*` (published only).
 * Root editors: `/root-help-center/*` (drafts, versions, translate, images).
 */

export const GUIDE_LOCALES = ["en", "de", "fr", "nl"] as const;
export type GuideLocale = (typeof GUIDE_LOCALES)[number];

/** What a workspace needs for an article to show. Empty = everyone. */
export const GUIDE_REQUIRES = ["website", "analytics", "agency", "stripe", "ai"] as const;
export type GuideRequire = (typeof GUIDE_REQUIRES)[number];

export interface GuideSection {
  id: string;
  key: string;
  icon: string;
  sort_order: number;
  title: string;
}

export interface GuideArticleItem {
  id: string;
  slug: string;
  section_id: string;
  sort_order: number;
  is_quick: boolean;
  quick_order: number;
  route_patterns: string[];
  requires: string[];
  title: string;
  summary: string;
  cover_image_url: string | null;
  updated_at: string;
}

export interface GuideArticle extends GuideArticleItem {
  body_html: string;
  locale: GuideLocale;
  my_feedback: boolean | null;
}

export interface GuideIndex {
  ready: boolean;
  locale: GuideLocale;
  sections: GuideSection[];
  articles: GuideArticleItem[];
}

export interface GuideSearchHit {
  slug: string;
  title: string;
  summary: string;
  section_id: string;
}

export const guideKeys = {
  all: ["guide"] as const,
  index: (locale: string) => ["guide", "index", locale] as const,
  article: (slug: string, locale: string) => ["guide", "article", slug, locale] as const,
  search: (q: string, locale: string) => ["guide", "search", locale, q] as const,
  admin: ["guide-admin"] as const,
  adminOverview: () => ["guide-admin", "overview"] as const,
  adminArticle: (id: string) => ["guide-admin", "article", id] as const,
  adminVersions: (id: string) => ["guide-admin", "versions", id] as const,
  adminVersion: (id: string, vid: string) => ["guide-admin", "version", id, vid] as const,
};

export async function getGuideIndex(locale: GuideLocale): Promise<GuideIndex> {
  const { data } = await apiClient.get<GuideIndex>("/help-center/index", { params: { locale } });
  return data;
}

export async function getGuideArticle(slug: string, locale: GuideLocale): Promise<GuideArticle> {
  const { data } = await apiClient.get<GuideArticle>(`/help-center/articles/${encodeURIComponent(slug)}`, { params: { locale } });
  return data;
}

export async function searchGuide(q: string, locale: GuideLocale): Promise<GuideSearchHit[]> {
  const { data } = await apiClient.get<GuideSearchHit[]>("/help-center/search", { params: { q, locale } });
  return data;
}

export async function sendGuideFeedback(slug: string, helpful: boolean, locale: GuideLocale): Promise<{ helpful: boolean }> {
  const { data } = await apiClient.post<{ helpful: boolean }>(`/help-center/articles/${encodeURIComponent(slug)}/feedback`, { helpful, locale });
  return data;
}

// ── Root editor ────────────────────────────────────────────────────────────

export interface GuideText {
  title: string;
  summary: string;
  body_html: string;
}
export type GuideTranslations = Record<GuideLocale, GuideText>;

export interface AdminGuideSection {
  id: string;
  key: string;
  icon: string;
  sort_order: number;
  titles: Record<GuideLocale, string>;
  article_count: number;
}

export interface AdminGuideArticleRow {
  id: string;
  slug: string;
  section_id: string;
  sort_order: number;
  is_quick: boolean;
  quick_order: number;
  titles: Record<GuideLocale, string>;
  published: boolean;
  unpublished_changes: boolean;
  version_number: number;
  updated_at: string;
  helpful_yes: number;
  helpful_no: number;
}

export interface AdminGuideArticle {
  id: string;
  slug: string;
  section_id: string;
  sort_order: number;
  is_quick: boolean;
  quick_order: number;
  route_patterns: string[];
  requires: string[];
  cover_image_url: string | null;
  translations: GuideTranslations;
  version_id: string;
  version_number: number;
  published_version_number: number | null;
  published_at: string | null;
  updated_at: string;
}

export interface AdminGuideVersion {
  id: string;
  version_number: number;
  created_at: string;
  created_by_name: string | null;
  note: string | null;
  is_current: boolean;
  is_published: boolean;
  titles: Record<GuideLocale, string>;
}

export interface AdminGuideVersionDetail {
  id: string;
  version_number: number;
  translations: GuideTranslations;
  cover_image_url: string | null;
  created_at: string;
}

export interface GuideArticleSave {
  slug: string;
  section_id: string;
  is_quick?: boolean;
  route_patterns?: string[];
  requires?: string[];
  translations: GuideTranslations;
  cover_image_url?: string | null;
  note?: string;
  publish?: boolean;
}

export interface GuideSectionSave {
  key: string;
  icon?: string;
  titles: Record<GuideLocale, string>;
}

export async function getGuideAdminOverview(): Promise<{ sections: AdminGuideSection[]; articles: AdminGuideArticleRow[] }> {
  const { data } = await apiClient.get("/root-help-center/overview");
  return data;
}

export async function getGuideAdminArticle(id: string): Promise<AdminGuideArticle> {
  const { data } = await apiClient.get<AdminGuideArticle>(`/root-help-center/articles/${id}`);
  return data;
}

export async function createGuideArticle(body: GuideArticleSave): Promise<AdminGuideArticle> {
  const { data } = await apiClient.post<AdminGuideArticle>("/root-help-center/articles", body);
  return data;
}

export async function updateGuideArticle(id: string, body: GuideArticleSave): Promise<AdminGuideArticle> {
  const { data } = await apiClient.put<AdminGuideArticle>(`/root-help-center/articles/${id}`, body);
  return data;
}

export async function publishGuideArticle(id: string): Promise<AdminGuideArticle> {
  const { data } = await apiClient.post<AdminGuideArticle>(`/root-help-center/articles/${id}/publish`);
  return data;
}

export async function unpublishGuideArticle(id: string): Promise<AdminGuideArticle> {
  const { data } = await apiClient.post<AdminGuideArticle>(`/root-help-center/articles/${id}/unpublish`);
  return data;
}

export async function deleteGuideArticle(id: string): Promise<void> {
  await apiClient.delete(`/root-help-center/articles/${id}`);
}

export async function reorderGuideArticles(sectionId: string, ids: string[]): Promise<void> {
  await apiClient.put("/root-help-center/articles/order", { section_id: sectionId, ids });
}

export async function setGuideQuickTopics(ids: string[]): Promise<void> {
  await apiClient.put("/root-help-center/quick-topics", { ids });
}

export async function getGuideVersions(id: string): Promise<AdminGuideVersion[]> {
  const { data } = await apiClient.get<AdminGuideVersion[]>(`/root-help-center/articles/${id}/versions`);
  return data;
}

export async function getGuideVersion(id: string, versionId: string): Promise<AdminGuideVersionDetail> {
  const { data } = await apiClient.get<AdminGuideVersionDetail>(`/root-help-center/articles/${id}/versions/${versionId}`);
  return data;
}

export async function restoreGuideVersion(id: string, versionId: string): Promise<AdminGuideArticle> {
  const { data } = await apiClient.post<AdminGuideArticle>(`/root-help-center/articles/${id}/versions/${versionId}/restore`);
  return data;
}

export async function createGuideSection(body: GuideSectionSave): Promise<AdminGuideSection> {
  const { data } = await apiClient.post<AdminGuideSection>("/root-help-center/sections", body);
  return data;
}

export async function updateGuideSection(id: string, body: Partial<GuideSectionSave>): Promise<AdminGuideSection> {
  const { data } = await apiClient.patch<AdminGuideSection>(`/root-help-center/sections/${id}`, body);
  return data;
}

export async function deleteGuideSection(id: string): Promise<void> {
  await apiClient.delete(`/root-help-center/sections/${id}`);
}

export async function reorderGuideSections(ids: string[]): Promise<void> {
  await apiClient.put("/root-help-center/sections/order", { ids });
}

export async function uploadGuideImage(file: Blob, name = "image"): Promise<{ url: string }> {
  const form = new FormData();
  form.append("file", file, name);
  const { data } = await apiClient.post<{ url: string }>("/root-help-center/images", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function translateGuideText(
  source: GuideLocale,
  targets: GuideLocale[],
  text: GuideText,
): Promise<{ results: Partial<GuideTranslations>; failed: GuideLocale[] }> {
  const { data } = await apiClient.post("/root-help-center/translate", {
    source_locale: source,
    targets,
    ...text,
  }, { timeout: 180_000 });
  return data;
}

/** Same rule as the server: which languages still miss a title, summary or text. */
export function emptyGuideLocales(t: Partial<Record<GuideLocale, Partial<GuideText>>>): GuideLocale[] {
  return GUIDE_LOCALES.filter((l) => {
    const x = t[l];
    if (!x) return true;
    const body = x.body_html ?? "";
    const text = body.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
    return !(x.title ?? "").trim() || !(x.summary ?? "").trim() || (!text && !/<img\b/i.test(body));
  });
}
