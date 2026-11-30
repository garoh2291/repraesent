import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { getTagPageCopy, getTagPickerUrl } from "~/lib/api/wordpress-hub";
import { cn } from "~/lib/utils";
import { Button } from "~/components/ui/button";

/** How long the live site has to say hello before we show the page copy. */
const LIVE_READY_TIMEOUT_MS = 8000;

export type FramePick = {
  sel: string;
  matches: number;
  text: string;
  kind: "button" | "link";
  inChrome: boolean;
  path: string;
  tagId: string | null;
};

export type FrameTag = { id: string; name: string; sel: string; scope: "page" | "all"; page: string };

/** Accept a frame origin that differs only by www / http→https (canonical redirects). */
function sameSite(expected: string, actual: string): boolean {
  if (expected === actual) return true;
  try {
    const e = new URL(expected);
    const a = new URL(actual);
    const bare = (h: string) => h.toLowerCase().replace(/^www\./, "");
    return bare(e.hostname) === bare(a.hostname) && e.port === a.port;
  } catch {
    return false;
  }
}

/**
 * The owner's website inside the page: live in a signed frame (the plugin's
 * picker mode), or — when the site refuses to be framed — a copy downloaded
 * by our API, in a sandboxed frame. Both run the plugin's picker.js and speak
 * the same messages.
 */
export function SiteFrame({
  pluginUuid,
  requested,
  onNavigate,
  onShownPath,
  onPick,
  onCopyChange,
  mode,
  view,
  tags,
  picked,
  selected,
  draftName = "",
  restore = null,
  onScroll,
  focus,
  bottomInset = 0,
  className,
}: {
  pluginUuid: string;
  /** The page to show. */
  requested: string;
  /** The copy asks to open another page (links in Browse). */
  onNavigate: (path: string) => void;
  /** Where the frame is now (live Browse navigates by itself). */
  onShownPath: (path: string) => void;
  onPick: (pick: FramePick) => void;
  onCopyChange?: (copy: boolean) => void;
  mode: "pick" | "browse";
  view: "desktop" | "phone";
  tags: FrameTag[];
  picked: string | null;
  selected: string | null;
  /** The name typed in the form: drawn under the picked (or edited) button. */
  draftName?: string;
  /** Scroll back here when this page first opens (once per visit). */
  restore?: { path: string; y: number } | null;
  /** Where the owner scrolled to, so it can be restored later. */
  onScroll?: (path: string, y: number) => void;
  /** Scroll to a tag and flash it; `n` makes the same id fire again. */
  focus: { id: string; n: number } | null;
  bottomInset?: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const [useCopy, setUseCopy] = useState(false);
  const [ready, setReady] = useState(false);
  // Counts every "ready": a page the frame opened by itself (Browse → a link)
  // starts a fresh picker in its default mode, so it must hear mode, tags and
  // inset again even though the frame was already ready.
  const [loads, setLoads] = useState(0);
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  const urlQuery = useQuery({
    queryKey: ["tag-picker-url", pluginUuid, requested],
    queryFn: () => getTagPickerUrl(pluginUuid, origin, requested),
    enabled: !useCopy,
    staleTime: 10 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const copyQuery = useQuery({
    queryKey: ["tag-page-copy", pluginUuid, requested],
    queryFn: () => getTagPageCopy(pluginUuid, origin, requested),
    enabled: useCopy,
    staleTime: 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (urlQuery.isError) setUseCopy(true);
  }, [urlQuery.isError]);
  useEffect(() => {
    onCopyChange?.(useCopy);
  }, [useCopy, onCopyChange]);

  const liveUrl = !useCopy ? urlQuery.data?.picker_url ?? null : null;
  const copyHtml = useCopy ? copyQuery.data?.html ?? null : null;
  const frameKey = useCopy ? `copy:${requested}:${copyQuery.dataUpdatedAt}` : `live:${liveUrl}`;

  // A new frame (another live link, or another page copy) starts unready.
  useEffect(() => {
    setReady(false);
  }, [frameKey]);

  // A live frame that never says "ready" was refused → page copy. Once it
  // has said ready, the timer is gone: a working live frame stays live.
  useEffect(() => {
    if (useCopy || !liveUrl || ready) return;
    const timer = setTimeout(() => setUseCopy(true), LIVE_READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [liveUrl, useCopy, ready]);

  const post = useCallback(
    (msg: Record<string, unknown>) => {
      const win = frameRef.current?.contentWindow;
      if (!win) return;
      let target = "*";
      if (!useCopy && liveUrl) {
        try {
          target = new URL(liveUrl).origin;
        } catch {
          target = "*";
        }
      }
      win.postMessage(msg, target);
    },
    [useCopy, liveUrl],
  );

  const cb = useRef({ onPick, onShownPath, onNavigate, onScroll });
  cb.current = { onPick, onShownPath, onNavigate, onScroll };
  // Only the first page that opens gets the remembered scroll; pages reached
  // by Browse afterwards start at the top like for any visitor.
  const restoreRef = useRef(restore);
  const restoreDone = useRef(false);
  const focusRef = useRef(focus);
  focusRef.current = focus;

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      const frame = frameRef.current;
      if (!frame || e.source !== frame.contentWindow) return;
      if (!useCopy && liveUrl && !sameSite(new URL(liveUrl).origin, e.origin)) return;
      const d = (e.data ?? {}) as Record<string, unknown> & { type?: string };
      switch (d.type) {
        case "retm-ready":
          setReady(true);
          setLoads((n) => n + 1);
          if (typeof d.path === "string") cb.current.onShownPath(d.path);
          if (!restoreDone.current) {
            restoreDone.current = true;
            const r = restoreRef.current;
            if (r && r.y > 0 && r.path === d.path && !focusRef.current) post({ type: "retm-scroll-to", y: r.y });
          }
          if (focusRef.current) post({ type: "retm-focus", id: focusRef.current.id });
          break;
        case "retm-scroll":
          if (typeof d.path === "string" && typeof d.y === "number") cb.current.onScroll?.(d.path, d.y);
          break;
        case "retm-path":
          if (typeof d.path === "string") cb.current.onShownPath(d.path);
          break;
        case "retm-navigate":
          if (typeof d.path === "string" && d.path.startsWith("/")) cb.current.onNavigate(d.path);
          break;
        case "retm-pick":
          cb.current.onPick({
            sel: String(d.sel ?? "").slice(0, 500),
            matches: Math.max(1, Number(d.matches) || 1),
            text: String(d.text ?? "").slice(0, 200),
            kind: d.kind === "link" ? "link" : "button",
            inChrome: d.in_chrome === true,
            path: typeof d.path === "string" ? d.path : "/",
            tagId: typeof d.tag_id === "string" ? d.tag_id : null,
          });
          break;
        default:
          break;
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [useCopy, liveUrl, post]);

  const tagsKey = useMemo(() => JSON.stringify(tags), [tags]);
  useEffect(() => {
    if (!ready) return;
    post({ type: "retm-mode", mode });
    post({ type: "retm-tags", tags: JSON.parse(tagsKey), picked, selected, name: draftName });
  }, [ready, loads, mode, tagsKey, picked, selected, draftName, post]);

  useEffect(() => {
    if (ready && focus) post({ type: "retm-focus", id: focus.id });
  }, [ready, focus, post]);

  useEffect(() => {
    if (ready) post({ type: "retm-inset", bottom: Math.round(bottomInset) });
  }, [ready, loads, bottomInset, post]);

  const loading = (useCopy ? copyQuery.isFetching : urlQuery.isFetching) || ((liveUrl || copyHtml) && !ready);
  const failed = useCopy && copyQuery.isError;

  return (
    <div className={cn("relative overflow-hidden bg-muted/40", className)}>
      <div
        className={cn(
          "mx-auto h-full overflow-hidden bg-white transition-[max-width] duration-200",
          view === "phone" ? "max-w-[390px] border-x" : "max-w-none",
        )}
      >
        {loading && !failed ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-background/70 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("wordpress.reTagManager.loading", "Opening your website…")}
          </div>
        ) : null}
        {failed ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
            <p>{t("wordpress.reTagManager.loadFailed", "We couldn't open this page of your website. Try again, or pick another page.")}</p>
            <Button variant="outline" size="sm" onClick={() => void copyQuery.refetch()}>
              {t("wordpress.reTagManager.retry", "Try again")}
            </Button>
          </div>
        ) : useCopy && copyHtml ? (
          <iframe
            key={frameKey}
            ref={frameRef}
            srcDoc={copyHtml}
            sandbox="allow-scripts"
            title={t("wordpress.reTagManager.frameTitle", "Your website")}
            className="block h-full w-full border-0"
          />
        ) : !useCopy && liveUrl ? (
          <iframe
            key={frameKey}
            ref={frameRef}
            src={liveUrl}
            sandbox="allow-scripts allow-same-origin allow-forms"
            title={t("wordpress.reTagManager.frameTitle", "Your website")}
            className="block h-full w-full border-0"
          />
        ) : null}
      </div>
    </div>
  );
}
