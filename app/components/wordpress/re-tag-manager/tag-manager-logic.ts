import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { extractErrorMessage } from "~/lib/api/axios-instance";
import {
  useWorkspacePluginSettings,
  useWorkspacePluginSettingsMutation,
} from "~/lib/hooks/useWorkspacePluginSettings";
import { useWorkspaceWpSite } from "~/lib/hooks/useWorkspaceWpSite";
import type { TmPage, TmTag } from "~/lib/wordpress/plugin-settings-types";
import { useAuthContext } from "~/providers/auth-provider";
import type { StatsParams } from "~/lib/api/website-stats";
import {
  GOAL_EXISTS,
  GOALS_FULL,
  createGoal,
  getEventCounts,
  goalKeys,
  listGoals,
  updateGoalEvent,
  type EventMatch,
  type WebsiteGoal,
} from "~/lib/api/website-goals";

/** Must match the plugin and the API. */
export const MAX_TAGS = 30;
export const MAX_NAME = 40;

const NAME_RE = new RegExp(`^[\\p{L}\\p{N}][\\p{L}\\p{N} \\-]{0,${MAX_NAME - 1}}$`, "u");

export type NameProblem = "empty" | "long" | "chars" | "reserved" | "taken" | null;

/**
 * Names the tracker already sends on its own (page views, downloads, 404s):
 * a tag with one of these would mix its clicks into those numbers.
 * Mirrors RESERVED_NAMES on the server and in the plugin.
 */
export const RESERVED_NAMES = ["pageview", "engagement", "file download", "404"];

export function isReservedName(name: string): boolean {
  return RESERVED_NAMES.includes(squashName(name).toLocaleLowerCase());
}

export function squashName(v: string): string {
  return v.replace(/\s+/gu, " ").trim();
}

/** Mirrors the server (wordpress-re-tag-manager.service nameProblem). */
export function nameProblem(raw: string, tags: TmTag[], ownId?: string | null): NameProblem {
  const name = squashName(raw);
  if (!name) return "empty";
  if ([...name].length > MAX_NAME) return "long";
  if (name.includes("--") || !NAME_RE.test(name)) return "chars";
  if (isReservedName(name)) return "reserved";
  const key = name.toLocaleLowerCase();
  if (tags.some((t) => t.id !== ownId && t.name.toLocaleLowerCase() === key)) return "taken";
  return null;
}

/** "→ Book a showroom visit!" → "Book a showroom visit": brackets and symbols out. */
export function nameFromText(text: string): string {
  const cleaned = text
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/[^\p{L}\p{N} -]/gu, " ")
    .replace(/-{2,}/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^-+|-+$/g, "")
    .trim();
  return [...cleaned].slice(0, MAX_NAME).join("").trim();
}

/** Tags that count on this page: picked here, or "on every page". */
export function tagsOnPage(tags: TmTag[], path: string): TmTag[] {
  return tags.filter((t) => t.scope === "all" || t.page === path);
}

export function pageTitle(pages: TmPage[] | undefined, path: string): string {
  const hit = pages?.find((p) => p.path === path);
  return hit?.title || path;
}

/** The parts a save sends: { upsert, remove } against the list on the site. */
/**
 * Where the owner left the preview (page + scroll), per site, for this
 * browser tab only: leaving Tag manager for another Website tab removes the
 * frame, so coming back reopens it there. A per-viewer convenience — storage
 * may be missing (private mode), so every access is guarded.
 */
export type PreviewSpot = { page: string; yPath: string; y: number };

const spotKey = (pluginUuid: string) => `retm-preview:${pluginUuid}`;

export function readPreviewSpot(pluginUuid: string | undefined): PreviewSpot | null {
  if (!pluginUuid || typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(spotKey(pluginUuid));
    const v = raw ? (JSON.parse(raw) as Partial<PreviewSpot>) : null;
    if (!v || typeof v.page !== "string" || !v.page.startsWith("/")) return null;
    return {
      page: v.page,
      yPath: typeof v.yPath === "string" ? v.yPath : v.page,
      y: typeof v.y === "number" && v.y > 0 ? Math.round(v.y) : 0,
    };
  } catch {
    return null;
  }
}

export function writePreviewSpot(pluginUuid: string | undefined, patch: Partial<PreviewSpot>): void {
  if (!pluginUuid || typeof window === "undefined") return;
  try {
    const now = readPreviewSpot(pluginUuid) ?? { page: "/", yPath: "/", y: 0 };
    window.sessionStorage.setItem(spotKey(pluginUuid), JSON.stringify({ ...now, ...patch }));
  } catch {
    /* storage off: the preview simply starts on the home page */
  }
}

export type TagChanges = { upsert?: Partial<TmTag>[]; remove?: string[] };

export type TagSaveError = { code?: string; name?: string };

function errorOf(err: unknown): TagSaveError {
  const data = (err as { response?: { data?: { code?: unknown; name?: unknown } } })?.response?.data;
  return {
    code: typeof data?.code === "string" ? data.code : undefined,
    name: typeof data?.name === "string" ? data.name : undefined,
  };
}

/** The last 30 days (today included) in the viewer's time zone. */
export function last30Days(now = new Date()): StatsParams {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Berlin";
  const day = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return { from: day(new Date(now.getTime() - 29 * 86_400_000)), to: day(now), tz, filters: [] };
}

/** The goal that counts exactly this click's name, if there is one. */
export function goalForName(goals: WebsiteGoal[] | undefined, name: string): WebsiteGoal | null {
  return (
    goals?.find((g) => {
      const m = g.match as EventMatch | undefined;
      return g.kind === "event" && !g.preset && m?.name === name && !m.prop;
    }) ?? null
  );
}

export type GoalResult = "added" | "exists" | "full" | "failed";

/**
 * The tags on the site and how to change them. Every save sends only what
 * changed; the API applies it to the list as it is on the site right now, so
 * two people editing at once don't erase each other's tags.
 */
export function useTagManager(pluginUuid: string | undefined) {
  const { t } = useTranslation();
  const siteQuery = useWorkspaceWpSite(true);
  const hasSite = !!siteQuery.data;
  const settings = useWorkspacePluginSettings(pluginUuid ?? "", hasSite && !!pluginUuid);
  const mutation = useWorkspacePluginSettingsMutation(pluginUuid ?? "");

  const raw = settings.data?.found ? (settings.data.settings as { tags?: unknown }) : null;
  const tags: TmTag[] = Array.isArray(raw?.tags) ? (raw.tags as TmTag[]) : [];

  const save = useCallback(
    (changes: TagChanges) => mutation.mutateAsync(changes as Record<string, unknown>),
    [mutation],
  );

  /** Save, then a toast with Undo (8 s); errors come back to the caller. */
  const saveWithUndo = useCallback(
    async (changes: TagChanges, message: string, undo: TagChanges, onUndo?: () => void) => {
      await save(changes);
      toast(message, {
        duration: 8000,
        action: {
          label: t("wordpress.reTagManager.undo", "Undo"),
          onClick: () => {
            save(undo)
              .then(() => onUndo?.())
              .catch((err) => toast.error(extractErrorMessage(err)));
          },
        },
      });
    },
    [save, t],
  );

  /* ── Numbers and goals (Results reads the same clicks by name) ── */

  const { currentWorkspace } = useAuthContext();
  const ws = currentWorkspace?.id ?? "";
  const tracked = currentWorkspace?.has_plausible_analytics ?? false;
  const qc = useQueryClient();
  const range = useMemo(() => last30Days(), []);
  const names = useMemo(() => [...new Set(tags.map((x) => x.name))].sort(), [tags]);

  const counts = useQuery({
    queryKey: goalKeys.eventCounts(ws, names, range),
    queryFn: () => getEventCounts(range, names),
    enabled: !!ws && tracked && names.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const goals = useQuery({
    queryKey: goalKeys.list(ws),
    queryFn: listGoals,
    enabled: !!ws,
    staleTime: 60_000,
    retry: false,
  });

  /** People who clicked in the last 30 days; null while unknown (never a false 0). */
  const peopleFor = useCallback(
    (name: string): number | null => {
      const rows = counts.data?.rows;
      if (!rows) return null;
      return rows.find((r) => r.name === name)?.visitors ?? 0;
    },
    [counts.data],
  );
  const goalFor = useCallback((name: string) => goalForName(goals.data, name), [goals.data]);
  const refreshGoals = useCallback(() => qc.invalidateQueries({ queryKey: goalKeys.all(ws) }), [qc, ws]);

  /** "Also show it in Your goals": an event goal with the same name. */
  const addGoal = useCallback(
    async (name: string): Promise<GoalResult> => {
      try {
        await createGoal({ label: name, kind: "event", match: { name } });
        return "added";
      } catch (err) {
        const { code } = errorOf(err);
        if (code === GOAL_EXISTS) return "exists";
        if (code === GOALS_FULL) return "full";
        return "failed";
      } finally {
        void refreshGoals();
      }
    },
    [refreshGoals],
  );

  /**
   * A renamed click: its goal (and the steps copying it) count the new name.
   * Reads the goals fresh: Undo runs this from a toast made before the
   * rename, when the cached list still had the goal under its old name.
   */
  const renameGoals = useCallback(
    async (oldName: string, newName: string) => {
      const current = await listGoals().catch(() => goals.data ?? []);
      const mine = current.filter((g) => goalForName([g], oldName));
      await Promise.all(
        mine.map((g) =>
          updateGoalEvent(g.id, {
            ...(g.label === oldName ? { label: newName } : {}),
            match: { name: newName },
          }).catch(() => undefined),
        ),
      );
      void refreshGoals();
    },
    [goals.data, refreshGoals],
  );

  return {
    siteQuery,
    hasSite,
    settings,
    tags,
    saving: mutation.isPending,
    save,
    saveWithUndo,
    errorOf,
    peopleFor,
    goalFor,
    addGoal,
    renameGoals,
  };
}
