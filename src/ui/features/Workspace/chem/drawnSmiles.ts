/**
 * A structure drawn, as Meno writes it as SMILES (docs/WORKFLOWS.md, *A
 * structures set as a table*): the one text the structures table, and what
 * a conversation is told of a structure, take of a drawing.
 */
import { chargeInAll } from "../../../../lib/chem/chargeWritten";
import { allylEndsSet } from "../../../../lib/chem/perception/allylEnds";
import { blockWritten } from "../../../../lib/chem/smilesBlock";
import { smilesWritten, type SmilesAtomOut, type SmilesBond } from "../../../../lib/chem/smiles";
import { groupsParted, identityText, type IdentityInput } from "../../../../lib/chem/identity";
import { partsOf } from "../../../../lib/chem/perception/parts";
import { metal } from "../../../../lib/chem/perception/elements";
import { smallestRings } from "../../../../lib/chem/perception/rings";
import { octahedronOf } from "../../../../lib/chem/perception/polyhedral";
import type { Standing } from "../../../../lib/chem/smilesStereo";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Model } from "../store/types";
import { readIn, undrawnHydrogens } from "./drawing";
import { boundByAtoms, facesShown, onlyInRing, ringsBound } from "./facesDrawn";
import { linesToMiddles, MIDDLE_WHY, middleLeft } from "./etaLines";
import { labelRead, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { rAtomTyped } from "../../../../lib/chem/rNumbers";
import { unitsWritten } from "./repeatUnits";
import { faceOnInputOf, identityInputOf, labelsDrawnOut, lentFormDrawn, squareStated, withGroups } from "./identityOf";
import { isQuadruple, ofTheStructure } from "../../../../lib/chem/perception/graph";
import { lentBond } from "../../../../lib/chem/perception/lentBond";
import { centresStatingNothingDropped } from "../utils/centresStated";

/**
 * A structure drawn as SMILES, as Meno writes it from the drawing, and
 * whether the drawing carries stereo that it does not write. Written: its
 * constitution, bonds in Kekulé form, each atom's hydrogens as Meno counts
 * them, a label that stands for a group - OH, Ph, NO2, Boc - as the
 * group's atoms (`labelsDrawnOut`, as the drawing's identity reads it) -
 * and one that names a ligand bound to a metal face-on, Cp, Cp*, allyl or
 * cod on an iron, bound by each of the atoms it is bound by -, one
 * that names none - an R group, any other text, an Ar on a bond (lib/chem/symbolOnBonds) - as "*", with its charge where it says one ([*-] for Nu-); a lent bond, an
 * arrow or a coordination line, in its one form (`lentFormDrawn`): between
 * two main-group atoms a single bond with its charges, Me3N->O as
 * C[N+](C)(C)[O-], and to a metal `->` from its donor, its two atoms in
 * brackets with their hydrogens, a carbonyl on a nickel drawn Ni<-C#O as
 * [Ni]<-[C]#O; a hydrogen bond
 * not, being no bond of the structure (`ofTheStructure`), so that the
 * molecules it joins are written apart, after a dot; and each wedged
 * centre's @ or @@ and each double bond's cis or
 * trans, one of an alkene or a chain on a metal too, however it is bound
 * there (`alkenesOnMetals`), an allene's hand and an odd cumulene's cis or trans, as Meno
 * reads them of the drawing (`identityInputOf`, as a
 * structure's identity does); and how the donors of a centre of four, five
 * or six stand, where that tells one compound from another (`standings`):
 * cisplatin's @SP, a mirror image's @OH, a bipyramid's @TB - PtCl4 2-, which
 * every pairing writes alike, with none. Not written, and said (`left`): a
 * biaryl's axis, which SMILES has no mark for, a square pyramid, a plain X at a
 * metal not surely square planar, an octahedron
 * whose mirror image is another compound and not stated, where its donors
 * across tell something, centres drawn in an AND or OR group
 * (a SMILES would state one configuration of them), wedges that do not
 * read or state nothing - a tert-butyl's carbon drawn with a wedge and a
 * hash, two of its groups alike (`statingNothing`) -, the side a group is on
 * of an allyl's end on a metal, syn or anti (lib/chem/perception/allylEnds), where that end has no double bond in the text, and any centre or double bond the writer cannot state
 * (lib/chem/smiles `smilesWritten`) - but not a C=O whose O a metal is bound to, which has no cis or trans to state. An atom mapped to a reaction's atom
 * is written with its map number in its bracket ([CH3:1]). A repeat unit
 * is written as often as its count says (chem/repeatUnits); where that is
 * not stated, or it cannot be, nothing is, and why is said (`why`) - or,
 * `units` "as drawn", it is written once: for what is to write the drawing
 * again, never for what says which compound it is - and with no centre's
 * donors, no axis and no odd cumulene's cis or trans, which a rewrite does not draw again (conversation/rewriteDraft).
 * A ring, a chain or a double bond bound to a metal at its middle is written
 * as the same compound drawn with a line to each of its atoms is
 * (./etaLines): one text for ferrocene, either way. A bond to the middle of
 * atoms that no metal is bound to so has none, and why is said; nor has a
 * label whose formula does not say what holds its metals together
 * (`metalsWhy`): Pd2(dba)3 is one compound, never two.
 * With `block`, a text to be copied: a structure with a centre in an AND or OR group, or with a numbered R, has the block between bars
 * after it that says so (lib/chem/smilesBlock), and those centres their marks; any other the same text without one. What compares
 * structures by their SMILES, or keeps one as a key, asks for none.
 */
export function drawnWritten(given: Model, units: "counted" | "as drawn" = "counted", block = false): DrawnWritten {
  if (!given.atoms.length) return { smiles: "", left: false, order: [], unwritten: { atoms: [], bonds: [] } };
  const counted = units === "counted" ? unitsWritten(given) : null;
  if (counted && "why" in counted) return { smiles: "", left: false, order: [], unwritten: { atoms: [], bonds: [] }, why: counted.why };
  const held = counted && metalsWhy(given);
  if (held) return { smiles: "", left: false, order: [], unwritten: { atoms: [], bonds: [] }, why: held };
  const part = counted?.model ?? given;
  // (each atom drawn out of a label, by the label's atom: the atom it is drawn in - and each of a repeat unit's copies by the atom it is a copy of)
  const from = new Map<number, number>();
  const { stood, hs, byAtoms } = ringsByAtoms(part, from);
  // (a ring, a chain or a double bond bound at its middle: a line to each of its atoms, as it is drawn by hand)
  const before = byAtoms?.model ?? stood;
  const drawn = linesToMiddles(before);
  if (counted && middleLeft(drawn)) return { smiles: "", left: false, order: [], unwritten: { atoms: [], bonds: [] }, why: MIDDLE_WHY };
  const shownAs = (id: number) => {
    const at = from.get(id) ?? id;
    return counted?.atomOf.get(at) ?? at;
  };
  const index = new Map(drawn.atoms.map((a, i) => [a.id, i]));
  const read = identityInputOf(drawn);
  // (an atom of a ring bound face-on has no mark for its ring's being drawn in depth, or with an edge in front: which face the metal is on is
  //  said of the ring, by `byAtoms`, or not at all - none on a ferrocene's CH's. A wedge drawn from one out of the ring is its own)
  const rings = ringsBound(stood);
  const only = onlyInRing(stood);
  const inRing = new Set(rings.flat().filter((id) => byAtoms?.ringAtoms.has(id) || only.has(id)));
  // (nor is anything left out where such a wedge does not read: it is only the ring's depth)
  const unread = read.unread.filter((id) => !inRing.has(id));
  const asRead = inRing.size ? { ...read.input, atoms: read.input.atoms.map((a, i) => (inRing.has(drawn.atoms[i].id) ? { ...a, tetra: undefined } : a)) } : read.input;
  // (a centre whose groups' places tell nothing has no mark: said where a wedge of its own is drawn, and not where a ring drawn in perspective alone gives it)
  const nothing = statingNothing(asRead);
  const wedged = new Set(nothing.size ? drawn.bonds.flatMap((b) => (b.stereo ? [index.get(b.narrow ?? b.a)] : [])) : []);
  const input = nothing.size ? { ...asRead, atoms: asRead.atoms.map((a, i) => (nothing.has(i) && !wedged.has(i) ? { ...a, tetra: undefined } : a)) } : asRead;
  // (the AND and OR groups its centres are drawn in: the atoms' own marks, as a structure's identity takes them)
  const groups = withGroups(input, drawn).groups ?? [];
  // (in a block, a centre's own @ says the one hand drawn, and its group what that stands for: an axis's ends have no @ for a group to be of)
  const inBlock = new Set(block ? groups.flatMap((g) => g.atoms.filter((i) => input.atoms[i]?.tetra)) : []);
  const grouped = new Set(groups.flatMap((g) => g.atoms.filter((i) => !inBlock.has(i))));
  const { tells, stands } = standings(input, (m) => squareStated(drawn, m));
  const el = readIn(drawn);
  const atoms: SmilesAtomOut[] = drawn.atoms.map((a, i) => {
    const mark = byAtoms?.marks.get(a.id);
    const tetra = mark ? { neighbours: mark.neighbours.map((n) => (n === -1 ? -1 : index.get(n)!)), volume: mark.volume } : nothing.has(i) ? undefined : input.atoms[i]?.tetra;
    return isElementSymbol(el(a))
      ? {
          el: a.el,
          hs: hs.get(a.id) ?? 0,
          ...(a.charge ? { charge: a.charge } : {}),
          ...(a.isotope ? { isotope: a.isotope } : {}),
          ...(a.map ? { cls: a.map } : {}),
          ...(tetra ? { tetra: { neighbours: [...tetra.neighbours], volume: tetra.volume } } : {}),
          ...(units === "counted" && stands.has(i) ? { stands: stands.get(i)! } : {}),
        }
      : // (its charge with it, set at it or written in its letters: the star stands for all of the label)
        { el: "*", hs: 0, ...(starCharge(a) ? { charge: starCharge(a) } : {}) };
  });
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const stated = new Map([...input.bonds, ...alkenesOnMetals(before, index)].flatMap((b) => (b.stereo ? [[pair(b.a, b.b), b.stereo] as const] : [])));
  // (each bond written, by its id on the drawing)
  const bondIds: number[] = [];
  const all = drawn.bonds.flatMap((b): SmilesBond[] => {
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
  // (a C=O whose O a metal is bound to has no cis or trans, however it lies: a bridging acetate's)
  const heldByMetals = (i: number) => oxygenOnMetals(i, all, (k) => el(drawn.atoms[k]));
  const bonds = all.map((b) => ({ ...b, cisTrans: heldByMetals(b.a1) || heldByMetals(b.a2) ? undefined : b.cisTrans }));
  // (each axis and odd cumulene, but where it is to write the drawing again, as a centre's donors)
  const { axes = [], cumulated = [] } = input;
  const written = smilesWritten(atoms, bonds, 0, { groups: inBlock.size ? groups.map((g) => ({ atoms: g.atoms.filter((i) => grouped.has(i)) })) : groups, ...(units === "counted" ? { axes, cumulated } : {}) });
  const runsLeft = units === "counted" ? [...(written.unwritten.axes ?? []).map((k) => axes[k]), ...(written.unwritten.cumulated ?? []).map((k) => cumulated[k])] : [...axes, ...cumulated];
  const order = written.order.map((i) => shownAs(drawn.atoms[i].id));
  // (a ring's marks each say its one face: said by none of them, the ring is not written)
  const centresLeft = written.unwritten.centres.filter((i) => !byAtoms?.marks.has(drawn.atoms[i].id));
  const unsaid = new Set(written.unwritten.centres.map((i) => drawn.atoms[i].id));
  const ringsLeft = byAtoms ? [...byAtoms.left, ...facesShown(stood).flatMap(({ ring }) => (ring.some((a) => byAtoms.marks.has(a)) && ring.every((a) => !byAtoms.marks.has(a) || unsaid.has(a)) ? [ring] : []))] : [];
  // (what the drawing states and the text does not write, by atom and bond as drawn: a centre not written - in an AND or OR group, on a
  //  label, or one the writer cannot state - one whose wedges do not read, a double bond not written, and the bonds of
  //  each axis and odd cumulene not written; a bond within a label by the label's atom)
  const saysStanding = (m: number) => !!atoms[m].stands && !written.unwritten.centres.includes(m);
  const standingLeft = tells.filter((m) => !saysStanding(m) && !fourInOneRing(input, m));
  // (a square drawn with two wedges and two hashes, which state no configuration but how its groups stand: read, where that is written)
  const notRead = unread.filter((id) => !saysStanding(index.get(id)!));
  const leftAtoms = new Set<number>([
    ...standingLeft.map((m) => shownAs(drawn.atoms[m].id)),
    ...input.atoms.flatMap((a, i) => (a.tetra && (grouped.has(i) || !atoms[i].tetra || written.unwritten.centres.includes(i)) ? [shownAs(drawn.atoms[i].id)] : [])),
    ...notRead.map(shownAs),
    ...ringsLeft.flat().map(shownAs),
  ]);
  // (which side of an allyl's end its group is on, on a metal: said by the marks of its double bond, where that end has it, else by none)
  const byDouble = new Set(bonds.flatMap((b, k) => (b.cisTrans && !written.unwritten.bonds.includes(k) ? [b.a1, b.a2] : [])));
  const endsLeft = [...allylEndsSet(input, new Map(input.bonds.flatMap((b, k) => (b.allyl ? [[k, b.allyl] as const] : []))))].filter((i) => !byDouble.has(i) && input.bonds.some((b) => b.allyl && (b.a === i || b.b === i)));
  for (const i of endsLeft) leftAtoms.add(shownAs(drawn.atoms[i].id));
  const doublesLeft = written.unwritten.bonds;
  const leftBonds = new Set<number>();
  const leftBond = (id: number, a: number) => (id > 0 ? leftBonds.add(counted?.bondOf.get(id) ?? id) : leftAtoms.add(shownAs(a)));
  for (const k of doublesLeft) leftBond(bondIds[k], drawn.atoms[bonds[k].a1].id);
  for (const unit of runsLeft) for (const b of runBetween(drawn, drawn.atoms[unit.atoms[0]].id, drawn.atoms[unit.atoms[1]].id)) leftBond(b.id, b.a);
  const left =
    notRead.length > 0 ||
    ringsLeft.length > 0 ||
    endsLeft.length > 0 ||
    input.atoms.some((a, i) => a.tetra && (grouped.has(i) || !atoms[i].tetra)) ||
    centresLeft.length > 0 ||
    standingLeft.length > 0 ||
    doublesLeft.length > 0 ||
    runsLeft.length > 0;
  // (the block's atoms, by their places in the text: each centre written in its group, each R its number)
  const place = new Map(written.order.map((i, k) => [i, k]));
  const said = new Set([...inBlock].filter((i) => !written.unwritten.centres.includes(i) && atoms[i].tetra));
  const rs = new Map(block ? drawn.atoms.flatMap((a, i) => (numberOfR(a) ? [[place.get(i)!, numberOfR(a)!] as const] : [])) : []);
  const beside = blockWritten(written.order.length, { groups: groups.map((g) => ({ kind: g.kind, atoms: g.atoms.flatMap((i) => (said.has(i) ? [place.get(i)!] : [])) })), rs });
  return { smiles: beside ? `${written.text} ${beside}` : written.text, left, order, unwritten: { atoms: [...leftAtoms].sort((p, q) => p - q), bonds: [...leftBonds].sort((p, q) => p - q) } };
}

/** The number of an R atom that has one, R1 or R12; none for a plain R, and none for one that is either of two, which the block has no word for. */
const numberOfR = (a: Pick<Model["atoms"][number], "el" | "rgroups">): number | null => {
  const numbers = a.rgroups ?? rAtomTyped(a.el) ?? [];
  return numbers.length === 1 && numbers[0] > 0 ? numbers[0] : null;
};

/**
 * The double bonds of the alkenes and chains `m` has on a metal, by their atoms' places in the text (`index`), with the cis or trans the
 * drawing states of them: read, as its identity is, with each such ligand bound by its middle (./identityOf `faceOnInputOf`). Bound by
 * lines to its atoms, as a text has it, a C=C is in a ring of three with its metal, of which none is read.
 */
function alkenesOnMetals(m: Model, index: ReadonlyMap<number, number>): IdentityInput["bonds"] {
  const el = readIn(m);
  if (!m.atoms.some((a) => metal.has(el(a)))) return [];
  const at = (i: number) => index.get(m.atoms[i]?.id);
  return faceOnInputOf(m).input.bonds.flatMap((b) => {
    if (!b.stereo) return [];
    const [p, q, r, s] = [b.a, b.b, ...b.stereo.refs].map(at);
    return p == null || q == null || r == null || s == null ? [] : [{ ...b, a: p, b: q, stereo: { ...b.stereo, refs: [r, s] as const } }];
  });
}

/**
 * What `ask` says of each structure of `input` alone (lib/chem/perception/parts), with the structure's atoms by their places in `input`:
 * what a configuration tells, it tells of its own structure, whatever stands beside it - and asked of several at once, the search for
 * which of them is which grows with every one alike. Structures alike, by what is said of them and by `also`, are asked once.
 */
function eachAlone<T>(input: IdentityInput, ask: (own: IdentityInput, atoms: readonly number[]) => T, also: (atoms: readonly number[]) => unknown = () => null): { atoms: number[]; said: T }[] {
  const known = new Map<string, T>();
  return partsOf(input).map(({ atoms, own }) => {
    const key = JSON.stringify([own.atoms, own.bonds, own.axes, own.cumulated, own.arrangements, own.shaped, also(atoms)]);
    if (!known.has(key)) known.set(key, ask(own, atoms));
    return { atoms, said: known.get(key)! };
  });
}

/** The centres of `input` whose configuration states nothing (utils/centresStated): two groups alike, and the structure the same without it. Asked only where one has groups its constitution does not part. */
function statingNothing(input: IdentityInput): Set<number> {
  if (!input.atoms.some((a) => a.tetra)) return new Set();
  return new Set(eachAlone(input, statingNothingAlone).flatMap(({ atoms, said }) => said.map((k) => atoms[k])));
}

/** `statingNothing`, of one structure. */
function statingNothingAlone(input: IdentityInput): number[] {
  const parted = groupsParted(input);
  const asked = input.atoms.flatMap((a, i) => (a.tetra && !parted(i) ? [i] : []));
  if (!asked.length) return [];
  const stated = centresStatingNothingDropped(input, input.atoms).atoms;
  return asked.filter((i) => !stated[i].tetra);
}

/**
 * The centres of four, five and six whose donors' places, as `input` states them, tell one compound from another - asked of identity, and
 * of two that tell only together, both (`tells`) - and how the donors of each stand for a SMILES's mark (`stands`): as stated whole; four
 * by which lie across, at a metal that is `square` planar beyond doubt (./identityOf `squareStated`); and six of which only that is stated,
 * in the one hand or the other where the two are one compound, as cis-[CoCl2(NH3)4]+'s are. Where they are two, neither is stated, and
 * it has no mark. Each structure's are asked of it alone (`eachAlone`).
 */
export function standings(input: IdentityInput, square: (metal: number) => boolean): { tells: number[]; stands: Map<number, Standing> } {
  const squares = new Set(metalsStated(input).filter(square));
  const each = eachAlone(input, (own, atoms) => standingsAlone(own, (m) => squares.has(atoms[m])), (atoms) => atoms.flatMap((a, k) => (squares.has(a) ? [k] : [])));
  return {
    tells: each.flatMap(({ atoms, said }) => said.tells.map((m) => atoms[m])),
    stands: new Map(each.flatMap(({ atoms, said }) => [...said.stands].map(([m, x]) => [atoms[m], standingAt(x, atoms)] as const))),
  };
}

/**
 * Whether metal `m`'s four donors are all of one ring that holds it, a porphyrin's N or a cyclam's: the ring says which lie across, and a
 * plain cross there is no tetrahedral metal's drawing, as it may be at any other (./identityOf `squareStated`) - nothing is left unsaid.
 */
function fourInOneRing(input: IdentityInput, m: number): boolean {
  const donors = input.arrangements?.find((x) => x.metal === m)?.pairs.flat() ?? [];
  if (donors.length !== 4) return false;
  const rings = smallestRings(input.atoms.length, input.bonds.flatMap(({ a, b }) => (metal.has(input.atoms[a].el) || metal.has(input.atoms[b].el) ? [] : [[a, b] as const])));
  return rings.some((ring) => donors.every((d) => ring.includes(d)));
}

/** The metals of `input` whose donors' places it states, each once. */
const metalsStated = (input: IdentityInput): number[] => [...new Set([...(input.arrangements ?? []), ...(input.shaped ?? [])].map((x) => x.metal))];

/** `stands`, said of a structure alone, by its atoms' places in the whole. */
const standingAt = (stands: Standing, atoms: readonly number[]): Standing =>
  "pairs" in stands ? { ...stands, metal: atoms[stands.metal], pairs: stands.pairs.map(([p, q]) => [atoms[p], atoms[q]] as const) } : { ...stands, metal: atoms[stands.metal], sites: stands.sites.map((d) => (d < 0 ? d : atoms[d])) };

/** `standings`, of one structure. */
function standingsAlone(input: IdentityInput, square: (metal: number) => boolean): { tells: number[]; stands: Map<number, Standing> } {
  const stands = new Map<number, Standing>();
  const metals = metalsStated(input);
  const without = (of: IdentityInput, left: readonly number[]): IdentityInput => ({
    ...of,
    arrangements: of.arrangements?.filter((x) => !left.includes(x.metal)),
    shaped: of.shaped?.filter((x) => !left.includes(x.metal)),
  });
  const whole = metals.length ? identityText(input) : "";
  if (!metals.length || identityText(without(input, metals)) === whole) return { tells: [], stands };
  let said = input;
  const tells = metals.filter((m) => {
    const others = without(said, [m]);
    if (metals.length > 1 && identityText(others) === whole) said = others;
    return said !== others;
  });
  for (const m of tells) {
    const stated = said.shaped?.find((x) => x.metal === m);
    const across = said.arrangements?.find((x) => x.metal === m);
    if (stated) stands.set(m, stated);
    else if (across?.pairs.length === 2) {
      if (square(m)) stands.set(m, across);
    } else if (across?.pairs.length === 3) {
      const one = octahedronOf(m, across.pairs);
      const handed = { ...said, shaped: [...(said.shaped ?? []), one] };
      if (identityText(handed) !== whole) continue;
      stands.set(m, one);
      said = handed;
    }
  }
  return { tells, stands };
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
  /** Why nothing is written: a repeat unit whose count is not stated, or that cannot be written out; a bond to the middle of several atoms; a label that does not say what holds its metals together - in a sentence's end. */
  why?: string;
};

/** The charge of a label written as a star: the one set at it, else the one its letters say; none where they do not tell what it comes to (`chargeInAll`). */
const starCharge = (a: Model["atoms"][number]): number => a.charge || (a.list ? 0 : (chargeInAll(a.el) ?? 0));

/** The drawing as its SMILES writes it (`stood`), with its hydrogens - and, of a structure with a ring bound to a metal face-on whose groups make its two faces unlike, drawn with its front edge, that structure bound atom by atom, each of the ring's marked (chem/facesDrawn). */
function ringsByAtoms(given: Model, from?: Map<number, number>) {
  const stood = lentFormDrawn(labelsDrawnOut(given, from));
  const hs = undrawnHydrogens(stood);
  return { stood, hs, byAtoms: boundByAtoms(stood, facesShown(stood), (id) => hs.get(id) ?? 0) };
}

/** Whether atom `i` is an O every other atom of which, but what it is double-bonded to, is a metal: a carbonyl's, bound by its pair - its C=O has no cis or trans, however it lies (a bridging acetate's). */
export const oxygenOnMetals = (i: number, bonds: readonly SmilesBond[], el: (i: number) => string): boolean =>
  el(i) === "O" && bonds.every((b) => (b.a1 !== i && b.a2 !== i) || b.order === 2 || metal.has(el(b.a1 === i ? b.a2 : b.a1)));

/** Why a drawing with a label of several metals whose formula does not say which ligands hold them together - Pd2(dba)3, read in pieces to be counted by (lib/chem/ligands `untold`) - has no SMILES, in a sentence's end: null where it has none such. */
export function metalsWhy(given: Model): string | null {
  const beside = standingBeside(given);
  const untold = [...new Set(given.atoms.filter((a) => !a.abbrev && !a.list && !isElementSymbol(a.el) && labelRead(a, beside(a.id))?.untold).map((a) => a.el))];
  if (!untold.length) return null;
  return untold.length === 1 ? `the formula ${untold[0]} does not say which ligands hold its metals together` : `the formulas ${untold.join(", ")} do not say which ligands hold their metals together`;
}

/** A structure drawn as SMILES, as Meno writes it from the drawing (`drawnWritten`). */
export const drawnSmiles = (drawn: Model): string => drawnWritten(drawn).smiles;

/** Whether a structure's drawing carries stereo that its SMILES from the drawing does not write (`drawnWritten`). */
export const drawnStereo = (drawn: Model): boolean => drawnWritten(drawn).left;

/** A structure drawn as SMILES to be copied (`drawnWritten`), and the atoms at which the drawing states stereo it does not write, a bond by its two ends; `why`, where it has none, in a sentence's end. `block` false, without the block after it: one of a reaction's, whose atoms a block would count through the whole text. */
export function smilesToCopy(drawn: Model, block = true): { smiles: string; left: number[]; why?: string } {
  const { smiles, unwritten, why } = drawnWritten(drawn, "counted", block);
  return { ...(why ? { why } : {}), smiles, left: [...new Set([...unwritten.atoms, ...drawn.bonds.flatMap((b) => (unwritten.bonds.includes(b.id) ? [b.a, b.b] : []))])] };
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
