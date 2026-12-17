import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { BottomSheet } from "~/components/notebook/bottom-sheet";
import { useAuthContext } from "~/providers/auth-provider";
import { useMyMetadata } from "~/lib/api/user-metadata";
import { EASE_DRAWER } from "~/lib/motion";
import { useGuide } from "./guide-panel";
import { useGuideAvailable, useGuideIndex } from "./use-guide";
import { setAnnouncementState } from "./announcement-store";

const KEY = "announce.help_center" as const;
/** Pages where a "what's new" would get in the way. */
const QUIET_PATHS = ["/welcome", "/onboarding", "/guide", "/sync"];

/**
 * Once per person, on any device: "New: the guide". Both answers ("Open the
 * guide", "Later") and closing it are stored on the server (user_metadata), so
 * it never comes back. Waits for any open dialog (e.g. "Your data is ready")
 * to close first, and other first-visit hints wait for it.
 */
export function GuideAnnouncement() {
  const { t } = useTranslation();
  const { user, currentWorkspace } = useAuthContext();
  const { pathname } = useLocation();
  const meta = useMyMetadata();
  const idx = useGuideIndex();
  const available = useGuideAvailable();
  const guide = useGuide();
  const [open, setOpen] = useState(false);
  const answered = useRef(false);

  const eligible =
    !!user &&
    available &&
    meta.loaded &&
    meta.data[KEY] === undefined &&
    !currentWorkspace?.is_demo &&
    !idx.isLoading &&
    idx.visible.length > 0;

  // Decide; while not eligible, other hints may go ahead.
  // A failed request must not hold other first-visit hints back for ever.
  useEffect(() => {
    if (meta.failed || idx.isError || (user && !available)) setAnnouncementState("settled");
  }, [meta.failed, idx.isError, user, available]);

  useEffect(() => {
    if (!user || !meta.loaded || idx.isLoading) return;
    if (!eligible) {
      if (!open) setAnnouncementState("settled");
      return;
    }
    if (QUIET_PATHS.some((p) => pathname.startsWith(p))) return;
    if (open || answered.current) return;
    let timer: ReturnType<typeof setTimeout>;
    const tryShow = () => {
      // Never on top of another dialog or sheet.
      if (document.querySelector('[role="dialog"][data-state="open"], [vaul-drawer][data-state="open"]')) {
        timer = setTimeout(tryShow, 2000);
        return;
      }
      setAnnouncementState("showing");
      setOpen(true);
    };
    // Let the page settle first: an announcement over a half-drawn page reads as an error.
    timer = setTimeout(tryShow, 1200);
    return () => clearTimeout(timer);
  }, [user, meta.loaded, idx.isLoading, eligible, pathname, open]);

  const answer = (then?: () => void) => {
    answered.current = true;
    meta.set(KEY, { at: new Date().toISOString() });
    setOpen(false);
    setAnnouncementState("settled");
    // Let the sheet leave before the panel arrives.
    if (then) setTimeout(then, 220);
  };

  const quick = idx.quick.slice(0, 3);

  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => {
        if (!o) answer();
      }}
      title={
        <>
          {t("guide.announce.titleA", "New:")} <span className="marker">{t("guide.announce.titleB", "the guide")}</span>
        </>
      }
      description={t(
        "guide.announce.body",
        "Short how-tos for every part of re:praesent, in your language. Open it any time with the ? button.",
      )}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => answer()}
            className="press inline-flex h-11 items-center justify-center rounded-xl border border-border bg-card px-4 text-[14.5px] font-medium text-foreground hover:bg-muted sm:h-10"
          >
            {t("guide.announce.later", "Later")}
          </button>
          <button
            type="button"
            onClick={() => answer(() => guide.openGuide())}
            className="press inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-[14.5px] font-medium text-background hover:bg-foreground/90 sm:h-10"
          >
            {t("guide.announce.open", "Open the guide")}
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </div>
      }
    >
      <PanelSketch />
      {quick.length ? (
        <div className="mt-5">
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {t("guide.announce.startWith", "Good places to start")}
          </p>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {quick.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => answer(() => guide.openGuide(a.slug))}
                  className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-muted"
                >
                  <span className="flex-1 text-[14.5px] font-medium leading-snug">{a.title}</span>
                  <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </BottomSheet>
  );
}

/**
 * A drawing of what's new: the app page, and the guide sliding in from the
 * side with its yellow-numbered steps. Plays once; still for reduced motion.
 */
function PanelSketch() {
  const reduce = useReducedMotion();
  const enter = reduce ? {} : { initial: { x: 40, opacity: 0 }, animate: { x: 0, opacity: 1 } };
  return (
    <div aria-hidden className="relative h-[150px] overflow-hidden rounded-xl border border-border bg-background">
      {/* the page */}
      <div className="absolute inset-y-0 left-0 w-[34%] border-r border-border bg-foreground/[0.92]">
        <div className="mx-3 mt-4 h-2 w-12 rounded bg-white/40" />
        <div className="mx-3 mt-3 h-1.5 w-16 rounded bg-white/20" />
        <div className="mx-3 mt-2 h-1.5 w-14 rounded bg-white/20" />
        <div className="mx-3 mt-2 h-1.5 w-10 rounded bg-white/20" />
      </div>
      <div className="absolute left-[38%] top-4 h-2.5 w-20 rounded bg-foreground/15" />
      <div className="absolute left-[38%] top-10 h-12 w-[24%] rounded-lg border border-border bg-card" />
      {/* the guide */}
      <motion.div
        {...enter}
        transition={{ duration: 0.5, ease: EASE_DRAWER, delay: 0.25 }}
        className="absolute inset-y-2 right-2 w-[40%] rounded-lg border border-border bg-card p-2.5 shadow-[0_10px_30px_-14px_rgba(20,21,22,0.45)]"
      >
        <div className="flex items-center gap-1.5">
          <span className="flex size-4 items-center justify-center rounded-full bg-foreground text-[9px] font-bold text-background">?</span>
          <div className="h-2 w-12 rounded bg-foreground/70" />
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i} className="mt-2.5 flex items-center gap-1.5">
            <span className="flex size-3.5 shrink-0 items-center justify-center rounded-full bg-marker text-[8px] font-bold text-[#141516]">{i + 1}</span>
            <div className="h-1.5 flex-1 rounded bg-foreground/15" style={{ maxWidth: `${80 - i * 14}%` }} />
          </div>
        ))}
        <div className="mt-3 h-7 rounded-md border border-border bg-background" />
      </motion.div>
    </div>
  );
}
