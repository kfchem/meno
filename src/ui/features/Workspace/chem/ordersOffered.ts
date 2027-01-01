/**
 * Bond orders read from a molecule in 3D's shape that need a charge its file
 * does not give (./bondOrders; docs/WORKSPACE.md, *Hydrogens and bond
 * orders*): an acetate's as well as a radical's, which stands as it does.
 * They are not taken by themselves: the molecule's mark says the charge, and
 * a press on the mark takes them, as one undo step. Kept by the molecule's
 * atoms and bonds as they were read, outside the document: an edit of them
 * drops what was read, and what it is now is read again.
 */
import { useSyncExternalStore } from "react";
import type { EditorState, Molecule3D } from "../store/types";
import type { NetCharge } from "../../../../lib/chem/drawingFrom3d";
import { stillUnknown } from "../utils/completeness";

/** The orders and charges of some of a molecule's atoms (`atoms`), read with a net charge: null where the molecule cannot hold them. */
export type Offer = { atoms: readonly number[]; charge: NetCharge; give: (m: Molecule3D) => Molecule3D | null };

const NONE: readonly string[] = [];
const offers = new WeakMap<Molecule3D["atoms"], { bonds: Molecule3D["bonds"]; of: readonly Offer[]; words: readonly string[] }>();
let version = 0;
const hearers = new Set<() => void>();
const hear = (h: () => void) => {
  hearers.add(h);
  return () => void hearers.delete(h);
};

const held = (m: Pick<Molecule3D, "atoms" | "bonds">) => {
  const o = offers.get(m.atoms);
  return o?.bonds === m.bonds ? o : undefined;
};

/** What was read of `m` with a charge: said by its mark from now on, in `words`. */
export function offerOrders(m: Pick<Molecule3D, "atoms" | "bonds">, of: readonly Offer[], words: readonly string[]): void {
  if (!of.length && !offers.has(m.atoms)) return;
  offers.set(m.atoms, { bonds: m.bonds, of, words });
  version++;
  hearers.forEach((h) => h());
}

/** What `m`'s mark says of the orders read with a charge: none where there are none. */
export const offeredWords = (m: Pick<Molecule3D, "atoms" | "bonds">): readonly string[] => held(m)?.words ?? NONE;

/** Drawn again as orders are read with a charge. */
export const useOffered = (): number => useSyncExternalStore(hear, () => version);

/** The orders read with a charge taken, as one undo step. */
export function takeOffered(store: { getState: () => Pick<EditorState, "molecules3d" | "changeMolecule3d"> }, id: number): void {
  const m = store.getState().molecules3d.find((x) => x.id === id);
  const its = m && held(m);
  if (!its?.of.length) return;
  store.getState().changeMolecule3d("set bond orders", id, (cur) => {
    let next = cur;
    const given = new Set<number>();
    for (const o of its.of) {
      const with_ = o.give(next);
      if (!with_) continue;
      next = with_;
      for (const i of o.atoms) given.add(i);
    }
    if (!given.size) return cur;
    const left = cur.biopolymer ? stillUnknown(cur).filter((i) => !given.has(i)) : [];
    const { unknownOrders: _was, ...rest } = next;
    return left.length ? { ...rest, bondOrders: "unknown", unknownOrders: left } : { ...rest, bondOrders: "perceived" };
  });
}
