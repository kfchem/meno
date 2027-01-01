import { createContext, useContext, useState } from "react";

/**
 * Which of a menu's sets of choices is open, by its name: one at a time, so that opening one shuts the one open. A set outside
 * a menu keeps its own.
 */
const Opened = createContext<{ open: string | null; setOpen: (name: string | null) => void } | null>(null);

export const ChoicesOpen = Opened.Provider;

/**
 * Whether the row named `name` is open, and opening or shutting it: in a menu, by the menu's one open row (`ChoicesOpen`), so that
 * opening it shuts the one open (MenuChoice, CleanUpWithOptions); outside one, by its own.
 */
export function useRowOpen(name: string): [boolean, (on: boolean) => void] {
  const shared = useContext(Opened);
  const [own, setOwn] = useState(false);
  return shared ? [shared.open === name, (on) => shared.setOpen(on ? name : null)] : [own, setOwn];
}

/** How what opens in place eases open and shut, everywhere (MenuChoice `ChoicesEasing`): as gentle out of its start as into its end. */
export const OPENING = { duration: 0.18, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] };

/**
 * The box of what eases open and shut in a menu, cut off at its edge meanwhile: cut, not hidden (`overflow: clip`), as a box that
 * hides what lies past it can still be scrolled - by a field in it that takes the keys as it opens, whose row then stood half out
 * of sight. What it holds keeps its own margins, as in a box that hides (`flow-root`).
 */
export const EASING_BOX = "flow-root overflow-clip";
