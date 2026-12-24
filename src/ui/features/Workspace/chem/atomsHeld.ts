/**
 * What a drawing holds, atom for atom: how many of each element and of each isotope, the H on them drawn or not, a label as the group
 * *Expand abbreviation* draws it out as. What a layout of a whole structure is held to (./cleanUp `drawnAfresh`): it moves atoms and
 * writes groups by name, and the compound stays the one it was - as its stereochemistry does (./engineLayout `relayoutFrom`).
 */
import { drawnAsSaid } from "../../../../lib/chem/abbreviationPlace";
import { abbreviationStructure, bondedAbbreviationStructure } from "../../../../lib/chem/abbreviations";
import { chemistry } from "../../../../lib/chem/molecule";
import type { DrawingModel } from "../../../../lib/layout/drawingOf";
import { etaBondedAtomByAtom } from "../../../../lib/layout/perceive";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { coordinatesDrawnOut } from "../document";
import type { Model } from "../store/types";
import { readAs, undrawnHydrogens } from "./drawing";

type Drawing = Pick<Model, "atoms" | "bonds">;

/** How many of each element and isotope `m` holds, by symbol, a mass number before it (2H, 13C); a label Meno has no group for as the label it is. */
export function atomsHeld(m: Drawing): Map<string, number> {
  const { drawing: out } = labelsAsAtoms(m);
  const undrawn = undrawnBound(out);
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
 * alone, none of them placed. `heads`: for each label so read, by its id, the atom there that carries its bonds (the O of an OEt).
 */
export function labelsAsAtoms(m: DrawingModel): { drawing: DrawingModel; heads: ReadonlyMap<number, number> } {
  type Bond = DrawingModel["bonds"][number];
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const on = new Map<number, Bond[]>();
  for (const b of m.bonds) for (const id of [b.a, b.b]) on.set(id, [...(on.get(id) ?? []), b]);
  // (its atoms with their H as a drawing says them: lib/chem/abbreviationPlace `drawnAsSaid`. An element's symbol with no group held - a
  //  praseocene's Pr, from a file or a SMILES - is that element, as everywhere on the page; a Pr typed for propyl holds its group)
  // (the same label read once, however many of the drawing's atoms carry it)
  const known = new Map<string, ReturnType<typeof drawnAsSaid> | null>();
  const groupOf = (a: DrawingModel["atoms"][number]) => {
    if (a.abbrev || a.el === "*" || isElementSymbol(a.el)) return a.abbrev ?? null;
    const key = `${on.has(a.id)} ${a.el}`;
    if (!known.has(key)) {
      const s = (on.has(a.id) ? bondedAbbreviationStructure(a.el) : null) ?? abbreviationStructure(a.el);
      known.set(key, s ? drawnAsSaid(s) : null);
    }
    return known.get(key)!;
  };
  const groups = new Map(
    m.atoms.flatMap((a) => {
      const s = groupOf(a);
      return s ? [[a.id, s] as const] : [];
    }),
  );
  if (!groups.size) return { drawing: m, heads: new Map() };
  let next = Math.max(0, ...at.keys()) + 1;
  const first = new Map([...groups].map(([id, s]) => [id, (next += s.atoms.length) - s.atoms.length]));
  const atoms = m.atoms.flatMap((a): DrawingModel["atoms"][number][] => {
    const s = groups.get(a.id);
    return s ? s.atoms.map((x, i) => ({ id: first.get(a.id)! + i, x: 0, y: 0, el: x.el, ...chemistry(x) })) : [a];
  });
  // (an end of a bond at a label: the atom its group is attached by there)
  const end = (b: Bond, id: number, other: number) => {
    const s = groups.get(id);
    if (!s) return { id, coordination: false };
    const k = on.get(id)!.indexOf(b);
    return { id: first.get(id)! + (s.attach[k] ?? s.attach[0] ?? 0), coordination: coordinatesDrawnOut(s, k, b, at.get(other)) };
  };
  const bonds = m.bonds.map((b) => {
    const [p, q] = [end(b, b.a, b.b), end(b, b.b, b.a)];
    return { ...b, a: p.id, b: q.id, ...(p.coordination || q.coordination ? { coordination: true } : {}) };
  });
  const within = [...groups].flatMap(([id, s]) => s.bonds.map((b) => ({ ...b, a: first.get(id)! + b.a1, b: first.get(id)! + b.a2, order: b.order ?? 1 })));
  const heads = new Map([...groups].map(([id, s]) => [id, first.get(id)! + (s.attach[0] ?? 0)]));
  return { drawing: { atoms, bonds: [...bonds, ...within] as unknown as DrawingModel["bonds"] }, heads };
}

/**
 * The H of each atom of `m` not drawn - of a ring or a chain bonded to a metal atom by atom, ferrocene drawn with ten bonds, as of the
 * same bound by one bond to its centre, which Clean-up makes of it (./engineLayout, ./eta): none of its carbons an H fewer for a bond to
 * the metal. But where a valence is stated for one: its H are what all its bonds leave of it, the metal's too, and are held to that.
 */
function undrawnBound(m: DrawingModel): Map<number, number> {
  const undrawn = undrawnHydrogens(m);
  const index = new Map(m.atoms.map((a, i) => [a.id, i]));
  const bonds = m.bonds.map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order }));
  const bound = etaBondedAtomByAtom({ atoms: m.atoms.map((a) => ({ el: readAs(a) })), bonds });
  if (!bound.length) return undrawn;
  const taken = new Set(bound.flatMap((r) => r.bonds));
  const free = undrawnHydrogens({ ...m, bonds: m.bonds.filter((_, i) => !taken.has(i)) });
  for (const i of bound.flatMap((r) => r.ring)) if (m.atoms[i].valence == null) undrawn.set(m.atoms[i].id, free.get(m.atoms[i].id) ?? 0);
  return undrawn;
}

/** Whether `now` holds the atoms `was` holds: as many of each element and of each isotope. */
export function sameAtomsHeld(was: Drawing, now: Drawing): boolean {
  const [a, b] = [atomsHeld(was), atomsHeld(now)];
  return a.size === b.size && [...a].every(([el, n]) => b.get(el) === n);
}
