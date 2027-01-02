/**
 * A structure's symmetry and its own order (foundation part 6): the one refinement of its atoms' ranks and the one search that
 * parts them, for every reader - identity, the layout, the CIP's helpers - moved here unchanged from lib/layout/canonical, which
 * keeps the layout's own orders over them (`canonicalOrder`, `walkOrder`, `reordered`, `restored`) and re-exports these names.
 *
 * Each atom is ranked by what it is - its element, charge, H count, bonds and their orders - and the ranks refined by its
 * neighbours' until they part no further (Morgan's way); then by each stereocentre's configuration and each double bond's cis
 * or trans, read against its neighbours' ranks, which tells apart atoms the bonds alone leave alike (diastereotopic groups).
 * Atoms still alike are parted by taking each in turn and keeping the order that writes the structure least; atoms alike by
 * themselves on one atom - a CH2's two hydrogens written as atoms, a tert-butyl's methyls - are known to be, and none is tried
 * (`endsAlike`), so a molecule is searched as fast with every hydrogen written as with them counted.
 *
 * What a caller may rely on:
 * - classes (`symmetryClasses`): atoms the refinement cannot tell apart. Coarser than orbits in rare cages (bare cuneane's eight
 *   carbons are one class and three orbits): a prefilter only.
 * - orbits (`symmetryOrbits`): atoms an automorphism found takes onto each other. Never joined wrongly; where the search ran out
 *   of its budget (`complete` false) some orbits may be split. Where symmetry is meant, orbits, not classes.
 * - the canonical text (`canonicalText`, `canonicalWritten`, `canonicalSearched`): equal for two orders of one structure when
 *   the search was complete; never equal for two structures.
 * - a cis or trans that sets nothing is read as none (`settingCisTrans`): a double bond with an end whose two other groups are
 *   alike is no stereo unit, so whichever way it was given, every reading here is that of the structure given none there; nor
 *   is one with an end that is no trigonal-planar centre (a sulfonium or sulfoxonium ylide's S, a sulfoximine's, a metal); an
 *   allene's axis with an end of two alike groups likewise.
 *
 * What an orbit is NOT:
 * - not "atoms alike to a chemist". An automorphism here keeps every centre's sense, so orbits are the homotopic sets: right for
 *   laying a structure over itself without reflecting it. Enantiotopic atoms are apart (meso-tartaric acid's two centres; a
 *   CH2 either side of a mirror plane, as in cis-1,4-dimethylcyclohexane's ring); diastereotopic atoms can be together (the two
 *   methyls of the isopropyl group of (S)-3-methylbutan-2-ol), though a spectrum tells them apart.
 * - not of the aromatic form: as drawn means as drawn. A Kekule structure's orbits are those of its drawn double bonds (a
 *   Kekule toluene's seven carbons are seven orbits); the orbits of the aromatic form are lib/chem/identity's `symmetryOrbits`.
 * - no map with a reflection is held: a reader that needs those (mirror images laid over each other) cannot take them from
 *   orbits.
 */
import { orderSaid, type ChemGraph } from "./graph";
import { partsOf } from "./parts";
import { leastTurned, type Polyhedral } from "./polyhedral";
import type { Cumulated } from "./stereo/types";
import { parity } from "./stereo/geometry";
import { runsThrough } from "./stereo/runs";
import { trigonalEnd } from "./stereo/lonePairs";

/**
 * What the symmetry reads: the core's graph, with an odd run of cumulated double bonds set cis or trans (a butatriene's), and
 * which of a metal's donors are across from each other where that is given (the layout's `Arranged`), and how the donors of a centre
 * of five or six stand, whole, where that is (./polyhedral) - structurally the layout's input, without what is an instruction to the layout.
 */
export type SymmetryInput = ChemGraph & {
  cumulated?: readonly Cumulated[];
  arrangements?: readonly { metal: number; pairs: readonly (readonly [number, number])[] }[];
  shaped?: readonly Polyhedral[];
  /**
   * The search has more steps, for the worst of many alike groups (`settleBudget`): set on every structure identity asks about
   * (../identity `compared`), so that it has one text however its atoms are numbered. Not set by the layout, which goes on from the
   * least order found where its fewer steps run out, and would only be slower.
   */
  alikeByFirst?: true;
  /**
   * Searched as versions to 0.1.37 did, for what a file of theirs says of a structure (../identity `identityBefore`): atom by atom, no end
   * atoms known alike and no way gone first, in one part. Where such a search ran out of steps the text it had come to is what the file
   * holds, so it has to stop where it did then.
   */
  atomByAtom?: true;
  /** No centre's hand taken to say another's that its rings tie to it, as versions to 0.1.39 took none (../identity `identityUntied`). */
  untied?: true;
};

const adjacency = (input: SymmetryInput) => {
  const adj: { to: number; order: number; said: string }[][] = input.atoms.map(() => []);
  for (const b of input.bonds) {
    const said = orderSaid(b);
    adj[b.a].push({ to: b.b, order: b.order, said });
    adj[b.b].push({ to: b.a, order: b.order, said });
  }
  return adj;
};

/**
 * A double bond's two refs, the one on its first atom (`b.a`) first: found
 * by the end each is bonded to, not by its place in `refs`, so that a bond
 * whose atoms are listed the other way round, its refs as they were, is
 * read as the same configuration (a ref bonded to both ends, in a
 * three-membered ring, is taken as given).
 */
const refsByEnd = (adj: ReturnType<typeof adjacency>, b: { a: number; b: number; stereo?: { refs: readonly [number, number] } }): [number, number] => {
  const [p, q] = b.stereo!.refs;
  return p !== b.b && adj[b.a].some((e) => e.to === p) ? [p, q] : [q, p];
};

/**
 * How a double bond's or an axis's end is set against its reference
 * neighbour: 1 where the reference is the end's lower-ranked other
 * neighbour (or its only one), -1 where it is the higher-ranked, 0 where
 * the end's two others share a rank - no unit, as far as the ranks tell.
 * A cis/trans or a sense written as it stands times each end's, so that
 * whichever neighbour a drawing or a reading took for its reference, one
 * configuration is written one way.
 */
const endSet = (adj: ReturnType<typeof adjacency>, r: readonly number[], at: number, partner: number, ref: number): number =>
  setAgainst(
    adj[at].filter((e) => e.to !== partner).map((e) => e.to),
    r,
    ref,
  );

/**
 * `endSet` for an end whose neighbours other than its partner are
 * `others`, ranked by `r`: 1 where `ref` is the lower-ranked of them (or
 * the only one), -1 the higher, 0 where they share a rank.
 */
function setAgainst(others: readonly number[], r: readonly number[], ref: number): number {
  if (others.length < 2) return 1;
  const other = others.find((o) => o !== ref);
  if (other == null) return 1;
  return Math.sign(r[other] - r[ref]) || 0;
}

/** The atom an axis's or a cumulene's end runs on through to its other end (perception/stereo/runs `runsThrough`); the other end where none. */
const across = (adj: ReturnType<typeof adjacency>, end: number, other: number): number => runsThrough(adj[end], other) ?? other;

/** Each star's pi system and each atom's stars (`LayoutAtom.pi`), both ways: what tells a haptic ring's atoms from others. */
export const piLinks = (input: SymmetryInput): number[][] => {
  const links: number[][] = input.atoms.map(() => []);
  input.atoms.forEach((a, i) => a.pi?.forEach((m) => (links[i].push(m), links[m].push(i))));
  return links;
};

/**
 * Each atom's rank by what it is and what it is bonded to, refined by its
 * neighbours' and by how each stereocentre and double bond is set, until
 * they part no further - atoms alike left alike - with what each atom is
 * (`first`) and the refinement, for `canonicalRanks` to part them on.
 */
function classed(input: SymmetryInput): Classed {
  const known = classedOnce.get(input) ?? classedNow(settingCisTrans(input));
  classedOnce.set(input, known);
  return { ...known, rank: [...known.rank] };
}

/** What `classed` works out: the ranks, what each atom is, the refinement, and the input they are of (`settingCisTrans`'s); how many times an atom's neighbours have been gone through for it (`cost`); and what stands round an atom, by ranks (`round`). */
type Classed = { rank: number[]; first: string[]; withStereo: Refining; input: SymmetryInput; cost: { asked: number }; round: (r: number[], i: number) => string };

/** Ranks refined until they part no further: `r`, in which the classes the atoms `split` were in were parted since it last was so. */
type Refining = (r: number[], split: readonly number[]) => number[];

/**
 * `classed` worked out once for each input, as it is (inputs are not
 * changed in place): identity asks for a structure's classes before its
 * ranks and texts (lib/chem/identity `filledIn`), and all come from them.
 */
const classedOnce = new WeakMap<SymmetryInput, Classed>();

function classedNow(input: SymmetryInput): Classed {
  const adj = adjacency(input);
  const pis = piLinks(input);
  // (which atoms are an axis of chirality's, and which its ends' other
  // neighbours - each of them, not only the one taken for its reference:
  // which that was is no part of what the atoms are)
  // (an odd cumulene's ends and theirs likewise, set apart from an axis's)
  const onAxis = input.atoms.map(() => "");
  for (const [mark, units] of [
    ["a", input.axes ?? []],
    ["c", input.cumulated ?? []],
  ] as const)
    for (const x of units) {
      for (const a of x.atoms) onAxis[a] += mark;
      const [u, v] = x.atoms;
      for (const [end, far] of [
        [u, v],
        [v, u],
      ])
        for (const e of adj[end]) if (e.to !== across(adj, end, far)) onAxis[e.to] += "r";
    }
  // what each atom is: everything the layout reads of it - its element (or
  // the label it stands for), charge, H count, bonds and their orders, a
  // star's pi system, a part in an axis of chirality - and nothing else
  const first = input.atoms.map((a, i) =>
    [a.el, a.charge ?? 0, a.hs ?? -1, adj[i].length, [...adj[i]].sort((p, q) => p.order - q.order || p.said.length - q.said.length).map((e) => e.said).join("."), a.pi?.length ?? 0, pis[i].length, onAxis[i]].join("|"),
  );
  const rank = ranksOf(first);
  const cost = { asked: 0 };
  // (a class whose atoms were alike by their neighbours' ranks stays so until a class one of those neighbours is in is parted: ranks
  //  made anew keep their order, and what was equal is. So after the first round only the classes next to one parted since (`split`;
  //  null: none asked yet) are asked again, and a step of the search pays for what it changes, not for the whole molecule)
  const refine = (r: number[], split: readonly number[] | null): { next: number[]; split: number[] } => {
    const all: number[] = [];
    for (let since = split; ; ) {
      const now = r;
      const near = since && new Uint8Array(now.length);
      if (near)
        for (const i of since!) {
          for (const e of adj[i]) near[e.to] = 1;
          for (const m of pis[i]) near[m] = 1;
        }
      const found = parted(now, (i) => (cost.asked++, [now[i], ...adj[i].map((e) => `${now[e.to]}:${e.said}`).sort(), ...pis[i].map((m) => `${now[m]}:pi`).sort()].join(",")), near);
      if (!found.split.length) return { next: found.next, split: all };
      for (const i of found.split) all.push(i);
      since = found.split;
      r = found.next;
    }
  };
  // and how each stereocentre and double bond is set, against its
  // neighbours' ranks (each a sign, or 0 where those ranks do not part)
  const stereoAt: (typeof input.bonds)[number][][] = input.atoms.map(() => []);
  for (const b of input.bonds) {
    if (!b.stereo) continue;
    stereoAt[b.a].push(b);
    stereoAt[b.b].push(b);
  }
  // (each donor of a metal whose arrangement is given, and the donor across from it: `Arranged`)
  const partnerOf = new Map<number, number[]>();
  for (const x of input.arrangements ?? [])
    for (const [p, q] of x.pairs) {
      partnerOf.set(p, [...(partnerOf.get(p) ?? []), q]);
      partnerOf.set(q, [...(partnerOf.get(q) ?? []), p]);
    }
  // (each centre whose donors' places are given whole, by itself and by each of its donors: ./polyhedral)
  const shapedAt = new Map<number, Polyhedral[]>();
  for (const x of input.shaped ?? []) for (const a of [x.metal, ...x.sites]) shapedAt.set(a, [...(shapedAt.get(a) ?? []), x]);
  const stereoKey = (r: number[], i: number): string => {
    const a = input.atoms[i];
    const parts: (number | string)[] = [];
    if (a.tetra) {
      const ns = a.tetra.neighbours.map((m) => (m < 0 ? -1 : r[m]));
      parts.push(new Set(ns).size === ns.length ? a.tetra.volume * parity(ns) : 0);
    }
    // (each end's reference against its other neighbour: endSet)
    for (const b of stereoAt[i]) {
      const [p, q] = refsByEnd(adj, b);
      parts.push((b.stereo!.cis ? 1 : -1) * endSet(adj, r, b.a, b.b, p) * endSet(adj, r, b.b, b.a, q));
    }
    // (and an axis of chirality's sense, likewise)
    for (const x of input.axes ?? []) {
      if (!x.atoms.includes(i)) continue;
      const [p, q] = x.refs;
      const [u, v] = x.atoms;
      parts.push(x.sense * endSet(adj, r, u, across(adj, u, v), p) * endSet(adj, r, v, across(adj, v, u), q));
    }
    // (and an odd cumulene's cis or trans, as a double bond's, at its ends)
    for (const x of input.cumulated ?? []) {
      if (!x.atoms.includes(i)) continue;
      const [p, q] = x.refs;
      const [u, v] = x.atoms;
      parts.push((x.cis ? 1 : -1) * endSet(adj, r, u, across(adj, u, v), p) * endSet(adj, r, v, across(adj, v, u), q));
    }
    // (and a metal's donor, by the rank of the donor across from it: PtCl2Br(NH3)-'s Cl across Br is not its Cl across N. A
    //  bridge is a donor of two metals, across one donor at each: those ranks in order, not in the order the input lists the
    //  metals - else the bridges of a dimer ranked by the order of its atoms, two texts for one structure: found in the chemistry check)
    for (const v of (partnerOf.get(i) ?? []).map((q) => r[q]).sort((p, q) => p - q)) parts.push(`x${v}`);
    // (and a centre's donors as they stand, by their ranks, as the least of the ways the shape turned gives them; a donor by the same,
    //  its own place marked: a bipyramid's axial Cl is not its equatorial one. A bridge has one of these at each metal, in order)
    for (const v of (shapedAt.get(i) ?? []).map((x) => `${x.shape}:${leastTurned(x.shape, x.sites.map((d) => 2 * r[d] + (d === i ? 1 : 0))).join(".")}`).sort()) parts.push(v);
    return parts.join(",");
  };
  // (where centres are all that is given, how one is set likewise turns only on its neighbours' ranks: those it is a neighbour of)
  const centresAt = centresOnly(input) ? centresBy(input) : null;
  const settled = (r: number[], split: readonly number[] | null, refineFrom: readonly number[]): number[] => {
    let since = split;
    let from = refineFrom;
    for (;;) {
      const now = r;
      const near = since && centresAt && new Uint8Array(now.length);
      if (near) for (const i of since!) for (const c of centresAt![i]) near[c] = 1;
      const set = parted(now, (i) => (cost.asked++, stereoKey(now, i)), near);
      const refined = refine(set.next, [...from, ...set.split]);
      if (!set.split.length && !refined.split.length) return refined.next;
      since = [...set.split, ...refined.split];
      from = [];
      r = refined.next;
    }
  };
  const withStereo: Refining = (r, split) => settled(r, split, split);
  const round = (r: number[], i: number): string => `${adj[i].map((e) => `${r[e.to]}${e.said}`).sort().join(" ")}/${pis[i].map((m) => r[m]).sort((p, q) => p - q).join(" ")}/${stereoKey(r, i)}`;
  return { rank: settled(refine(rank, null).next, null, []), first, withStereo, input, cost, round };
}

/** Whether the only configurations `input` gives are its centres': no double bond's, axis's or run's, no metal's arrangement, no star's pi system. */
const centresOnly = (input: SymmetryInput): boolean =>
  !input.axes?.length && !input.cumulated?.length && !input.arrangements?.length && !input.shaped?.length && !input.bonds.some((b) => b.stereo) && !input.atoms.some((a) => a.pi?.length);

/** The centres each atom is a neighbour of, as their configurations name them. */
function centresBy(input: SymmetryInput): number[][] {
  const by: number[][] = input.atoms.map(() => []);
  input.atoms.forEach((a, i) => a.tetra?.neighbours.forEach((m) => m >= 0 && by[m].push(i)));
  return by;
}

/**
 * Each atom's symmetry class: atoms alike in every way the ranks can tell -
 * element, charge, H count, bonds, and how a stereocentre or double bond is
 * set against them - share a class; the classes ranked as `canonicalRanks`
 * ranks atoms, the same for the same molecule whatever order its atoms came
 * in. Ranks alone can leave atoms alike that are not (cuneane's, basketane's),
 * so a class says which atoms may be equivalent, and an automorphism must
 * still keep every bond.
 */
export function symmetryClasses(input: SymmetryInput): number[] {
  return classed(input).rank;
}

/**
 * The molecule's symmetry as `canonicalRanks`' search finds it: its
 * automorphisms met (each a permutation of the atoms, atom to atom, that
 * takes every atom onto one alike and every bond onto a bond), and each
 * atom's orbit under them - the atoms those take it onto, numbered by the
 * least canonical rank among them, so the same whatever order the atoms
 * came in. Orbits are never coarser than the molecule's true ones: two
 * atoms share one only where an automorphism found takes one onto the
 * other. Where the search ran out of steps (`complete` false: very large and
 * very symmetric molecules), some automorphisms may be missing and some
 * orbits split - finer, never wrongly joined.
 */
export function symmetryOrbits(input: SymmetryInput): { orbit: number[]; automorphisms: number[][]; complete: boolean } {
  return oneQuestion(() => orbitsOf(classed(input)));
}

/** `symmetryOrbits` of what `classed` or `classedNow` worked out. */
function orbitsOf(known: Classed): { orbit: number[]; automorphisms: number[][]; complete: boolean } {
  const n = known.input.atoms.length;
  const found = searched(known);
  const root = Array.from({ length: n }, (_, i) => i);
  const find = (a: number): number => (root[a] === a ? a : (root[a] = find(root[a])));
  for (const g of found.symmetries) g.forEach((b, a) => (root[find(a)] = find(b)));
  const least = new Map<number, number>();
  for (let a = 0; a < n; a++) {
    const k = find(a);
    least.set(k, Math.min(least.get(k) ?? Infinity, found.r[a]));
  }
  return { orbit: Array.from({ length: n }, (_, a) => least.get(find(a))!), automorphisms: found.symmetries, complete: !found.cut && !ranOut() };
}

/**
 * Each atom's rank in the molecule, every atom alone (see `canonicalOrder`):
 * the same for the same molecule whatever order its atoms came in, and for
 * every one of its own orders (`walkOrder`), so worked out once for all.
 */
export function canonicalRanks(input: SymmetryInput): number[] {
  // Atoms still alike: each of the lowest such class taken first in turn,
  // the ranks refined again, and so on until every atom stands alone; of
  // the orders that gives, the one that writes the molecule first (its
  // atoms and bonds, by their places, the least). Ranks alone can leave
  // atoms alike that are not - cuneane's, basketane's - and which of them
  // went first decided the order. Two orders that write the molecule the
  // same show a symmetry of it, and the atoms it takes onto each other are
  // not tried again: a tert-butyl's three methyls, alike in every way, are
  // tried once.
  return searched(classed(input)).r;
}

/**
 * The molecule written in its own order (`canonicalRanks`): each place's
 * atom and how a stereocentre there is set, and the bonds between places -
 * the same text for the same molecule however its atoms are numbered, and
 * another for any other, its mirror image included where it is chiral.
 */
export function canonicalText(input: SymmetryInput): string {
  return canonicalWritten(input).text;
}

/**
 * `canonicalText`, and whether the search for the order that writes it
 * least was complete: where it ran out of steps (`settleBudget` - very
 * large and very symmetric molecules), the text is the least of the orders
 * tried, so one molecule may be written two ways. It is still the whole
 * molecule written out, so two molecules are never written the same.
 */
export function canonicalWritten(input: SymmetryInput): { text: string; complete: boolean } {
  return oneQuestion(() => {
    const found = searched(classed(input));
    return { text: found.text, complete: !found.cut && !ranOut() };
  });
}

/**
 * One search of the molecule, as `canonicalWritten` makes it, and all it finds at once: the text, the order that writes it
 * (each atom's place, a canonical numbering of its atoms - which of two atoms alike in every way comes first may follow
 * the input's order), the symmetries met on the way (`symmetryOrbits`'), and whether the search was complete. `asked`: how many times
 * the search went through an atom's neighbours to tell it from those alike to it - what it cost, whatever machine it ran on; `steps`:
 * how many times it took an atom first, of those it has (`settleBudget`).
 */
export function canonicalSearched(input: SymmetryInput): { text: string; ranks: number[]; automorphisms: number[][]; complete: boolean; asked: number; steps: number } {
  return oneQuestion(() => {
    const known = classed(input);
    const before = known.cost.asked;
    const found = searched(known);
    return { text: found.text, ranks: found.r, automorphisms: found.symmetries, complete: !found.cut && !ranOut(), asked: known.cost.asked - before, steps: found.steps };
  });
}

/**
 * What the refinement tells of a structure, written with no search, so the same whatever order its atoms are in: each class with what
 * its atoms are, how many, and which classes stand round each, how they are set; and the same again with each atom in turn taken for one of
 * its own - what tells a ring's cis from its trans, whose centres alone each have two groups alike - in the order of the texts
 * themselves. For a structure whose search is cut (../identity `identity`): two structures that no refinement parts can have one.
 */
export function classesWritten(input: SymmetryInput): { whole: string; each: string[] } {
  const { rank, first, withStereo, round } = classedNow(input);
  const table = (r: number[]): string => {
    const of: { a: number; count: number }[] = [];
    r.forEach((v, a) => (of[v] ? of[v].count++ : (of[v] = { a, count: 1 })));
    return of.map(({ a, count }) => `${count}*${first[a]}/${round(r, a)}`).join(";");
  };
  const alone = (m: number): string => {
    const { next, split } = parted(rank, (i) => (i === m ? "0" : "1"));
    return table(withStereo(next, split));
  };
  return { whole: table(rank), each: rank.map((_, m) => alone(m)).sort() };
}

/**
 * `input` with each cis or trans that sets nothing taken off - a double bond's, an odd cumulene's - and each allene's axis
 * that sets nothing (an even run's, its ends not bonded to each other): where, with that unit left out and every other
 * configuration kept, a symmetry of the structure holds both its ends and the groups on one end where they are and swaps
 * the two groups on the other. Turned over, it is then the same structure, so it states nothing: a 2-methylbut-2-ene's C=C,
 * a prenyl's, a cyclohexylidene's (its ring's two arms alike); 2-methylpenta-2,3-diene's axis, its end of two methyls - an
 * allene's two senses are each other's mirror image, and with two alike groups on an end the mirror image is the molecule
 * itself. Written as it stands, it would part those two groups by which one the search took first - two orbits for
 * 2,7-dimethylocta-2,6-diene's alike methyls, found in the chemistry check - so it is read as none, by every reading here
 * and by the drawing's reader (perception/stereo/from2d `readStereo`), from this one test.
 *
 * - Every other configuration kept: two groups alike in constitution but not in configuration are not alike.
 *   (4-methylcyclohexylidene)acetic acid's ring arms are alike while its C4 is open, and its C=C then sets nothing; with C4
 *   set they are not, and the two together set the molecule's axis (its two enantiomers). An end with an (R)- and an
 *   (S)-sec-butyl likewise keeps its cis or trans.
 * - The other end's groups held: a symmetry that swaps the groups on both ends turns the unit twice, and leaves it as it was
 *   (a C=C shared by two rings of one size, as in bicyclo[8.8.0]octadec-1(10)-ene, mirrored through its own plane).
 * - Two end atoms alike - each bonded to the end alone, of one element, charge and H count, by bonds of one order (a
 *   gem-dimethyl's, an isopropylidene's) - are swapped by a symmetry whatever else is given: alike, with no search.
 * - Classes of the constitution (no configuration at all) are a prefilter only: an end whose two groups they part has them
 *   apart in every orbit. Orbits decide, as classes can join atoms no symmetry joins.
 * - A symmetry found is one, so two groups found alike are, whether the search ran its course or not; where it ran out of
 *   steps without finding them alike, the unit is kept as given.
 * Each unit is asked of `input` with it alone left out; none is taken off before the others are asked.
 *
 * Nor does a cis or trans set anything where an end is no trigonal-planar centre (`trigonal`): only where each end's
 * neighbours, its hydrogens and its lone pairs make three (VSEPR) do the double bond and the groups on its ends lie in one
 * plane, which a cis or trans needs. A C=C's, a C=N's, an N=N's, a silene's or a disilene's ends are; so is a sulfine's S (two
 * neighbours and a lone pair: its E and Z are two compounds). A sulfonium ylide's S (three neighbours and a lone pair), a
 * sulfoxonium ylide's or a sulfoximine's S (four neighbours), a phosphorus ylide's P (four) and a metal carbene's metal are
 * not: their "double bond" is ylidic or dative, with no planar pi bond to hold a cis or trans, so none is read or written
 * there, however it was given. The lone pairs are counted as the CIP counts them (lib/chem/lonePairCentres
 * `lonePairOfThree`: the valence electrons less the charge, the bonds' orders and the hydrogens).
 */
export function settingCisTrans<T extends SymmetryInput>(input: T): T {
  const units = [
    ...input.bonds.flatMap((b, k) => (b.stereo ? [{ bond: k }] : [])),
    ...(input.cumulated ?? []).map((_, k) => ({ run: k })),
    // (an allene's axis - its ends not bonded to each other; a biaryl's, a single bond, is not asked here: identity `filledIn`
    //  takes one that sets nothing out as a place of its own)
    ...(input.axes ?? []).flatMap(({ atoms: [u, v] }, k) => (input.bonds.some((b) => (b.a === u && b.b === v) || (b.a === v && b.b === u)) ? [] : [{ axis: k }])),
  ];
  if (!units.length) return input;
  const adj = adjacency(input);
  // (each end of a unit and the atom it goes on through to the other end: a double bond's other end, a run's next atom)
  const endsOf = (u: (typeof units)[number]): [number, number][] => {
    if ("bond" in u) {
      const { a, b } = input.bonds[u.bond];
      return [
        [a, b],
        [b, a],
      ];
    }
    const [p, q] = ("run" in u ? input.cumulated![u.run] : input.axes![u.axis]).atoms;
    return [
      [p, across(adj, p, q)],
      [q, across(adj, q, p)],
    ];
  };
  const others = (end: number, on: number) => adj[end].map((e) => e.to).filter((t) => t !== on);
  // (an end that is a trigonal-planar centre: ./stereo/lonePairs `trigonalEnd` - the element alone, as a reader's graph writes a mass
  //  number or unpaired electrons after it: perception/stereo/from2d `drawnGraph`)
  const trigonal = (end: number): boolean => {
    const a = input.atoms[end];
    return trigonalEnd(a.el.replace(/[\^.].*$/, ""), a.charge ?? 0, adj[end].length, adj[end].reduce((t, e) => t + e.order, 0), a.hs ?? 0);
  };
  const endAtom = endAtoms(input, adj);
  let constitution: number[] | null = null;
  const setsNothing = (u: (typeof units)[number]): boolean => {
    const [[p, pn], [q, qn]] = endsOf(u);
    if (!trigonal(p) || !trigonal(q)) return true;
    const left: SymmetryInput =
      "bond" in u
        ? { ...input, bonds: input.bonds.map((b, k) => (k === u.bond ? (({ stereo: _stereo, ...rest }) => rest)(b) : b)) }
        : "run" in u
          ? { ...input, cumulated: input.cumulated!.filter((_, k) => k !== u.run) }
          : { ...input, axes: input.axes!.filter((_, k) => k !== u.axis) };
    for (const [e, en, f, fn] of [
      [p, pn, q, qn],
      [q, qn, p, pn],
    ]) {
      const two = others(e, en);
      if (two.length !== 2) continue;
      // (two end atoms alike - a gem-dimethyl's, an isopropylidene's: swapping them keeps all else, with no search)
      const [p0, p1] = two.map(endAtom);
      if (p0 != null && p0 === p1) return true;
      constitution ??= classedNow(unconfigured(input)).rank;
      if (constitution[two[0]] !== constitution[two[1]]) continue;
      // (both ends, and the other end's groups, each held in place by a mark of its own, for this search only)
      const held = new Map<number, string>([
        [e, "end"],
        [f, "far"],
        ...others(f, fn).map((x, k): [number, string] => [x, `far${k}`]),
      ]);
      const { orbit } = orbitsOf(classedNow({ ...left, atoms: left.atoms.map((a, i) => (held.has(i) ? { ...a, el: `${a.el}\u0001${held.get(i)}` } : a)) }));
      if (orbit[two[0]] === orbit[two[1]]) return true;
    }
    return false;
  };
  const empty = units.filter(setsNothing);
  if (!empty.length) return input;
  const bonds = new Set(empty.flatMap((u) => ("bond" in u ? [u.bond] : [])));
  const runs = new Set(empty.flatMap((u) => ("run" in u ? [u.run] : [])));
  const axes = new Set(empty.flatMap((u) => ("axis" in u ? [u.axis] : [])));
  return {
    ...input,
    bonds: input.bonds.map((b, k) => (bonds.has(k) ? (({ stereo: _stereo, ...rest }) => rest)(b) : b)),
    ...(input.cumulated ? { cumulated: input.cumulated.filter((_, k) => !runs.has(k)) } : {}),
    ...(input.axes ? { axes: input.axes.filter((_, k) => !axes.has(k)) } : {}),
  };
}

/** The structure with no configuration at all - its constitution, a star's pi system kept: `settingCisTrans`' prefilter. */
const unconfigured = (input: SymmetryInput): SymmetryInput => ({
  atoms: input.atoms.map(({ tetra: _tetra, ...a }) => a),
  bonds: input.bonds.map(({ stereo: _stereo, ...b }) => b),
});

/**
 * The most search steps `search` takes for a molecule of `n` atoms; past
 * them, the least order found so far. (Members of a class are tried in the
 * input's order, so a molecule that runs out of steps - very symmetric, a
 * dozen alike groups or more - can again come out by the order of its
 * atoms.) The steps asked grow as the square of the alike groups (`search`),
 * and with `more` so do those there are.
 */
const settleBudget = (n: number, more: boolean) => 200 + 20 * n + (more ? n * n : 0);

/**
 * One question about a structure - its identity, its reading out of 3D - and all the searches it asks: each has its own limit
 * (`settleBudget`), and together they have `QUESTION`. `left`: what is left of that; `out`: whether a search was cut for want of it;
 * `kept`: what a search of more than `SHORT` steps found, by what was asked, for the same is asked again and again (a metal's
 * arrangement with each of the others' in turn).
 */
type Question = { left: number; out: boolean; kept: Map<string, Found> };
let question: Question | null = null;

/**
 * What all the searches of one question take together at most, counted in atoms gone through: each step goes through all of them, so
 * the same count is the same work whatever the structure's size, and the same answer on every machine. Far more than any structure of the
 * tests asks; a crystal's cluster of hundreds of atoms, each of its many places asked in turn, could ask for minutes.
 */
const QUESTION = 25_000_000;
/** What a question keeps of its searches at most. */
const KEPT = 256;

/**
 * `ask` as one question: every search made in it, by whatever it calls, is counted together (`QUESTION`). One asked within another is a
 * part of that one. Where the count runs out every search left is cut at its first way, and all that says whether it is `complete` says
 * that it is not (`ranOut`). `most`: another limit, a test's.
 */
export function oneQuestion<T>(ask: () => T, most = QUESTION): T {
  if (question) return ask();
  question = { left: most, out: false, kept: new Map() };
  try {
    return ask();
  } finally {
    question = null;
  }
}

/** Whether the question being asked has run out of its steps (`oneQuestion`): what it found since may be finer than the truth. */
export const ranOut = (): boolean => !!question?.out;

/** A search counted to the question being asked: `steps` at most, or what is left; one cut for want of those says so there. */
function counted(n: number, most: number, search: (most: number) => Found): Found {
  if (!question) return search(most);
  const left = Math.floor(question.left / Math.max(n, 1));
  const found = search(Math.min(most, left));
  question.left = Math.max(0, question.left - n * found.steps);
  if (found.cut && left < most) question.out = true;
  return found;
}

/** `searched`, what the question being asked found of the very same before taken from there. */
function searched(known: Classed): Found {
  const kept = question?.kept;
  const before = kept?.size ? kept.get(JSON.stringify(known.input)) : undefined;
  if (before) return before;
  const found = searchedNow(known);
  if (kept && !ranOut() && found.steps > SHORT && kept.size < KEPT) kept.set(JSON.stringify(known.input), found);
  return found;
}

/**
 * The search of what `classed` worked out. A structure in several parts is searched with what each part's own search says of it
 * (`symmetriesOfParts`): eight like molecules, each of its own few alike atoms, are otherwise tried against each other in every
 * way there is, twice as many for each more of them. One in one part, with the symmetries its end atoms show (`endsAlike`). The order,
 * the text and the orbits are those of the plain search, where that one runs its course.
 */
function searchedNow({ rank, first, withStereo, input }: Classed): Found {
  const { ends, swaps } = endsKnown(input);
  return search(rank, input.atoms.length, withStereo, writer(input, first), ends, symmetriesOfParts(input) ?? swaps, () => saidTogether(input), input.alikeByFirst);
}

/** A symmetry by the atoms it moves alone, each with the one it is taken onto: every other atom stays. */
type Moved = readonly (readonly [number, number])[];

/**
 * What an atom bonded to one atom alone is, as the ranks first read it - its element, charge, H count, its bond as written - for two of
 * them on one atom to be told alike by; null for one with a place of its own given: a star's, a metal's donor by where it stands, an
 * axis's or a run's own, a centre.
 */
function endAtoms(input: SymmetryInput, adj: ReturnType<typeof adjacency>): (x: number) => string | null {
  const placed = new Set([
    ...(input.arrangements ?? []).flatMap((x) => x.pairs.flat()),
    ...(input.shaped ?? []).flatMap((x) => x.sites),
    ...[...(input.axes ?? []), ...(input.cumulated ?? [])].flatMap((x) => x.atoms),
    ...input.atoms.flatMap((a) => a.pi ?? []),
  ]);
  return (x) => {
    const a = input.atoms[x];
    if (adj[x].length !== 1 || a.pi?.length || a.tetra || placed.has(x)) return null;
    return [a.el, a.charge ?? 0, a.hs ?? -1, adj[x][0].said].join("|");
  };
}

/**
 * The atoms alike whatever else the structure has: those of a kind (`endAtoms`) bonded to one and the same atom alone - a methyl's
 * hydrogens written as atoms, a tert-butyl's methyls, a CF3's fluorines - two or more, in the input's order. Any two of them are swapped
 * by a symmetry, all else held. Not where a configuration names one of them, or is set at the atom they are on by the order of what is
 * round it: the swap would turn it.
 */
function endsAlike(input: SymmetryInput): number[][] {
  const adj = adjacency(input);
  const endAtom = endAtoms(input, adj);
  const units = [...input.bonds.flatMap((b) => (b.stereo ? [{ atoms: [b.a, b.b], refs: b.stereo.refs }] : [])), ...(input.axes ?? []), ...(input.cumulated ?? [])];
  const named = new Set([...input.atoms.flatMap((a) => a.tetra?.neighbours ?? []), ...units.flatMap((u) => u.refs)]);
  const set = new Set(units.flatMap((u) => u.atoms));
  const alike = new Map<string, number[]>();
  input.atoms.forEach((_, x) => {
    const is = named.has(x) ? null : endAtom(x);
    if (is == null || set.has(adj[x][0].to)) return;
    const on = `${adj[x][0].to}|${is}`;
    const those = alike.get(on);
    if (those) those.push(x);
    else alike.set(on, [x]);
  });
  return [...alike.values()].filter((those) => those.length > 1);
}

/** The symmetries `endsAlike` tells of: each of those atoms swapped with the next, which together make every exchange among them. */
const swapsOf = (ends: readonly number[][]): Moved[] =>
  ends.flatMap((those) =>
    those.slice(1).map((x, k): Moved => [
      [those[k], x],
      [x, those[k]],
    ]),
  );

/** What a search is told of end atoms alike (`endsAlike`, `swapsOf`): nothing, where it goes atom by atom (`atomByAtom`). */
function endsKnown(input: SymmetryInput): { ends: number[][]; swaps: Moved[] | null } {
  if (input.atomByAtom) return { ends: [], swaps: null };
  const ends = endsAlike(input);
  return { ends, swaps: swapsOf(ends) };
}

/**
 * The symmetries of a structure in several parts that its parts show by themselves, each worked out alone: a part's own, all else
 * held, and the exchange of each two parts that are alike - written the same, their configurations with them, so two mirror images
 * are not. Null for a structure in one part (./parts `partsOf`).
 */
function symmetriesOfParts(input: SymmetryInput): Moved[] | null {
  const parts = partsOf(input);
  if (parts.length < 2) return null;
  const symmetries: Moved[] = [];
  // (the last part met of each text, its atoms in the order they are written)
  const last = new Map<string, number[]>();
  for (const { atoms, own } of parts) {
    const { rank, first, withStereo } = classedNow(own);
    const { ends, swaps } = endsKnown(own);
    const found = search(rank, atoms.length, withStereo, writer(own, first), ends, swaps, () => saidTogether(own), own.alikeByFirst);
    for (const g of found.symmetries) symmetries.push(g.flatMap((b, a) => (a === b ? [] : [[atoms[a], atoms[b]] as const])));
    const order = new Array<number>(atoms.length);
    found.r.forEach((p, a) => (order[p] = atoms[a]));
    const like = last.get(found.text);
    if (like) symmetries.push(like.flatMap((a, p) => [[a, order[p]] as const, [order[p], a] as const]));
    last.set(found.text, order);
  }
  return symmetries;
}

/**
 * The atoms whose ranks anything said of the structure reads together - a bond's two, a centre with its neighbours, a double bond's, an
 * axis's or a run's ends with theirs, a metal with its donors, an atom with its pi system: whatever a refinement asks of an atom, and
 * whatever is written of one, turns on the ranks within one of these alone.
 */
function saidTogether(input: SymmetryInput): number[][] {
  const adj = adjacency(input);
  const ends = (u: number, v: number, refs: readonly number[]) => [u, v, across(adj, u, v), across(adj, v, u), ...refs, ...[u, v].flatMap((x) => adj[x].map((e) => e.to))];
  return [
    ...input.bonds.map((b) => (b.stereo ? ends(b.a, b.b, b.stereo.refs) : [b.a, b.b])),
    ...input.atoms.flatMap((a, i) => [...(a.tetra ? [[i, ...a.tetra.neighbours.filter((m) => m >= 0)]] : []), ...(a.pi?.length ? [[i, ...a.pi]] : [])]),
    ...[...(input.axes ?? []), ...(input.cumulated ?? [])].map((x) => ends(x.atoms[0], x.atoms[1], x.refs)),
    ...(input.arrangements ?? []).map((x) => [x.metal, ...x.pairs.flat()]),
    ...(input.shaped ?? []).map((x) => [x.metal, ...x.sites]),
  ];
}

/** The steps of a search so short that asking whether a way is gone already costs more than going it: nearly every structure's. */
const SHORT = 50;

/** What a search finds: the order that writes the molecule least, and that text; the symmetries met; whether it ran out of steps, and how many it took. */
type Found = { r: number[]; text: string; symmetries: number[][]; cut: boolean; steps: number };

/**
 * Ranks refined to one atom each by taking alike atoms first in turn (see
 * `canonicalOrder`): the order that writes the molecule least, the
 * symmetries it met on the way - each a permutation of the atoms (atom to
 * atom) taking the molecule onto itself, found as two orders that write it
 * the same - and whether it ran out of steps before it had tried every way.
 *
 * `ends`: end atoms alike by themselves on one atom (`endsAlike`): once a class holds those of one atom alone they are put in the
 * input's order, none tried and no step taken - the order a search of them, one by one, comes to first, and all the others write the same.
 * `known`: symmetries worked out beforehand - the end atoms' swaps, or those of a structure in several parts (`symmetriesOfParts`). An
 * atom one of them takes onto one tried, every rank kept, is not tried. And an atom is followed first down one way only: where that
 * writes what a way already gone wrote, a symmetry takes the one onto the other and with it every way on from there, so none of them is
 * gone again. All four leave out only orders that write what one kept writes, or more, so the least is the same, and the first order that writes
 * it; only the steps are fewer. And where two ways come to ranks that differ only at atoms each alone in its class, and not at one that
 * is said together with an atom still alike another (`together`: `saidTogether`), every way on from the one is a way on from the other,
 * and what they write differs by the same: so the second is not gone, its least is the first's with those atoms in their places. (Rings
 * whose two arms are alike, one after another in a chain, each choose by themselves: else each of them doubles the ways.) With `known`
 * null none of the four is done (`atomByAtom`). `more`: more steps (`settleBudget`).
 */
function search(start: number[], n: number, refined: Refining, writes: (r: number[]) => string, ends: readonly number[][], known: readonly Moved[] | null, together: () => number[][], more = false): Found {
  return counted(n, settleBudget(n, more), (most) => searchOf(most, start, n, refined, writes, ends, known, together));
}

/** `search`, of `most` steps. */
function searchOf(most: number, start: number[], n: number, refined: Refining, writes: (r: number[]) => string, ends: readonly number[][], known: readonly Moved[] | null, together: () => number[][]): Found {
  let budget = most;
  let cut = false;
  // (each text written on the ways gone from here, with the order that wrote it)
  type Leaf = { text: string; r: number[]; symmetries: number[][]; texts: Map<string, number[]> };
  const cellOf = (r: readonly number[]): number => {
    const seen = new Uint8Array(n);
    let least = Infinity;
    for (const v of r) {
      if (seen[v] && v < least) least = v;
      seen[v] = 1;
    }
    return least;
  };
  // (while the lowest class still of several is of end atoms alike on one atom, `ends`, they are put in the input's order at once: any
  //  other order of them writes the same, and nothing round them turns on it, so it takes no step)
  const endsOf = new Int32Array(n).fill(-1);
  ends.forEach((those, k) => those.forEach((x) => (endsOf[x] = k)));
  const endsParted = (r: number[]): number[] => {
    if (!ends.length) return r;
    const of: number[][] = [];
    r.forEach((v, i) => (of[v] ? of[v].push(i) : (of[v] = [i])));
    const stop = of.findIndex((c) => c.length > 1 && (endsOf[c[0]] < 0 || c.some((x) => endsOf[x] !== endsOf[c[0]])));
    const next = new Array<number>(n);
    let rank = 0;
    of.forEach((c, v) => {
      const apart = stop < 0 || v < stop;
      c.forEach((x, k) => (next[x] = rank + (apart ? k : 0)));
      rank += apart ? c.length : 1;
    });
    return next;
  };
  const first = (r: number[], m: number): number[] => {
    budget--;
    const { next, split } = parted(r, (i) => (i === m ? "0" : "1"));
    return endsParted(refined(next, split));
  };
  // (the symmetry two orders that write the same show: each atom where the other order puts the atom in its place)
  const between = (p: readonly number[], q: readonly number[]): number[] => {
    const at = new Array<number>(n);
    q.forEach((v, a) => (at[v] = a));
    return p.map((v) => at[v]);
  };
  // (the ranks every way from which has been gone, with what was found; `keyed` by what the ways on from there turn on, once it is asked)
  let gone: { from: number[]; leaf: Leaf }[] = [];
  const keyed = new Map<string, { from: number[]; leaf: Leaf }>();
  let units: number[][] | null = null;
  const openIn = (r: readonly number[]): Uint8Array => {
    const many = new Int32Array(n);
    for (const v of r) many[v]++;
    return Uint8Array.from(r, (v) => (many[v] > 1 ? 1 : 0));
  };
  const turnsOn = (r: readonly number[]): string => {
    const open = openIn(r);
    const read = open.slice();
    for (const u of (units ??= together())) if (u.some((x) => open[x])) for (const x of u) read[x] = 1;
    return r.map((v, x) => (read[x] ? v : "")).join();
  };
  const goneAlike = (r: number[]): Leaf | null => {
    for (const g of gone) {
      const key = turnsOn(g.from);
      if (!keyed.has(key)) keyed.set(key, g);
    }
    gone = [];
    const was = keyed.get(turnsOn(r));
    if (!was) return null;
    budget--;
    const open = openIn(r);
    const at = new Array<number>(n);
    was.from.forEach((v, x) => (at[v] = x));
    const order = r.map((v, x) => was.leaf.r[open[x] ? x : at[v]]);
    const text = writes(order);
    return { text, r: order, symmetries: [], texts: new Map([[text, order]]) };
  };
  // (`ready`: the ranks along the first way on from here, where they are worked out already)
  const search = (r: number[], ready: readonly number[][] = []): Leaf => {
    if (classes(r) === n) {
      const text = writes(r);
      return { text, r, symmetries: [], texts: new Map([[text, r]]) };
    }
    const met = known && most - budget > SHORT && (gone.length || keyed.size) ? goneAlike(r) : null;
    if (met) return met;
    const cell = cellOf(r);
    // (the atoms any symmetry found here takes onto each other, as one)
    const root = r.map((_, i) => i);
    const find = (a: number): number => (root[a] === a ? a : (root[a] = find(root[a])));
    const join = (g: readonly number[]) => g.forEach((b, a) => b !== a && (root[find(a)] = find(b)));
    for (const g of known ?? []) if (g.every(([a, b]) => r[a] === r[b])) for (const [a, b] of g) root[find(a)] = find(b);
    let best: Leaf | null = null;
    const tried: number[] = [];
    const symmetries: number[][] = [];
    const texts = new Map<string, number[]>();
    for (let m = 0; m < n; m++) {
      if (r[m] !== cell || tried.some((t) => find(t) === find(m))) continue;
      if (best && budget <= 0) {
        cut = true;
        break;
      }
      tried.push(m);
      const way = [best ? first(r, m) : (ready[0] ?? first(r, m))];
      if (known && best) {
        for (let q = way[0]; classes(q) < n; way.push(q)) q = first(q, q.indexOf(cellOf(q)));
        const end = way[way.length - 1];
        const met = texts.get(writes(end));
        if (met) {
          const g = between(met, end);
          symmetries.push(g);
          join(g);
          continue;
        }
      }
      const leaf = search(way[0], best ? way.slice(1) : ready.slice(1));
      for (const g of leaf.symmetries) {
        symmetries.push(g);
        join(g);
      }
      for (const [text, order] of leaf.texts) if (!texts.has(text)) texts.set(text, order);
      if (!best || leaf.text < best.text) best = leaf;
      else if (leaf.text === best.text) {
        const g = between(best.r, leaf.r);
        symmetries.push(g);
        join(g);
      }
    }
    const leaf = { text: best!.text, r: best!.r, symmetries, texts };
    if (known && !cut) gone.push({ from: r, leaf });
    return leaf;
  };
  const found = search(endsParted(start));
  const whole = (moved: Moved) => {
    const g = start.map((_, i) => i);
    for (const [a, b] of moved) g[a] = b;
    return g;
  };
  return { r: found.r, text: found.text, symmetries: [...(known ?? []).map(whole), ...found.symmetries], cut, steps: most - budget };
}

/**
 * `written` for one search of `input`, which writes it once for each step: an order that writes what the last one written wrote is
 * told by the symmetry the two show (`writesTheSame`), and has that text, not written again.
 */
function writer(input: SymmetryInput, what: readonly string[]): (r: number[]) => string {
  const adj = centresOnly(input) ? adjacency(input) : null;
  let last: { r: number[]; text: string } | null = null;
  return (r) => {
    if (last && adj && writesTheSame(input, adj, what, last.r, r)) return last.text;
    last = { r, text: written(input, what, r) };
    return last.text;
  };
}

/**
 * Whether two orders of a molecule whose centres are all the configurations it gives write it the same: the map that takes each atom
 * to the one in its place in the other keeps what each is, how each centre is set by its neighbours' places, and every bond.
 */
function writesTheSame(input: SymmetryInput, adj: ReturnType<typeof adjacency>, what: readonly string[], p: readonly number[], q: readonly number[]): boolean {
  const at = new Int32Array(q.length);
  q.forEach((v, a) => (at[v] = a));
  const set = (a: number, r: readonly number[]) => {
    const t = input.atoms[a].tetra;
    return t ? t.volume * parity(t.neighbours.map((m) => (m < 0 ? Infinity : r[m]))) : null;
  };
  for (let a = 0; a < p.length; a++) {
    const b = at[p[a]];
    if (a === b && adj[a].every((e) => at[p[e.to]] === e.to)) continue;
    if (what[a] !== what[b] || adj[a].length !== adj[b].length || set(a, p) !== set(b, q)) return false;
    for (const e of adj[a]) {
      const to = at[p[e.to]];
      // (two atoms bonded twice over: written out)
      if (adj[a].some((x) => x !== e && x.to === e.to) || !adj[b].some((x) => x.to === to && x.said === e.said)) return false;
    }
  }
  return true;
}

/**
 * The molecule written by its atoms' places (`r`, each atom alone): each
 * place's atom - what it is, how a stereocentre there is set - and the
 * bonds between places, with a double bond's cis or trans; the same text
 * for two orders only where they are the same molecule the same way.
 */
function written(input: SymmetryInput, what: readonly string[], r: readonly number[]): string {
  const adj = adjacency(input);
  const at = new Array<number>(r.length);
  r.forEach((p, a) => (at[p] = a));
  const pad = (v: number) => String(v).padStart(6, "0");
  const atoms = at.map((a) => {
    const t = input.atoms[a].tetra;
    return t ? `${what[a]}@${t.volume * parity(t.neighbours.map((m) => (m < 0 ? Infinity : r[m])))}` : what[a];
  });
  const bonds = input.bonds
    .map((b) => {
      const [p, q] = r[b.a] < r[b.b] ? [b.a, b.b] : [b.b, b.a];
      // (cis or trans as its ends' lower-ranked neighbours have it, whichever neighbours it was given against: endSet)
      const refs = b.stereo ? refsByEnd(adj, b) : null;
      const st = b.stereo && refs ? `:${(b.stereo.cis ? 1 : -1) * endSet(adj, r, b.a, b.b, refs[0]) * endSet(adj, r, b.b, b.a, refs[1]) > 0 ? "c" : "t"}` : "";
      return `${pad(r[p])}${pad(r[q])}:${orderSaid(b)}${st}`;
    })
    .sort();
  const pis = at.map((a) => (input.atoms[a].pi ?? []).map((m) => pad(r[m])).sort().join(".")).join(";");
  // (an axis's sense likewise, as its ends' lower-ranked neighbours have it - the same seen from either end)
  const axes = (input.axes ?? [])
    .map((x) => {
      const [u, v] = x.atoms;
      const [a, b] = r[u] < r[v] ? [u, v] : [v, u];
      return `${pad(r[a])}${pad(r[b])}:${x.sense * endSet(adj, r, u, across(adj, u, v), x.refs[0]) * endSet(adj, r, v, across(adj, v, u), x.refs[1])}`;
    })
    .sort();
  // (an odd cumulene's cis or trans likewise, by its ends)
  const cumulated = (input.cumulated ?? [])
    .map((x) => {
      const [u, v] = x.atoms;
      const [a, b] = r[u] < r[v] ? [u, v] : [v, u];
      const set = (x.cis ? 1 : -1) * endSet(adj, r, u, across(adj, u, v), x.refs[0]) * endSet(adj, r, v, across(adj, v, u), x.refs[1]);
      return `${pad(r[a])}${pad(r[b])}:${set > 0 ? "c" : "t"}`;
    })
    .sort();
  // (a metal's donors across from each other, each pair by its places, lower first: written only where given, so a
  //  structure with none is written as it always was)
  const arranged = (input.arrangements ?? [])
    .map((x) => `${pad(r[x.metal])}:${x.pairs.map(([p, q]) => (r[p] < r[q] ? pad(r[p]) + pad(r[q]) : pad(r[q]) + pad(r[p]))).sort().join(".")}`)
    .sort();
  // (and a centre's donors as they stand, whole, by its shape and their places in the least of the orders the shape turned gives)
  const shaped = (input.shaped ?? []).map((x) => `${pad(r[x.metal])}:${x.shape}:${leastTurned(x.shape, x.sites.map((d) => r[d])).map(pad).join("")}`).sort();
  return `${atoms.join(";")}|${bonds.join(" ")}|${pis}|${axes.join(" ")}${cumulated.length ? `|${cumulated.join(" ")}` : ""}${arranged.length ? `|m${arranged.join(" ")}` : ""}${shaped.length ? `|s${shaped.join(" ")}` : ""}`;
}

/**
 * Each atom's rank (`r`) parted by what `key` says of it: `ranksOf` of the keys `${r[i]} padded to six}/${key(i)}` - the ranks
 * first, then the keys within each, sorted - with a key asked only of an atom whose rank it shares with another, so that a
 * refinement pays only for the atoms still alike. With the atoms of the classes it parted (`split`). `near`: only classes with an atom
 * marked in it are asked, where the rest are known to be alike by `key`; null, every one.
 */
function parted(r: readonly number[], key: (i: number) => string, near: Uint8Array | null = null): { next: number[]; split: number[] } {
  const n = r.length;
  // (the atoms of each rank in turn, each rank's from `start` on: ranks are whole numbers below the number of atoms)
  const start = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) start[r[i] + 1]++;
  for (let v = 0; v < n; v++) start[v + 1] += start[v];
  const fill = start.slice(0, n);
  const members = new Int32Array(n);
  for (let i = 0; i < n; i++) members[fill[r[i]]++] = i;
  const next = new Array<number>(n);
  const split: number[] = [];
  let rank = 0;
  for (let v = 0; v < n; v++) {
    const [from, to] = [start[v], start[v + 1]];
    if (from === to) continue;
    let asked = to - from > 1 && !near;
    if (near && to - from > 1) for (let k = from; k < to && !asked; k++) asked = near[members[k]] === 1;
    if (!asked) {
      for (let k = from; k < to; k++) next[members[k]] = rank;
      rank++;
      continue;
    }
    const atoms = Array.from(members.subarray(from, to));
    const keys = atoms.map(key);
    const distinct = [...new Set(keys)].sort();
    const at = new Map(distinct.map((k, i) => [k, rank + i]));
    atoms.forEach((a, i) => (next[a] = at.get(keys[i])!));
    rank += distinct.length;
    if (distinct.length > 1) for (const a of atoms) split.push(a);
  }
  return { next, split };
}

/** Each key's rank among the distinct keys, in sorted order. */
function ranksOf(keys: readonly string[]): number[] {
  const distinct = [...new Set(keys)].sort();
  const at = new Map(distinct.map((k, i) => [k, i]));
  return keys.map((k) => at.get(k)!);
}

const classes = (r: readonly number[]): number => {
  const seen = new Uint8Array(r.length);
  let count = 0;
  for (const v of r) if (!seen[v]) count += seen[v] = 1;
  return count;
};
