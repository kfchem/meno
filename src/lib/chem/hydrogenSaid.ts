/**
 * Which of the two H's on an atom a drawn H is (docs/REFERENCES.md, *Which H*): its pro-R or pro-S, said of it, never kept.
 *
 * An H is one of a pair where the atom it is on holds exactly one other plain H, drawn or not - the H's of a CH2 between two other
 * groups. Given precedence over that other H - raised to deuterium, which ranks above H by its mass (CIP rule 2, docs/CIP.md) and
 * below every other group - the H makes its atom a centre or not. It is pro-R where the centre made is R, and pro-S where it is S
 * (K. R. Hanson, J. Am. Chem. Soc. 1966, 88, 2731-2742; the terms as IUPAC defines them: G. P. Moss, Pure Appl. Chem. 1996, 68,
 * 2193-2222, the entry *prochirality*); pro-r and pro-s, by the same reading, where the centre made is pseudoasymmetric. Where no
 * centre is made - the atom's two other groups alike - or the drawing does not say which way round it is - both H's drawn flat -
 * nothing is said.
 *
 * The centre is read by Meno's own CIP (lib/chem/cip), on the drawing read again with the H raised, as the page's R and S are read:
 * this file says only which H of such a reading can be said (`pairedOn`), and what the centre's descriptor says of it
 * (`hydrogenSaidOf`) - never a second ranking.
 */
import type { CipResult } from "./cip";
import type { IdentityInput } from "./identity";
import { plainHydrogenAtoms } from "./perception/fold";

/** Which of the two H's on an atom an H is. */
export type HydrogenSaid = "pro-R" | "pro-S" | "pro-r" | "pro-s";

/** The mass number an H is raised to, to be given precedence over the other H on its atom: deuterium. */
export const RAISED_TO = 2;

/**
 * In `input` - a drawing read with one plain H raised to deuterium (`RAISED_TO`) - the atom that H, at `h`, is on, where it was one of
 * two plain H's there: `h` an H of that mass, with no charge and no unpaired electron, on one single bond to an atom other than an H,
 * and that atom holding exactly one plain H besides it, drawn (lib/chem/perception/fold `plainHydrogenAtoms`) or not (`hs`). Null
 * otherwise: a methyl's H, the only H on its atom, an H on an H.
 */
export function pairedOn(input: IdentityInput, h: number): number | null {
  const it = input.atoms[h];
  if (!it || it.el !== "H" || it.isotope !== RAISED_TO || it.charge || it.radical) return null;
  const bonds = input.bonds.filter((b) => b.a === h || b.b === h);
  if (bonds.length !== 1 || bonds[0].order !== 1) return null;
  const on = bonds[0].a === h ? bonds[0].b : bonds[0].a;
  const carrier = input.atoms[on];
  if (!carrier || carrier.el === "H") return null;
  // (the plain H's on it besides `h`: those not drawn, and those drawn)
  const plain = plainHydrogenAtoms(input);
  let others = carrier.hs ?? 0;
  for (const b of input.bonds) {
    const x = b.a === on ? b.b : b.b === on ? b.a : -1;
    if (x >= 0 && x !== h && plain[x]) others++;
  }
  return others === 1 ? on : null;
}

/**
 * What the descriptor of the centre made by raising an H to deuterium says of the H (`r`: the centre's descriptor, or why it has
 * none): R pro-R, S pro-S, r pro-r, s pro-s - and nothing for anything else: no centre, or none the drawing says.
 */
export function hydrogenSaidOf(r: CipResult | undefined): HydrogenSaid | null {
  if (!r || !("label" in r)) return null;
  switch (r.label) {
    case "R":
      return "pro-R";
    case "S":
      return "pro-S";
    case "r":
      return "pro-r";
    case "s":
      return "pro-s";
    default:
      return null;
  }
}
