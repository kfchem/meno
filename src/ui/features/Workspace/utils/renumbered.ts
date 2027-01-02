/**
 * A structure set down somewhere else: on other numbers, with everything in
 * it that names an atom, a bond or a group named anew (`renumbered`), and at
 * another place (`movedBy`). The one place that does either for a drawing on
 * the page: a paste, a file, a step's results, a structure dragged off a PDF.
 */
import { among, APART, carrying, EDITOR_ATOM, EDITOR_BOND, renumbering, SAME, type Carried, type Numbers } from "../../../../utils/renumbered";
import { keptBondMoved, keptCentreMoved } from "../configuration/kept";
import type { Atom, Bond, Drawn, Model } from "../store/types";
import { arrangementRenumbered } from "./arrangement";
import { freshJoined, joinedAdded } from "./joinedParts";
import { ringsRenumbered } from "./rings";
import { addedStacks, freshRecordsId } from "./stacks";

export const ATOM: Carried<Atom> = {
  ...EDITOR_ATOM,
  numberShown: SAME,
  // (the neighbours it names; dropped where one of them did not come along)
  config: (kept, to) => keptCentreMoved(kept, to.atoms),
  reads: SAME,
  labelSide: SAME,
  z: SAME,
  stereoCentre: SAME,
  chargeAt: SAME,
  stereoAt: SAME,
  stereoShown: SAME,
  propertiesShown: SAME,
  typed: SAME,
  color: SAME,
  highlight: SAME,
  weight: SAME,
  seen: SAME,
  // (an arrangement not given names the neighbours it was said of)
  unsure: ({ or, ...unsure }, to) => {
    const others = or && among(or, to.atoms);
    return { ...unsure, as: arrangementRenumbered(unsure.as, (id) => to.atoms.get(id)), ...(others ? { or: others } : {}) };
  },
  stack: APART,
  joined: APART,
  magnified: SAME,
  level: SAME,
  // (told apart within a structure; its places are the page's as it was then)
  flatKept: SAME,
  // (what of its file it is drawn near to names no atom: ./nearlyRead)
  nearly: SAME,
};

export const BOND: Carried<Bond> = {
  ...EDITOR_BOND,
  config: (kept, to) => keptBondMoved(kept, to.atoms),
  doubleMode: SAME,
  display: SAME,
  behind: (ids, to) => among(ids, to.bonds),
  behindLaid: (ids, to) => among(ids, to.bonds),
  noGap: (ids, to) => among(ids, to.bonds),
  close: SAME,
  stereoAt: SAME,
  stereoShown: SAME,
  color: SAME,
  highlight: SAME,
  // (what a bond was as it was read names no atom: utils/figures `bondAs`)
  unsure: SAME,
  flatKept: SAME,
  // (what of its file it is drawn near to names no atom: ./nearlyRead)
  nearly: SAME,
};

/**
 * What a drawing has besides its atoms and bonds that names them: a colour in a ring and an aromatic ring's circle, by the ring's
 * atoms; and its relations - arrows between atoms, electron-pushing arrows, orbitals - by their ends.
 */
export type NamedBeside = Pick<Drawn, "ringFills" | "aromaticRings" | "relations">;

/** Rings by key on their atoms' new numbers, those that came along whole: none where none did. */
const ringsOn = <T>(rings: Readonly<Record<string, T>>, to: Numbers): Record<string, T> | undefined => {
  const now = ringsRenumbered(rings, (id) => to.atoms.get(id));
  return Object.keys(now).length ? now : undefined;
};

export const BESIDE: Carried<NamedBeside> = {
  ringFills: ringsOn,
  aromaticRings: ringsOn,
  // (each on its ends' new numbers, and on one of its own after the page's: utils/relations `relationsAdded`)
  relations: APART,
};

const besideOnto = carrying(BESIDE);

/** The rings a drawing names, on new numbers (`BESIDE`). */
export const besideOn = ({ ringFills, aromaticRings }: NamedBeside, to: Numbers): Pick<Drawn, "ringFills" | "aromaticRings"> => besideOnto({ ringFills, aromaticRings }, to);

const page = renumbering(ATOM, BOND);

/** The first number free for an atom, a bond or a group, for a structure of several parts (`Atom.joined`), and for a stack of drawings. */
export type Firsts = { id: number; joined: number; stack: number };

/**
 * A drawing numbered from `first`, apart from whatever has the numbers
 * before - or, `keep`, on the ids it has, where the caller knows them free;
 * with its atoms', bonds' and groups' new numbers, and the first free after.
 */
export function renumbered(model: Model, first: Firsts, keep = false): { model: Model; to: Numbers; next: Firsts } {
  const atoms = joinedAdded(addedStacks(model.atoms, first.stack), first.joined);
  const { model: out, to, next } = page.from({ atoms, bonds: model.bonds }, first.id, keep);
  return { model: out, to, next: { id: next, joined: Math.max(first.joined, freshJoined(atoms)), stack: Math.max(first.stack, freshRecordsId(atoms)) } };
}

/** A drawing on the numbers given, whatever they are. */
export const onNumbers = page.onto;

/**
 * Structures drawn as one model, each on numbers of its own apart from the
 * others' - and none of them a record of a stack (utils/stacks): each a
 * structure in its own right.
 */
export function numberedApart(models: readonly Model[]): Model {
  const out: Model = { atoms: [], bonds: [] };
  let first: Firsts = { id: 1, joined: 1, stack: 1 };
  for (const m of models) {
    const { model, next } = renumbered({ atoms: m.atoms.map(({ stack: _stack, ...a }) => a), bonds: m.bonds }, first);
    for (const a of model.atoms) out.atoms.push(a);
    for (const b of model.bonds) out.bonds.push(b);
    first = next;
  }
  return out;
}

/**
 * A drawing moved by (dx, dy) - its atoms `of` alone, where given. A charge,
 * an R or an E put by hand is kept from its atom or bond (`MarkAt`), not on
 * the page, and goes with it as it is.
 */
export function movedBy(m: Model, dx: number, dy: number, of?: ReadonlySet<number>): Model {
  return { ...m, atoms: m.atoms.map((a) => (!of || of.has(a.id) ? { ...a, x: a.x + dx, y: a.y + dy } : a)) };
}
