import { useEffect, useRef, useState } from "react";
import NumberField from "../../controls/NumberField";
import { numberField } from "../../controls/number";
import { BOND_WIDTH_PT } from "../../../lib/chem/weight";
import type { BondWidthNow } from "./utils/weight";

/** The width of the bonds a menu is on, in points, and giving it: `set`, null the style's own - all of one `gesture` one step - and `back`, taking back what `gesture` gave. */
export type BondWidthMenu = BondWidthNow & { set: (pt: number | null, gesture?: string) => void; back: (gesture: string) => void };

/** A name for what is typed next, up to where it is kept: one step to undo. */
const typing = () => `typed-${performance.now()}`;

/**
 * The width of a bond's line, typed in points under *Regular* (docs/EDITOR-2D.md, *Weight*), the width it has standing in it: seen on the
 * drawing as it is typed, kept with Return - the row shuts, saying it - or by leaving the field; Escape puts back what was there. Emptied, it
 * is the style's own width, shown dimmed. Bonds of unlike widths show it empty, as Mixed, and a number typed goes to all of them.
 */
export default function WidthField({ width, shut }: { width: BondWidthMenu; shut: () => void }) {
  const row = useRef<HTMLDivElement>(null);
  // (the width kept, which what is typed goes back to - none where they are unlike, or have the style's as the field was emptied)
  const [kept, setKept] = useState(width.now ?? NaN);
  const gesture = useRef(typing());
  const pt = (n: number) => (Number.isFinite(n) ? n : null);
  const range = { min: BOND_WIDTH_PT.least, max: width.most, unsettable: true };
  // (taken as the row opens, the width in it selected: typed over)
  useEffect(() => row.current?.querySelector("input")?.select(), []);
  return (
    <div
      ref={row}
      className="h-9 pl-6 pr-3 flex items-center gap-1.5 text-xs text-gh-gray"
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        if (!numberField({ text: (e.target as HTMLInputElement).value, value: kept, refused: false }, { kind: "commit" }, range).refused) shut();
      }}
    >
      <span>Width</span>
      <NumberField
        label="Width in points"
        value={kept}
        {...range}
        step={0.05}
        placeholder={width.now == null ? "Mixed" : String(width.regular)}
        autoFocus
        onTyping={(n) => (Object.is(n, kept) ? width.back(gesture.current) : width.set(pt(n), gesture.current))}
        onChange={(n) => {
          width.set(pt(n), gesture.current);
          setKept(n);
          gesture.current = typing();
        }}
        className="ml-auto w-16 text-xs"
      />
      <span>pt</span>
    </div>
  );
}
