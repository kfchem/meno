/**
 * A tetrapyrrole's double bonds, which can be written in several ways (docs/LAYOUT-2D.md, *Rings of rings*): a haem's in twelve - which bonds
 * of the ring are the double ones, and on which two of its four N, where a metal holds them - and the texts and files a chemist meets have
 * now one, now another. They are one compound and get one drawing: which of its bonds those are is told here, and the layout reads them in
 * one form whichever is given (./oneForm).
 */
import { metal as anyMetal } from "../chem/perception/elements";
import { key, perceive, type LayoutInput } from "./perceive";
import { tetrapyrrolesOf } from "./tetrapyrrole";

/**
 * Of every tetrapyrrole of `input`: `inSystem`, whether a bond is one of its ring system's, but none to what its N hold; and `open`, its N
 * with no H, each of which may have a double bond or none - what is said of a charge or an H on one of them says only which form was
 * written. Null where it has none.
 */
export function tetrapyrroleBonds(input: LayoutInput): { inSystem: (b: { a: number; b: number }) => boolean; open: ReadonlySet<number> } | null {
  // (four N, each between two carbons at least: what most molecules have not)
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  const between = input.atoms.flatMap(({ el }, i) => (el === "N" && near[i].filter((v) => input.atoms[v].el === "C").length === 2 ? [i] : []));
  if (between.length < 4) return null;
  // the ring as it is without what its N hold: a metal, or a silicon or a phosphorus on all four
  const held = new Set(input.atoms.flatMap(({ el }, i) => (anyMetal.has(el) || near[i].filter((v) => between.includes(v)).length >= 4 ? [i] : [])));
  const bare = input.bonds.filter(({ a, b }) => !held.has(a) && !held.has(b));
  const mol = perceive({ atoms: input.atoms.map(({ el }) => ({ el })), bonds: bare.map(({ a, b, order }) => ({ a, b, order })) });
  const found = tetrapyrrolesOf(mol);
  if (!found.length) return null;
  const systems = new Set(found.map(({ ring }) => mol.systemOf[ring[0]]));
  return {
    inSystem: (b) => mol.ringBonds.has(key(b.a, b.b)) && systems.has(mol.systemOf[b.a]) && !held.has(b.a) && !held.has(b.b),
    open: new Set(found.flatMap(({ ns }) => ns).filter((n) => !input.atoms[n].hs && mol.neighbours[n].length === 2)),
  };
}
