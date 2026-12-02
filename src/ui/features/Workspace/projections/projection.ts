/**
 * Whether a structure holds a projection (docs/EDITOR-2D.md, *Projections*): what Clean-up keeps as drawn, *Draw flat* lays out flat, and
 * 3D takes the configuration of, never the conformation.
 */
import { recognisedSaid } from "../../../../lib/chem/perception/projection/depth";
import { drawingOf } from "../chem/drawing";
import type { Model } from "../store/types";
import { newmansIn } from "./newman";
import { projectionsIn } from "./rings";
import { knownChair } from "../../../../lib/chem/perception/chairChoice";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { identityInputOf } from "../chem/identityOf";
import { chairSide } from "./chair";

/** What was asked of each drawing, by its atoms: a menu asks it at every turn while it is open, and the drawing is a new one when changed. */
const asked = new WeakMap<Model, Map<string, boolean>>();

/**
 * Whether the structure of the atoms `ids` holds a projection: a chair or a Haworth ring the Projections tool put down (./rings `projectionsIn`), a
 * Newman pair (./newman `newmansIn`), or a ring system Meno reads as drawn
 * in perspective - a chair or a Haworth ring drawn by hand, read from the ring as drawn, or taken for one whose near and far are not marked
 * (lib/chem/perception/projection/depth `recognisedSaid`), as Clean-up keeps it where it is. A cage or a bridged system drawn by hand is
 * not asked after: fitting it to the engine's views of it takes up to a second, too long for a menu (found in review). Each drawing is
 * asked once.
 */
export function isProjection(model: Model, ids: ReadonlySet<number>): boolean {
  const key = [...ids].sort((a, b) => a - b).join(",");
  let byIds = asked.get(model);
  if (!byIds) asked.set(model, (byIds = new Map()));
  const was = byIds.get(key);
  if (was != null) return was;
  const is = projectionIn(model, ids);
  byIds.set(key, is);
  return is;
}

function projectionIn(model: Model, ids: ReadonlySet<number>): boolean {
  // (a chair or a Haworth ring of the tool's, or a Newman pair: ./newman `newmansIn`)
  if (projectionsIn(model, ids).length > 0 || newmansIn(model, ids).length > 0) return true;
  const part: Model = { ...model, atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) };
  if (!part.bonds.length) return false;
  const { atoms, bonds } = drawingOf(part);
  return recognisedSaid(atoms, bonds).size > 0;
}

/**
 * The atoms of the structure of the atoms `ids` whose stored depth no longer holds a projection, by id: the ring atoms, carrying a depth, of
 * each sugar unit (lib/chem/perception/sugars) whose ring is no chair and no Haworth ring of the tool's as it lies (./rings `projectionsIn`) -
 * an atom of it moved off its place. Such a ring states no projection the chemist chose any more: Clean-up draws the unit as the layout
 * draws that sugar. The depth still states the configuration, which is read from it as before. Empty where there is none.
 */
export function sugarDepthLost(model: Model, ids: ReadonlySet<number>): Set<number> {
  const part: Model = { ...model, atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) };
  if (!part.atoms.some((a) => a.z != null)) return new Set();
  // (the structure as the drawing states it, by atom index, as `onlyStandardSugarChairs` reads it)
  const { input } = identityInputOf(part);
  const found = projectionsIn(model, ids).map((p) => new Set(p.ring));
  const lost = new Set<number>();
  for (const unit of factsOf(input).sugars.units) {
    const ring = unit.atoms.map((i) => part.atoms[i]);
    if (ring.some((a) => !a) || !ring.some((a) => a.z != null) || found.some((p) => ring.every((a) => p.has(a.id)))) continue;
    for (const a of ring) if (a.z != null) lost.add(a.id);
  }
  return lost;
}

/**
 * Whether the projections of the structure of the atoms `ids` are all sugar units drawn in the chair Meno draws them in (lib/chem/perception/
 * chairChoice `knownChair`): Meno's standard drawing of them, which states no conformation the chemist chose - 3D says nothing of one.
 * False where there is none, or another (a unit in its other chair, a chair of any other ring, a Haworth ring, a Newman pair).
 */
export function onlyStandardSugarChairs(model: Model, ids: ReadonlySet<number>): boolean {
  const found = projectionsIn(model, ids);
  if (!found.length || found.some((p) => p.kind !== "chair") || newmansIn(model, ids).length) return false;
  const part: Model = { ...model, atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) };
  // (the structure as the drawing states it, its configuration read as identity reads it, by atom index)
  const { input } = identityInputOf(part);
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const sugars = factsOf(input).sugars;
  const standard = found.every((p) => {
    const k = sugars.unitAt.get(index.get(p.ring[0])!);
    const unit = k == null ? undefined : sugars.units[k];
    if (!unit || !p.ring.every((id) => unit.atoms.includes(index.get(id)!))) return false;
    const known = knownChair(input, unit);
    if (!known) return false;
    const byIndex = new Map(p.ring.map((id) => [index.get(id)!, p.index.get(id)!]));
    return chairSide(p.drawing, unit.atoms.map((a) => byIndex.get(a)!)) === known.way.side;
  });
  if (!standard) return false;
  // (and nothing else of it read as drawn in perspective)
  const inChairs = new Set(found.flatMap((p) => p.ring.map((id) => index.get(id)!)));
  const { atoms, bonds } = drawingOf(part);
  return [...recognisedSaid(atoms, bonds).keys()].every((i) => inChairs.has(i));
}
