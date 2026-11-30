import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ChevronDown, ChevronRight, Loader2, MousePointerClick, RotateCcw, Trash2 } from "lucide-react";
import type { CtaTrackingRule, TmPage, TmTag } from "~/lib/wordpress/plugin-settings-types";
import { desktopAutoFocus } from "~/lib/utils/touch";
import { cn } from "~/lib/utils";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible";
import { FieldHint } from "~/components/wordpress/fields";
import { TrackingEditor, rulesHaveProblems } from "~/components/wordpress/re-appointment/tracking-editor";
import type { FramePick } from "./site-frame";
import {
  MAX_TAGS,
  nameFromText,
  nameProblem,
  pageTitle,
  squashName,
  tagsOnPage,
  type NameProblem,
  type TagSaveError,
} from "./tag-manager-logic";

function useL() {
  const { t } = useTranslation();
  return (key: string, def: string, vars?: Record<string, unknown>) =>
    t(`wordpress.reTagManager.${key}`, { defaultValue: def, ...vars });
}

export function wherePage(l: ReturnType<typeof useL>, pages: TmPage[] | undefined, path: string) {
  return path === "/" ? l("homePage", "Home page") : pageTitle(pages, path);
}

/* ── The list (panel at rest) ─────────────────────────────────────────── */

export function TagList({
  tags,
  pages,
  shownPath,
  onOpen,
  onRepick,
}: {
  tags: TmTag[];
  pages: TmPage[] | undefined;
  shownPath: string;
  onOpen: (tag: TmTag) => void;
  onRepick: (tag: TmTag) => void;
}) {
  const l = useL();
  const here = tagsOnPage(tags, shownPath);
  const elsewhere = tags.filter((t) => !here.includes(t));

  if (tags.length === 0) {
    return (
      <div className="space-y-5 p-5">
        <div className="space-y-2">
          <p className="title-display text-xl font-semibold leading-tight">
            {l("emptyTitle", "Which buttons matter to you?")}
          </p>
          <p className="text-sm text-muted-foreground">
            {l("emptyText", "Count the clicks that bring you customers: “Book a visit”, “Call us”, “Ask about this kitchen”. You pick them right on your website.")}
          </p>
        </div>
        <ol className="space-y-3">
          {(
            [
              ["howPickTitle", "Pick it", "howPickHere", "Click an outlined button or link on your website."],
              ["howNameTitle", "Name it", "howName", "Give it a name you'll recognise, like “Book a visit”."],
              ["howSeeTitle", "See who clicked", "howSee", "Results shows how many people clicked it and where they came from."],
            ] as const
          ).map(([tk, td, xk, xd], i) => (
            <li key={tk} className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-foreground">
                {i + 1}
              </span>
              <span className="text-sm">
                <b className="font-medium">{l(tk, td)}</b>
                <span className="block text-muted-foreground">{l(xk, xd)}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const row = (tag: TmTag) => (
    <li key={tag.id}>
      <button
        type="button"
        onClick={() => onOpen(tag)}
        className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-muted/50"
      >
        <span
          className={cn(
            "size-2.5 shrink-0 rounded-[3px] outline outline-[1.5px] outline-foreground",
            tag.status === "missing" ? "bg-transparent" : "bg-secondary",
          )}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{tag.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {tag.status === "missing"
              ? l("notFoundShort", "Can't be found on this page")
              : tag.scope === "all"
                ? l("everyPage", "On every page")
                : wherePage(l, pages, tag.page)}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {tag.status === "missing" ? (
        <div className="mx-5 mb-3 flex flex-col items-start gap-2 rounded-lg bg-secondary/50 px-3 py-2.5 text-[13px]">
          <p>
            {l("missing", "We can't find this button on {{page}} any more. The page was probably changed. Clicks aren't counted until you pick it again.", {
              page: wherePage(l, pages, tag.page),
            })}
          </p>
          <Button size="sm" onClick={() => onRepick(tag)}>
            <RotateCcw className="h-4 w-4" />
            {l("repick", "Pick it again")}
          </Button>
        </div>
      ) : null}
    </li>
  );

  return (
    <div className="py-1">
      {here.length > 0 ? (
        <>
          <p className="px-5 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {l("onThisPage", "Counted on this page")}
          </p>
          <ul className="divide-y">{here.map(row)}</ul>
        </>
      ) : (
        <p className="flex items-center gap-2 px-5 py-4 text-sm text-muted-foreground">
          <MousePointerClick className="h-4 w-4 shrink-0" />
          {l("idle", "Click any outlined button or link to count its clicks.")}
        </p>
      )}
      {elsewhere.length > 0 ? (
        <>
          <p className="border-t px-5 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {l("otherPages", "On other pages")}
          </p>
          <ul className="divide-y">{elsewhere.map(row)}</ul>
        </>
      ) : null}
    </div>
  );
}

/* ── The form (after a pick, or to edit) ──────────────────────────────── */

export type TagFormValues = { name: string; scope: "page" | "all"; events: CtaTrackingRule[] };

export function TagForm({
  kind,
  pick,
  tag,
  tags,
  pages,
  saving,
  onSubmit,
  onCancel,
  onStop,
  errorOf,
  onDraftName,
}: {
  kind: "new" | "edit" | "repick";
  pick: FramePick | null;
  tag: TmTag | null;
  tags: TmTag[];
  pages: TmPage[] | undefined;
  saving: boolean;
  onSubmit: (values: TagFormValues) => Promise<void>;
  onCancel: () => void;
  onStop?: () => void;
  errorOf: (err: unknown) => TagSaveError;
  /** The name as it is typed, for the label under the button in the preview. */
  onDraftName?: (name: string) => void;
}) {
  const l = useL();
  const { t } = useTranslation();
  const [name, setName] = useState(() => (tag ? tag.name : pick ? nameFromText(pick.text) : ""));
  const [scope, setScope] = useState<"page" | "all">(() => (tag ? tag.scope : pick?.inChrome ? "all" : "page"));
  const [events, setEvents] = useState<CtaTrackingRule[]>(() => tag?.events ?? []);
  const [error, setError] = useState<NameProblem | "save" | null>(null);
  const [errorDetail, setErrorDetail] = useState("");
  // An empty Google/Meta row only turns red once they tried to save it.
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (kind !== "repick") onDraftName?.(squashName(name));
  }, [kind, name, onDraftName]);

  const full = kind === "new" && tags.length >= MAX_TAGS;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (kind !== "repick") {
      const problem = nameProblem(name, tags, tag?.id ?? null);
      if (problem) {
        setError(problem);
        setErrorDetail(squashName(name));
        return;
      }
      if (rulesHaveProblems(events)) {
        setTried(true);
        return;
      }
    }
    try {
      await onSubmit({ name: squashName(name), scope, events });
    } catch (err) {
      const { code, name: clash } = errorOf(err);
      if (code === "NAME_TAKEN") {
        setError("taken");
        setErrorDetail(clash ?? squashName(name));
      } else if (code === "NAME_EMPTY") setError("empty");
      else if (code === "NAME_TOO_LONG") setError("long");
      else if (code === "NAME_CHARACTERS") setError("chars");
      else {
        setError("save");
        setErrorDetail(err instanceof Error ? err.message : String(err));
      }
    }
  }

  const errorText =
    error === "empty"
      ? l("errEmpty", "Give it a name.")
      : error === "long"
        ? l("errLong", "Keep it to 40 letters or fewer.")
        : error === "chars"
          ? l("errChars", "Use letters, numbers, spaces and single dashes only.")
          : error === "taken"
            ? l("dupe", "You already count a button called “{{name}}”. Pick another name.", { name: errorDetail })
            : error === "save"
              ? l("saveFailed", "That didn't save. Please try again.")
              : null;

  const title =
    kind === "new"
      ? l("newTitleClick", "Count clicks on this")
      : kind === "edit"
        ? tag?.name ?? ""
        : l("repickTitle", "Pick it again");

  return (
    <form onSubmit={submit} className="flex flex-col">
      <div className="flex items-center gap-2 border-b px-5 py-3.5">
        <Button type="button" variant="ghost" size="icon" className="-ml-2 h-9 w-9" aria-label={l("backToList", "All counted clicks")} onClick={onCancel}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</h2>
      </div>

      <div className="space-y-5 p-5">
        {pick ? (
          <div className="rounded-lg bg-muted/60 px-3 py-2.5 text-sm">
            <span className="text-muted-foreground">{l("youPicked", "You picked")} </span>
            <q className="font-medium">{pick.text || l("untitled", "this button")}</q>
            <Badge variant="outline" className="ml-2 align-middle font-mono text-[10px] uppercase">
              {pick.kind === "link" ? l("kindLink", "Link") : l("kindButton", "Button")}
            </Badge>
            {pick.matches > 1 ? (
              <p className="mt-1.5 text-[13px] text-foreground/80">
                {l("many", "There are {{count}} buttons like this on the page. Clicks on any of them count under this name.", { count: pick.matches })}
              </p>
            ) : null}
          </div>
        ) : null}

        {kind === "repick" ? (
          <p className="text-sm">
            {pick
              ? l("repickConfirm", "Count “{{name}}” on this button from now on? The name and its clicks stay.", { name: tag?.name ?? "" })
              : l("repickIntro", "Pick the new spot for “{{name}}”. Click the button on this page that does the same job. The name and its clicks stay.", { name: tag?.name ?? "" })}
          </p>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="retm-name">{l("nameQ", "What should we call it?")}</Label>
              <Input
                id="retm-name"
                value={name}
                maxLength={60}
                autoFocus={desktopAutoFocus()}
                aria-invalid={!!error && error !== "save"}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
              />
              <FieldHint>{l("nameHelp", "This name shows in Results and in your goals.")}</FieldHint>
              {tag && squashName(name) && squashName(name) !== tag.name ? (
                <FieldHint>{l("renameWarn", "Clicks before today stay under “{{old}}” in Results.", { old: tag.name })}</FieldHint>
              ) : null}
            </div>

            {kind === "new" && pick ? (
              <div className="space-y-2">
                <Label>{l("where", "Where")}</Label>
                <RadioGroup value={scope} onValueChange={(v) => setScope(v as "page" | "all")} className="grid gap-2">
                  {(["page", "all"] as const).map((s) => (
                    <label
                      key={s}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors",
                        scope === s ? "border-primary/40 bg-primary/5" : "hover:bg-muted/40",
                      )}
                    >
                      <RadioGroupItem value={s} />
                      {s === "page"
                        ? l("onlyOn", "Only on {{page}}", { page: wherePage(l, pages, pick.path) })
                        : l("everyPage", "On every page")}
                    </label>
                  ))}
                </RadioGroup>
              </div>
            ) : null}

            <Collapsible defaultOpen={events.length > 0} className="rounded-xl border">
              <CollapsibleTrigger className="group flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium">
                <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
                {l("alsoTell", "Also tell Google or Meta (optional)")}
                {events.length > 0 ? <Badge variant="secondary" className="ml-auto">{events.length}</Badge> : null}
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="border-t p-3">
                  <TrackingEditor rules={events} onChange={setEvents} canFireOnSubmit={false} flagEmpty={tried} />
                </div>
              </CollapsibleContent>
            </Collapsible>
          </>
        )}

        {errorText ? <p role="alert" className="text-sm text-destructive">{errorText}</p> : null}
        {full ? <p className="text-sm text-destructive">{l("full", "You count 30 buttons already. Stop counting one first.")}</p> : null}

        <div className="flex gap-2">
          {kind !== "repick" || pick ? (
            <Button type="submit" className="flex-1" disabled={saving || full}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {kind === "new" ? l("start", "Start counting") : kind === "edit" ? l("saveName", "Save") : l("useSpot", "Count it here")}
            </Button>
          ) : null}
          <Button type="button" variant="outline" className="flex-1" onClick={onCancel}>
            {t("common.cancel", "Cancel")}
          </Button>
        </div>

        {kind === "edit" && onStop ? (
          <Button type="button" variant="ghost" className="w-full text-destructive hover:text-destructive" onClick={onStop}>
            <Trash2 className="h-4 w-4" />
            {l("stopClicks", "Stop counting these clicks")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
