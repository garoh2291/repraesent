import { apiClient } from "./axios-instance";
import type {
  TmPage,
  CtaSiteButton,
  CtaSiteTags,
  ReAppointmentButton,
  ReAppointmentButtonConfig,
  ReAppointmentPage,
  ReAppointmentSlot,
  ReBanner,
  ReBannerConfig,
  ReBannerLinkTarget,
  ReIndexPageSeoListResponse,
  ReTranslateBulkState,
} from "~/lib/wordpress/plugin-settings-types";

/** The WordPress site the Website section works on, or null if it has none. */
export interface WorkspaceWpSite {
  id: string;
  url: string;
  type: "development" | "production" | "staging";
  /** Whether admin SSO has been configured for this site. */
  sso_enabled: boolean;
  /** When the site was added to Repraesent (ISO). */
  created_at?: string;
}

/** The open site's picture, dates and coming-soon state (Website › Overview). */
export interface WebsiteOverview {
  preview: {
    /** Short-lived link to the picture; null until the first one is taken. */
    url: string | null;
    taken_at: string | null;
    /**
     * `taking`: a new picture is on its way; the old one (if any) stays.
     * `failed`: the last try didn't work and there is no picture yet.
     */
    state: "ready" | "taking" | "none" | "failed";
    /** A newer try didn't work (website didn't answer): the shown picture is the last one. */
    last_try_failed?: boolean;
  };
  /** When the site was added (shown as "Online since" for now). */
  published_at: string;
  /** Newest published content change; null when the site can't be read. */
  updated_at: string | null;
  /** Visitors see the coming-soon page (re:maintenance is on). */
  coming_soon: boolean;
}

/** `siteId`: that site rather than the open one (preloading). */
export async function getWorkspaceWebsiteOverview(siteId?: string): Promise<WebsiteOverview> {
  const res = await apiClient.get<WebsiteOverview>("/wordpress/site/overview", {
    headers: siteId ? { "X-Wp-Site-Id": siteId } : undefined,
  });
  return res.data;
}

/** Take a new picture now. `started: false` when one was asked for in the last 5 minutes. */
export async function refreshWorkspaceWebsitePreview(): Promise<{ started: boolean }> {
  const res = await apiClient.post<{ started: boolean }>(
    "/wordpress/site/overview/preview",
  );
  return res.data;
}

/** One Content-Security-Policy: directive → sources (lower-cased). */
export type CspPolicy = Record<string, string[]>;

/** Where the open site lets code load from (its live Content-Security-Policy). */
export interface WebsiteCodePolicy {
  /** false: no policy, code from anywhere loads; null: couldn't ask the site. */
  enforced: boolean | null;
  policies: CspPolicy[];
  /** The host `'self'` means. */
  site_host: string | null;
}

export async function getWorkspaceWebsiteCodePolicy(): Promise<WebsiteCodePolicy> {
  const res = await apiClient.get<WebsiteCodePolicy>("/wordpress/site/code-policy");
  return res.data;
}

/** Ask our team to allow addresses the site's policy blocks (asking twice adds nothing). */
export async function requestWorkspaceWebsiteCodeHosts(
  hosts: string[],
): Promise<{ requested: string[] }> {
  const res = await apiClient.post<{ requested: string[] }>(
    "/wordpress/site/code-policy/request",
    { hosts },
  );
  return res.data;
}

/**
 * Whether we host each site: "elsewhere" means its settings and services can't
 * be managed from the app, so those screens are hidden; "unknown" means our
 * servers couldn't be asked just now — treated like ours.
 */
export type WpSiteHosting = "ours" | "elsewhere" | "unknown";

/**
 * Fetch the current workspace's WordPress site (scoped by the X-Workspace-Id
 * header the axios instance already attaches). Returns null when there is none.
 */
export async function getWorkspaceWpSite(): Promise<WorkspaceWpSite | null> {
  const res = await apiClient.get<WorkspaceWpSite | null>("/wordpress/site");
  return res.data ?? null;
}

/**
 * Every WordPress site the workspace has — production first, then staging and
 * development. The one the app works on is picked with `setStoredWpSiteId`.
 */
export async function getWorkspaceWpSites(): Promise<WorkspaceWpSite[]> {
  const res = await apiClient.get<WorkspaceWpSite[]>("/wordpress/sites");
  return res.data ?? [];
}

/**
 * Whether we host each of the workspace's sites, by site id. Slower than the
 * site list (it asks our web servers), so the app keeps the last answer.
 */
export async function getWorkspaceWpSitesHosting(): Promise<
  Record<string, WpSiteHosting>
> {
  const res = await apiClient.get<Record<string, WpSiteHosting>>(
    "/wordpress/sites/hosting",
  );
  return res.data ?? {};
}

/**
 * Request a one-time WordPress admin SSO handoff for the current workspace's
 * site. Returns the redirect URL to full-navigate to — the browser must
 * actually navigate there so WordPress can set its auth cookie on its own
 * domain.
 *
 * Optional `redirect` is a `/wp-admin/…` path (or absolute admin URL) the
 * gateway should land on after auth — used by Edit SEO and similar deep links.
 */
export async function requestWpSsoLogin(opts?: {
  redirect?: string;
}): Promise<string> {
  const res = await apiClient.post<{ redirect_url: string }>(
    "/wordpress/site/login",
    opts?.redirect ? { redirect: opts.redirect } : undefined,
  );
  return res.data.redirect_url;
}

/** Settings route segment for a Repraesent-managed plugin, if any. */
export type WpPluginSettingsKind =
  | "re-cookie"
  | "re-index"
  | "re-maintenance"
  | "re-review"
  | "re-appointment"
  | "re-translate"
  | "re-visible"
  | "re-banner"
  | "re-accessibility"
  | "re-tag-manager";

/** A single plugin installed on the workspace's WordPress site. */
export interface WpPlugin {
  /** Stable row id (used to activate/deactivate). */
  id: string;
  /** Best-effort display name. */
  name: string;
  /** Whether WordPress currently considers this plugin active. */
  active: boolean;
  /** Set when this is a Repraesent-managed plugin with its own settings. */
  settings_kind: WpPluginSettingsKind | null;
  /**
   * Catalog UUID (wp_plugins.id) for a managed plugin — the opaque reference
   * used in settings URLs. Null for third-party plugins.
   */
  plugin_uuid: string | null;
  /** Catalog display name for a managed plugin, otherwise null. */
  display_name: string | null;
  /** Catalog description for a managed plugin, otherwise null. */
  description: string | null;
  /** Raw inline SVG icon for a managed plugin, otherwise null. */
  icon: string | null;
  /** Catalog version for a managed plugin, otherwise null. */
  version: string | null;
}

export interface WpPluginListResponse {
  plugins: WpPlugin[];
  /** Candidate paths seen before de-duplication (diagnostic). */
  candidates: number;
  /** True when the list was verified against an on-disk folder scan. */
  folder_scan_applied: boolean;
}

/** A row of the Repraesent plugin catalog (wp_plugins). */
export interface WpPluginCatalogItem {
  id: string;
  name: WpPluginSettingsKind;
  display_name: string;
  description: string | null;
  icon: string | null;
  version: string | null;
}

/**
 * The plugin catalog: id ↔ kind plus presentation. Lets the settings route
 * resolve the opaque plugin UUID in the URL back to a kind. Global and
 * effectively static.
 */
export async function getWorkspaceWpPluginCatalog(): Promise<
  WpPluginCatalogItem[]
> {
  const res = await apiClient.get<WpPluginCatalogItem[]>(
    "/wordpress/wp-plugins",
  );
  return res.data;
}

/**
 * List the plugins installed on the current workspace's WordPress site.
 * Workspace-scoped on the server (X-Workspace-Id); never returns another
 * workspace's plugins. Throws (404) when the workspace has no WordPress site.
 */
export async function getWorkspaceWpPlugins(): Promise<WpPluginListResponse> {
  const res = await apiClient.get<WpPluginListResponse>(
    "/wordpress/site/plugins",
  );
  return res.data;
}

/** `found: false` means the site has never saved this plugin's options. */
export interface WpPluginSettingsGetResponse {
  found: boolean;
  settings: unknown;
}

export interface WpPluginSettingsPutResponse {
  success: true;
  settings: Record<string, unknown>;
}

export interface WpPluginSettingsActionResponse extends WpPluginSettingsPutResponse {
  message: string;
}

/**
 * The plugins whose admin is a settings blob behind `GET|PUT
 * /wordpress/site/{kind}/settings`. re:appointment is excluded on purpose — it
 * is a CRUD surface over buttons, not an options row, so it has its own calls.
 */
export type WpSettingsPluginKind = Exclude<
  WpPluginSettingsKind,
  "re-appointment"
>;

/**
 * Read a plugin's options off the workspace's own WordPress site. A site that
 * has never saved the plugin returns `{ found: false }`; the settings page
 * supplies the defaults in that case.
 */
export async function getWorkspacePluginSettings(
  pluginUuid: string,
): Promise<WpPluginSettingsGetResponse> {
  const res = await apiClient.get<WpPluginSettingsGetResponse>(
    `/wordpress/site/plugins/${pluginUuid}/settings`,
  );
  return res.data;
}

/**
 * Write a plugin's options back to the workspace's site.
 *
 * The server merges into the existing option row (shallow for re:cookie, deep
 * for the rest), so callers send the complete settings object they loaded rather
 * than a partial patch. Returns the post-merge object, which is the new truth.
 */
export async function putWorkspacePluginSettings(
  pluginUuid: string,
  settings: Record<string, unknown>,
): Promise<WpPluginSettingsPutResponse> {
  const res = await apiClient.put<WpPluginSettingsPutResponse>(
    `/wordpress/site/plugins/${pluginUuid}/settings`,
    { settings },
  );
  return res.data;
}

export type WpPluginPauseState = { paused: boolean };

/** `GET /wordpress/site/plugins/:pluginUuid/pause` — the plugin's "Live" switch. */
export async function getWorkspacePluginPause(
  pluginUuid: string,
): Promise<WpPluginPauseState> {
  const res = await apiClient.get<WpPluginPauseState>(
    `/wordpress/site/plugins/${pluginUuid}/pause`,
  );
  return res.data;
}

/** `PUT /wordpress/site/plugins/:pluginUuid/pause` — pause or resume. Nothing is deleted. */
export async function putWorkspacePluginPause(
  pluginUuid: string,
  paused: boolean,
): Promise<WpPluginPauseState> {
  const res = await apiClient.put<WpPluginPauseState>(
    `/wordpress/site/plugins/${pluginUuid}/pause`,
    { paused },
  );
  return res.data;
}

/** `POST /wordpress/site/plugins/:pluginUuid/{action}` — a plugin-defined op. */
async function pluginAction<T>(pluginUuid: string, action: string): Promise<T> {
  const res = await apiClient.post<T>(
    `/wordpress/site/plugins/${pluginUuid}/${action}`,
  );
  return res.data;
}

/**
 * Regenerate the XML sitemap on the workspace's site (clear cache, rebuild
 * from published pages, update stats).
 */
export function regenerateWorkspaceReIndexSitemap(pluginUuid: string) {
  return pluginAction<WpPluginSettingsPutResponse>(
    pluginUuid,
    "regenerate-sitemap",
  );
}

/** Per-page SEO overview (read-only; edits happen in WP admin). */
export async function getWorkspaceReIndexPageSeo(
  pluginUuid: string,
): Promise<ReIndexPageSeoListResponse> {
  const res = await apiClient.get<ReIndexPageSeoListResponse>(
    `/wordpress/site/plugins/${pluginUuid}/page-seo`,
  );
  return res.data;
}

function pluginUrl(pluginUuid: string, path: string) {
  return `/wordpress/site/plugins/${encodeURIComponent(pluginUuid)}/${path}`;
}

/**
 * Start or cancel a site-wide SEO optimize run.
 *
 * `start` only records the run — the API scheduler builds the queue and works
 * through it, so this returns in milliseconds and the run keeps going after
 * this tab is gone. Watch it with {@link getSeoOptimizeStatus}.
 */
export async function runSeoOptimize(
  pluginUuid: string,
  action: "start" | "cancel",
  mode?: "empty_only" | "overwrite",
): Promise<{ bulk?: ReTranslateBulkState }> {
  const res = await apiClient.post<{ bulk?: ReTranslateBulkState }>(
    pluginUrl(pluginUuid, "seo-optimize"),
    { action, mode },
  );
  return res.data;
}

/** Progress of the site's live SEO optimize run, or the last one it finished. */
export async function getSeoOptimizeStatus(
  pluginUuid: string,
): Promise<{ bulk?: ReTranslateBulkState }> {
  const res = await apiClient.get<{ bulk?: ReTranslateBulkState }>(
    pluginUrl(pluginUuid, "seo-optimize"),
  );
  return res.data;
}

/** Generate SEO copy for one page, outside the bulk queue. */
export async function optimizeSeoPage(
  pluginUuid: string,
  postId: number,
  mode?: "empty_only" | "overwrite",
): Promise<Record<string, unknown>> {
  const res = await apiClient.post<Record<string, unknown>>(
    pluginUrl(pluginUuid, `seo-optimize/${postId}`),
    { mode },
    { timeout: 120_000 },
  );
  return res.data;
}

/** Live Google Places fetch into the WordPress cache transient. */
export function testFetchWorkspaceReReview(pluginUuid: string) {
  return pluginAction<WpPluginSettingsActionResponse>(pluginUuid, "test-fetch");
}

/** Wipe the re:reviews cache transient. */
export function clearWorkspaceReReviewCache(pluginUuid: string) {
  return pluginAction<WpPluginSettingsActionResponse>(
    pluginUuid,
    "clear-cache",
  );
}

/* ── Media library ────────────────────────────────────────────────────── */

export type WpMediaItem = {
  id: number;
  title: string;
  mime_type: string;
  url: string;
  thumb_url: string;
  width: number | null;
  height: number | null;
};

export type WpMediaListResponse = {
  items: WpMediaItem[];
  total: number;
  page: number;
  limit: number;
};

/** Paginated image attachments from the workspace site's media library. */
export async function getWorkspaceWpMedia(opts?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<WpMediaListResponse> {
  const res = await apiClient.get<WpMediaListResponse>(
    "/wordpress/site/media",
    {
      params: {
        page: opts?.page ?? 1,
        limit: opts?.limit ?? 24,
        search: opts?.search || undefined,
      },
    },
  );
  return res.data;
}

/* ── re:appointment ───────────────────────────────────────────────────── */

export interface ReAppointmentButtonsResponse {
  buttons: ReAppointmentButton[];
  /** Published pages, for the "Go to WP Page" action dropdown. */
  pages: ReAppointmentPage[];
  /** Theme slots a button can be auto-placed into. */
  slots: ReAppointmentSlot[];
  /** The site's own buttons (scanned or picked), with their events. */
  site_buttons?: CtaSiteButton[];
  /** Which tags re:cookie loads, for "not on this site yet" warnings. */
  tags?: CtaSiteTags;
}

/** A copy of one page of the site, for the CTA Buttons preview. */
export interface CtaPreviewPage {
  /** The page's real address (after redirects). */
  url: string;
  /** The page with scripts removed and a <base> to itself. */
  html: string;
  /** Same-site paths linked from it, for the page picker. */
  links: string[];
  title: string;
}

export async function getWorkspaceCtaPreviewPage(
  pluginUuid: string,
  path: string,
): Promise<CtaPreviewPage> {
  const res = await apiClient.get<CtaPreviewPage>(
    `/wordpress/site/plugins/${pluginUuid}/preview-page`,
    { params: { path }, timeout: 60_000 },
  );
  return res.data;
}

/** One page as the API's site scan read it (CTA Buttons). */
export interface CtaScannedPage {
  /** Page path without its language prefix. */
  url: string;
  notFound: boolean;
  /** Language prefix of a translated page ("en-us"), "" on the source. */
  lang: string;
  buttons: {
    sel: string;
    label: string;
    href: string;
    kind: CtaSiteButton["kind"];
  }[];
  links: string[];
}

/**
 * Look through the site for its own buttons. The API downloads the pages
 * itself (no frame, no live-preview connection needed); nothing is saved.
 * Up to ~45 s on a slow site, hence the longer timeout.
 */
export async function scanWorkspaceCtaSite(
  pluginUuid: string,
  signal?: AbortSignal,
): Promise<{ pages: CtaScannedPage[]; failed: string[]; via: "direct" | "firecrawl" }> {
  const res = await apiClient.post<{
    pages: CtaScannedPage[];
    failed: string[];
    via: "direct" | "firecrawl";
  }>(
    `/wordpress/site/plugins/${pluginUuid}/site-buttons/scan`,
    {},
    { timeout: 90_000, signal },
  );
  return res.data;
}

/**
 * Replace the site's own buttons and their events. 400 `plugin_outdated` when
 * the site still runs CTA Buttons (re:appointment) older than 1.3.
 */
export async function saveWorkspaceCtaSiteButtons(
  pluginUuid: string,
  buttons: CtaSiteButton[],
): Promise<{ site_buttons: CtaSiteButton[] }> {
  const res = await apiClient.put<{ site_buttons: CtaSiteButton[] }>(
    `/wordpress/site/plugins/${pluginUuid}/site-buttons`,
    { buttons },
  );
  return res.data;
}

/**
 * List the re:appointment CTA buttons on the workspace's own site, along with
 * the page and slot options the editor needs. A site with the plugin installed
 * but no buttons yet returns an empty `buttons` array — not an error.
 */
export async function getWorkspaceReAppointmentButtons(
  pluginUuid: string,
): Promise<ReAppointmentButtonsResponse> {
  const res = await apiClient.get<ReAppointmentButtonsResponse>(
    `/wordpress/site/plugins/${pluginUuid}/buttons`,
  );
  return res.data;
}

export async function createWorkspaceReAppointmentButton(
  pluginUuid: string,
  config: Partial<ReAppointmentButtonConfig>,
): Promise<ReAppointmentButton> {
  const res = await apiClient.post<ReAppointmentButton>(
    `/wordpress/site/plugins/${pluginUuid}/buttons`,
    config,
  );
  return res.data;
}

/**
 * Update one button. The server merges the payload over the button's stored
 * config, so an omitted field keeps its current value.
 */
export async function updateWorkspaceReAppointmentButton(
  pluginUuid: string,
  buttonId: number,
  config: Partial<ReAppointmentButtonConfig>,
): Promise<ReAppointmentButton> {
  const res = await apiClient.put<ReAppointmentButton>(
    `/wordpress/site/plugins/${pluginUuid}/buttons/${buttonId}`,
    config,
  );
  return res.data;
}

export async function deleteWorkspaceReAppointmentButton(
  pluginUuid: string,
  buttonId: number,
): Promise<{ success: true; id: number }> {
  const res = await apiClient.delete<{ success: true; id: number }>(
    `/wordpress/site/plugins/${pluginUuid}/buttons/${buttonId}`,
  );
  return res.data;
}

export interface ReAppointmentPickerUrlResponse {
  /** Signed front-end URL to load in the picker iframe. */
  picker_url: string;
  /** ISO timestamp when the signed URL stops working. */
  expires_at: string;
}

/**
 * Mint a short-lived, signed URL that opens the plugin's live placement picker
 * on the site's own front end — no WordPress login. `parentOrigin` must be this
 * app's origin (it is bound into the signature and used for framing/postMessage).
 *
 * The server responds 400 with `{ code: "sso_required" }` when the site has not
 * completed the SSO connect handshake; callers should fall back to the manual
 * placement UI in that case.
 */
export async function getWorkspaceReAppointmentPickerUrl(
  pluginUuid: string,
  parentOrigin: string,
  buttonId: number,
): Promise<ReAppointmentPickerUrlResponse> {
  const res = await apiClient.get<ReAppointmentPickerUrlResponse>(
    `/wordpress/site/plugins/${pluginUuid}/picker-url`,
    { params: { parentOrigin, buttonId } },
  );
  return res.data;
}

/* ── re:banner ────────────────────────────────────────────────────────── */

export interface ReBannersResponse {
  banners: ReBanner[];
  /** Published pages and posts, for the CTA target and the page rules. */
  link_targets: ReBannerLinkTarget[];
  /** The site's timezone, so the editor can say which clock the dates are on. */
  timezone: string;
  /**
   * The text-banner styles THIS site can render, key => label: the plugin's
   * reference set plus whatever its theme registered. Sent rather than
   * hard-coded here, because a copy in the dashboard would be wrong on the
   * first site that adds one of its own — which is the case the variant exists
   * for. Empty on a site whose plugin predates the text variant.
   */
  text_styles: Record<string, string>;
}

/**
 * List the banners on the workspace's own site. A site with the plugin
 * installed but no banners yet returns an empty `banners` array — not an error.
 */
export async function getWorkspaceReBanners(
  pluginUuid: string,
): Promise<ReBannersResponse> {
  const res = await apiClient.get<ReBannersResponse>(
    `/wordpress/site/plugins/${pluginUuid}/banners`,
  );
  return res.data;
}

export async function createWorkspaceReBanner(
  pluginUuid: string,
  config: Partial<ReBannerConfig>,
): Promise<ReBanner> {
  const res = await apiClient.post<ReBanner>(
    `/wordpress/site/plugins/${pluginUuid}/banners`,
    config,
  );
  return res.data;
}

/**
 * Update one banner. The server merges the payload over the banner's stored
 * config, so an omitted field keeps its current value.
 *
 * Responds 400 carrying the plugin's own wording when the schedule window is
 * invalid (an end date before its start), so surface the message rather than a
 * generic failure.
 */
export async function updateWorkspaceReBanner(
  pluginUuid: string,
  bannerId: number,
  config: Partial<ReBannerConfig>,
): Promise<ReBanner> {
  const res = await apiClient.put<ReBanner>(
    `/wordpress/site/plugins/${pluginUuid}/banners/${bannerId}`,
    config,
  );
  return res.data;
}

export async function deleteWorkspaceReBanner(
  pluginUuid: string,
  bannerId: number,
): Promise<{ success: true; id: number }> {
  const res = await apiClient.delete<{ success: true; id: number }>(
    `/wordpress/site/plugins/${pluginUuid}/banners/${bannerId}`,
  );
  return res.data;
}

/* ── Tag manager ──────────────────────────────────────────────────────── */

export async function getTagPickerUrl(
  pluginUuid: string,
  parentOrigin: string,
  path: string,
): Promise<{ picker_url: string; expires_at: string }> {
  const res = await apiClient.get<{ picker_url: string; expires_at: string }>(
    `/wordpress/site/plugins/${pluginUuid}/tag-picker-url`,
    { params: { parentOrigin, path } },
  );
  return res.data;
}

/** The page in picker mode, downloaded by the API, for sites that refuse to be framed. */
export async function getTagPageCopy(
  pluginUuid: string,
  parentOrigin: string,
  path: string,
): Promise<{ url: string; html: string }> {
  const res = await apiClient.get<{ url: string; html: string }>(
    `/wordpress/site/plugins/${pluginUuid}/tag-page-copy`,
    { params: { parentOrigin, path }, timeout: 60_000 },
  );
  return res.data;
}

export async function getTagManagerPages(
  pluginUuid: string,
): Promise<{ pages: TmPage[] }> {
  const res = await apiClient.get<{ pages: TmPage[] }>(
    `/wordpress/site/plugins/${pluginUuid}/pages`,
  );
  return res.data;
}
