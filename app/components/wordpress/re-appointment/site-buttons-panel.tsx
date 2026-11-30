import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FormInput,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  MousePointerClick,
  Phone,
  ScanSearch,
  SquareMousePointer,
  Trash2,
} from "lucide-react";
import { extractErrorMessage } from "~/lib/api/axios-instance";
import { useSaveCtaSiteButtons } from "~/lib/hooks/useWorkspaceReAppointment";
import type {
  CtaSiteButton,
  CtaSiteButtonKind,
  CtaSiteTags,
  CtaTrackingRule,
} from "~/lib/wordpress/plugin-settings-types";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import {
  CardHeader,
  SectionCard,
} from "~/components/wordpress/fields";
import { flash } from "./constants";
import { PagePreview, type PickedSiteButton } from "./page-preview";
import { mergeScan, siteButtonKey, useSiteScan } from "./site-scan";
import { rulesHaveProblems, TrackingEditor } from "./tracking-editor";

const KIND_ICONS: Record<CtaSiteButtonKind, typeof Link2> = {
  link: Link2,
  phone: Phone,
  email: Mail,
  whatsapp: MessageCircle,
  button: MousePointerClick,
  form: FormInput,
};

const KIND_LABELS: Record<CtaSiteButtonKind, [string, string]> = {
  link: ["wordpress.cta.kind.link", "Link"],
  phone: ["wordpress.cta.kind.phone", "Phone"],
  email: ["wordpress.cta.kind.email", "Email"],
  whatsapp: ["wordpress.cta.kind.whatsapp", "WhatsApp"],
  button: ["wordpress.cta.kind.button", "Button"],
  form: ["wordpress.cta.kind.form", "Form send button"],
};

/**
 * A link as people read it: "tel:+4930…" → "+4930…", "mailto:a@b" → "a@b",
 * another site → "google.com/maps…" (host and path, never the long query a
 * Maps or tracking link carries), same-site paths as they are. The full
 * address stays available as a tooltip.
 */
export function readableHref(href: string): string {
  const v = href.replace(/^(tel|mailto|sms):/i, "");
  if (!/^https?:\/\//i.test(v)) return v;
  try {
    const url = new URL(v);
    const host = url.hostname.replace(/^www\./i, "");
    const path = url.pathname.replace(/\/+$/, "");
    const short = path.length > 40 ? `${path.slice(0, 40)}…` : path;
    return `${host}${short}${url.search && !short.endsWith("…") ? "…" : ""}`;
  } catch {
    return v.length > 60 ? `${v.slice(0, 60)}…` : v;
  }
}

/** Backend error code, when the API sent one (`plugin_outdated`, `sso_required`). */
function errorCode(err: unknown): string | undefined {
  const data = (err as { response?: { data?: { code?: unknown } } })?.response
    ?.data;
  return typeof data?.code === "string" ? data.code : undefined;
}

/**
 * CTA Buttons › Buttons on your website: the site's own buttons (not made by
 * us), found by looking through the site or picked by hand, and the
 * customer's Google / Meta events on each of them.
 */
export function SiteButtonsPanel({
  pluginUuid,
  buttons,
  tags,
}: {
  pluginUuid: string | undefined;
  buttons: CtaSiteButton[];
  tags?: CtaSiteTags;
}) {
  const { t } = useTranslation();
  const scan = useSiteScan(pluginUuid);
  const save = useSaveCtaSiteButtons(pluginUuid);

  const [editing, setEditing] = useState<CtaSiteButton | null>(null);
  const [draftRules, setDraftRules] = useState<CtaTrackingRule[]>([]);
  const [picking, setPicking] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);

  const sitewide = useMemo(
    () => buttons.filter((b) => b.sitewide && b.status === "found"),
    [buttons],
  );
  const some = useMemo(
    () => buttons.filter((b) => !b.sitewide && b.status === "found"),
    [buttons],
  );
  const missing = useMemo(
    () => buttons.filter((b) => b.status === "missing"),
    [buttons],
  );
  const withEvents = buttons.filter((b) => b.tracking.length > 0).length;

  function saveList(next: CtaSiteButton[], success: string) {
    save.mutate(next, {
      onSuccess: () => flash(success),
      onError: (err) =>
        flash(
          errorCode(err) === "plugin_outdated"
            ? t(
                "wordpress.cta.pluginOutdated",
                "CTA Buttons on your website needs an update first. Please contact us.",
              )
            : extractErrorMessage(err),
          "error",
        ),
    });
  }

  async function runScan() {
    setScanNote(null);
    try {
      const outcome = await scan.run();
      if (outcome.pagesScanned === 0) {
        setScanNote(
          t(
            "wordpress.cta.scanNoPages",
            "We couldn't open any page of your website from here. Please try again later.",
          ),
        );
        return;
      }
      const merged = mergeScan(buttons, outcome.found);
      saveList(
        merged,
        t("wordpress.cta.scanDone", {
          defaultValue: "Looked at {{pages}} pages and found {{count}} buttons.",
          pages: outcome.pagesScanned,
          count: outcome.found.length,
        }),
      );
    } catch (err) {
      // Stopped by the customer: nothing to say.
      if ((err as { code?: string })?.code === "ERR_CANCELED") return;
      setScanNote(extractErrorMessage(err));
    }
  }

  function addPicked(picked: PickedSiteButton) {
    setPicking(false);
    const key = siteButtonKey(picked.kind, picked.href, picked.label);
    const existing = buttons.find((b) => b.key === key);
    if (existing) {
      openEvents(existing);
      return;
    }
    const entry: CtaSiteButton = {
      key,
      kind: picked.kind,
      label: picked.label,
      href: picked.href,
      sel: picked.sel,
      pages: [],
      sitewide: false,
      source: "pick",
      status: "found",
      last_seen: new Date().toISOString(),
      tracking: [],
    };
    const next = [...buttons, entry];
    save.mutate(next, {
      onSuccess: () => openEvents(entry),
      onError: (err) => flash(extractErrorMessage(err), "error"),
    });
  }

  function openEvents(button: CtaSiteButton) {
    setEditing(button);
    setDraftRules(button.tracking);
  }

  function saveEvents() {
    if (!editing) return;
    if (rulesHaveProblems(draftRules)) {
      flash(
        t(
          "wordpress.cta.fixRules",
          "Some events aren't filled in correctly yet. Please check the fields marked in red.",
        ),
        "error",
      );
      return;
    }
    // A site button can't know a form was sent: it only fires on click.
    const rules = draftRules.map((r) => ({ ...r, fire: "click" as const }));
    const next = buttons.map((b) =>
      b.key === editing.key ? { ...b, tracking: rules } : b,
    );
    save.mutate(next, {
      onSuccess: () => {
        setEditing(null);
        flash(t("wordpress.cta.eventsSaved", "Events saved."));
      },
      onError: (err) =>
        flash(
          errorCode(err) === "plugin_outdated"
            ? t(
                "wordpress.cta.pluginOutdated",
                "CTA Buttons on your website needs an update first. Please contact us.",
              )
            : extractErrorMessage(err),
          "error",
        ),
    });
  }

  function remove(button: CtaSiteButton) {
    saveList(
      buttons.filter((b) => b.key !== button.key),
      t("wordpress.cta.removed", "Removed from the list."),
    );
  }

  const busy = scan.running || save.isPending;

  return (
    <div className="space-y-6 sm:space-y-8">
      <SectionCard className="app-fade-up">
        <CardHeader
          icon={<ScanSearch className="h-4 w-4" />}
          title={t("wordpress.cta.findTitle", "Find the buttons on your website")}
          subtitle={t(
            "wordpress.cta.findSubtitle",
            "We look through your website and list its buttons, phone and email links. Then you can send your Google or Meta events when people use them.",
          )}
        />
        <div className="space-y-4 p-5 sm:p-6">
          {scan.running ? (
            <p
              className="flex items-center gap-2 text-sm text-muted-foreground"
              aria-live="polite"
            >
              <Loader2 className="h-4 w-4 animate-spin" />
              {t(
                "wordpress.cta.scanRunning",
                "Looking through your website… This can take up to a minute.",
              )}
            </p>
          ) : null}

          {scanNote ? (
            <p role="alert" className="text-sm text-destructive">
              {scanNote}
            </p>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row">
            {scan.running ? (
              <Button type="button" variant="outline" onClick={scan.cancel}>
                {t("wordpress.cta.stopScan", "Stop")}
              </Button>
            ) : (
              <Button type="button" onClick={() => void runScan()} disabled={busy}>
                {save.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ScanSearch className="h-4 w-4" />
                )}
                {buttons.length > 0
                  ? t("wordpress.cta.rescan", "Look through my website again")
                  : t("wordpress.cta.scan", "Look through my website")}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setPicking((v) => !v)}
            >
              <SquareMousePointer className="h-4 w-4" />
              {picking
                ? t("wordpress.cta.closePicker", "Close the preview")
                : t("wordpress.cta.pickOnSite", "Pick a button on my website")}
            </Button>
          </div>

          {picking ? (
            <PagePreview
              pluginUuid={pluginUuid}
              mode="button"
              onPickButton={addPicked}
            />
          ) : null}
        </div>
      </SectionCard>

      {buttons.length === 0 ? (
        <SectionCard className="app-fade-up app-fade-up-d1">
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium">
              {t("wordpress.cta.emptyTitle", "No buttons listed yet")}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
              {t(
                "wordpress.cta.emptyText",
                "Press “Look through my website” and we list the buttons your website already has.",
              )}
            </p>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-6 app-fade-up app-fade-up-d1">
          <p className="text-sm text-muted-foreground">
            {t("wordpress.cta.summary", {
              defaultValue: "{{count}} buttons · {{withEvents}} send events",
              count: buttons.length,
              withEvents,
            })}
          </p>
          <ButtonGroup
            title={t("wordpress.cta.groupSitewide", "On every page")}
            hint={t(
              "wordpress.cta.groupSitewideHint",
              "Usually in your header or footer.",
            )}
            items={sitewide}
            onEvents={openEvents}
            onRemove={remove}
            busy={busy}
          />
          <ButtonGroup
            title={t("wordpress.cta.groupSome", "On some pages")}
            items={some}
            onEvents={openEvents}
            onRemove={remove}
            busy={busy}
          />
          <ButtonGroup
            title={t("wordpress.cta.groupMissing", "Not found last time")}
            hint={t(
              "wordpress.cta.groupMissingHint",
              "We didn't see these the last time we looked. Their events stay saved and work again if the button comes back.",
            )}
            items={missing}
            onEvents={openEvents}
            onRemove={remove}
            busy={busy}
          />
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90vh] min-w-0 overflow-x-hidden overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="break-words">
              {editing?.label ||
                readableHref(editing?.href ?? "") ||
                t("wordpress.cta.untitled", "Button")}
            </DialogTitle>
            <DialogDescription className="break-all" title={editing?.href || undefined}>
              {editing?.href
                ? readableHref(editing.href)
                : t("wordpress.cta.noLink", "A button without a link")}
            </DialogDescription>
          </DialogHeader>
          <TrackingEditor
            rules={draftRules}
            onChange={setDraftRules}
            tags={tags}
            canFireOnSubmit={false}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
              {t("common.cancel", "Cancel")}
            </Button>
            <Button type="button" onClick={saveEvents} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {t("wordpress.cta.saveEvents", "Save events")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ButtonGroup({
  title,
  hint,
  items,
  onEvents,
  onRemove,
  busy,
}: {
  title: string;
  hint?: string;
  items: CtaSiteButton[];
  onEvents: (b: CtaSiteButton) => void;
  onRemove: (b: CtaSiteButton) => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  if (items.length === 0) return null;

  return (
    <SectionCard>
      <CardHeader title={title} subtitle={hint} muted />
      <ul className="divide-y">
        {items.map((b) => {
          const Icon = KIND_ICONS[b.kind];
          const name = b.label || readableHref(b.href) || t("wordpress.cta.untitled", "Button");
          return (
            <li
              key={b.key}
              className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:px-6"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                  className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                  title={t(KIND_LABELS[b.kind][0], KIND_LABELS[b.kind][1])}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t(KIND_LABELS[b.kind][0], KIND_LABELS[b.kind][1])}
                    {b.href && b.label ? ` · ${readableHref(b.href)}` : ""}
                    {!b.sitewide && b.pages.length > 0
                      ? ` · ${t("wordpress.cta.onPages", {
                          defaultValue: "on {{count}} pages",
                          count: b.pages.length,
                        })}`
                      : ""}
                    {b.source === "pick"
                      ? ` · ${t("wordpress.cta.pickedByHand", "picked by you")}`
                      : ""}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {b.tracking.length > 0 ? (
                  <Badge variant="secondary">
                    {t("wordpress.cta.eventCount", {
                      defaultValue: "{{count}} events",
                      count: b.tracking.length,
                    })}
                  </Badge>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant={b.tracking.length > 0 ? "outline" : "default"}
                  disabled={busy}
                  onClick={() => onEvents(b)}
                >
                  {b.tracking.length > 0
                    ? t("wordpress.cta.editEvents", "Edit events")
                    : t("wordpress.cta.addEvents", "Add events")}
                </Button>
                {b.source === "pick" || b.status === "missing" ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9"
                    disabled={busy}
                    aria-label={t("wordpress.cta.remove", "Remove from the list")}
                    onClick={() => onRemove(b)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
