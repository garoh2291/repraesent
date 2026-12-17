import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { createDocument, getHTMLFromFragment } from "@tiptap/core";
import type { Schema } from "@tiptap/pm/model";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import Highlight from "@tiptap/extension-highlight";
import Typography from "@tiptap/extension-typography";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import {
  Bold,
  Check,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Redo2,
  StickyNote,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { cn } from "~/lib/utils";
import { createSlashCommand, type SlashItem } from "./slash-command";
import { Kbd } from "./kbd-mark";
import { attachImagePasteAndDrop, uploadAndInsertImages } from "./upload-image";

/**
 * The guide's text editor (port of the GEDK article editor, trimmed to what an
 * article needs). Stores HTML; the API sanitises it with the same allow-list.
 * Headings start at H2 (the title is the H1). "Good to know" is a quote.
 * Highlight = the marker swipe for button names.
 */
export function GuideEditor({
  value,
  onChange,
  placeholder,
  invalid,
  ariaLabel,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  invalid?: boolean;
  ariaLabel?: string;
}) {
  const { t } = useTranslation();
  const lastEmitted = useRef(value);
  // TipTap rewrites the HTML it is given (line breaks, attribute order). What
  // it made of the last outside value, and that value: when the content is back
  // to it, report the original text so opening an article is not a change.
  const baseline = useRef<{ html: string | null; value: string }>({ html: null, value: value || "" });
  const labels = useMemo(
    () => ({
      uploading: t("guideAdmin.editor.uploading", "Uploading the picture…"),
      tooBig: t("guideAdmin.editor.tooBig", "The picture is larger than 8 MB. Make it smaller and try again."),
      wrongType: t("guideAdmin.editor.wrongType", "Use a PNG, JPG, WebP or GIF picture."),
    }),
    [t],
  );

  const slashItems = useRef<() => SlashItem[]>(() => []);
  const Slash = useMemo(() => createSlashCommand(t("guideAdmin.editor.noBlocks", "Nothing matches.")), [t]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, codeBlock: false, link: false }),
      Highlight.configure({ multicolor: false }),
      Kbd,
      Typography,
      Link.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
      Image.configure({ inline: false, allowBase64: false }),
      Placeholder.configure({
        placeholder: ({ node }) =>
          node.type.name === "heading" ? t("guideAdmin.editor.headingPlaceholder", "Heading") : (placeholder ?? t("guideAdmin.editor.placeholder", "Write the steps… Type / for steps, pictures and more.")),
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Slash.configure({ items: () => slashItems.current() }),
    ],
    content: value || "",
    editorProps: {
      attributes: {
        class: "help-prose guide-editor-content min-h-[320px] px-5 py-4 focus:outline-none",
        ...(ariaLabel ? { "aria-label": ariaLabel } : {}),
      },
    },
    onUpdate: ({ editor: ed }) => {
      // The editor keeps an empty paragraph at the end to type into; not content.
      const html = ed.isEmpty ? "" : ed.getHTML().replace(/(<p><\/p>)+$/, "");
      const base = baseline.current;
      if (base.html === null) base.html = normalizeHtml(base.value, ed.schema);
      const out = html === base.html ? base.value : html;
      if (out === lastEmitted.current) return;
      lastEmitted.current = out;
      onChange(out);
    },
    immediatelyRender: false,
  });

  // Slash menu items need the editor's upload helper and translations.
  slashItems.current = () => [
    { title: t("guideAdmin.editor.steps", "Steps"), description: t("guideAdmin.editor.stepsHint", "Numbered steps, one per line"), icon: ListOrdered, searchTerms: ["steps", "numbered", "ol", "1"], run: (ed, r) => ed.chain().focus().deleteRange(r).toggleOrderedList().run() },
    { title: t("guideAdmin.editor.heading", "Heading"), description: t("guideAdmin.editor.headingHint", "A part of the article"), icon: Heading2, searchTerms: ["h2", "heading", "title"], run: (ed, r) => ed.chain().focus().deleteRange(r).toggleHeading({ level: 2 }).run() },
    { title: t("guideAdmin.editor.subheading", "Small heading"), description: t("guideAdmin.editor.subheadingHint", "Inside a part"), icon: Heading3, searchTerms: ["h3", "sub"], run: (ed, r) => ed.chain().focus().deleteRange(r).toggleHeading({ level: 3 }).run() },
    { title: t("guideAdmin.editor.goodToKnow", "Good to know"), description: t("guideAdmin.editor.goodToKnowHint", "A yellow note for tips"), icon: StickyNote, searchTerms: ["note", "tip", "quote", "good"], run: (ed, r) => ed.chain().focus().deleteRange(r).toggleBlockquote().run() },
    { title: t("guideAdmin.editor.list", "List"), description: t("guideAdmin.editor.listHint", "Points without order"), icon: List, searchTerms: ["list", "bullet", "ul"], run: (ed, r) => ed.chain().focus().deleteRange(r).toggleBulletList().run() },
    { title: t("guideAdmin.editor.picture", "Picture"), description: t("guideAdmin.editor.pictureHint", "Upload a screenshot"), icon: ImageIcon, searchTerms: ["image", "picture", "screenshot", "bild"], run: (ed, r) => { ed.chain().focus().deleteRange(r).run(); pickImage(ed, labels); } },
    { title: t("guideAdmin.editor.table", "Table"), description: t("guideAdmin.editor.tableHint", "3 × 3, first row bold"), icon: TableIcon, searchTerms: ["table"], run: (ed, r) => ed.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
    { title: t("guideAdmin.editor.divider", "Divider"), description: t("guideAdmin.editor.dividerHint", "A line between parts"), icon: Minus, searchTerms: ["hr", "line", "divider"], run: (ed, r) => ed.chain().focus().deleteRange(r).setHorizontalRule().run() },
  ];

  useEffect(() => {
    if (!editor) return;
    return attachImagePasteAndDrop(editor, labels);
  }, [editor, labels]);

  // Outside changes (switching language tab, AI translation, restore).
  useEffect(() => {
    if (!editor) return;
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    editor.commands.setContent(value || "", { emitUpdate: false });
    baseline.current = { html: null, value: value || "" };
  }, [value, editor]);

  if (!editor) {
    return <div className="min-h-[380px] rounded-xl border border-border bg-card" />;
  }

  return (
    <div
      className={cn(
        "guide-editor overflow-hidden rounded-xl border bg-card focus-within:ring-2 focus-within:ring-foreground/10",
        invalid ? "border-overdue/60" : "border-border",
      )}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
      }}
    >
      <Toolbar editor={editor} labels={labels} />
      <EditorContent editor={editor} />
      <SelectionMenu editor={editor} />
      <p className="border-t border-border bg-background/60 px-4 py-2 text-[12px] text-muted-foreground">
        {t("guideAdmin.editor.hint", "Type / for steps, pictures and notes. Paste or drop screenshots straight in. Highlight marks button names.")}
      </p>
    </div>
  );
}

function pickImage(editor: Editor, labels: { uploading: string; tooBig: string; wrongType: string }) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/webp,image/gif";
  input.onchange = () => {
    if (input.files?.length) void uploadAndInsertImages(editor, input.files, labels);
  };
  input.click();
}

interface Btn {
  icon: LucideIcon;
  label: string;
  run: () => void;
  active?: boolean;
  disabled?: boolean;
}

function ToolButton({ b }: { b: Btn }) {
  const Icon = b.icon;
  return (
    <button
      type="button"
      title={b.label}
      aria-label={b.label}
      aria-pressed={b.active}
      disabled={b.disabled}
      onMouseDown={(e) => {
        e.preventDefault();
        if (!b.disabled) b.run();
      }}
      className={cn(
        "flex size-9 items-center justify-center rounded-lg text-foreground/80 transition-colors hover:bg-muted hover:text-foreground disabled:opacity-35",
        b.active && "bg-foreground text-background hover:bg-foreground hover:text-background",
      )}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

function Sep() {
  return <span className="mx-1 h-5 w-px bg-border" aria-hidden />;
}

function Toolbar({ editor, labels }: { editor: Editor; labels: { uploading: string; tooBig: string; wrongType: string } }) {
  const { t } = useTranslation();
  const s = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      h2: ed.isActive("heading", { level: 2 }),
      h3: ed.isActive("heading", { level: 3 }),
      bold: ed.isActive("bold"),
      italic: ed.isActive("italic"),
      underline: ed.isActive("underline"),
      mark: ed.isActive("highlight"),
      ol: ed.isActive("orderedList"),
      ul: ed.isActive("bulletList"),
      note: ed.isActive("blockquote"),
      table: ed.isActive("table"),
      canUndo: ed.can().undo(),
      canRedo: ed.can().redo(),
    }),
  });
  const groups: Btn[][] = [
    [
      { icon: Heading2, label: t("guideAdmin.editor.heading", "Heading"), run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), active: s.h2 },
      { icon: Heading3, label: t("guideAdmin.editor.subheading", "Small heading"), run: () => editor.chain().focus().toggleHeading({ level: 3 }).run(), active: s.h3 },
    ],
    [
      { icon: Bold, label: t("guideAdmin.editor.bold", "Bold"), run: () => editor.chain().focus().toggleBold().run(), active: s.bold },
      { icon: Italic, label: t("guideAdmin.editor.italic", "Italic"), run: () => editor.chain().focus().toggleItalic().run(), active: s.italic },
      { icon: UnderlineIcon, label: t("guideAdmin.editor.underline", "Underline"), run: () => editor.chain().focus().toggleUnderline().run(), active: s.underline },
      { icon: Highlighter, label: t("guideAdmin.editor.marker", "Marker (button names)"), run: () => editor.chain().focus().toggleHighlight().run(), active: s.mark },
    ],
    [
      { icon: ListOrdered, label: t("guideAdmin.editor.steps", "Steps"), run: () => editor.chain().focus().toggleOrderedList().run(), active: s.ol },
      { icon: List, label: t("guideAdmin.editor.list", "List"), run: () => editor.chain().focus().toggleBulletList().run(), active: s.ul },
      { icon: StickyNote, label: t("guideAdmin.editor.goodToKnow", "Good to know"), run: () => editor.chain().focus().toggleBlockquote().run(), active: s.note },
    ],
    [
      { icon: ImageIcon, label: t("guideAdmin.editor.picture", "Picture"), run: () => pickImage(editor, labels) },
      { icon: TableIcon, label: t("guideAdmin.editor.table", "Table"), run: () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), disabled: s.table },
      { icon: Minus, label: t("guideAdmin.editor.divider", "Divider"), run: () => editor.chain().focus().setHorizontalRule().run() },
    ],
  ];
  return (
    <div className="sticky top-0 z-10 border-b border-border bg-card/95 backdrop-blur">
      <div className="flex flex-wrap items-center gap-0.5 px-1.5 py-1.5" role="toolbar" aria-label={t("guideAdmin.editor.toolbar", "Formatting")}>
        {groups.map((g, i) => (
          <span key={i} className="flex items-center">
            {i > 0 ? <Sep /> : null}
            {g.map((b) => (
              <ToolButton key={b.label} b={b} />
            ))}
            {i === 1 ? <LinkButton editor={editor} /> : null}
          </span>
        ))}
        <span className="ml-auto flex items-center">
          <ToolButton b={{ icon: Undo2, label: t("guideAdmin.editor.undo", "Undo"), run: () => editor.chain().focus().undo().run(), disabled: !s.canUndo }} />
          <ToolButton b={{ icon: Redo2, label: t("guideAdmin.editor.redo", "Redo"), run: () => editor.chain().focus().redo().run(), disabled: !s.canRedo }} />
        </span>
      </div>
      {s.table ? <TableBar editor={editor} /> : null}
    </div>
  );
}

function TableBar({ editor }: { editor: Editor }) {
  const { t } = useTranslation();
  const items: { label: string; run: () => void }[] = [
    { label: t("guideAdmin.editor.rowAdd", "+ Row"), run: () => editor.chain().focus().addRowAfter().run() },
    { label: t("guideAdmin.editor.colAdd", "+ Column"), run: () => editor.chain().focus().addColumnAfter().run() },
    { label: t("guideAdmin.editor.rowDel", "− Row"), run: () => editor.chain().focus().deleteRow().run() },
    { label: t("guideAdmin.editor.colDel", "− Column"), run: () => editor.chain().focus().deleteColumn().run() },
  ];
  return (
    <div className="flex flex-wrap items-center gap-1 border-t border-border px-2 py-1.5 text-[12.5px]">
      {items.map((i) => (
        <button key={i.label} type="button" onMouseDown={(e) => { e.preventDefault(); i.run(); }} className="rounded-md px-2 py-1 hover:bg-muted">
          {i.label}
        </button>
      ))}
      <button type="button" onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().deleteTable().run(); }} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-overdue hover:bg-overdue-soft">
        <Trash2 className="size-3.5" aria-hidden />
        {t("guideAdmin.editor.tableDel", "Remove table")}
      </button>
    </div>
  );
}

function LinkButton({ editor }: { editor: Editor }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const active = useEditorState({ editor, selector: ({ editor: ed }) => ed.isActive("link") });
  useEffect(() => {
    if (open) setUrl((editor.getAttributes("link").href as string) ?? "");
  }, [open, editor]);
  const apply = () => {
    const v = url.trim();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!v) chain.unsetLink().run();
    else chain.setLink({ href: v }).run();
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={t("guideAdmin.editor.link", "Link")}
          aria-label={t("guideAdmin.editor.link", "Link")}
          className={cn("flex size-9 items-center justify-center rounded-lg text-foreground/80 hover:bg-muted", active && "bg-foreground text-background hover:bg-foreground")}
        >
          <LinkIcon className="size-4" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[22rem] p-2" align="start">
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                apply();
              }
            }}
            placeholder={t("guideAdmin.editor.linkPlaceholder", "/forms, /guide/add-a-form or https://…")}
            className="h-10 flex-1 rounded-lg border border-border bg-background px-3 text-[14px] focus:outline-none focus:ring-2 focus:ring-foreground/10"
          />
          <button type="button" onClick={apply} className="flex size-10 items-center justify-center rounded-lg hover:bg-muted" aria-label={t("guideAdmin.editor.linkApply", "Apply link")}>
            <Check className="size-4" aria-hidden />
          </button>
          {active ? (
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                setOpen(false);
              }}
              className="flex size-10 items-center justify-center rounded-lg text-overdue hover:bg-overdue-soft"
              aria-label={t("guideAdmin.editor.linkRemove", "Remove link")}
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
        <p className="mt-1.5 px-1 text-[11.5px] text-muted-foreground">
          {t("guideAdmin.editor.linkHint", "A page in the app (/forms) opens in place. /guide/… opens another article.")}
        </p>
      </PopoverContent>
    </Popover>
  );
}

function SelectionMenu({ editor }: { editor: Editor }) {
  const { t } = useTranslation();
  const s = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      bold: ed.isActive("bold"),
      italic: ed.isActive("italic"),
      mark: ed.isActive("highlight"),
    }),
  });
  const items: Btn[] = [
    { icon: Bold, label: t("guideAdmin.editor.bold", "Bold"), run: () => editor.chain().focus().toggleBold().run(), active: s.bold },
    { icon: Italic, label: t("guideAdmin.editor.italic", "Italic"), run: () => editor.chain().focus().toggleItalic().run(), active: s.italic },
    { icon: Highlighter, label: t("guideAdmin.editor.marker", "Marker (button names)"), run: () => editor.chain().focus().toggleHighlight().run(), active: s.mark },
  ];
  return (
    <BubbleMenu
      editor={editor}
      options={{ placement: "top", offset: 8 }}
      shouldShow={({ editor: ed, from, to }) => from !== to && !ed.isActive("image")}
    >
      <div className="flex items-center gap-0.5 rounded-xl border border-border bg-card p-1 shadow-lg">
        {items.map((b) => (
          <ToolButton key={b.label} b={b} />
        ))}
        <LinkButton editor={editor} />
      </div>
    </BubbleMenu>
  );
}

export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold text-foreground">
      {children}
    </label>
  );
}

/** What the editor's getHTML() returns for this HTML ("" when empty). */
function normalizeHtml(value: string, schema: Schema): string {
  if (!value) return "";
  const doc = createDocument(value, schema);
  const empty = doc.childCount === 1 && doc.firstChild?.isTextblock && doc.firstChild.content.size === 0;
  return empty ? "" : getHTMLFromFragment(doc.content, schema);
}
