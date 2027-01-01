import { useState } from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import MenuChoice, { ChoicesEasing } from "./MenuChoice";
import { ChoicesOpen, useRowOpen } from "./choicesOpen";
import { askedOf, rowSet, type Picks } from "./cleanUpChoices";
import type { CleanUpField, CleanUpOptions, CleanUpRow } from "../../../lib/chem/cleanUpOptions";

/** The row's name in the menu. */
export const CLEAN_UP_WITH_OPTIONS = "Clean up with options";

/**
 * *Clean up with options* (docs/EDITOR-2D.md, *Clean up with options*): one row of a structure's menu that eases open in place, under
 * itself, to the options that can change anything for what was right-clicked (`rows`, lib/chem/cleanUpOptions `rowsFor`) - each one row
 * of choices, one open at a time - and a last row, *Clean up*, that runs one Clean-up so (`run`). Opened, every option stands at its
 * first choice, the key's: nothing picked is kept once it shuts - pressed again, another row of the menu opened, or the menu closed
 * (Escape, a press elsewhere) - and picking moves nothing on the page. A choice said of a bond (*Way round*'s *This bond level*) is of
 * `bond`, the bond the screen was opened on.
 */
export default function CleanUpWithOptions({ rows, bond, run }: { rows: readonly CleanUpRow[]; bond?: number; run: (options: CleanUpOptions) => void }) {
  const [open, setOpen] = useRowOpen(CLEAN_UP_WITH_OPTIONS);
  const [picks, setPicks] = useState<Picks>({});
  // (which of its options is open, by name: one at a time)
  const [row, setRow] = useState<string | null>(null);
  const pick = (field: CleanUpField, value: unknown) => setPicks((p) => ({ ...p, [field]: value }));
  return (
    <>
      <button
        role="menuitem"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => {
          // (opened at the first choices, every time)
          if (!open) {
            setPicks({});
            setRow(null);
          }
          setOpen(!open);
        }}
        className="w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none"
      >
        <span>{CLEAN_UP_WITH_OPTIONS}</span>
        <ChevronDownIcon aria-hidden className={`h-3.5 w-3.5 text-gh-gray transition-transform duration-150 ease-meno ${open ? "rotate-180" : ""}`} />
      </button>
      {/* (as wide as the menu, never widening it; its rows set in from the menu's, as its own) */}
      <ChoicesEasing open={open} name={CLEAN_UP_WITH_OPTIONS} intoView className="w-0 min-w-full pl-3">
        <ChoicesOpen value={{ open: row, setOpen: setRow }}>
          {rows.map((r) => (
            <MenuChoice key={r.field} set={rowSet(r, picks, pick, bond)} />
          ))}
        </ChoicesOpen>
        <button
          role="menuitem"
          onClick={() => run(askedOf(picks))}
          className="w-full h-8 px-3 flex items-center text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none"
        >
          <span>Clean up</span>
        </button>
      </ChoicesEasing>
    </>
  );
}
