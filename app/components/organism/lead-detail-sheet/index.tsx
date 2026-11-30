import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";
import {
  getLead,
  getLeadHistory,
  type Lead,
  type LeadHistoryItem,
  type LeadStatus,
} from "~/lib/api/leads";
import type { Note } from "~/lib/api/notes";
import { LeadNotesSection } from "~/components/organism/lead-notes-section";
import { LeadTasksSection } from "~/components/organism/tasks/lead-tasks-section";
import { LeadSourceIcon } from "~/components/organism/lead-source-icon";
import { LeadStatusSelect } from "~/components/molecule/lead-status-select";
import { useLeadStages } from "~/lib/hooks/usePipelineStages";
import { RequestedTimeNotice } from "~/components/appointment-book/requested-time-notice";
import { LeadSpamButton } from "~/components/organism/lead-spam/lead-spam-button";
import { LeadActionBar } from "~/components/notebook/lead-action-bar";
import { useHideLeadGuard } from "~/lib/leads/use-hide-lead-guard";
import {
  resolveStageLabel,
  resolveStageLabelByKey,
} from "~/lib/pipeline-stages/labels";
import type { TFunction } from "i18next";
import TooltipContainer from "~/components/tooltip-container";
import { Button } from "~/components/ui/button";
import { ChevronDown, ExternalLink, UserPlus } from "lucide-react";
import {
  formatDate,
  formatMoneyFromMinor,
  formatRelativeTime,
} from "~/lib/utils/format";
import { cn } from "~/lib/utils";
import { personNameOr } from "~/lib/contacts/display-name";
import { getWorkspaceDetail } from "~/lib/api/workspaces";
import { convertLeadToContact, getContact } from "~/lib/api/contacts-crm";
import { ContactHero } from "~/components/organism/contact-detail/contact-hero";
import { useLeadFlow } from "~/components/notebook/lead-flow";
import { ContactEmailSuggestion } from "~/components/organism/contact-email-suggestion";
import { extractErrorMessage } from "~/lib/api/axios-instance";
import type { WorkspaceMemberItem } from "~/components/organism/tasks/task-form-modal";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import {
  appointmentClaimedMetaKeys,
  extractLeadAppointments,
  formatAppointmentRange,
  isAppointmentPast,
} from "~/lib/leads/appointment";
import {
  formatOnboardingValue,
  humanizeField,
  onboardingClaimedMetaKeys,
  onboardingGroups,
  translateOnboardingValue,
} from "~/lib/leads/onboarding";
import { LeadConversation } from "~/components/leads/lead-conversation";
import {
  aiActionPrefixes,
  aiClaimedMetaKeys,
  stripAiActionPrefix,
} from "~/lib/leads/ai-assistant";
import {
  checkoutClaimedMetaKeys,
  extractLeadCheckout,
} from "~/lib/leads/checkout";
import {
  FILTERED_CLAIMED_META_KEYS,
  extractLeadFilterVerdict,
} from "~/lib/leads/filtered";
import { LeadPaymentSection } from "~/components/organism/lead-payment-section";
import { AppointmentProviderIcon } from "~/components/molecule/appointment-provider-icon";
import { UserAvatar } from "~/components/atom/user-avatar";

export function getHistoryItemInitials(item: LeadHistoryItem): string {
  const first = item.user_first_name?.trim() ?? "";
  const last = item.user_last_name?.trim() ?? "";
  if (first && last) return `${first[0]}${last[0]}`.toUpperCase();
  if (first) return first.slice(0, 2).toUpperCase();
  if (last) return last.slice(0, 2).toUpperCase();
  return "S";
}

function abbrevHistoryId(id: unknown): string {
  if (id == null || id === "") return "—";
  const s = String(id);
  return s.length > 14 ? `${s.slice(0, 8)}…` : s;
}

function formatDealHistoryScalar(
  field: string,
  value: unknown,
  t: TFunction,
): string {
  if (value == null || value === "") return "—";
  if (
    field === "expected_close_date" ||
    field === "won_at" ||
    field === "lost_at"
  ) {
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? String(value) : formatDate(d, "PP");
  }
  if (field === "stage" || field === "status") {
    return resolveStageLabelByKey("deal", String(value), t);
  }
  if (field === "contact_id" || field === "assigned_to") {
    return abbrevHistoryId(value);
  }
  return String(value);
}

function formatDealUpdatedAction(item: LeadHistoryItem, t: TFunction): string {
  const raw = item.details?.changes as
    | Record<string, { from?: unknown; to?: unknown }>
    | undefined;
  if (!raw || typeof raw !== "object" || Object.keys(raw).length === 0) {
    return t("pipeline.history.dealUpdatedGeneric", {
      defaultValue: "Deal updated",
    });
  }
  const parts: string[] = [];
  /**
   * A column move is what users think of as the deal "status". The board mirrors
   * `stage` into `status`, so render a single sentence off the stage change and
   * skip the duplicate `status` line.
   */
  const movePair = raw.stage ?? raw.status;
  if (movePair && typeof movePair === "object") {
    const from = formatDealHistoryScalar("stage", movePair.from, t);
    const to = formatDealHistoryScalar("stage", movePair.to, t);
    parts.push(
      t("pipeline.history.statusChanged", {
        from,
        to,
        defaultValue: `Status changed from ${from} to ${to}`,
      }),
    );
  }
  for (const [key, pair] of Object.entries(raw)) {
    if (key === "stage" || key === "status") continue;
    if (!pair || typeof pair !== "object") continue;
    const label = t(`pipeline.history.dealField.${key}`, {
      defaultValue: key.replace(/_/g, " "),
    });
    const from = formatDealHistoryScalar(key, pair.from, t);
    const to = formatDealHistoryScalar(key, pair.to, t);
    parts.push(`${label}: ${from} → ${to}`);
  }
  return parts.length > 0
    ? parts.join(" · ")
    : t("pipeline.history.dealUpdatedGeneric", {
        defaultValue: "Deal updated",
      });
}

export function formatHistoryAction(
  item: LeadHistoryItem,
  t: TFunction,
): string {
  if (item.action === "lead_created")
    return t("leads.detail.historyLeadCreated");
  if (item.action === "lead_created_in_doorboost")
    return t("leads.detail.historyLeadCreatedInDoorboost");
  if (item.action === "lead_historical_synced")
    return t("leads.detail.historyLeadHistoricalSynced");
  if (item.action === "lead_checkout_paid") {
    const amount = item.details?.amount_total as number | null | undefined;
    const currency = item.details?.currency as string | null | undefined;
    return t("leads.detail.historyCheckoutPaid", {
      defaultValue: "Paid {{amount}} via checkout",
      amount:
        amount != null && currency
          ? formatMoneyFromMinor(amount, currency)
          : "",
    });
  }
  if (item.action === "lead_checkout_failed")
    return t("leads.detail.historyCheckoutFailed", {
      defaultValue: "Checkout payment failed",
    });
  if (item.action === "lead_checkout_expired")
    return t("leads.detail.historyCheckoutExpired", {
      defaultValue: "Checkout expired without payment",
    });
  if (item.action === "lead_status_updated") {
    const oldStatus = item.details?.old_status as string | undefined;
    const newStatus = item.details?.new_status as string | undefined;
    const oldLabel = oldStatus
      ? resolveStageLabelByKey("lead", oldStatus, t)
      : "";
    const newLabel = newStatus
      ? resolveStageLabelByKey("lead", newStatus, t)
      : "";
    if (oldLabel && newLabel)
      return t("leads.detail.historyStatusChanged", { oldLabel, newLabel });
    if (newLabel) return t("leads.detail.historyStatusChangedTo", { newLabel });
    return t("leads.detail.historyStatusUpdated");
  }
  if (item.action === "contact_created")
    return t("leads.detail.historyContactCreated", {
      defaultValue: "Contact created",
    });
  if (item.action === "contact_avatar_updated")
    return t("contacts.historyAvatarUpdated", {
      defaultValue: "Contact picture updated",
    });
  if (item.action === "contact_avatar_removed")
    return t("contacts.historyAvatarRemoved", {
      defaultValue: "Contact picture removed",
    });
  if (item.action === "contact_updated")
    return t("leads.detail.historyContactUpdated", {
      defaultValue: "Contact updated",
    });
  if (item.action === "contact_deleted")
    return t("leads.detail.historyContactDeleted", {
      defaultValue: "Contact deleted",
    });
  if (item.action === "photo_added")
    return t("photos.history.added", { defaultValue: "Added a photo" });
  if (item.action === "photo_removed")
    return t("photos.history.removed", { defaultValue: "Removed a photo" });
  if (item.action === "photo_restored")
    return t("photos.history.restored", { defaultValue: "Put a photo back" });
  if (item.action === "note_created") return t("leads.detail.historyNoteAdded");
  if (item.action === "note_updated")
    return t("leads.detail.historyNoteEdited");
  if (item.action === "note_deleted")
    return t("leads.detail.historyNoteDeleted");
  if (item.action === "task_assignee_removed")
    return t("leads.detail.historyTaskAssigneeRemoved", {
      defaultValue: "Task assignee removed",
    });
  if (item.action === "email_sent")
    return t("leads.detail.historyEmailSent", {
      defaultValue: "Email sent: {{subject}}",
      subject: String(item.details?.subject ?? ""),
    });
  if (item.action === "task_created")
    return t("tasks.detail.historyTaskCreated", {
      defaultValue: "Task created",
    });
  if (item.action === "task_updated")
    return t("tasks.detail.historyTaskUpdated", {
      defaultValue: "Task updated",
    });
  if (item.action === "task_deleted")
    return t("tasks.detail.historyTaskDeleted", {
      defaultValue: "Task deleted",
    });
  if (item.action === "deal_created")
    return t("pipeline.history.dealCreated", { defaultValue: "Deal created" });
  if (item.action === "deal_updated") return formatDealUpdatedAction(item, t);
  if (item.action === "deal_outcome_set") {
    const o = item.details?.outcome as string | undefined;
    const prev = item.details?.previous_stage as string | undefined;
    if (o && prev) {
      const from = formatDealHistoryScalar("stage", prev, t);
      const to = formatDealHistoryScalar("stage", o, t);
      return t("pipeline.history.statusChanged", {
        from,
        to,
        defaultValue: `Status changed from ${from} to ${to}`,
      });
    }
    if (o === "won")
      return t("pipeline.history.dealOutcomeWon", {
        defaultValue: "Deal marked as won",
      });
    if (o === "lost")
      return t("pipeline.history.dealOutcomeLost", {
        defaultValue: "Deal marked as lost",
      });
    return t("pipeline.history.dealOutcomeSet", {
      defaultValue: "Deal outcome updated",
    });
  }
  if (item.action === "deal_contact_updated")
    return t("pipeline.history.dealContactUpdated", {
      defaultValue: "Contact link updated",
    });
  if (item.action === "deal_deleted")
    return t("pipeline.history.dealDeleted", { defaultValue: "Deal archived" });

  // Stripe line items, customer and invoices on a deal.
  const d = item.details ?? {};
  const name = String(d.name ?? d.product ?? "");
  const quantity = d.quantity as number | undefined;
  const number = String(d.number ?? d.invoice_id ?? "");
  if (item.action === "deal_product_attached")
    return t("pipeline.history.dealProductAttached", {
      defaultValue: "Added {{name}} (× {{quantity}})",
      name,
      quantity: quantity ?? 1,
    });
  if (item.action === "deal_product_quantity_changed")
    return t("pipeline.history.dealProductQuantityChanged", {
      defaultValue: "Set {{name}} to {{quantity}}",
      name,
      quantity: quantity ?? "",
    });
  if (item.action === "deal_product_detached")
    return t("pipeline.history.dealProductDetached", {
      defaultValue: "Removed {{name}}",
      name,
    });
  if (item.action === "deal_customer_linked")
    return t("pipeline.history.dealCustomerLinked", {
      defaultValue: "Linked Stripe customer {{name}}",
      name: name || String(d.email ?? d.stripe_customer_id ?? ""),
    });
  if (item.action === "deal_customer_created")
    return t("pipeline.history.dealCustomerCreated", {
      defaultValue: "Created Stripe customer {{name}}",
      name: name || String(d.email ?? ""),
    });
  if (item.action === "deal_customer_unlinked")
    return t("pipeline.history.dealCustomerUnlinked", {
      defaultValue: "Unlinked Stripe customer",
    });
  if (item.action === "deal_invoice_created")
    return t("pipeline.history.dealInvoiceCreated", {
      defaultValue: "Created invoice {{number}}",
      number,
    });
  if (item.action === "deal_subscription_created")
    return t("pipeline.history.dealSubscriptionCreated", {
      defaultValue: "Created subscription (invoice {{number}})",
      number,
    });
  if (item.action === "deal_invoice_sent")
    return t("pipeline.history.dealInvoiceSent", {
      defaultValue: "Sent invoice {{number}}",
      number,
    });
  if (item.action === "deal_invoice_voided")
    return t("pipeline.history.dealInvoiceVoided", {
      defaultValue: "Voided invoice {{number}}",
      number,
    });
  if (item.action === "deal_marked_paid")
    return d.paid_source === "stripe"
      ? t("pipeline.history.dealPaidStripe", { defaultValue: "Paid — a Stripe invoice was paid" })
      : t("pipeline.history.dealMarkedPaid", { defaultValue: "Marked as paid" });
  if (item.action === "deal_paid_cleared")
    return t("pipeline.history.dealPaidCleared", { defaultValue: "No longer marked as paid" });
  if (item.action === "deal_invoice_marked_paid")
    return t("pipeline.history.dealInvoiceMarkedPaid", {
      defaultValue: "Marked invoice {{number}} as paid",
      number,
    });
  if (item.action === "deal_invoice_linked")
    return t("pipeline.history.dealInvoiceLinked", {
      defaultValue: "Linked Stripe invoice {{number}}",
      number: number || String(d.stripe_invoice_id ?? ""),
    });
  if (item.action === "deal_invoice_unlinked")
    return t("pipeline.history.dealInvoiceUnlinked", {
      defaultValue: "Unlinked invoice {{number}}",
      number: number || String(d.invoice_id ?? ""),
    });
  if (item.action === "deal_products_replaced")
    return t("pipeline.history.dealProductsReplaced", {
      defaultValue:
        "Replaced products from invoice {{number}} ({{count}} lines)",
      number: number || String(d.stripe_invoice_id ?? ""),
      count:
        (d.inserted as number | undefined) ??
        (d.line_count as number | undefined) ??
        0,
    });
  if (item.action === "deal_subscription_canceled")
    return t("pipeline.history.dealSubscriptionCanceled", {
      defaultValue: "Canceled subscription",
    });
  return item.action.replace(/_/g, " ");
}

export function buildUserLabel(item: LeadHistoryItem, t: TFunction): string {
  const name =
    [item.user_first_name, item.user_last_name]
      .filter(Boolean)
      .join(" ")
      .trim() ||
    item.user_email ||
    t("leads.detail.systemUser");
  return item.user_is_deleted
    ? `${name} (${t("common.deleted", { defaultValue: "Deleted" })})`
    : name;
}

interface LeadDetailSheetProps {
  leadId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Return the save (e.g. `mutateAsync`) so "Hide & block" can wait for the move first. */
  onStatusChange?: (id: string, status: LeadStatus) => void | Promise<unknown>;
  isStatusUpdating?: boolean;
  canEdit?: boolean;
  /**
   * Read-only mode used by brand workspaces. Hides Tasks, the "Full page"
   * link, the status-change dropdown, and the add/edit/delete note controls.
   * Notes + History still render.
   */
  readOnly?: boolean;
  /** Override fetchers when reading via a different (brand-scoped) endpoint. */
  fetchLead?: (id: string) => Promise<Lead>;
  fetchHistory?: (id: string) => Promise<LeadHistoryItem[]>;
  fetchNotes?: (id: string) => Promise<Note[]>;
  /** Cache scope when fetchers are overridden. */
  scopeKey?: string;
}

export function LeadDetailSheet({
  leadId,
  open,
  onOpenChange,
  onStatusChange,
  isStatusUpdating,
  canEdit = true,
  readOnly = false,
  fetchLead,
  fetchHistory,
  fetchNotes,
  scopeKey,
}: LeadDetailSheetProps) {
  const { t } = useTranslation();
  const cacheScope = scopeKey ?? "workspace";

  const leadQueryKey = scopeKey
    ? ["lead", cacheScope, leadId]
    : ["lead", leadId];
  const historyQueryKey = scopeKey
    ? ["lead-history", cacheScope, leadId]
    : ["lead-history", leadId];

  const { data: lead, isLoading: leadLoading } = useQuery({
    queryKey: leadQueryKey,
    queryFn: () => (fetchLead ?? getLead)(leadId!),
    enabled: !!leadId && open,
  });

  const { data: history = [], isLoading: historyLoading } = useQuery({
    queryKey: historyQueryKey,
    queryFn: () => (fetchHistory ?? getLeadHistory)(leadId!),
    enabled: !!leadId && open,
  });

  const queryClient = useQueryClient();

  // The lead detail payload already carries the contact link + same-email match
  // (only the default getLead path — brand/read-only sheets don't need them).
  const linkedContactId = lead?.linked_contact_id ?? null;
  const emailMatch = lead?.contact_email_match ?? null;
  const companyMatch = lead?.contact_company_match ?? null;
  const leadEmail = lead?.email?.trim() ?? "";

  // Same query (and cache key) as the full lead page, so the contact card and
  // its Email button work the same here. Brand / read-only sheets skip it.
  const { data: linkedContactData } = useQuery({
    queryKey: ["contact", linkedContactId],
    queryFn: () => getContact(linkedContactId!),
    enabled: !!linkedContactId && open && !readOnly,
  });
  const leadFlow = useLeadFlow();

  const convertMutation = useMutation({
    mutationFn: () => convertLeadToContact(leadId!),
    onSuccess: () => {
      toast.success(t("leads.detail.convertToContactSuccess"));
      void queryClient.invalidateQueries({ queryKey: leadQueryKey });
      void queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: leadQueryKey });
      toast.error(t("leads.detail.convertToContactError"), {
        description: extractErrorMessage(error),
      });
    },
  });

  const showConvertButton =
    !readOnly &&
    !leadLoading &&
    !linkedContactId &&
    !emailMatch &&
    !companyMatch;

  // Skip the workspace-detail query in read-only mode — it powers task
  // assignment which is hidden in that mode.
  const { data: workspaceData } = useQuery({
    queryKey: ["workspace-detail"],
    queryFn: () => getWorkspaceDetail(),
    enabled: open && !readOnly,
  });

  const workspaceMembers: WorkspaceMemberItem[] = useMemo(
    () =>
      (workspaceData?.members ?? []).map((m) => ({
        user_id: m.user_id,
        user_first_name: m.user_first_name,
        user_last_name: m.user_last_name,
        user_email: m.user_email,
        role: m.role,
      })),
    [workspaceData],
  );

  // Read-only mode disables every write-affordance:
  // - no status change (undefined `onStatusChange` makes the status render as
  //   a static badge inside <LeadInfoSection>)
  // - no Tasks section, no Add/Edit/Delete note controls (canEdit forced off)
  // - no "Full page" link (controlled via `withoutLink`)
  // Moving into Hidden asks "just hide, or block the sender too?" first.
  const { requestStatusChange: requestHideGuarded, guardModal: hideGuardModal } = useHideLeadGuard();
  const effectiveOnStatusChange =
    readOnly || !onStatusChange || !lead
      ? undefined
      : (id: string, status: LeadStatus) =>
          requestHideGuarded(lead, status, () => onStatusChange(id, status));
  const effectiveCanEdit = readOnly ? false : canEdit;

  // Falls back to the address before the generic word. A newsletter signup has
  // no name at all, and a sheet titled "Lead" tells the reader nothing they did
  // not already know from having opened it.
  const displayName = lead ? personNameOr(lead, "Lead") : "Lead Details";

  // The linked contact's own address, sent through the inquiry loop so it
  // lands in History and asks how it went (mailto: stays the fallback) —
  // the same as routes/lead-form.$leadId.tsx.
  const linkedEmail = (() => {
    const emails = linkedContactData?.emails ?? [];
    const e = emails.find((x) => x.is_primary) ?? emails[0];
    return e?.address ? String(e.address) : null;
  })();
  const composeToLinked =
    lead && effectiveCanEdit && leadFlow.emailInApp && linkedEmail
      ? () =>
          leadFlow.contact(
            {
              id: lead.id,
              name: displayName,
              status: lead.status,
              phone: lead.phone,
              email: linkedEmail,
            },
            "email",
          )
      : undefined;

  return (
    <>
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="sm:max-w-[480px] flex flex-col overflow-hidden p-0 gap-0 max-sm:w-full max-sm:border-l-0 max-sm:pt-[env(safe-area-inset-top)]"
      >
        <SheetHeader className="px-5 py-4 border-b border-border shrink-0 max-sm:pr-14">
          <SheetTitle className="text-base font-semibold text-foreground">
            {displayName}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
          {leadLoading || !lead ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="h-5 w-5 app-spin rounded-full border-2 border-primary/20 border-t-primary" />
              <p className="text-sm text-muted-foreground">
                {t("common.loading")}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {/* Reach them, record how it went, make it a deal */}
              {effectiveCanEdit && (
                <div className="sticky top-0 z-10 bg-background/95 px-5 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/85">
                  <LeadActionBar lead={lead} />
                </div>
              )}
              {/* Lead info */}
              <div className="px-5 py-5">
                <LeadInfoSection
                  lead={lead}
                  onStatusChange={effectiveOnStatusChange}
                  isStatusUpdating={isStatusUpdating}
                  withoutLink={readOnly}
                />
              </div>
              {/* The AI chat this lead came out of (assistant leads only) */}
              <div className="px-5 py-5 empty:hidden">
                <LeadConversation lead={lead} />
              </div>
              {/* Payment (product-form leads only) */}
              {extractLeadCheckout(lead) && (
                <div className="px-5 py-5">
                  <LeadPaymentSection
                    lead={lead}
                    variant="embedded"
                    sessionsEnabled={!readOnly}
                  />
                </div>
              )}
              {/* Convert to contact */}
              {showConvertButton && (
                <div className="px-5 py-4">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full gap-2 max-sm:h-11 max-sm:text-sm"
                    disabled={convertMutation.isPending}
                    onClick={() => convertMutation.mutate()}
                  >
                    <UserPlus className="h-4 w-4" />
                    {convertMutation.isPending
                      ? t("common.loading")
                      : t("leads.detail.saveAsContact", "Save as contact")}
                  </Button>
                </div>
              )}
              {/* Spam: hide + block the sender, or undo it */}
              {!readOnly && (
                <div className="px-5 py-4">
                  <LeadSpamButton lead={lead} className="w-full max-sm:h-11 max-sm:text-sm" />
                </div>
              )}
              {/* Existing contact with the same email */}
              {!readOnly && !linkedContactId && emailMatch && (
                <div className="px-5 py-4">
                  <ContactEmailSuggestion
                    contact={emailMatch}
                    email={leadEmail}
                  />
                </div>
              )}
              {!readOnly && !linkedContactId && !emailMatch && companyMatch && (
                <div className="px-5 py-4">
                  <ContactEmailSuggestion company={companyMatch} />
                </div>
              )}
              {/* Linked contact: the same card as the full page (Email opens the composer) */}
              {!readOnly && linkedContactId && linkedContactData ? (
                <div className="px-5 py-4">
                  <ContactHero
                    variant="linked"
                    compact
                    displayName={
                      (linkedContactData.contact?.full_name as string)?.trim() ||
                      [
                        linkedContactData.contact?.first_name,
                        linkedContactData.contact?.last_name,
                      ]
                        .filter(Boolean)
                        .join(" ")
                        .trim() ||
                      displayName
                    }
                    crm={linkedContactData.crm}
                    contact={linkedContactData.contact}
                    emails={linkedContactData.emails}
                    phones={linkedContactData.phones}
                    addresses={linkedContactData.addresses}
                    leadId={lead.id}
                    viewContactId={linkedContactId}
                    onCompose={composeToLinked}
                  />
                </div>
              ) : !readOnly && linkedContactId && (
                <div className="px-5 py-4">
                  <Link
                    to={`/contacts/${linkedContactId}`}
                    className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
                  >
                    {t("leads.detail.viewContact")}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
              {/* Tasks (hidden in read-only / brand mode) */}
              {!readOnly && (
                <div className="px-5 py-5">
                  <LeadTasksSection
                    leadId={lead.id}
                    canEdit={effectiveCanEdit}
                    workspaceMembers={workspaceMembers}
                  />
                </div>
              )}
              {/* Notes */}
              <div className="px-5 py-5">
                <LeadNotesSection
                  leadId={lead.id}
                  canEdit={effectiveCanEdit}
                  fetchNotes={fetchNotes}
                  scopeKey={scopeKey}
                />
              </div>
              {/* History */}
              <div className="px-5 py-5">
                <LeadHistorySection
                  history={history}
                  isLoading={historyLoading}
                />
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
    {hideGuardModal}
    </>
  );
}

/* ── Field helpers ─────────────────────────────────────────── */

/**
 * Turn snake_case or camelCase keys into Title Case for display.
 *
 * `aiPrefixes` strips an AI-assistant action id first, so `abzju9jes_region`
 * reads "Region" rather than "Abzju9jes Region".
 */
function formatFieldKey(key: string, aiPrefixes: string[] = []): string {
  return stripAiActionPrefix(key, aiPrefixes)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function FieldRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3 items-start py-1.5 border-b border-border/40 last:border-0 max-sm:grid-cols-1 max-sm:gap-0.5 max-sm:py-2">
      <TooltipContainer tooltipContent={label}>
        <span className="text-[11px] font-medium text-muted-foreground/80 leading-5 mt-0.5 truncate max-sm:mt-0 max-sm:text-[12px]">
          {label}
        </span>
      </TooltipContainer>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function FieldValue({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("text-sm text-foreground leading-5", className)}>
      {children}
    </div>
  );
}

/* ── Lead Info Section ─────────────────────────────────────── */

// Keys always hidden from display (internal/noise)
const HIDDEN_META_KEYS = new Set(["misc"]);
// Keys shown inline in the main section (not collapsed)
const PROMOTED_META_KEYS = new Set(["message"]);

/** CTA Buttons: shown as one "came from" line, not as raw rows. */
const CTA_META_KEYS = new Set(["cta_button", "cta_page"]);

/** A page address as a short path ("/sofas"), or as written when it isn't a URL. */
function shortPagePath(raw: string): string {
  try {
    const url = new URL(raw);
    return url.pathname.replace(/\/+$/, "") || "/";
  } catch {
    return raw;
  }
}
// Metadata keys whose value is a ClickHouse-style timestamp; rendered with the
// same local-date formatting we use for `lead.created_at` (e.g. "PPp").
const DATETIME_META_KEYS = new Set(["platform_created_at"]);

function formatMetaDateValue(raw: unknown): string {
  if (raw == null || raw === "") return "—";
  const str = String(raw);
  // ClickHouse emits `YYYY-MM-DD HH:MM:SS` and may append a short tz like
  // `+00`. JS `Date` needs `T` between date/time and a full `±HH:MM` offset.
  const normalized = str.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? str : formatDate(d, "PPp");
}

export function LeadInfoSection({
  lead,
  onStatusChange,
  isStatusUpdating,
  withoutLink = false,
}: {
  lead: Lead;
  onStatusChange?: (id: string, status: LeadStatus) => void;
  isStatusUpdating?: boolean;
  withoutLink?: boolean;
}) {
  const { t } = useTranslation();
  const leadStagesForNotice = useLeadStages();
  const metadata = lead.metadata as Record<string, unknown> | null | undefined;
  const metadataEntries =
    metadata && typeof metadata === "object" ? Object.entries(metadata) : [];

  // Remove empty values
  const visibleMetadataEntries = metadataEntries.filter(([, v]) => {
    if (v == null || v === "") return false;
    if (typeof v === "object" && v !== null && Object.keys(v).length === 0)
      return false;
    return true;
  });

  const appointments = extractLeadAppointments(lead);
  // Until the stages load, treat it as hidden: no "Book this time" flashing on a spam inquiry.
  const leadIsHidden =
    leadStagesForNotice.byKey.size === 0 || leadStagesForNotice.byKey.get(lead.status)?.category === "hidden";
  const appointmentClaimedKeys = appointmentClaimedMetaKeys(lead);
  // AI-assistant leads: opaque booking ids and the transcript are hidden, and
  // what survives loses its action-id prefix.
  const aiPrefixes = aiActionPrefixes(lead);
  const aiClaimedKeys = aiClaimedMetaKeys(lead);
  // The payment block owns the checkout stamps — no raw rows for them.
  const checkoutClaimedKeys = checkoutClaimedMetaKeys(lead);
  const filterVerdict = extractLeadFilterVerdict(lead);
  // Onboarding intake leads (root workspace): ~60 answers, grouped below.
  const onboardingClaimedKeys = onboardingClaimedMetaKeys(lead);
  const onboarding = onboardingGroups(lead);

  // message → shown inline; misc/platform_campaign_id → hidden;
  // appointment keys → promoted banner; rest → collapsible
  const promotedEntries = visibleMetadataEntries.filter(([key]) =>
    PROMOTED_META_KEYS.has(key),
  );
  const collapsibleEntries = visibleMetadataEntries.filter(
    ([key]) =>
      !PROMOTED_META_KEYS.has(key) &&
      !HIDDEN_META_KEYS.has(key) &&
      !appointmentClaimedKeys.has(key) &&
      !aiClaimedKeys.has(key) &&
      !checkoutClaimedKeys.has(key) &&
      !onboardingClaimedKeys.has(key) &&
      !CTA_META_KEYS.has(key) &&
      !FILTERED_CLAIMED_META_KEYS.has(key),
  );
  const ctaButton =
    typeof metadata?.cta_button === "string" ? metadata.cta_button : "";
  const ctaPage =
    typeof metadata?.cta_page === "string" ? metadata.cta_page : "";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-muted-foreground">
          {t("leads.detail.details", "Details")}
        </h3>
        {!withoutLink && (
          <Link
            to={`/lead-form/${lead.id}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline"
          >
            {t("leads.detail.fullPage")} <ExternalLink className="h-3 w-3" />
          </Link>
        )}
      </div>

      {filterVerdict && filterVerdict.reverted ? (
        <p className="rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
          {t("leads.spam.revertedNote", {
            rule: t(`leads.filtered.rule.${filterVerdict.rule}`, { defaultValue: "Filtered by the spam check" }),
          })}
        </p>
      ) : filterVerdict ? (
        /* Why this lead was put away. It sits above the record rather than
           inside "Additional info" because it is the first question anybody
           opening a filtered lead has, and the answer used to be nowhere. */
        <div className="rounded-lg border border-amber-300/70 bg-amber-50/60 px-3 py-2.5 dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="text-[11px] font-medium text-amber-800 dark:text-amber-400">
            {t(`leads.filtered.rule.${filterVerdict.rule}`, {
              defaultValue: "Filtered by the spam check",
            })}
            {filterVerdict.confidence > 0
              ? ` · ${filterVerdict.confidence}%`
              : null}
            {filterVerdict.at
              ? ` · ${formatDate(filterVerdict.at, "PPp")}`
              : null}
          </p>
          {filterVerdict.reason ? (
            <p className="mt-0.5 text-sm leading-5 text-amber-900 dark:text-amber-200">
              {filterVerdict.reason}
            </p>
          ) : null}
        </div>
      ) : null}

      {ctaButton ? (
        <p className="text-xs text-muted-foreground">
          {ctaPage
            ? t("leads.detail.cameFromButtonOnPage", {
                defaultValue: "Came from the “{{button}}” button on {{page}}",
                button: ctaButton,
                page: shortPagePath(ctaPage),
              })
            : t("leads.detail.cameFromButton", {
                defaultValue: "Came from the “{{button}}” button",
                button: ctaButton,
              })}
        </p>
      ) : null}

      <div className="rounded-lg border border-border/50 bg-card overflow-hidden">
        {appointments.length > 0 && (
          <div className="border-b border-border/40 bg-muted/30 px-3 py-2.5 space-y-2.5">
            {appointments.map((appointment) => {
              const past = isAppointmentPast(appointment);
              return (
                <div key={appointment.key} className="flex items-start gap-2.5">
                  <TooltipContainer
                    tooltipContent={t(
                      `leads.appointment.provider.${appointment.provider}`,
                      { defaultValue: "Calendar" },
                    )}
                    showCopyButton={false}
                  >
                    <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center">
                      <AppointmentProviderIcon
                        provider={appointment.provider}
                        className="h-4 w-4"
                      />
                    </span>
                  </TooltipContainer>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-muted-foreground/80">
                      {t("leads.appointment.title", {
                        defaultValue: "Appointment",
                      })}
                      {/* What they booked, when the form let them choose. */}
                      {appointment.serviceName
                        ? ` · ${appointment.serviceName}`
                        : null}
                      {past
                        ? ` · ${t("leads.appointment.past", { defaultValue: "Past" })}`
                        : null}
                    </p>
                    <p
                      className={cn(
                        "text-sm font-medium leading-5",
                        past ? "text-muted-foreground" : "text-foreground",
                      )}
                    >
                      {formatAppointmentRange(appointment)}
                    </p>
                    {!appointment.booked &&
                      (leadIsHidden ? (past ? null : (
                        <p className="text-[11px] text-muted-foreground">
                          {t("leads.requestedTime.whenApproved", {
                            defaultValue: "Booked when you mark it as not spam (if the time is still free).",
                          })}
                        </p>
                      )) : (
                        <RequestedTimeNotice lead={lead} appointment={appointment} hidden={false} />
                      ))}
                  </div>
                  {appointment.meetLink && (
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1.5 text-xs shrink-0"
                    >
                      <a
                        href={appointment.meetLink}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {t("leads.appointment.join", {
                          defaultValue: "Join meeting",
                        })}
                      </a>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="px-3">
          <FieldRow label={t("leads.columns.status")}>
            {onStatusChange ? (
              <LeadStatusSelect
                value={lead.status}
                onValueChange={(status) => onStatusChange(lead.id, status)}
                disabled={isStatusUpdating}
                className="w-full -ml-2.5 -my-0.5"
              />
            ) : (
              <FieldValue>
                <ReadOnlyLeadStageLabel statusKey={lead.status} />
              </FieldValue>
            )}
          </FieldRow>

          <FieldRow label={t("leads.columns.fullName")}>
            <FieldValue>{lead.full_name || "—"}</FieldValue>
          </FieldRow>

          {lead.company_name ? (
            <FieldRow label={t("leads.columns.company", "Company")}>
              <FieldValue>{lead.company_name}</FieldValue>
            </FieldRow>
          ) : null}

          <FieldRow label={t("leads.columns.email")}>
            <FieldValue className="break-all">{lead.email || "—"}</FieldValue>
          </FieldRow>

          <FieldRow label={t("leads.columns.phone")}>
            <FieldValue>{lead.phone || "—"}</FieldValue>
          </FieldRow>

          <FieldRow label={t("leads.columns.source")}>
            <FieldValue className="flex items-center gap-2">
              <LeadSourceIcon
                source={lead.source_label}
                fallbackSource={lead.source_table}
                sourceTable={lead.source_table}
                platform={lead.source_platform}
                size={16}
              />
              <span className="text-xs text-muted-foreground">
                {lead.source_label || lead.source_table || "—"}
              </span>
              {metadata?.ad_platform === "openai" ? (
                <span className="inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {t("leads.source.openaiAds", { defaultValue: "OpenAI Ads" })}
                </span>
              ) : null}
            </FieldValue>
          </FieldRow>

          <FieldRow label={t("leads.columns.formName")}>
            <FieldValue>
              {lead.form_name ? formatFieldKey(lead.form_name) : "—"}
            </FieldValue>
          </FieldRow>

          <FieldRow label={t("leads.columns.createdAt")}>
            <FieldValue>
              {lead.created_at
                ? formatDate(new Date(lead.created_at), "PPp")
                : "—"}
            </FieldValue>
          </FieldRow>

          {promotedEntries.map(([key, value]) => (
            <FieldRow key={key} label={formatFieldKey(key, aiPrefixes)}>
              <FieldValue className="whitespace-pre-wrap">
                {DATETIME_META_KEYS.has(key)
                  ? formatMetaDateValue(value)
                  : typeof value === "object"
                    ? JSON.stringify(value)
                    : String(value)}
              </FieldValue>
            </FieldRow>
          ))}
        </div>

        {onboarding.length > 0 && (
          <Collapsible defaultOpen={false}>
            <CollapsibleTrigger className="group flex w-full items-center gap-2 border-t border-border/40 px-3 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:bg-muted/30">
              <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180" />
              {t("leads.onboarding.title", { defaultValue: "Onboarding answers" })}
              <span className="ml-auto tabular-nums text-muted-foreground/50">
                {onboarding.reduce((n, g) => n + g.rows.length, 0)}
              </span>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="px-3 border-t border-border/40">
                {onboarding.map((group) => (
                  <div key={group.section}>
                    <p className="pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                      {t(`leads.onboarding.sections.${group.section}`, {
                        defaultValue: humanizeField(group.section),
                      })}
                    </p>
                    {group.rows.map((row) => (
                      <FieldRow key={row.key} label={humanizeField(row.field)}>
                        <FieldValue className="whitespace-pre-wrap">
                          {formatOnboardingValue(
                            translateOnboardingValue(group.section, row.field, row.value, t),
                            t("leads.onboarding.yes", { defaultValue: "Yes" }),
                            t("leads.onboarding.no", { defaultValue: "No" }),
                          )}
                        </FieldValue>
                      </FieldRow>
                    ))}
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )}

        {collapsibleEntries.length > 0 && (
          <Collapsible defaultOpen={false}>
            <CollapsibleTrigger className="group flex w-full items-center gap-2 border-t border-border/40 px-3 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:bg-muted/30">
              <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180" />
              {t("leads.detail.additionalInfo", {
                defaultValue: "Additional info",
              })}
              <span className="ml-auto tabular-nums text-muted-foreground/50">
                {collapsibleEntries.length}
              </span>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="px-3 border-t border-border/40">
                {collapsibleEntries.map(([key, value]) => (
                  <FieldRow key={key} label={formatFieldKey(key, aiPrefixes)}>
                    <FieldValue className="whitespace-pre-wrap">
                      {DATETIME_META_KEYS.has(key)
                        ? formatMetaDateValue(value)
                        : typeof value === "object"
                          ? JSON.stringify(value)
                          : String(value)}
                    </FieldValue>
                  </FieldRow>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )}
      </div>
    </div>
  );
}

/* ── History Section ───────────────────────────────────────── */

export function LeadHistorySection({
  history,
  isLoading,
  withoutLink = false,
}: {
  history: LeadHistoryItem[];
  isLoading: boolean;
  withoutLink?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <h3 className="text-xs font-semibold text-muted-foreground">
        {t("leads.detail.history")}
      </h3>

      {isLoading ? (
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 app-spin rounded-full border-2 border-muted-foreground/20 border-t-muted-foreground/60" />
          <span className="text-sm text-muted-foreground">
            {t("common.loading")}
          </span>
        </div>
      ) : history.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("leads.detail.noHistory")}
        </p>
      ) : (
        <div
          className={cn(
            "pr-1",
            !withoutLink
              ? "overflow-y-hidden"
              : "overflow-y-auto max-h-[calc(100vh-16rem)]",
          )}
        >
          <div>
            {history.map((item, idx) => {
              const actionText = formatHistoryAction(item, t);
              const relativeTime = item.created_at
                ? formatRelativeTime(item.created_at)
                : "";
              const isLast = idx === history.length - 1;
              return (
                <div key={idx} className="flex gap-3">
                  {/* Timeline track: dot + line, always center-aligned */}
                  <div className="flex w-4 shrink-0 flex-col items-center">
                    <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-border ring-2 ring-background" />
                    {!isLast && <div className="mt-1 w-px flex-1 bg-border" />}
                  </div>
                  {/* Content */}
                  <div
                    className={
                      isLast ? "min-w-0 flex-1" : "min-w-0 flex-1 pb-4"
                    }
                  >
                    <TooltipContainer
                      tooltipContent={actionText}
                      showCopyButton={false}
                    >
                      <p className="text-sm font-medium text-foreground truncate">
                        {actionText}
                      </p>
                    </TooltipContainer>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                      <TooltipContainer
                        tooltipContent={buildUserLabel(item, t)}
                        showCopyButton={false}
                      >
                        <UserAvatar
                          userId={item.user_id}
                          email={item.user_email}
                          firstName={item.user_first_name}
                          lastName={item.user_last_name}
                          deleted={item.user_is_deleted}
                          size="xs"
                        />
                      </TooltipContainer>
                      {item.user_is_deleted && (
                        <span className="text-[10px] text-muted-foreground/60">
                          (Deleted)
                        </span>
                      )}
                      <span>{relativeTime}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** Read-only stage name: custom label when configured, else the built-in translation. */
function ReadOnlyLeadStageLabel({ statusKey }: { statusKey: string }) {
  const { t } = useTranslation();
  const { byKey } = useLeadStages();
  const stage = byKey.get(statusKey);
  return (
    <>
      {stage
        ? resolveStageLabel(stage, t)
        : resolveStageLabelByKey("lead", statusKey, t)}
    </>
  );
}
