import { useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { Leaving } from "../../theme/leaving";
import { ChoicesOpen, EASING_BOX, OPENING, useRowOpen } from "./choicesOpen";

/** One choice of a set: its name, whether it is the one the thing has now, and choosing it - a typeface's name shown in itself (`face`). */
export type ChoiceOption = { name: string; on: boolean; pick: () => void; face?: string; /** The key that does the same, named at the row's end. */ keys?: string };

/**
 * A set of choices of which one is on (docs/EDITOR-2D.md, *What a right-click gives*): the row's name, the choice the thing
 * has now as it is said - the one on, or what it is where it is none of them (a size typed; nothing, where there is none to say) -
 * and the choices.
 */
export type ChoiceSet = { name: string; now: string; options: readonly ChoiceOption[] };

/**
 * What opens in place, easing open and shut: a set's choices under the row they open from, the field and the lines under
 * *Number compounds*, a line that comes under a row, a mark's choices (MagnifiedMark). One rule for all of them: it is as high as
 * what it holds, whatever comes into it later, and is never given a height of its own; cut off while it eases, it is no box that
 * scrolls (./choicesOpen `EASING_BOX`), so that a field in it that takes the keys moves nothing. In a menu that scrolls, it is
 * brought into view once it is open (`intoView`). Open as it is first drawn, it is simply there - but where what it is in came
 * only now, to open (`comes`: a step's card), it eases open then too.
 */
export function ChoicesEasing({ open, name, className = "", intoView = false, comes = false, children }: { open: boolean; name?: string; className?: string; intoView?: boolean; comes?: boolean; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  return (
    <AnimatePresence initial={comes}>
      {open && (
        <motion.div
          key="choices"
          ref={panel}
          role={name ? "group" : undefined}
          aria-label={name}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={OPENING}
          // (opened low in a menu that scrolls: brought into view)
          onAnimationComplete={intoView ? () => panel.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }) : undefined}
          className={`${EASING_BOX} ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * A row, a line or a form of a card or a panel that comes and goes: its room opens and shuts as a menu's choices do
 * (`ChoicesEasing`), what lies below going along - and going, it takes no click and no key and is not read out.
 */
export function RowEasing({ open, comes, children }: { open: boolean; comes?: boolean; children: ReactNode }) {
  return (
    <ChoicesEasing open={open} comes={comes}>
      <Leaving>
        {(held, leaving) => (
          <div {...held} inert={leaving}>
            {children}
          </div>
        )}
      </Leaving>
    </ChoicesEasing>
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
          {o.keys && <kbd className="ml-auto pl-4 font-sans text-xs text-gh-gray">{o.keys}</kbd>}
        </button>
      ))}
    </>
  );
}

export { ChoicesOpen };

/**
 * One set of choices as one row (the maintainer's ruling: a choice of one of several is never a row of buttons or a ticked
 * list): its name, and the choice the thing has now at its right. Pressed, it eases open in place under the row to show the
 * choices, the one on in the accent colour; a choice picked is given at once and the row eases shut, saying the new one - the
 * menu stays open, to see it or to try another. Pressed again, or Escape, it shuts with nothing changed. `more` is what the
 * open row holds after its choices - a size typed, a list to find a typeface in - given the means to shut it.
 */
export default function MenuChoice({ set, more, note }: { set: ChoiceSet; more?: (shut: () => void) => ReactNode; note?: ReactNode }) {
  const [open, setOpen] = useRowOpen(set.name);
  const shut = () => setOpen(false);
  return (
    <>
      <button
        role="menuitem"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={set.now ? `${set.name}: ${set.now}` : set.name}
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
      <ChoicesEasing open={!!note}>{note}</ChoicesEasing>
      {/* (as wide as the menu, never widening it: a long choice is cut short) */}
      <ChoicesEasing open={open} name={set.name} intoView className="w-0 min-w-full">
        <ChoiceOptions options={set.options} shut={shut} />
        {more?.(shut)}
      </ChoicesEasing>
    </>
  );
}
