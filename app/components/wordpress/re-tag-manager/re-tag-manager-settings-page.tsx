import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Info, Monitor, MousePointerClick, Navigation, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { extractErrorMessage } from "~/lib/api/axios-instance";
import { getTagManagerPages } from "~/lib/api/wordpress-hub";
import type { TmTag } from "~/lib/wordpress/plugin-settings-types";
import { cn } from "~/lib/utils";
import { Button } from "~/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "~/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { Drawer, DrawerContent, DrawerTitle } from "~/components/ui/drawer";
import { PluginSettingsLoadingPage, ServicePauseToggle } from "~/components/wordpress/plugin-settings-chrome";
import { PageShell, SectionCard } from "~/components/wordpress/fields";
import { MAX_TAGS, pageTitle, readPreviewSpot, squashName, useTagManager, writePreviewSpot } from "./tag-manager-logic";
import { SiteFrame, type FramePick } from "./site-frame";
import { TagForm, TagList, type TagFormValues } from "./tag-panel";

type Panel =
  | { kind: "list" }
  | { kind: "new"; pick: FramePick }
  | { kind: "edit"; tagId: string }
  | { kind: "repick"; tagId: string; pick: FramePick | null };

const WIDE_QUERY = "(min-width: 1024px)";

function useWide(): boolean {
  const [wide, setWide] = useState(() => typeof window === "undefined" || window.matchMedia(WIDE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(WIDE_QUERY);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

/**
 * Website → Tag manager, inside the dashboard: the owner's website on the
 * left (pick a button right there), what they count on the right. On phones
 * the website comes first and the form opens in the app's bottom drawer.
 */
export function ReTagManagerSettingsPage() {
  const { t } = useTranslation();
  const l = (key: string, def: string, vars?: Record<string, unknown>) =>
    t(`wordpress.reTagManager.${key}`, { defaultValue: def, ...vars });
  const { pluginUuid } = useParams<{ pluginUuid: string }>();
  const [params, setParams] = useSearchParams();
  const tm = useTagManager(pluginUuid);
  const wide = useWide();

  const pagesQuery = useQuery({
    queryKey: ["tag-manager-pages", pluginUuid],
    queryFn: () => getTagManagerPages(pluginUuid as string),
    enabled: tm.hasSite && !!pluginUuid,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const pages = pagesQuery.data?.pages;

  // Coming back from another Website tab: reopen the page (and scroll) the
  // owner left, unless the address names a page itself.
  const [startSpot] = useState(() => readPreviewSpot(pluginUuid));
  const [requested, setRequested] = useState(() => params.get("page") || startSpot?.page || "/");
  const [restore] = useState(() => {
    const page = params.get("page") || startSpot?.page || "/";
    return startSpot && startSpot.y > 0 && startSpot.yPath === page && !params.get("tag") ? { path: page, y: startSpot.y } : null;
  });
  const [shownPath, setShownPath] = useState(requested);
  useEffect(() => {
    writePreviewSpot(pluginUuid, { page: shownPath });
  }, [pluginUuid, shownPath]);
  const rememberScroll = useCallback(
    (path: string, y: number) => writePreviewSpot(pluginUuid, { yPath: path, y }),
    [pluginUuid],
  );
  const [mode, setMode] = useState<"pick" | "browse">("pick");
  const [view, setView] = useState<"desktop" | "phone">("desktop");
  const [isCopy, setIsCopy] = useState(false);
  const [panel, setPanel] = useState<Panel>(() => {
    const repick = params.get("repick");
    return repick ? { kind: "repick", tagId: repick, pick: null } : { kind: "list" };
  });
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(() => {
    const id = params.get("tag");
    return id ? { id, n: 1 } : null;
  });
  const [pendingNav, setPendingNav] = useState<string | null>(null);
  const [pageMenu, setPageMenu] = useState(false);
  // The name being typed in the form, shown under the picked button.
  const [draftName, setDraftName] = useState("");

  // Keep the address in step, so a link / reload / back lands on the same page.
  useEffect(() => {
    const next = new URLSearchParams(params);
    if (requested === "/") next.delete("page");
    else next.set("page", requested);
    next.delete("tag");
    next.delete("repick");
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requested]);

  const dirty = panel.kind === "new" || (panel.kind === "repick" && !!panel.pick);

  const toList = useCallback(() => {
    setPanel({ kind: "list" });
    setPendingNav(null);
    setDraftName("");
  }, []);

  function goTo(path: string) {
    setPageMenu(false);
    if (path === requested && path === shownPath) return;
    if (dirty) {
      setPendingNav(path);
      return;
    }
    setPanel((p) => (p.kind === "repick" ? p : { kind: "list" }));
    setRequested(path);
  }

  // Escape: back to the list.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !pageMenu && panel.kind !== "list") toList();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pageMenu, panel.kind, toList]);

  const onPick = useCallback(
    (pick: FramePick) => {
      setPanel((current) => {
        if (current.kind === "repick") return { ...current, pick };
        if (pick.tagId && tm.tags.some((x) => x.id === pick.tagId)) return { kind: "edit", tagId: pick.tagId };
        return { kind: "new", pick };
      });
    },
    [tm.tags],
  );

  const openTag = useCallback(
    (tag: TmTag) => {
      const page = tag.scope === "all" ? shownPath : tag.page;
      if (page !== requested) setRequested(page);
      setPanel({ kind: "edit", tagId: tag.id });
      setFocus((f) => ({ id: tag.id, n: (f?.n ?? 0) + 1 }));
    },
    [shownPath, requested],
  );

  const repickTag = useCallback(
    (tag: TmTag) => {
      if (tag.page !== requested) setRequested(tag.page);
      setMode("pick");
      setPanel({ kind: "repick", tagId: tag.id, pick: null });
    },
    [requested],
  );

  const frameTags = useMemo(
    () => tm.tags.map((x) => ({ id: x.id, name: x.name, sel: x.selector, scope: x.scope, page: x.page })),
    [tm.tags],
  );
  const picked = panel.kind === "new" ? panel.pick.sel : panel.kind === "repick" ? panel.pick?.sel ?? null : null;
  const selected = panel.kind === "edit" || panel.kind === "repick" ? panel.tagId : null;

  if (tm.siteQuery.isLoading || tm.settings.isLoading) return <PluginSettingsLoadingPage />;

  /* ── Saving ──────────────────────────────────────────────────────────── */

  async function submit(values: TagFormValues) {
    if (panel.kind === "new") {
      const id = crypto.randomUUID();
      await tm.saveWithUndo(
        {
          upsert: [
            {
              id,
              name: values.name,
              selector: panel.pick.sel,
              text: panel.pick.text,
              kind: panel.pick.kind,
              scope: values.scope,
              page: panel.pick.path,
              events: values.events,
            },
          ],
        },
        l("counting", "Counting “{{name}}”. Live on your website within a minute.", { name: values.name }),
        { remove: [id] },
      );
    } else if (panel.kind === "edit") {
      const tag = tm.tags.find((x) => x.id === panel.tagId);
      if (!tag) return toList();
      await tm.saveWithUndo(
        { upsert: [{ id: tag.id, name: values.name, events: values.events }] },
        values.name !== tag.name ? l("renamed", "Renamed to “{{name}}”.", { name: values.name }) : l("saved", "Saved."),
        { upsert: [{ id: tag.id, name: tag.name, events: tag.events }] },
      );
    } else if (panel.kind === "repick" && panel.pick) {
      const tag = tm.tags.find((x) => x.id === panel.tagId);
      if (!tag) return toList();
      await tm.saveWithUndo(
        { upsert: [{ id: tag.id, name: tag.name, selector: panel.pick.sel, text: panel.pick.text, kind: panel.pick.kind, page: panel.pick.path }] },
        l("counting", "Counting “{{name}}”. Live on your website within a minute.", { name: tag.name }),
        { upsert: [{ id: tag.id, name: tag.name, selector: tag.selector, text: tag.text, kind: tag.kind, page: tag.page }] },
      );
    }
    toList();
  }

  function stop(tag: TmTag) {
    tm.saveWithUndo(
      { remove: [tag.id] },
      l("stopped", "Stopped counting “{{name}}”. Earlier clicks stay in Results.", { name: tag.name }),
      { upsert: [tag] },
    )
      .then(toList)
      .catch((err) => toast.error(extractErrorMessage(err)));
  }

  /* ── Pieces ──────────────────────────────────────────────────────────── */

  const editTag = panel.kind === "edit" || panel.kind === "repick" ? tm.tags.find((x) => x.id === panel.tagId) ?? null : null;

  const guard = pendingNav ? (
    <div className="m-5 mb-0 flex flex-col gap-2.5 rounded-xl bg-secondary/60 p-3">
      <p className="text-sm">
        {l("unsaved", "You haven't saved “{{name}}”. Leave without counting it?", {
          name: panel.kind === "new" ? squashName(panel.pick.text) || l("untitled", "this button") : editTag?.name ?? "",
        })}
      </p>
      <div className="flex gap-2">
        <Button size="sm" className="flex-1" onClick={() => setPendingNav(null)}>
          {l("keepEditing", "Keep editing")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="flex-1"
          onClick={() => {
            const go = pendingNav;
            toList();
            if (go) setRequested(go);
          }}
        >
          {l("leave", "Leave")}
        </Button>
      </div>
    </div>
  ) : null;

  const form =
    panel.kind === "list" ? null : (
      <TagForm
        key={panel.kind === "new" ? `new:${panel.pick.sel}` : `${panel.kind}:${panel.tagId}:${panel.kind === "repick" ? panel.pick?.sel ?? "" : ""}`}
        kind={panel.kind}
        pick={panel.kind === "new" ? panel.pick : panel.kind === "repick" ? panel.pick : null}
        tag={editTag}
        tags={tm.tags}
        pages={pages}
        saving={tm.saving}
        onSubmit={submit}
        onCancel={toList}
        onStop={editTag && panel.kind === "edit" ? () => stop(editTag) : undefined}
        errorOf={tm.errorOf}
        onDraftName={setDraftName}
      />
    );

  const list = (
    <TagList tags={tm.tags} pages={pages} shownPath={shownPath} onOpen={openTag} onRepick={repickTag} />
  );

  const currentTitle = shownPath === "/" ? l("homePage", "Home page") : pageTitle(pages, shownPath);

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5 sm:px-4">
      <Popover open={pageMenu} onOpenChange={setPageMenu}>
        <PopoverTrigger asChild>
          <Button variant="outline" role="combobox" aria-expanded={pageMenu} className="h-10 min-w-0 flex-1 justify-between sm:max-w-xs">
            <span className="min-w-0 truncate text-left">
              {currentTitle}
              <span className="ml-2 font-mono text-xs text-muted-foreground">{shownPath}</span>
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0" align="start">
          <Command>
            <CommandInput placeholder={l("searchPages", "Find a page")} />
            <CommandList>
              <CommandEmpty>{l("noPages", "No page found.")}</CommandEmpty>
              {(pages ?? [{ id: 0, title: l("homePage", "Home page"), path: "/", home: true }]).map((p) => {
                const n = tm.tags.filter((x) => x.scope !== "all" && x.page === p.path).length;
                return (
                  <CommandItem key={`${p.id}-${p.path}`} value={`${p.title} ${p.path}`} onSelect={() => goTo(p.path)} className="min-h-11">
                    <Check className={cn("h-4 w-4", p.path === shownPath ? "opacity-100" : "opacity-0")} />
                    <span className="min-w-0 flex-1 truncate">{p.home ? l("homePage", "Home page") : p.title}</span>
                    {n > 0 ? (
                      <span className="rounded-full bg-secondary/70 px-2 text-xs">{l("pageCounted", "{{count}} counted", { count: n })}</span>
                    ) : null}
                  </CommandItem>
                );
              })}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      <ToggleGroup
        type="single"
        variant="outline"
        value={mode}
        onValueChange={(v) => v && setMode(v as "pick" | "browse")}
        aria-label={l("modeLabel", "Mode")}
      >
        <ToggleGroupItem value="pick" className="h-10 gap-1.5 px-3">
          <MousePointerClick className="h-4 w-4" />
          {l("modePick", "Pick")}
        </ToggleGroupItem>
        <ToggleGroupItem value="browse" className="h-10 gap-1.5 px-3">
          <Navigation className="h-4 w-4" />
          {l("modeBrowse", "Browse")}
        </ToggleGroupItem>
      </ToggleGroup>

      {wide ? (
        <ToggleGroup
          type="single"
          variant="outline"
          value={view}
          onValueChange={(v) => v && setView(v as "desktop" | "phone")}
          aria-label={l("viewLabel", "View")}
          className="ml-auto"
        >
          <ToggleGroupItem value="desktop" className="h-10 w-10" aria-label={l("viewDesktop", "Computer")}>
            <Monitor className="h-4 w-4" />
          </ToggleGroupItem>
          <ToggleGroupItem value="phone" className="h-10 w-10" aria-label={l("viewPhone", "Phone")}>
            <Smartphone className="h-4 w-4" />
          </ToggleGroupItem>
        </ToggleGroup>
      ) : null}
    </div>
  );

  const hint = (
    <div className="flex items-start gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>
        {mode === "pick"
          ? panel.kind === "repick" && !panel.pick
            ? l("repickHint", "Click the button that does the same job as “{{name}}”.", { name: editTag?.name ?? "" })
            : l("pickHint", "Outlined buttons and links can be counted. Click one.")
          : l("browseHint", "Links work like on your website, so you can go to any page.")}
        {isCopy ? ` ${l("copyHintShort", "This is a copy of your page: your website doesn't allow being shown inside another site.")}` : ""}
      </span>
    </div>
  );

  const site = (
    <SectionCard className="flex flex-col">
      {toolbar}
      <SiteFrame
        pluginUuid={pluginUuid as string}
        requested={requested}
        onNavigate={(p) => goTo(p)}
        onShownPath={setShownPath}
        onPick={onPick}
        onCopyChange={setIsCopy}
        mode={mode}
        view={wide ? view : "desktop"}
        tags={frameTags}
        picked={picked}
        selected={selected}
        draftName={panel.kind === "new" || panel.kind === "edit" ? draftName : ""}
        restore={restore}
        onScroll={rememberScroll}
        focus={focus}
        className={wide ? "h-[calc(100dvh-19rem)] min-h-[520px]" : "h-[70vh] min-h-[380px]"}
      />
      {hint}
    </SectionCard>
  );

  const counter = l("counter", "{{count}} of {{max}}", { count: tm.tags.length, max: MAX_TAGS });

  return (
    <PageShell width="full" className="py-4! sm:py-6!">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between app-fade-up">
        <div className="min-w-0 space-y-1">
          <h1 className="title-display text-[26px] font-semibold text-foreground sm:text-[30px]">{l("title", "Tag manager")}</h1>
          <p className="max-w-[60ch] text-sm text-muted-foreground">
            {l("intro", "Count clicks on any button or link of your website. Pick it on your page, give it a name, and the clicks show up in Results.")}
          </p>
        </div>
        {pluginUuid ? <ServicePauseToggle pluginUuid={pluginUuid} /> : null}
      </div>

      {!tm.hasSite ? (
        <div className="rounded-2xl border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          {t("wordpress.reAppointment.noSite", "This workspace doesn't have a WordPress site connected yet.")}
        </div>
      ) : wide ? (
        <div className="grid grid-cols-[minmax(0,1fr)_360px] items-start gap-4 xl:gap-6 app-fade-up app-fade-up-d1">
          {site}
          <SectionCard className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto overscroll-contain">
            {panel.kind === "list" ? (
              <div className="flex items-baseline justify-between gap-3 border-b px-5 py-3.5">
                <h2 className="text-sm font-semibold">{l("listTitle", "Clicks you count")}</h2>
                <span className="text-xs tabular-nums text-muted-foreground">{counter}</span>
              </div>
            ) : null}
            {guard}
            {form ?? list}
          </SectionCard>
        </div>
      ) : (
        <div className="space-y-6 app-fade-up app-fade-up-d1">
          {site}
          <SectionCard>
            <div className="flex items-baseline justify-between gap-3 border-b px-5 py-3.5">
              <h2 className="text-sm font-semibold">{l("listTitle", "Clicks you count")}</h2>
              <span className="text-xs tabular-nums text-muted-foreground">{counter}</span>
            </div>
            {list}
          </SectionCard>
          <Drawer open={panel.kind !== "list"} onOpenChange={(open) => !open && toList()}>
            <DrawerContent className="max-h-[85vh]">
              <DrawerTitle className="sr-only">{l("title", "Tag manager")}</DrawerTitle>
              <div className="overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom,0px)]">
                {guard}
                {form}
              </div>
            </DrawerContent>
          </Drawer>
        </div>
      )}
    </PageShell>
  );
}
