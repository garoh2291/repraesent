import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Drawer } from "vaul";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  LifeBuoy,
  Loader2,
  Maximize2,
  MessageSquareText,
  Search,
  X,
} from "lucide-react";
import { cn } from "~/lib/utils";
import { EASE_DRAWER } from "~/lib/motion";

/** Below the desktop sidebar breakpoint (lg, 1024px) the guide is a sheet; above it, a dock. */
function useSheetLayout(): boolean {
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setSheet(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return sheet;
}
import { useHelp, useHelpAvailable } from "~/components/support/help-provider";
import { MarkerCount } from "~/components/notebook/stat";
import { formatGuideDate } from "./format";
import { ArticleBody } from "./article-body";
import { ArticleFeedback } from "./article-feedback";
import { guideIcon } from "./icons";
import {
  useArticlesForPath,
  useGuideAvailable,
  useGuideArticle,
  useGuideIndex,
  useGuideSearch,
} from "./use-guide";
import type { GuideArticleItem } from "~/lib/api/help-center";

// ── Context ────────────────────────────────────────────────────────────────

interface GuideApi {
  open: boolean;
  /** Open the panel, on an article when given. */
  openGuide: (slug?: string) => void;
  closeGuide: () => void;
  toggleGuide: () => void;
  slug: string | null;
  setSlug: (slug: string | null) => void;
}

const GuideContext = createContext<GuideApi | null>(null);

export function useGuide(): GuideApi {
  const ctx = useContext(GuideContext);
  if (ctx) return ctx;
  return { open: false, openGuide: () => {}, closeGuide: () => {}, toggleGuide: () => {}, slug: null, setSlug: () => {} };
}

function isTyping(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el as HTMLElement).isContentEditable;
}

/**
 * The "?" panel (HELP_CENTER_PLAN.md). Desktop: a dock on the right that does
 * not block the page — read "how to add a form" while adding the form. Phone:
 * a sheet from the bottom. `?` on the keyboard opens/closes it.
 */
export function GuideProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState<string | null>(null);
  const isPhone = useSheetLayout();
  const { pathname } = useLocation();
  const available = useGuideAvailable();
  const availableRef = useRef(available);
  availableRef.current = available;

  const openGuide = useCallback((s?: string) => {
    setSlug(s ?? null);
    setOpen(true);
  }, []);
  const closeGuide = useCallback(() => setOpen(false), []);
  const toggleGuide = useCallback(() => setOpen((o) => !o), []);

  // The full guide page is the panel's big brother: no panel on top of it.
  useEffect(() => {
    if (pathname.startsWith("/guide")) setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isQuestion = e.key === "?" || (e.key === "/" && e.shiftKey);
      if (!isQuestion || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!availableRef.current) return;
      if (isTyping(document.activeElement)) return;
      if (window.location.pathname.startsWith("/guide")) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const api = useMemo<GuideApi>(
    () => ({ open, openGuide, closeGuide, toggleGuide, slug, setSlug }),
    [open, openGuide, closeGuide, toggleGuide, slug],
  );

  return (
    <GuideContext.Provider value={api}>
      {children}
      {isPhone && available ? <GuideSheet /> : null}
    </GuideContext.Provider>
  );
}

// ── Desktop dock ───────────────────────────────────────────────────────────

/** Rendered by the dashboard layout as the shell's last column (desktop only). */
export function GuideDock() {
  const { open, closeGuide } = useGuide();
  const isPhone = useSheetLayout();
  const reduce = useReducedMotion();
  const available = useGuideAvailable();
  if (isPhone || !available) return null;
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.aside
          key="guide-dock"
          aria-label="Guide"
          initial={reduce ? { opacity: 0 } : { width: 0, opacity: 0 }}
          animate={reduce ? { opacity: 1 } : { width: 400, opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { width: 0, opacity: 0 }}
          transition={{ duration: 0.28, ease: EASE_DRAWER }}
          className="h-dvh shrink-0 overflow-hidden border-l border-border bg-card"
        >
          <div className="flex h-full w-[400px] flex-col">
            <GuideBrowser mode="dock" onClose={closeGuide} />
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}

// ── Phone sheet ────────────────────────────────────────────────────────────

function GuideSheet() {
  const { open, closeGuide } = useGuide();
  const { pathname } = useLocation();
  // Following a link in an article to an app page puts the sheet away.
  const first = useRef(pathname);
  useEffect(() => {
    if (pathname !== first.current) {
      first.current = pathname;
      closeGuide();
    }
  }, [pathname, closeGuide]);
  return (
    <Drawer.Root open={open} onOpenChange={(o) => !o && closeGuide()} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[#141516]/40" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 flex h-[92dvh] w-full flex-col rounded-t-2xl border-t border-border bg-card outline-none">
          <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-foreground/15" aria-hidden />
          <Drawer.Title className="sr-only">Guide</Drawer.Title>
          <Drawer.Description className="sr-only">How to use re:praesent</Drawer.Description>
          <GuideBrowser mode="sheet" onClose={closeGuide} />
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

// ── Shared content ─────────────────────────────────────────────────────────

function GuideBrowser({ mode, onClose }: { mode: "dock" | "sheet"; onClose: () => void }) {
  const { t } = useTranslation();
  const { slug, setSlug } = useGuide();
  const [query, setQuery] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // A new article starts at the top.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [slug]);

  // Desktop: the cursor waits in the search field. Phones: no surprise keyboard.
  useEffect(() => {
    if (mode === "dock" && !slug) searchRef.current?.focus({ preventScroll: true });
  }, [mode, slug]);

  const openArticle = (s: string) => {
    setQuery("");
    setSlug(s);
  };

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border pl-2 pr-1.5">
        {slug ? (
          <button
            type="button"
            onClick={() => setSlug(null)}
            className="press flex h-11 items-center gap-1.5 rounded-xl px-2.5 text-[14px] font-medium text-foreground hover:bg-muted"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t("guide.back", "All topics")}
          </button>
        ) : (
          <div className="flex items-center gap-2 px-2.5">
            <BookOpen className="size-[18px]" aria-hidden />
            <span className="title-display text-[19px] font-semibold">{t("guide.title", "Guide")}</span>
          </div>
        )}
        <div className="ml-auto flex items-center">
          <Link
            to={slug ? `/guide/${slug}` : "/guide"}
            onClick={onClose}
            className="press flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={t("guide.openFull", "Open the full guide")}
            title={t("guide.openFull", "Open the full guide")}
          >
            <Maximize2 className="size-4" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="press flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={t("common.close", "Close")}
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
      </header>

      {!slug ? (
        <div className="shrink-0 px-4 pb-2 pt-3">
          <SearchField value={query} onChange={setQuery} inputRef={searchRef} />
        </div>
      ) : null}

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {slug ? (
          <PanelArticle slug={slug} onArticle={openArticle} onLeave={mode === "sheet" ? onClose : undefined} />
        ) : query.trim().length >= 2 ? (
          <SearchResults query={query} onOpen={openArticle} />
        ) : (
          <PanelHome onOpen={openArticle} />
        )}
      </div>

      <ContactFooter onBeforeOpen={mode === "sheet" ? onClose : undefined} />
    </>
  );
}

export function SearchField({
  value,
  onChange,
  inputRef,
  large,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  inputRef?: React.Ref<HTMLInputElement>;
  large?: boolean;
  placeholder?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="relative">
      <Search
        className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground", large ? "left-4 size-5" : "left-3 size-4")}
        aria-hidden
      />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.stopPropagation();
            onChange("");
          }
        }}
        placeholder={placeholder ?? t("guide.searchPlaceholder", "What do you want to do?")}
        aria-label={t("guide.search", "Search the guide")}
        enterKeyHint="search"
        className={cn(
          "w-full rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground/80 focus:border-foreground/40 focus:outline-none focus:ring-2 focus:ring-foreground/10 [&::-webkit-search-cancel-button]:hidden",
          large ? "h-14 pl-12 pr-4 text-[17px]" : "h-11 pl-9 pr-3 text-[16px] lg:text-[14.5px]",
        )}
      />
    </div>
  );
}

function PanelHome({ onOpen }: { onOpen: (slug: string) => void }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const idx = useGuideIndex();
  const here = useArticlesForPath(pathname, idx.visible);
  const quick = idx.quick.filter((a) => !here.some((h) => h.id === a.id)).slice(0, 6);
  const [openSection, setOpenSection] = useState<string | null>(null);

  if (idx.isLoading) {
    return (
      <div className="flex justify-center py-16 text-muted-foreground">
        <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-label={t("common.loading", "Loading")} />
      </div>
    );
  }
  if (!idx.ready || idx.visible.length === 0) {
    return (
      <p className="px-5 py-10 text-[14px] text-muted-foreground">
        {t("guide.empty", "The guide is being written. Come back soon.")}
      </p>
    );
  }

  return (
    <div className="space-y-6 px-4 pb-6 pt-3">
      {here.length ? (
        <section>
          <Eyebrow>{t("guide.onThisPage", "About this page")}</Eyebrow>
          <ul className="space-y-2">
            {here.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onOpen(a.slug)}
                  className="press group w-full rounded-xl border border-border bg-background px-3.5 py-3 text-left transition-colors hover:border-foreground/30"
                >
                  <span className="block text-[14.5px] font-semibold leading-snug text-foreground">{a.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground line-clamp-2">{a.summary}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {quick.length ? (
        <section>
          <Eyebrow>{t("guide.quick", "Quick topics")}</Eyebrow>
          <ul className="-mx-1">
            {quick.map((a) => (
              <ArticleRow key={a.id} article={a} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <Eyebrow>{t("guide.allTopics", "All topics")}</Eyebrow>
        <ul className="divide-y divide-border rounded-xl border border-border bg-background">
          {idx.sections.map((s) => {
            const Icon = guideIcon(s.icon);
            const expanded = openSection === s.id;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenSection(expanded ? null : s.id)}
                  className="flex min-h-12 w-full items-center gap-3 px-3.5 text-left hover:bg-muted/60"
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="flex-1 text-[14.5px] font-medium">{s.title}</span>
                  <span className="num text-[12.5px] text-muted-foreground">{s.articles.length}</span>
                  <ChevronDown className={cn("size-4 text-muted-foreground transition-transform motion-reduce:transition-none", expanded && "rotate-180")} aria-hidden />
                </button>
                {expanded ? (
                  <ul className="px-1.5 pb-2">
                    {s.articles.map((a) => (
                      <ArticleRow key={a.id} article={a} onOpen={onOpen} />
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function ArticleRow({ article, onOpen }: { article: GuideArticleItem; onOpen: (slug: string) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(article.slug)}
        className="group flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[14px] text-foreground hover:bg-muted"
      >
        <span className="flex-1 leading-snug">{article.title}</span>
        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />
      </button>
    </li>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <h3 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{children}</h3>;
}

export function SearchResults({ query, onOpen, large }: { query: string; onOpen: (slug: string) => void; large?: boolean }) {
  const { t } = useTranslation();
  const { hits, pending, settled } = useGuideSearch(query);
  const help = useHelp();
  const { available } = useHelpAvailable();
  if (!hits.length && (pending || !settled)) {
    return (
      <div className="flex justify-center py-10 text-muted-foreground">
        <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-label={t("common.loading", "Loading")} />
      </div>
    );
  }
  if (!hits.length) {
    return (
      <div className={cn("px-5 py-8", large && "px-0")}>
        <p className="text-[14.5px] text-foreground">{t("guide.noResults", "Nothing found for “{{q}}”.", { q: query.trim() })}</p>
        <p className="mt-1 text-[13.5px] text-muted-foreground">
          {t("guide.noResultsHint", "Try a shorter word, like “form” or “invoice”.")}
          {available ? (
            <>
              {" "}
              <button type="button" onClick={() => help.openNew()} className="font-medium text-foreground underline underline-offset-[3px] decoration-foreground/30">
                {t("guide.contact.write", "Write to us")}
              </button>
            </>
          ) : null}
        </p>
      </div>
    );
  }
  return (
    <ul className={cn("space-y-1 px-2 py-2", large && "px-0")} aria-live="polite">
      {hits.map((h) => (
        <li key={h.slug}>
          <button
            type="button"
            onClick={() => onOpen(h.slug)}
            className={cn("w-full rounded-xl px-3 py-2.5 text-left hover:bg-muted", large && "border border-border bg-card px-4 py-3.5 hover:border-foreground/30 hover:bg-card")}
          >
            <span className={cn("block font-semibold leading-snug", large ? "text-[16px]" : "text-[14.5px]")}>{h.title}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground line-clamp-2">{h.summary}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function PanelArticle({ slug, onArticle, onLeave }: { slug: string; onArticle: (slug: string) => void; onLeave?: () => void }) {
  const { t, i18n } = useTranslation();
  const q = useGuideArticle(slug);
  const idx = useGuideIndex();
  if (q.isLoading) {
    return (
      <div className="flex justify-center py-16 text-muted-foreground">
        <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-label={t("common.loading", "Loading")} />
      </div>
    );
  }
  if (!q.data) {
    return <p className="px-5 py-10 text-[14px] text-muted-foreground">{t("guide.notFound", "This article was moved or taken down.")}</p>;
  }
  const a = q.data;
  const pos = idx.ordered.findIndex((x) => x.slug === a.slug);
  const next = pos >= 0 ? idx.ordered[pos + 1] : undefined;
  const nextInSection = next && next.section_id === a.section_id ? next : undefined;
  return (
    <article className="px-5 pb-8 pt-5">
      <h1 className="title-display text-[24px] font-semibold leading-[1.12] text-balance">{a.title}</h1>
      <p className="mt-2 text-[14.5px] leading-snug text-muted-foreground">{a.summary}</p>
      <p className="mt-2 text-[12px] text-muted-foreground/80">{t("guide.updated", "Updated {{date}}", { date: formatGuideDate(a.updated_at, i18n.language) })}</p>
      {a.cover_image_url ? (
        <img src={a.cover_image_url} alt="" className="mt-4 aspect-video w-full rounded-xl border border-border object-cover" />
      ) : null}
      <ArticleBody html={a.body_html} onArticle={onArticle} onLeave={onLeave} compact className="mt-5" />
      <div className="mt-7">
        <ArticleFeedback slug={a.slug} locale={a.locale} initial={a.my_feedback} onContact={onLeave} />
      </div>
      {nextInSection ? (
        <button
          type="button"
          onClick={() => onArticle(nextInSection.slug)}
          className="press mt-4 flex w-full items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 text-left hover:border-foreground/30"
        >
          <span className="flex-1">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{t("guide.next", "Next")}</span>
            <span className="mt-0.5 block text-[14.5px] font-medium">{nextInSection.title}</span>
          </span>
          <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
        </button>
      ) : null}
    </article>
  );
}

function ContactFooter({ onBeforeOpen }: { onBeforeOpen?: () => void }) {
  const { t } = useTranslation();
  const help = useHelp();
  const { available, waiting } = useHelpAvailable();
  if (!available) return null;
  return (
    <footer className="shrink-0 border-t border-border bg-background/60 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
      <p className="text-[13px] text-muted-foreground">{t("guide.contact.stuck", "Still stuck? Write to us and we answer right here.")}</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => {
            onBeforeOpen?.();
            help.openNew();
          }}
          className="press inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-foreground px-3 text-[14px] font-medium text-background hover:bg-foreground/90"
        >
          <MessageSquareText className="size-4" aria-hidden />
          {t("guide.contact.write", "Write to us")}
        </button>
        <Link
          to="/help"
          onClick={onBeforeOpen}
          className="press inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-[14px] font-medium text-foreground hover:bg-muted"
        >
          <LifeBuoy className="size-4" aria-hidden />
          {t("guide.contact.messages", "Your messages")}
          {waiting > 0 ? <MarkerCount n={waiting} /> : null}
        </Link>
      </div>
    </footer>
  );
}
