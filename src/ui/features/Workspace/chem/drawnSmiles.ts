/**
 * A structure drawn, as Meno writes it as SMILES (docs/WORKFLOWS.md, *A
 * structures set as a table*): the one text the structures table, and what
 * a conversation is told of a structure, take of a drawing.
 */
import { smilesWritten, type SmilesAtomOut, type SmilesBond } from "../../../../lib/chem/smiles";
import { identityText } from "../../../../lib/chem/identity";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Model } from "../store/types";
import { undrawnHydrogens } from "./drawing";
import { boundByAtoms, facesShown } from "./facesDrawn";
import { unitsWritten } from "./repeatUnits";
import { identityInputOf, labelsDrawnOut, lentFormDrawn, withGroups } from "./identityOf";
import { isQuadruple, ofTheStructure } from "../../../../lib/chem/perception/graph";
import { lentBond } from "../../../../lib/chem/perception/lentBond";

/**
 * A structure drawn as SMILES, as Meno writes it from the drawing, and
 * whether the drawing carries stereo that it does not write. Written: its
 * constitution, bonds in Kekulé form, each atom's hydrogens as Meno counts
 * them, a label that stands for a group - OH, Ph, NO2, Boc - as the
 * group's atoms (`labelsDrawnOut`, as the drawing's identity reads it), one
 * that names none - an R group, any other text - as "*"; a lent bond, an
 * arrow or a coordination line, in its one form (`lentFormDrawn`): between
 * two main-group atoms a single bond with its charges, Me3N->O as
 * C[N+](C)(C)[O-], and to a metal `->` from its donor, its two atoms in
 * brackets with their hydrogens, a carbonyl on a nickel drawn Ni<-C#O as
 * [Ni]<-[C]#O; a hydrogen bond
 * not, being no bond of the structure (`ofTheStructure`), so that the
 * molecules it joins are written apart, after a dot; and each wedged
 * centre's @ or @@ and each double bond's cis or
 * trans, as Meno reads them of the drawing (`identityInputOf`, as a
 * structure's identity does). Not written, and said (`left`): an axis, an
 * odd cumulene's cis or trans, a metal's donors across from each other
 * where they tell one isomer from another (cisplatin's, not PtCl4 2-'s,
 * which every pairing writes alike), centres drawn in an AND or OR group
 * (a SMILES would state one configuration of them), wedges that do not
 * read, and any centre or double bond the writer cannot state
 * (lib/chem/smiles `smilesWritten`). An atom mapped to a reaction's atom
 * is written with its map number in its bracket ([CH3:1]). A repeat unit
 * is written as often as its count says (chem/repeatUnits); where that is
 * not stated, or it cannot be, nothing is, and why is said (`why`) - or,
 * `units` "as drawn", it is written once: for what is to write the drawing
 * again, never for what says which compound it is.
 */
export function drawnWritten(given: Model, units: "counted" | "as drawn" = "counted"): DrawnWritten {
  if (!given.atoms.length) return { smiles: "", left: false, order: [], unwritten: { atoms: [], bonds: [] } };
  const counted = units === "counted" ? unitsWritten(given) : null;
  if (counted && "why" in counted) return { smiles: "", left: false, order: [], unwritten: { atoms: [], bonds: [] }, why: counted.why };
  const part = counted?.model ?? given;
  // (each atom drawn out of a label, by the label's atom: the atom it is drawn in - and each of a repeat unit's copies by the atom it is a copy of)
  const from = new Map<number, number>();
  const { stood, hs, byAtoms } = ringsByAtoms(part, from);
  const drawn = byAtoms?.model ?? stood;
  const shownAs = (id: number) => {
    const at = from.get(id) ?? id;
    return counted?.atomOf.get(at) ?? at;
  };
  const index = new Map(drawn.atoms.map((a, i) => [a.id, i]));
  const read = identityInputOf(drawn);
  const unread = byAtoms ? read.unread.filter((id) => !byAtoms.ringAtoms.has(id)) : read.unread;
  const input = byAtoms ? { ...read.input, atoms: read.input.atoms.map((a, i) => (byAtoms.ringAtoms.has(drawn.atoms[i].id) ? { ...a, tetra: undefined } : a)) } : read.input;
  // (the AND and OR groups its centres are drawn in: the atoms' own marks, as a structure's identity takes them)
  const groups = withGroups(input, drawn).groups ?? [];
  const grouped = new Set(groups.flatMap((g) => g.atoms));
  const atoms: SmilesAtomOut[] = drawn.atoms.map((a, i) => {
    const mark = byAtoms?.marks.get(a.id);
    const tetra = mark ? { neighbours: mark.neighbours.map((n) => (n === -1 ? -1 : index.get(n)!)), volume: mark.volume } : input.atoms[i]?.tetra;
    return isElementSymbol(a.el) && !a.abbrev
      ? {
          el: a.el,
          hs: hs.get(a.id) ?? 0,
          ...(a.charge ? { charge: a.charge } : {}),
          ...(a.isotope ? { isotope: a.isotope } : {}),
          ...(a.map ? { cls: a.map } : {}),
          ...(tetra ? { tetra: { neighbours: [...tetra.neighbours], volume: tetra.volume } } : {}),
        }
      : { el: "*", hs: 0 };
  });
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const stated = new Map(input.bonds.flatMap((b) => (b.stereo ? [[pair(b.a, b.b), b.stereo] as const] : [])));
  // (each bond written, by its id on the drawing)
  const bondIds: number[] = [];
  const bonds = drawn.bonds.flatMap((b): SmilesBond[] => {
    if (!ofTheStructure(b)) return [];
    const a1 = index.get(b.a);
    const a2 = index.get(b.b);
    if (a1 == null || a2 == null) return [];
    const st = stated.get(pair(a1, a2));
    bondIds.push(b.id);
    // (a bond that stays lent: an arrow from its donor, `a`, in the form)
    if (lentBond(b)) return [{ a1, a2, order: 1, coordination: true }];
    return [{ a1, a2, order: b.order, ...(isQuadruple(b) ? { quadruple: true as const } : {}), ...(st ? { cisTrans: { refs: [st.refs[0], st.refs[1]] as [number, number], cis: st.cis } } : {}) }];
  });
  const written = smilesWritten(atoms, bonds, 0, { groups });
  const order = written.order.map((i) => shownAs(drawn.atoms[i].id));
  // (a ring's marks each say its one face: said by none of them, the ring is not written)
  const centresLeft = written.unwritten.centres.filter((i) => !byAtoms?.marks.has(drawn.atoms[i].id));
  const unsaid = new Set(written.unwritten.centres.map((i) => drawn.atoms[i].id));
  const ringsLeft = byAtoms ? [...byAtoms.left, ...facesShown(stood).flatMap(({ ring }) => (ring.some((a) => byAtoms.marks.has(a)) && ring.every((a) => !byAtoms.marks.has(a) || unsaid.has(a)) ? [ring] : []))] : [];
  // (what the drawing states and the text does not write, by atom and bond as drawn: a centre not written - in an AND or OR group, on a
  //  label, or one the writer cannot state - one whose wedges do not read, a double bond not written, and each axis's and odd cumulene's
  //  bonds, which no SMILES writes; a bond within a label by the label's atom)
  const leftAtoms = new Set<number>([
    ...input.atoms.flatMap((a, i) => (a.tetra && (grouped.has(i) || !atoms[i].tetra || written.unwritten.centres.includes(i)) ? [shownAs(drawn.atoms[i].id)] : [])),
    ...unread.map(shownAs),
    ...ringsLeft.flat().map(shownAs),
  ]);
  const leftBonds = new Set<number>();
  const leftBond = (id: number, a: number) => (id > 0 ? leftBonds.add(counted?.bondOf.get(id) ?? id) : leftAtoms.add(shownAs(a)));
  for (const k of written.unwritten.bonds) leftBond(bondIds[k], drawn.atoms[bonds[k].a1].id);
  for (const unit of [...(input.axes ?? []), ...(input.cumulated ?? [])]) for (const b of runBetween(drawn, drawn.atoms[unit.atoms[0]].id, drawn.atoms[unit.atoms[1]].id)) leftBond(b.id, b.a);
  const unwritten = () => ({ atoms: [...leftAtoms].sort((p, q) => p - q), bonds: [...leftBonds].sort((p, q) => p - q) });
  const notWritten =
    unread.length > 0 ||
    ringsLeft.length > 0 ||
    input.atoms.some((a, i) => a.tetra && (grouped.has(i) || !atoms[i].tetra)) ||
    centresLeft.length > 0 ||
    written.unwritten.bonds.length > 0 ||
    !!input.axes?.length ||
    !!input.cumulated?.length;
  const arranged = [...(input.arrangements ?? []), ...(input.shaped ?? [])];
  if (notWritten || !arranged.length) return { smiles: written.text, left: notWritten, order, unwritten: unwritten() };
  // (a metal's donors across from each other, where they say something: cisplatin's, not PtCl4 2-'s, which every pairing writes alike -
  //  and how five or six stand, whole: a hand, a bipyramid's axis)
  const { arrangements: _said, shaped: _whole, ...plain } = input;
  const left = identityText(input) !== identityText(plain);
  if (left) for (const m of arranged) leftAtoms.add(shownAs(drawn.atoms[m.metal].id));
  return { smiles: written.text, left, order, unwritten: unwritten() };
}

/**
 * A structure drawn, written (`drawnWritten`): its SMILES; whether the drawing states a configuration the SMILES does not write
 * (`left`), and which (`unwritten`: atoms and bonds by id); and the atoms in the order the SMILES writes them, by id (`order`) - an
 * atom written out of a label (OH's O is the label's own atom; Ph's six carbons) by the label's atom, once for each atom written.
 */
export type DrawnWritten = {
  smiles: string;
  left: boolean;
  order: number[];
  unwritten: { atoms: number[]; bonds: number[] };
  /** Why nothing is written: a repeat unit whose count is not stated, or that cannot be written out - in a sentence's end. */
  why?: string;
};

/** The drawing as its SMILES writes it (`stood`), with its hydrogens - and, of a structure with a ring bound to a metal face-on whose groups make its two faces unlike, drawn with its front edge, that structure bound atom by atom, each of the ring's marked (chem/facesDrawn). */
function ringsByAtoms(given: Model, from?: Map<number, number>) {
  const stood = lentFormDrawn(labelsDrawnOut(given, from));
  const hs = undrawnHydrogens(stood);
  return { stood, hs, byAtoms: boundByAtoms(stood, facesShown(stood), (id) => hs.get(id) ?? 0) };
}

/** Whether a drawing has a bond to a whole ring, a chain or a double bond that its SMILES does not write as bonds to its atoms (`drawnWritten`): a ferrocene's iron to its rings. */
export function wholeRingLeft(given: Model): boolean {
  if (!given.bonds.some((b) => b.endpoints?.length)) return false;
  const { stood, byAtoms } = ringsByAtoms(given);
  return (byAtoms?.model ?? stood).bonds.some((b) => b.endpoints?.length);
}

/** A structure drawn as SMILES, as Meno writes it from the drawing (`drawnWritten`). */
export const drawnSmiles = (drawn: Model): string => drawnWritten(drawn).smiles;

/** Whether a structure's drawing carries stereo that its SMILES from the drawing does not write (`drawnWritten`). */
export const drawnStereo = (drawn: Model): boolean => drawnWritten(drawn).left;

/** A structure drawn as SMILES to be copied (`drawnWritten`), and the atoms at which the drawing states stereo it does not write, a bond by its two ends. */
export function smilesToCopy(drawn: Model): { smiles: string; left: number[] } {
  const { smiles, unwritten } = drawnWritten(drawn);
  return { smiles, left: [...new Set([...unwritten.atoms, ...drawn.bonds.flatMap((b) => (unwritten.bonds.includes(b.id) ? [b.a, b.b] : []))])] };
}

/**
 * The bonds of an axis or a run of cumulated double bonds between its two end atoms `p` and `q`: the bond between them, where they
 * are bonded (a biaryl's), else the double bonds that run from one to the other (an allene's two, a butatriene's three).
 */
function runBetween(m: Model, p: number, q: number): Model["bonds"] {
  const direct = m.bonds.find((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p));
  if (direct) return [direct];
  // (out from p along double bonds, each atom reached by the bond it was reached by, until q is)
  const by = new Map<number, Model["bonds"][number]>();
  const reached = new Set([p]);
  for (let edge = [p]; edge.length && !reached.has(q); ) {
    const next: number[] = [];
    for (const b of m.bonds) {
      if (b.order !== 2) continue;
      for (const [from, to] of [[b.a, b.b], [b.b, b.a]] as const) {
        if (!edge.includes(from) || reached.has(to)) continue;
        reached.add(to);
        by.set(to, b);
        next.push(to);
      }
    }
    edge = next;
  }
  const out: Model["bonds"] = [];
  for (let at = q; by.has(at); ) {
    const b = by.get(at)!;
    out.push(b);
    at = b.a === at ? b.b : b.a;
  }
  return reached.has(q) ? out : [];
}
