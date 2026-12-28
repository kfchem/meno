/**
 * A structure as version 0.1.37 read it and as this Meno reads it, where the two differ: for what a page of that version kept of values
 * worked out of it (utils/valuesReadAnew, workflow/flow `keysOfEarlierForm`; docs/FILE-IO.md, *Files saved by earlier builds*). That version
 * handed a step each structure with the hydrogens of a ligand bound face-on counted as if nothing held it - ferrocene as C10H12Fe -, read a
 * label by its name alone, kept a pair lent to a metal as a plain bond, and a cyclopentadienyl typed on a metal of group 1 or 2 by one
 * carbon. Its formula and charge are told first; else its bonds to a metal; else the label that is read otherwise. Pure.
 */
import { boundByName } from "../../../../lib/chem/ligands";
import { bindsRingNamed } from "../../../../lib/chem/perception/elements";
import { implicitHydrogens, valenceOrder } from "../../../../lib/chem/perception/hydrogens";
import { valenceOrders } from "../../../../lib/chem/perception/kekule";
import { etaBondedAtomByAtom, isMetal } from "../../../../lib/layout/perceive";
import { statedHydrogens } from "../../../../lib/layout/drawingOf";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { ReadAnew } from "../../../../lib/entry";
import { doubtsOf } from "../utils/labelMarks";
import type { Model } from "../store/types";
import { readAs, readIn, undrawnHydrogens } from "./drawing";
import { labelsDrawnOut } from "./identityOf";
import { formulaOfDrawn, formulaWritten, listSaid } from "./nameLookup";

/** Whether a drawing with these atoms can be read otherwise at all: it holds a metal, or a label. */
export const mayBeReadAnew = (atoms: readonly { el?: unknown }[]): boolean => atoms.some(({ el }) => typeof el === "string" && (!isElementSymbol(el) || isMetal(el)));

/**
 * How a structure, `now` as this Meno has its drawing and `then` as the file had it, is read otherwise now: null where it is not, nor
 * where neither says which it was.
 */
export function readAnew(now: Model, then: Model): ReadAnew | null {
  if (!mayBeReadAnew(now.atoms)) return null;
  const [is, was] = [formulaNow(now), formulaThen(then)];
  if (is && was && formulaWritten(is) !== formulaWritten(was)) return { now: `as ${formulaWritten(is)}`, then: formulaWritten(was) };
  return lentSince(now, then) ?? ringSince(now) ?? labelSince(now);
}

/** The formula Meno hands a step for `part`: null where an atom of it is no element's. */
function formulaNow(part: Model): ReturnType<typeof formulaOfDrawn> {
  const drawn = labelsDrawnOut(part);
  return formulaOfDrawn(middlesOff(drawn), undrawnHydrogens(drawn));
}

/** The formula version 0.1.37 handed a step for it: null, as now. */
function formulaThen(part: Model): ReturnType<typeof formulaOfDrawn> {
  const drawn = labelsDrawnOut(part, undefined, "each bond its own");
  return formulaOfDrawn(middlesOff(drawn), hydrogensThen(drawn));
}

/** `part` without the points its bonds to the middles of rings end at, which are no atoms. */
function middlesOff(part: Model): Model {
  const middles = new Set(part.bonds.filter((b) => b.attach === "all").flatMap((b) => [b.a, b.b]));
  const off = new Set(part.atoms.filter((a) => a.el === "*" && middles.has(a.id)).map((a) => a.id));
  return off.size ? { ...part, atoms: part.atoms.filter((a) => !off.has(a.id)), bonds: part.bonds.filter((b) => !off.has(b.a) && !off.has(b.b)) } : part;
}

/**
 * The H that version counted at each atom, by its id: a ring or a chain of three or more held by a line to each of its atoms, or by its
 * middle, as if nothing held it, and every other bond as it is drawn. One written out of a label (an id below 0) it gave as many as now.
 */
function hydrogensThen(part: Model): Map<number, number> {
  const now = undrawnHydrogens(part);
  const at = new Map(part.atoms.map((a, i) => [a.id, i]));
  const el = readIn(part);
  const lines = new Set(etaBondedAtomByAtom({ atoms: part.atoms.map((a) => ({ el: readAs(a) })), bonds: part.bonds.map((b) => ({ a: at.get(b.a)!, b: at.get(b.b)!, order: b.order })) }).flatMap((s) => s.bonds));
  const alone = { ...part, bonds: part.bonds.filter((_, k) => !lines.has(k)) };
  const stated = statedHydrogens(alone);
  const atoms = part.atoms.map((a) => ({ el: el(a), charge: a.charge ?? 0, radical: a.radical }));
  const bonds = alone.bonds.map((b) => ({ ...b, a: at.get(b.a)!, b: at.get(b.b)! }));
  const orders = valenceOrders(atoms, bonds);
  const [sum, toMetals] = [atoms.map(() => 0), atoms.map(() => 0)];
  bonds.forEach((b, k) => {
    for (const [end, other] of [[b.a, b.b], [b.b, b.a]]) {
      const taken = b.dative || b.coordination || b.hydrogen ? valenceOrder(b, atoms[end].el, end === b.b ? atoms[other].el : undefined) : orders[k] <= 3 ? orders[k] : 0;
      sum[end] += taken;
      if (isMetal(atoms[other].el)) toMetals[end] += taken;
    }
  });
  return new Map(part.atoms.map((a, i) => [a.id, a.id < 0 ? now.get(a.id)! : !isElementSymbol(atoms[i].el) ? 0 : (stated.get(a.id) ?? implicitHydrogens(atoms[i].el, Math.round(sum[i]), atoms[i].charge, atoms[i].radical, Math.round(toMetals[i])))]));
}

/** Pairs lent to a metal that the file had as plain bonds (lib/fileForms/pairsLentToMetals). */
function lentSince(now: Model, then: Model): ReadAnew | null {
  const plain = new Set(then.bonds.filter((b) => !b.coordination && !b.dative).map((b) => b.id));
  const ends = new Set(now.bonds.filter((b) => b.coordination && plain.has(b.id)).flatMap((b) => [b.a, b.b]));
  const metals = [...new Set(now.atoms.filter((a) => ends.has(a.id)).map((a) => readAs(a)).filter(isMetal))].sort();
  return metals.length ? { now: `with pairs lent to ${listSaid(metals)}`, then: `with plain bonds to ${listSaid(metals)}` } : null;
}

/** A cyclopentadienyl typed on a metal of group 1 or 2, which its ring is bound to: by one of its carbons in that version. */
function ringSince(now: Model): ReadAnew | null {
  const byId = new Map(now.atoms.map((a) => [a.id, a]));
  for (const { a, b } of now.bonds) {
    for (const [label, metal] of [[byId.get(a), byId.get(b)], [byId.get(b), byId.get(a)]]) {
      if (label && metal && !label.abbrev && /^(?:Cp|C5H5)$/.test(label.el) && bindsRingNamed.has(readAs(metal)) && boundByName(label.el, readAs(metal))) return { now: `with ${readAs(metal)} on the ring of ${label.el}`, then: "with it on one carbon" };
    }
  }
  return null;
}

/** A label read otherwise by its name (./labelsSince), which is marked so. */
function labelSince(now: Model): ReadAnew | null {
  const labels = [...new Set(now.atoms.filter((a) => doubtsOf(a).includes("read")).map((a) => a.el))];
  return labels.length ? { now: `with ${listSaid(labels)} as another group` } : null;
}
