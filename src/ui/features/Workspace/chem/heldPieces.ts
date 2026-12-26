/**
 * Which conformers a search made are one, where a ring or chain bound to a
 * metal through all its atoms (eta) was held over it (lib/chem/metalHolds;
 * docs/WORKSPACE.md, *The page's conformers*).
 *
 * The model such a complex is made in has each ring at its distance from
 * the metal and nothing between the pieces the metal holds: a free ring may
 * stand turned any way about the metal, and lean as far as the other lets
 * it, all of it one energy. Where a piece stands to the others is therefore
 * no result of the search - as where a salt's two ions lie is none
 * (./partsApart) - and tells no two conformers apart: they are one where
 * each piece, with the metals it is on, is the same by Meno's one
 * definition (workflow/sameConformer), all its atoms within 0.01 A. A
 * 2-methylferrocenecarbaldehyde has the four its CHO and its methyl give
 * it, not one for every try. Pieces joined past the metal - a ferrocene whose two rings
 * bind one palladium - are one piece, compared whole.
 */
import { metal as metals } from "../../../../lib/chem/perception/elements";
import { SAME_CONFORMER, Sameness } from "../workflow/sameConformer";

type Atom = ConstructorParameters<typeof Sameness>[0][number];
type Bond = ConstructorParameters<typeof Sameness>[1][number];

/** What tells a search's conformers apart, as `Sameness` does: a geometry's signature, the least two of them can lie apart, whether two are one - and whether some symmetry was too much to try. */
export type Telling = Pick<Sameness, "signature" | "bound" | "same" | "capped"> & { pieces: number };

/**
 * The pieces a metal holds, each its atoms' indices with those of the metals
 * its rings are on; none where no ring or chain is held so. A ring's star is
 * at its middle (`first`, a geometry): it is the piece's whose atom is the
 * nearest to it.
 */
export function heldPieces(atoms: readonly { el: string }[], bonds: readonly { a1: number; a2: number }[], first: readonly number[]): number[][] {
  const star = (i: number) => atoms[i].el === "*";
  const held = bonds.flatMap((b) => (star(b.a1) && metals.has(atoms[b.a2].el) ? [{ star: b.a1, metal: b.a2 }] : star(b.a2) && metals.has(atoms[b.a1].el) ? [{ star: b.a2, metal: b.a1 }] : []));
  if (!held.length) return [];
  const part = atoms.map((_, i) => i);
  const root = (i: number): number => (part[i] === i ? i : (part[i] = root(part[i])));
  const stars = new Set(held.map((h) => h.star));
  for (const b of bonds) if (!stars.has(b.a1) && !stars.has(b.a2)) part[root(b.a1)] = root(b.a2);
  const pieces = new Map<number, Set<number>>();
  atoms.forEach((_, i) => !stars.has(i) && pieces.set(root(i), (pieces.get(root(i)) ?? new Set()).add(i)));
  const off = (i: number, j: number) => Math.hypot(first[3 * i] - first[3 * j], first[3 * i + 1] - first[3 * j + 1], first[3 * i + 2] - first[3 * j + 2]);
  for (const { star: s, metal } of held) {
    const near = atoms.reduce((best, a, i) => (star(i) || a.el === "H" || metals.has(a.el) || (best >= 0 && off(i, s) >= off(best, s)) ? best : i), -1);
    if (near >= 0) pieces.get(root(near))!.add(metal);
  }
  return [...pieces.values()].map((p) => [...p].sort((a, b) => a - b));
}

/** What tells the conformers of a molecule apart, `first` one of them: all of it at once, or each piece a metal holds by itself. */
export function toldApart(atoms: readonly Atom[], bonds: readonly Bond[], first: readonly number[]): Telling {
  // (a piece of one atom is where the others are measured from)
  const pieces = heldPieces(atoms, bonds, first).filter((p) => p.length > 1);
  if (pieces.length < 2) {
    const whole = new Sameness(atoms, bonds, first);
    return { signature: (f) => whole.signature(f), bound: (a, b) => whole.bound(a, b), same: (a, b) => whole.same(a, b), capped: whole.capped, pieces: 1 };
  }
  const each = pieces.map((p) => {
    const at = new Map(p.map((i, k) => [i, k]));
    const of = (f: readonly number[]) => p.flatMap((i) => [f[3 * i], f[3 * i + 1], f[3 * i + 2]]);
    const own = bonds.flatMap((b) => (at.has(b.a1) && at.has(b.a2) ? [{ ...b, a1: at.get(b.a1)!, a2: at.get(b.a2)! }] : []));
    return { n: p.length, of, same: new Sameness(p.map((i) => atoms[i]), own, of(first)) };
  });
  return {
    signature: (f) => Float64Array.from(each.flatMap((e) => [...e.same.signature(e.of(f))])),
    bound: (a, b) => {
      let [from, most] = [0, 0];
      for (const e of each) {
        most = Math.max(most, e.same.bound(a.subarray(from, from + e.n), b.subarray(from, from + e.n)));
        // (one piece past it: two conformers, whatever the rest)
        if (most > SAME_CONFORMER) return most;
        from += e.n;
      }
      return most;
    },
    same: (a, b) => each.every((e) => e.same.same(e.of(a), e.of(b))),
    capped: each.some((e) => e.same.capped),
    pieces: each.length,
  };
}
