/**
 * "L-2-aminopentanoic acid", "D-2-hydroxyglutaric acid": D or L before an acid's systematic name says the hand of the one centre beside its acid group, as in
 * L-alanine and L-lactic acid (P-102.3, P-103.1.3.1). Given as R or S where there is one such centre and no other, and refused else.
 */
import type { IdentityInput } from "../identity";
import type { NameRead } from "./read";

const HAND = /^\(?(DL|[DL])\)?-(\d.*(?:ic acid|ate))$/;
/** Elements above oxygen in the order of P-91.1.1, which put a chain before the acid group. */
const ABOVE_OXYGEN = /^(?:F|P|S|Cl|As|Se|Br|Te|I)$/;

/** Whether L is S there; null where the hand is not settled by what stands about the centre. */
function leftIsS(m: IdentityInput): boolean | null {
  const near = (i: number) => m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
  const el = (i: number) => m.atoms[i].el;
  const acid = (i: number) => el(i) === "C" && near(i).length === 3 && near(i).filter((n) => el(n.to) === "O" && near(n.to).length === 1).length === 2;
  // (a carbon with two like ends, as in isopropyl, is no centre)
  const centres = m.atoms.flatMap((a, i) => {
    const n = near(i);
    const ends = n.filter((x) => near(x.to).length === 1).map((x) => el(x.to));
    return a.el === "C" && n.length >= 3 && n.every((x) => x.order === 1) && new Set(ends).size === ends.length ? [i] : [];
  });
  if (centres.length !== 1 || m.atoms.some((a) => a.tetra)) return null;
  const [c] = centres, n = near(c).map((x) => x.to);
  const hetero = n.filter((i) => el(i) === "N" || el(i) === "O"), acids = n.filter(acid), chain = n.filter((i) => el(i) === "C" && !acid(i));
  if (n.length !== 3 || hetero.length !== 1 || acids.length !== 1 || chain.length !== 1) return null;
  const on = near(chain[0]).filter((x) => x.to !== c);
  // (two carbons with nothing else between them and the ring would have to be gone round: not here)
  if (m.bonds.length >= m.atoms.length && on.length > 2) return null;
  return !on.some((x) => ABOVE_OXYGEN.test(el(x.to)));
}

/** The name with R or S for its D or L, or null. */
export function handBesideAcid(name: string, read: (text: string) => NameRead): string | null {
  const said = HAND.exec(name);
  const r = said && read(said[2]);
  if (!said || !r || "stopped" in r || r.readings.length !== 1) return null;
  const left = leftIsS(r.readings[0].input);
  if (left === null) return null;
  return said[1] === "DL" ? `rac-(2R)-${said[2]}` : `(2${(said[1] === "L") === left ? "S" : "R"})-${said[2]}`;
}
