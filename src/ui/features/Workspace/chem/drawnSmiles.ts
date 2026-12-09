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
import { identityInputOf, labelsDrawnOut, lentFormDrawn, withGroups } from "./identityOf";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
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
 * is written with its map number in its bracket ([CH3:1]).
 */
export function drawnWritten(given: Model): { smiles: string; left: boolean } {
  if (!given.atoms.length) return { smiles: "", left: false };
  const drawn = lentFormDrawn(labelsDrawnOut(given));
  const index = new Map(drawn.atoms.map((a, i) => [a.id, i]));
  const hs = undrawnHydrogens(drawn);
  const { input, unread } = identityInputOf(drawn);
  // (the AND and OR groups its centres are drawn in: the atoms' own marks, as a structure's identity takes them)
  const groups = withGroups(input, drawn).groups ?? [];
  const grouped = new Set(groups.flatMap((g) => g.atoms));
  const atoms: SmilesAtomOut[] = drawn.atoms.map((a, i) => {
    const tetra = input.atoms[i]?.tetra;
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
  const bonds = drawn.bonds.flatMap((b): SmilesBond[] => {
    if (!ofTheStructure(b)) return [];
    const a1 = index.get(b.a);
    const a2 = index.get(b.b);
    if (a1 == null || a2 == null) return [];
    const st = stated.get(pair(a1, a2));
    // (a bond that stays lent: an arrow from its donor, `a`, in the form)
    if (lentBond(b)) return [{ a1, a2, order: 1, coordination: true }];
    return [{ a1, a2, order: b.order, ...(st ? { cisTrans: { refs: [st.refs[0], st.refs[1]] as [number, number], cis: st.cis } } : {}) }];
  });
  const written = smilesWritten(atoms, bonds, 0, { groups });
  const notWritten =
    unread.length > 0 ||
    input.atoms.some((a, i) => a.tetra && (grouped.has(i) || !atoms[i].tetra)) ||
    written.unwritten.centres.length > 0 ||
    written.unwritten.bonds.length > 0 ||
    !!input.axes?.length ||
    !!input.cumulated?.length;
  if (notWritten || !input.arrangements?.length) return { smiles: written.text, left: notWritten };
  // (a metal's donors across from each other, where they say something: cisplatin's, not PtCl4 2-'s, which every pairing writes alike)
  const { arrangements: _said, ...plain } = input;
  return { smiles: written.text, left: identityText(input) !== identityText(plain) };
}

/** A structure drawn as SMILES, as Meno writes it from the drawing (`drawnWritten`). */
export const drawnSmiles = (drawn: Model): string => drawnWritten(drawn).smiles;

/** Whether a structure's drawing carries stereo that its SMILES from the drawing does not write (`drawnWritten`). */
export const drawnStereo = (drawn: Model): boolean => drawnWritten(drawn).left;
