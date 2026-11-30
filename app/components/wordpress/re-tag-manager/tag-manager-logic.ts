import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { extractErrorMessage } from "~/lib/api/axios-instance";
import {
  useWorkspacePluginSettings,
  useWorkspacePluginSettingsMutation,
} from "~/lib/hooks/useWorkspacePluginSettings";
import { useWorkspaceWpSite } from "~/lib/hooks/useWorkspaceWpSite";
import type { TmPage, TmTag } from "~/lib/wordpress/plugin-settings-types";

/** Must match the plugin and the API. */
export const MAX_TAGS = 30;
export const MAX_NAME = 40;

const NAME_RE = new RegExp(`^[\\p{L}\\p{N}][\\p{L}\\p{N} \\-]{0,${MAX_NAME - 1}}$`, "u");

export type NameProblem = "empty" | "long" | "chars" | "taken" | null;

export function squashName(v: string): string {
  return v.replace(/\s+/gu, " ").trim();
}

/** Mirrors the server (wordpress-re-tag-manager.service nameProblem). */
export function nameProblem(raw: string, tags: TmTag[], ownId?: string | null): NameProblem {
  const name = squashName(raw);
  if (!name) return "empty";
  if ([...name].length > MAX_NAME) return "long";
  if (name.includes("--") || !NAME_RE.test(name)) return "chars";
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
    async (changes: TagChanges, message: string, undo: TagChanges) => {
      await save(changes);
      toast(message, {
        duration: 8000,
        action: {
          label: t("wordpress.reTagManager.undo", "Undo"),
          onClick: () => {
            save(undo).catch((err) => toast.error(extractErrorMessage(err)));
          },
        },
      });
    },
    [save, t],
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
  };
}
