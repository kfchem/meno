/**
 * The field at the column's top that words are looked for in (docs/PDF.md,
 * *Search*): a PDF's and a text's alike - what is looked for, how many
 * places are found and which is gone to, to the one before and after, and
 * Close. Enter goes to the next, Shift+Enter to the one before, Esc closes.
 */
import type { ReactNode } from "react";
import { motion } from "motion/react";
import { ChevronDownIcon, ChevronUpIcon, MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { FADE } from "../../../theme/motion";

export default function FindField({
  label,
  mark,
  value,
  said,
  onType,
  onStep,
  onClose,
  children,
}: {
  label: string;
  /** The field's `data-…` name, by which it is given the keys. */
  mark: "data-pdf-find" | "data-text-find";
  value: string;
  said: string;
  onType: (q: string) => void;
  onStep: (by: 1 | -1) => void;
  onClose: () => void;
  /** What stands before the arrows: a PDF's choice of where to look. */
  children?: ReactNode;
}) {
  return (
    <motion.div {...FADE} role="search" className="absolute inset-x-0 top-0 z-20 flex items-center gap-1 pl-2.5 pr-1.5 h-10 border-b border-gh-line bg-white/95 backdrop-blur">
      <MagnifyingGlassIcon className="h-4 w-4 shrink-0 text-gh-gray" />
      <input
        {...{ [mark]: true }}
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label={label}
        placeholder="Find"
        value={value}
        onChange={(e) => onType(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onStep(e.shiftKey ? -1 : 1);
          } else if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          }
        }}
        className="flex-1 min-w-0 h-7 bg-transparent outline-none text-xs text-gh-black placeholder:text-gh-gray"
      />
      <span className="shrink-0 text-[11px] text-gh-gray tabular-nums">{said}</span>
      {children}
      <button aria-label="Previous" title="Previous (Shift+Enter)" onClick={() => onStep(-1)} className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center hover:bg-gh-base">
        <ChevronUpIcon className="h-4 w-4" />
      </button>
      <button aria-label="Next" title="Next (Enter)" onClick={() => onStep(1)} className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center hover:bg-gh-base">
        <ChevronDownIcon className="h-4 w-4" />
      </button>
      <button aria-label="Close" title="Close (Esc)" onClick={onClose} className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center hover:bg-gh-base">
        <XMarkIcon className="h-4 w-4" />
      </button>
    </motion.div>
  );
}
