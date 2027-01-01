/**
 * A reaction step drawn for a test, with its atom map kept on its arrow as *Atom map* keeps one (chem/atomMap): each structure as the
 * layout engine draws its SMILES (lib/layout/testdata/fromSmiles), its atoms and bonds numbered from its own first id, set beside the
 * others along one level arrow; the map pairing each atom after the arrow with the atom before it that its SMILES writes in the same
 * place - so a step written with the atoms it keeps first, in one order, maps them one to one. Made by hand, as no plugin is at hand.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";
import { layout2D, type LayoutInput } from "../../../../../lib/layout/engine";
import { fromSmiles } from "../../../../../lib/layout/testdata/fromSmiles";
import type { Arrow, ArrowAtomMap, Bond, Model } from "../../store/types";
import { signatureOf } from "../../utils/drawnLink";

const k = NOMINAL_BOND_LENGTH;

/** `input` drawn as the engine draws it, at the style's bond length, about (`cx`, `cy`): its atoms numbered from `from`, then its bonds, then each H it draws and its bond. */
export function drawnAt(input: LayoutInput, from: number, cx: number, cy: number): Model {
  const out = layout2D(input);
  const n = input.atoms.length;
  const [mx, my] = [out.x.slice(0, n).reduce((s, x) => s + x, 0) / n, out.y.slice(0, n).reduce((s, y) => s + y, 0) / n];
  const at = (x: number, y: number) => ({ x: cx + (x - mx) * k, y: cy + (y - my) * k });
  const atoms: Model["atoms"] = input.atoms.map((a, i) => ({ id: from + i, ...at(out.x[i], out.y[i]), r: 0.9, el: a.el }));
  const bonds: Bond[] = input.bonds.map((b, i) => ({ id: from + n + i, a: from + b.a, b: from + b.b, order: b.order as 1 | 2 | 3 }));
  const hOf = new Map<number, number>();
  let next = from + n + input.bonds.length;
  for (const h of out.hydrogens) {
    const id = next++;
    atoms.push({ id, ...at(h.at.x, h.at.y), r: 0.9, el: "H" });
    bonds.push({ id: next++, a: from + h.on, b: id, order: 1 });
    hOf.set(h.on, id);
  }
  for (const w of out.wedges) {
    const to = w.to === -1 ? hOf.get(w.from)! : from + w.to;
    const i = bonds.findIndex((b) => (b.a === from + w.from && b.b === to) || (b.a === to && b.b === from + w.from));
    bonds[i] = { ...bonds[i], stereo: w.stereo, narrow: from + w.from };
  }
  return { atoms, bonds };
}

/** Each structure's heavy atoms, by id, in its SMILES's order. */
export const heavyIds = (m: Model, from: number, n: number) => m.atoms.filter((a) => a.id >= from && a.id < from + n && a.el !== "H").map((a) => a.id);

/**
 * An atom map of a step kept as *Atom map* keeps one: `before`'s and `after`'s atoms (by id, in order), each after paired with the
 * one before that `pairs` gives it (after to before; none, unmapped) - complete where every atom of both is paired.
 */
export function heldMap(model: Model, before: readonly number[], after: readonly number[], pairs: ReadonlyMap<number, number>): ArrowAtomMap {
  const atomOf = (id: number) => {
    const a = model.atoms.find((x) => x.id === id)!;
    return { el: a.el, x: a.x, y: a.y, z: 0 };
  };
  const maps = [after.map((id) => (pairs.has(id) ? before.indexOf(pairs.get(id)!) : -1))];
  return {
    drawnAs: signatureOf(model, [...before, ...after]),
    reactant: { atoms: before.map(atomOf), bonds: [], drawnFrom: [...before] },
    product: { atoms: after.map(atomOf), bonds: [], drawnFrom: [...after] },
    maps,
    complete: maps[0].every((i) => i >= 0) && before.length === after.length,
    chosen: 0,
    shown: false,
  };
}

/** A level arrow pointing right, its tail at `x0` and its point at `x1`, at height `y`. */
export const levelArrow = (id: number, x0: number, x1: number, y: number): Arrow => ({ id, x: (x0 + x1) / 2, y, angle: 0, length: x1 - x0 });

/**
 * A scheme of steps, each SMILES after the first the product of the one before: drawn in a row, `apart` bonds between each two - six, by
 * default: none read beside another across an arrow - and a level arrow between them, a bond short of each; each step's map pairing the
 * first `shared[i]` atoms its two SMILES write (their atoms written in the same order up to there), the rest unmapped. The structures'
 * atoms numbered from 1, 101, 201 and so on; the arrows 9001, 9002 and so on.
 */
export function schemeOf(smiles: readonly string[], shared: readonly number[], apart = 6): { model: Model; arrows: Arrow[]; ids: number[][] } {
  const inputs = smiles.map((s) => fromSmiles(s));
  const gap = apart * k;
  let x = 0;
  const drawn: Model[] = [];
  const spans: { x0: number; x1: number }[] = [];
  for (const [i, input] of inputs.entries()) {
    const m0 = drawnAt(input, 1 + 100 * i, 0, 0);
    const [lo, hi] = [Math.min(...m0.atoms.map((a) => a.x)), Math.max(...m0.atoms.map((a) => a.x))];
    const m = { ...m0, atoms: m0.atoms.map((a) => ({ ...a, x: a.x - lo + x })) };
    drawn.push(m);
    spans.push({ x0: x, x1: x + hi - lo });
    x += hi - lo + gap;
  }
  const model: Model = { atoms: drawn.flatMap((m) => m.atoms), bonds: drawn.flatMap((m) => m.bonds) };
  const ids = inputs.map((input, i) => heavyIds(model, 1 + 100 * i, input.atoms.length));
  const arrows = inputs.slice(1).map((_, i) => {
    const arrow = levelArrow(9001 + i, spans[i].x1 + k, spans[i + 1].x0 - k, 0);
    const pairs = new Map(ids[i + 1].slice(0, shared[i]).map((id, j) => [id, ids[i][j]] as const));
    return { ...arrow, atomMap: heldMap(model, ids[i], ids[i + 1], pairs) };
  });
  return { model, arrows, ids };
}
