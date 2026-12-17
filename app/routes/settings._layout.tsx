import { Outlet, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { BackLink } from "~/components/notebook/back-link";

/**
 * Which section is open, as an i18n key stem.
 *
 * Longest-first: `/settings/email-accounts` must be tested before any looser
 * prefix. `profile` is the fallback, which also covers a bare `/settings` for
 * the instant before `settings._index.tsx` redirects.
 */
const SECTIONS = [
  { match: "/settings/email-notifications", key: "emailNotifications" },
  { match: "/settings/phone-alerts", key: "phoneAlerts" },
  { match: "/settings/business-profile", key: "businessProfile" },
  { match: "/settings/email-accounts/setup", key: "emailSetup", back: "/settings/email-accounts" },
  { match: "/settings/email-accounts", key: "emailAccounts" },
  { match: "/settings/confirmation-emails", key: "confirmationEmails" },
  { match: "/settings/notifications", key: "notifications" },
  { match: "/settings/integrations", key: "integrations" },
  { match: "/settings/openai-ads", key: "openaiAds" },
  { match: "/settings/ai", key: "ai" },
  { match: "/settings/calendars", key: "calendars" },
  { match: "/settings/pipelines", key: "pipelines" },
  { match: "/settings/onboarding", key: "onboarding" },
  { match: "/settings/support", key: "support" },
  { match: "/settings/guide", key: "guide" },
  { match: "/settings/agencies", key: "agencies" },
  { match: "/settings/agency", key: "agency" },
  { match: "/settings/activity", key: "activity" },
  { match: "/settings/team/inquiry-message", key: "inquiryMessage", back: "/settings/team" },
  { match: "/settings/team", key: "team" },
  { match: "/settings/bcc", key: "bcc" },
] as const;

/**
 * Chrome for the settings pages.
 *
 * Navigation used to be a tab strip here; it now lives in the sidebar, which
 * swaps into a settings sub-mode for any `/settings` route. What remains is the
 * heading — and it has to name the *section*, because none of the four child
 * pages renders its own `<h1>`; without this they would all read "Settings".
 *
 * Titles reuse each page's existing `metaTitle`/`metaDescription`, already
 * translated in every locale for `useDocumentMeta`.
 */
export default function SettingsLayout() {
  const { t } = useTranslation();
  const location = useLocation();

  const section = SECTIONS.find((s) => location.pathname.startsWith(s.match));
  const key = section?.key ?? "profile";
  // A page one level inside a section (Team → inquiry message) goes back to
  // that section, on every screen size.
  const back = section && "back" in section ? section.back : null;
  // Bare /settings: the phone list page (desktop redirects to the profile).
  const isIndex = location.pathname.replace(/\/+$/, "") === "/settings";

  return (
    <div className="mx-auto w-full max-w-[1280px] p-4 sm:p-6 sm:py-10! space-y-6 sm:space-y-8 app-fade-in max-sm:space-y-5">
      <div className="app-fade-up">
        {/* Phones: the way back to every other setting (REDESIGN_PLAN.md §2). */}
        {back ? (
          <BackLink to={back} className="mb-1">
            {t(`settings.${key}.back`)}
          </BackLink>
        ) : !isIndex ? (
          <BackLink to="/settings" className="mb-1 sm:hidden">
            {t("nav.settings", "Settings")}
          </BackLink>
        ) : null}
        <h1 className="title-display text-[26px] font-semibold text-foreground sm:text-[30px]">
          {isIndex ? t("nav.settings", "Settings") : t(`settings.${key}.metaTitle`)}
        </h1>
        {isIndex ? null : (
          <p className="text-sm text-muted-foreground mt-0.5">
            {t(`settings.${key}.metaDescription`)}
          </p>
        )}
      </div>

      {isIndex ? null : <div className="border-t border-border" />}

      <Outlet />
    </div>
  );
}
