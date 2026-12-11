import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";

/** One choice of a set: its name, whether it is the one the thing has now, and choosing it - a typeface's name shown in itself (`face`). */
export type ChoiceOption = { name: string; on: boolean; pick: () => void; face?: string };

/**
 * A set of choices of which one is on (docs/EDITOR-2D.md, *What a right-click gives*): the row's name, the choice the thing
 * has now as it is said - the one on, or what it is where it is none of them (a size typed) - and the choices.
 */
export type ChoiceSet = { name: string; now: string; options: readonly ChoiceOption[] };

/** How a row's choices ease open and shut: as the menu's other rows that open in place do. */
const OPENING = { duration: 0.18, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] };

/**
 * Where a set's choices ease open, in place, and shut: under the row they open from - brought into view as they open, in a menu
 * that scrolls (`intoView`) - or under a mark (MagnifiedMark).
 */
export function ChoicesEasing({ open, name, className = "", intoView = false, children }: { open: boolean; name: string; className?: string; intoView?: boolean; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="choices"
          ref={panel}
          role="group"
          aria-label={name}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={OPENING}
          // (opened low in a menu that scrolls: brought into view)
          onAnimationComplete={intoView ? () => panel.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }) : undefined}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * A set's choices, one under another, the one on in the accent colour: one picked shuts them (`shut`) and is given, where it
 * was not on already. Inset under the row they open from (`inset`), or not, where they open from a mark (MagnifiedMark).
 */
export function ChoiceOptions({ options, shut, inset = true }: { options: readonly ChoiceOption[]; shut: () => void; inset?: boolean }) {
  return (
    <>
      {options.map((o) => (
        <button
          key={o.name}
          role="menuitemradio"
          aria-checked={o.on}
          onClick={() => {
            shut();
            if (!o.on) o.pick();
          }}
          className={`w-full h-8 ${inset ? "pl-6" : "pl-3"} pr-3 flex items-center text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none ${o.on ? "text-accel-base" : "text-gh-black"}`}
        >
          <span className="min-w-0 truncate" style={o.face ? { fontFamily: `'${o.face}'` } : undefined}>
            {o.name}
          </span>
        </button>
      ))}
    </>
  );
}

/**
 * Which of a menu's sets of choices is open, by its name: one at a time, so that opening one shuts the one open. A set outside
 * a menu keeps its own.
 */
const Opened = createContext<{ open: string | null; setOpen: (name: string | null) => void } | null>(null);

export const ChoicesOpen = Opened.Provider;

/**
 * One set of choices as one row (the maintainer's ruling: a choice of one of several is never a row of buttons or a ticked
 * list): its name, and the choice the thing has now at its right. Pressed, it eases open in place under the row to show the
 * choices, the one on in the accent colour; a choice picked is given at once and the row eases shut, saying the new one - the
 * menu stays open, to see it or to try another. Pressed again, or Escape, it shuts with nothing changed. `more` is what the
 * open row holds after its choices - a size typed, a list to find a typeface in - given the means to shut it.
 */
export default function MenuChoice({ set, more, note }: { set: ChoiceSet; more?: (shut: () => void) => ReactNode; note?: ReactNode }) {
  const shared = useContext(Opened);
  const [own, setOwn] = useState(false);
  const open = shared ? shared.open === set.name : own;
  const setOpen = (on: boolean) => (shared ? shared.setOpen(on ? set.name : null) : setOwn(on));
  const shut = () => setOpen(false);
  return (
    <>
      <button
        role="menuitem"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${set.name}: ${set.now}`}
        data-choice={set.name}
        // (kept open: the menu goes on)
        onClick={() => setOpen(!open)}
        className="w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none"
      >
        <span>{set.name}</span>
        <span className="flex items-center gap-1 text-xs text-gh-gray">
          {set.now}
          <ChevronDownIcon aria-hidden className={`h-3.5 w-3.5 transition-transform duration-150 ease-meno ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {/* (what is said of the choice the thing has - eased in and out as it comes and goes) */}
      <AnimatePresence initial={false}>
        {note && (
          <motion.div key="note" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={OPENING} className="overflow-hidden">
            {note}
          </motion.div>
        )}
      </AnimatePresence>
      {/* (as wide as the menu, never widening it: a long choice is cut short) */}
      <ChoicesEasing open={open} name={set.name} intoView className="w-0 min-w-full">
        <ChoiceOptions options={set.options} shut={shut} />
        {more?.(shut)}
      </ChoicesEasing>
    </>
  );
}
