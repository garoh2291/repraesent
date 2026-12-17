import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MessageSquareText } from "lucide-react";
import { useHelp, useHelpAvailable } from "~/components/support/help-provider";
import { MarkerCount } from "~/components/notebook/stat";

/** End of the guide page and of every article: the way to a person. Hidden where Help & changes isn't offered. */
export function ContactCard() {
  const { t } = useTranslation();
  const help = useHelp();
  const { available, waiting } = useHelpAvailable();
  if (!available) return null;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center">
      <div className="flex-1">
        <p className="text-[15px] font-semibold">{t("guide.contact.title", "Didn't find it?")}</p>
        <p className="mt-0.5 text-[13.5px] text-muted-foreground">{t("guide.contact.stuck", "Still stuck? We answer here, usually the same day.")}</p>
      </div>
      <div className="flex gap-2">
        <Link to="/help" className="press inline-flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-[14px] font-medium hover:bg-muted">
          {t("guide.contact.messages", "Your messages")}
          {waiting > 0 ? <MarkerCount n={waiting} /> : null}
        </Link>
        <button
          type="button"
          onClick={() => help.openNew()}
          className="press inline-flex h-10 items-center gap-2 rounded-xl bg-foreground px-3.5 text-[14px] font-medium text-background hover:bg-foreground/90"
        >
          <MessageSquareText className="size-4" aria-hidden />
          {t("guide.contact.write", "Write to us")}
        </button>
      </div>
    </div>
  );
}
