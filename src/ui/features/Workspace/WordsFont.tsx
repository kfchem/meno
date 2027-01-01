import { useMemo, useRef, useState } from "react";
import { WORDS_SIZE_RANGE, WORDS_SPACING_RANGE } from "../../../lib/chem/captions";
import { takesSaid } from "../../controls/number";
import Takes from "../../controls/Takes";
import { AnimatePresence, motion } from "motion/react";
import { DEFAULT_LABEL_FAMILY } from "../../../lib/chem/labelFonts";
import { useLabelFonts, useSystemTypefaces, useTypefaces } from "../../fonts/typefaces";
import MenuChoice from "./MenuChoice";
import { wordsFontChoices } from "./menuChoices";
import { useEditor } from "./store";
import { faceFor, parsePoints, parseSpacing, spacingFor } from "./utils/wordsFont";

const ROUND = (v: number) => String(Math.round(v * 100) / 100);

/** How many typefaces on this computer a word found shows at once: the list under it scrolls for more. */
const FOUND_MOST = 40;

/**
 * How words on the page are set, in their menu after its icons (docs/EDITOR-2D.md, *Text*): their size, line spacing and
 * typeface, each one row saying what they have now that eases open to choose another - or, under the choices, to type a size
 * or a spacing and Enter, or to find a typeface on this computer. Each is given at once, one step, the menu kept open to see it
 * or try another; the rows say the words as they change.
 */
export default function WordsFont({
  id,
  label,
  drawing,
  onSize,
  onLines,
  onFont,
}: {
  /** The words, by their caption's id. */
  id: number;
  /** The labels' size, in points. */
  label: number;
  /** The drawing's typeface: the labels'. */
  drawing: string;
  onSize: (pt: number) => void;
  /** Their line spacing; null, single. */
  onLines: (lines: number | null) => void;
  /** Their own typeface; null, the drawing's. */
  onFont: (family: string | null) => void;
}) {
  // (as the words are now: each change said as it is given)
  const c = useEditor((s) => s.captions.find((w) => w.id === id));
  const lines = c?.lines ?? 1;
  const family = c?.font ?? null;
  // (the size they are set at: their own, or the labels')
  const pt = c?.size ?? label;
  const [size, spacing, typeface] = wordsFontChoices({ pt, lines, family, drawing, onSize, onLines, onFont });
  const face = family ?? drawing;
  useTypefaces(face);
  const state = useLabelFonts((s) => s.state[face]);
  return (
    <>
      <MenuChoice set={size} more={(shut) => <Typed label="Other size in points" unit="pt" now={pt} read={parsePoints} takes={WORDS_SIZE_RANGE} give={(v) => (onSize(v), shut())} />} />
      <MenuChoice set={spacing} more={(shut) => <Typed label="Other line spacing" unit="×" now={lines} read={parseSpacing} takes={WORDS_SPACING_RANGE} give={(v) => (onLines(spacingFor(v)), shut())} />} />
      <MenuChoice
        set={typeface}
        note={
          (state === "missing" || state === "unreadable") && (
            <div className="px-3 pb-1.5 -mt-1 text-[11px] leading-4 text-accel-accent whitespace-normal" style={{ width: 0, minWidth: "100%" }}>
              {state === "missing" ? `Not on this computer: drawn in ${DEFAULT_LABEL_FAMILY}.` : `Its file cannot be read: drawn in ${DEFAULT_LABEL_FAMILY}.`}
            </div>
          )
        }
        more={(shut) => <FindTypeface shown={typeface.options.map((o) => o.name)} now={face} give={(f) => (onFont(faceFor(f, drawing)), shut())} />}
      />
    </>
  );
}

/** A value typed, under a set's choices: given with Enter where it reads as one - its box marked where it does not. */
function Typed({ label, unit, now, read, takes, give }: { label: string; unit: string; now: number; read: (text: string) => number | null; takes: readonly [number, number]; give: (v: number) => void }) {
  const [typed, setTyped] = useState(() => ROUND(now));
  const ok = read(typed) != null;
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="h-9 pl-6 pr-3 flex items-center gap-1.5 text-xs text-gh-gray">
      <span>Other</span>
      <Takes field={field} refused={!ok} said={takesSaid({ min: takes[0], max: takes[1] })} />
      <input
        ref={field}
        aria-label={label}
        inputMode="decimal"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          const v = e.key === "Enter" ? read(typed) : null;
          if (v != null) give(v);
        }}
        className={`ml-auto w-14 h-7 rounded-md border px-2 text-xs text-right text-gh-black tabular-nums outline-none ${ok ? "border-gh-line focus:border-accel-base" : "border-accel-accent"}`}
      />
      <span>{unit}</span>
    </div>
  );
}

/** A typeface on this computer found by name, under the ones offered: those that hold what is typed, each in itself; Enter takes the first. */
function FindTypeface({ shown, now, give }: { shown: readonly string[]; now: string; give: (family: string) => void }) {
  const [query, setQuery] = useState("");
  const system = useSystemTypefaces();
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const offered = new Set(shown.map((f) => f.toLowerCase()));
    return system.filter((f) => !offered.has(f.toLowerCase()) && f.toLowerCase().includes(q)).slice(0, FOUND_MOST);
  }, [query, shown, system]);
  return (
    <div className="pl-6 pr-3 pb-1">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Find a typeface"
        aria-label="Find a typeface"
        onKeyDown={(e) => {
          if (e.key === "Enter" && found[0]) give(found[0]);
        }}
        className="w-full h-7 my-1 rounded-md border border-gh-line px-2 text-xs outline-none focus:border-accel-base"
      />
      {/* (the list easing in as a name is typed, and out as it is cleared) */}
      <AnimatePresence initial={false}>
        {query.trim() && (
          <motion.div
            key="found"
            role="listbox"
            aria-label="Typefaces on this computer"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
            className="max-h-40 overflow-auto"
          >
            {found.map((f) => (
              <button
                key={f}
                role="option"
                aria-selected={f === now}
                onClick={() => give(f)}
                className={`w-full h-7 px-2 flex items-center text-left whitespace-nowrap rounded-md transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none ${f === now ? "text-accel-base" : "text-gh-black"}`}
              >
                <span className="truncate" style={{ fontFamily: `'${f}'` }}>
                  {f}
                </span>
              </button>
            ))}
            {found.length === 0 && <div className="px-2 py-1 text-xs text-gh-gray">No typeface matches.</div>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
