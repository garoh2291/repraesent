import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { guideKeys, sendGuideFeedback, type GuideLocale } from "~/lib/api/help-center";
import { useHelp, useHelpAvailable } from "~/components/support/help-provider";
import { cn } from "~/lib/utils";

/** "Was this helpful?" — one answer per person, can be changed. A "no" offers the way to a person. */
export function ArticleFeedback({
  slug,
  locale,
  initial,
  onContact,
}: {
  slug: string;
  locale: GuideLocale;
  initial: boolean | null;
  onContact?: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const help = useHelp();
  const { available } = useHelpAvailable();
  const [answer, setAnswer] = useState<boolean | null>(initial);
  useEffect(() => setAnswer(initial), [initial, slug]);
  const m = useMutation({
    mutationFn: (helpful: boolean) => sendGuideFeedback(slug, helpful, locale),
    onSuccess: () => qc.invalidateQueries({ queryKey: guideKeys.article(slug, locale) }),
  });

  const pick = (v: boolean) => {
    setAnswer(v);
    m.mutate(v);
  };

  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] font-medium text-foreground">
          {answer === null ? t("guide.feedback.question", "Did this help?") : answer ? t("guide.feedback.thanksYes", "Glad it helped.") : t("guide.feedback.thanksNo", "Thanks for telling us. We'll make it clearer.")}
        </p>
        <div className="flex gap-2" role="group" aria-label={t("guide.feedback.question", "Did this help?")}>
          <FeedbackButton active={answer === true} onClick={() => pick(true)} label={t("guide.feedback.yes", "Yes")}>
            <ThumbsUp className="size-4" aria-hidden />
          </FeedbackButton>
          <FeedbackButton active={answer === false} onClick={() => pick(false)} label={t("guide.feedback.no", "No")}>
            <ThumbsDown className="size-4" aria-hidden />
          </FeedbackButton>
        </div>
      </div>
      {answer === false && available ? (
        <p className="mt-2 text-[13.5px] text-muted-foreground">
          {t("guide.feedback.askUs", "Still stuck? ")}
          <button
            type="button"
            className="font-medium text-foreground underline underline-offset-[3px] decoration-foreground/30 hover:decoration-foreground"
            onClick={() => {
              onContact?.();
              help.openNew();
            }}
          >
            {t("guide.contact.write", "Write to us")}
          </button>
        </p>
      ) : null}
    </div>
  );
}

function FeedbackButton({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "press inline-flex h-10 min-w-[4.5rem] items-center justify-center gap-1.5 rounded-xl border px-3 text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20",
        active ? "border-foreground bg-foreground text-background" : "border-border bg-background text-foreground hover:bg-muted",
      )}
    >
      {children}
      {label}
    </button>
  );
}
