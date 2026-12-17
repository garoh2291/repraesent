import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Eye,
  History,
  ImagePlus,
  Languages,
  Loader2,
  PenLine,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useAuthContext } from "~/providers/auth-provider";
import { useDocumentMeta } from "~/lib/hooks/use-document-meta";
import { extractErrorMessage } from "~/lib/api/axios-instance";
import {
  GUIDE_LOCALES,
  GUIDE_REQUIRES,
  createGuideArticle,
  deleteGuideArticle,
  emptyGuideLocales,
  getGuideAdminArticle,
  getGuideAdminOverview,
  getGuideVersion,
  getGuideVersions,
  guideKeys,
  publishGuideArticle,
  restoreGuideVersion,
  translateGuideText,
  unpublishGuideArticle,
  updateGuideArticle,
  uploadGuideImage,
  type AdminGuideArticle,
  type GuideArticleSave,
  type GuideLocale,
  type GuideTranslations,
} from "~/lib/api/help-center";
import { GuideEditor } from "~/components/help-center/editor/guide-editor";
import { ArticleBody } from "~/components/help-center/article-body";
import { TextDiff } from "~/components/help-center/admin/text-diff";
import { APP_PAGES } from "~/components/help-center/admin/app-pages";
import { formatGuideDate } from "~/components/help-center/format";
import { SearchSelect } from "~/components/notebook/search-select";
import { ImageCropModal } from "~/components/media/ImageCropModal";
import { UnsavedChangesGuard } from "~/components/forms/UnsavedChangesGuard";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { cn } from "~/lib/utils";

const LANG: Record<GuideLocale, string> = { en: "English", de: "Deutsch", fr: "Français", nl: "Nederlands" };
const EMPTY: GuideTranslations = {
  en: { title: "", summary: "", body_html: "" },
  de: { title: "", summary: "", body_html: "" },
  fr: { title: "", summary: "", body_html: "" },
  nl: { title: "", summary: "", body_html: "" },
};

interface FormState {
  slug: string;
  section_id: string;
  is_quick: boolean;
  route_patterns: string[];
  requires: string[];
  cover_image_url: string | null;
  translations: GuideTranslations;
}

function fromArticle(a: AdminGuideArticle): FormState {
  return {
    slug: a.slug,
    section_id: a.section_id,
    is_quick: a.is_quick,
    route_patterns: a.route_patterns,
    requires: a.requires,
    cover_image_url: a.cover_image_url,
    translations: a.translations,
  };
}

function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

type Tab = "write" | "preview" | "versions";

/** Root: write or change one guide article in all four languages. */
export default function GuideArticleEditorPage() {
  const { id = "new" } = useParams();
  const isNew = id === "new";
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { currentWorkspace } = useAuthContext();
  const allowed = currentWorkspace?.is_root === true && currentWorkspace.member_role === "admin";
  useDocumentMeta({ titleKey: "settings.guide.metaTitle", titleSuffix: " - Repraesent" });

  const overview = useQuery({ queryKey: guideKeys.adminOverview(), queryFn: getGuideAdminOverview, enabled: allowed });
  const article = useQuery({ queryKey: guideKeys.adminArticle(id), queryFn: () => getGuideAdminArticle(id), enabled: allowed && !isNew });

  const [form, setForm] = useState<FormState | null>(null);
  const [saved, setSaved] = useState<FormState | null>(null);
  const [lang, setLang] = useState<GuideLocale>(() => (["en", "de", "fr", "nl"].includes(i18n.language.slice(0, 2)) ? (i18n.language.slice(0, 2) as GuideLocale) : "de"));
  const [tab, setTab] = useState<Tab>("write");
  const [note, setNote] = useState("");
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [showErrors, setShowErrors] = useState(false);

  // Load once per article (and after a save/restore swaps the data).
  useEffect(() => {
    if (isNew && !form && overview.data) {
      const first: FormState = {
        slug: "",
        section_id: overview.data.sections[0]?.id ?? "",
        is_quick: false,
        route_patterns: [],
        requires: [],
        cover_image_url: null,
        translations: EMPTY,
      };
      setForm(first);
      setSaved(first);
    }
  }, [isNew, form, overview.data]);
  useEffect(() => {
    if (article.data) {
      const f = fromArticle(article.data);
      setForm(f);
      setSaved(f);
    }
  }, [article.data]);

  const dirty = useMemo(() => !!form && !!saved && JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);
  const empty = form ? emptyGuideLocales(form.translations) : [...GUIDE_LOCALES];

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: guideKeys.admin });
    void qc.invalidateQueries({ queryKey: guideKeys.all });
  };

  const save = useMutation({
    mutationFn: async (publish: boolean) => {
      const body: GuideArticleSave = { ...form!, note: note.trim() || undefined, publish };
      return isNew ? createGuideArticle(body) : updateGuideArticle(id, body);
    },
    onSuccess: (a, publish) => {
      const f = fromArticle(a);
      setForm(f);
      setSaved(f);
      setNote("");
      setShowErrors(false);
      qc.setQueryData(guideKeys.adminArticle(a.id), a);
      refresh();
      toast.success(publish ? t("guideAdmin.publishedToast", "Saved and published. Customers see it now.") : t("guideAdmin.savedToast", "Saved. Customers still see the published version."));
      if (isNew) navigate(`/settings/guide/${a.id}`, { replace: true });
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });
  const publish = useMutation({
    mutationFn: () => publishGuideArticle(id),
    onSuccess: (a) => {
      qc.setQueryData(guideKeys.adminArticle(a.id), a);
      refresh();
      toast.success(t("guideAdmin.publishedOnly", "Published. Customers see version {{n}} now.", { n: a.version_number }));
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });
  const unpublish = useMutation({
    mutationFn: () => unpublishGuideArticle(id),
    onSuccess: (a) => {
      qc.setQueryData(guideKeys.adminArticle(a.id), a);
      refresh();
      toast.success(t("guideAdmin.unpublishedToast", "Taken down. Customers no longer see this article."));
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: () => deleteGuideArticle(id),
    onSuccess: () => {
      refresh();
      setSaved(form);
      toast.success(t("guideAdmin.deletedToast", "Article deleted."));
      navigate("/settings/guide");
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });

  if (!currentWorkspace) return null;
  if (!allowed) return <Navigate to="/settings/profile" replace />;
  if (!form || (!isNew && article.isLoading)) {
    return (
      <div className="flex justify-center py-20 text-muted-foreground">
        <Loader2 className="size-6 animate-spin motion-reduce:animate-none" aria-label={t("common.loading", "Loading")} />
      </div>
    );
  }
  if (!isNew && article.isError) {
    return <p className="text-[14px] text-overdue">{extractErrorMessage(article.error)}</p>;
  }

  const a = article.data;
  const sections = overview.data?.sections ?? [];
  const cur = form.translations[lang];
  const setText = (patch: Partial<typeof cur>) =>
    setForm((f) => {
      if (!f) return f;
      const next = { ...f, translations: { ...f.translations, [lang]: { ...f.translations[lang], ...patch } } };
      if (!slugTouched && lang === "en" && patch.title !== undefined) next.slug = slugify(patch.title);
      return next;
    });
  const trySave = (pub: boolean) => {
    if (empty.length || !form.slug || !form.section_id) {
      setShowErrors(true);
      if (empty.length) setLang(empty.includes(lang) ? lang : empty[0]);
      return;
    }
    save.mutate(pub);
  };
  const busy = save.isPending || publish.isPending || unpublish.isPending;
  const hasUnpublished = !!a && a.published_version_number !== null && a.published_version_number !== a.version_number;

  return (
    <div className="guide-admin space-y-5 pb-28">
      <UnsavedChangesGuard when={dirty} titleKey="guideAdmin.leaveTitle" bodyKey="guideAdmin.leaveBody" />

      <div className="flex flex-wrap items-center gap-2">
        <Link to="/settings/guide" className="press -ml-2 inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-[13.5px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          {t("guideAdmin.back", "All articles")}
        </Link>
        <span className="ml-auto flex items-center gap-2 text-[12.5px] text-muted-foreground">
          {a ? (
            <>
              {t("guideAdmin.versionN", "Version {{n}}", { n: a.version_number })} ·{" "}
              {a.published_version_number === null
                ? t("guideAdmin.status.draft", "Draft")
                : t("guideAdmin.liveN", "customers see version {{n}}", { n: a.published_version_number })}
            </>
          ) : (
            t("guideAdmin.newArticle", "New article")
          )}
        </span>
      </div>

      {hasUnpublished ? (
        <div className="flex flex-col gap-2 rounded-xl border border-marker bg-marker-soft px-4 py-3 sm:flex-row sm:items-center">
          <p className="flex-1 text-[13.5px] text-marker-ink">
            {t("guideAdmin.unpublishedBanner", "Version {{n}} is saved but not live. Customers still see version {{live}}.", { n: a!.version_number, live: a!.published_version_number })}
          </p>
          <button type="button" disabled={dirty || busy} onClick={() => publish.mutate()} className="h-9 rounded-lg bg-foreground px-3 text-[13.5px] font-medium text-background disabled:opacity-40">
            {t("guideAdmin.publishVersion", "Publish version {{n}}", { n: a!.version_number })}
          </button>
        </div>
      ) : null}

      {/* Tabs: write / preview / versions */}
      <div className="flex gap-1 rounded-xl border border-border bg-card p-1" role="tablist">
        {([
          ["write", t("guideAdmin.tabWrite", "Write"), PenLine],
          ["preview", t("guideAdmin.tabPreview", "Preview"), Eye],
          ...(isNew ? [] : [["versions", t("guideAdmin.tabVersions", "Versions"), History] as const]),
        ] as [Tab, string, typeof PenLine][]).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn("inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13.5px] font-medium sm:flex-none sm:px-4", tab === k ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {tab !== "versions" ? (
        <LanguageTabs lang={lang} setLang={setLang} empty={showErrors || !isNew ? empty : []} />
      ) : null}

      {tab === "write" ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-4">
            <TranslateBar form={form} lang={lang} onFill={(res) => setForm((f) => (f ? { ...f, translations: { ...f.translations, ...res } } : f))} />
            <Field label={t("guideAdmin.title", "Title")} hint={t("guideAdmin.titleHint", "What the person wants to do, e.g. “Add a form to your website”.")} error={showErrors && !cur.title.trim()}>
              <input
                value={cur.title}
                onChange={(e) => setText({ title: e.target.value })}
                maxLength={140}
                className="title-display h-12 w-full rounded-xl border border-border bg-card px-3.5 text-[20px] font-semibold focus:outline-none focus:ring-2 focus:ring-foreground/10"
                aria-label={`${t("guideAdmin.title", "Title")} (${LANG[lang]})`}
              />
            </Field>
            <Field label={t("guideAdmin.summary", "Short summary")} hint={t("guideAdmin.summaryHint", "One sentence. Shown in lists and search.")} error={showErrors && !cur.summary.trim()}>
              <textarea
                value={cur.summary}
                onChange={(e) => setText({ summary: e.target.value })}
                maxLength={300}
                rows={2}
                className="w-full resize-none rounded-xl border border-border bg-card px-3.5 py-2.5 text-[16px] sm:text-[14.5px] focus:outline-none focus:ring-2 focus:ring-foreground/10"
                aria-label={`${t("guideAdmin.summary", "Short summary")} (${LANG[lang]})`}
              />
            </Field>
            <div>
              <p className="mb-1.5 text-[13px] font-semibold">{t("guideAdmin.body", "Text")}</p>
              <GuideEditor
                key={lang}
                value={cur.body_html}
                onChange={(html) => setText({ body_html: html })}
                invalid={showErrors && emptyGuideLocales({ [lang]: cur } as never).includes(lang) && !!cur.title && !!cur.summary}
                ariaLabel={`${t("guideAdmin.body", "Text")} (${LANG[lang]})`}
              />
            </div>
          </div>

          <aside className="space-y-4">
            <CoverField url={form.cover_image_url} onChange={(u) => setForm((f) => (f ? { ...f, cover_image_url: u } : f))} />
            <Field label={t("guideAdmin.section", "Section")} error={showErrors && !form.section_id}>
              <SearchSelect
                value={form.section_id || null}
                onChange={(v) => setForm((f) => (f ? { ...f, section_id: v } : f))}
                ariaLabel={t("guideAdmin.section", "Section")}
                placeholder={t("guideAdmin.pickSection", "Pick a section")}
                options={sections.map((s) => ({ value: s.id, label: s.titles[lang] || s.titles.de }))}
              />
            </Field>
            <Field label={t("guideAdmin.slug", "Web address")} hint={`/guide/${form.slug || "…"}`} error={showErrors && !form.slug}>
              <input
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm((f) => (f ? { ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") } : f));
                }}
                className="h-10 w-full rounded-lg border border-border bg-card px-3 font-mono text-[14px]"
                aria-label={t("guideAdmin.slug", "Web address")}
              />
            </Field>
            <button
              type="button"
              onClick={() => setForm((f) => (f ? { ...f, is_quick: !f.is_quick } : f))}
              aria-pressed={form.is_quick}
              className={cn("flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[14px]", form.is_quick ? "border-marker bg-marker-soft" : "border-border bg-card")}
            >
              <Star className={cn("size-4", form.is_quick && "fill-marker text-marker-ink")} aria-hidden />
              <span className="flex-1">
                <span className="block font-medium">{t("guideAdmin.quickToggle", "Quick topic")}</span>
                <span className="block text-[12px] text-muted-foreground">{t("guideAdmin.quickToggleHint", "Shown first in Help")}</span>
              </span>
            </button>
            <RoutesField value={form.route_patterns} onChange={(v) => setForm((f) => (f ? { ...f, route_patterns: v } : f))} />
            <Field label={t("guideAdmin.requires", "Only for businesses with")} hint={t("guideAdmin.requiresHint", "Nothing ticked = everyone sees it.")}>
              <div className="flex flex-wrap gap-1.5">
                {GUIDE_REQUIRES.map((r) => {
                  const on = form.requires.includes(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setForm((f) => (f ? { ...f, requires: on ? f.requires.filter((x) => x !== r) : [...f.requires, r] } : f))}
                      className={cn("h-9 rounded-full border px-3 text-[13px]", on ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted")}
                    >
                      {t(`guideAdmin.req.${r}`, r)}
                    </button>
                  );
                })}
              </div>
            </Field>
            {!isNew ? (
              <div className="space-y-2 border-t border-border pt-4">
                {a?.published_version_number !== null ? (
                  <button type="button" disabled={busy} onClick={() => unpublish.mutate()} className="h-10 w-full rounded-xl border border-border bg-card text-[14px] font-medium hover:bg-muted">
                    {t("guideAdmin.unpublish", "Take it down (back to draft)")}
                  </button>
                ) : null}
                <DeleteButton onConfirm={() => remove.mutate()} busy={remove.isPending} />
              </div>
            ) : null}
          </aside>
        </div>
      ) : tab === "preview" ? (
        <div className="rounded-2xl border border-border bg-background p-5 sm:p-8">
          <div className="mx-auto max-w-[720px]">
            {cur.title ? <h1 className="title-display text-[34px] font-semibold leading-[1.08]">{cur.title}</h1> : <p className="text-muted-foreground">{t("guideAdmin.noTitle", "No title yet")}</p>}
            {cur.summary ? <p className="mt-3 text-[17px] text-muted-foreground">{cur.summary}</p> : null}
            {form.cover_image_url ? <img src={form.cover_image_url} alt="" className="mt-6 aspect-video w-full rounded-2xl border border-border object-cover" /> : null}
            <ArticleBody html={cur.body_html} className="mt-7" />
          </div>
        </div>
      ) : (
        <VersionsTab articleId={id} current={form.translations} lang={lang} setLang={setLang} onRestored={(art) => qc.setQueryData(guideKeys.adminArticle(art.id), art)} dirty={dirty} />
      )}

      {/* Save bar */}
      <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 lg:bottom-3">
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-card/95 p-3 shadow-[0_12px_30px_-18px_rgba(20,21,22,0.45)] backdrop-blur sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            {empty.length && (showErrors || dirty) ? (
              <p className="text-[13px] text-overdue">
                {t("guideAdmin.fillAllArticle", "Fill in title, summary and text in every language: {{langs}}", { langs: empty.map((l) => LANG[l]).join(", ") })}
              </p>
            ) : (
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={300}
                placeholder={t("guideAdmin.notePlaceholder", "What changed? (optional, shown in Versions)")}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[16px] sm:text-[14px]"
              />
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || (!dirty && !isNew)}
              onClick={() => trySave(false)}
              className="h-10 flex-1 rounded-xl border border-border bg-card px-4 text-[14px] font-medium hover:bg-muted disabled:opacity-40 sm:flex-none"
            >
              {t("guideAdmin.save", "Save")}
            </button>
            <button
              type="button"
              disabled={busy || (!dirty && !isNew && !hasUnpublished && a?.published_version_number !== null)}
              onClick={() => (dirty || isNew ? trySave(true) : publish.mutate())}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-[14px] font-medium text-background hover:bg-foreground/90 disabled:opacity-40 sm:flex-none"
            >
              {save.isPending ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : null}
              {t("guideAdmin.saveAndPublish", "Save and publish")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <p className={cn("mb-1.5 text-[13px] font-semibold", error && "text-overdue")}>{label}</p>
      {children}
      {hint ? <p className="mt-1 text-[12px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function LanguageTabs({ lang, setLang, empty }: { lang: GuideLocale; setLang: (l: GuideLocale) => void; empty: GuideLocale[] }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t("guideAdmin.languages", "Languages")}>
      {GUIDE_LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          role="tab"
          aria-selected={lang === l}
          onClick={() => setLang(l)}
          className={cn(
            "relative inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[14px] font-medium",
            lang === l ? "border-foreground bg-card" : "border-border bg-background text-muted-foreground hover:bg-muted",
          )}
        >
          <span className="font-mono text-[12px] uppercase">{l}</span>
          {LANG[l]}
          {empty.includes(l) ? <span className="size-2 rounded-full bg-overdue" aria-label={t("guideAdmin.langEmpty", "not filled in")} /> : null}
        </button>
      ))}
    </div>
  );
}

function TranslateBar({ form, lang, onFill }: { form: FormState; lang: GuideLocale; onFill: (t: Partial<GuideTranslations>) => void }) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  const src = form.translations[lang];
  const targets = GUIDE_LOCALES.filter((l) => l !== lang);
  const overwrites = targets.filter((l) => form.translations[l].title || form.translations[l].body_html);
  const ready = !!src.title.trim() && !!src.summary.trim() && !!src.body_html.trim();
  const m = useMutation({
    mutationFn: () => translateGuideText(lang, targets, src),
    onSuccess: (r) => {
      onFill(r.results);
      if (r.failed.length) {
        toast.warning(t("guideAdmin.translatePartial", "Translated, except {{langs}}. Try those again.", { langs: r.failed.map((l) => LANG[l]).join(", ") }));
      } else {
        toast.success(t("guideAdmin.translated", "Drafted in the other languages. Read each one before you save."));
      }
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border px-3.5 py-2.5 sm:flex-row sm:items-center">
      <p className="flex-1 text-[13px] text-muted-foreground">
        {t("guideAdmin.translateHint", "Write one language, then let AI draft the others with the re:praesent AI key. You can change every word before saving.")}
      </p>
      <button
        type="button"
        disabled={!ready || m.isPending}
        onClick={() => (overwrites.length ? setConfirm(true) : m.mutate())}
        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-[13.5px] font-medium hover:bg-muted disabled:opacity-40"
        title={!ready ? t("guideAdmin.translateNeedsSource", "Fill in title, summary and text first") : undefined}
      >
        {m.isPending ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <Languages className="size-4" aria-hidden />}
        {m.isPending ? t("guideAdmin.translating", "Translating… (up to a minute)") : t("guideAdmin.translateFrom", "Translate {{lang}} into the other 3", { lang: LANG[lang] })}
      </button>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("guideAdmin.overwriteTitle", "Replace the other languages?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("guideAdmin.overwriteBody", "{{langs}} already have text. The translation replaces it. Nothing is saved until you press Save.", { langs: overwrites.map((l) => LANG[l]).join(", ") })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => m.mutate()}>{t("guideAdmin.overwriteYes", "Replace and translate")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CoverField({ url, onChange }: { url: string | null; onChange: (u: string | null) => void }) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold">{t("guideAdmin.cover", "Main picture")}</p>
      {url ? (
        <div className="relative overflow-hidden rounded-xl border border-border">
          <img src={url} alt="" className="aspect-video w-full object-cover" />
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute right-2 top-2 flex size-9 items-center justify-center rounded-full bg-card/95 shadow"
            aria-label={t("guideAdmin.coverRemove", "Remove the main picture")}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-card text-[13px] text-muted-foreground hover:bg-muted"
        >
          <ImagePlus className="size-5" aria-hidden />
          {t("guideAdmin.coverAdd", "Add a main picture (optional)")}
        </button>
      )}
      <p className="mt-1 text-[12px] text-muted-foreground">{t("guideAdmin.coverHint", "Shown above the text, cropped to 16:9. Same for all languages.")}</p>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setFile(f);
          e.target.value = "";
        }}
      />
      <ImageCropModal
        open={!!file}
        onOpenChange={(o) => !o && setFile(null)}
        file={file}
        busy={busy}
        aspect={16 / 9}
        outputWidth={1600}
        outputHeight={900}
        capOutputToSource
        onCropped={async (cropped) => {
          setBusy(true);
          try {
            const { url: u } = await uploadGuideImage(cropped, cropped.name || "cover.jpg");
            onChange(u);
            setFile(null);
          } catch (e) {
            toast.error(extractErrorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

function RoutesField({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const add = (p: string) => {
    const v = p.trim();
    if (!v || !v.startsWith("/") || value.includes(v) || value.length >= 12) return;
    onChange([...value, v]);
    setQ("");
  };
  const suggestions = q.trim() ? APP_PAGES.filter((p) => p.includes(q.trim().toLowerCase()) && !value.includes(p)).slice(0, 6) : [];
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold">{t("guideAdmin.routes", "Show on these pages")}</p>
      {value.length ? (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((p) => (
            <span key={p} className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-card pl-3 pr-1 font-mono text-[12.5px]">
              {p}
              <button type="button" onClick={() => onChange(value.filter((x) => x !== p))} className="flex size-6 items-center justify-center rounded-full hover:bg-muted" aria-label={t("guideAdmin.routeRemove", "Remove {{p}}", { p })}>
                <X className="size-3.5" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(suggestions[0] ?? q);
          }
        }}
        placeholder="/forms"
        className="h-10 w-full rounded-lg border border-border bg-card px-3 font-mono text-[16px] sm:text-[14px]"
        aria-label={t("guideAdmin.routes", "Show on these pages")}
      />
      {suggestions.length ? (
        <ul className="mt-1 overflow-hidden rounded-lg border border-border bg-card">
          {suggestions.map((s) => (
            <li key={s}>
              <button type="button" onClick={() => add(s)} className="flex min-h-10 w-full items-center px-3 text-left font-mono text-[13px] hover:bg-muted">
                {s}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-1 text-[12px] text-muted-foreground">{t("guideAdmin.routesHint", "The Help panel suggests this article on these pages. /forms/* = every page under /forms.")}</p>
    </div>
  );
}

function DeleteButton({ onConfirm, busy }: { onConfirm: () => void; busy: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" disabled={busy} onClick={() => setOpen(true)} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-[14px] font-medium text-overdue hover:bg-overdue-soft">
        <Trash2 className="size-4" aria-hidden />
        {t("guideAdmin.delete", "Delete article")}
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("guideAdmin.deleteTitle", "Delete this article?")}</AlertDialogTitle>
            <AlertDialogDescription>{t("guideAdmin.deleteBody", "Customers stop seeing it at once. Its versions are kept in the database, and the web address becomes free.")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirm}>{t("guideAdmin.deleteYes", "Delete article")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function VersionsTab({
  articleId,
  current,
  lang,
  setLang,
  onRestored,
  dirty,
}: {
  articleId: string;
  current: GuideTranslations;
  lang: GuideLocale;
  setLang: (l: GuideLocale) => void;
  onRestored: (a: AdminGuideArticle) => void;
  dirty: boolean;
}) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: guideKeys.adminVersions(articleId), queryFn: () => getGuideVersions(articleId) });
  const [picked, setPicked] = useState<string | null>(null);
  const detail = useQuery({
    queryKey: guideKeys.adminVersion(articleId, picked ?? ""),
    queryFn: () => getGuideVersion(articleId, picked!),
    enabled: !!picked,
  });
  const restore = useMutation({
    mutationFn: (vid: string) => restoreGuideVersion(articleId, vid),
    onSuccess: (a) => {
      onRestored(a);
      void qc.invalidateQueries({ queryKey: guideKeys.admin });
      toast.success(t("guideAdmin.restored", "Restored as version {{n}}. Publish it when it looks right.", { n: a.version_number }));
      setPicked(null);
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });

  return (
    <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
      <ul className="space-y-1.5">
        {(list.data ?? []).map((v) => (
          <li key={v.id}>
            <button
              type="button"
              onClick={() => setPicked(v.id)}
              className={cn("w-full rounded-xl border px-3 py-2.5 text-left", picked === v.id ? "border-foreground bg-card" : "border-border bg-background hover:bg-muted")}
            >
              <span className="flex items-center gap-2 text-[14px] font-semibold">
                {t("guideAdmin.versionN", "Version {{n}}", { n: v.version_number })}
                {v.is_published ? <span className="rounded-full bg-foreground px-2 py-0.5 text-[11px] font-medium text-background">{t("guideAdmin.status.live", "Live")}</span> : null}
                {v.is_current && !v.is_published ? <span className="rounded-full bg-marker-soft px-2 py-0.5 text-[11px] font-medium text-marker-ink">{t("guideAdmin.latest", "Latest")}</span> : null}
              </span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                {formatGuideDate(v.created_at, i18n.language)}
                {v.created_by_name ? ` · ${v.created_by_name}` : ""}
              </span>
              {v.note ? <span className="mt-1 block text-[12.5px] text-foreground/80">{v.note}</span> : null}
            </button>
          </li>
        ))}
      </ul>
      <div className="min-w-0">
        {!picked ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-[13.5px] text-muted-foreground">
            {t("guideAdmin.pickVersion", "Pick a version to see what changed since then.")}
          </p>
        ) : detail.isLoading || !detail.data ? (
          <div className="flex justify-center py-10"><Loader2 className="size-5 animate-spin motion-reduce:animate-none" /></div>
        ) : (
          <div className="space-y-4">
            <LanguageTabs lang={lang} setLang={setLang} empty={[]} />
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {t("guideAdmin.changesSince", "From version {{n}} to what you see now", { n: detail.data.version_number })}
              </p>
              {detail.data.translations[lang].title !== current[lang].title ? (
                <p className="mb-2 text-[13.5px]">
                  <span className="line-through text-muted-foreground">{detail.data.translations[lang].title}</span> → <span className="bg-marker-soft px-1">{current[lang].title}</span>
                </p>
              ) : null}
              <TextDiff before={detail.data.translations[lang].body_html} after={current[lang].body_html} />
              {detail.data.translations[lang].body_html === current[lang].body_html && detail.data.translations[lang].title === current[lang].title ? (
                <p className="text-[13.5px] text-muted-foreground">{t("guideAdmin.noDiff", "No difference in this language.")}</p>
              ) : null}
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{t("guideAdmin.versionText", "Version {{n}}", { n: detail.data.version_number })}</p>
              <h2 className="title-display text-[24px] font-semibold">{detail.data.translations[lang].title}</h2>
              <ArticleBody html={detail.data.translations[lang].body_html} compact className="mt-3" />
            </div>
            <button
              type="button"
              disabled={dirty || restore.isPending}
              onClick={() => restore.mutate(detail.data!.id)}
              className="h-10 rounded-xl bg-foreground px-4 text-[14px] font-medium text-background disabled:opacity-40"
              title={dirty ? t("guideAdmin.restoreSaveFirst", "Save or undo your changes first") : undefined}
            >
              {t("guideAdmin.restore", "Restore version {{n}}", { n: detail.data.version_number })}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
