import { create } from "zustand";

/**
 * What a drag let go on the page was refused, in words (utils/dropOutcome `refused`), each time counted, with the page's store it was
 * refused on: said on that page's line for the chemistry, as a menu's refusal is (Workspace).
 */
export const useDropSaid = create<{ said: string; asked: number; on: unknown }>(() => ({ said: "", asked: 0, on: null }));

/** Says a drop's refusal on the page of store `on`. */
export function sayDropRefused(on: unknown, said: string): void {
  useDropSaid.setState((s) => ({ said, asked: s.asked + 1, on }));
}
