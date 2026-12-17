import {
  type RouteConfig,
  index,
  route,
  layout,
} from "@react-router/dev/routes";

export default [
  route("health", "routes/health.ts"),
  route("login", "routes/login.tsx"),
  route("register", "routes/register.tsx"),
  route("demo", "routes/demo.tsx"),
  route("auth/callback", "routes/auth.callback.tsx"),
  route("book/:configId", "routes/book.$configId.tsx"),
  route("f/:formId", "routes/f.$formId.tsx"),
  // Hosted AI assistant page (widget_type "page"). Public, noindex.
  route("a/:assistantId", "routes/a.$assistantId.tsx"),
  // Product forms: where Stripe Checkout sends the buyer back.
  route("f/:formId/thanks", "routes/f.$formId.thanks.tsx"),
  // Campaign-email unsubscribe landing. Public: the token in the path is the
  // capability, and recipients are rarely logged-in users.
  route("unsubscribe/:token", "routes/unsubscribe.$token.tsx"),
  // Public order tracking. Above _protected on purpose: a customer following
  // this link from an email has no session and must never meet the login page.
  route("t/:token", "routes/t.$token.tsx"),
  // A customer's own appointment: see it, confirm, move or cancel. Public —
  // the signed token is the capability (APPOINTMENTS_PLAN.md step 4).
  route("booking/:token", "routes/booking.$token.tsx"),

  layout("routes/_protected.tsx", [
    route("no-workspace", "routes/no-workspace.tsx"),
    route("auth/workspace-picker", "routes/auth.workspace-picker.tsx"),
    route("pending", "routes/pending.tsx"),
    route("closed", "routes/closed.tsx"),
    // Onboarding v2 (ONBOARDING_V2_PLAN.md): own full-screen layout.
    route("onboarding/start/:step?", "routes/onboarding.start.tsx"),
    route("onboarding/chat", "routes/onboarding.chat.tsx"),
    route("onboarding/in-progress", "routes/onboarding.in-progress.tsx"),
    route("welcome", "routes/welcome.tsx"),
    layout("routes/_onboarding-layout.tsx", [
      route("onboarding/profile", "routes/onboarding.profile.tsx"),
      // The old steps now lead into the wizard (bookmarks, emails, and the
      // DoorBoost "start fresh" button, which stays untouched).
      route("onboarding/workspace", "routes/onboarding.legacy-redirect.tsx", { id: "onboarding-legacy-workspace" }),
      route("onboarding/products", "routes/onboarding.legacy-redirect.tsx", { id: "onboarding-legacy-products" }),
      route("onboarding/offers", "routes/onboarding.legacy-redirect.tsx", { id: "onboarding-legacy-offers" }),
      route("onboarding/billing", "routes/onboarding.legacy-redirect.tsx", { id: "onboarding-legacy-billing" }),
      route(
        "onboarding/doorboost-choice",
        "routes/onboarding.doorboost-choice.tsx",
      ),
      route(
        "onboarding/doorboost-restore",
        "routes/onboarding.doorboost-restore.tsx",
      ),
      route("onboarding/sync-pending", "routes/onboarding.sync-pending.tsx"),
    ]),
    layout("routes/_brand-layout.tsx", [
      route("brand", "routes/brand.tsx"),
      route("brand/workspaces", "routes/brand.workspaces.tsx"),
      route("brand/analytics", "routes/brand.analytics.tsx"),
      route("brand/social-ads", "routes/brand.social-ads.tsx"),
      route("brand/activity", "routes/brand.activity.tsx"),
      route("brand/orders", "routes/brand.orders.tsx"),
    ]),
    layout("routes/_dashboard-layout.tsx", [
      index("routes/home.tsx"),
      route("results", "routes/results.tsx"),
      // Call queue: "Start calls" on Today (MOBILE_PACKAGE_PLAN.md C1).
      route("calls", "routes/calls.tsx"),
      // AI visibility (pilot flag `aiVisibility`, AI_VISIBILITY_PLAN.md).
      route("ai-visibility", "routes/ai-visibility.tsx", [
        index("routes/ai-visibility._index.tsx"),
        route("setup", "routes/ai-visibility.setup.tsx"),
        route("actions", "routes/ai-visibility.actions.tsx"),
        route("website", "routes/ai-visibility.website.tsx"),
        route("prompts", "routes/ai-visibility.prompts.tsx"),
        route("prompts/:promptId", "routes/ai-visibility.prompts.$promptId.tsx"),
        route("competitors", "routes/ai-visibility.competitors.tsx"),
        route("sources", "routes/ai-visibility.sources.tsx"),
        route("answers", "routes/ai-visibility.answers.tsx"),
        route("plan", "routes/ai-visibility.plan.tsx"),
      ]),
      // Workspace subscription + invoices. Moved off /products so the Stripe
      // catalogue can take that path; the sidebar already called it Billing.
      route("billing", "routes/billing.tsx"),
      // Live proxy over the workspace's connected Stripe catalogue.
      route("products", "routes/products.tsx"),
      route("forms", "routes/forms._index.tsx"),
      route("forms/:formId", "routes/forms.$formId.tsx"),
      // Website AI assistant (pilot flag `aiAssistant`).
      route("ai-assistants", "routes/ai-assistants._index.tsx"),
      route(
        "ai-assistants/:assistantId",
        "routes/ai-assistants.$assistantId.tsx",
      ),
      route("lead-form", "routes/lead-form.tsx"),
      // Moved to /settings/confirmation-emails; old links still work.
      route("email/confirmation", "routes/email.confirmation-redirect.tsx"),
      route("lead-form/:leadId", "routes/lead-form.$leadId.tsx"),
      route("contacts", "routes/contacts.tsx"),
      // Bring in a contact file (CONTACT_IMPORT_PLAN.md): new, or reopen one.
      route("contacts/import", "routes/contacts.import.tsx", { id: "contact-import-new" }),
      route("contacts/import/:importId", "routes/contacts.import.tsx", { id: "contact-import" }),
      route("contacts/:contactId", "routes/contacts.$contactId.tsx"),
      // Companies are contacts of kind "company": same pages, their own place.
      route("companies", "routes/contacts.tsx", { id: "companies" }),
      route("companies/:contactId", "routes/contacts.$contactId.tsx", {
        id: "company-detail",
      }),
      route("mail", "routes/mail.tsx"),
      route("pipeline", "routes/pipeline.tsx"),
      // Before :dealId so "make" is not read as a deal id.
      route("pipeline/make", "routes/pipeline.make.tsx"),
      route("pipeline/:dealId", "routes/pipeline.$dealId.tsx"),
      // Appointments (APPOINTMENTS_PLAN.md, pilot `appointmentBook`). The old
      // Baikal booking-page settings moved one level down; without the pilot,
      // /appointments forwards there so nothing changes for those workspaces.
      route("appointments", "routes/appointments._index.tsx"),
      route("appointments/booking-page", "routes/appointments.tsx"),
      route("appointments/calendar", "routes/appointments.calendar.tsx"),
      route("appointments/calendars", "routes/appointments.calendars.tsx"),
      route("appointments/calendars/:calendarId", "routes/appointments.calendars.$calendarId.tsx"),
      route("appointments/:appointmentId", "routes/appointments.$appointmentId.tsx"),
      route("calendar", "routes/calendar.tsx"),
      route("analytics", "routes/analytics.tsx"),
      route("social-ads", "routes/social-ads.tsx"),
      // Live proxy over the workspace's connected OpenAI Ads account.
      route("openai-ads", "routes/openai-ads.tsx"),
      route("openai-ads/new", "routes/openai-ads.new.tsx"),
      route("sync", "routes/sync.tsx"),
      // Moved to /settings/email-accounts/setup; old links still work.
      route("email", "routes/email.tsx"),
      route("tasks", "routes/tasks.tsx"),
      route("website", "routes/wordpress.tsx"),
      // The staging copies of the site, apart from the live one.
      route("website/staging", "routes/website.staging.tsx"),
      // Settings for the site as a whole (tracking tags, search engines). The
      // services' own screens are one level down, by plugin UUID.
      route("website/settings", "routes/website.settings.tsx"),
      route(
        "website/settings/:pluginUuid",
        "routes/wordpress.settings.$settingsKind.tsx",
      ),
      route("workflows", "routes/workflows._index.tsx"),
      route("workflows/:workflowId", "routes/workflows.$workflowId.tsx"),
      // Email marketing (pilot flag `emailCampaigns`). `/campaigns` is free —
      // the ad-analytics feature lives at /brand-campaigns and /social-ads.
      route("campaigns", "routes/campaigns._index.tsx"),
      route("campaigns/new", "routes/campaigns.new.tsx"),
      route("campaigns/:campaignId", "routes/campaigns.$campaignId.tsx"),
      route("segments", "routes/segments._index.tsx"),
      route("segments/:segmentId", "routes/segments.$segmentId.tsx"),
      route("email-templates", "routes/email-templates._index.tsx"),
      route(
        "email-templates/:templateId",
        "routes/email-templates.$templateId.tsx",
      ),
      route("media/:view?", "routes/media.tsx"),
      route("guide", "routes/guide._index.tsx"),
      route("guide/:slug", "routes/guide.$slug.tsx"),
      route("help", "routes/help._index.tsx"),
      route("help/:ticketId", "routes/help.$ticketId.tsx"),
      route("support/:ticketId?", "routes/support.tsx"),
      route("businesses", "routes/businesses.tsx"),
      route("settings", "routes/settings._layout.tsx", [
        index("routes/settings._index.tsx"),
        route("profile", "routes/settings.profile.tsx"),
        route("team", "routes/settings.team.tsx"),
        route("team/inquiry-message", "routes/settings.team.inquiry-message.tsx"),
        route("email-accounts", "routes/settings.email-accounts.tsx"),
        // "Set up in your email app" for one hosted mailbox (?account=<id>).
        route("email-accounts/setup", "routes/settings.email-accounts.setup.tsx"),
        route("confirmation-emails", "routes/lead-form.fallback.tsx"),
        route("integrations", "routes/settings.integrations.tsx"),
        route("openai-ads", "routes/settings.openai-ads.tsx"),
        route("ai", "routes/settings.ai.tsx"),
        route("notifications", "routes/settings.notifications.tsx"),
        route("email-notifications", "routes/settings.email-notifications.tsx"),
        route("phone-alerts", "routes/settings.phone-alerts.tsx"),
        route("business-profile", "routes/settings.business-profile.tsx"),
        route("calendars", "routes/settings.calendars.tsx"),
        route("bcc", "routes/settings.bcc.tsx"),
        route("pipelines", "routes/settings.pipelines.tsx"),
        route("onboarding", "routes/settings.onboarding.tsx"),
        route("support", "routes/settings.support.tsx"),
        route("guide", "routes/settings.guide._index.tsx"),
        route("guide/:id", "routes/settings.guide.$id.tsx"),
        route("agency", "routes/settings.agency.tsx"),
        route("activity", "routes/settings.activity.tsx"),
        route("agencies", "routes/settings.agencies.tsx"),
      ]),
      route("instructions", "routes/instructions.tsx"),
      route("db-brand", "routes/db-brand._index.tsx"),
      route("brand-retailers", "routes/brand-retailers.tsx"),
      route("brand-campaigns", "routes/brand-campaigns.tsx"),
      route("brand-leads", "routes/brand-leads.tsx"),
      route(
        "db-brand/retailers/:retailerId/social-ads",
        "routes/db-brand.retailers.$retailerId.social-ads.tsx",
      ),
      route(
        "db-brand/retailers/:retailerId/social-ads/:campaignId",
        "routes/db-brand.retailers.$retailerId.social-ads.$campaignId.tsx",
      ),
      route(
        "db-brand/retailers/:retailerId/leads",
        "routes/db-brand.retailers.$retailerId.leads.tsx",
      ),
      route(
        "db-brand/retailers/:retailerId/leads/:leadId",
        "routes/db-brand.retailers.$retailerId.leads.$leadId.tsx",
      ),
      // Anything else inside the app: a not-found card, menu still there.
      route("*", "routes/not-found.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
