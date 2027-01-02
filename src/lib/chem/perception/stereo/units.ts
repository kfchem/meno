/**
 * Where a structure can carry a configuration and carries none, and identity's fill of it (foundation part 13, design 3.8): the
 * candidates by shape (`blanksOf`), the values each may take (`valuesOf`, `given`), and the fill that gives each blank that sets
 * nothing a configuration, so that a structure written with it and without it is one (`filledIn`). Moved here unchanged from
 * lib/chem/identity (part 13's move), which imports it back; what a later step changes is pinned in this file's test as it stands.
 */
import { AROMATIC } from "../aromatic";
import { elementOf, endsAsDrawn } from "../chalcogenEnds";
import { arrangedCentre, cagesCorner, drawnRoundMetal, shapedCentre } from "../elements";
import { acrossIn, arrangementsIn, donorsOf, leastTurned, mirrored, type Polyhedral } from "../polyhedral";
import { canonicalSearched, canonicalWritten, oneQuestion, piLinks, ranOut, settingCisTrans, symmetryClasses, type SymmetryInput } from "../symmetry";
import { CENTRE_ELEMENTS, inSmallRing } from "./candidates";
import { lonePairCentres, trigonalEnd } from "./lonePairs";
import { runsOf } from "./runs";
import { tiesOf, volumeOfThree, type Tie } from "./ties";
import { BRIDGE_MOST } from "../cages";

/**
 * Two donors of one metal that its ligand joins by a ring of this many atoms or fewer, the metal counted, are never across: a chelate's
 * five- or six-membered ring cannot span the metal (found in the chemistry check). Larger rings may - a porphyrin's opposite N, joined
 * only by a ring of ten - so a filled arrangement may put those across; one read stands as read. Read by identity's fill and by the
 * SMILES reader, which refuses a mark that puts two such donors across (lib/chem/chelateRing re-exports it).
 */
export const CHELATE_RING = 7;

/** A metal, as identity's fill asks: one ligands are drawn round (../elements `drawnRoundMetal`). */
const isMetal = (el: string): boolean => drawnRoundMetal.has(el);

/**
 * A place that could carry a configuration and carries none: a centre (its
 * neighbours in the order the configuration names them, a lone pair or an
 * implicit H last), a double bond, an allene's axis or an odd cumulene's
 * cis or trans - each with its own atoms and, for the search's prefilter,
 * the groups whose two alike would let it set nothing.
 */
export type Blank = (
  | { kind: "centre"; at: number; neighbours: number[] }
  | { kind: "biaryl"; at: number }
  | { kind: "bond"; at: number; refs: [number, number] }
  | { kind: "axis" | "cumulated"; ends: [number, number]; refs: [number, number] }
  | { kind: "metal"; at: number; pairings: (readonly [number, number])[][]; mainGroup?: { given: boolean } }
) & { own: number[]; sides: number[][] };

/**
 * Where a structure could carry a configuration and carries none, by shape
 * alone (the candidates; no symmetry asked): an atom of B, C, Si, Ge,
 * Sn, Pb, N, P, As, Sb, Bi, S, Se or Te with four groups, at most one of
 * them a plain hydrogen, or three and a lone pair it keeps
 * (./lonePairCentres) - an H among the three for a P, As, Sb or Bi (a
 * secondary phosphine's P); a double bond, each end with a group but the other
 * end and no other double bond, each end trigonal-planar (./lonePairs
 * `trigonalEnd`), in no ring of seven or fewer (./candidates `inSmallRing`); and a
 * run of cumulated double bonds between two carbons, each with a group -
 * even, an axis; odd, a cis or trans. A biaryl's axis is none: only a
 * drawing states one (ST-1.7). A main-group atom of six bonds
 * (../elements `arrangedCentre`) stands among the metals, `mainGroup`, its
 * arrangement given or not: given where it sets nothing, it is taken off
 * (`filledIn`), as a biaryl's axis is.
 */
export function blanksOf(g: SymmetryInput): Blank[] {
  const n = g.atoms.length;
  const around: number[][] = g.atoms.map(() => []);
  const doubles: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
    if (b.order === 2) {
      doubles[b.a].push(b.b);
      doubles[b.b].push(b.a);
    }
  }
  for (const a of around) a.sort((x, y) => x - y);
  // (its element as written: identity's own marks - a mass number, an unpaired electron, a centre's shared ends - taken off: `compared`)
  const element = (i: number) => elementOf(g.atoms[i].el);
  const hs = (i: number) => g.atoms[i].hs ?? 0;
  // (a centre whose end chalcogens share their bonds read by the lone-pair rule as drawn: ../chalcogenEnds `endsAsDrawn`)
  const pyramid = lonePairCentres(
    g.atoms.map((a, i) => ({ el: element(i), charge: a.charge ?? 0, hs: a.hs ?? 0 })),
    endsAsDrawn(g.atoms, g.bonds),
  );
  const out: Blank[] = [];
  for (let i = 0; i < n; i++) {
    if (g.atoms[i].tetra || !CENTRE_ELEMENTS.has(element(i)) || hs(i) > 1) continue;
    if (around[i].length + hs(i) === 4) out.push({ kind: "centre", at: i, neighbours: [...around[i], ...(hs(i) ? [-1] : [])], own: [i], sides: [around[i]] });
    // (three groups and a lone pair it keeps - with an H among the three, carried, a P's, As's, Sb's or Bi's as it is without one: a
    //  secondary phosphine's P, the maintainer's ruling of 2026-11-06, ./lonePairs; its H last, the lone pair understood)
    else if (around[i].length + hs(i) === 3 && pyramid(i)) out.push({ kind: "centre", at: i, neighbours: [...around[i], ...(hs(i) ? [-1] : [])], own: [i], sides: [around[i]] });
  }
  const others = (end: number, partner: number) => around[end].filter((m) => m !== partner);
  const orders = g.atoms.map(() => 0);
  for (const b of g.bonds) {
    orders[b.a] += b.order;
    orders[b.b] += b.order;
  }
  const trigonal = (i: number) => trigonalEnd(element(i), g.atoms[i].charge ?? 0, around[i].length, orders[i], hs(i));
  g.bonds.forEach((b, k) => {
    if (b.order !== 2 || b.stereo || doubles[b.a].length !== 1 || doubles[b.b].length !== 1) return;
    const [p, q] = [others(b.a, b.b), others(b.b, b.a)];
    if (!p.length || !q.length || !trigonal(b.a) || !trigonal(b.b) || inSmallRing(g, k)) return;
    out.push({ kind: "bond", at: k, refs: [p[0], q[0]], own: [b.a, b.b], sides: [p, q] });
  });
  // (a run: from an end of one double bond through atoms of two to the other end of one - through an atom bonded by its two
  //  double bonds alone that they leave with no lone pair, the readers' rule, ./runs `linearMiddle`: no blank of an axis where no reader reads one)
  const given = new Set([...(g.axes ?? []), ...(g.cumulated ?? [])].map((x) => [...x.atoms].sort((u, v) => u - v).join(",")));
  const linearRuns = runsOf({ atoms: g.atoms.map((a, i) => ({ el: element(i), charge: a.charge ?? 0 })), bonds: g.bonds }, "linear").all;
  for (const run of linearRuns) {
    const [e, f] = [run.atoms[0], run.atoms[run.atoms.length - 1]];
    const count = run.doubles;
    if (doubles[e].length !== 1 || doubles[f].length !== 1 || element(e) !== "C" || element(f) !== "C" || given.has(`${e},${f}`)) continue;
    const [p, q] = [others(e, doubles[e][0]), others(f, doubles[f][0])];
    if (!p.length || !q.length) continue;
    out.push({ kind: count % 2 ? "cumulated" : "axis", ends: [e, f], refs: [p[0], q[0]], own: [e, f], sides: [p, q] });
  }
  // (a metal of four or six donors whose arrangement is not given, with the pairings that can be: none with two donors
  //  across that the ligand joins by a ring of `CHELATE_RING` atoms or fewer, the metal counted - a chelate's two ends
  //  are never across, a porphyrin's opposite N may be. Bonds through the metal are not the ligand's: `ligandNear` from a
  //  donor walks no further than the metal)
  const ringed = starsOut(g);
  const arranged = new Map((g.arrangements ?? []).map((x) => [x.metal, x.pairs]));
  const orderAt = new Map(g.bonds.map((b) => [b.a < b.b ? `${b.a},${b.b}` : `${b.b},${b.a}`, b.order]));
  for (let m = 0; m < n; m++) {
    const donors = around[m];
    const mainGroup = !isMetal(element(m));
    if (!arrangedCentre(element(m), donors.length) || (mainGroup ? cagesCorner(donors, (i) => around[i]) : arranged.has(m)) || hs(m)) continue;
    const joined = (p: number, q: number) => ligandNear(ringed, m, donorAtoms(g, p), donorAtoms(g, q), CHELATE_RING - 2);
    const unjoined = pairingsOf(donors).filter((pairing) => pairing.every(([p, q]) => !joined(p, q)));
    // (and two donors a third holds flat across from each other in every pairing: a porphyrin's opposite N, terpyridine's
    //  outer two - `heldFlat`. Pairs that cannot all be had together leave the pairings as they were: never closed by a fault)
    const held = donors.length === 6 ? heldFlat(m, donors, around, (p, q) => orderAt.get(p < q ? `${p},${q}` : `${q},${p}`) ?? 1, element) : [];
    const across = unjoined.filter((pairing) => held.every(([p, q]) => pairing.some(([x, y]) => (x === p && y === q) || (x === q && y === p))));
    const pairings = across.length ? across : unjoined;
    if (pairings.length) out.push({ kind: "metal", at: m, pairings, own: [m], sides: [donors], ...(mainGroup ? { mainGroup: { given: arranged.has(m) } } : {}) });
  }
  // (a biaryl's axis drawn: no place of its own when blank - only a drawing states one - so where it sets nothing, its
  //  plain form is no axis at all, as a biaryl drawn with none)
  (g.axes ?? []).forEach((x, k) => {
    const [u, v] = x.atoms;
    if (around[u].includes(v)) out.push({ kind: "biaryl", at: k, own: [u, v], sides: [others(u, v), others(v, u)] });
  });
  return out;
}

/** The structure with `b` given a configuration: one sense or the other (a biaryl's axis turned, or as drawn). */
export function given(g: SymmetryInput, b: Exclude<Blank, { kind: "metal" }>, up: boolean): SymmetryInput {
  if (b.kind === "biaryl") return up ? g : { ...g, axes: g.axes!.map((x, i) => (i === b.at ? { ...x, sense: x.sense === 1 ? -1 : 1 } : x)) };
  if (b.kind === "centre") return { ...g, atoms: g.atoms.map((a, i) => (i === b.at ? { ...a, tetra: { neighbours: b.neighbours, volume: up ? 1 : -1 } } : a)) };
  if (b.kind === "bond") return { ...g, bonds: g.bonds.map((x, i) => (i === b.at ? { ...x, stereo: { refs: b.refs, cis: up } } : x)) };
  if (b.kind === "axis") return { ...g, axes: [...(g.axes ?? []), { atoms: b.ends, refs: b.refs, sense: up ? 1 : -1 }] };
  return { ...g, cumulated: [...(g.cumulated ?? []), { atoms: b.ends, refs: b.refs, cis: up }] };
}

/**
 * The structure with `b` given each value it can have: a centre's, a double bond's, an axis's or a cumulene's two
 * senses (a biaryl's: as drawn, then turned); a metal's every pairing that can be.
 */
export function valuesOf(g: SymmetryInput, b: Blank): SymmetryInput[] {
  if (b.kind !== "metal") return [given(g, b, true), given(g, b, false)];
  const others = (g.arrangements ?? []).filter((x) => x.metal !== b.at);
  return b.pairings.map((pairs) => ({ ...g, arrangements: [...others, { metal: b.at, pairs }] }));
}

/** Every way of pairing off `donors` (four: three ways; six: fifteen), each pair lower first. */
function pairingsOf(donors: readonly number[]): (readonly [number, number])[][] {
  if (!donors.length) return [[]];
  const [first, ...rest] = donors;
  return rest.flatMap((q) => pairingsOf(rest.filter((r) => r !== q)).map((more) => [[Math.min(first, q), Math.max(first, q)] as const, ...more]));
}

/**
 * The pairs of a six-donor metal `m`'s donors a third holds flat across from each other (found in the chemistry check): B, a
 * donor in a ring of five or six that does not hold the metal, B and its two neighbours in that ring trigonal, and from each
 * of those two a path of trigonal atoms - B's neighbour and one or two more, a chelate ring of five or six with the metal -
 * to one donor: those two donors are across. A porphyrin's opposite N, terpyridine's outer two, a pincer's whose arms are
 * trigonal. A path of CH2 - cyclam, dien, salen - holds nothing flat. Trigonal: an atom with a double or aromatic bond, or an
 * N in a ring of five or six whose two neighbours in that ring each have one (a pyrrole's).
 */
function heldFlat(m: number, donors: readonly number[], around: readonly number[][], order: (p: number, q: number) => number, element: (i: number) => string): [number, number][] {
  const doubled = (i: number) => around[i].some((j) => order(i, j) === 2 || order(i, j) === AROMATIC);
  // (a ring of five or six through B and its two neighbours x and y, not through the metal: x to y in three or four bonds)
  const ringed = (b: number, x: number, y: number) => {
    let at = [x];
    const seen = new Set([b, m, x]);
    for (let d = 1; d <= 4 && at.length; d++) {
      const next: number[] = [];
      for (const u of at)
        for (const v of around[u]) {
          if (v === y && d >= 3) return true;
          if (seen.has(v)) continue;
          seen.add(v);
          next.push(v);
        }
      at = next;
    }
    return false;
  };
  // (trigonal: a double or aromatic bond of its own; or an N in a ring of five or six whose two neighbours in that ring each have
  //  one - a pyrrole's. An NH linking two rings by single bonds is not held flat for sure: never counted so)
  const trigonal = (i: number) => {
    if (doubled(i)) return true;
    if (element(i) !== "N") return false;
    const near = around[i].filter((j) => j !== m && doubled(j));
    return near.some((j, k) => near.slice(k + 1).some((l) => ringed(i, j, l)));
  };
  // (the one donor reached from x - B's neighbour - by trigonal atoms, x and one or two more between B and it; none, or two, and null)
  const donorBy = (b: number, x: number): number | null => {
    const found = new Set<number>();
    const walk = (path: number[]) => {
      const last = path[path.length - 1];
      if (path.length >= 2) for (const d of around[last]) if (d !== b && d !== m && donors.includes(d) && !path.includes(d)) found.add(d);
      if (path.length === 3) return;
      for (const v of around[last]) if (v !== b && v !== m && !path.includes(v) && !donors.includes(v) && trigonal(v)) walk([...path, v]);
    };
    walk([x]);
    return found.size === 1 ? [...found][0] : null;
  };
  const out: [number, number][] = [];
  for (const b of donors) {
    if (!trigonal(b)) continue;
    const near = around[b].filter((x) => x !== m && trigonal(x));
    for (let i = 0; i < near.length; i++)
      for (let j = i + 1; j < near.length; j++) {
        if (!ringed(b, near[i], near[j])) continue;
        const [a, c] = [donorBy(b, near[i]), donorBy(b, near[j])];
        if (a != null && c != null && a !== c && !out.some(([p, q]) => (p === a && q === c) || (p === c && q === a))) out.push([a, c]);
      }
  }
  return out;
}

/**
 * Each atom's neighbours as a chelate's ring counts them: the atoms of a metal's pi ligand each bonded to the metal, and the star that
 * stands for them (`pi`) no atom of the ring - a 1,1'-bis(phosphino)ferrocene's is of six, the metal, P, C, Fe, C and P.
 */
function starsOut(g: SymmetryInput): number[][] {
  const around: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds)
    for (const p of donorAtoms(g, b.a))
      for (const q of donorAtoms(g, b.b)) {
        around[p].push(q);
        around[q].push(p);
      }
  return around;
}

/** The atoms a metal's donor `d` binds by: a star's pi system (cyclooctadiene's C=C), else itself. */
const donorAtoms = (g: SymmetryInput, d: number): readonly number[] => g.atoms[d].pi ?? [d];

/** Whether two donors of metal `m`, binding by the atoms `from` and by the atoms `to`, are joined, not through the metal, within `most` bonds. */
function ligandNear(around: readonly number[][], m: number, from: readonly number[], to: readonly number[], most: number): boolean {
  let at = from;
  const seen = new Set([...from, m]);
  if (to.some((q) => seen.has(q))) return true;
  for (let d = 1; d <= most && at.length; d++) {
    const next: number[] = [];
    for (const x of at)
      for (const y of around[x]) {
        if (to.includes(y)) return true;
        if (seen.has(y)) continue;
        seen.add(y);
        next.push(y);
      }
    at = next;
  }
  return false;
}

/** The structure with no configuration at all: what its symmetry by constitution alone is asked of (`filledIn`'s prefilter). */
function unconfigured(g: SymmetryInput): SymmetryInput {
  return {
    atoms: g.atoms.map(({ tetra: _tetra, ...a }) => a),
    bonds: g.bonds.map(({ stereo: _stereo, ...b }) => b),
  };
}

/**
 * The centres the rings of `g` tie to each other (./ties `tiesOf`): a cage's bridgeheads, which stand only out,out, and a small fused
 * bicycle's junctions, which join only cis. Found through no metal: a donor's hand follows from how its metal holds it.
 */
export function tiesWithin(g: SymmetryInput): Tie[] {
  const at = (i: number) => isMetal(elementOf(g.atoms[i].el));
  const bonds = g.bonds.filter((b) => !at(b.a) && !at(b.b));
  // (two rings sharing an atom, at the least: an atom with three bonds or more at each of a tie's two ends)
  const count = g.atoms.map(() => 0);
  for (const b of bonds) [b.a, b.b].forEach((i) => count[i]++);
  return count.filter((k) => k > 2).length < 2 ? [] : tiesOf({ atoms: g.atoms, bonds });
}

/**
 * `g` with each centre that is given none, and is tied to one that is given (`tiesWithin`), given the one sense it can have: camphor
 * drawn with a wedge at one bridgehead is camphor drawn with both. Gone on with until nothing more follows - adamantane's four from
 * one. Two that were drawn the way no cage can have stay as drawn, and a centre two others say opposite things of stays with none, so
 * it never turns on the order the atoms came in. None is given to one of `none`, whose sense says nothing.
 */
function tiesFollowed(g: SymmetryInput, ties: readonly Tie[], none?: ReadonlySet<number>): SymmetryInput {
  const blank = (i: number) => !g.atoms[i].tetra && !none?.has(i);
  let now = g;
  while (ties.some((t) => (now.atoms[t.a].tetra && blank(t.b) && !now.atoms[t.b].tetra) || (now.atoms[t.b].tetra && blank(t.a) && !now.atoms[t.a].tetra))) {
    const blanks = new Map(blanksOf(now).flatMap((b) => (b.kind === "centre" && blank(b.at) ? [[b.at, b.neighbours] as const] : [])));
    const said = new Map<number, Set<1 | -1>>();
    for (const t of ties)
      for (const [from, to, three, toward] of [[t.a, t.b, t.ta, t.tb], [t.b, t.a, t.tb, t.ta]] as const) {
        const tetra = now.atoms[from].tetra;
        const neighbours = blanks.get(to);
        if (!tetra || !neighbours || three.some((x) => !tetra.neighbours.includes(x)) || toward.some((x) => !neighbours.includes(x))) continue;
        // (the two volumes opposite: ./ties `Tie`)
        const volume = volumeOfThree(tetra.neighbours, tetra.volume, three) === volumeOfThree(neighbours, 1, toward) ? -1 : 1;
        said.set(to, (said.get(to) ?? new Set<1 | -1>()).add(volume));
      }
    const follows = new Map([...said].flatMap(([i, volumes]) => (volumes.size === 1 ? [[i, [...volumes][0]] as const] : [])));
    if (!follows.size) return now;
    now = { ...now, atoms: now.atoms.map((a, i) => (follows.has(i) ? { ...a, tetra: { neighbours: blanks.get(i)!, volume: follows.get(i)! } } : a)) };
  }
  return now;
}

/**
 * The structure with every configuration that sets nothing filled in, so
 * that it is one structure whether that configuration is drawn or not
 * (a rule of the chemistry check): nothing drawn is ever taken out, but
 * at a centre or double bond two of whose groups are alike - two ends, or
 * two whole groups (`groupsAlike`) - which sets nothing however the rest is
 * given: there no configuration is written, drawn or not; and a double
 * bond's or an odd cumulene's cis or trans, or an allene's sense, that sets
 * nothing with the rest as given (perception/symmetry `settingCisTrans`) is
 * taken off. A
 * place that could carry a configuration and carries none (`blanksOf`) is
 * given one where both senses write the same text: such a place sets
 * nothing, so writing it changes no compound - an isopropyl's CH, the
 * third centre of the cis,trans 1,2,3-trimethylcyclopropane written with
 * its trans pair; a double bond, an odd cumulene or an allene's axis so is
 * left with none, and asked no more (below). A place whose
 * two senses write two texts is open, and stays so: the cis pair's third
 * centre, which decides between two compounds.
 *
 * One at a time: the lowest in the canonical order of the structure as it
 * then is, then asked again. The order matters - filling one place can
 * leave another open ((4-methylcyclohexylidene)acetic acid with nothing
 * given: its centre alone sets nothing, and its double bond alone, but
 * once either is filled the other decides) - so it is always the
 * canonical order, and the text does not depend on the order the atoms
 * came in. That this order gives one form for every structure is not
 * proved: it is held by the chemistry check's known answers and, over every writing of
 * fourteen structures, by the tests: never one identity for two meanings,
 * and a writing that states one compound has that compound's text. Where
 * writings that leave the same thing unsaid in different ways get two
 * identities, they are alike told apart, never two unlike joined, and only
 * where no single compound is stated. A double bond, an odd cumulene or an
 * allene's axis that sets nothing is left with none, never filled: a cis or
 * trans or a sense given there is none to every canonical reading (perception/symmetry
 * `settingCisTrans`) while the rest stays open, so filled, it would turn
 * into a configuration again once another place was filled - that acid
 * with its double bond filled and then its centre would have one
 * enantiomer's text, though it states neither. So that acid drawn with its
 * double bond bent, with its centre wedged, or with nothing at all is one
 * structure.
 *
 * A metal of four or six donors whose arrangement is not given - which of
 * its donors are across from each other - is such a place too, its values
 * every pairing that can be (none with a chelate's two ends across): filled
 * where all of them write one text (PtCl4 2-, Pt(en)Cl2, [Co(en)3]3+), open
 * where they do not (cisplatin with none given). A main-group atom of six
 * bonds - SF6's, SF4Cl2's - is one too, but never filled: where every
 * pairing writes one text it is written with none, one given there taken
 * off (SF5Cl, a tris(catecholato)phosphate), so that a structure in which
 * none is given is written as it is without any such reading; where they
 * do not (cis- and trans-SF4Cl2), one given is written and none given is
 * open.
 *
 * A centre's donors given whole, by their corners (../polyhedral: an
 * octahedron's hand, a trigonal bipyramid, a square pyramid), are written
 * so only where that sets something: an octahedron whose mirror image
 * writes the same text ([CoCl2(NH3)4]+, trans-[Co(en)2Cl2]+) is the one
 * given its donors across alone, and a centre of five all of whose
 * arrangements in its shape do (Fe(CO)5) the one given none - each read
 * again as that (`shapesSettingNothing`), so the two are one text by construction.
 *
 * A biaryl's axis is no such place when blank - only a drawing states one -
 * so one drawn that sets nothing (a 2,6-dimethylphenyl's) is the one thing
 * taken out: its plain form is a biaryl drawn with none.
 *
 * Its filled form is identity's own - never shown, drawn or saved.
 * The centres a structure's rings tie to each other (./ties: a small cage's
 * bridgeheads, a small fused bicycle's junctions) are filled as one, as
 * ./open asks them as one: given one, the others follow (`tiesFollowed`),
 * before anything else and with each place filled or tried. So camphor with
 * one bridgehead drawn is camphor with both, and a cage whose two ways round
 * are one structure - 1-chloro-4-methylbicyclo[2.2.2]octane, norbornene - is
 * one however much of it is drawn. Two drawn as no cage can have them stay.
 *
 * A place no two of whose groups (on one side, for a double bond's or a
 * run's ends) share a class of the structure's constitution is not tried,
 * unless it is tied to an open centre of its own class (norbornene's two):
 * every symmetry then keeps each place's sense, so how many places are
 * written one way is kept, and its two senses could only write two texts
 * (found in the chemistry check). Two texts the same are one
 * structure, whether the search finished or not; where it ran out of steps
 * and wrote two, that place is left as it is, and `complete` says so.
 */
export function filledIn(asGiven: SymmetryInput): Filled {
  return oneQuestion(() => {
    const found = filledNow(asGiven);
    return ranOut() ? { ...found, complete: false, text: undefined } : found;
  });
}
type Filled = { input: SymmetryInput; complete: boolean; text?: string; searches: number; settledMetals: number[] };

function filledNow(asGiven: SymmetryInput): Filled {
  // (what a file of an older version says of a structure followed no tie, and is read as that version wrote it: identity `identityBefore`, `identityUntied`)
  const ties = asGiven.atomByAtom || asGiven.untied ? [] : tiesWithin(asGiven);
  // (one bridgehead of a cage given says the other: half given is the same as wholly given from here on)
  const input = tiesFollowed(shapesRead(asGiven), ties);
  // (a cis or trans or an allene's sense given where it sets nothing, the rest as given - a cyclohexylidene's with its ring's
  //  C4 left open - taken off: perception/symmetry `settingCisTrans`, as every canonical reading takes it)
  let g = settingCisTrans(input);
  let complete = true;
  // (how many canonical searches the fill made - its cost, the same for the same structure whatever its atoms' order)
  let searches = 0;
  const written = (h: SymmetryInput) => (searches++, canonicalWritten(h));
  // (the text of the structure as it now is, where the last fill wrote it: `identity` asks for no search again)
  let text: string | undefined;
  // (a place two of whose groups are end atoms alike - a gem-dimethyl's, an isopropyl's, a tert-butyl's, a prenyl's
  //  C=C(CH3)2 - sets nothing whatever else is given: swapping the two turns it over and leaves all else. Filled first,
  //  with no search; and as it sets nothing in every completion, it changes no other place's two senses)
  const ends = endsAlike(g);
  // (and one two of whose groups are alike as wholes - PPh3's P, its three phenyls - likewise: `groupsAlike`. Each group's
  //  writing is small; the structure's own search, the costly part, is left for the places these do not settle. Such a
  //  centre or double bond sets nothing however the rest is given, so it carries no configuration at all - one drawn on it
  //  taken off, none filled in, it is offered no more: written so, its text never turns on which way it was filled in, as a
  //  sense picked by the order the atoms came in would where a search runs out of steps - Pd(PPh3)4, found in review)
  const every = blanksOf(unconfigured(g));
  const constitution = symmetryClasses(unconfigured(input));
  const centres = new Set(every.flatMap((b) => (b.kind === "centre" ? [b.at] : [])));
  // (a main-group atom of six bonds: a place of the groups that hold it only while its arrangement is given)
  const plainSix = new Set<number>();
  // (one given at a main-group atom that is no such place - a cage's corner, a tripod's - says nothing)
  const six = new Set(every.flatMap((b) => (b.kind === "metal" && b.mainGroup ? [b.at] : [])));
  const says = (m: number) => six.has(m) || isMetal(elementOf(g.atoms[m].el));
  if (g.arrangements?.some((x) => !says(x.metal))) g = { ...g, arrangements: g.arrangements.filter((x) => says(x.metal)) };
  // (a centre whose donors are given whole is a place of the groups that hold it, a centre of five among them: `blanksOf` has none of five)
  const shapedAt = (g.shaped ?? []).map((x) => x.metal);
  const placed = (b: Blank) => b.kind !== "metal" || !b.mainGroup || (g.arrangements ?? []).some((x) => x.metal === b.at);
  const plainAt = new Set<number>();
  const plainBond = new Set<number>();
  // (each group's text once written, kept from round to round: what is written holds no place and no configuration, and none comes to it)
  const wrote = new Map<string, string>();
  const settledHere = (b: Blank) => (b.kind === "centre" && plainAt.has(b.at)) || (b.kind === "bond" && plainBond.has(b.at));
  // (asked again until nothing more settles: a place settled is no place for the groups that hold it - each sense of it one
  //  structure, so two groups alike but for it are alike - and three tert-butyls on one carbon settle it, their own centres
  //  settled first: tri-tert-butylmethanol. And a cage's bridgehead two of whose bridges are alike: `bridgesAlike`)
  for (;;) {
    const places = new Set([...every.filter((b) => !settledHere(b) && placed(b)).flatMap((b) => b.own), ...shapedAt]);
    const alike = groupsAlike(g, places, constitution, wrote);
    const bridges = bridgesAlike(g, places, constitution, centres, wrote);
    const more = every.filter(
      (b) => !settledHere(b) && (b.kind === "centre" || b.kind === "bond") && b.sides.some((side, k) => ends(side) || alike(b.own[k] ?? b.own[0], side) || bridges(b.own[k] ?? b.own[0], side)),
    );
    // (and a main-group atom of six bonds all but one of whose groups are alike as wholes, as a metal's below: SF6, SF5Cl)
    const moreSix = every.flatMap((b) => (b.kind === "metal" && b.mainGroup && !plainSix.has(b.at) && alike.allButOne(b.at, b.sides[0]) ? [b.at] : []));
    if (!more.length && !moreSix.length) break;
    for (const b of more) {
      if (b.kind === "centre") plainAt.add(b.at);
      else if (b.kind === "bond") plainBond.add(b.at);
    }
    for (const m of moreSix) plainSix.add(m);
    if (g.arrangements?.some((x) => plainSix.has(x.metal))) g = { ...g, arrangements: g.arrangements.filter((x) => !plainSix.has(x.metal)) };
    g = { ...g, atoms: g.atoms.map(({ tetra, ...a }, i) => (plainAt.has(i) || !tetra ? a : { ...a, tetra })), bonds: g.bonds.map(({ stereo, ...b }, k) => (plainBond.has(k) || !stereo ? b : { ...b, stereo })) };
  }
  const settled = every.filter(settledHere);
  // (a metal all of whose donors, or all but one, are groups alike as wholes - Pd(PPh3)4, [Co(NH3)6]3+, RhCl(PPh3)3,
  //  PtCl3Br 2-: the odd one across any of the others, every pairing one structure, so it carries none, as such a centre
  //  carries no sense: one given taken off, none filled in, and no search - RhCl(PPh3)3's ran out of steps, found in review.
  //  A place inside those groups that
  //  sets nothing whatever else is given - each PPh3's P - is no place for this: however it is, the groups stay alike)
  const own = new Set([...every.filter(placed).flatMap((b) => b.own), ...shapedAt]);
  const loose = groupsAlike(g, new Set([...own].filter((x) => !settled.some((b) => b.own.includes(x)))), constitution, wrote);
  const plainMetal = new Set([...plainSix, ...every.flatMap((b) => (b.kind === "metal" && !b.mainGroup && loose.allButOne(b.at, b.sides[0]) ? [b.at] : []))]);
  if (plainMetal.size) g = { ...g, arrangements: (g.arrangements ?? []).filter((x) => !plainMetal.has(x.metal)) };
  // (donors given whole that set nothing: the structure is the one not given them, read again as that)
  if (g.shaped?.length) {
    const none = shapesSettingNothing(g, loose, constitution, written);
    if (!none.complete) complete = false;
    if (none.metals.length) {
      const again = filledIn({ ...input, shaped: input.shaped!.filter((x) => !none.metals.includes(x.metal)) });
      return { ...again, complete: again.complete && complete, searches: again.searches + searches };
    }
  }
  // (said to whoever asks whether a metal is open - `arrangementOpen`: settled so, it is not)
  const settledMetals = [...plainMetal];
  // (a double bond, an odd cumulene or an allene's axis found to set nothing below: left with none, never given one - a cis or
  //  trans or a sense given there would be taken off by every canonical reading while its place stays open, and become a
  //  configuration again once another place was filled: (4-methylcyclohexylidene)acetic acid's C=C filled and then its C4,
  //  one enantiomer's text for a writing that states neither; an allene ending in that ring likewise)
  const leftNone = new Set<string>();
  const noneKey = (b: Blank) =>
    b.kind === "bond" ? `b${b.at}` : b.kind === "cumulated" || b.kind === "axis" ? `${b.kind[0]}${b.ends.join(",")}` : b.kind === "metal" && b.mainGroup ? `m${b.at}` : null;
  // (the places left: those not settled so; and none at a centre whose donors are given whole. Which of them are across from each other is
  //  part of what was given there and was found above to set something: asked again by itself it can have but the one way - a porphyrin's
  //  four N and its two others - and, taken off as setting nothing, would come back with the shape, the same question without end)
  const shapedHere = new Set(shapedAt);
  // (a place filled, or tried, with what its ring system ties to it; and one tied to an open place of its own class)
  const followed = (h: SymmetryInput) => tiesFollowed(h, ties, plainAt);
  const tiedAlike = (b: Blank, cs: readonly number[]) =>
    b.kind === "centre" &&
    ties.some((t) => {
      const other = t.a === b.at ? t.b : t.b === b.at ? t.a : null;
      return other != null && cs[other] === cs[b.at] && !g.atoms[other].tetra && !plainAt.has(other);
    });
  const open = (b: Blank) => !settledHere(b) && !(b.kind === "metal" && (plainMetal.has(b.at) || shapedHere.has(b.at))) && !leftNone.has(noneKey(b) ?? "");
  // (an axis or a cumulene of alike end atoms: filled, as before)
  for (const b of blanksOf(g)) if ((b.kind === "axis" || b.kind === "cumulated") && b.sides.some((side) => ends(side))) g = given(g, b, true);
  // (the classes of the constitution alone, coarser than every orbit of the structure with any configuration given)
  let classes: number[] | null = null;
  // (each fill gives one place or takes out one drawn axis, so there are never more rounds than places at the start: a round
  //  past that is a fault, and ends with what is filled so far, said incomplete, rather than running on)
  const most = blanksOf(g).filter(open).length;
  for (let round = 0; ; round++) {
    const blanks = blanksOf(g).filter(open);
    if (!blanks.length) return { input: g, complete, text, searches, settledMetals };
    // (the question's steps are gone: what is filled so far, said incomplete)
    if (round > most || ranOut()) return { input: g, complete: false, text: undefined, searches, settledMetals };
    classes ??= symmetryClasses(unconfigured(input));
    const cs = classes;
    const tried = blanks.filter((b) => b.sides.some((side) => new Set(side.map((m) => cs[m])).size < side.length) || tiedAlike(b, cs));
    if (!tried.length) return { input: g, complete, text, searches, settledMetals };
    // (one search of the structure as it is, where it is needed: the canonical order of its places, and its symmetries)
    let now: ReturnType<typeof canonicalSearched> | null = null;
    const searched = () => (now ??= (searches++, canonicalSearched(g)));
    if (tried.length > 1) {
      const rank = searched().ranks;
      const place = (b: Blank) => b.own.map((a) => rank[a]).sort((x, y) => x - y);
      tried.sort((p, q) => {
        const [x, y] = [place(p), place(q)];
        return x[0] - y[0] || (x[1] ?? -1) - (y[1] ?? -1);
      });
    }
    let next: SymmetryInput | null = null;
    for (const b of tried) {
      // (a symmetry of the structure that keeps the place and turns it over - two of a centre's groups swapped, or the two
      //  on one end of a double bond: its two senses are one structure, so it sets nothing, with no writing)
      if (b.kind !== "biaryl" && b.kind !== "metal" && turnedOver(b, searched().automorphisms)) {
        const none = noneKey(b);
        if (none) leftNone.add(none);
        next = none ? g : followed(given(g, b, true));
        text = undefined;
        break;
      }
      // (a metal two of whose pairings pair its donors' classes differently: two structures surely - a symmetry keeps every
      //  class - so it sets something, with no writing: PdCl2(PPh3)2's Cl across Cl, or across P)
      if (b.kind === "metal") {
        const byClass = b.pairings.map((pairs) => pairs.map(([x, y]) => [cs[x], cs[y]].sort((m, n) => m - n).join(",")).sort().join(" "));
        if (new Set(byClass).size > 1) continue;
      }
      const values = valuesOf(g, b).map(followed);
      const u = written(values[0]);
      // (the first value that writes another text, if any: a metal's fifteen pairings are not all written where two differ)
      let d: ReturnType<typeof canonicalWritten> | null = null;
      for (const v of values.slice(1)) {
        const w = written(v);
        if (w.text === u.text) continue;
        d = w;
        break;
      }
      // (one text is one structure, whether the search finished or not: it writes the whole of it)
      if (!d) {
        const none = noneKey(b);
        // (a main-group atom's arrangement that sets nothing: given, the structure is the one given none there, read again as that;
        //  not given, left with none)
        if (b.kind === "metal" && b.mainGroup) {
          if (b.mainGroup.given) {
            const again = filledIn({ ...input, arrangements: (input.arrangements ?? []).filter((x) => x.metal !== b.at) });
            return { ...again, complete: again.complete && complete, searches: again.searches + searches };
          }
          settledMetals.push(b.at);
        }
        if (none) leftNone.add(none);
        next = b.kind === "biaryl" ? { ...g, axes: g.axes!.filter((_, i) => i !== b.at) } : none ? g : values[0];
        text = b.kind === "biaryl" || none ? undefined : u.complete ? u.text : undefined;
        break;
      }
      if (!u.complete || !d.complete) complete = false;
    }
    if (!next) return { input: g, complete, text: undefined, searches, settledMetals };
    g = next;
  }
}

/**
 * The structure with what it gives of its centres' donors whole (`SymmetryInput` `shaped`) read: one that is not of all the donors of a
 * centre that has such a shape (../elements `shapedCentre`), or that puts two on one corner, left out; and an octahedron's donors across,
 * which it says, among the arrangements given. `input` itself where none is given.
 */
function shapesRead(input: SymmetryInput): SymmetryInput {
  if (!input.shaped) return input;
  const { shaped: given, ...rest } = input;
  const around: number[][] = input.atoms.map(() => []);
  for (const b of input.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  const shaped = given.filter(({ metal: m, shape, sites }, k) => {
    const el = elementOf(input.atoms[m].el);
    if (given.findIndex((x) => x.metal === m) !== k || !shapedCentre(el, sites.length) || sites.length !== donorsOf(shape) || (input.atoms[m].hs ?? 0)) return false;
    if (around[m].length !== sites.length || new Set(sites).size !== sites.length || !sites.every((d) => around[m].includes(d))) return false;
    return isMetal(el) || !cagesCorner(sites, (i) => around[i]);
  });
  const six = shaped.filter((x) => x.shape === "OC-6");
  const arrangements = [...(input.arrangements ?? []).filter((x) => !six.some((y) => y.metal === x.metal)), ...six.map((x) => ({ metal: x.metal, pairs: acrossIn(x) }))];
  return { ...rest, ...(input.arrangements || six.length ? { arrangements } : {}), ...(shaped.length ? { shaped } : {}) };
}

/**
 * Which of the centres `g` gives the donors of whole (`shaped`) that sets nothing at, the rest as given: an octahedron whose mirror image
 * is the same structure; a centre of five each of whose arrangements in its shape is. Its other arrangements are asked
 * - by its groups alike as wholes (`loose`): swapping those is a symmetry whatever else is given, so arrangements alike but for which of
 *   them is where are one structure, with no search; every centre that sets nothing so;
 * - by its donors' classes of the constitution (`classes`): arrangements that differ by them are two structures surely;
 * - else by writing them, centre by centre in the structure's canonical order: the first that sets nothing, for the rest are then asked
 *   of the structure without it (two centres can set something only together).
 */
function shapesSettingNothing(
  g: SymmetryInput,
  loose: (at: number, side: readonly number[]) => boolean,
  classes: readonly number[],
  written: (h: SymmetryInput) => { text: string; complete: boolean },
): { metals: number[]; complete: boolean } {
  const others = (x: Polyhedral): Polyhedral[] => (x.shape === "OC-6" ? [mirrored(x)] : arrangementsIn(x));
  // (whether the other arrangements all put donors of one kind, `kind` of each, where the one given does)
  const same = (x: Polyhedral, kind: (d: number) => number) => {
    const as = (y: Polyhedral) => leastTurned(y.shape, y.sites.map(kind)).join();
    return others(x).every((y) => as(y) === as(x));
  };
  const alike = g.shaped!.filter((x) => same(x, (d) => x.sites.find((e) => e === d || loose(x.metal, [e, d]))!));
  if (alike.length) return { metals: alike.map((x) => x.metal), complete: true };
  let asked = g.shaped!.filter((x) => same(x, (d) => classes[d]));
  if (!asked.length) return { metals: [], complete: true };
  if (asked.length > 1) {
    const { ranks } = canonicalSearched(g);
    asked = [...asked].sort((x, y) => ranks[x.metal] - ranks[y.metal]);
  }
  const text = written(g);
  let complete = text.complete;
  for (const x of asked) {
    const differs = others(x).some((y) => {
      const w = written({ ...g, shaped: g.shaped!.map((z) => (z === x ? y : z)) });
      if (!w.complete) complete = false;
      return w.text !== text.text;
    });
    // (one text is one structure, whether the search finished or not)
    if (!differs) return { metals: [x.metal], complete: true };
  }
  return { metals: [], complete };
}

/**
 * Whether one of `automorphisms` (each atom to atom) keeps place `b` and turns it over: keeps a centre and moves its groups
 * by an odd permutation, or keeps both ends of a double bond, an axis or a cumulene and swaps the two groups on one end only.
 * Then the place's two senses are one structure. False where none found does - the search's symmetries are those it met,
 * so this may miss one, never find one that is not.
 */
function turnedOver(b: Exclude<Blank, { kind: "biaryl" | "metal" }>, automorphisms: readonly (readonly number[])[]): boolean {
  return automorphisms.some((s) => {
    if (b.kind === "centre") {
      if (s[b.at] !== b.at) return false;
      const moved = b.neighbours.map((x) => b.neighbours.indexOf(x < 0 ? x : s[x]));
      if (moved.some((k) => k < 0)) return false;
      // (odd: as many cycles as there are groups, less an odd number)
      const seen = new Set<number>();
      let cycles = 0;
      for (let k = 0; k < moved.length; k++) {
        if (seen.has(k)) continue;
        cycles++;
        for (let j = k; !seen.has(j); j = moved[j]) seen.add(j);
      }
      return (moved.length - cycles) % 2 === 1;
    }
    const [e, f] = b.own;
    if (s[e] !== e || s[f] !== f) return false;
    const swapped = (side: readonly number[]) => side.length === 2 && s[side[0]] === side[1];
    return swapped(b.sides[0]) !== swapped(b.sides[1]);
  });
}

/**
 * Each atom's neighbours by the bonds of `g`, each star's the atoms of its pi system too and theirs the star (../symmetry `piLinks`).
 *
 * What each walk of this file does at a metal, and why:
 * - `groupsAlike` (and ./alike, which asks the same of a structure's symmetry) goes on through a metal and through a star: a group
 *   hanging from an atom is all that moves with it when two are exchanged - a ferrocenyl is all of the ferrocene, not one ring of
 *   it. Two groups a metal joins are two arms of one ring, as a cyclohexanol's are: no groups of their own, left to the search.
 * - `bridgesAlike` does the same for a cage's bridges, but where a metal joins them - norbornadiene held by both its C=C - finds them
 *   in the ligand by itself, through no metal and no star, and asks the whole structure.
 * - `ligandNear` never goes through the metal whose donors it asks about, but through any other, each atom of a pi ligand bonded to its
 *   metal and the star no atom of the ring (`starsOut`): how large a chelate's ring is is a matter of bonds.
 * - `heldFlat` goes by the bonds alone and not through the metal asked: what holds two donors flat is a path of trigonal atoms, and a
 *   star is none.
 */
export function withStars(g: SymmetryInput): number[][] {
  const around = piLinks(g);
  for (const b of g.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  return around;
}

/**
 * `atom` as one of a group written as a molecule of its own, `index` its atoms' places there: a star's pi system by those places, an
 * atom of it outside the group (a bridgehead, which the group's own atoms are marked by) left out.
 */
export function ofGroup({ pi, ...atom }: SymmetryInput["atoms"][number], index: ReadonlyMap<number, number>): SymmetryInput["atoms"][number] {
  return pi ? { ...atom, pi: pi.flatMap((m) => index.get(m) ?? []) } : atom;
}

/**
 * Whether `at` is a bridgehead of a cage two of whose bridges are alike: every group of `side` a bridge to one other atom -
 * cut from `at` and that atom, each its own part - as quinuclidine's three to its N; and two of them alike as wholes, with no
 * place in them (`places`) and no configuration, written the same with the atoms on each bridgehead marked. Exchanging the
 * two turns both bridgeheads over and moves nothing else, and a cage's bridgeheads stand only one way to each other, so the
 * sense at `at` says nothing. Two arms of a ring are no cage (1,4-dimethylcyclohexane's cis and trans), nor are bridges to
 * different atoms (tropine's C3): a centre still (found in the chemistry check).
 *
 * In a metal's complex the bridges may be no parts of their own: joined by a metal that holds two of them (norbornadiene on one
 * metal by both its C=C), or each on a metal whose own arrangement is open. The cage is then the ligand's by itself, its bridges
 * found through no metal and no star, and the whole structure is written both ways round, everything else as given
 * (`oneEitherWay`): one text, and the sense at `at` says nothing - PdCl2(norbornadiene); two, and it does - a bicyclooctadiene
 * with a methyl next to one bridgehead on each C=C, on a metal with a Cl across from one C=C and a Br across from the other.
 * `centres`: the atoms that could carry a sense.
 */
function bridgesAlike(g: SymmetryInput, places: ReadonlySet<number>, classes: readonly number[], centres: ReadonlySet<number>, wrote: Map<string, string>): (at: number, side: readonly number[]) => boolean {
  const around = withStars(g);
  const bonded = starsOut(g);
  const order = new Map<string, number>();
  const key = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  for (const b of g.bonds) order.set(key(b.a, b.b), b.order);
  const configured = new Set<number>();
  g.atoms.forEach((a, i) => a.tetra && configured.add(i));
  for (const b of g.bonds) if (b.stereo) [b.a, b.b].forEach((i) => configured.add(i));
  for (const x of [...(g.axes ?? []), ...(g.cumulated ?? [])]) x.atoms.forEach((i) => configured.add(i));
  // (the stars, and the metals: each atom ligands are drawn round, and each a star is on)
  const metals = new Set(g.atoms.flatMap((a, i) => (a.pi ? around[i].filter((m) => !a.pi!.includes(m)).concat(i) : isMetal(elementOf(a.el)) ? [i] : [])));
  /** How many atoms each atom is a neighbour of. */
  const metBy = new Int32Array(g.atoms.length);
  for (const all of around) for (const m of new Set(all)) metBy[m]++;
  /** The part reached from `from`, never through `at`, `far` or an atom of `held`; null past GROUP_MOST atoms. */
  const part = (from: number, at: number, far: number, held: ReadonlySet<number>): number[] | null => {
    const seen = new Set([at, far, from]);
    const out = [from];
    for (let k = 0; k < out.length; k++)
      for (const y of around[out[k]]) {
        if (seen.has(y) || held.has(y)) continue;
        if (out.length >= GROUP_MOST) return null;
        seen.add(y);
        out.push(y);
      }
    return out;
  };
  /** How many atoms a bridge has along it, by its bonds: from its atom on `at`'s side (`from`) to the nearest of its atoms on `far`. A way through a metal's pi ligand is none. */
  const bridgeLength = (group: readonly number[], from: number, far: number): number => {
    const inGroup = new Set(group);
    let at = [from];
    const seen = new Set([from]);
    for (let d = 1; at.length; d++) {
      if (at.some((a) => bonded[a].includes(far))) return d;
      const next: number[] = [];
      for (const u of at)
        for (const v of around[u]) {
          if (!inGroup.has(v) || seen.has(v) || !order.has(key(u, v))) continue;
          seen.add(v);
          next.push(v);
        }
      at = next;
    }
    return Infinity;
  };
  /** A bridge written as a molecule of its own, each of its atoms bound to a bridgehead marked so - and to an atom of `held`, by which: null where a place or a configuration is in it. */
  const text = (group: readonly number[], at: number, far: number, held: ReadonlySet<number>): string | null => {
    if (group.some((a) => places.has(a) || configured.has(a))) return null;
    const k = `${at}>${group[0]}>${far}${held.size ? "|held" : ""}`;
    const known = wrote.get(k);
    if (known != null) return known;
    const index = new Map(group.map((a, i) => [a, i]));
    const mark = (a: number) =>
      [at, far, ...around[a].filter((e) => held.has(e) && !index.has(e))].map((e, k) => (around[a].includes(e) ? `^${["on", "far"][k] ?? `held${e}`}${order.get(key(a, e)) ?? "pi"}` : "")).sort().join("");
    const atoms = group.map((a) => ({ ...ofGroup(g.atoms[a], index), el: `${g.atoms[a].el}${mark(a)}` }));
    const bonds = g.bonds.filter((b) => index.has(b.a) && index.has(b.b)).map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order }));
    const text = canonicalWritten({ atoms, bonds, alikeByFirst: g.alikeByFirst, atomByAtom: g.atomByAtom }).text;
    wrote.set(k, text);
    return text;
  };
  /** The other bridgehead, and the bridge from each of `side` to it, no part through an atom of `held`; null where `at` heads no cage so. */
  const bridgesOf = (at: number, side: readonly number[], held: ReadonlySet<number>): { far: number; own: number[][] } | null => {
    if (side.length < 3 || side.some((n) => held.has(n))) return null;
    // (the other bridgehead: an atom of the first bridge every group of `at` reaches it by, each by its own part)
    const first = part(side[0], at, -1, held);
    for (const far of first ?? []) {
      // (each bridge has an atom of its own on it)
      if (metBy[far] < side.length) continue;
      const parts = side.map((n) => (n === far ? null : part(n, at, far, held)));
      if (parts.some((q) => !q)) continue;
      const own = parts as number[][];
      // (each its own part, apart from the others, and each meeting the far bridgehead)
      if (own.some((_, k) => own.some((r, l) => l !== k && r.includes(side[k])))) continue;
      if (!own.every((q) => q.some((a) => around[a].includes(far)))) continue;
      // (every bridge of BRIDGE_MOST atoms or fewer between the two bridgeheads, along it: a longer one lets the bridgeheads
      //  stand in or out - in,out-bicyclo[4.4.1]undecane - and their senses to each other say which)
      if (own.some((q, k) => bridgeLength(q, side[k], far) > BRIDGE_MOST)) continue;
      return { far, own };
    }
    return null;
  };
  // (asked of the two bridgeheads of one cage, each of the other: written once)
  const turned = new Map<string, boolean>();
  /**
   * Whether the structure is one whichever way round `at` and `far` stand, the rest as given: each written with its bridges in one
   * order and the two of opposite sense, as a cage's bridgeheads stand to each other, and turned over together.
   */
  const oneEitherWay = (at: number, side: readonly number[], far: number, own: readonly (readonly number[])[]): boolean => {
    const known = turned.get(key(at, far));
    if (known != null) return known;
    const plain = (a: number) => around[a].filter((x) => order.has(key(a, x)));
    const ends = own.map((q) => q.filter((a) => order.has(key(a, far))));
    const both = centres.has(far);
    if (both && ends.some((e) => e.length !== 1)) return false;
    const last = (a: number, bridges: readonly number[]) => [...bridges, ...plain(a).filter((x) => !bridges.includes(x)), ...(g.atoms[a].hs ? [-1] : [])];
    const [near, beyond] = [last(at, side), last(far, ends.flat())];
    const way = (volume: 1 | -1) =>
      canonicalWritten({
        ...g,
        atoms: g.atoms.map((a, i) => (i === at ? { ...a, tetra: { neighbours: near, volume } } : both && i === far ? { ...a, tetra: { neighbours: beyond, volume: volume === 1 ? -1 : 1 } } : a)),
      }).text;
    const one = way(1) === way(-1);
    turned.set(key(at, far), one);
    return one;
  };
  // (a bridge with the stars that are its alone, whether a metal it is on has its donors' arrangement given, and whether one has a sense of
  //  its own given: a zinc on two N of a cage, with a Cl and a Br)
  const starred = (q: readonly number[]) => [...q, ...[...metals].filter((s) => g.atoms[s].pi?.every((a) => q.includes(a)))];
  const arranged = (q: readonly number[]) => (g.arrangements ?? []).some((x) => x.pairs.flat().some((d) => q.includes(d) || g.atoms[d].pi?.some((a) => q.includes(a))));
  const sensed = (q: readonly number[]) => starred(q).some((a) => around[a].some((m) => metals.has(m) && configured.has(m)));
  return (at, side) => {
    // (two bridges of two classes are never alike: nothing to look for where no two of its groups share one)
    if (new Set(side.map((x) => classes[x])).size === side.length) return false;
    const whole = bridgesOf(at, side, new Set());
    const cage = whole ?? (metals.size ? bridgesOf(at, side, metals) : null);
    if (!cage) return false;
    const { far, own } = cage;
    const held: ReadonlySet<number> = whole ? new Set() : metals;
    const pairs = side.flatMap((x, p) => side.slice(p + 1).flatMap((y, q) => (classes[x] === classes[y] ? [[own[p], own[p + 1 + q]]] : [])));
    // (alike as wholes; or by themselves, each held by the same metals, which stay where they are with all else on them - unless which
    //  of a metal's donors are across from each other is given, or its sense, which the exchange can change: that is for the whole
    //  structure to say)
    const alike = ([p, q]: number[][]) => {
      if (!whole && (arranged(p) || sensed(p))) return false;
      const t = text(starred(p), at, far, held);
      return t != null && t === text(starred(q), at, far, held);
    };
    if (pairs.some(alike)) return true;
    // (asked only where a metal is on one of the bridges: a metal elsewhere in the drawing says nothing of the cage)
    const onMetal = own.some((q) => q.some((a) => metals.has(a) || around[a].some((m) => metals.has(m))));
    return onMetal && pairs.length > 0 && oneEitherWay(at, side, far, own);
  };
}

/** The most atoms a group may have for `groupsAlike` to write it: a larger one is left to the search. */
const GROUP_MOST = 64;

/**
 * Whether two of the groups `side` on atom `at` are alike as wholes: each hanging from `at` alone - cut from it, with no way
 * back to the rest - with no place in it (`places`) and no configuration, of one constitution class (`classes`), and the two
 * written the same as molecules of their own, the atom on `at` marked so and by the order of its bond to it. Swapping them is
 * a symmetry of the structure whatever else is given, so a place they are groups of sets nothing (`endsAlike`, for groups of
 * one atom, asks no writing).
 */
function groupsAlike(
  g: SymmetryInput,
  places: ReadonlySet<number>,
  classes: readonly number[],
  wrote: Map<string, string>,
): ((at: number, side: readonly number[]) => boolean) & { all: (at: number, side: readonly number[]) => boolean; allButOne: (at: number, side: readonly number[]) => boolean } {
  const around = withStars(g);
  const order = new Map<string, number>();
  const key = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  for (const b of g.bonds) order.set(key(b.a, b.b), b.order);
  const configured = new Set<number>();
  g.atoms.forEach((a, i) => a.tetra && configured.add(i));
  for (const b of g.bonds) if (b.stereo) [b.a, b.b].forEach((i) => configured.add(i));
  for (const x of [...(g.axes ?? []), ...(g.cumulated ?? [])]) x.atoms.forEach((i) => configured.add(i));
  const texts = new Map<string, string | null>();
  const textOf = (at: number, root: number): string | null => {
    const k = `${at}>${root}`;
    if (texts.has(k)) return texts.get(k)!;
    let text: string | null = wrote.get(k) ?? null;
    if (text != null) return text;
    const group = [root];
    const seen = new Set([at, root]);
    let fits = !places.has(root) && !configured.has(root);
    for (let i = 0; fits && i < group.length; i++)
      for (const y of around[group[i]]) {
        // (a way back to `at` but by the group's own bond: a ring through it, no group of its own)
        if (y === at && group[i] !== root) fits = false;
        if (seen.has(y)) continue;
        if (places.has(y) || configured.has(y) || group.length >= GROUP_MOST) fits = false;
        seen.add(y);
        group.push(y);
      }
    if (fits) {
      const index = new Map(group.map((a, i) => [a, i]));
      const atoms = group.map((a, i) => ({ ...ofGroup(g.atoms[a], index), el: i === 0 ? `${g.atoms[a].el}^on${order.get(key(at, root))}` : g.atoms[a].el }));
      const bonds = g.bonds.filter((b) => index.has(b.a) && index.has(b.b)).map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order }));
      text = canonicalWritten({ atoms, bonds, alikeByFirst: g.alikeByFirst, atomByAtom: g.atomByAtom }).text;
      wrote.set(k, text);
    }
    texts.set(k, text);
    return text;
  };
  const two = (at: number, side: readonly number[]) => {
    for (let p = 0; p < side.length; p++)
      for (let q = p + 1; q < side.length; q++) {
        if (classes[side[p]] !== classes[side[q]]) continue;
        const t = textOf(at, side[p]);
        if (t != null && t === textOf(at, side[q])) return true;
      }
    return false;
  };
  // (every group of `side` alike as a whole with the first)
  const all = (at: number, side: readonly number[]) => {
    if (side.length < 2 || side.some((x) => classes[x] !== classes[side[0]])) return false;
    const t = textOf(at, side[0]);
    return t != null && side.every((x) => textOf(at, x) === t);
  };
  // (every group of `side` but one alike as a whole with the others: swapping those is a symmetry whatever else is given, and
  //  for a metal every pairing of them and the odd one is one of these swaps from every other)
  const allButOne = (at: number, side: readonly number[]) => side.length >= 3 && side.some((_, k) => all(at, side.filter((_, j) => j !== k)));
  return Object.assign(two, { all, allButOne });
}

/**
 * Whether a group of atoms bonded to one atom holds two end atoms alike: each bonded to nothing else, of one element
 * as identity reads it (its mass number and unpaired electrons part of it), charge and hydrogens, by bonds of one
 * order - two methyls, two fluorines. Swapping them is a symmetry of the structure whatever else is given.
 */
function endsAlike(g: SymmetryInput): (side: readonly number[]) => boolean {
  const degree = g.atoms.map(() => 0);
  const order = new Map<number, number>();
  for (const b of g.bonds) {
    degree[b.a]++;
    degree[b.b]++;
    order.set(b.a, b.order);
    order.set(b.b, b.order);
  }
  const key = (i: number) => {
    const a = g.atoms[i];
    return degree[i] === 1 && !a.tetra && !a.pi ? `${a.el}|${a.charge ?? 0}|${a.hs ?? 0}|${order.get(i)}` : null;
  };
  return (side) => {
    const keys = side.map(key).filter((k): k is string => k != null);
    return new Set(keys).size < keys.length;
  };
}
