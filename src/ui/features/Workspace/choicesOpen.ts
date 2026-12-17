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
