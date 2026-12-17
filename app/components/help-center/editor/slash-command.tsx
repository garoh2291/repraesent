import { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { Extension, type Editor, type Range } from "@tiptap/core";
import { ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionOptions } from "@tiptap/suggestion";
import type { LucideIcon } from "lucide-react";
import { cn } from "~/lib/utils";

export interface SlashItem {
  title: string;
  description: string;
  icon: LucideIcon;
  searchTerms: string[];
  run: (editor: Editor, range: Range) => void;
}

interface SlashOptions {
  items: () => SlashItem[];
}

interface MenuRef {
  onKeyDown: (e: KeyboardEvent) => boolean;
}

const SlashMenu = forwardRef<MenuRef, { items: SlashItem[]; command: (i: SlashItem) => void; empty: string }>(
  ({ items, command, empty }, ref) => {
    const [sel, setSel] = useState(0);
    useEffect(() => setSel(0), [items]);
    useImperativeHandle(ref, () => ({
      onKeyDown: (e) => {
        if (!items.length) return false;
        if (e.key === "ArrowDown") {
          setSel((i) => (i + 1) % items.length);
          return true;
        }
        if (e.key === "ArrowUp") {
          setSel((i) => (i + items.length - 1) % items.length);
          return true;
        }
        if (e.key === "Enter") {
          const it = items[sel];
          if (it) command(it);
          return true;
        }
        return false;
      },
    }));
    if (!items.length) {
      return <div className="w-64 rounded-xl border border-border bg-card p-3 text-[13px] text-muted-foreground shadow-lg">{empty}</div>;
    }
    return (
      <div role="listbox" className="max-h-80 w-72 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-[0_16px_40px_-18px_rgba(20,21,22,0.45)]">
        {items.map((it, i) => {
          const Icon = it.icon;
          return (
            <button
              key={it.title}
              type="button"
              role="option"
              aria-selected={i === sel}
              onMouseEnter={() => setSel(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                command(it);
              }}
              className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left", i === sel ? "bg-muted" : "")}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-[13.5px] font-medium leading-tight">{it.title}</span>
                <span className="block truncate text-[12px] text-muted-foreground">{it.description}</span>
              </span>
            </button>
          );
        })}
      </div>
    );
  },
);
SlashMenu.displayName = "SlashMenu";

/**
 * Type "/" for blocks: steps, heading, "Good to know", picture, table…
 * Positioned with a fixed element under the caret (no tippy).
 */
export function createSlashCommand(emptyLabel: string) {
  return Extension.create<SlashOptions>({
    name: "guideSlash",
    addOptions() {
      return { items: () => [] };
    },
    addProseMirrorPlugins() {
      const opts = this.options;
      const suggestion: Omit<SuggestionOptions<SlashItem>, "editor"> = {
        char: "/",
        startOfLine: false,
        allowSpaces: false,
        command: ({ editor, range, props }) => props.run(editor, range),
        items: ({ query }) => {
          const all = opts.items();
          const q = query.toLowerCase();
          if (!q) return all;
          return all.filter((i) => i.title.toLowerCase().includes(q) || i.searchTerms.some((s) => s.includes(q)));
        },
        render: () => {
          let comp: ReactRenderer<MenuRef> | null = null;
          let host: HTMLDivElement | null = null;
          const place = (rect: DOMRect | null | undefined) => {
            if (!host || !rect) return;
            const below = rect.bottom + 6;
            const fitsBelow = below + 330 < window.innerHeight;
            host.style.left = `${Math.min(rect.left, window.innerWidth - 300)}px`;
            host.style.top = fitsBelow ? `${below}px` : `${Math.max(8, rect.top - 336)}px`;
          };
          return {
            onStart: (props) => {
              comp = new ReactRenderer(SlashMenu, {
                props: { items: props.items, command: props.command, empty: emptyLabel },
                editor: props.editor,
              });
              host = document.createElement("div");
              host.style.position = "fixed";
              host.style.zIndex = "80";
              host.appendChild(comp.element);
              document.body.appendChild(host);
              place(props.clientRect?.());
            },
            onUpdate: (props) => {
              comp?.updateProps({ items: props.items, command: props.command, empty: emptyLabel });
              place(props.clientRect?.());
            },
            onKeyDown: (props) => {
              if (props.event.key === "Escape") {
                host?.remove();
                host = null;
                return true;
              }
              return comp?.ref?.onKeyDown(props.event) ?? false;
            },
            onExit: () => {
              host?.remove();
              comp?.destroy();
              host = null;
              comp = null;
            },
          };
        },
      };
      return [Suggestion({ editor: this.editor, ...suggestion })];
    },
  });
}
