/**
 * What a drawing holds, atom for atom: how many of each element and of each isotope, the H on them drawn or not, a label as the group
 * *Expand abbreviation* draws it out as. What a layout of a whole structure is held to (./cleanUp `drawnAfresh`): it moves atoms and
 * writes groups by name, and the compound stays the one it was - as its stereochemistry does (./engineLayout `relayoutFrom`).
 */
import { drawnAsSaid, labelRead, standingBeside } from "../../../../lib/chem/labelRead";
import { elementBeside } from "../../../../lib/chem/labelOnBonds";
import { chemistry, setAtLabel, takenByLine } from "../../../../lib/chem/molecule";
import { metal } from "../../../../lib/chem/perception/elements";
import type { DrawingModel } from "../../../../lib/layout/drawingOf";
import { isElementSymbol } from "../../../../lib/chem/elements";
import { coordinatesDrawnOut } from "./coordinatesDrawnOut";
import type { Model } from "../store/types";
import { readAs, undrawnHydrogens } from "../../../../lib/layout/drawingOf";

type Drawing = Pick<Model, "atoms" | "bonds">;

/** How many of each element and isotope `m` holds, by symbol, a mass number before it (2H, 13C); a label Meno has no group for as the label it is. */
export function atomsHeld(m: Drawing): Map<string, number> {
  const { drawing: out } = labelsAsAtoms(m);
  const undrawn = undrawnHydrogens(out);
  const held = new Map<string, number>();
  const add = (el: string, n: number) => n && held.set(el, (held.get(el) ?? 0) + n);
  for (const a of out.atoms) {
    if (a.el === "*") continue;
    add(`${a.isotope ?? ""}${readAs(a)}`, 1);
    add("H", undrawn.get(a.id) ?? 0);
  }
  return held;
}

/**
 * `m` with each label Meno has a group for as that group's atoms, on the label's bonds as they are once it is drawn out: read for its atoms
 * alone, none of them placed. `heads`: for each label so read, by its id, the atom there that carries its bonds (the O of an OEt);
 * `from`: for each atom so read out of a label, by its id, the label's atom's.
 */
export function labelsAsAtoms(m: DrawingModel): { drawing: DrawingModel; heads: ReadonlyMap<number, number>; from: ReadonlyMap<number, number> } {
  type Bond = DrawingModel["bonds"][number];
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const on = new Map<number, Bond[]>();
  for (const b of m.bonds) for (const id of [b.a, b.b]) on.set(id, [...(on.get(id) ?? []), b]);
  // (its atoms with their H as a drawing says them: lib/chem/abbreviationPlace `drawnAsSaid`. An element's symbol with no group held - a
  //  praseocene's Pr, from a file or a SMILES - is that element, as everywhere on the page; a Pr typed for propyl holds its group)
  const beside = standingBeside(m);
  const groupOf = (a: DrawingModel["atoms"][number]) => {
    if (a.abbrev || a.el === "*" || isElementSymbol(a.el)) return a.abbrev ?? null;
    // (on its bonds as they are drawn, as the file writer reads it: PhHC left of its bond, the H of CHPh on a double one)
    const ways = beside(a.id);
    const known = labelRead(a, ways);
    return known ? drawnAsSaid(known, ways) : null;
  };
  const groups = new Map(
    m.atoms.flatMap((a) => {
      const s = groupOf(a);
      return s ? [[a.id, s] as const] : [];
    }),
  );
  if (!groups.size) return { drawing: m, heads: new Map(), from: new Map() };
  let next = Math.max(0, ...at.keys()) + 1;
  const first = new Map([...groups].map(([id, s]) => [id, (next += s.atoms.length) - s.atoms.length]));
  const atoms = m.atoms.flatMap((a): DrawingModel["atoms"][number][] => {
    const s = groups.get(a.id);
    return s ? s.atoms.map((x, i) => ({ id: first.get(a.id)! + i, x: 0, y: 0, el: x.el, ...(i === (s.attach[0] ?? 0) ? setAtLabel(a, !a.abbrev && beside(a.id).length > 0) : {}), ...chemistry(x) })) : [a];
  });
  // (an end of a bond at a label: the atom its group is attached by there)
  const end = (b: Bond, id: number, other: number) => {
    const s = groups.get(id);
    if (!s) return { id, coordination: false };
    const k = on.get(id)!.indexOf(b);
    const by = s.attach[k] ?? s.attach[0] ?? 0;
    // (a ring a metal holds by its middle, Cp*: by its atoms, as it is drawn out)
    const pi = metal.has(elementBeside({ to: at.get(other)! }) ?? "") ? s.haptic?.find((h) => h.star === by) : undefined;
    return { id: first.get(id)! + by, coordination: coordinatesDrawnOut(s, k, b, at.get(other)), pi: pi?.atoms.map((i) => first.get(id)! + i) };
  };
  const placeOf = new Map(atoms.map((a, i) => [a.id, i]));
  const bonds = m.bonds.map((b) => {
    const [p, q] = [end(b, b.a, b.b), end(b, b.b, b.a)];
    const pi = p.pi ?? q.pi;
    // (the atom that takes the pair a label beside it lends - BH3 - has the hydrogens said of it on the bond as drawn)
    if (!pi && p.coordination !== q.coordination) {
      const i = placeOf.get((p.coordination ? q : p).id)!;
      atoms[i] = takenByLine(atoms[i], { ...b, order: b.order ?? 1 });
    }
    return { ...b, a: p.id, b: q.id, ...(p.coordination || q.coordination ? { coordination: true } : {}), ...(pi ? { endpoints: pi, attach: "all" as const } : {}) };
  });
  // (each by the drawing's ids, the atoms one bond binds a ring by too: a metallocene's carbons have the H their metal leaves them)
  const within = [...groups].flatMap(([id, s]) =>
    s.bonds.map((b) => ({ ...b, a: first.get(id)! + b.a1, b: first.get(id)! + b.a2, order: b.order ?? 1, ...(b.endpoints ? { endpoints: b.endpoints.map((e) => first.get(id)! + e) } : {}) })),
  );
  const heads = new Map([...groups].map(([id, s]) => [id, first.get(id)! + (s.attach[0] ?? 0)]));
  const from = new Map([...groups].flatMap(([id, s]) => s.atoms.map((_, i) => [first.get(id)! + i, id] as const)));
  return { drawing: { atoms, bonds: [...bonds, ...within] as unknown as DrawingModel["bonds"] }, heads, from };
}

/** Whether `now` holds the atoms `was` holds: as many of each element and of each isotope. */
export function sameAtomsHeld(was: Drawing, now: Drawing): boolean {
  const [a, b] = [atomsHeld(was), atomsHeld(now)];
  return a.size === b.size && [...a].every(([el, n]) => b.get(el) === n);
}
