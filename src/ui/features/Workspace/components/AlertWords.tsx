import { useState } from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { inItems } from "../utils/alerts";
import { ChoicesEasing } from "../MenuChoice";

/**
 * The words of a line over the canvas: one that goes through several things - each structure Clean-up left as drawn, and why - says how many
 * in one line, and opens in place to say each, so that it covers no drawing until it is asked.
 */
export function AlertWords({ text }: { text: string }) {
  const items = inItems(text);
  // (open for these words alone: others said in their place begin shut)
  const [openOf, setOpenOf] = useState<string | null>(null);
  if (!items) return <span className="break-words">{text}</span>;
  const open = openOf === text;
  return (
    <div className="min-w-0">
      <button
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpenOf(open ? null : text);
        }}
        className="flex max-w-full items-center gap-1.5 text-left"
      >
        <span className="truncate">{items.head}</span>
        <ChevronDownIcon aria-hidden className={`h-3.5 w-3.5 shrink-0 text-gh-gray transition-transform duration-150 ease-meno ${open ? "rotate-180" : ""}`} />
      </button>
      <ChoicesEasing open={open} name={items.head}>
        <ul className="max-h-48 max-w-xl overflow-y-auto pt-1.5">
          {items.each.map((said, i) => (
            <li key={i} className="break-words py-0.5">
              {said}
            </li>
          ))}
        </ul>
      </ChoicesEasing>
    </div>
  );
}
