import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { useDocumentMeta } from "~/lib/hooks/use-document-meta";
import { GuidePageShell } from "~/components/help-center/guide-page-shell";
import { ArticleBody } from "~/components/help-center/article-body";
import { ArticleFeedback } from "~/components/help-center/article-feedback";
import { ContactCard } from "~/components/help-center/contact-card";
import { formatGuideDate } from "~/components/help-center/format";
import { useGuideArticle, useGuideIndex } from "~/components/help-center/use-guide";

export function meta() {
  return [{ title: "Guide - Repraesent" }];
}

/** /guide/:slug — one article, readable column, next/previous in reading order. */
export default function GuideArticlePage() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const q = useGuideArticle(slug);
  const idx = useGuideIndex();
  const a = q.data;
  const titleVars = useMemo(() => ({ title: a?.title ?? t("guide.title", "Guide") }), [a?.title, t]);
  useDocumentMeta({ titleKey: "guide.articleMetaTitle", titleVars, titleSuffix: " - Repraesent" });

  const pos = idx.ordered.findIndex((x) => x.slug === slug);
  const prev = pos > 0 ? idx.ordered[pos - 1] : undefined;
  const next = pos >= 0 ? idx.ordered[pos + 1] : undefined;
  const section = a ? idx.sections.find((s) => s.id === a.section_id) : undefined;

  return (
    <GuidePageShell activeSlug={slug}>
      <div className="max-w-[720px]">
        <Link
          to="/guide"
          className="press -ml-2 inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-[13.5px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {section ? section.title : t("guide.title", "Guide")}
        </Link>

        {q.isLoading ? (
          <div className="flex justify-center py-24 text-muted-foreground">
            <Loader2 className="size-6 animate-spin motion-reduce:animate-none" aria-label={t("common.loading", "Loading")} />
          </div>
        ) : !a ? (
          <div className="py-16">
            <h1 className="title-display text-[28px] font-semibold">{t("guide.notFound", "This article was moved or taken down.")}</h1>
            <Link to="/guide" className="mt-4 inline-flex h-10 items-center rounded-xl bg-foreground px-4 text-[14px] font-medium text-background">
              {t("guide.backToGuide", "Back to the guide")}
            </Link>
          </div>
        ) : (
          <article className="mt-3">
            <h1 className="title-display text-[32px] font-semibold leading-[1.08] text-balance sm:text-[40px]">{a.title}</h1>
            <p className="mt-3 text-[17px] leading-relaxed text-muted-foreground">{a.summary}</p>
            <p className="mt-3 text-[12.5px] text-muted-foreground/80">
              {t("guide.updated", "Updated {{date}}", { date: formatGuideDate(a.updated_at, i18n.language) })}
            </p>
            {a.cover_image_url ? (
              <img src={a.cover_image_url} alt="" className="mt-6 aspect-video w-full rounded-2xl border border-border object-cover" />
            ) : null}
            <ArticleBody html={a.body_html} onArticle={(s) => navigate(`/guide/${s}`)} className="mt-7" />

            <div className="mt-10 space-y-4">
              <ArticleFeedback slug={a.slug} locale={a.locale} initial={a.my_feedback} />
              {prev || next ? (
                <nav className="grid gap-3 sm:grid-cols-2" aria-label={t("guide.moreTopics", "More topics")}>
                  {prev ? (
                    <Link to={`/guide/${prev.slug}`} className="press rounded-xl border border-border bg-card px-4 py-3 hover:border-foreground/30">
                      <span className="flex items-center gap-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                        <ArrowLeft className="size-3.5" aria-hidden />
                        {t("guide.previous", "Previous")}
                      </span>
                      <span className="mt-1 block text-[14.5px] font-medium leading-snug">{prev.title}</span>
                    </Link>
                  ) : (
                    <span className="hidden sm:block" />
                  )}
                  {next ? (
                    <Link to={`/guide/${next.slug}`} className="press rounded-xl border border-border bg-card px-4 py-3 text-right hover:border-foreground/30">
                      <span className="flex items-center justify-end gap-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                        {t("guide.next", "Next")}
                        <ArrowRight className="size-3.5" aria-hidden />
                      </span>
                      <span className="mt-1 block text-[14.5px] font-medium leading-snug">{next.title}</span>
                    </Link>
                  ) : null}
                </nav>
              ) : null}
              <ContactCard />
            </div>
          </article>
        )}
      </div>
    </GuidePageShell>
  );
}
