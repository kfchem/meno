/**
 * A palladium(II) bound through an aryl carbon and an amine of one ligand, a phosphine and a halide or a sulfonate: the precatalysts XPhos Pd G1
 * to G4 and their kin. Crystal structures of them have the phosphorus across from the nitrogen, the halide or sulfonate across from the
 * carbon - two strong donors, an aryl and a phosphine, are not across from each other -, so one drawn with nothing given of it is drawn so
 * (docs/LAYOUT-2D.md, *A metal with four bonds*). Pure.
 */
import { valencesAt } from "../chem/molecule";
import { factsOf } from "../chem/perception/facts";
import { squarePlanarMetal, type Arranged, type LayoutInput } from "./perceive";

const HALIDE: ReadonlySet<string> = new Set(["F", "Cl", "Br", "I"]);

/** Each such palladium of `g`, and which of its donors lie across from each other: the P and the N, the C and the halide or the sulfonate's O. */
export function arylAmineChelates(g: Pick<LayoutInput, "atoms" | "bonds">): Arranged[] {
  if (!g.atoms.some((a) => a.el === "Pd")) return [];
  const { rings } = factsOf(g);
  const at = (a: number) => g.bonds.flatMap((b) => (b.a === a ? [{ to: b.b, order: b.order }] : b.b === a ? [{ to: b.a, order: b.order }] : []));
  const [charge, hs] = [(a: number) => g.atoms[a].charge ?? 0, (a: number) => g.atoms[a].hs ?? 0];
  const view = { el: (a: number) => g.atoms[a].el, charge, hs, neighbours: (a: number) => at(a).map((b) => b.to), order: (p: number, q: number) => at(p).find((b) => b.to === q)?.order ?? 1 };
  return g.atoms.flatMap(({ el }, metal): Arranged[] => {
    if (el !== "Pd" || !squarePlanarMetal(view, metal, (e, q) => valencesAt(e, q)[0], true)?.sure) return [];
    const donors = view.neighbours(metal);
    const one = (is: (d: number, others: { to: number; order: number }[]) => boolean) => {
      const found = donors.filter((d) => is(d, at(d).filter((b) => b.to !== metal)));
      return found.length === 1 ? found[0] : null;
    };
    const aryl = one((d) => view.el(d) === "C" && inBenzene(d));
    const amine = one((d, others) => view.el(d) === "N" && others.length + hs(d) === 3);
    const phosphine = one((d, others) => view.el(d) === "P" && others.length + hs(d) === 3 && others.every((b) => view.el(b.to) === "C"));
    const anion = one((d, others) => (HALIDE.has(view.el(d)) ? !others.length : view.el(d) === "O" && others.length === 1 && sulfonyl(others[0].to)));
    if (aryl == null || amine == null || phosphine == null || anion == null) return [];
    const chelate = rings.some((r) => r.includes(metal) && r.includes(aryl) && r.includes(amine));
    return chelate && !rings.some((r) => r.includes(metal) && (r.includes(phosphine) || r.includes(anion))) ? [{ metal, pairs: [[phosphine, amine], [aryl, anion]] }] : [];
  });
  /** Whether `a` is of a six-ring each atom of which has a double bond in it. */
  function inBenzene(a: number): boolean {
    return rings.some((r) => r.length === 6 && r.includes(a) && r.every((v) => at(v).some((b) => b.order === 2 && r.includes(b.to))));
  }
  function sulfonyl(s: number): boolean {
    return view.el(s) === "S" && at(s).filter((b) => b.order === 2 && view.el(b.to) === "O").length === 2 && at(s).some((b) => view.el(b.to) === "C");
  }
}
