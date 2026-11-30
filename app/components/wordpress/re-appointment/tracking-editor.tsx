import { useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Code2, Plus, Trash2 } from "lucide-react";
import type {
  CtaSiteTags,
  CtaTrackingFire,
  CtaTrackingRule,
  CtaTrackingType,
} from "~/lib/wordpress/plugin-settings-types";
import { WEBSITE_SETTINGS_PATH } from "~/lib/utils/wordpress-plugin-kind";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "~/components/ui/native-select";
import { Textarea } from "~/components/ui/textarea";
import { Field, FieldHint, TwoCol } from "~/components/wordpress/fields";

/* ── Rules (mirror Reappt_Tracking::sanitize_rule) ─────────────────────── */

const SEND_TO = /^AW-\d{5,15}\/[A-Za-z0-9_-]{1,64}$/;
const EVENT_NAME = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const MAX_CODE_BYTES = 20000;
export const MAX_RULES = 10;

/** Meta's standard events, in the order people usually want them. */
export const META_EVENTS = [
  "Lead",
  "Contact",
  "Schedule",
  "SubmitApplication",
  "CompleteRegistration",
  "FindLocation",
  "InitiateCheckout",
  "Purchase",
  "Subscribe",
] as const;

export const TRACKING_TYPES: CtaTrackingType[] = [
  "google_ads",
  "ga4",
  "gtm",
  "meta",
  "custom",
];

export type RuleProblem =
  | "send_to"
  | "event"
  | "code_empty"
  | "code_too_long"
  | null;

/**
 * Why a rule can't fire, or null. The plugin silently drops such a rule on
 * save, so the editor must stop it first — a saved event that does nothing is
 * worse than an error message.
 */
export function ruleProblem(rule: CtaTrackingRule): RuleProblem {
  switch (rule.type) {
    case "google_ads":
      return SEND_TO.test((rule.send_to ?? "").trim()) ? null : "send_to";
    case "ga4":
    case "gtm":
    case "meta":
      return EVENT_NAME.test((rule.event ?? "").trim()) ? null : "event";
    case "custom": {
      const code = rule.code ?? "";
      if (code.trim() === "") return "code_empty";
      if (new TextEncoder().encode(code).length > MAX_CODE_BYTES) {
        return "code_too_long";
      }
      return null;
    }
  }
}

export function rulesHaveProblems(rules: CtaTrackingRule[]): boolean {
  return rules.some((r) => ruleProblem(r) !== null);
}

function newId(): string {
  return Math.random().toString(36).slice(2, 14);
}

function newRule(type: CtaTrackingType, fire: CtaTrackingFire): CtaTrackingRule {
  switch (type) {
    case "google_ads":
      return { id: newId(), type, fire, send_to: "" };
    case "ga4":
      return { id: newId(), type, fire, event: "generate_lead" };
    case "gtm":
      return { id: newId(), type, fire, event: "cta_click" };
    case "meta":
      return { id: newId(), type, fire, event: "Lead" };
    case "custom":
      return { id: newId(), type, fire, code: "", category: "marketing", name: "" };
  }
}

/** Which tag a rule needs on the page, for the "not on your site" warning. */
function tagFor(type: CtaTrackingType): keyof CtaSiteTags | null {
  if (type === "custom") return null;
  return type;
}

export const TYPE_LABEL_KEYS: Record<CtaTrackingType, [string, string]> = {
  google_ads: ["wordpress.cta.type.googleAds", "Google Ads conversion"],
  ga4: ["wordpress.cta.type.ga4", "Google Analytics event"],
  gtm: ["wordpress.cta.type.gtm", "Google Tag Manager event"],
  meta: ["wordpress.cta.type.meta", "Meta (Facebook / Instagram) event"],
  custom: ["wordpress.cta.type.custom", "Your own code"],
};

/**
 * The customer's own Google / Meta events on one button. Nothing is measured
 * by us: each rule calls a tag that is already on the website when the button
 * is used, so the numbers land in the customer's own Google or Meta account.
 */
export function TrackingEditor({
  rules,
  onChange,
  tags,
  canFireOnSubmit,
  flagEmpty = true,
}: {
  rules: CtaTrackingRule[];
  onChange: (rules: CtaTrackingRule[]) => void;
  tags?: CtaSiteTags;
  /** The button opens one of our forms, so "when the form was sent" works. */
  canFireOnSubmit: boolean;
  /**
   * Mark a row that is still empty as wrong. Off = a row just added stays
   * calm until something is typed in it (turn it on after a save attempt).
   */
  flagEmpty?: boolean;
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState<CtaTrackingType>("google_ads");

  function update(index: number, patch: Partial<CtaTrackingRule>) {
    onChange(rules.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function remove(index: number) {
    onChange(rules.filter((_, i) => i !== index));
  }

  function add() {
    if (rules.length >= MAX_RULES) return;
    onChange([...rules, newRule(adding, canFireOnSubmit ? "submit" : "click")]);
  }

  return (
    <div className="space-y-4">
      <FieldHint>
        {t(
          "wordpress.cta.trackingIntro",
          "When someone uses this button, your website tells your own Google or Meta account. You see the results there — we don't count anything ourselves.",
        )}
      </FieldHint>

      {rules.length === 0 ? (
        <div className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          {t(
            "wordpress.cta.noRules",
            "Nothing is sent yet. Add your Google Ads conversion or Meta event below.",
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {rules.map((rule, index) => (
            <li key={rule.id ?? index}>
              <RuleCard
                rule={rule}
                tags={tags}
                canFireOnSubmit={canFireOnSubmit}
                flagEmpty={flagEmpty}
                onChange={(patch) => update(index, patch)}
                onRemove={() => remove(index)}
              />
            </li>
          ))}
        </ul>
      )}

      {rules.length < MAX_RULES ? (
        // One row at any width: the select takes what the button leaves, so it
        // fits a narrow side panel (Tag manager) as well as a wide editor.
        <div className="flex items-center gap-2 [&>[data-slot=native-select-wrapper]]:min-w-0 [&>[data-slot=native-select-wrapper]]:flex-1">
          <NativeSelect
            aria-label={t("wordpress.cta.addWhat", "What to add")}
            className="w-full truncate"
            value={adding}
            onChange={(e) => setAdding(e.target.value as CtaTrackingType)}
          >
            {TRACKING_TYPES.map((type) => (
              <NativeSelectOption key={type} value={type}>
                {t(TYPE_LABEL_KEYS[type][0], TYPE_LABEL_KEYS[type][1])}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button type="button" variant="outline" className="shrink-0" onClick={add}>
            <Plus className="h-4 w-4" />
            {t("wordpress.cta.add", "Add")}
          </Button>
        </div>
      ) : (
        <FieldHint>
          {t("wordpress.cta.maxRules", {
            defaultValue: "A button can send at most {{count}} events.",
            count: MAX_RULES,
          })}
        </FieldHint>
      )}
    </div>
  );
}

function RuleCard({
  rule,
  tags,
  canFireOnSubmit,
  flagEmpty,
  onChange,
  onRemove,
}: {
  rule: CtaTrackingRule;
  tags?: CtaSiteTags;
  canFireOnSubmit: boolean;
  flagEmpty: boolean;
  onChange: (patch: Partial<CtaTrackingRule>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const typed = (rule.type === "google_ads" ? rule.send_to : rule.type === "custom" ? rule.code : rule.event) ?? "";
  // What the card shows as wrong: nothing yet for an untouched empty row.
  const problem = flagEmpty || typed.trim() !== "" ? ruleProblem(rule) : null;
  const id = rule.id ?? "rule";
  const tag = tagFor(rule.type);
  // Only warn when we could actually read the site's tags (re:cookie there).
  const missingTag = !!(tags && tags.cookie_plugin && tag && !tags[tag]);
  const metaIsCustom =
    rule.type === "meta" &&
    !(META_EVENTS as readonly string[]).includes(rule.event ?? "");
  const [metaOther, setMetaOther] = useState(metaIsCustom);

  return (
    <div className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium">
          {rule.type === "custom" ? (
            <Code2 className="mr-1.5 inline h-4 w-4 align-[-3px]" aria-hidden />
          ) : null}
          {t(TYPE_LABEL_KEYS[rule.type][0], TYPE_LABEL_KEYS[rule.type][1])}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          aria-label={t("wordpress.cta.removeRule", "Remove this event")}
          onClick={onRemove}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {missingTag ? (
        <div className="flex gap-2 rounded-lg border border-amber-300/70 bg-amber-50/60 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <p>
            {t(`wordpress.cta.missingTag.${rule.type}`, {
              defaultValue:
                "We can't see this tag on your website yet, so this event would go nowhere.",
            })}{" "}
            <Link to={WEBSITE_SETTINGS_PATH} className="font-medium underline">
              {t("wordpress.cta.addTagLink", "Add it in Website settings")}
            </Link>
          </p>
        </div>
      ) : null}

      {rule.type === "google_ads" ? (
        <Field>
          <Label htmlFor={`${id}-send-to`}>
            {t("wordpress.cta.sendTo", "Conversion ID and label")}
          </Label>
          <Input
            id={`${id}-send-to`}
            value={rule.send_to ?? ""}
            placeholder="AW-123456789/AbCdEfGhIj"
            aria-invalid={problem === "send_to"}
            onChange={(e) => onChange({ send_to: e.target.value.trim() })}
          />
          <FieldHint className={problem === "send_to" ? "text-destructive" : undefined}>
            {problem === "send_to"
              ? t(
                  "wordpress.cta.sendToInvalid",
                  "This should look like AW-123456789/AbCdEfGhIj: your account number, a slash, then the label.",
                )
              : t(
                  "wordpress.cta.sendToHint",
                  "In Google Ads: Goals → Conversions → your conversion → Tag setup. Copy the send_to value.",
                )}
          </FieldHint>
        </Field>
      ) : null}

      {rule.type === "ga4" || rule.type === "gtm" ? (
        <Field>
          <Label htmlFor={`${id}-event`}>
            {t("wordpress.cta.eventName", "Event name")}
          </Label>
          <Input
            id={`${id}-event`}
            value={rule.event ?? ""}
            placeholder={rule.type === "ga4" ? "generate_lead" : "cta_click"}
            aria-invalid={problem === "event"}
            onChange={(e) => onChange({ event: e.target.value.trim() })}
          />
          <FieldHint className={problem === "event" ? "text-destructive" : undefined}>
            {problem === "event"
              ? t(
                  "wordpress.cta.eventInvalid",
                  "Use letters, numbers and _ only, starting with a letter (max. 40).",
                )
              : rule.type === "ga4"
                ? t(
                    "wordpress.cta.ga4Hint",
                    "Shows up in Google Analytics under Events. generate_lead is Google's name for an inquiry.",
                  )
                : t(
                    "wordpress.cta.gtmHint",
                    "Sent to Tag Manager. Use it there as a Custom Event trigger with the same name.",
                  )}
          </FieldHint>
        </Field>
      ) : null}

      {rule.type === "meta" ? (
        <Field>
          <Label htmlFor={`${id}-meta`}>
            {t("wordpress.cta.metaEvent", "Event")}
          </Label>
          <NativeSelect
            id={`${id}-meta`}
            className="w-full max-w-full"
            value={metaOther ? "__other" : rule.event ?? "Lead"}
            onChange={(e) => {
              if (e.target.value === "__other") {
                setMetaOther(true);
                onChange({ event: "" });
              } else {
                setMetaOther(false);
                onChange({ event: e.target.value });
              }
            }}
          >
            {META_EVENTS.map((ev) => (
              <NativeSelectOption key={ev} value={ev}>
                {ev}
              </NativeSelectOption>
            ))}
            <NativeSelectOption value="__other">
              {t("wordpress.cta.metaOther", "Another name…")}
            </NativeSelectOption>
          </NativeSelect>
          {metaOther ? (
            <Input
              aria-label={t("wordpress.cta.eventName", "Event name")}
              value={rule.event ?? ""}
              placeholder="BookingClick"
              aria-invalid={problem === "event"}
              onChange={(e) => onChange({ event: e.target.value.trim() })}
            />
          ) : null}
          <FieldHint className={problem === "event" ? "text-destructive" : undefined}>
            {problem === "event"
              ? t(
                  "wordpress.cta.eventInvalid",
                  "Use letters, numbers and _ only, starting with a letter (max. 40).",
                )
              : t(
                  "wordpress.cta.metaHint",
                  "Lead and Contact are what Meta ads can be optimised for. Shows up in Meta Events Manager.",
                )}
          </FieldHint>
        </Field>
      ) : null}

      {rule.type === "custom" ? (
        <>
          <Field>
            <Label htmlFor={`${id}-name`}>
              {t("wordpress.cta.customName", "Name (for you)")}
            </Label>
            <Input
              id={`${id}-name`}
              value={rule.name ?? ""}
              maxLength={80}
              placeholder={t("wordpress.cta.customNamePlaceholder", "e.g. LinkedIn conversion")}
              onChange={(e) => onChange({ name: e.target.value })}
            />
          </Field>
          <Field>
            <Label htmlFor={`${id}-code`}>
              {t("wordpress.cta.customCode", "Code")}
            </Label>
            <Textarea
              id={`${id}-code`}
              rows={6}
              className="font-mono text-xs"
              value={rule.code ?? ""}
              placeholder={"<script>\n  // e.g. the event snippet from TikTok or LinkedIn\n</script>"}
              aria-invalid={problem === "code_empty" || problem === "code_too_long"}
              onChange={(e) => onChange({ code: e.target.value })}
            />
            <FieldHint className={problem ? "text-destructive" : undefined}>
              {problem === "code_too_long"
                ? t("wordpress.cta.codeTooLong", "This code is too long (max. 20,000 characters).")
                : problem === "code_empty"
                  ? t("wordpress.cta.codeEmpty", "Paste the code to run when the button is used.")
                  : t(
                      "wordpress.cta.codeWarning",
                      "This code runs on your website for your visitors. Only paste code from a source you trust, like the event snippet LinkedIn or TikTok gives you.",
                    )}
            </FieldHint>
          </Field>
          {/* Only when the site asks visitors first. With the banner off
              (Website settings) every tag loads and this always runs, so
              there is nothing to choose. */}
          {tags?.consent_mode !== "off" ? (
          <Field>
            <Label htmlFor={`${id}-category`}>
              {t("wordpress.cta.consentCategory", "Runs only if the visitor allowed")}
            </Label>
            <NativeSelect
              id={`${id}-category`}
              className="w-full max-w-full"
              value={rule.category ?? "marketing"}
              onChange={(e) =>
                onChange({ category: e.target.value as "analytics" | "marketing" })
              }
            >
              <NativeSelectOption value="marketing">
                {t("wordpress.cta.categoryMarketing", "Marketing cookies")}
              </NativeSelectOption>
              <NativeSelectOption value="analytics">
                {t("wordpress.cta.categoryAnalytics", "Analytics cookies")}
              </NativeSelectOption>
            </NativeSelect>
            {tags?.consent_mode === "region" ? (
              <FieldHint>
                {t(
                  "wordpress.cta.consentRegionHint",
                  "Only visitors in Europe are asked on your website. For everyone else this always runs.",
                )}
              </FieldHint>
            ) : null}
          </Field>
          ) : null}
        </>
      ) : null}

      {rule.type !== "gtm" && rule.type !== "custom" ? (
        <TwoCol>
          <Field>
            <Label htmlFor={`${id}-value`}>
              {t("wordpress.cta.value", "Value (optional)")}
            </Label>
            <Input
              id={`${id}-value`}
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={rule.value ?? ""}
              placeholder="0"
              onChange={(e) => {
                const raw = e.target.value;
                const n = Number(raw);
                onChange({
                  value: raw === "" || !Number.isFinite(n) || n < 0 ? undefined : n,
                  currency: rule.currency ?? "EUR",
                });
              }}
            />
          </Field>
          <Field>
            <Label htmlFor={`${id}-currency`}>
              {t("wordpress.cta.currency", "Currency")}
            </Label>
            <NativeSelect
              id={`${id}-currency`}
              className="w-full max-w-full"
              value={rule.currency ?? "EUR"}
              onChange={(e) => onChange({ currency: e.target.value })}
            >
              {["EUR", "CHF", "GBP", "USD"].map((c) => (
                <NativeSelectOption key={c} value={c}>
                  {c}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </TwoCol>
      ) : null}

      {canFireOnSubmit ? (
        <Field>
          <Label htmlFor={`${id}-fire`}>
            {t("wordpress.cta.fireWhen", "Send it when")}
          </Label>
          <NativeSelect
            id={`${id}-fire`}
            className="w-full max-w-full"
            value={rule.fire}
            onChange={(e) => onChange({ fire: e.target.value as CtaTrackingFire })}
          >
            <NativeSelectOption value="submit">
              {t("wordpress.cta.fireSubmit", "the form was sent (a real inquiry)")}
            </NativeSelectOption>
            <NativeSelectOption value="click">
              {t("wordpress.cta.fireClick", "the button is clicked")}
            </NativeSelectOption>
          </NativeSelect>
        </Field>
      ) : null}
    </div>
  );
}
