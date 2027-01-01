/**
 * What a SMILES's atoms and bonds mean, the last of the reader's three steps (./smiles `readSmiles`): an unwritten bond between two
 * rings made single, its lent bonds put in Meno's one form, the five-bond nitrogens Meno reads charge-separated, its aromatic bonds
 * given single and double bonds (./perception/kekule), every atom's H, its atoms with more bonds than they take refused, and its stereo
 * marks read (./smilesStereo) - and what of them the drawing does not show, said. Each fault is found with its place; the first in the
 * text is the one given. Nothing here is any program's.
 */
import type { Axial, Cumulated } from "../layout/stereo";
import { isMetal } from "../layout/perceive";
import { elementOf } from "./elements";
import { lonePairCentres } from "./lonePairCentres";
import { implicitHydrogens } from "./molecule";
import { arrangedCentre, metal } from "./perception/elements";
import type { Polyhedral } from "./perception/polyhedral";
import { ringsFaceOn, ringsUnlike, senseMarked } from "./perception/faceHands";
import { bondingPairs, isQuadruple } from "./perception/graph";
import { mostRead, NORMAL_VALENCES, valenceOrder } from "./perception/hydrogens";
import { kekulized, kekulizedBySystem, outsideRingRefused, outsideRingSaid, systemLeft } from "./perception/kekule";
import { symmetryClasses } from "./perception/symmetry";
import { lentForm } from "./perception/lentBond";
import { overBonded } from "./perception/overBonded";
import { runsOf } from "./perception/stereo/runs";
import type { MarkedArrangement, SmilesAtom, SmilesBond } from "./smiles";
import { SmilesError, type Place } from "./smilesError";
import type { Graph } from "./smilesGraph";
import {
  CLASS_NEIGHBOURS,
  alleneAxis,
  handMatters,
  shapedBy,
  atomSaid,
  chelateAcross,
  configuration,
  neighboursSaid,
  pairsMarked,
  type StereoMark,
} from "./smilesStereo";
import { CHELATE_RING } from "./chelateRing";
import { chargedWithH, ordinal, typedRingRefused, withCharge } from "./smilesWhy";

/** A mark the drawing does not show, said in one sentence (SO-Q3, B): an atom's trigonal bipyramid, an octahedron's hand. */
export type NotShown = Place & { atom: number; said: string };

/** Whether an atom with more bonds than it takes is refused (`tooManyBonds`, SO-Q2, A), or read as written - a drawing's own text read back (./smiles `smilesWritten`). */
export type OverBondedRead = "refuse" | "read";
/**
 * Whether aromatic bonds that cannot be given single and double bonds as written are refused, or given them as a file's aromatic bonds
 * are (./perception/kekule: an atom left without its double bond read with an H) - a test of that step that builds its rings from a SMILES.
 */
export type AromaticRead = "refuse" | "lenient";

export type Meaning = {
  atoms: SmilesAtom[];
  bonds: SmilesBond[];
  axes: Axial[];
  cumulated: Cumulated[];
  arrangements: MarkedArrangement[];
  shaped: Polyhedral[];
  hydrogens: number[];
  orders: number[];
  marks: StereoMark[];
  notShown: NotShown[];
};

const ORGANIC = new Set(["B", "C", "N", "O", "P", "S", "F", "Cl", "Br", "I"]);

/** The hydrogens OpenSMILES gives an organic-subset atom written plainly, for bonds summing to `sum` (*Organic Subset*): the lowest normal valence at or above them. */
export function plainHydrogens(el: string, sum: number): number | null {
  const normal = NORMAL_VALENCES[el];
  if (!normal) return null;
  const v = normal.find((n) => n >= sum);
  return v == null ? 0 : v - sum;
}

/**
 * What `g`'s atoms and bonds mean, read from `text`; throws the first fault in the text. `overBondedRead` "read" keeps an atom with more
 * bonds than it takes as written; `aromaticRead` "lenient" gives aromatic bonds single and double bonds as a file's are given them.
 */
export function smilesMeaning(text: string, g: Graph, overBondedRead: OverBondedRead = "refuse", aromaticRead: AromaticRead = "refuse", attachmentClasses = false): Meaning {
  const { atoms, bonds } = g;
  const faults: SmilesError[] = [];
  // An unwritten bond between two aromatic atoms is aromatic only where it is in a ring of them (OpenSMILES, *Aromaticity*): one that
  // joins two rings - a biaryl written c1ccccc1c1ccccc1, 2,2'-bipyridine as c1ccc(nc1)c1ccccn1, or that bipyridine chelating a metal, its
  // two rings in a ring through the metal - is single, and each ring is its own system
  const bridges = aromaticBridges(atoms, bonds);
  // (the bonds of rings of lowercase atoms - aromatic ones, and single and double bonds written between two such atoms - and their atoms)
  const ringBond = bonds.map((b, k) => lowercaseEdge(atoms, b) && !bridges.has(k));
  const inRing = new Set(bonds.flatMap((b, k) => (ringBond[k] ? [b.a1, b.a2] : [])));
  for (const k of g.unwritten) if (bridges.has(k)) bonds[k] = { ...bonds[k], order: 1 };
  faults.push(...noRing(text, g, inRing));
  const sp3 = aromaticRead === "refuse" ? fourAtAromatic(atoms, bonds, g) : [];
  faults.push(...sp3);
  const carbonyls = carbonylLigands(atoms, bonds);
  if (bonds.some((b) => b.coordination)) lentRead(atoms, bonds);
  fiveBondNitrogen(atoms, bonds);
  // (its aromatic bonds given single and double bonds, where they can be as written - never with an H nobody wrote)
  const place = (at: readonly number[]): Place => {
    const from = Math.min(...at.map((a) => g.atomPlaces[a].at));
    const to = Math.max(...at.map((a) => g.atomPlaces[a].at + g.atomPlaces[a].length));
    return { at: from, length: to - from };
  };
  let orders = bonds.map((b) => b.order);
  if (!sp3.length && (bonds.some((b) => b.order === 4) || (aromaticRead === "refuse" && inRing.size))) {
    // (one kekulization for both the refusal and the orders, system by system where they are refused: the reader keeps its aromatic
    //  bonds, and asks only whether they can be given single and double bonds as written, and each atom's H)
    const k = aromaticRead === "refuse" ? kekulizedBySystem(atoms, bonds, inRing) : kekulized(atoms, bonds);
    const ring = aromaticRead === "refuse" ? systemLeft(bonds, k.left, (b) => ringBond[b]) : null;
    const radical = aromaticRead === "refuse" ? radicalAsWritten(atoms, bonds, k.orders, ring, inRing, attachmentClasses) : null;
    if (radical != null) faults.push(new SmilesError("ring-cannot-alternate", radicalSaid(radical, g.written[radical]), g.atomPlaces[radical], radical));
    else if (ring) faults.push(new SmilesError("ring-cannot-alternate", typedRingRefused(ring, chargedWithH(atoms, bonds)), place(ring), ring[0]));
    const outside = aromaticRead === "refuse" && "outside" in k && k.outside ? outsideRingRefused(atoms, bonds) : null;
    if (outside) faults.push(new SmilesError("aromatic-no-ring", outsideRingSaid(outside), place(outside), outside[0]));
    orders = k.orders;
  }
  // (each atom's H: a bracket's as written; a plain atom's by the valence its bonds leave - a P's or an S's step chosen by its bonds to
  //  non-metals alone, so a phosphine on a metal has none)
  const sum = atoms.map(() => 0);
  const toMetals = atoms.map(() => 0);
  bonds.forEach((b, k) => {
    const pairs = bondingPairs({ ...b, order: orders[k] });
    sum[b.a1] += pairs;
    sum[b.a2] += pairs;
    if (metal.has(atoms[b.a2].el)) toMetals[b.a1] += pairs;
    if (metal.has(atoms[b.a1].el)) toMetals[b.a2] += pairs;
  });
  const hydrogens = atoms.map((a, i) => a.hs ?? implicitHydrogens(a.el, sum[i], a.charge ?? 0, undefined, toMetals[i]));
  const stereo = stereoRead(g, hydrogens);
  faults.push(...stereo.faults);
  // (Meno's own rule after the specification's: at one place, a mark that cannot be read is said before too many bonds - C[C@](C)(C)(C)C)
  if (overBondedRead === "refuse") faults.push(...tooManyBonds(g, hydrogens, orders).filter((e) => !carbonyls.has(e.atom!)));
  // (the first fault in the text; at one place, the first found)
  if (faults.length) throw faults.reduce((p, q) => (q.at < p.at ? q : p));
  return { atoms, bonds, axes: stereo.axes, cumulated: stereo.cumulated, arrangements: stereo.arrangements, shaped: stereo.shaped, hydrogens, orders, marks: stereo.marks, notShown: stereo.notShown };
}

/**
 * The atoms written aromatic, in lowercase, that are in no ring of aromatic bonds (OpenSMILES, *Aromaticity*: an aromatic atom is
 * one of a ring). Where it is one letter after a capital that make an element together - Co, Cs, Sn, Pb, read as C and o - that
 * element, which is written in brackets.
 */
function noRing(text: string, g: Graph, ringed: ReadonlySet<number>): SmilesError[] {
  return g.atoms.flatMap((a, i) => {
    if (!a.aromatic || ringed.has(i)) return [];
    const at = g.atomPlaces[i];
    const before = g.atomPlaces[i - 1];
    const pair = text.slice(at.at - 1, at.at + 1);
    if (!g.bracket[i] && i > 0 && !g.bracket[i - 1] && before.length === 1 && before.at === at.at - 1 && elementOf(pair) != null)
      return [new SmilesError("needs-brackets", `${pair} is written in brackets: [${pair}]`, { at: at.at - 1, length: 2 }, i - 1)];
    return [new SmilesError("aromatic-no-ring", `${atomSaid(i, g.written[i])}, is written aromatic, in lowercase, but is in no ring of aromatic atoms`, at, i)];
  });
}

/**
 * A bond of a ring of lowercase atoms, if it is in a ring: an aromatic one (order 4), or a single or a double bond written between two
 * atoms written aromatic or `*` - c1cc-ccc1, c1=cc=cc=c1, c1cc-o-c1 - a ring bond all the same, as the specification's fluorene and
 * biphenylene write theirs.
 */
function lowercaseEdge(atoms: readonly SmilesAtom[], b: SmilesBond): boolean {
  const ringAtom = (i: number) => !!atoms[i].aromatic || atoms[i].el === "*";
  return b.order === 4 || ((b.order === 1 || b.order === 2) && !b.coordination && ringAtom(b.a1) && ringAtom(b.a2));
}

/**
 * An atom written aromatic, in lowercase, with four neighbours counting its own H - c1cc[cH2]c1, c1cc[n+](C)(C)c1, c1cc[nH2+]c1, and
 * plain or in brackets alike, O=s1(=O)cccc1 and c1ccp(=O)(C)c1 - which
 * no atom of an aromatic ring has (the specification: a lowercase atom is one in the sp2 configuration), each refused alike. A bond to a
 * metal is not counted.
 */
function fourAtAromatic(atoms: readonly SmilesAtom[], bonds: readonly SmilesBond[], g: Graph): SmilesError[] {
  const neighbours = atoms.map(() => 0);
  for (const b of bonds) {
    if (b.coordination || isMetal(atoms[b.a1].el) || isMetal(atoms[b.a2].el)) continue;
    neighbours[b.a1]++;
    neighbours[b.a2]++;
  }
  return atoms.flatMap((a, i) =>
    a.aromatic && neighbours[i] + (a.hs ?? 0) >= 4
      ? [new SmilesError("ring-cannot-alternate", `${atomSaid(i, g.written[i])}, is written aromatic, in lowercase, but has ${neighbours[i] + (a.hs ?? 0)} neighbours counting its H, and an atom of an aromatic ring has at most 3: write its ring in uppercase, with its single and double bonds`, g.atomPlaces[i], i)]
      : [],
  );
}

/**
 * The first atom in brackets of a ring of lowercase atoms that is left a bond short as written - a radical: c1cc[n+]cc1's N+ of three
 * bonds, c1cc[c]cc1's C; or, where the ring cannot alternate (`ring`), one that alternates it once it carries the H its brackets leave out
 * (c1cc[n]c1, c1cc[o+]c1). Its bond to a metal is counted as any other ([K][n]1cccc1, [Pt][n]1ccccc1 are not a bond short). Never a
 * `*`, nor, where the text is the ligand dictionary's (`attachmentClasses`), an atom with an atom class, which marks a ligand's atom that binds
 * a metal (./ligands: [c:1], a cyclometalating C, is a bond short for the metal it binds). (A question for the maintainer, built as
 * recommended and kept here alone: read each as the radical written, or refuse them alike; refused.)
 */
function radicalAsWritten(atoms: readonly SmilesAtom[], bonds: readonly SmilesBond[], orders: readonly number[], ring: readonly number[] | null, inRing: ReadonlySet<number>, attachmentClasses: boolean): number | null {
  const sum = atoms.map(() => 0);
  const neighbours = atoms.map(() => 0);
  bonds.forEach((b, k) => {
    for (const p of [b.a1, b.a2]) {
      sum[p] += bondingPairs({ ...b, order: orders[k] });
      neighbours[p]++;
    }
  });
  const bracketed = (i: number) => inRing.has(i) && !!atoms[i].aromatic && atoms[i].hs != null && atoms[i].el !== "*" && !(attachmentClasses && atoms[i].cls != null);
  if (!ring) {
    for (const i of inRing) if (bracketed(i) && implicitHydrogens(atoms[i].el, sum[i] + atoms[i].hs!, atoms[i].charge ?? 0) > 0) return i;
    return null;
  }
  for (const i of ring) {
    if (!bracketed(i) || neighbours[i] + atoms[i].hs! + 1 > 3) continue;
    const withH = atoms.map((a, j) => (j === i ? { ...a, hs: a.hs! + 1 } : a));
    if (!kekulizedBySystem(withH, bonds, inRing).left.some((j) => ring.includes(j))) return i;
  }
  return null;
}

/** What `radicalAsWritten` says of its atom, and the H its brackets would carry if one was meant. */
export function radicalSaid(i: number, written: string): string {
  // (in the grammar's order: its mass number, its symbol, its mark, then the H - [13cH], [c@H] - its charge and class after)
  const withH = written.replace(/^(\[\d*[a-z]+(?:@(?:@|TH[12]|AL[12]|SP[1-3]|TB\d{1,2}|OH\d{1,2})?)?)/, "$1H");
  return `${atomSaid(i, written)}, is left a bond short in its aromatic ring, a radical as written: to mean a radical, write the ring with its single and double bonds, which say where it is; if an H was meant, write it, ${withH}`;
}

/**
 * The aromatic bonds (order 4) that lie in no ring of aromatic bonds - each a bridge of the graph of aromatic bonds alone - found in one
 * walk over it, as long as the molecule is large (Tarjan's bridges: a bond is one where no path back reaches above it).
 */
function aromaticBridges(atomsOf: readonly SmilesAtom[], bonds: readonly SmilesBond[]): Set<number> {
  const atoms = atomsOf.length;
  const near: { to: number; bond: number }[][] = Array.from({ length: atoms }, () => []);
  bonds.forEach((b, k) => {
    if (!lowercaseEdge(atomsOf, b)) return;
    near[b.a1].push({ to: b.a2, bond: k });
    near[b.a2].push({ to: b.a1, bond: k });
  });
  const order = new Array<number>(atoms).fill(-1);
  const low = new Array<number>(atoms).fill(0);
  const bridges = new Set<number>();
  let count = 0;
  for (let root = 0; root < atoms; root++) {
    if (order[root] >= 0 || !near[root].length) continue;
    // (each step: an atom, the bond it was reached by, and how far through its neighbours the walk is)
    const stack: { at: number; via: number; next: number }[] = [{ at: root, via: -1, next: 0 }];
    order[root] = low[root] = count++;
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (top.next < near[top.at].length) {
        const { to, bond } = near[top.at][top.next++];
        if (bond === top.via) continue;
        if (order[to] >= 0) low[top.at] = Math.min(low[top.at], order[to]);
        else {
          order[to] = low[to] = count++;
          stack.push({ at: to, via: bond, next: 0 });
        }
        continue;
      }
      stack.pop();
      const up = stack[stack.length - 1];
      if (!up) continue;
      low[up.at] = Math.min(low[up.at], low[top.at]);
      if (low[top.at] > order[up.at]) bridges.add(top.via);
    }
  }
  return bridges;
}

/**
 * The lent bonds read (`->`, `<-`) put in the one form Meno writes them in (./perception/lentBond `lentForm`): between two main-group
 * atoms a single bond, the donor's charge one more and the taker's one less; to a metal donors coordinate, or to a "*", kept lent. And
 * each atom of the organic subset at one, written with no brackets, given its hydrogens as the foundation counts them at a lent bond
 * (./perception/hydrogens `valenceOrder`: none of the donor's valence taken, two of its taker's unless that takes a pair, two of a
 * carbon's) - so that no reader of the atoms need know how a lent bond counts. In place.
 */
function lentRead(atoms: SmilesAtom[], bonds: SmilesBond[]): void {
  const lent = bonds.map((b) => !!b.coordination);
  const form = lentForm(atoms, bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order, dative: b.coordination })));
  atoms.forEach((a, i) => {
    if (a.hs != null || a.aromatic || !ORGANIC.has(a.el)) return;
    const at = bonds.filter((b, k) => lent[k] && (b.a1 === i || b.a2 === i));
    if (!at.length) return;
    const sum = bonds.reduce((s, b, k) => {
      if (b.a1 !== i && b.a2 !== i) return s;
      return s + (lent[k] ? valenceOrder({ order: 1, dative: true }, a.el, b.a2 === i ? atoms[b.a1].el : undefined) : bondingPairs(b));
    }, 0);
    a.hs = plainHydrogens(a.el, sum) ?? 0;
  });
  form.bonds.forEach((l, k) => {
    if (l?.as === "charges") delete bonds[k].coordination;
  });
  atoms.forEach((a, i) => {
    if (form.charges[i]) a.charge = form.charges[i];
    else delete a.charge;
  });
}

/**
 * The carbonyl ligands (SO-Q6, B; and the form Meno writes one in): a C#O bonded by its C, and by nothing else, to a metal, the C and
 * the O uncharged and with no H, the O of no other bond - written as Meno writes it, [Ni]<-[C]#O, or plainly, O#C[Ni] - read as the page
 * holds a carbonyl on a metal: a neutral C#O whose C lends its pair to the metal, the plain bond made a lent one. Its O, of three bonds,
 * is not refused as one with more than it takes (`tooManyBonds`): the drawing holds it so, as written, with the page's mark. Any other
 * C#O on a metal - charged, [C-]#[O+], is read as written; one bonded to two metals, or lent by the metal, is no such ligand. In place;
 * each such O, by index.
 */
export function carbonylLigands(atoms: SmilesAtom[], bonds: SmilesBond[]): Set<number> {
  const oxygens = new Set<number>();
  if (!atoms.some((a) => metal.has(a.el))) return oxygens;
  const at = atoms.map(() => [] as number[]);
  bonds.forEach((b, k) => {
    at[b.a1].push(k);
    at[b.a2].push(k);
  });
  const other = (k: number, i: number) => (bonds[k].a1 === i ? bonds[k].a2 : bonds[k].a1);
  const bare = (i: number, el: string) => atoms[i].el === el && !atoms[i].charge && !atoms[i].hs && !atoms[i].aromatic;
  atoms.forEach((_, c) => {
    if (!bare(c, "C") || at[c].length !== 2) return;
    const triple = at[c].find((k) => bonds[k].order === 3 && !isQuadruple(bonds[k]) && bare(other(k, c), "O") && at[other(k, c)].length === 1);
    const toMetal = at[c].find((k) => k !== triple && bonds[k].order === 1 && metal.has(atoms[other(k, c)].el) && (!bonds[k].coordination || bonds[k].a1 === c));
    if (triple == null || toMetal == null) return;
    bonds[toMetal] = { ...bonds[toMetal], a1: c, a2: other(toMetal, c), coordination: true };
    oxygens.add(other(triple, c));
  });
  return oxygens;
}

/**
 * The five-bond nitrogens Meno reads charge-separated (SO-Q1, B): an uncharged N with no H whose bonds' orders sum to five, written as
 * many write a nitro group - a nitro N(=O)=O, a nitrate ester's, an N-oxide's N=O, a nitrone's - has one double bond to an O of no
 * other bond made single, the N +1 and the O -1: C[N+](=O)[O-]. One with a triple bond to an N of no other bond, a diazo compound's or
 * an azide's (C=N#N, CN=N#N), has it made double, the N +1 and the end N -1: C=[N+]=[N-]. An aromatic n with a double bond to such an
 * O, a pyridine N-oxide written O=n1ccccc1, likewise: [O-][n+]1ccccc1. Any other N of five bonds is left as written, and refused as one
 * with more bonds than it takes (`tooManyBonds`). In place.
 */
export function fiveBondNitrogen(atoms: SmilesAtom[], bonds: SmilesBond[]): void {
  const at = atoms.map(() => [] as number[]);
  bonds.forEach((b, k) => {
    at[b.a1].push(k);
    at[b.a2].push(k);
  });
  const other = (k: number, i: number) => (bonds[k].a1 === i ? bonds[k].a2 : bonds[k].a1);
  // (an end of no other bond, uncharged, with no H)
  const bare = (i: number, el: string) => atoms[i].el === el && at[i].length === 1 && !atoms[i].charge && !atoms[i].hs && !atoms[i].aromatic;
  atoms.forEach((a, i) => {
    if (a.el !== "N" || a.charge || a.hs || at[i].some((k) => bonds[k].coordination)) return;
    const ks = at[i];
    const toO = ks.filter((k) => bonds[k].order === 2 && bare(other(k, i), "O"));
    const five = a.aromatic
      ? ks.every((k) => bonds[k].order === 4 || k === toO[0]) && toO.length === 1 && ks.filter((k) => bonds[k].order === 4).length >= 2
      : ks.every((k) => bonds[k].order !== 4) && ks.reduce((s, k) => s + bondingPairs(bonds[k]), 0) === 5;
    if (!five) return;
    const toN = ks.filter((k) => bonds[k].order === 3 && !isQuadruple(bonds[k]) && bare(other(k, i), "N"));
    const k = toO.length ? toO[toO.length - 1] : toN[0];
    if (k == null) return;
    bonds[k] = { ...bonds[k], order: bonds[k].order - 1 };
    a.charge = 1;
    atoms[other(k, i)].charge = -1;
  });
}

/**
 * The atoms with more bonds than they take (SO-Q2, A): Meno's one rule (./perception/overBonded `overBonded`), each atom's bonds'
 * orders and its H summed against the most its element takes at its charge - a carbon of five bonds, an uncharged N of four. Each said
 * by its place: "its 2nd atom, C, has 6 bonds, more than it can take". One of an oxide written with its =O and its charges both, the P+
 * of C[P+](=O)(C)(C)[O-], is read (./perception/hydrogens `mostRead`), and marked on the page. An atom with a charge past what any atom
 * carries and no most said is not judged here.
 */
export function tooManyBonds(g: Pick<Graph, "atoms" | "bonds" | "atomPlaces">, hydrogens: readonly number[], orders: readonly number[]): SmilesError[] {
  const over = overBonded(
    g.atoms.map((a, i) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), hs: hydrogens[i] })),
    g.bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: orders[k], ...(b.coordination ? { coordination: true } : {}), ...(isQuadruple(b) ? { quadruple: true } : {}) })),
    mostRead,
  );
  return [...over].flatMap(([i, { valence, most }]) =>
    most == null ? [] : [new SmilesError("too-many-bonds", `its ${ordinal(i + 1)} atom, ${withCharge(g.atoms[i].el, g.atoms[i].charge ?? 0)}, has ${valence} bonds, more than it can take`, g.atomPlaces[i], i)],
  );
}

/** The sentence said of a mark the drawing does not show (SO-Q3, B), or none for one it does. */
export function notShownSaid(mark: Pick<StereoMark, "atom" | "class">, written: string): string | null {
  if (mark.class === "TB") return `${atomSaid(mark.atom, written)}, is marked with the arrangement of a trigonal bipyramid, which the drawing does not show`;
  if (mark.class === "OH") return `the drawing shows which groups at ${atomSaid(mark.atom, written)}, are across, but not which of two mirror images it is`;
  return null;
}

/** The sentence said of an octahedron's mark where the drawing shows not even which groups are across: its donors could not be laid out so. */
export const octahedronUnshownSaid = (atom: number, written: string) => `${atomSaid(atom, written)}, is marked with the arrangement of an octahedron, which the drawing does not show`;

/**
 * The marks that contradict each other round a ring bound to a metal face-on, its atoms each bonded to it: each marked atom says which face
 * of the ring the metal is on (./perception/faceHands), and there is one metal, on one face. Judged where the ring's groups make its two
 * faces unlike, each ring's first mark against the next that says the other.
 */
function facesConflict(g: Graph, hydrogens: readonly number[]): SmilesError[] {
  const { atoms } = g;
  if (!atoms.some((a) => a.tetra) || !atoms.some((a) => metal.has(a.el))) return [];
  const bonds = g.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order, ...(b.coordination ? { coordination: true } : {}) }));
  const rings = ringsFaceOn(atoms, bonds).filter(({ ring }) => ring.filter((a) => atoms[a].tetra).length > 1);
  const graph = { atoms: atoms.map((a, i) => ({ el: a.el, hs: hydrogens[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}) })), bonds };
  return ringsUnlike(graph, rings).flatMap(({ metal: m, ring }) => {
    const said = [...ring].sort((p, q) => p - q).flatMap((a) => {
      const sense = atoms[a].tetra && senseMarked(ring, m, a, atoms[a].tetra);
      return sense ? [{ a, sense }] : [];
    });
    const other = said.find((x) => x.sense !== said[0].sense);
    return other ? [new SmilesError("faces-conflict", `the marks at its ${ordinal(said[0].a + 1)} and ${ordinal(other.a + 1)} atoms put ${atoms[m].el} on the two faces of one ring`, g.atomPlaces[other.a], other.a)] : [];
  });
}

/**
 * Every stereo mark read (./smilesStereo): a centre's configuration, an allene's axis, which of a metal's neighbours are across, an
 * octahedron's or a trigonal bipyramid's by their corners; and a double bond's cis or trans and an odd cumulene's, from the directional bonds at its ends -
 * two at one end that put their groups on one side refused. Each fault kept with its place.
 */
function stereoRead(g: Graph, hydrogens: readonly number[]): { axes: Axial[]; cumulated: Cumulated[]; arrangements: MarkedArrangement[]; shaped: Polyhedral[]; marks: StereoMark[]; notShown: NotShown[]; faults: SmilesError[] } {
  const { atoms, bonds, around } = g;
  const faults: SmilesError[] = [];
  const axes: Axial[] = [];
  const arrangements: MarkedArrangement[] = [];
  const shaped: Polyhedral[] = [];
  const marks: StereoMark[] = [];
  const notShown: NotShown[] = [];
  let classes: number[] | undefined;
  const alike = () => (classes ??= symmetryClasses({ atoms: atoms.map((a, i) => ({ el: a.el, charge: a.charge, hs: hydrogens[i] })), bonds: bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) }));
  const keepsPyramid = g.marks.size
    ? lonePairCentres(
        atoms.map((a) => ({ el: a.el, charge: a.charge, hs: a.hs ?? 0 })),
        bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })),
      )
    : () => false;
  let orderOf: Map<string, number> | undefined;
  const order = (a: number, b: number) => (orderOf ??= new Map(bonds.map((x) => [x.a1 < x.a2 ? `${x.a1},${x.a2}` : `${x.a2},${x.a1}`, x.order]))).get(a < b ? `${a},${b}` : `${b},${a}`) ?? 0;
  // (its runs of cumulated double bonds: perception/stereo/runs, the reader's rule of what a run goes on through - found only where a mark or a / or \ asks for them)
  const runs = g.marks.size || g.directed.length ? runsOf({ atoms, bonds: bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) }) : null;
  for (const [at, written] of g.marks) {
    const said = { written: g.written[at], place: g.atomPlaces[at] };
    const neighbours = around[at];
    const count = (needs: number) => new SmilesError("mark-count", `${said.written} has ${neighboursSaid(neighbours.length)}; its mark needs ${needs}`, said.place, at);
    try {
      // (the class a bare @ or @@ stands for: AL on an allene's middle atom, TB on an atom of five neighbours and OH at a metal, or a main-group atom that takes six, of six -
      //  the specification's own examples write S[As@@](F)(Cl)(Br)N for @TB2 and [Co@] among the octahedral marks - else TH)
      const cls = written.class ?? (runs!.middle(at) ? "AL" : neighbours.length === 5 ? "TB" : neighbours.length === 6 && arrangedCentre(atoms[at].el, 6) ? "OH" : "TH");
      const turn = written.number === 1 ? "@" : "@@";
      const keep = (n: readonly number[]) => marks.push({ atom: at, class: cls, number: written.number, neighbours: [...n], ...said.place });
      if (cls === "TH") {
        // (@TH on an allene's middle atom: its two neighbours are refused as any centre's too few are, `configuration`)
        const double = bonds.some((b) => b.order === 2 && (b.a1 === at || b.a2 === at));
        atoms[at].tetra = configuration(at, atoms[at], neighbours, turn, { first: g.first.has(at), closes: g.closes.has(at), double, lonePair: keepsPyramid(at) }, said);
        keep(neighbours);
        continue;
      }
      if (cls === "AL") {
        if (!runs!.middle(at)) throw new SmilesError("mark-count", `${atomSaid(at, said.written)}, is not the middle atom of an allene, which its mark needs`, said.place, at);
        const { axis, four } = alleneAxis(at, turn, atoms, around, order, runs!, said);
        axes.push(axis);
        keep(four);
        continue;
      }
      const own = atoms[at].hs ?? 0;
      const ownH = () =>
        new SmilesError("mark-count", own === 1 ? `${said.written} writes an H of its own, which its mark does not place: write it as an atom, [H]` : `${said.written} writes ${own} H of its own, which its mark does not place: write each as an atom, [H]`, said.place, at);
      if (cls === "TB") {
        // (the specification places a centre's own H only for a tetrahedral mark: a trigonal bipyramid's neighbours, as a square's and an
        //  octahedron's, are its atoms as written - an H of its own is written as one, [H])
        if (own) throw ownH();
        if (neighbours.length !== CLASS_NEIGHBOURS.TB) throw count(CLASS_NEIGHBOURS.TB);
        shaped.push(shapedBy({ atom: at, class: cls, number: written.number, neighbours })!);
        keep(neighbours);
        // (five groups alike by the molecule's symmetry - Fe(CO)5's -: every order of them is the one arrangement, and nothing is missing)
        if (new Set(neighbours.map((n) => alike()[n])).size > 1) notShown.push({ atom: at, said: notShownSaid({ atom: at, class: cls }, said.written)!, ...said.place });
        continue;
      }
      // (a metal's @SP or @OH, or the @OH of a main-group atom that takes six bonds - SF4Cl2's: its neighbours across, from the order they
      //  are written in - none of them its own H)
      if (!isMetal(atoms[at].el) && !(cls === "OH" && arrangedCentre(atoms[at].el, CLASS_NEIGHBOURS.OH)))
        throw new SmilesError("mark-unknown", `${said.written} has a mark Meno reads only on a metal${cls === "OH" ? " or a main-group atom that takes six bonds" : ""}`, said.place, at);
      if (own) throw ownH();
      if (neighbours.length !== CLASS_NEIGHBOURS[cls]) throw count(CLASS_NEIGHBOURS[cls]);
      const pairs = pairsMarked(`${cls}${written.number}`, neighbours)!;
      // (two ends of one chelate across - joined, not through the metal, by a ring of CHELATE_RING atoms or fewer, which cannot span it)
      if (chelateAcross(at, pairs, around))
        throw new SmilesError("mark-count", `${said.written} puts two ends of one chelate across, which a ring of ${CHELATE_RING} atoms or fewer cannot span`, said.place, at);
      arrangements.push({ metal: at, pairs });
      const whole = shapedBy({ atom: at, class: cls, number: written.number, neighbours });
      if (whole) shaped.push(whole);
      keep(neighbours);
      // (an octahedron's hand, said only where its mirror image is another arrangement: not where its groups, alike by the molecule's
      //  symmetry and joined as its chelates join them, give it a mirror plane - cis-[Co(NH3)4Cl2] - but [Co(en)3]'s, and six unlike)
      if (whole && handMatters(whole, alike(), around))
        notShown.push({ atom: at, said: notShownSaid({ atom: at, class: cls }, said.written)!, ...said.place });
    } catch (e) {
      if (!(e instanceof SmilesError)) throw e;
      faults.push(e);
    }
  }
  faults.push(...facesConflict(g, hydrogens));
  // A double bond's cis or trans (OpenSMILES, *Cis/Trans Configuration of Double Bonds*): a directional bond on each end; a neighbour
  // written before its end with "/" lies below it, one written after it above, "\" the other way; the two the same side, cis (F/C=C/F
  // trans, F/C=C\F cis). Two at one end must put its two neighbours on opposite sides: C(/F)(/Cl)=C, F/C(\Cl)=C refused - but where the
  // far end has none, so that they state nothing of this bond, and each states a double bond of its own neighbour's: the two of
  // O=C(/C=C/C)/C=C/C are the C=C bonds' on either side, none the C=O's
  const conflicted = new Set<number>();
  const directedAt = (end: number, other: number) => g.directed.some((d) => (d.from === end && d.to !== other) || (d.to === end && d.from !== other));
  const ends = [...bonds.filter((b) => b.order === 2).map((b) => [b.a1, b.a2, b.a2, b.a1]), ...(runs?.all ?? []).filter((r) => r.odd).map(({ atoms: run }) => [run[0], run[1], run[run.length - 1], run[run.length - 2]])];
  const statesItsOwn = (n: number) => ends.some(([a, inA, z, inZ]) => (a === n && directedAt(z, inZ)) || (z === n && directedAt(a, inA)));
  const side = (end: number, other: number, farMarked: boolean) => {
    const here = g.directed
      .filter((b) => (b.from === end && b.to !== other) || (b.to === end && b.from !== other))
      .map((d) => ({ n: d.from === end ? d.to : d.from, above: d.from === end ? d.up : !d.up, d }));
    if (!here.length) return null;
    if (here.length > 1 && !conflicted.has(end)) {
      const [p, q] = [...here].sort((x, y) => x.d.at - y.d.at);
      if (p.above === q.above && (farMarked || !statesItsOwn(p.n) || !statesItsOwn(q.n))) {
        conflicted.add(end);
        const [s, t] = [p, q].map((x) => (x.d.up ? "/" : "\\"));
        faults.push(new SmilesError("directions-conflict", `${s === t ? `the two ${s}` : `the ${s} and ${t}`} at its ${ordinal(end + 1)} atom put two groups on the same side of the double bond`, { at: q.d.at, length: 1 }, end));
      }
    }
    return here[0];
  };
  for (const b of bonds) {
    if (b.order !== 2) continue;
    const [p, q] = [side(b.a1, b.a2, directedAt(b.a2, b.a1)), side(b.a2, b.a1, directedAt(b.a1, b.a2))];
    if (p && q) b.cisTrans = { refs: [p.n, q.n], cis: p.above === q.above };
  }
  // and an odd cumulene's, likewise, at its two ends (F/C=C=C=C/F trans, F/C=C=C=C\F cis)
  const cumulated: Cumulated[] = [];
  for (const { atoms: run, odd } of runs?.all ?? []) {
    if (!odd) continue;
    const [t1, c1] = [run[0], run[1]];
    const [t2, c2] = [run[run.length - 1], run[run.length - 2]];
    const [p, q] = [side(t1, c1, directedAt(t2, c2)), side(t2, c2, directedAt(t1, c1))];
    if (p && q) cumulated.push({ atoms: [t1, t2], refs: [p.n, q.n], cis: p.above === q.above });
  }
  return { axes, cumulated, arrangements, shaped, marks, notShown, faults };
}
