/**
 * How the layout engine draws a drawing's bridged systems and cages in perspective (./cage), for the core's reading of rings drawn in
 * perspective (lib/chem/perception/projection/depth): which of the drawing's ring systems is a cage, and the views Meno draws it in -
 * its best, the same from the other side, those tied with it, and the next few. The reading is the core's; these views are the engine's.
 */
import type { CageViewsOf, ViewPoint } from "../chem/perception/projection/depth";
import { everyCageView, type projectCage, type CageView } from "./cage";
import { CAGE_MOST_ATOMS, isCage } from "../chem/perception/cages";
import { perceive, type Molecule } from "./perceive";
import { ofTheStructure } from "../chem/perception/graph";
import { factsOf } from "../chem/perception/facts";

/** A structure of a drawing as the engine is given it here, its atoms in their order in the drawing, each by its number in the structure (`at`). */
type Structure = { at: ReadonlyMap<number, number>; given: { atoms: { el: string; hs: number }[]; bonds: { a: number; b: number; order: number }[] }; mol: Molecule };

/**
 * The engine's views of a drawing's ring systems, for `withRecognisedDepth` and `recognisedSaid` (lib/chem/perception/projection/depth).
 * Each structure of the drawing is asked of the engine on its own: a cage's views are found in the order of all it is given, so that
 * beside another structure one would be fitted to other views than it is alone.
 */
export const cageViews: CageViewsOf = (atoms, drawn) => {
  // (the structure a system is in found and perceived once - and only where a system is asked of that could be a cage: a flake of many fused
  //  rings never)
  let all: Structure["given"] | null = null;
  const made = new Map<readonly number[], Structure>();
  const structureOf = (atom: number): Structure => {
    const { atoms: every, bonds: joins } = (all ??= {
      atoms: atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs })),
      bonds: drawn.filter(ofTheStructure).map(({ a, b, order }) => ({ a, b, order })),
    });
    const piece = factsOf(all).pieces.find((p) => p.includes(atom))!;
    const had = made.get(piece);
    if (had) return had;
    const ids = [...piece].sort((p, q) => p - q);
    const at = new Map(ids.map((i, k) => [i, k]));
    const given = { atoms: ids.map((i) => every[i]), bonds: joins.flatMap(({ a, b, order }) => (at.has(a) ? [{ a: at.get(a)!, b: at.get(b)!, order }] : [])) };
    const own: Structure = { at, given, mol: perceive(given) };
    made.set(piece, own);
    return own;
  };
  return (system) => {
    // (no cage is larger than a cage is - the core's answer, `isCage` - and a bridged system so large has no views of its own)
    if (system.length > CAGE_MOST_ATOMS) return { cage: false, views: () => [] };
    // (the engine's ring system holding these atoms - its own ring set; it may hold more, a metal's star atoms round a ring bound to it)
    const { at, given, mol } = structureOf(system[0]);
    const inside = system.map((i) => at.get(i)!);
    const sys = mol.systems.find((s) => inside.every((i) => s.atoms.includes(i)));
    if (!sys) return { cage: false, views: () => [] };
    return { cage: isCage(mol, sys), views: () => keptViews(given, inside, () => viewsOf(mol, sys, inside)) };
  };
};

/**
 * The views found so far, by what they are found from: the structure as the engine is given it here - each atom's element and H count,
 * each bond of the structure with its order, a hydrogen bond left out - and the system's atoms in the order asked, the order of the places
 * in each view. Nothing else goes into them: the engine is given no place, depth, wedge, bold bond or charge of the drawing (`cageViews`),
 * and its solid and its views are worked out from the structure alone, so two drawings with one key have the same views. The views are
 * handed out as they are kept, never to be changed. The oldest let go first.
 */
const kept = new Map<string, ViewPoint[][]>();

/** How many systems' views are kept (`kept`). */
const KEPT_VIEWS = 64;

function keptViews(given: Structure["given"], system: readonly number[], find: () => ViewPoint[][]): ViewPoint[][] {
  const key = `${given.atoms.map((a) => `${a.el}:${a.hs}`).join(" ")}|${given.bonds.map((b) => `${b.a}-${b.b}:${b.order}`).join(",")}|${system.join(",")}`;
  let views = kept.get(key);
  if (!views) {
    views = find();
    views.forEach((view) => view.forEach((p) => Object.freeze(p)));
    kept.set(key, views);
    if (kept.size > KEPT_VIEWS) kept.delete(kept.keys().next().value!);
  }
  return views;
}

/** The ways Meno draws a bridged system or a cage in perspective: each view its atoms' places and depths, in the order `order` gives them. */
function viewsOf(mol: Parameters<typeof projectCage>[0], sys: Parameters<typeof projectCage>[1], order: readonly number[]): ViewPoint[][] {
  const views: Omit<CageView, "other">[] = [];
  const add = (v: CageView | null) => {
    if (!v) return;
    views.push(v);
    if (v.other) views.push(v.other);
  };
  // (its best four of one hand, then every view tied with the best: from one search - cage.ts `everyCageView`)
  const { ranked, tied } = everyCageView(mol, sys);
  for (const v of ranked) add(v);
  for (const v of tied) add(v);
  return views.filter((v) => order.every((i) => v.pos.has(i) && v.depth.has(i))).map((v) => order.map((i) => ({ ...v.pos.get(i)!, z: v.depth.get(i)! })));
}
