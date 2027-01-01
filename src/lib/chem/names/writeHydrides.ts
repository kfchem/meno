/**
 * Names built on one atom of silicon, germanium, tin, phosphorus or boron (P-44.1.2, P-68), and its group on another parent (P-29.3.1):
 * the words are the preferred rows of ./table/others, and here is what such a name cannot be sure of.
 */
import type { IdentityInput } from "../identity";

const HYDRIDE = /^(Si|Ge|Sn|Pb|P|As|Sb|B)$/;
/** What replaces an acid's OH, by name: with it on phosphorus the name is an acid's (P-67.1.2.5). */
const HALIDE = /^(F|Cl|Br|I)$/;

/**
 * Whether the preferred name of the atom `x`, as a parent or as a group, may be another than its hydride's with groups on it:
 * a double bond to an atom that is not carbon is a suffix there ("-one", "-thione", P-64.4, P-68.3.2.3); a phosphorus, arsenic or antimony with a halogen,
 * an azide, a cyanide or a cyanate is a halide of an acid (P-67.1.2.5); sulfur on phosphorus or boron, and an SH on any of them, is a suffix or an acid's;
 * an acyl group on a parent makes it a ketone's group (P-64.1.2.1); and of two like atoms the parent may be a multiplied or a joined one (P-51.3, P-21.2),
 * or the ring that has the other (a group of phosphorus with =O has an acid's word, P-67.1.4.1.1, and so has boron with two OH, P-67.1.4.2: only a second such atom leaves it open); and two like atoms with one of another element between them are a row with a name of its own, as a group too (P-21.2.3.1).
 */
export function hydrideUnsettled(m: IdentityInput, x: number, parent: boolean, ringed: (i: number) => boolean): boolean {
  const { el } = m.atoms[x];
  if (!HYDRIDE.test(el)) return false;
  const on = m.bonds.flatMap((b) => (b.a === x ? [{ to: b.b, order: b.order }] : b.b === x ? [{ to: b.a, order: b.order }] : []));
  const beside = (i: number) => m.bonds.some((b) => b.order > 1 && (b.a === i || b.b === i));
  const acid = el === "P" ? on.some((n) => n.order === 2 && m.atoms[n.to].el === "O") : el === "B" && on.filter((n) => m.atoms[n.to].el === "O" && m.atoms[n.to].hs).length === 2;
  if (!parent && acid) return m.atoms.some((a, i) => i !== x && a.el === el);
  return (
    m.atoms.some((a, i) => i !== x && a.el === el && (parent || ringed(i))) ||
    (parent && on.some((n) => m.atoms[n.to].el === "C" && m.bonds.some((b) => b.order === 2 && (b.a === n.to || b.b === n.to) && /^(O|S|Se|Te|N)$/.test(m.atoms[b.a === n.to ? b.b : b.a].el)))) ||
    on.some((n) => m.atoms[n.to].el !== "C" && m.bonds.some((b) => (b.a === n.to && b.b !== x && m.atoms[b.b].el === el) || (b.b === n.to && b.a !== x && m.atoms[b.a].el === el))) ||
    on.some((n) => /^(S|Se|Te)$/.test(m.atoms[n.to].el) && (/^(P|As|Sb|B)$/.test(el) || !!m.atoms[n.to].hs)) ||
    on.some((n) => (n.order > 1 && m.atoms[n.to].el !== "C") || n.order > 2 || HYDRIDE.test(m.atoms[n.to].el) && m.atoms[n.to].el === el) ||
    (/^(P|As|Sb)$/.test(el) && on.some((n) => HALIDE.test(m.atoms[n.to].el) || (m.atoms[n.to].el === "N" && beside(n.to)) || (m.atoms[n.to].el === "C" && m.bonds.some((b) => b.order === 3 && (b.a === n.to || b.b === n.to) && m.atoms[b.a === n.to ? b.b : b.a].el === "N"))))
  );
}
