import type { Editor } from "@tiptap/react";
import { toast } from "sonner";
import { uploadGuideImage } from "~/lib/api/help-center";
import { extractErrorMessage } from "~/lib/api/axios-instance";

const OK = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX = 8 * 1024 * 1024;

export function isImageFile(f: File): boolean {
  return OK.includes(f.type);
}

/** Upload pictures to the media bucket and put them where the cursor is. */
export async function uploadAndInsertImages(editor: Editor, files: FileList | File[], labels: { uploading: string; tooBig: string; wrongType: string }) {
  for (const file of Array.from(files)) {
    if (!isImageFile(file)) {
      toast.error(labels.wrongType);
      continue;
    }
    if (file.size > MAX) {
      toast.error(labels.tooBig);
      continue;
    }
    const id = toast.loading(labels.uploading);
    try {
      const { url } = await uploadGuideImage(file, file.name || "image.png");
      const alt = (file.name || "").replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
      editor.chain().focus().setImage({ src: url, alt }).run();
      toast.dismiss(id);
    } catch (e) {
      toast.error(extractErrorMessage(e), { id });
    }
  }
}

/** Paste and drop pictures straight into the text. Returns a cleanup. */
export function attachImagePasteAndDrop(editor: Editor, labels: { uploading: string; tooBig: string; wrongType: string }): () => void {
  const dom = editor.view.dom;
  const onPaste = (e: ClipboardEvent) => {
    const files = Array.from(e.clipboardData?.files ?? []).filter(isImageFile);
    if (!files.length) return;
    e.preventDefault();
    void uploadAndInsertImages(editor, files, labels);
  };
  const onDrop = (e: DragEvent) => {
    const files = Array.from(e.dataTransfer?.files ?? []).filter(isImageFile);
    if (!files.length) return;
    e.preventDefault();
    const pos = editor.view.posAtCoords({ left: e.clientX, top: e.clientY });
    if (pos) editor.chain().focus().setTextSelection(pos.pos).run();
    void uploadAndInsertImages(editor, files, labels);
  };
  dom.addEventListener("paste", onPaste);
  dom.addEventListener("drop", onDrop);
  return () => {
    dom.removeEventListener("paste", onPaste);
    dom.removeEventListener("drop", onDrop);
  };
}
