import { Link } from "react-router";
import { usePendingPathname } from "~/lib/nav/use-pending-nav";
import {
  Children,
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import { cn } from "~/lib/utils";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Building2,
  ChevronDown,
  HomeIcon,
  LogOut,
  Megaphone,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Store,
  Users,
  X,
  Search,
  Headset,
  LifeBuoy,
} from "lucide-react";
import { SafeImg } from "~/components/atom/safe-img";

import { useAuthContext } from "~/providers/auth-provider";
import { LanguageSwitcher } from "~/components/language-switcher";
import { ContactSalesDialog } from "~/components/sales-contact/contact-sales-dialog";

import logoUrl from "~/components/icons/re_praesent-mark-brand-hor.svg?url";
import { activeChild, activeSection, useNavSections } from "~/lib/nav/sections";
import { useNavModel } from "~/lib/nav/use-nav-model";
import { useToday } from "~/lib/hooks/useToday";
import { MarkerCount } from "~/components/notebook/stat";
import { useAgencyRequestCount } from "~/lib/hooks/use-agency-request-count";
import { useSupportBadges } from "~/components/support/use-support-badges";
import { useGuide } from "~/components/help-center/guide-panel";
import { useGuideAvailable } from "~/components/help-center/use-guide";
import { openCommandPalette } from "~/components/notebook/command-palette";
import { isMacPlatform } from "~/lib/utils/platform";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { WorkspaceList, useWorkspaceHint } from "~/components/notebook/workspace-list";

/**
 * True while the desktop sidebar is collapsed to its icon rail. NavLink and
 * PipelineNav read it so every call site keeps its normal children — in
 * collapsed mode only the leading icon is rendered, which also hides badges
 * and bare text nodes without touching thirty call sites.
 */
const SidebarCollapsedContext = createContext(false);

const COLLAPSE_STORAGE_KEY = "sidebar_collapsed";

function NavLink({
  to,
  isActive,
  children,
  disabled,
  onClick,
  className,
}: {
  to: string;
  isActive: boolean;
  children: React.ReactNode;
  disabled?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  className?: string;
}) {
  const collapsed = useContext(SidebarCollapsedContext);
  return (
    <Link
      to={to}
      prefetch="intent"
      onClick={onClick}
      aria-disabled={disabled}
      className={[
        "flex items-center rounded-lg py-2 text-[13px] font-medium",
        collapsed ? "justify-center px-0" : "gap-2.5 px-3",
        "border-l-2 transition-all duration-150",
        disabled
          ? "cursor-not-allowed border-transparent text-white/25"
          : isActive
            ? "border-marker bg-white/[0.07] text-white"
            : "border-transparent text-white/55 hover:bg-white/5 hover:text-white/85",
        className ?? "",
      ].join(" ")}
    >
      {collapsed ? Children.toArray(children)[0] : children}
    </Link>
  );
}

/** Opens ⌘K. The hint is added after hydration (platform-specific). */
function SearchRow() {
  const { t } = useTranslation();
  const collapsed = useContext(SidebarCollapsedContext);
  const [hint, setHint] = useState("");
  useEffect(() => {
    // Keyboard shortcuts mean nothing on a phone.
    const touch = window.matchMedia?.("(pointer: coarse)").matches;
    setHint(touch ? "" : isMacPlatform() ? "⌘K" : "Ctrl K");
  }, []);
  return (
    <button
      type="button"
      data-search-hint=""
      onClick={openCommandPalette}
      title={collapsed ? t("command.title", "Go to or search") : undefined}
      className={cn(
        "mb-2 flex w-full items-center rounded-lg border border-white/[0.07] bg-white/[0.03] py-2 text-[13px] text-white/45 transition-colors hover:border-white/15 hover:text-white/75",
        collapsed ? "justify-center px-0" : "gap-2.5 px-3"
      )}
    >
      <Search className="h-4 w-4 shrink-0" />
      {!collapsed && (
        <>
          <span className="flex-1 truncate text-left">
            {t("command.short", "Search")}
          </span>
          <span className="num text-[11px] text-white/30">{hint}</span>
        </>
      )}
    </button>
  );
}

/**
 * The main list: five jobs, not thirty modules (NOTEBOOK_UX_PLAN.md §2).
 * Each section's own pages are one tap away in the tab strip at the top of
 * the content. Only Website nests, for its Live and Staging sites.
 */
function MainSections({ onClose }: { onClose?: () => void }) {
  // The page being opened counts as current, so the tap shows at once.
  const navPath = usePendingPathname().pathname;
  const sections = useNavSections();
  const active = activeSection(sections, navPath);
  const today = useToday("me", !!sections);
  const counts = today.data && today.data.supported ? today.data.counts : null;
  const needsYou = counts
    ? // People waiting — the same number the Today greeting shows.
      counts.new_leads + counts.follow_ups_due + (counts.signups ?? 0)
    : 0;
  const collapsed = useContext(SidebarCollapsedContext);
  const support = useSupportBadges();
  if (!sections) return null;
  return (
    <>
      <SearchRow />
      {sections.map((section) => {
        const Icon = section.icon;
        const isActive = active?.key === section.key;
        // Nested entries open with their section (the site list behind them is
        // already loaded) and then carry the marker, so the section doesn't.
        const nested = !collapsed && isActive && !!section.children?.length;
        const current = isActive && nested ? activeChild(section, navPath) : null;
        return (
          <div key={section.key}>
            <NavLink
              to={section.to}
              isActive={isActive && !nested}
              onClick={() => {
                section.onSelect?.();
                onClose?.();
              }}
              className={isActive && nested ? "!text-white" : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{section.label}</span>
              {section.key === "today" && needsYou > 0 ? (
                <MarkerCount n={needsYou} dark className="ml-auto" />
              ) : null}
              {section.key === "support" && support.queueOpen > 0 ? (
                <MarkerCount n={support.queueOpen} dark className="ml-auto" />
              ) : null}
            </NavLink>
            {nested ? (
              // The same rows as every other entry, set in under Website.
              <div className="pl-5">
                {section.children!.map((child) => {
                  const ChildIcon = child.icon;
                  return (
                    <NavLink
                      key={child.key}
                      to={child.to}
                      isActive={current?.key === child.key}
                      onClick={() => {
                        child.onSelect?.();
                        onClose?.();
                      }}
                    >
                      <ChildIcon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{child.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

export function Sidebar({
  onClose,
  className,
  collapsible = false,
}: {
  onClose?: () => void;
  className?: string;
  /** Desktop instance only — the mobile sheet always renders expanded. */
  collapsible?: boolean;
}) {
  const { logout, isLoggingOut } = useAuthContext();
  const { t, i18n } = useTranslation();
  // The page being opened counts as current, so the tap shows at once.
  const navPath = usePendingPathname().pathname;
  // Who sees what: shared with the phone menu sheet (~/lib/nav/use-nav-model).
  const {
    currentWorkspace,
    workspaces,
    brand,
    showBrandSwitchEntry,
    hasMultipleWorkspaces,
    isDoorboostBrandWs,
    showContactSales,
    inSettings,
    settingsGroups,
    switchWorkspace: handleWorkspaceChange,
    switchToBrand,
    agencyChildren,
    showBilling,
  } = useNavModel();
  const [pickerOpen, setPickerOpen] = useState(false);
  const hintOf = useWorkspaceHint();
  const currentHint = currentWorkspace ? hintOf(currentWorkspace) : null;
  const [contactOpen, setContactOpen] = useState(false);
  const helpBadges = useSupportBadges();
  const guide = useGuide();
  const guideAvailable = useGuideAvailable();
  // Root admins: businesses waiting for an agency-mode decision.
  const agencyRequests = useAgencyRequestCount();

  // Collapsed = icon rail. Restored from localStorage AFTER mount so the SSR
  // markup always matches the first client render (expanded) — a mismatch here
  // would hydrate the whole shell wrong.
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    if (!collapsible) return;
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_STORAGE_KEY) === "1");
    } catch {
      // storage blocked — stay expanded
    }
  }, [collapsible]);
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // storage blocked — the toggle still works for this session
      }
      return next;
    });
  };

  return (
    <SidebarCollapsedContext.Provider value={collapsed}>
      <aside
        className={cn(
          "ink-surface flex h-full shrink-0 flex-col bg-[#111113] border-r border-white/5 transition-[width] duration-200",
          // Inside the phone menu sheet it fills the sheet; a fixed 220px
          // column left a second dark strip beside it.
          onClose ? "w-full border-r-0" : collapsed ? "w-[64px]" : "w-[220px]",
          className
        )}
      >
        {/* Logo */}
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-white/5 gap-2",
            collapsed ? "justify-center px-0" : "px-4"
          )}
        >
          <Link
            to="/"
            className={cn(
              "flex items-center min-w-0",
              collapsed ? "justify-center" : "flex-1"
            )}
            onClick={onClose}
          >
            {collapsed ? (
              <img
                src="/dend-mark-white-favicon.svg"
                alt="Repraesent"
                className="h-7 w-7 opacity-90"
              />
            ) : (
              <img
                src={logoUrl}
                alt="Repraesent"
                className="h-7 w-auto max-w-[120px] brightness-0 invert opacity-90"
              />
            )}
          </Link>
          {collapsible && !collapsed && (
            <button
              onClick={toggleCollapsed}
              className="shrink-0 flex h-7 w-7 items-center justify-center rounded-md text-white/35 hover:text-white/70 hover:bg-white/5 transition-colors"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              className="shrink-0 flex h-7 w-7 items-center justify-center rounded-md text-white/35 hover:text-white/70 hover:bg-white/5 transition-colors"
              aria-label="Close navigation"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Expand control — the header only fits the mark when collapsed */}
        {collapsible && collapsed && (
          <div className="flex shrink-0 justify-center border-b border-white/5 py-1.5">
            <button
              onClick={toggleCollapsed}
              className="flex h-7 w-7 items-center justify-center rounded-md text-white/35 hover:text-white/70 hover:bg-white/5 transition-colors"
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Workspace selector */}
        <div
          className={cn(
            "shrink-0 py-3 border-b border-white/5",
            collapsed ? "px-1.5" : "px-3"
          )}
        >
          {currentWorkspace &&
            (hasMultipleWorkspaces ? (
              <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                <PopoverTrigger asChild>
                  <button
                    title={collapsed ? currentWorkspace.name : undefined}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg py-2 text-left text-[13px] text-white/55 hover:bg-white/5 hover:text-white/80 transition-colors duration-150",
                      collapsed ? "justify-center px-0" : "px-2.5"
                    )}
                  >
                    {(currentWorkspace.avatar_thumb_url ??
                    currentWorkspace.avatar_url) ? (
                      <SafeImg
                        src={
                          (currentWorkspace.avatar_thumb_url ??
                            currentWorkspace.avatar_url)!
                        }
                        className="h-6 w-6 shrink-0 rounded-md bg-white/90 object-contain p-1"
                        fallback={
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-white text-[10px] font-bold">
                            {currentWorkspace.name.charAt(0).toUpperCase()}
                          </div>
                        }
                      />
                    ) : (
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-white text-[10px] font-bold">
                        {currentWorkspace.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    {!collapsed && (
                      <>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-white/70">
                            {currentWorkspace.name}
                          </span>
                          {currentHint ? (
                            <span className="block truncate text-[11px] leading-tight text-white/40">
                              {currentHint}
                            </span>
                          ) : null}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-white/30" />
                      </>
                    )}
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  sideOffset={6}
                  className="flex max-h-[min(70vh,520px)] w-[300px] flex-col overflow-hidden rounded-xl p-0"
                >
                  <WorkspaceList
                    workspaces={workspaces}
                    agencyChildren={agencyChildren}
                    currentId={currentWorkspace.id}
                    brand={showBrandSwitchEntry ? brand : null}
                    onPickBrand={() => {
                      setPickerOpen(false);
                      onClose?.();
                      switchToBrand();
                    }}
                    onPick={(id) => {
                      setPickerOpen(false);
                      if (id !== currentWorkspace.id) handleWorkspaceChange(id);
                    }}
                  />
                </PopoverContent>
              </Popover>
            ) : (
              <div
                title={collapsed ? currentWorkspace.name : undefined}
                className={cn(
                  "flex items-center gap-2 py-2",
                  collapsed ? "justify-center px-0" : "px-2.5"
                )}
              >
                {(currentWorkspace.avatar_thumb_url ??
                currentWorkspace.avatar_url) ? (
                  <SafeImg
                    src={
                      (currentWorkspace.avatar_thumb_url ??
                        currentWorkspace.avatar_url)!
                    }
                    className="h-6 w-6 shrink-0 rounded-md bg-white/90 object-contain p-1"
                    fallback={
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-white text-[10px] font-bold">
                        {currentWorkspace.name.charAt(0).toUpperCase()}
                      </div>
                    }
                  />
                ) : (
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-white text-[10px] font-bold">
                    {currentWorkspace.name.charAt(0).toUpperCase()}
                  </div>
                )}
                {!collapsed && (
                  <span className="truncate text-[13px] font-medium text-white/70">
                    {currentWorkspace.name}
                  </span>
                )}
              </div>
            ))}
        </div>

        {/* Navigation */}
        <nav
          className={cn(
            "min-h-0 flex-1 overflow-y-auto space-y-0.5",
            collapsed ? "p-1.5" : "p-3"
          )}
        >
          {inSettings ? (
            <>
              {/* Separated from the list below so it reads as a way out rather
                than a fifth destination. */}
              <div className="mb-2 border-b border-white/5 pb-2">
                <NavLink to="/" isActive={false} onClick={onClose}>
                  <ArrowLeft className="h-4 w-4 shrink-0" />
                  {t("common.back")}
                </NavLink>
              </div>

              {settingsGroups.map((group) => {
                const items = group.items;
                return (
                  <div key={group.key} className="pb-2">
                    {!collapsed && (
                      <p className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-white/30">
                        {t(group.labelKey, group.fallback)}
                      </p>
                    )}
                    {items.map(({ to, labelKey, Icon }) => (
                      <NavLink
                        key={to}
                        to={to}
                        isActive={navPath.startsWith(to)}
                        onClick={onClose}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{t(labelKey)}</span>
                        {to === "/settings/agencies" && agencyRequests > 0 ? (
                          <MarkerCount n={agencyRequests} dark className="ml-auto" />
                        ) : null}
                      </NavLink>
                    ))}
                  </div>
                );
              })}
            </>
          ) : isDoorboostBrandWs ? (
            <>
              <NavLink
                to="/db-brand"
                isActive={navPath === "/db-brand"}
                onClick={onClose}
              >
                <HomeIcon className="h-4 w-4 shrink-0" />
                {t("nav.home", "Home")}
              </NavLink>
              <NavLink
                to="/brand-retailers"
                isActive={
                  navPath.startsWith("/brand-retailers") ||
                  navPath.startsWith("/db-brand/retailers")
                }
                onClick={onClose}
              >
                <Store className="h-4 w-4 shrink-0" />
                {t("nav.brand_retailers", "Retailers")}
              </NavLink>
              <NavLink
                to="/brand-campaigns"
                isActive={navPath.startsWith("/brand-campaigns")}
                onClick={onClose}
              >
                <Megaphone className="h-4 w-4 shrink-0" />
                {t("nav.brand_campaigns", "Campaigns")}
              </NavLink>
              <NavLink
                to="/brand-leads"
                isActive={navPath.startsWith("/brand-leads")}
                onClick={onClose}
              >
                <Users className="h-4 w-4 shrink-0" />
                {t("nav.brand_leads", "Leads")}
              </NavLink>
            </>
          ) : (
            <MainSections onClose={onClose} />
          )}
        </nav>

        {/* Bottom: language → settings/billing → logout */}
        <div
          className={cn(
            "shrink-0 border-t border-white/5 space-y-0.5",
            collapsed ? "p-1.5" : "p-3"
          )}
        >
          <div className={collapsed ? "px-0 py-1 pb-2" : "px-3 py-1 pb-2"}>
            <LanguageSwitcher
              variant={collapsed ? "grid-dark" : "dark"}
              persistToDb
            />
          </div>
          {/* Help: the guide first (opens beside the page), "Write to us" inside it. */}
          {guideAvailable ? (
          <button
            type="button"
            onClick={() => {
              onClose?.();
              guide.toggleGuide();
            }}
            aria-pressed={guide.open}
            title={collapsed ? t("guide.helpNav", "Help") : undefined}
            className={cn(
              "flex w-full items-center rounded-lg border-l-2 py-2 text-[13px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/25",
              collapsed ? "justify-center px-0" : "gap-2.5 px-3",
              guide.open || navPath.startsWith("/guide") || navPath.startsWith("/help")
                ? "border-marker bg-white/[0.07] text-white"
                : "border-transparent text-white/55 hover:bg-white/5 hover:text-white/85",
            )}
          >
            <LifeBuoy className="h-4 w-4 shrink-0" aria-hidden />
            {collapsed ? (
              <span className="sr-only">{t("guide.helpNav", "Help")}</span>
            ) : (
              <>
                <span className="truncate">{t("guide.helpNav", "Help")}</span>
                {helpBadges.helpWaiting > 0 ? (
                  <MarkerCount n={helpBadges.helpWaiting} dark className="ml-auto" />
                ) : (
                  <kbd className="ml-auto rounded border border-white/15 px-1.5 text-[11px] font-normal text-white/40">?</kbd>
                )}
              </>
            )}
          </button>
          ) : null}
          {showContactSales && (
            <button
              type="button"
              onClick={() => setContactOpen(true)}
              title={collapsed ? t("salesContact.nav") : undefined}
              className={cn(
                "flex w-full items-center rounded-lg border-l-2 border-transparent py-2 text-[13px] font-medium text-white/45 transition-all duration-150 hover:bg-white/5 hover:text-white/75 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/25",
                collapsed ? "justify-center px-0" : "gap-2.5 px-3"
              )}
            >
              <Headset className="h-4 w-4 shrink-0" aria-hidden />
              {collapsed ? (
                <span className="sr-only">{t("salesContact.nav")}</span>
              ) : (
                <span className="truncate">{t("salesContact.nav")}</span>
              )}
            </button>
          )}
          {!isDoorboostBrandWs && (
            <>
              {/* Hidden inside settings: the nav above already lists every
                section, so this would sit here permanently highlighted. */}
              {!inSettings && (
                <NavLink
                  to="/settings/profile"
                  isActive={false}
                  onClick={onClose}
                >
                  <Settings className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t("nav.settings")}</span>
                  {agencyRequests > 0 ? <MarkerCount n={agencyRequests} dark className="ml-auto" /> : null}
                </NavLink>
              )}
              {showBilling ? (
                <NavLink
                  to="/billing"
                  isActive={navPath === "/billing"}
                  onClick={onClose}
                >
                  <Package className="h-4 w-4 shrink-0" />
                  {t("nav.billing")}
                </NavLink>
              ) : null}
            </>
          )}
          <button
            onClick={() => logout()}
            disabled={isLoggingOut}
            title={collapsed ? t("nav.logout") : undefined}
            className={cn(
              "flex w-full items-center rounded-lg py-2 text-[13px] font-medium text-white/35 hover:bg-white/5 hover:text-white/60 transition-all duration-150 disabled:opacity-50",
              collapsed ? "justify-center px-0" : "gap-2.5 px-3"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed &&
              (isLoggingOut ? t("common.loading") : t("nav.logout"))}
          </button>

          {/* Legal links — no room on the rail */}
          {(() => {
            if (collapsed) return null;
            const isEn = i18n.language === "en";
            const base = isEn
              ? "https://repraesent.com/en"
              : "https://repraesent.com";
            return (
              <div className="flex items-center gap-3 px-3 pt-1">
                <a
                  href={`${base}/privacy.html`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] text-white/20 hover:text-white/45 transition-colors"
                >
                  {isEn ? "Privacy" : "Datenschutz"}
                </a>
                <span className="text-white/10 text-[10px]">·</span>
                <a
                  href={`${base}/impressum.html`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] text-white/20 hover:text-white/45 transition-colors"
                >
                  Impressum
                </a>
              </div>
            );
          })()}
        </div>
      </aside>
      {showContactSales && (
        <ContactSalesDialog open={contactOpen} onOpenChange={setContactOpen} />
      )}
    </SidebarCollapsedContext.Provider>
  );
}
