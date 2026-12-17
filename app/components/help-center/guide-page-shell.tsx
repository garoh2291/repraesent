import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router";
import { BookOpen } from "lucide-react";
import { cn } from "~/lib/utils";
import { guideIcon } from "./icons";
import { useGuideIndex } from "./use-guide";

/**
 * The full guide: topics on the left (desktop), the page in a readable
 * column. Phones get the column only; the index page is the table of contents.
 */
export function GuidePageShell({ children, activeSlug }: { children: ReactNode; activeSlug?: string }) {
  const { t } = useTranslation();
  const idx = useGuideIndex();
  return (
    <div className="app-fade-in mx-auto flex w-full max-w-[1180px] gap-10 px-4 pb-16 pt-5 sm:px-6 lg:px-8 lg:pt-8">
      <nav aria-label={t("guide.allTopics", "All topics")} className="sticky top-6 hidden max-h-[calc(100dvh-3rem)] w-[248px] shrink-0 self-start overflow-y-auto pb-6 pr-2 lg:block">
        <Link to="/guide" className="mb-4 flex items-center gap-2 rounded-lg px-2 py-1.5 text-[15px] font-semibold hover:bg-muted">
          <BookOpen className="size-4" aria-hidden />
          {t("guide.title", "Guide")}
        </Link>
        {idx.sections.map((s) => {
          const Icon = guideIcon(s.icon);
          return (
            <div key={s.id} className="mb-4">
              <p className="mb-1 flex items-center gap-2 px-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                <Icon className="size-3.5" aria-hidden />
                {s.title}
              </p>
              <ul>
                {s.articles.map((a) => (
                  <li key={a.id}>
                    <NavLink
                      to={`/guide/${a.slug}`}
                      className={cn(
                        "block rounded-lg border-l-2 px-2.5 py-1.5 text-[13.5px] leading-snug transition-colors",
                        a.slug === activeSlug
                          ? "border-foreground bg-card font-medium text-foreground"
                          : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {a.title}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
