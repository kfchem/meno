/**
 * A measurement's value as a molecule in 3D has placed it this frame
 * (Molecule3DView): on the screen's way round - y down, in pixels from the
 * canvas's corner - its middle `at` and half its chip's size `half`; what
 * it says, how opaque it is, and whether it is lit (pointed at, or being
 * typed). A value being typed is in its own field (`field`), over
 * the canvas: moved where it is put, not drawn here.
 */
export type ValueSeen = {
  key: string;
  molecule: number;
  measure: number;
  at: { x: number; y: number };
  half: { x: number; y: number };
  text: string;
  opacity: number;
  lit: boolean;
  field?: HTMLElement | null;
};

/** Where the molecules tell the canvas's values where they are put (`report`), each from its own `slot`, and let them go (`drop`); and all they told (`all`). */
export type ValuesBoard = { report(slot: object, values: readonly ValueSeen[]): void; drop(slot: object): void; all(): ValueSeen[] };

/** A value drawn, as the pointer finds it: whose, and its box on the screen as it was drawn (y down, from the canvas's corner). */
export type ValueDrawn = { molecule: number; measure: number; x0: number; y0: number; x1: number; y1: number; opacity: number };

/** A board of values (`ValuesBoard`) and what each slot last told it. */
function valuesBoard(): ValuesBoard {
  const told = new Map<object, readonly ValueSeen[]>();
  return {
    report: (slot, values) => void (values.length ? told.set(slot, values) : told.delete(slot)),
    drop: (slot) => void told.delete(slot),
    all: () => [...told.values()].flat(),
  };
}

/** Each canvas's board: its molecules' values, drawn together (ValueChips3D). */
const boards = new WeakMap<HTMLCanvasElement, ValuesBoard>();

/** The board of the canvas `canvas`, its molecules tell their values to. */
export function valuesBoardOf(canvas: HTMLCanvasElement): ValuesBoard {
  let b = boards.get(canvas);
  if (!b) boards.set(canvas, (b = valuesBoard()));
  return b;
}
