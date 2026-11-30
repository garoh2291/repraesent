import { useCallback, useRef, useState } from "react";
import {
  scanWorkspaceCtaSite,
  type CtaScannedPage,
} from "~/lib/api/wordpress-hub";
import type { CtaSiteButton } from "~/lib/wordpress/plugin-settings-types";

/** A button on at least this share of the pages counts as "on every page". */
const SITEWIDE_SHARE = 0.8;

type ScannedButton = CtaScannedPage["buttons"][number];

export type ScanOutcome = {
  pagesScanned: number;
  found: CtaSiteButton[];
};

/**
 * A short stable key for a button: same kind + link + text → same key, so a
 * re-scan finds the button again and keeps the events on it.
 */
export function siteButtonKey(
  kind: string,
  href: string,
  label: string,
): string {
  const text = `${kind}|${href}|${href ? "" : label.toLowerCase()}`;
  // FNV-1a, 2 × 32 bit: short, stable, no crypto needed.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x811c9dc5) >>> 0;
  }
  return `b${h1.toString(36)}${h2.toString(36)}`;
}

/**
 * Two buttons with the same link but different texts are different buttons
 * ("Call us" in the header, "Book a call" lower down), so the text joins the
 * key only when the link alone would merge them. Done after the scan, when
 * every button is known.
 */
function keyFor(b: ScannedButton, hrefTexts: Map<string, Set<string>>): string {
  const texts = b.href ? hrefTexts.get(b.href) : undefined;
  const label = texts && texts.size > 1 ? b.label : "";
  return siteButtonKey(b.kind, b.href, b.href ? label : b.label);
}

/**
 * The pages the API read → one list of buttons: the same button on several
 * pages, or in several languages, is one entry.
 */
export function groupScan(results: CtaScannedPage[], now: string): ScanOutcome {
  const hrefTexts = new Map<string, Set<string>>();
  for (const page of results) {
    for (const b of page.buttons) {
      if (!b.href) continue;
      const set = hrefTexts.get(b.href) ?? new Set<string>();
      set.add(b.label);
      hrefTexts.set(b.href, set);
    }
  }

  const grouped = new Map<string, CtaSiteButton>();
  // A button without a link on a translated page ("Invia la richiesta") is
  // the source page's button in another language: same place on the page.
  // Source pages go first so their wording names the button.
  const bySel = new Map<string, string>();
  const ordered = [
    ...results.filter((r) => !r.lang),
    ...results.filter((r) => r.lang),
  ];
  for (const page of ordered) {
    for (const b of page.buttons) {
      const selKey = `${b.kind}|${b.sel}`;
      const key =
        !b.href && page.lang && b.sel && bySel.has(selKey)
          ? (bySel.get(selKey) as string)
          : keyFor(b, hrefTexts);
      if (!b.href && b.sel && !page.lang && !bySel.has(selKey)) {
        bySel.set(selKey, key);
      }
      const existing = grouped.get(key);
      if (existing) {
        if (!existing.pages.includes(page.url)) existing.pages.push(page.url);
        continue;
      }
      grouped.set(key, {
        key,
        kind: b.kind,
        label: b.label,
        href: b.href,
        sel: b.sel,
        pages: [page.url],
        sitewide: false,
        source: "scan",
        status: "found",
        last_seen: now,
        tracking: [],
      });
    }
  }

  // Language versions of a page report the same (prefix-free) path, so
  // "on every page" is measured against distinct pages, not page loads.
  const scanned = new Set(
    results.filter((r) => !r.notFound).map((r) => r.url),
  ).size;
  const found = [...grouped.values()].map((b) => ({
    ...b,
    sitewide: scanned >= 3 && b.pages.length / scanned >= SITEWIDE_SHARE,
    pages: b.pages.slice(0, 50),
  }));

  return { pagesScanned: scanned, found };
}

/**
 * Merge a scan into the saved list. Found buttons are (re)stamped; a saved
 * button the scan didn't see is kept as "missing" when it carries events or
 * was picked by hand (so nothing the customer set up silently disappears),
 * and dropped otherwise.
 */
export function mergeScan(
  saved: CtaSiteButton[],
  found: CtaSiteButton[],
): CtaSiteButton[] {
  const byKey = new Map(saved.map((b) => [b.key, b]));
  // Fallback match when a key moved (a second button with the same link
  // appeared, so the text joined the key): same kind, link and text.
  const look = (b: Pick<CtaSiteButton, "kind" | "href" | "label">) =>
    `${b.kind}|${b.href}|${b.label.toLowerCase()}`;
  const byLook = new Map(saved.map((b) => [look(b), b]));
  const used = new Set<string>();

  const out: CtaSiteButton[] = found.map((b) => {
    const prev = byKey.get(b.key) ?? byLook.get(look(b));
    if (!prev || used.has(prev.key)) return b;
    used.add(prev.key);
    return { ...b, tracking: prev.tracking, source: prev.source };
  });
  for (const prev of saved) {
    if (used.has(prev.key)) continue;
    if (prev.tracking.length > 0 || prev.source === "pick") {
      // Keep it, unless a found button already took its key.
      if (out.some((b) => b.key === prev.key)) continue;
      out.push({ ...prev, status: "missing" });
    }
  }
  return out;
}

/**
 * Look through the customer's website for its buttons. The API downloads the
 * pages itself (up to 25, following the site's own links; Firecrawl when the
 * site blocks a direct download), so it works on every site — no frame, no
 * live-preview connection needed. Nothing is saved here.
 */
export function useSiteScan(pluginUuid: string | undefined) {
  const [running, setRunning] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    abort.current?.abort();
  }, []);

  const run = useCallback(async (): Promise<ScanOutcome> => {
    if (!pluginUuid) throw new Error("Missing plugin id");
    abort.current = new AbortController();
    setRunning(true);
    try {
      const { pages } = await scanWorkspaceCtaSite(
        pluginUuid,
        abort.current.signal,
      );
      return groupScan(pages, new Date().toISOString());
    } finally {
      setRunning(false);
      abort.current = null;
    }
  }, [pluginUuid]);

  return { run, cancel, running };
}
