import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { ArrowRight, Loader2 } from "lucide-react";
import { useDocumentMeta } from "~/lib/hooks/use-document-meta";
import { useSearchShortcut } from "~/lib/hooks/useSearchShortcut";
import { GuidePageShell } from "~/components/help-center/guide-page-shell";
import { SearchField, SearchResults } from "~/components/help-center/guide-panel";
import { ContactCard } from "~/components/help-center/contact-card";
import { guideIcon } from "~/components/help-center/icons";
import { useGuideIndex } from "~/components/help-center/use-guide";

export function meta() {
  return [{ title: "Guide - Repraesent" }];
}

/** /guide — search first, quick topics, then every topic by section. */
export default function GuideIndexPage() {
  const { t } = useTranslation();
  useDocumentMeta({ titleKey: "guide.metaTitle", titleSuffix: " - Repraesent" });
  const navigate = useNavigate();
  const idx = useGuideIndex();
  const [query, setQuery] = useState("");
  const { ref, withHint } = useSearchShortcut();
  const searching = query.trim().length >= 2;

  return (
    <GuidePageShell>
      <header className="max-w-[720px]">
        <h1 className="title-display text-[34px] font-semibold leading-[1.05] sm:text-[44px]">
          {t("guide.pageTitle", "How to use re:praesent")}
        </h1>
        <p className="mt-3 text-[16px] leading-relaxed text-muted-foreground">
          {t("guide.pageSubtitle", "Short how-tos for every part of the app, with pictures. Search for what you want to do.")}
        </p>
        <div className="mt-6">
          <SearchField
            value={query}
            onChange={setQuery}
            inputRef={ref}
            large
            placeholder={withHint(t("guide.searchPlaceholder", "What do you want to do?"))}
          />
        </div>
      </header>

      {searching ? (
        <section className="mt-6 max-w-[720px]">
          <SearchResults query={query} onOpen={(slug) => navigate(`/guide/${slug}`)} large />
        </section>
      ) : idx.isLoading ? (
        <div className="flex justify-center py-20 text-muted-foreground">
          <Loader2 className="size-6 animate-spin motion-reduce:animate-none" aria-label={t("common.loading", "Loading")} />
        </div>
      ) : idx.visible.length === 0 ? (
        <p className="mt-10 text-[15px] text-muted-foreground">{t("guide.empty", "The guide is being written. Come back soon.")}</p>
      ) : (
        <>
          {idx.quick.length ? (
            <section className="mt-10">
              <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{t("guide.quick", "Quick topics")}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {idx.quick.slice(0, 6).map((a) => (
                  <li key={a.id}>
                    <Link
                      to={`/guide/${a.slug}`}
                      className="press group flex h-full flex-col rounded-2xl border border-border bg-card p-4 transition-colors hover:border-foreground/30"
                    >
                      <span className="title-display text-[18px] font-semibold leading-tight">{a.title}</span>
                      <span className="mt-1.5 flex-1 text-[13.5px] leading-snug text-muted-foreground line-clamp-3">{a.summary}</span>
                      <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-foreground">
                        {t("guide.read", "Read")}
                        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="mt-10">
            <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{t("guide.allTopics", "All topics")}</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {idx.sections.map((s) => {
                const Icon = guideIcon(s.icon);
                return (
                  <section key={s.id} className="rounded-2xl border border-border bg-card p-4">
                    <h3 className="flex items-center gap-2.5 text-[16px] font-semibold">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-background">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      {s.title}
                    </h3>
                    <ul className="mt-2">
                      {s.articles.map((a) => (
                        <li key={a.id}>
                          <Link to={`/guide/${a.slug}`} className="flex min-h-10 items-center rounded-lg px-2 py-1.5 text-[14px] leading-snug text-foreground hover:bg-muted">
                            {a.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          </section>

          <div className="mt-10 max-w-[720px]">
            <ContactCard />
          </div>
        </>
      )}
    </GuidePageShell>
  );
}
