import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ExternalLink, FolderCog, Plus, Search, Star, ThumbsDown, ThumbsUp } from "lucide-react";
import { useAuthContext } from "~/providers/auth-provider";
import { useDocumentMeta } from "~/lib/hooks/use-document-meta";
import { useSearchShortcut } from "~/lib/hooks/useSearchShortcut";
import { extractErrorMessage } from "~/lib/api/axios-instance";
import {
  getGuideAdminOverview,
  guideKeys,
  reorderGuideArticles,
  setGuideQuickTopics,
  type AdminGuideArticleRow,
  type GuideLocale,
} from "~/lib/api/help-center";
import { Skeleton } from "~/components/ui/skeleton";
import { useGuideLocale } from "~/components/help-center/use-guide";
import { guideIcon } from "~/components/help-center/icons";
import { formatGuideDate } from "~/components/help-center/format";
import { SectionsSheet } from "~/components/help-center/admin/sections-sheet";
import { cn } from "~/lib/utils";

/**
 * Root Settings → Guide. Every article (drafts too) by section: reorder,
 * pick the quick topics, see what readers said, open one to edit.
 */
export default function GuideSettingsPage() {
  const { t, i18n } = useTranslation();
  const { currentWorkspace } = useAuthContext();
  const allowed = currentWorkspace?.is_root === true && currentWorkspace.member_role === "admin";
  useDocumentMeta({ titleKey: "settings.guide.metaTitle", descriptionKey: "settings.guide.metaDescription", titleSuffix: " - Repraesent" });
  const locale = useGuideLocale();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { ref: searchRef, withHint } = useSearchShortcut();
  const [search, setSearch] = useState("");
  const [sectionsOpen, setSectionsOpen] = useState(false);

  const q = useQuery({ queryKey: guideKeys.adminOverview(), queryFn: getGuideAdminOverview, enabled: allowed });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: guideKeys.admin });
    void qc.invalidateQueries({ queryKey: guideKeys.all });
  };

  const reorder = useMutation({
    mutationFn: ({ sectionId, ids }: { sectionId: string; ids: string[] }) => reorderGuideArticles(sectionId, ids),
    onSuccess: refresh,
    onError: (e) => toast.error(extractErrorMessage(e)),
  });
  const quick = useMutation({
    mutationFn: (ids: string[]) => setGuideQuickTopics(ids),
    onSuccess: refresh,
    onError: (e) => toast.error(extractErrorMessage(e)),
  });

  const data = q.data;
  const title = (a: AdminGuideArticleRow) => a.titles[locale as GuideLocale] || a.titles.de || a.titles.en || a.slug;
  const quickList = useMemo(
    () => (data?.articles ?? []).filter((a) => a.is_quick).sort((a, b) => a.quick_order - b.quick_order),
    [data],
  );
  const needle = search.trim().toLowerCase();
  const matches = (a: AdminGuideArticleRow) =>
    !needle || a.slug.includes(needle) || Object.values(a.titles).some((x) => x.toLowerCase().includes(needle));

  if (!currentWorkspace) return null;
  if (!allowed) return <Navigate to="/settings/profile" replace />;

  const moveQuick = (id: string, dir: -1 | 1) => {
    const ids = quickList.map((a) => a.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    quick.mutate(ids);
  };
  const toggleQuick = (a: AdminGuideArticleRow) => {
    const ids = quickList.map((x) => x.id);
    quick.mutate(a.is_quick ? ids.filter((x) => x !== a.id) : [...ids, a.id]);
  };
  const move = (sectionId: string, list: AdminGuideArticleRow[], id: string, dir: -1 | 1) => {
    const ids = list.map((a) => a.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reorder.mutate({ sectionId, ids });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <p className="flex-1 max-w-[60ch] text-[13.5px] text-muted-foreground">
          {t("guideAdmin.introShort", "Saving keeps a version. Customers see a change only after you publish it.")}
        </p>
        <div className="flex gap-2">
          <Link to="/guide" className="press inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3 text-[14px] font-medium hover:bg-muted">
            <ExternalLink className="size-4" aria-hidden />
            {t("guideAdmin.view", "See it as a customer")}
          </Link>
          <button type="button" onClick={() => setSectionsOpen(true)} className="press inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3 text-[14px] font-medium hover:bg-muted">
            <FolderCog className="size-4" aria-hidden />
            {t("guideAdmin.sections", "Sections")}
          </button>
          <button
            type="button"
            onClick={() => navigate("/settings/guide/new")}
            className="press inline-flex h-10 items-center gap-2 rounded-xl bg-foreground px-3.5 text-[14px] font-medium text-background hover:bg-foreground/90"
          >
            <Plus className="size-4" aria-hidden />
            {t("guideAdmin.new", "New article")}
          </button>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          ref={searchRef}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={withHint(t("guideAdmin.search", "Find an article"))}
          className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-[16px] sm:text-[14px] focus:outline-none focus:ring-2 focus:ring-foreground/10"
        />
      </div>

      {q.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : q.isError ? (
        <p className="text-[14px] text-overdue">{extractErrorMessage(q.error)}</p>
      ) : !data ? null : (
        <>
          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <Star className="size-4 fill-marker text-marker-ink" aria-hidden />
              {t("guideAdmin.quickTitle", "Quick topics")}
            </h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {t("guideAdmin.quickHint", "Shown first in the Help panel and on the guide page, in this order. Star an article below to add it.")}
            </p>
            {quickList.length ? (
              <ol className="mt-3 space-y-1">
                {quickList.map((a, i) => (
                  <li key={a.id} className="flex items-center gap-2 rounded-lg bg-background px-2.5 py-1.5">
                    <span className="num w-5 text-center text-[12px] font-semibold text-muted-foreground">{i + 1}</span>
                    <Link to={`/settings/guide/${a.id}`} className="flex-1 truncate text-[14px] hover:underline">
                      {title(a)}
                    </Link>
                    <IconBtn label={t("guideAdmin.up", "Move up")} onClick={() => moveQuick(a.id, -1)} disabled={i === 0}>
                      <ArrowUp className="size-4" />
                    </IconBtn>
                    <IconBtn label={t("guideAdmin.down", "Move down")} onClick={() => moveQuick(a.id, 1)} disabled={i === quickList.length - 1}>
                      <ArrowDown className="size-4" />
                    </IconBtn>
                    <IconBtn label={t("guideAdmin.unquick", "Remove from quick topics")} onClick={() => toggleQuick(a)}>
                      <Star className="size-4 fill-marker text-marker-ink" />
                    </IconBtn>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-[13.5px] text-muted-foreground">{t("guideAdmin.quickEmpty", "No quick topics yet. Star the articles people need most.")}</p>
            )}
          </section>

          {data.sections.map((s) => {
            const Icon = guideIcon(s.icon);
            const list = data.articles.filter((a) => a.section_id === s.id).sort((a, b) => a.sort_order - b.sort_order);
            const shown = list.filter(matches);
            if (needle && !shown.length) return null;
            return (
              <section key={s.id}>
                <h2 className="mb-2 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  <Icon className="size-4" aria-hidden />
                  {s.titles[locale] || s.titles.de}
                  <span className="num font-normal">· {list.length}</span>
                </h2>
                {shown.length ? (
                  <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                    {shown.map((a) => {
                      const idx = list.indexOf(a);
                      return (
                        <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 sm:flex-nowrap">
                          <Link to={`/settings/guide/${a.id}`} className="min-w-0 flex-1">
                            <span className="block truncate text-[14.5px] font-medium hover:underline">{title(a)}</span>
                            <span className="block truncate text-[12px] text-muted-foreground">
                              /guide/{a.slug} · v{a.version_number} · {formatGuideDate(a.updated_at, i18n.language)}
                            </span>
                          </Link>
                          <StatusPill a={a} />
                          <span className="num flex items-center gap-2 text-[12px] text-muted-foreground" title={t("guideAdmin.feedback", "Did this help? yes / no")}>
                            <span className="inline-flex items-center gap-0.5"><ThumbsUp className="size-3.5" aria-hidden />{a.helpful_yes}</span>
                            <span className="inline-flex items-center gap-0.5"><ThumbsDown className="size-3.5" aria-hidden />{a.helpful_no}</span>
                          </span>
                          <span className="flex items-center">
                            <IconBtn label={a.is_quick ? t("guideAdmin.unquick", "Remove from quick topics") : t("guideAdmin.quick", "Add to quick topics")} onClick={() => toggleQuick(a)}>
                              <Star className={cn("size-4", a.is_quick && "fill-marker text-marker-ink")} />
                            </IconBtn>
                            {!needle ? (
                              <>
                                <IconBtn label={t("guideAdmin.up", "Move up")} onClick={() => move(s.id, list, a.id, -1)} disabled={idx === 0}>
                                  <ArrowUp className="size-4" />
                                </IconBtn>
                                <IconBtn label={t("guideAdmin.down", "Move down")} onClick={() => move(s.id, list, a.id, 1)} disabled={idx === list.length - 1}>
                                  <ArrowDown className="size-4" />
                                </IconBtn>
                              </>
                            ) : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="rounded-2xl border border-dashed border-border px-4 py-3 text-[13.5px] text-muted-foreground">
                    {t("guideAdmin.sectionEmpty", "No articles in this section yet.")}
                  </p>
                )}
              </section>
            );
          })}
          {!data.sections.length ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-[14px] text-muted-foreground">
              {t("guideAdmin.noSections", "Add a section first, then write the first article.")}
            </p>
          ) : null}
        </>
      )}
      <SectionsSheet open={sectionsOpen} onOpenChange={setSectionsOpen} sections={data?.sections ?? []} onChanged={refresh} />
    </div>
  );
}

function StatusPill({ a }: { a: AdminGuideArticleRow }) {
  const { t } = useTranslation();
  if (!a.published) {
    return <span className="rounded-full border border-border px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground">{t("guideAdmin.status.draft", "Draft")}</span>;
  }
  if (a.unpublished_changes) {
    return <span className="rounded-full bg-marker-soft px-2 py-0.5 text-[11.5px] font-medium text-marker-ink">{t("guideAdmin.status.changes", "Changes not live")}</span>;
  }
  return <span className="rounded-full bg-foreground px-2 py-0.5 text-[11.5px] font-medium text-background">{t("guideAdmin.status.live", "Live")}</span>;
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
    >
      {children}
    </button>
  );
}
