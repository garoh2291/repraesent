import { useMemo, useState } from "react";
import { useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronDown, MousePointerClick, Trash2, X } from "lucide-react";
import type {
  ReAppointmentButtonConfig,
  ReAppointmentSlot,
  ReAppointmentTarget,
  ReAppointmentTargetPosition,
} from "~/lib/wordpress/plugin-settings-types";
import { cn } from "~/lib/utils";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "~/components/ui/native-select";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import { TARGET_POSITIONS, buttonPreviewHtml, type SetConfig } from "./constants";
import { CardHeader, Field, FieldHint, SectionCard } from "~/components/wordpress/fields";
import { PagePreview } from "./page-preview";

const POSITION_LABELS: Record<ReAppointmentTargetPosition, [string, string]> = {
  before: ["wordpress.cta.pos.before", "Before it"],
  after: ["wordpress.cta.pos.after", "After it"],
  prepend: ["wordpress.cta.pos.prepend", "Inside it, at the start"],
  append: ["wordpress.cta.pos.append", "Inside it, at the end"],
};

/**
 * Where the button goes. The main way is a copy of the customer's page (the
 * API downloads it): click any spot and the button is shown there at once.
 * That needs no theme hooks and works on sites that refuse to be framed.
 * The theme's own header/footer spots (only some themes have them) and a
 * typed CSS selector stay available under "Other ways".
 */
export function PlacementCard({
  draft,
  slots,
  onSet,
}: {
  draft: ReAppointmentButtonConfig;
  slots: ReAppointmentSlot[];
  onSet: SetConfig;
  buttonId: number | null;
}) {
  const { t } = useTranslation();
  const { pluginUuid } = useParams<{ pluginUuid: string }>();
  const [picking, setPicking] = useState(false);
  /** What a picked spot looked like ("“Kontakt”"), for this session's list. */
  const [descs, setDescs] = useState<Record<string, string>>({});

  const buttonHtml = useMemo(() => buttonPreviewHtml(draft), [draft]);

  const groups = useMemo(() => {
    const out = new Map<string, ReAppointmentSlot[]>();
    for (const slot of slots) {
      const list = out.get(slot.group) ?? [];
      list.push(slot);
      out.set(slot.group, list);
    }
    return [...out.entries()];
  }, [slots]);

  const slotLabels = useMemo(
    () => new Map(slots.map((s) => [s.key, s.label])),
    [slots],
  );

  function toggleSlot(key: string) {
    onSet(
      "placement_slots",
      draft.placement_slots.includes(key)
        ? draft.placement_slots.filter((s) => s !== key)
        : [...draft.placement_slots, key],
    );
  }

  function updateTarget(idx: number, patch: Partial<ReAppointmentTarget>) {
    onSet(
      "placement_targets",
      draft.placement_targets.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    );
  }

  function removeTarget(idx: number) {
    onSet(
      "placement_targets",
      draft.placement_targets.filter((_, i) => i !== idx),
    );
  }

  function handlePickSpot(spot: { sel: string; desc: string }) {
    setPicking(false);
    if (spot.desc) setDescs((prev) => ({ ...prev, [spot.sel]: spot.desc }));
    if (draft.placement_targets.some((it) => it.sel === spot.sel)) return;
    onSet("placement_targets", [
      ...draft.placement_targets,
      { sel: spot.sel, pos: "after" },
    ]);
  }

  const mobilePositions: {
    key: ReAppointmentButtonConfig["mobile_position"];
    label: string;
  }[] = [
    {
      key: "left",
      label: t("wordpress.reAppointment.mobileLeft", "Left — after the menu button"),
    },
    { key: "center", label: t("wordpress.reAppointment.mobileCenter", "Center") },
    {
      key: "right",
      label: t("wordpress.reAppointment.mobileRight", "Right — next to the logo"),
    },
  ];

  const visibilities: {
    key: ReAppointmentButtonConfig["placement_visibility"];
    label: string;
  }[] = [
    { key: "all", label: t("wordpress.reAppointment.visAll", "All pages") },
    { key: "homepage", label: t("wordpress.reAppointment.visHome", "Homepage only") },
  ];

  const nothingPlaced =
    draft.placement_targets.length === 0 && draft.placement_slots.length === 0;

  return (
    <SectionCard>
      <CardHeader
        title={t("wordpress.reAppointment.tabPlacement", "Placement")}
        subtitle={t(
          "wordpress.cta.placementSubtitle",
          "Click the spot on your page where the button should go. You can pick more than one spot.",
        )}
      />
      <div className="space-y-6 p-5 sm:p-6">
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium">
              {t("wordpress.cta.spotsTitle", "Where the button shows")}
            </p>
            <Button
              type="button"
              variant={picking ? "secondary" : "default"}
              size="sm"
              onClick={() => setPicking((v) => !v)}
            >
              {picking ? <X className="h-4 w-4" /> : <MousePointerClick className="h-4 w-4" />}
              {picking
                ? t("wordpress.cta.stopPicking", "Stop picking")
                : t("wordpress.cta.pickSpot", "Pick a spot on the page")}
            </Button>
          </div>

          {nothingPlaced ? (
            <p className="text-sm text-muted-foreground">
              {t(
                "wordpress.cta.noSpots",
                "Not placed yet: the button only shows where its shortcode is pasted.",
              )}
            </p>
          ) : (
            <ul className="space-y-2">
              {draft.placement_targets.map((target, idx) => target.sel === "" ? null : (
                <li
                  key={`${target.sel}-${idx}`}
                  className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 sm:flex-nowrap"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {descs[target.sel] ??
                        t("wordpress.cta.spotOnPage", "A spot on your page")}
                    </p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground" title={target.sel}>
                      {target.sel}
                    </p>
                  </div>
                  <div className="order-3 w-full sm:order-none sm:w-48">
                  <NativeSelect
                    aria-label={t("wordpress.cta.posLabel", "Where, compared to it")}
                    className="w-full max-w-full"
                    value={target.pos}
                    onChange={(e) =>
                      updateTarget(idx, { pos: e.target.value as ReAppointmentTargetPosition })
                    }
                  >
                    {TARGET_POSITIONS.map((pos) => (
                      <NativeSelectOption key={pos} value={pos}>
                        {t(POSITION_LABELS[pos][0], POSITION_LABELS[pos][1])}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label={t("wordpress.reAppointment.removeTarget", "Remove")}
                    onClick={() => removeTarget(idx)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
              {draft.placement_slots.map((key) => (
                <li
                  key={`slot-${key}`}
                  className="flex items-center gap-2 rounded-xl border px-3 py-2.5"
                >
                  <p className="min-w-0 flex-1 truncate text-sm">
                    {t("wordpress.cta.themeSpot", {
                      defaultValue: "Theme spot: {{name}}",
                      name: slotLabels.get(key) ?? key,
                    })}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label={t("wordpress.reAppointment.removeTarget", "Remove")}
                    onClick={() => toggleSlot(key)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <PagePreview
          pluginUuid={pluginUuid}
          mode={picking ? "spot" : "view"}
          targets={draft.placement_targets}
          buttonHtml={buttonHtml}
          onPickSpot={handlePickSpot}
        />

        <Collapsible className="rounded-xl border">
          <CollapsibleTrigger className="group flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium">
            <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
            {t("wordpress.cta.otherWays", "Other ways to place it")}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="space-y-6 border-t px-4 py-4">
              {groups.length > 0 ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-medium">
                      {t("wordpress.cta.themeSpotsTitle", "Header and footer spots of your theme")}
                    </p>
                    <FieldHint>
                      {t(
                        "wordpress.cta.themeSpotsHint",
                        "Only some themes have these spots. If yours doesn't, ticking one does nothing — pick a spot on the page instead.",
                      )}
                    </FieldHint>
                  </div>
                  {groups.map(([group, groupSlots]) => (
                    <div key={group} className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {group}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {groupSlots.map((slot) => {
                          const checked = draft.placement_slots.includes(slot.key);
                          const slotId = `slot-${slot.key}`;
                          return (
                            <label
                              key={slot.key}
                              htmlFor={slotId}
                              className={cn(
                                "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors",
                                checked ? "border-primary/40 bg-primary/5" : "hover:bg-muted/40",
                              )}
                            >
                              <Checkbox
                                id={slotId}
                                checked={checked}
                                onCheckedChange={() => toggleSlot(slot.key)}
                              />
                              <span>{slot.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="space-y-2">
                <p className="text-sm font-medium">
                  {t("wordpress.cta.cssTitle", "Type a CSS selector")}
                </p>
                <FieldHint>
                  {t(
                    "wordpress.cta.cssHint",
                    "For web designers: the button goes next to the element this selector finds.",
                  )}
                </FieldHint>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onSet("placement_targets", [
                      ...draft.placement_targets,
                      { sel: "", pos: "after" },
                    ])
                  }
                >
                  {t("wordpress.reAppointment.addCustom", "Add a custom spot")}
                </Button>
                {draft.placement_targets.map((target, idx) =>
                  target.sel === "" ? (
                    <Input
                      key={`empty-${idx}`}
                      type="text"
                      className="font-mono text-sm"
                      placeholder=".site-header .nav"
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v) updateTarget(idx, { sel: v });
                        else removeTarget(idx);
                      }}
                    />
                  ) : null,
                )}
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>

        <div className="space-y-5 border-t pt-6">
          <Field>
            <Label>{t("wordpress.reAppointment.mobilePosition", "Mobile position")}</Label>
            <RadioGroup
              value={draft.mobile_position}
              onValueChange={(v) =>
                onSet("mobile_position", v as ReAppointmentButtonConfig["mobile_position"])
              }
              className="grid gap-2"
            >
              {mobilePositions.map((it) => (
                <label
                  key={it.key}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors",
                    draft.mobile_position === it.key ? "border-primary/40 bg-primary/5" : "hover:bg-muted/40",
                  )}
                >
                  <RadioGroupItem value={it.key} />
                  <span>{it.label}</span>
                </label>
              ))}
            </RadioGroup>
            <FieldHint>
              {t(
                "wordpress.reAppointment.mobileHint",
                "Where the button sits in the mobile header bar. Only applies when placed in the “mobile area” slot.",
              )}
            </FieldHint>
          </Field>

          <Field>
            <Label>{t("wordpress.reAppointment.showOn", "Show on")}</Label>
            <RadioGroup
              value={draft.placement_visibility}
              onValueChange={(v) =>
                onSet(
                  "placement_visibility",
                  v as ReAppointmentButtonConfig["placement_visibility"],
                )
              }
              className="grid gap-2 sm:grid-cols-2"
            >
              {visibilities.map((it) => (
                <label
                  key={it.key}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors",
                    draft.placement_visibility === it.key ? "border-primary/40 bg-primary/5" : "hover:bg-muted/40",
                  )}
                >
                  <RadioGroupItem value={it.key} />
                  <span>{it.label}</span>
                </label>
              ))}
            </RadioGroup>
          </Field>
        </div>
      </div>
    </SectionCard>
  );
}
