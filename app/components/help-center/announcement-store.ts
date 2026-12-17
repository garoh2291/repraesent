import { useSyncExternalStore } from "react";

/**
 * Whether the one-time guide announcement may still appear. Other first-visit
 * hints (SearchHint) wait until it is settled, so two never stack.
 *  - "deciding": not known yet (metadata loading)
 *  - "showing":  on screen
 *  - "settled":  answered, already seen, or not for this person
 */
export type AnnouncementState = "deciding" | "showing" | "settled";

let state: AnnouncementState = "deciding";
const listeners = new Set<() => void>();

export function setAnnouncementState(next: AnnouncementState) {
  if (state === next) return;
  state = next;
  listeners.forEach((l) => l());
}

export function useAnnouncementState(): AnnouncementState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => "deciding",
  );
}
