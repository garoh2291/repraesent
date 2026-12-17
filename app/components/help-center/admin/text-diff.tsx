import { useMemo } from "react";
import { cn } from "~/lib/utils";

/** Visible text of an article body, one line per block (paragraph, step, heading…). */
export function htmlToLines(html: string): string[] {
  if (typeof document === "undefined") return [];
  const div = document.createElement("div");
  div.innerHTML = html.replace(/<\/(p|h2|h3|h4|li|blockquote|tr)>/gi, "</$1>\n").replace(/<img\b[^>]*alt="([^"]*)"[^>]*>/gi, "\n[🖼 $1]\n").replace(/<img\b[^>]*>/gi, "\n[🖼]\n");
  return (div.textContent ?? "")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

type Op = { kind: "same" | "add" | "del"; text: string };

/** Line diff (LCS). Articles are short; O(n·m) is fine. */
export function diffLines(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ kind: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: "del", text: a[i++] });
    } else {
      out.push({ kind: "add", text: b[j++] });
    }
  }
  while (i < n) out.push({ kind: "del", text: a[i++] });
  while (j < m) out.push({ kind: "add", text: b[j++] });
  return out;
}

/** Old version → current text: removed lines struck through, new lines on the marker. */
export function TextDiff({ before, after }: { before: string; after: string }) {
  const ops = useMemo(() => diffLines(htmlToLines(before), htmlToLines(after)), [before, after]);
  if (ops.every((o) => o.kind === "same")) return null;
  return (
    <ul className="space-y-1 text-[13.5px] leading-snug">
      {ops.map((o, i) => (
        <li
          key={i}
          className={cn(
            "rounded-md px-2 py-1",
            o.kind === "add" && "bg-marker-soft",
            o.kind === "del" && "bg-overdue-soft text-muted-foreground line-through",
            o.kind === "same" && "text-muted-foreground",
          )}
        >
          <span className="mr-1.5 inline-block w-3 font-mono text-[11px]" aria-hidden>
            {o.kind === "add" ? "+" : o.kind === "del" ? "−" : ""}
          </span>
          {o.text}
        </li>
      ))}
    </ul>
  );
}
