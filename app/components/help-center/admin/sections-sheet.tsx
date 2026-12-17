import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { BottomSheet } from "~/components/notebook/bottom-sheet";
import { SearchSelect } from "~/components/notebook/search-select";
import { extractErrorMessage } from "~/lib/api/axios-instance";
import {
  GUIDE_LOCALES,
  createGuideSection,
  deleteGuideSection,
  reorderGuideSections,
  updateGuideSection,
  type AdminGuideSection,
  type GuideLocale,
} from "~/lib/api/help-center";
import { GUIDE_ICONS, guideIcon } from "../icons";
import { cn } from "~/lib/utils";

const LANG: Record<GuideLocale, string> = { en: "English", de: "Deutsch", fr: "Français", nl: "Nederlands" };

/** Root: add, rename (4 languages), reorder and remove guide sections. */
export function SectionsSheet({
  open,
  onOpenChange,
  sections,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sections: AdminGuideSection[];
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  useEffect(() => {
    if (!open) setEditing(null);
  }, [open]);

  const reorder = useMutation({
    mutationFn: reorderGuideSections,
    onSuccess: onChanged,
    onError: (e) => toast.error(extractErrorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: deleteGuideSection,
    onSuccess: () => {
      toast.success(t("guideAdmin.sectionRemoved", "Section removed"));
      onChanged();
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });

  const move = (id: string, dir: -1 | 1) => {
    const ids = sections.map((s) => s.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reorder.mutate(ids);
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("guideAdmin.sections", "Sections")}
      description={t("guideAdmin.sectionsHint", "The groups customers browse. A section with articles can't be removed.")}
      className="sm:max-w-[560px]"
    >
      <ul className="space-y-2 pb-2">
        {sections.map((s, i) => {
          const Icon = guideIcon(s.icon);
          return (
            <li key={s.id} className="rounded-xl border border-border bg-background">
              {editing === s.id ? (
                <SectionForm
                  initial={s}
                  onCancel={() => setEditing(null)}
                  onSaved={() => {
                    setEditing(null);
                    onChanged();
                  }}
                />
              ) : (
                <div className="flex items-center gap-2 px-3 py-2">
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <button type="button" onClick={() => setEditing(s.id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-[14.5px] font-medium">{s.titles.en} · {s.titles.de}</span>
                    <span className="block text-[12px] text-muted-foreground">
                      {t("guideAdmin.articleCount", "{{count}} articles", { count: s.article_count })} · {s.key}
                    </span>
                  </button>
                  <button type="button" aria-label={t("guideAdmin.up", "Move up")} disabled={i === 0} onClick={() => move(s.id, -1)} className="flex size-9 items-center justify-center rounded-lg hover:bg-muted disabled:opacity-30">
                    <ArrowUp className="size-4" />
                  </button>
                  <button type="button" aria-label={t("guideAdmin.down", "Move down")} disabled={i === sections.length - 1} onClick={() => move(s.id, 1)} className="flex size-9 items-center justify-center rounded-lg hover:bg-muted disabled:opacity-30">
                    <ArrowDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={t("guideAdmin.removeSection", "Remove section")}
                    disabled={s.article_count > 0}
                    title={s.article_count > 0 ? t("guideAdmin.sectionNotEmpty", "Move or delete its articles first") : undefined}
                    onClick={() => remove.mutate(s.id)}
                    className="flex size-9 items-center justify-center rounded-lg text-overdue hover:bg-overdue-soft disabled:opacity-30"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
        <li>
          {editing === "new" ? (
            <div className="rounded-xl border border-border bg-background">
              <SectionForm
                onCancel={() => setEditing(null)}
                onSaved={() => {
                  setEditing(null);
                  onChanged();
                }}
              />
            </div>
          ) : (
            <button type="button" onClick={() => setEditing("new")} className="press flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border text-[14px] font-medium hover:bg-muted">
              <Plus className="size-4" aria-hidden />
              {t("guideAdmin.addSection", "Add a section")}
            </button>
          )}
        </li>
      </ul>
    </BottomSheet>
  );
}

function SectionForm({ initial, onCancel, onSaved }: { initial?: AdminGuideSection; onCancel: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const [key, setKey] = useState(initial?.key ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "book");
  const [titles, setTitles] = useState<Record<GuideLocale, string>>(initial?.titles ?? { en: "", de: "", fr: "", nl: "" });
  const empty = GUIDE_LOCALES.filter((l) => !titles[l].trim());
  const save = useMutation({
    mutationFn: () => (initial ? updateGuideSection(initial.id, { key, icon, titles }) : createGuideSection({ key, icon, titles })),
    onSuccess: () => {
      toast.success(t("guideAdmin.sectionSaved", "Section saved"));
      onSaved();
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });
  return (
    <div className="space-y-3 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sec-key" className="mb-1 block text-[12.5px] font-semibold">{t("guideAdmin.sectionKey", "Short name (for links)")}</label>
          <input
            id="sec-key"
            value={key}
            onChange={(e) => setKey(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
            placeholder="website"
            className="h-10 w-full rounded-lg border border-border bg-card px-3 text-[16px] sm:text-[14px]"
          />
        </div>
        <div>
          <p className="mb-1 block text-[12.5px] font-semibold">{t("guideAdmin.sectionIcon", "Icon")}</p>
          <SearchSelect
            value={icon}
            onChange={setIcon}
            ariaLabel={t("guideAdmin.sectionIcon", "Icon")}
            options={Object.keys(GUIDE_ICONS).map((k) => ({ value: k, label: k }))}
          />
        </div>
      </div>
      {GUIDE_LOCALES.map((l) => (
        <div key={l}>
          <label htmlFor={`sec-${l}`} className="mb-1 block text-[12.5px] font-semibold">{LANG[l]}</label>
          <input
            id={`sec-${l}`}
            value={titles[l]}
            onChange={(e) => setTitles((x) => ({ ...x, [l]: e.target.value }))}
            className={cn("h-10 w-full rounded-lg border bg-card px-3 text-[16px] sm:text-[14px]", !titles[l].trim() ? "border-overdue/50" : "border-border")}
          />
        </div>
      ))}
      {empty.length ? (
        <p className="text-[12.5px] text-overdue">
          {t("guideAdmin.fillAll", "Fill in every language: {{langs}}", { langs: empty.map((l) => LANG[l]).join(", ") })}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="h-10 rounded-xl border border-border px-3 text-[14px] font-medium hover:bg-muted">
          {t("common.cancel", "Cancel")}
        </button>
        <button
          type="button"
          disabled={!!empty.length || !key || save.isPending}
          onClick={() => save.mutate()}
          className="h-10 rounded-xl bg-foreground px-4 text-[14px] font-medium text-background disabled:opacity-40"
        >
          {t("guideAdmin.saveSection", "Save section")}
        </button>
      </div>
    </div>
  );
}
