import { Mark } from "@tiptap/core";

/** Keyboard keys (<kbd>?</kbd>, <kbd>⌘</kbd>) so seeded articles keep them when edited. */
export const Kbd = Mark.create({
  name: "kbd",
  excludes: "_",
  parseHTML() {
    return [{ tag: "kbd" }];
  },
  renderHTML() {
    return ["kbd", 0];
  },
});
