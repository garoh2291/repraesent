import { toast } from "sonner";
import type {
  ReAppointmentActionType,
  ReAppointmentButton,
  ReAppointmentButtonConfig,
  ReAppointmentTargetPosition,
} from "~/lib/wordpress/plugin-settings-types";

/* ── Defaults (mirror Reappt_CPT::defaults) ──────────────────────────── */

export const DEFAULTS: ReAppointmentButtonConfig = {
  action_type: "modal-iframe",
  url: "",
  html_content: "",
  wp_page_id: 0,
  new_tab: false,
  modal_width: "900px",
  modal_height: "700px",
  label: "Click here",
  font_size: 16,
  font_color: "#ffffff",
  bg_color: "#000000",
  hover_bg: "#555555",
  border_radius: 8,
  padding_y: 12,
  padding_x: 24,
  margin_y: 0,
  margin_x: 0,
  border_width: 0,
  border_color: "#000000",
  full_width: false,
  icon: "",
  placement_slots: [],
  placement_visibility: "all",
  placement_page_ids: [],
  placement_targets: [],
  mobile_position: "right",
  tracking: [],
  status: "active",
};

/** Mirrors `Reappt_CPT::$action_types` — order and labels included. */
export const ACTION_TYPES: { key: ReAppointmentActionType; label: string }[] = [
  { key: "modal-iframe", label: "Modal – iFrame" },
  { key: "modal-html", label: "Modal – HTML" },
  { key: "url", label: "Open URL" },
  { key: "page", label: "Go to WP Page" },
];

export const ACTION_TYPE_I18N: Record<ReAppointmentActionType, string> = {
  "modal-iframe": "wordpress.reAppointment.actions.modalIframe",
  "modal-html": "wordpress.reAppointment.actions.modalHtml",
  url: "wordpress.reAppointment.actions.url",
  page: "wordpress.reAppointment.actions.page",
};

export const TARGET_POSITIONS: ReAppointmentTargetPosition[] = [
  "before",
  "after",
  "prepend",
  "append",
];

/** Sets one key of the editor draft. */
export type SetConfig = <K extends keyof ReAppointmentButtonConfig>(
  key: K,
  value: ReAppointmentButtonConfig[K],
) => void;

export function shortcodeFor(id: number): string {
  return `[reappointment id="${id}"]`;
}

/** Drop the server-assigned fields to get the part the editor actually edits. */
export function toConfig(
  button: ReAppointmentButton,
): ReAppointmentButtonConfig {
  const { id: _id, title: _title, ...config } = button;
  // A site still on plugin 1.2 sends no tracking field.
  return { ...config, tracking: config.tracking ?? [] };
}

export function flash(text: string, type: "success" | "error" = "success") {
  if (type === "error") toast.error(text);
  else toast.success(text);
}

/**
 * Whether the button opens one of our hosted forms (…/f/<id>) in its modal.
 * Only then can an event wait for "the form was sent": the form tells the
 * page, and the plugin's modal passes it on.
 */
export function opensOurForm(config: {
  action_type: ReAppointmentActionType;
  url: string;
}): boolean {
  if (config.action_type !== "modal-iframe") return false;
  try {
    return /^\/f\/[A-Za-z0-9_-]+\/?$/.test(new URL(config.url).pathname);
  } catch {
    return false;
  }
}

/** The form id in one of our form links, or null. */
export function ourFormId(url: string): string | null {
  try {
    const m = /^\/f\/([A-Za-z0-9_-]+)\/?$/.exec(new URL(url).pathname);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

function escapeHtml(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cssColor(v: string, fallback: string): string {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : fallback;
}

/**
 * The button as the plugin draws it (Reappt_Shortcode::button_html +
 * inline_styles), as HTML for the page-copy preview. Only looks matter here.
 */
export function buttonPreviewHtml(config: ReAppointmentButtonConfig): string {
  const n = (v: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
  const style = [
    `background-color:${cssColor(config.bg_color, "#000000")}`,
    `color:${cssColor(config.font_color, "#ffffff")}`,
    `font-size:${n(config.font_size, 8, 80)}px`,
    `border-radius:${n(config.border_radius, 0, 100)}px`,
    `padding:${n(config.padding_y, 0, 100)}px ${n(config.padding_x, 0, 200)}px`,
    `margin:${n(config.margin_y, -100, 100)}px ${n(config.margin_x, -200, 200)}px`,
    `border:${n(config.border_width, 0, 20)}px solid ${cssColor(config.border_color, "#000000")}`,
    `display:${config.full_width ? "flex" : "inline-flex"}`,
    config.full_width ? "width:100%" : "",
    "align-items:center",
    "justify-content:center",
    "gap:8px",
    "line-height:1.2",
    "cursor:pointer",
    "font-family:inherit",
  ]
    .filter(Boolean)
    .join(";");
  const icon = config.icon.trim()
    ? `<span>${escapeHtml(config.icon.trim())}</span>`
    : "";
  return `<button type="button" class="reappt-button" style="${escapeHtml(style)}">${icon}<span>${escapeHtml(config.label || "Button")}</span></button>`;
}
