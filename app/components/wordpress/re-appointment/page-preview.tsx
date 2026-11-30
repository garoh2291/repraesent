import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Monitor, RotateCw, Smartphone } from "lucide-react";
import { getWorkspaceCtaPreviewPage } from "~/lib/api/wordpress-hub";
import { extractErrorMessage } from "~/lib/api/axios-instance";
import type {
  CtaSiteButtonKind,
  ReAppointmentTarget,
} from "~/lib/wordpress/plugin-settings-types";
import { cn } from "~/lib/utils";
import { Button } from "~/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "~/components/ui/native-select";
import { buildPreviewDoc } from "./preview-script";

const MIN_HEIGHT = 420;
const MAX_HEIGHT = 20000;
const MOBILE_WIDTH = 390;

/** A button picked in the preview (preview-script `cta-preview-pick-button`). */
export type PickedSiteButton = {
  sel: string;
  label: string;
  href: string;
  kind: CtaSiteButtonKind;
};

const PICKED_KINDS: CtaSiteButtonKind[] = [
  "link",
  "phone",
  "email",
  "whatsapp",
  "button",
  "form",
];

export type PreviewMode = "view" | "spot" | "button";

/**
 * A copy of one page of the customer's website, downloaded by the API and
 * shown in a sandboxed frame (scripts of the site removed, our small picker
 * script added). Works on every site: no theme hooks, no framing rules, no
 * live-preview connection.
 *
 *  - "spot":   click any element → onPickSpot({ sel, desc })
 *  - "button": click a link/button → onPickButton({ sel, label, href, kind })
 *  - "view":   links switch the previewed page
 * `targets` + `buttonHtml` show our button where it is placed.
 */
export function PagePreview({
  pluginUuid,
  mode,
  targets = [],
  buttonHtml = "",
  onPickSpot,
  onPickButton,
}: {
  pluginUuid: string | undefined;
  mode: PreviewMode;
  targets?: ReAppointmentTarget[];
  buttonHtml?: string;
  onPickSpot?: (spot: { sel: string; desc: string }) => void;
  onPickButton?: (button: PickedSiteButton) => void;
}) {
  const { t } = useTranslation();
  const [path, setPath] = useState("/");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [height, setHeight] = useState(MIN_HEIGHT);
  const [ready, setReady] = useState(false);
  const [knownPaths, setKnownPaths] = useState<string[]>(["/"]);
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  const query = useQuery({
    queryKey: ["cta-preview-page", pluginUuid, path],
    queryFn: () => getWorkspaceCtaPreviewPage(pluginUuid as string, path),
    enabled: !!pluginUuid,
    staleTime: 5 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  // Pages offered in the picker: every same-site link seen so far.
  useEffect(() => {
    const links = query.data?.links ?? [];
    if (links.length === 0) return;
    setKnownPaths((prev) => {
      const next = new Set(prev);
      for (const l of links) if (next.size < 60) next.add(l);
      return [...next];
    });
  }, [query.data]);

  const doc = useMemo(
    () => (query.data ? buildPreviewDoc(query.data.html) : ""),
    [query.data],
  );

  useEffect(() => {
    setReady(false);
    setHeight(MIN_HEIGHT);
  }, [doc]);

  // Latest props in refs so the message listener binds once.
  const onPickSpotRef = useRef(onPickSpot);
  onPickSpotRef.current = onPickSpot;
  const onPickButtonRef = useRef(onPickButton);
  onPickButtonRef.current = onPickButton;

  const send = useMemo(
    () => () => {
      frameRef.current?.contentWindow?.postMessage(
        { type: "cta-preview-set", mode, targets, buttonHtml },
        "*",
      );
    },
    [mode, targets, buttonHtml],
  );
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      // The copy runs with an opaque origin: trust the window, not the origin.
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return;
      const data = (event.data ?? {}) as Record<string, unknown> & { type?: string };
      switch (data.type) {
        case "cta-preview-ready":
          setReady(true);
          applyHeight(data.height);
          sendRef.current();
          break;
        case "cta-preview-height":
          applyHeight(data.height);
          break;
        case "cta-preview-pick-spot": {
          const sel = String(data.sel ?? "").trim().slice(0, 500);
          if (sel) onPickSpotRef.current?.({ sel, desc: String(data.desc ?? "").slice(0, 120) });
          break;
        }
        case "cta-preview-pick-button": {
          const b = (data.button ?? {}) as Record<string, unknown>;
          const kind = String(b.kind ?? "link") as CtaSiteButtonKind;
          const picked: PickedSiteButton = {
            sel: String(b.sel ?? "").slice(0, 500),
            label: String(b.label ?? "").slice(0, 200),
            href: String(b.href ?? "").slice(0, 1000),
            kind: PICKED_KINDS.includes(kind) ? kind : "link",
          };
          if (picked.sel || picked.href || picked.label) onPickButtonRef.current?.(picked);
          break;
        }
        case "cta-preview-navigate": {
          const next = String(data.path ?? "");
          if (next.startsWith("/") && !next.startsWith("//")) setPath(next.slice(0, 500));
          break;
        }
        default:
          break;
      }
      function applyHeight(value: unknown) {
        const n = Number(value);
        if (Number.isFinite(n) && n > 0) {
          setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, n)));
        }
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Push mode / placed spots / button looks whenever they change.
  useEffect(() => {
    if (ready) send();
  }, [ready, send]);

  const pathOptions = knownPaths.includes(path) ? knownPaths : [path, ...knownPaths];

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2">
        <NativeSelect
          aria-label={t("wordpress.cta.previewPage", "Page")}
          className="h-8 min-w-0 flex-1 text-xs sm:max-w-xs"
          value={path}
          onChange={(e) => setPath(e.target.value)}
        >
          {pathOptions.map((p) => (
            <NativeSelectOption key={p} value={p}>
              {p === "/" ? t("wordpress.cta.previewHome", "Home page") : p}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={t("wordpress.cta.previewReload", "Load the page again")}
          onClick={() => void query.refetch()}
        >
          <RotateCw className="h-4 w-4" />
        </Button>
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant={device === "desktop" ? "secondary" : "ghost"}
            size="icon"
            className="h-8 w-8"
            aria-label={t("wordpress.reAppointment.deviceDesktop", "Desktop")}
            aria-pressed={device === "desktop"}
            onClick={() => setDevice("desktop")}
          >
            <Monitor className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant={device === "mobile" ? "secondary" : "ghost"}
            size="icon"
            className="h-8 w-8"
            aria-label={t("wordpress.reAppointment.deviceMobile", "Mobile")}
            aria-pressed={device === "mobile"}
            onClick={() => setDevice("mobile")}
          >
            <Smartphone className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="relative h-[560px] overflow-auto bg-muted/20">
        {query.isFetching || (doc && !ready) ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-background/70 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("wordpress.cta.previewLoading", "Loading a copy of your page…")}
          </div>
        ) : null}
        {query.isError ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
            <p>
              {t(
                "wordpress.cta.previewFailed",
                "We couldn't load this page of your website. Please try again, or pick another page.",
              )}
            </p>
            <p className="text-xs">{extractErrorMessage(query.error)}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t("wordpress.cta.previewRetry", "Try again")}
            </Button>
          </div>
        ) : doc ? (
          <iframe
            ref={frameRef}
            srcDoc={doc}
            title={t("wordpress.cta.previewTitle", "Copy of your website page")}
            sandbox="allow-scripts"
            className={cn(
              "block border-0 bg-white transition-[width] duration-200",
              device === "mobile" ? "mx-auto shadow-sm" : "w-full",
            )}
            style={{
              height,
              width: device === "mobile" ? MOBILE_WIDTH : undefined,
            }}
          />
        ) : null}
      </div>

      <div className="border-t px-3 py-2 text-xs text-muted-foreground">
        {mode === "spot"
          ? t(
              "wordpress.cta.previewHintSpot",
              "Click the spot on the page where the button should go.",
            )
          : mode === "button"
            ? t(
                "wordpress.cta.pickerPickButtonHint",
                "Click the button on your website you want to send events for.",
              )
            : t(
                "wordpress.cta.previewHintView",
                "A copy of your page. Click a link to look at another page.",
              )}
      </div>
    </div>
  );
}
