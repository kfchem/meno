/**
 * Two drawings of a piece told to be one: as they stand, or but for the names of like atoms - a metal's two dppe set round it one way or
 * the other, where each lies where the other lay. Everything a drawing is measured by is the same of the two, so that what sets the one
 * right need not be done again for the other (engine.ts, where a metal's ways round are chosen among).
 */
import type { Molecule } from "./perceive";
import type { Point } from "./geometry";
import { atomClasses } from "./ranks";

/** What a drawing of a piece is told by besides its atoms' places: `depths(a)`, how near atom `a` is drawn, and `held(a)`, how it is held. */
type Drawn = { mol: Molecule; piece: readonly number[]; pos: ReadonlyMap<number, Point>; depths: (a: number) => readonly (number | null | undefined)[]; held: (a: number) => string };

/**
 * A drawing of a piece, or of a part of one, as one text, the same for the same drawing. With `like`, atoms of one class (ranks.ts) are not told apart: each
 * atom is what it is and where it lies (to a millionth of a bond), and the bonds, the rings and the configurations are those between the
 * places, so that two drawings with one text are one drawing with like atoms named the other way round. Null where that says too little:
 * where two like atoms lie on one place, and which is which is not to be told; and where the atoms lie round their middle alike every way
 * (`alikeRound`), and the measure's long axis is what the rounding of a sum, taken in the atoms' order, makes it.
 */
export function drawingText({ mol, piece, pos, depths, held }: Drawn, like: boolean): string | null {
  const classes = like ? atomClasses(mol) : null;
  const where = (v: number) => (like ? Math.round(v * 1e6) : v);
  const named = piece.map((a) => {
    const p = pos.get(a)!;
    return { a, text: `${classes ? classes[a] : a}:${where(p.x)}:${where(p.y)}:${depths(a).map((z) => (z == null ? "" : where(z)))}:${held(a)}` };
  });
  named.sort((p, q) => (p.text < q.text ? -1 : p.text > q.text ? 1 : 0));
  if (named.some((v, i) => i > 0 && v.text === named[i - 1].text) || (like && alikeRound(piece.map((a) => pos.get(a)!)))) return null;
  const texts = named.map((v) => v.text).join(" ");
  // (each atom drawn by its number: its bonds, rings and configurations go with it)
  if (!like) return texts;
  const id = new Map(named.map((v, i) => [v.a, i]));
  // (an atom not among those of `piece`, by its class, after them all)
  const placed = (a: number) => id.get(a) ?? named.length + atomClasses(mol)[a];
  const pair = (a: number, b: number) => [id.get(a)!, id.get(b)!].sort((p, q) => p - q).join("-");
  const here = mol.bonds.filter((b) => id.has(b.a) && id.has(b.b));
  const bonds = here.map((b) => `${pair(b.a, b.b)}=${b.order}`).sort();
  const cis = here.flatMap((b) => {
    if (!b.stereo) return [];
    const ends = [b.a, b.b].map((v, k) => `${id.get(v)!}/${placed(b.stereo!.refs[k])}`).sort();
    return [`${ends.join("=")}:${b.stereo.cis}`];
  }).sort();
  const rings = mol.rings
    .filter((r) => r.every((a) => id.has(a)))
    .map((r) => r.map((a, i) => pair(a, r[(i + 1) % r.length])).sort().join("."))
    .sort();
  const centres = named.flatMap(({ a }, i) => {
    const t = mol.tetra.get(a);
    if (!t) return [];
    // (its configuration as seen with its neighbours in the order of their places: turned by each two set the other way round)
    const order = t.neighbours.map((b) => (b < 0 ? -1 : placed(b)));
    let turned = Math.sign(t.volume);
    for (let k = 0; k < order.length; k++) for (let j = k + 1; j < order.length; j++) if (order[k] > order[j]) turned = -turned;
    return [`${i}:${turned}`];
  });
  return [texts, bonds.join(" "), cis.join(" "), rings.join(" "), centres.join(" ")].join("|");
}

/** Whether points lie round their middle alike every way, with no long axis - three like chelates' round their metal. */
function alikeRound(at: readonly Point[]): boolean {
  const cx = at.reduce((sum, p) => sum + p.x, 0) / at.length;
  const cy = at.reduce((sum, p) => sum + p.y, 0) / at.length;
  let [xx, yy, xy] = [0, 0, 0];
  for (const p of at) {
    xx += (p.x - cx) * (p.x - cx);
    yy += (p.y - cy) * (p.y - cy);
    xy += (p.x - cx) * (p.y - cy);
  }
  return Math.max(Math.abs(xx - yy), 2 * Math.abs(xy)) <= 1e-6 * (xx + yy);
}
