/**
 * Where the chips of superposed structures stand (docs/WORKSPACE.md, *Superposition*): under the lowest of them - or, where a drawing lies
 * there, right of them, left of them or over them, whichever is first clear of the drawings. One rule for the chips drawn
 * (components/SuperposedChip3D) and the room they take (workflow/selectionSet `chipsRoom`). Pure: no store, no style.
 */
import { segmentMeetsBox } from "../../../../lib/chem/layout2d";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { BETWEEN, CHIP, CHIP_ROW } from "../workflow/look";

type Box = { x0: number; y0: number; x1: number; y1: number };
type Drawing = { atoms: readonly { id: number; x: number; y: number }[]; bonds: readonly { a: number; b: number }[] };

/** How near a chip may come to a drawing's lines and corners. */
const CLEAR = NOMINAL_BOND_LENGTH / 4;

/** Whether a drawing has an atom, a bond or a label's letters (`labels`, how far each reaches) in a box, or close beside it. */
export function drawnIn(model: Drawing, labels: Iterable<Box> = []): (b: Box) => boolean {
  const reach = [...labels];
  let ends: Map<number, { x: number; y: number }> | null = null;
  return (box) => {
    const [x0, x1, y0, y1] = [box.x0 - CLEAR, box.x1 + CLEAR, box.y0 - CLEAR, box.y1 + CLEAR];
    if (model.atoms.some((a) => a.x >= x0 && a.x <= x1 && a.y >= y0 && a.y <= y1)) return true;
    if (reach.some((l) => l.x0 <= x1 && l.x1 >= x0 && l.y0 <= y1 && l.y1 >= y0)) return true;
    const at = (ends ??= new Map(model.atoms.map((a) => [a.id, a])));
    return model.bonds.some(({ a, b }) => {
      const [p, q] = [at.get(a), at.get(b)];
      return !!p && !!q && segmentMeetsBox(p, q, { minX: x0, maxX: x1, minY: y0, maxY: y1 });
    });
  };
}

/** The box chips `size` take, hung from `at`: the middle of their top. */
export const chipsBox = (at: { x: number; y: number }, size: { wide: number; high: number }): Box => ({ x0: at.x - size.wide / 2, x1: at.x + size.wide / 2, y0: at.y - size.high, y1: at.y });

/**
 * Where chips `size` hang - the middle of their top - by structures seen in the box `seen`, `x` the middle of the first: under them, else
 * right of them, left of them, over them, the first that `covers` no drawing; under them where each does.
 */
export function chipsPlace(seen: Box, x: number, size: { wide: number; high: number }, covers: (b: Box) => boolean): { x: number; y: number } {
  const beside = BETWEEN + size.wide / 2;
  const mid = (seen.y0 + seen.y1 + size.high) / 2;
  const under = { x, y: seen.y0 };
  // (a chip keeps a little room over it: as much is left under the lowest where they stand over the structures)
  const ways = [under, { x: seen.x1 + beside, y: mid }, { x: seen.x0 - beside, y: mid }, { x, y: seen.y1 + (CHIP - CHIP_ROW) + size.high }];
  return ways.find((at) => !covers(chipsBox(at, size))) ?? under;
}
