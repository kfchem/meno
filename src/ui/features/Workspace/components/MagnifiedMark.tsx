import { useEffect, useRef, useState } from "react";
import { heardAt } from "../../../page";
import { ChoiceOptions, ChoicesEasing } from "../MenuChoice";
import { magnifyChoice } from "../menuChoices";
import { draggedMagnification, magnificationText } from "../utils/magnified";
import { useHost } from "../../../../lib/page/host";

/** How far a press moves along the mark before it is a drag, in pixels. */
const DRAG_PX = 3;

/**
 * The mark of an object shown magnified (docs/WORKSPACE.md, *Magnified
 * display*): how large it is shown - "150 %" - beside it while it is
 * hovered or selected. A press eases open the magnifications under it, as
 * a choice of one of several does everywhere (../MenuChoice) - 100 % among
 * them, the one shown now in the accent colour - and one picked eases them
 * shut; a drag along it sets the magnification freely, doubling every so
 * far to the right, halving to the left - one step to undo when let go.
 */
export default function MagnifiedMark({ k, onSet, onActive }: { k: number; onSet: (k: number, gesture?: string) => void; onActive?: (active: boolean) => void }) {
  const host = useHost();
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  // (in use - open, dragged, or under the pointer: it stays while the object is not hovered)
  const active = open || dragging != null || over;
  useEffect(() => onActive?.(active), [active, onActive]);
  const pressed = useRef<{ x: number; from: number; moved: boolean; gesture: string; id: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // (open: a press elsewhere, or Escape, closes it)
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(heardAt(e) as Node)) setOpen(false);
    };
    // (taken: nothing behind it - the column - answers it too)
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
    };
    window.addEventListener("pointerdown", away, true);
    host.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      host.removeEventListener("keydown", key);
    };
  }, [open, host]);

  return (
    <div
      ref={root}
      className="relative pointer-events-auto select-none"
      onContextMenu={(e) => e.preventDefault()}
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
    >
      <button
        aria-label={`Shown at ${magnificationText(dragging ?? k)}`}
        title="Magnification: press for the choices, drag sideways to set it"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          pressed.current = { x: e.clientX, from: k, moved: false, gesture: `mark-${e.timeStamp}`, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          const p = pressed.current;
          if (!p || e.pointerId !== p.id) return;
          const dx = e.clientX - p.x;
          if (!p.moved && Math.abs(dx) < DRAG_PX) return;
          p.moved = true;
          const to = draggedMagnification(p.from, dx);
          setDragging(to);
          onSet(to, p.gesture);
        }}
        onPointerUp={(e) => {
          const p = pressed.current;
          pressed.current = null;
          if (!p || e.pointerId !== p.id) return;
          setDragging(null);
          if (!p.moved) setOpen((o) => !o);
        }}
        onPointerCancel={() => {
          pressed.current = null;
          setDragging(null);
        }}
        className="meno-page-chip rounded-full border border-gh-line bg-white/90 px-1.5 text-[11px] leading-[18px] text-gh-gray tabular-nums whitespace-nowrap shadow-sm cursor-ew-resize hover:text-gh-black"
      >
        {magnificationText(dragging ?? k)}
      </button>
      <MagnificationChoices k={k} open={open} shut={() => setOpen(false)} onSet={(to) => onSet(to)} />
    </div>
  );
}

/**
 * The magnifications offered, easing open under the mark and shut (../MenuChoice `ChoicesEasing`): 100 % among them, the one
 * shown now (`k`) in the accent colour; one picked shuts them and is given.
 */
export function MagnificationChoices({ k, open, shut, onSet }: { k: number; open: boolean; shut: () => void; onSet: (k: number) => void }) {
  return (
    <ChoicesEasing
      open={open}
      name="Magnification"
      className="absolute left-0 top-full mt-1 z-10 min-w-[6rem] rounded-md border border-gh-line bg-white shadow-lg text-sm text-gh-black tabular-nums"
    >
      <div className="py-1">
        <ChoiceOptions options={magnifyChoice({ now: k, set: onSet }).options} shut={shut} inset={false} />
      </div>
    </ChoicesEasing>
  );
}
