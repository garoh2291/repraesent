import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuthContext } from "~/providers/auth-provider";
import { normalizeLocale } from "~/i18n/locales";
import {
  getGuideArticle,
  getGuideIndex,
  guideKeys,
  searchGuide,
  type GuideArticleItem,
  type GuideLocale,
  type GuideSection,
} from "~/lib/api/help-center";

export function useGuideLocale(): GuideLocale {
  const { i18n } = useTranslation();
  return normalizeLocale(i18n.language) as GuideLocale;
}

/** `/forms`, `/forms/*` (one or more segments after), `/pipeline/:id` (one segment). Same rule as the API. */
export function routeMatches(pattern: string, path: string): boolean {
  const clean = (s: string) => s.replace(/\/+$/, "") || "/";
  const p = clean(pattern).split("/");
  const a = clean(path.split("?")[0]).split("/");
  for (let i = 0; i < p.length; i++) {
    if (p[i] === "*") return a.length > i;
    if (a[i] === undefined) return false;
    if (p[i].startsWith(":")) continue;
    if (p[i].toLowerCase() !== a[i].toLowerCase()) return false;
  }
  return p.length === a.length;
}

/** What this workspace has, for an article's "requires". Unknown things count as present. */
function useCapabilities(): Record<string, boolean> {
  const { currentWorkspace } = useAuthContext();
  return useMemo(
    () => ({
      website: currentWorkspace?.has_wordpress_site !== false,
      analytics: currentWorkspace?.has_plausible_analytics === true,
      agency: currentWorkspace?.agency?.status === "active",
      stripe: true,
      ai: true,
    }),
    [currentWorkspace?.has_wordpress_site, currentWorkspace?.has_plausible_analytics, currentWorkspace?.agency?.status],
  );
}

export interface GuideSectionWithArticles extends GuideSection {
  articles: GuideArticleItem[];
}

/**
 * Who gets the guide: a business workspace. Brand dashboards (doorboost_brand)
 * have none of the screens the articles describe, and no workspace = no API.
 */
export function useGuideAvailable(): boolean {
  const { currentWorkspace } = useAuthContext();
  return !!currentWorkspace && currentWorkspace.type !== "doorboost_brand";
}

export function useGuideIndex() {
  const locale = useGuideLocale();
  const caps = useCapabilities();
  const available = useGuideAvailable();
  const q = useQuery({
    queryKey: guideKeys.index(locale),
    queryFn: () => getGuideIndex(locale),
    enabled: available,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
  const derived = useMemo(() => {
    const visible = (q.data?.articles ?? []).filter((a) => a.requires.every((r) => caps[r] !== false));
    const sections: GuideSectionWithArticles[] = (q.data?.sections ?? [])
      .map((s) => ({ ...s, articles: visible.filter((a) => a.section_id === s.id) }))
      .filter((s) => s.articles.length > 0);
    const quick = visible.filter((a) => a.is_quick).sort((a, b) => a.quick_order - b.quick_order);
    const bySlug = new Map(visible.map((a) => [a.slug, a]));
    // Reading order: sections in order, articles in order inside each.
    const ordered = sections.flatMap((s) => s.articles);
    return { visible, sections, quick, bySlug, ordered };
  }, [q.data, caps]);
  return { ...q, locale, ready: q.data?.ready !== false, ...derived };
}

/** Articles about this page, most specific pattern first. */
export function useArticlesForPath(pathname: string, articles: GuideArticleItem[]): GuideArticleItem[] {
  return useMemo(() => {
    const scored: { a: GuideArticleItem; s: number }[] = [];
    for (const a of articles) {
      let best = -1;
      for (const p of a.route_patterns) {
        if (routeMatches(p, pathname)) best = Math.max(best, p.length - (p.includes("*") ? 5 : 0));
      }
      if (best >= 0) scored.push({ a, s: best });
    }
    return scored.sort((x, y) => y.s - x.s).slice(0, 4).map((x) => x.a);
  }, [articles, pathname]);
}

export function useGuideArticle(slug: string | null) {
  const locale = useGuideLocale();
  return useQuery({
    queryKey: guideKeys.article(slug ?? "", locale),
    queryFn: () => getGuideArticle(slug!, locale),
    enabled: !!slug,
    staleTime: 5 * 60_000,
    retry: (count, err) => count < 1 && (err as { response?: { status?: number } })?.response?.status !== 404,
  });
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export function useGuideSearch(query: string) {
  const locale = useGuideLocale();
  const q = useDebounced(query.trim(), 180);
  const caps = useCapabilities();
  const { bySlug } = useGuideIndex();
  const res = useQuery({
    queryKey: guideKeys.search(q, locale),
    queryFn: () => searchGuide(q, locale),
    enabled: q.length >= 2,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  // Hide hits this workspace can't use (same rule as the lists).
  const hits = (res.data ?? []).filter((h) => {
    const a = bySlug.get(h.slug);
    return a ? a.requires.every((r) => caps[r] !== false) : false;
  });
  return { hits, searching: q.length >= 2, pending: res.isFetching, settled: q === query.trim() };
}
