/**
 * What a MOL or SD file said of one bond as data on its two atoms (lib/chem/quadrupleSgroup), once the bond is another: a bond another
 * program made single, the word "quadruple" kept on its atoms, and then made triple in Meno is a triple bond, and is written as one.
 */
import { orderSaid } from "../../../../lib/chem/perception/graph";
import { saysQuadruple } from "../../../../lib/chem/quadrupleSgroup";
import type { Bond, Model } from "../store/types";

/** What a bond between two atoms is, its order and its kind, as a text; none for no bond. */
const kindOf = (b: Bond | undefined): string => (b ? JSON.stringify([orderSaid(b), b.stereo ?? "none", b.display ?? null, !!b.dative, !!b.coordination, !!b.hydrogen, b.query ?? null]) : "");

/**
 * `model` with the word taken off the two atoms it was said of, wherever the bond between them is no longer what it was in `before` - of
 * another order or kind, made anew or gone - whatever changed it. The word on a bond nothing has changed stays, as any data of a file does,
 * and so does one put down with its atoms.
 */
export function bondWordsHeld(model: Model, before?: Model): Model {
  if (!before || model.bonds === before.bonds) return model;
  const said = new Map<number, number[]>();
  for (const a of before.atoms) for (const g of a.sgroups ?? []) if (saysQuadruple(g)) said.set(g.id, [...(said.get(g.id) ?? []), a.id]);
  const between = (m: Model, [p, q]: readonly number[]) => kindOf(m.bonds.find((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p)));
  const gone = new Set([...said].flatMap(([id, pair]) => (pair.length === 2 && between(model, pair) !== between(before, pair) ? [id] : [])));
  if (!gone.size) return model;
  const atoms = model.atoms.map((a) => {
    if (!a.sgroups?.some((g) => gone.has(g.id))) return a;
    const { sgroups, ...rest } = a;
    const kept = sgroups.filter((g) => !gone.has(g.id));
    return kept.length ? { ...rest, sgroups: kept } : rest;
  });
  return { ...model, atoms };
}
