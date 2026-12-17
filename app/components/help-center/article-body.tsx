import { useCallback, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { Dialog as DialogPrimitive } from "radix-ui";
import { XIcon } from "lucide-react";
import { cn } from "~/lib/utils";

/**
 * An article's text. The HTML was sanitised by the API on save (allow-list:
 * headings, lists, links, images from our bucket, quotes, tables), so it is
 * rendered as-is. Clicks are routed:
 *  - /guide/<slug>   → onArticle (the panel opens it in place)
 *  - other /paths    → the app router (no full reload), then onLeave
 *  - http(s)         → a new tab (the API already set target=_blank)
 * Pictures open full size.
 */
export function ArticleBody({
  html,
  onArticle,
  onLeave,
  compact,
  className,
}: {
  html: string;
  onArticle?: (slug: string) => void;
  onLeave?: () => void;
  compact?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  const [zoom, setZoom] = useState<{ src: string; alt: string } | null>(null);

  const onClick = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement;
      const img = target.closest("img");
      if (img && !target.closest("a")) {
        setZoom({ src: img.getAttribute("src") ?? "", alt: img.getAttribute("alt") ?? "" });
        return;
      }
      const a = target.closest("a");
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const href = a.getAttribute("href") ?? "";
      if (!href.startsWith("/")) return;
      e.preventDefault();
      const m = /^\/guide\/([a-z0-9-]+)\/?$/.exec(href);
      if (m && onArticle) {
        onArticle(m[1]);
        return;
      }
      navigate(href);
      onLeave?.();
    },
    [navigate, onArticle, onLeave],
  );

  return (
    <>
      <div
        className={cn("help-prose", compact && "help-prose--compact", className)}
        onClick={onClick}
        // Sanitised server-side (help-content.ts sanitizeHelpHtml).
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <ImageZoom image={zoom} onClose={() => setZoom(null)} />
    </>
  );
}

function ImageZoom({ image, onClose }: { image: { src: string; alt: string } | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <DialogPrimitive.Root open={!!image} onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-[#141516]/80 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-[71] flex items-center justify-center p-4 outline-none sm:p-10"
          onClick={onClose}
        >
          <DialogPrimitive.Title className="sr-only">{image?.alt || t("guide.picture", "Picture")}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{t("guide.pictureHint", "Tap anywhere to close.")}</DialogPrimitive.Description>
          {image ? (
            <img
              src={image.src}
              alt={image.alt}
              className="max-h-full max-w-full rounded-lg bg-card object-contain shadow-2xl"
            />
          ) : null}
          <DialogPrimitive.Close
            className="press absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] flex size-11 items-center justify-center rounded-full bg-card/90 text-foreground"
            aria-label={t("common.close", "Close")}
          >
            <XIcon className="size-5" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
