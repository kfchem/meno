import { motion } from "motion/react";
import { useLeaving } from "../../theme/leaving";
import { DROP } from "../../theme/motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FormulaText } from "../../abbreviations/FormulaText";
import Checkbox from "../../controls/Checkbox";
import { enterGoesOn } from "../../controls/keys";
import { useCardEscape } from "../../controls/useCardEscape";

/**
 * A card over the canvas with the structures found in a text, before any is placed (CoordinatesCard, SmilesListCard): a row for each, ticked
 * or not, its name to be changed; *Place* with how many are ticked, which has the focus; *Paste as text*, where they were pasted (`onText`);
 * *Cancel*, or Escape. Enter is *Place* wherever in the card the focus is - a name, a tick, which Space turns - but on another button. A list
 * longer than the window scrolls within the card.
 */

/** With more rows than this, of one height (`rowPx`), only those in view are drawn, and a few beyond. */
const ALL_DRAWN = 100;
const BEYOND = 8;

export default function FoundCard({
  id,
  title,
  rows,
  row,
  rowPx,
  note,
  placing,
  onPlace,
  onText,
  onCancel,
}: {
  /** What its heading is known by, for a reader. */
  id: string;
  title: string;
  /** How many were found, and what each one's row shows. */
  rows: number;
  row: (i: number) => ReactNode;
  /** Each row's height in px, where all have one. */
  rowPx?: number;
  /** What is said under them. */
  note?: ReactNode;
  /** How many are ticked. */
  placing: number;
  onPlace: () => void;
  onText?: () => void;
  onCancel: () => void;
}) {
  const placeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    placeRef.current?.focus();
  }, []);
  useCardEscape(onCancel);
  // (as it goes it is answered: no second click is its)
  const { held } = useLeaving();
  const [view, setView] = useState({ top: 0, height: typeof window === "undefined" ? 0 : (window.innerHeight || 0) / 2 });
  const some = rowPx != null && rows > ALL_DRAWN;
  const first = some ? Math.min(rows, Math.max(0, Math.floor(view.top / rowPx) - BEYOND)) : 0;
  const last = some ? Math.min(rows, Math.ceil((view.top + view.height) / rowPx) + BEYOND) : rows;
  return (
    <motion.div
      role="dialog"
      aria-labelledby={`${id}-title`}
      {...DROP}
      {...held}
      // (a press in it on nothing that takes the keys - a tick, its words - leaves them with the card, so that an Enter after it is the card's)
      tabIndex={-1}
      className="absolute top-3 left-1/2 -translate-x-1/2 z-50 w-[460px] max-w-[90%] rounded-lg border border-gh-line bg-white/95 shadow-lg p-3 text-sm text-gh-black outline-none"
      onKeyDown={(e) => {
        if (!enterGoesOn(e.nativeEvent)) return;
        e.preventDefault();
        e.stopPropagation();
        if (placing) onPlace();
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <h2 id={`${id}-title`} className="font-semibold mb-2">
        {title}
      </h2>
      {/* (each row ends short of the list's right side, where a system draws its scroll bar over what is there) */}
      <ul
        className="max-h-[50vh] overflow-y-auto -mx-1 mb-2"
        aria-label="Structures found"
        onScroll={some ? (e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight }) : undefined}
      >
        {first > 0 && <li aria-hidden style={{ height: first * rowPx! }} />}
        {Array.from({ length: last - first }, (_, k) => (
          <li key={first + k} aria-setsize={some ? rows : undefined} aria-posinset={some ? first + k + 1 : undefined} className="flex items-start gap-2 pl-1 pr-4 py-1 rounded-md hover:bg-gh-base" style={rowPx ? { height: rowPx } : undefined}>
            {row(first + k)}
          </li>
        ))}
        {last < rows && <li aria-hidden style={{ height: (rows - last) * rowPx! }} />}
      </ul>
      {note}
      <div className="flex justify-end gap-2">
        {onText && (
          <button onClick={onText} className="mr-auto rounded-md border border-gh-line px-3 py-1.5 hover:bg-gh-base">
            Paste as text
          </button>
        )}
        <button onClick={onCancel} className="rounded-md border border-gh-line px-3 py-1.5 hover:bg-gh-base">
          Cancel
        </button>
        <button
          ref={placeRef}
          disabled={!placing}
          onClick={onPlace}
          className="rounded-md border border-accel-base bg-accel-lightbase px-3 py-1.5 hover:brightness-95 disabled:opacity-50"
        >
          {`Place ${placing}`}
        </button>
      </div>
    </motion.div>
  );
}

/** What stands under a card's rows, small. */
export const FoundNote = ({ children }: { children: ReactNode }) => <p className="text-xs text-gh-gray mb-2">{children}</p>;

/** A row of the card: its tick - none to be put where it cannot be placed -, its name to be changed, in an empty field what it goes by without one (`unnamed`: else that a name goes there), what stands right of it (`beside`), and what is said under them. */
export function FoundRow({ name, unnamed = "Name", called = name, ticked, placeless, onTick, onName, beside, children }: { name: string; unnamed?: string; called?: string; ticked: boolean; placeless: boolean; onTick: (on: boolean) => void; onName: (name: string) => void; beside: ReactNode; children?: ReactNode }) {
  return (
    <>
      <Checkbox label={`Place ${called}`} checked={ticked && !placeless} disabled={placeless} onChange={onTick} className="mt-1.5" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <input
            className="min-w-0 flex-1 bg-transparent rounded px-1 -mx-1 py-0.5 outline-none focus:bg-white focus:ring-1 focus:ring-gh-line placeholder:text-gh-gray truncate"
            aria-label="Name"
            placeholder={unnamed}
            value={name}
            onChange={(e) => onName(e.target.value)}
          />
          {beside}
        </div>
        {children}
      </div>
    </>
  );
}

/** A formula, at the right of a row: none where there is none yet. */
export const FoundFormula = ({ formula = "" }: { formula?: string }) => (
  <span className="shrink-0 w-28 text-right text-gh-gray truncate">
    <FormulaText text={formula} counts />
  </span>
);

/** The rows' ticks and names as the person changes them: each `[value, change]`, by the row. */
export function useFoundRows(found: readonly { ticked: boolean; name: string }[]) {
  const [ticked, setTicked] = useState(() => found.map((f) => f.ticked));
  const [names, setNames] = useState(() => found.map((f) => f.name));
  return {
    ticked,
    names,
    tick: (i: number, on: boolean) => setTicked((t) => t.map((x, k) => (k === i ? on : x))),
    rename: (i: number, name: string) => setNames((n) => n.map((x, k) => (k === i ? name : x))),
  };
}
