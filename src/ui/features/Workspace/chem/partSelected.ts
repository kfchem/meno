/** What part of a structure a selection takes, for a Clean-up of that part alone (chem/cleanUp). */
import type { Model, Sel } from "../store/types";
import { drawingOf, readAs } from "./drawing";
import { configurationDrawn, hydrogensFolded } from "./hydrogensFolded";
import { readStereoOnce } from "../../../../lib/layout/drawnOnce";
import { fragmentsHolding, neighboursIn } from "./pieces";
import { partOf } from "./structuresIn";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import { factsOf } from "../../../../lib/chem/perception/facts";

/**
 * Whether `structure` (ids) is taken whole with its atoms `left` out: none, or only H's drawn at its stereocentres, which the layout
 * counts with their centres and draws where a wedge needs them (./hydrogensFolded).
 */
function wholeWithout(model: Model, structure: ReadonlySet<number>, left: readonly number[]): boolean {
  if (!left.length) return true;
  const out = new Set(left);
  if (!model.atoms.every((a) => !out.has(a.id) || readAs(a) === "H")) return false;
  const part = partOf(model, new Set(structure));
  const drawing = drawingOf(part);
  const { tetra } = configurationDrawn(part, drawing, readStereoOnce(drawing.atoms, drawing.bonds));
  const own = new Set([...hydrogensFolded(part, drawing, tetra).keys()].map((h) => part.atoms[h].id));
  return left.every((id) => own.has(id));
}

/**
 * The atoms of `structure` (ids) the selection makes a part of (docs/LAYOUT-2D.md, *A part between fixed neighbours*): its selected
 * atoms and the two ends of each selected bond, widened to whole ring systems - or null where the structure is cleaned whole: where
 * one atom or one bond of it is selected (a bond alone, or with its two ends, is one), none, or where the part widened takes in all of it -
 * all but the H's drawn at its stereocentres (`wholeWithout`). The rings are the core's (lib/chem/perception/facts), of the structure's own bonds.
 */
export function partSelected(model: Model, structure: ReadonlySet<number>, atoms: Iterable<number>, bonds: Iterable<number>): number[] | null {
  const own = model.bonds.filter((b) => structure.has(b.a) && structure.has(b.b));
  const byId = new Map(own.map((b) => [b.id, b]));
  const chosenBonds = [...new Set(bonds)].flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const ends = new Set(chosenBonds.flatMap((b) => [b.a, b.b]));
  const lone = [...new Set(atoms)].filter((id) => structure.has(id) && !ends.has(id));
  if (chosenBonds.length + lone.length < 2) return null;
  const ids = [...structure];
  const index = new Map(ids.map((id, i) => [id, i]));
  const el = new Map(model.atoms.map((a) => [a.id, readAs(a)]));
  const graph = { atoms: ids.map((id) => ({ el: el.get(id) ?? "C" })), bonds: own.filter(ofTheStructure).map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order })) };
  const facts = factsOf(graph);
  const part = new Set([...ends, ...lone].map((id) => index.get(id)!));
  for (let grew = true; grew; ) {
    grew = false;
    graph.bonds.forEach((b, k) => {
      if (part.has(b.a) === part.has(b.b) || !facts.inRing[k]) return;
      const system = facts.ringSystems.find((sys) => sys.atoms.includes(b.a))!;
      for (const a of system.atoms) part.add(a);
      grew = true;
    });
  }
  if (wholeWithout(model, structure, ids.filter((_, i) => !part.has(i)))) return null;
  return [...part].map((i) => ids[i]).sort((p, q) => p - q);
}

/**
 * What Clean-up, having made `before` into `after`, adds to the selection `sel`, of the structures selected whole (`wholeWithout`): each
 * atom new to the drawing - an H drawn to carry a wedge, an atom of a label drawn out, a haptic bond's star - that is joined, itself or
 * through other new ones, to their selected atoms alone, and each new bond between two of them. So what was selected whole is so still,
 * and what is done next is done to all of it. Where a part of a structure is selected, those atoms are what was picked, and they stay
 * the ones selected, whatever is drawn on them: the next key is for them alone.
 *
 * Of a structure whose bonds are not all selected - its atoms picked one by one, no bond with them - the new atoms alone, no new bond:
 * a bond's right-click menu acts on every bond selected, and a wedge chosen there for one new C-H would be drawn on all of them.
 */
export function selectionAdded(before: Model, sel: Pick<Sel, "atoms" | "bonds">, after: Model): Sel {
  const was = new Set(before.atoms.map((a) => a.id));
  const fresh = after.atoms.filter((a) => !was.has(a.id)).map((a) => a.id);
  const [atoms, bonds] = [new Set<number>(), new Set<number>()];
  if (!sel.atoms.size) return { atoms, bonds };
  // (the atoms of the structures selected whole; and of those, the atoms of the ones whose bonds are selected with them - one atom by
  //  itself has none, and is so where no bond between two selected atoms is left out anywhere)
  const [growing, bonded] = [new Set<number>(), new Set<number>()];
  const left = before.bonds.filter((b) => sel.atoms.has(b.a) && sel.atoms.has(b.b) && !sel.bonds.has(b.id));
  for (const ids of fragmentsHolding(before, sel.atoms, false)) {
    if (!wholeWithout(before, ids, [...ids].filter((id) => !sel.atoms.has(id)))) continue;
    const withBonds = !(ids.size > 1 ? left.some((b) => ids.has(b.a)) : left.length);
    for (const id of ids) {
      if (!sel.atoms.has(id)) continue;
      growing.add(id);
      if (withBonds) bonded.add(id);
    }
  }
  const next = neighboursIn(after, false);
  const done = new Set<number>();
  for (const id of fresh) {
    if (done.has(id)) continue;
    // (the new atoms joined to one another, and the atoms that were there they are joined to)
    const [group, on] = [new Set([id]), new Set<number>()];
    for (const u of group) for (const v of next.get(u) ?? []) (was.has(v) ? on : group).add(v);
    for (const u of group) done.add(u);
    if (!on.size || ![...on].every((v) => growing.has(v))) continue;
    for (const u of group) atoms.add(u);
    if ([...on].every((v) => bonded.has(v))) for (const u of group) bonded.add(u);
  }
  const had = new Set(before.bonds.map((b) => b.id));
  for (const b of after.bonds) if (!had.has(b.id) && bonded.has(b.a) && bonded.has(b.b)) bonds.add(b.id);
  return { atoms, bonds };
}
