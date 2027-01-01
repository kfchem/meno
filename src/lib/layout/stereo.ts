/**
 * Stereochemistry shown where it reads (docs/LAYOUT-2D.md, section 6): a
 * wedge or hashes on a bond out of the rings, its narrow end at the
 * stereocentre - to an end atom first, then to a chain - and never on a
 * ring bond while there is another way. A stereocentre at a ring fusion,
 * with no bond out of the rings, gets its H drawn, straight out, and the
 * wedge on that. A bridgehead of rings drawn flat with a bridge across them
 * that has neither, its wedge on the bond into the bridge (ST-1.3.3).
 *
 * A configuration is given as the neighbours in order (-1 for an implicit
 * H) and the sign of the volume the first three span, seen from the
 * centre. Drawn, a neighbour on a wedge stands out of the page, one on
 * hashes behind it, the rest in it; the wedge's sense is whichever gives
 * that sign back.
 */
import { angleOf, centroid, drawnVolume, insidePolygon, segmentsCross, splitOutside, splitWidestGap, sub, type Point } from "./geometry";
import { hydrogenSpot, hydrogenWritten } from "./metrics";
import { key, type LayoutInput, type Molecule } from "./perceive";
import { atomClasses, byStructure } from "./ranks";
import { canonicalRanks } from "../chem/perception/symmetry";
import { isMacrocycle, MACROCYCLE } from "./ringSystem";
import { levelChainOf } from "./assemble";
import { atomDepth, isName, namesLaid } from "./names";
import { placesOpen } from "../chem/identity";
import { drawnAxisSense, torsionSense } from "../chem/perception/stereo/senses";
import { fourBondsSayNothing } from "../chem/perception/stereo/from2d";
import type { Places } from "../chem/perception/stereo/open";
import type { Axial, Cumulated, Tetrahedral } from "../chem/perception/stereo/types";
import * as ownMath from "../ownMath";

// (the reading of a drawn volume and of an axis, and the types, are the core's: lib/chem/perception/stereo)
export { drawnAxisSense, drawnVolume, torsionSense };
export type { Axial, Cumulated, Tetrahedral };



/**
 * The wedge that shows an axis drawn flat: out of an end, narrow there, on
 * a single bond to one of the end's two other neighbours (in a Kekulé ring,
 * the one that is not a double bond, which no wedge can be put on) - a
 * wedge where that neighbour standing out of the page gives the sense the
 * axis has, at its first end or else at its second, and else hashes. None
 * where the drawing cannot show it (an end in line with the axis).
 */
export function axisWedge(mol: Molecule, pos: Map<number, Point>, axis: Axial): Wedge | null {
  const at = (k: number) => pos.get(k)!;
  const [i, j] = axis.atoms;
  const [a, b] = axis.refs;
  // (seen from the other end, an axis turns the same way)
  const ends = [axis, { atoms: [j, i] as const, refs: [b, a] as const, sense: axis.sense }];
  const single = (end: number, other: number) =>
    mol.neighbours[end].filter((n) => n !== other && mol.bonds[mol.bondIndex.get(key(end, n))!].order === 1);
  for (const up of [1, -1] as const) {
    for (const end of ends) {
      const [e, o] = end.atoms;
      for (const c of single(e, o)) {
        if (drawnAxisSense(at, end, c, up) === axis.sense) return { from: e, to: c, stereo: up === 1 ? "up" : "down" };
      }
    }
  }
  return null;
}

export type Wedge = {
  /** The stereocentre: the narrow end. */
  from: number;
  /** The other end: an atom, or -1 for the H drawn on `from`. */
  to: number;
  stereo: "up" | "down";
};

export type Stereo = {
  wedges: Wedge[];
  /** Hydrogens drawn to show a centre that has no other bond to put a wedge on. */
  hydrogens: { on: number; at: Point }[];
};

/**
 * A drawing's pieces each as an input of its own (a salt's ions, a page of structures side by side), with the way from the drawing's
 * atoms to each piece's (`pieceOf`, `place`) and back. The core's searches over a structure's symmetry - which places are open, the
 * canonical ranks - go over the whole graph they are given, and copies of one symmetric structure side by side (myo-inositol's) make
 * them far slower than each piece alone; what they say of a molecule never depends on another molecule. null where there is one piece,
 * or where anything given ties two pieces - a configuration's or an arrangement's atom in another piece: the whole is asked, as before.
 */
type Apart = { pieces: readonly (readonly number[])[]; pieceOf: readonly number[]; place: readonly number[]; inputOf: (k: number) => LayoutInput };

const apartFound = new WeakMap<LayoutInput, Apart | null>();

function apart(input: LayoutInput, pieces: readonly (readonly number[])[]): Apart | null {
  if (apartFound.has(input)) return apartFound.get(input)!;
  let found: Apart | null = null;
  if (pieces.length >= 2) {
    const pieceOf = new Array<number>(input.atoms.length).fill(-1);
    const place = new Array<number>(input.atoms.length).fill(-1);
    pieces.forEach((p, k) => p.forEach((a, i) => ((pieceOf[a] = k), (place[a] = i))));
    // (an implicit H, -1 in a configuration, is no atom: it stays as it is)
    const one = (atoms: readonly number[]) => {
      const ks = new Set(atoms.filter((a) => a >= 0).map((a) => pieceOf[a] ?? -1));
      return ks.size <= 1 && !ks.has(-1);
    };
    const tied =
      pieceOf.includes(-1) ||
      input.atoms.some((a, i) => !one([i, ...(a.tetra?.neighbours ?? []), ...(a.pi ?? [])])) ||
      input.bonds.some((b) => !one([b.a, b.b, ...(b.stereo?.refs ?? [])])) ||
      [...(input.axes ?? []), ...(input.cumulated ?? [])].some((x) => !one([...x.atoms, ...x.refs])) ||
      (input.arrangements ?? []).some((x) => !one([x.metal, ...x.pairs.flat()]));
    if (!tied) {
      const to = (a: number) => (a < 0 ? a : place[a]);
      const pair = (r: readonly [number, number]) => [to(r[0]), to(r[1])] as const;
      const inputs: LayoutInput[] = [];
      const inputOf = (k: number) => {
        const of = (a: number) => pieceOf[a] === k;
        return (inputs[k] ??= {
          atoms: pieces[k].map((a) => {
            const atom = input.atoms[a];
            return {
              ...atom,
              ...(atom.tetra ? { tetra: { ...atom.tetra, neighbours: atom.tetra.neighbours.map(to) } } : {}),
              ...(atom.pi ? { pi: atom.pi.map(to) } : {}),
            };
          }),
          bonds: input.bonds
            .filter((b) => of(b.a))
            .map((b) => ({ ...b, a: to(b.a), b: to(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: pair(b.stereo.refs) } } : {}) })),
          ...(input.axes ? { axes: input.axes.filter((x) => of(x.atoms[0])).map((x) => ({ ...x, atoms: pair(x.atoms), refs: pair(x.refs) })) } : {}),
          ...(input.cumulated
            ? { cumulated: input.cumulated.filter((x) => of(x.atoms[0])).map((x) => ({ ...x, atoms: pair(x.atoms), refs: pair(x.refs) })) }
            : {}),
          ...(input.arrangements
            ? { arrangements: input.arrangements.filter((x) => of(x.metal)).map((x) => ({ metal: to(x.metal), pairs: x.pairs.map(pair) })) }
            : {}),
          ...(input.faces ? { faces: input.faces.filter((f) => of(f.metal)).map((f) => ({ ...f, metal: to(f.metal), ring: f.ring.map(to) })) } : {}),
        });
      };
      found = { pieces, pieceOf, place, inputOf };
    }
  }
  apartFound.set(input, found);
  return found;
}

/** The places of each input, as the core has them (perception/stereo/open, by identity's `placesOpen`): asked once, as a layout asks. */
const placesFound = new WeakMap<LayoutInput, Places>();

/** Which atoms of `mol` are centres - open or stated - and what each centre's bonds are, as the core has them. */
export function placesOf(mol: Molecule): Places {
  let found = placesFound.get(mol.input);
  if (!found) placesFound.set(mol.input, (found = placesByPiece(mol.input, mol.pieces)));
  return found;
}

/** `placesOpen` of each piece of `input` alone (`apart`), by `input`'s atoms, and of a piece only when one of its atoms is asked. */
export function placesByPiece(input: LayoutInput, pieces: readonly (readonly number[])[]): Places {
  const split = apart(input, pieces);
  if (!split) return placesOpen(input);
  const { pieceOf, place, inputOf } = split;
  const asked: (Places | undefined)[] = [];
  const of = (k: number) => (asked[k] ??= placesOpen(inputOf(k)));
  const back = (k: number, a: number) => (a < 0 ? a : pieces[k][a]);
  const k = (a: number) => (Number.isInteger(a) ? (pieceOf[a] ?? -1) : -1);
  return {
    get open() {
      return pieces.flatMap((_, i) =>
        of(i).open.map((p) => (p.kind === "centre" ? { kind: p.kind, at: back(i, p.at) } : { kind: p.kind, ends: [back(i, p.ends[0]), back(i, p.ends[1])] as const })),
      );
    },
    centre: (a) => (k(a) < 0 ? null : of(k(a)).centre(place[a])),
    bond: (a, b) => (k(a) < 0 || k(a) !== k(b) ? null : of(k(a)).bond(place[a], place[b])),
    marks: (a) => {
      if (k(a) < 0) return { bonds: [], hydrogen: "none" };
      const m = of(k(a)).marks(place[a]);
      return { bonds: m.bonds.map((b) => ({ ...b, to: back(k(a), b.to) })), hydrogen: m.hydrogen };
    },
    get complete() {
      return asked.every((p) => !p || p.complete);
    },
    get asks() {
      return asked.reduce((n, p) => n + (p?.asks ?? 0), 0);
    },
  };
}

/** Each input's comparison of two atoms by the structure (`byPiece`), kept: a layout places its marks more than once. */
const byPieceFound = new WeakMap<LayoutInput, (p: number, q: number) => number>();

/**
 * Two atoms of one piece compared as `ranks.ts` `byStructure` compares them - by their classes, then by their canonical ranks - the
 * ranks asked of the atoms' piece alone (`apart`), and only when two atoms of it are alike in class.
 */
export function byPiece(mol: Molecule): (p: number, q: number) => number {
  let found = byPieceFound.get(mol.input);
  if (found) return found;
  const split = apart(mol.input, mol.pieces);
  if (!split) found = byStructure(mol);
  else {
    const { pieceOf, place, inputOf } = split;
    const c = atomClasses(mol);
    const ranks: number[][] = [];
    const rank = (a: number) => (ranks[pieceOf[a]] ??= canonicalRanks(inputOf(pieceOf[a])))[place[a]];
    found = (p, q) => c[p] - c[q] || (p === q ? 0 : pieceOf[p] - pieceOf[q] || rank(p) - rank(q));
  }
  byPieceFound.set(mol.input, found);
  return found;
}

export function placeStereo(
  mol: Molecule,
  pos: Map<number, Point>,
  tetra: ReadonlyMap<number, Tetrahedral>,
  /** Bonds that carry a wedge already, by `key`: another centre's, not to be taken. */
  taken: ReadonlySet<string> = new Set(),
  /**
   * The wedges and H's drawn before, of centres not given theirs here (`shown`): each such centre is still a centre to the centres
   * beside it, as the core has every centre of the structure - a bond to it is one between two centres, a wedge narrow at it starts a
   * run.
   */
  shown: { stereo: Stereo } = { stereo: { wedges: [], hydrogens: [] } },
  /**
   * The atoms of ring systems drawn flat with a bridge across them (bridge.ts), each with its depth: 0 in the flat rings, more for a
   * bridge in front of them, less for one behind.
   */
  bridged: ReadonlyMap<number, number> = new Map(),
  /**
   * The bridgeheads of one-atom bridges drawn inside their rings (bridgeInside.ts), among `bridged`: each marked on its bond into the
   * bridge before anything else, its H not drawn.
   */
  insideHeads: ReadonlySet<number> = new Set(),
  /**
   * The centres of a cage laid flat (cageFlat.ts), each with the bond its mark goes on before anything else - into its bridge, or out of
   * the regular rings - and, at one with no H, the bond beside it that takes the opposite mark.
   */
  into: ReadonlyMap<number, readonly number[]> = new Map(),
): Stereo {
  const wedges: Wedge[] = [];
  const hydrogens: { on: number; at: Point }[] = [];
  const used = new Set<string>(taken);
  const wideEnds = new Set<number>();
  const narrowEnds = new Set<number>();
  // (a centre, as the core has it: a place, open or stated - an unread centre next door is one, a configuration read where it says
  //  nothing is not - perception/stereo/open)
  const places = placesOf(mol);
  const isCentre = (n: number) => places.centre(n) !== null;
  for (const w of shown.stereo.wedges) {
    narrowEnds.add(w.from);
    if (w.to < 0) continue;
    used.add(key(w.from, w.to));
    wideEnds.add(w.to);
  }
  const centres = [...tetra.keys()].filter((c) => pos.has(c));
  // (whether centre `c`'s bonds, drawn at `drawn` and lifted so - +1 a wedge, -1 hashes, 0 in the page - give its configuration: the
  // volume they span, and never one of the four-bond forms that say none, as the reader of a drawing reads them (perception/stereo/
  // from2d): a second wedge added to a ring atom's groups is read back by it, for 3D and a file, and must say there what one said)
  const readsAs = (c: number, drawn: readonly (Point | null)[], lift: readonly number[]) => {
    const at = pos.get(c)!;
    if (drawnVolume(at, drawn, lift) !== tetra.get(c)!.volume) return false;
    const here = drawn.flatMap((p, i) => (p ? [i] : []));
    return here.length !== 4 || !fourBondsSayNothing(at, here.map((i) => drawn[i]!), here.map((i) => lift[i]));
  };
  const ringBond = (a: number, b: number) => mol.ringBonds.has(key(a, b));
  // (a wedge goes on a single bond only: a sulfoxide's S=O, a phosphine oxide's P=O stay plain, one of the centre's other bonds marked -
  //  Brecher 2006, ST-1.5, ST-2.5; the page takes no other: chem/engineLayout)
  const single = (c: number, n: number) => (mol.bonds[mol.bondIndex.get(key(c, n)) ?? -1]?.order ?? 1) === 1;
  // (an atom with a double bond, or an aromatic one: sp2)
  const unsaturated = (n: number) => mol.neighbours[n].some((m) => (mol.bonds[mol.bondIndex.get(key(n, m)) ?? -1]?.order ?? 1) >= 2);
  // (a ring bond of centre `c` into a bridge drawn across its flat rings: +1 for a bridge in front, -1 for one behind, else 0)
  const bridgeSide = (c: number, n: number) => {
    const [dc, dn] = [bridged.get(c), bridged.get(n)];
    return dc == null || dn == null || !ringBond(c, n) || mol.systemOf[c] !== mol.systemOf[n] ? 0 : Math.sign(dn - dc);
  };
  // where the letters of each name lie - OAc read leftward under a ring as
  // AcO, its Ac reaching a bond's length from its atom - for an H drawn to
  // keep clear of them as of an atom
  const nameBoxes = mol.el.some(isName)
    ? [
        ...namesLaid(
          {
            x: mol.el.map((_, a) => pos.get(a)?.x ?? NaN),
            y: mol.el.map((_, a) => pos.get(a)?.y ?? NaN),
            edges: mol.bonds.map(({ a, b }) => [a, b] as [number, number]),
            elements: mol.el,
            hydrogens: mol.hs,
            sides: mol.el.map((_, a) => mol.input.atoms[a]?.labelSide),
          },
          1,
        ).values(),
      ].map((n) => n.box)
    : [];

  // every atom placed, and the H of every label that has one, where the
  // drawing sets it; and every bond: what an H drawn keeps clear of
  const atomsAround: { a: number; p: Point; label: boolean; letters: number }[] = [...pos.entries()].map(([a, p]) => ({ a, p, label: mol.el[a] !== "C", letters: mol.el[a].length }));
  for (const [a, p] of pos) {
    if (mol.el[a] === "C" || !(mol.hs[a] > 0) || !mol.neighbours[a].length) continue;
    const off = hydrogenSpot(
      mol.neighbours[a].map((b) => {
        const v = sub(pos.get(b)!, p);
        const d = ownMath.hypot(v.x, v.y) || 1;
        return { x: v.x / d, y: v.y / d };
      }),
    );
    const w = hydrogenWritten(off, mol.hs[a]);
    atomsAround.push({ a, p: { x: p.x + w.x, y: p.y + w.y }, label: true, letters: 1 });
  }
  const bondsAround = [...mol.bondIndex.keys()]
    .map((k) => k.split(",").map(Number) as [number, number])
    .filter(([a, b]) => pos.has(a) && pos.has(b))
    .map(([a, b]) => [a, b, pos.get(a)!, pos.get(b)!] as const);

  // Which two of a centre's four bonds may carry a solid and a hashed
  // wedge side by side, best first: at a centre in no ring, two drawn
  // closer together than the two opposite them, those under 180 degrees
  // apart (ST-1.1.1, as the layout draws such a centre: Brecher 2008,
  // GR-4.1.3); at a spiro atom, the two bonds of one of its rings - the
  // smaller ring, or of rings alike the one drawn narrower there (ST-1.3.4).
  // Never a pair with a bond taken, or one that would join two centres: the
  // centre is then shown another way.
  const wedgePairs = (c: number): [number, number][] => {
    const nb = mol.neighbours[c];
    const at = pos.get(c)!;
    if (nb.length !== 4 || nb.some((n) => !pos.has(n))) return [];
    const free = (n: number) => !used.has(key(c, n)) && !isCentre(n) && single(c, n);
    const toward = (n: number) => angleOf(sub(pos.get(n)!, at));
    const ccw = (u: number, v: number) => (((toward(v) - toward(u)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    let pairs: { pair: [number, number]; size: number; gap: number }[] = [];
    if (mol.systemOf[c] < 0) {
      const round = [...nb].sort((u, v) => toward(u) - toward(v));
      for (let i = 0; i < 4; i++) {
        const [w0, w1, p0, p1] = [0, 1, 2, 3].map((k) => round[(i + k) % 4]);
        const gap = ccw(w0, w1);
        const plain = ccw(p0, p1);
        if (plain < Math.PI - PAIR_IN_LINE && gap < plain - 1e-6) pairs.push({ pair: [w0, w1], size: 0, gap });
      }
    } else {
      // (a spiro atom: every ring through it runs through two of its bonds
      // that no ring through the other two does)
      if (nb.some((n) => !ringBond(c, n))) return [];
      const rings = mol.ringsOf[c].map((r) => ({ size: mol.rings[r].length, own: nb.filter((n) => mol.rings[r].includes(n)) }));
      const first = rings[0]?.own;
      if (!first || first.length !== 2) return [];
      const other = nb.filter((n) => !first.includes(n));
      const sides = [first, other] as [number, number][];
      if (!rings.every((r) => r.own.length === 2 && sides.some((s) => s.every((n) => r.own.includes(n))))) return [];
      pairs = sides.map((s) => ({
        pair: s,
        size: Math.min(...rings.filter((r) => s.every((n) => r.own.includes(n))).map((r) => r.size)),
        gap: Math.min(ccw(s[0], s[1]), ccw(s[1], s[0])),
      }));
    }
    return pairs
      .filter((p) => p.pair.every(free))
      .sort((p, q) => p.size - q.size || p.gap - q.gap)
      .map((p) => p.pair);
  };

  // centres with fewest ways to show them first, so they get theirs
  const options = (c: number) => mol.neighbours[c].filter((n) => !ringBond(c, n)).length;

  // A peptide's main chain carries no mark: at the alpha carbon of a residue joined to another (the core's reading, lib/chem/
  // perception/residues), its bond to its N where a residue comes before it and to its C(=O) where one comes after; and, at either end
  // of a run, of the bonds left the one that carries the zigzag on as the drawing lays it - drawn parallel to the chain's bond two
  // along, as a zigzag's every other bond is: a peptide's N end's NH2, its side chain hanging, where its main chain is laid level. A
  // residue bound to the next through its side chain on a main chain laid level (`levelChainOf`: glutathione's glutamate, not the
  // aminoadipyl of a cephalosporin, whose main chain runs through its ring) has that side chain's first bond on the main chain,
  // and at its end the zigzag carried on so: its NH2 where the chain is laid level, its acid hanging. Those bonds are taken after a
  // drawn H, as a last resort; the first bond of a side chain on a ring that is a macrocycle only - a cysteine's CH2S in a ring closed
  // through its sulfur - before it, as any bond out of a ring would be. (A side chain on a small ring of its own, proline's, keeps its
  // ring bonds plain: its H is drawn.)
  const along = new Map<number, Set<number>>();
  const parallel = (u: Point, v: Point) => Math.abs(ownMath.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y));
  const levelled = new Set(mol.pieces.flatMap((piece) => levelChainOf(mol, piece)?.chain ?? []));
  for (const r of mol.residues.values()) {
    if ((r.previous < 0 && r.next < 0 && !(r.sideNext >= 0 && levelled.has(r.alpha))) || !pos.has(r.alpha)) continue;
    const on = new Set<number>();
    if (r.previous >= 0) on.add(r.n);
    if (r.next >= 0) on.add(r.carbonyl);
    // (a residue bound to the next by its side chain, on a main chain laid level - glutathione's glutamate: the main chain on through
    // that side chain, its acid a branch where the zigzag does not carry on through it)
    const link = levelled.has(r.alpha) ? r.sideToNext : [];
    if (link.length) on.add(link[0]);
    // (the zigzag carried on at an end in no ring: m-c-k-k2 at the first residue, its m-c parallel to k-k2; n2-n-c-m at the last, c-m
    // to n2-n)
    const [k, k2] =
      r.previous >= 0
        ? [r.n, mol.residues.get(r.previous)!.carbonyl]
        : link.length
          ? [link[0], link[1] ?? mol.residues.get(r.sideNext)!.n]
          : [r.carbonyl, mol.residues.get(r.next)!.n];
    const ends = (r.previous < 0 ? [r.n, ...(link.length ? [r.carbonyl] : [])] : [r.carbonyl]).concat(r.side.filter((m) => m !== link[0])).filter((m) => pos.has(m));
    if ((r.previous < 0 || (r.next < 0 && !link.length)) && mol.systemOf[r.alpha] < 0 && pos.has(k) && pos.has(k2) && ends.length) {
      const c = pos.get(r.alpha)!;
      const way = r.previous < 0 ? sub(pos.get(k2)!, pos.get(k)!) : sub(pos.get(k)!, pos.get(k2)!);
      const off = (m: number) => parallel(r.previous < 0 ? sub(c, pos.get(m)!) : sub(pos.get(m)!, c), way);
      const m = ends.reduce((b, v) => (off(v) < off(b) ? v : b));
      if (off(m) < ZIGZAG_ON) on.add(m);
    }
    along.set(r.alpha, on);
  }
  const onMainChain = (c: number, n: number) => along.get(c)?.has(n) ?? false;
  const sideInMacrocycle = (c: number, n: number) =>
    along.has(c) && mol.residues.get(c)!.side.includes(n) && mol.ringsOf[c].filter((i) => mol.ringsOf[n].includes(i)).every((i) => mol.rings[i].length >= MACROCYCLE);

  // how a centre would be shown, as things stand: its wedge, and its H
  // where one is drawn
  const plan = (c: number) => {
    const t = tetra.get(c)!;
    const at = pos.get(c)!;
    const hasH = t.neighbours.includes(-1);
    // (its H drawn whatever carries its mark - one the page refers to: perceive `LayoutAtom.hydrogenDrawn` - and so read with it
    //  drawn for every choice: a wedge elsewhere is taken only where it says the centre with the H there)
    const keptH = hasH && !!mol.input.atoms[c]?.hydrogenDrawn;
    type Choice = { to: number; rank: number; side?: number };
    const choices: Choice[] = [];
    // a wedge starting where another ends, or ending where another starts,
    // makes a run of them, which reads as the chain being out of the page
    // rather than the centre (two meeting at their wide ends - a glycoside's
    // oxygen - are nothing of the kind)
    const touches = (a: number, b: number) =>
      (wideEnds.has(a) ? 10 : 0) + (narrowEnds.has(b) ? 10 : 0);
    // (a ring bond only where there is no other: with no H to draw and
    // every bond out of the rings to another centre, a wedge on a ring bond
    // rather than one between two centres - Brecher 2006, ST-0.2, ST-0.5)
    const outs = mol.neighbours[c].filter((n) => !ringBond(c, n));
    const ringFirst = !hasH && outs.length > 0 && outs.every((n) => isCentre(n));
    // A bridgehead whose mark goes on a ring bond takes it on the bond into
    // the bridge drawn across its flat rings, narrow at the bridgehead: a
    // wedge for a bridge in front, hashes for one behind - its other ring
    // bonds plain (Brecher 2006, ST-1.3.3). Not where the bridge's first atom
    // is a centre too: a wedge between two centres stays the last choice.
    // Of two such bonds, the one with the wider room on its narrower side.
    const around = mol.neighbours[c].flatMap((n) => (pos.has(n) ? [angleOf(sub(pos.get(n)!, at))] : []));
    const room = (n: number) => {
      const u = angleOf(sub(pos.get(n)!, at));
      return Math.min(...around.map((o) => Math.abs(ownMath.atan2(ownMath.sin(o - u), ownMath.cos(o - u)))).filter((d) => d > 1e-9));
    };
    // The bonds that may carry the mark, most wanted first (Brecher 2006, ST-1.1, ST-1.2.1, ST-1.3.1, ST-0.5; the maintainer's main
    // chain kept plain): a bond to an end atom that is not a centre - a methyl, an OH, an NH2; a chain's first bond; a bond to an acyl
    // carbon, a C=O's carbon, only after those - and at a ring atom with an H, after the drawn H too: the H carries the mark and that
    // bond stays plain (the maintainer's ruling: yohimbine's C16, proline's alpha carbon); a drawn H; a bond to another centre; a
    // bond along a peptide's main chain; and last a ring bond - at a centre whose bonds all lie in rings, a bond of one ring before
    // a bond two rings share; then to a saturated atom before one with a double bond, and to another centre last of all. What is a
    // centre, and whether the centre's H must be drawn, are the core's (perception/stereo/open `marks`); the rest is the drawing's.
    const marks = places.marks(c);
    // (at a centre whose bonds all lie in rings - a quaternary carbon where rings are fused - a bond of one ring only before a bond two
    //  rings share, wherever there is one: a wedge on a bond two rings share stands for both rings at once and reads as the fusion's
    //  own, where one on a bond of one ring says which face that ring's bond leaves by. Not a bond into a bridge drawn across or
    //  inside the rings: there the bridge's bond is marked, as above)
    const ringsOn = (n: number) =>
      mol.ringsOf[c].filter((i) => {
        const r = mol.rings[i];
        const k = r.indexOf(c);
        return r[(k + 1) % r.length] === n || r[(k + r.length - 1) % r.length] === n;
      }).length;
    const oneRingBond = !outs.length && mol.neighbours[c].some((n) => ringsOn(n) === 1);
    // (a ring atom's two groups out of its rings, both marked only where both are simple (`commit`): a group that is a ring's atom
    //  taken as late as one that is a centre, so that the small group carries the one mark - vinblastine's C16' on its ester, the bond
    //  to the other half plain)
    const besideComplex = mol.systemOf[c] >= 0 && outs.filter((n) => mol.el[n] !== "H").length === 2;
    // (the bonds to an acyl carbon put after the drawn H)
    const afterTheH = new Set<number>();
    for (const n of mol.neighbours[c]) {
      if (used.has(key(c, n)) || !single(c, n)) continue;
      const inRing = ringBond(c, n);
      const end = mol.neighbours[n].length === 1;
      const centre = isCentre(n);
      const side = !centre && !into.has(c) && pos.has(n) ? bridgeSide(c, n) : 0;
      const ringed = inRing && !sideInMacrocycle(c, n);
      const acyl = !ringed && mol.acyls.has(n);
      if (acyl && hasH && mol.systemOf[c] >= 0) afterTheH.add(n);
      // (a bridgehead of a bridge drawn inside its ring: on that bond first of all, before an H the core would have drawn - the bridge
      //  in front or behind shows the centre, as a bridged bicycle's bridge does - the maintainer's ruling)
      const rank = (side && insideHeads.has(c)) || into.get(c)?.[0] === n ? INTO_INSIDE_BRIDGE :
        (ringed ? (ringFirst ? 1 : 100) + (side ? -0.5 - (0.5 * room(n)) / Math.PI : !centre && unsaturated(n) ? 1 : 0) : 0) +
        (ringed && oneRingBond && !side && ringsOn(n) > 1 ? RING_BOND_SHARED : 0) +
        (end ? 0 : 2) +
        (centre || (besideComplex && !inRing && mol.systemOf[n] >= 0) ? 4 : 0) +
        (acyl ? (afterTheH.has(n) ? ACYL_AFTER_AN_H : ACYL_AFTER_A_CHAIN) : 0) +
        (mol.el[n] === "H" ? -1 : 0) +
        (onMainChain(c, n) ? MAIN_CHAIN_LAST : 0) +
        touches(c, n);
      choices.push({ to: n, rank, ...(side ? { side } : {}) });
    }
    // An implicit H drawn and wedged: where the core says it must be - at a ring atom with nothing out of the rings to carry the
    // wedge - first of all; elsewhere before a bond between two centres - the main chain kept plain, the H showing the stereo - or
    // one that would make a run of wedges. Fewer H's asked (`LayoutInput.stereoHydrogens`): where it must be, as ever; elsewhere only
    // after every bond out of the rings or on the chain, before a ring bond. None asked: after every bond, a ring bond too - drawn
    // only where nothing else states the centre (docs/LAYOUT-2D.md, *Fewer H's, or none*).
    const level = mol.input.stereoHydrogens;
    const hFirst = level !== "none" && hasH && marks.hydrogen === "must" && marks.bonds.length > 0 && marks.bonds.every((b) => b.ring);
    if (hFirst) choices.push({ to: -1, rank: -10 });
    else if (hasH) choices.push({ to: -1, rank: (level === "none" ? H_WHERE_NOTHING_ELSE : level === "fewer" ? H_AFTER_THE_CHAIN : 5) + (wideEnds.has(c) ? 10 : 0) });
    // (of bonds as wanted, the one the drawing puts nearest the bisector of the others - the wedge then between its plain
    //  neighbours, ST-1.2.1 - and of those alike there, the structure's own order: never the order the atoms came in)
    const offBisector = (n: number) => {
      if (!pos.has(n)) return 0;
      let x = 0;
      let y = 0;
      for (const o of mol.neighbours[c]) {
        if (o === n || !pos.has(o)) continue;
        const v = sub(pos.get(o)!, at);
        const d = ownMath.hypot(v.x, v.y) || 1;
        x += v.x / d;
        y += v.y / d;
      }
      if (ownMath.hypot(x, y) < 1e-6) return 0;
      const u = angleOf(sub(pos.get(n)!, at)) - ownMath.atan2(-y, -x);
      return Math.abs(ownMath.atan2(ownMath.sin(u), ownMath.cos(u)));
    };
    // (at a sulfoxide's S in no ring, and any centre with a double bond, the smaller of two groups as wanted: ST-1.2.1)
    const doubled = mol.systemOf[c] < 0 && mol.neighbours[c].some((n) => !single(c, n));
    let byAtoms: ((p: number, q: number) => number) | null = null;
    const byWant = (p: Choice, q: Choice) => {
      if (Math.abs(p.rank - q.rank) > 1e-9) return p.rank - q.rank;
      if (p.to < 0 || q.to < 0) return p.to < 0 ? 1 : -1;
      const larger = doubled ? beyond(mol, c, p.to) - beyond(mol, c, q.to) : 0;
      if (larger) return larger;
      // (of two end atoms the one that is no carbon - an OH, an NH2, a Cl before a methyl: the methyl is the end of the carbon chain, which stays plain)
      if (mol.neighbours[p.to].length === 1 && mol.neighbours[q.to].length === 1 && (mol.el[p.to] === "C") !== (mol.el[q.to] === "C")) return mol.el[p.to] === "C" ? 1 : -1;
      const off = offBisector(p.to) - offBisector(q.to);
      return Math.abs(off) > TIE_BY_DRAWING ? off : (byAtoms ??= byPiece(mol))(p.to, q.to);
    };
    choices.sort(byWant);

    // Where an H drawn on this centre goes. Its wedge's sense is fixed by
    // the configuration wherever it points, where its other bonds lie in
    // the page, so it goes where it reads best: straight up on a wedge, or
    // straight down on hashes, as a steroid's are, where that is clear;
    // else wherever round the atom there is most room - away from other
    // atoms and from bonds, and crossing none.
    let hPos: Point | null = null;
    let hRoom = 0;
    let hLean = 0;
    // (each spot round it the sweep below weighed for the H, roomiest first: an H kept drawn goes to the roomiest where the centre reads)
    const spots: { at: Point; room: number }[] = [];
    if (hasH) {
      // (a labelled atom - an O, an N, an H already drawn - wants more room;
      // only what lies within three bonds can come nearer an H a bond out
      // than room enough)
      const close = (p: Point) => ownMath.hypot(p.x - at.x, p.y - at.y) < 3;
      const others = atomsAround.filter((o) => o.a !== c && close(o.p));
      others.push(...[...shown.stereo.hydrogens, ...hydrogens].filter((h) => close(h.at)).map((h) => ({ a: -1, p: h.at, label: true, letters: 1 })));
      const bonds = bondsAround.filter(([a, b, u, v]) => a !== c && b !== c && (close(u) || close(v))).map(([, , u, v]) => [u, v] as const);
      const own = mol.neighbours[c].map((n) => angleOf(sub(pos.get(n)!, at)));
      // (its own rings, and whether each has a double bond of its own - one
      // no other ring shares, whose second line is drawn inside it)
      const ownRings = mol.ringsOf[c].filter((i) => !isMacrocycle(mol, mol.rings[i]) && mol.rings[i].every((v) => pos.has(v)));
      const insides = ownRings.map((i) => {
        const r = mol.rings[i];
        return {
          polygon: r.map((v) => pos.get(v)!),
          unsaturated: r.some((v, k) => {
            const w = r[(k + 1) % r.length];
            const b = mol.bonds[mol.bondIndex.get(key(v, w))!];
            return !!b && b.order >= 2 && !mol.ringsOf[v].some((j) => j !== i && mol.ringsOf[w].includes(j));
          }),
        };
      });
      const room = (angle: number) => {
        const p = { x: at.x + ownMath.cos(angle), y: at.y + ownMath.sin(angle) };
        let r = Infinity;
        // (a label half by the distance, half by the paper between its ink
        // and the H's, as the drawing measures two labels' ink: an H a bond
        // off an O diagonally sits on its letter's corner, which the
        // distance alone took as room enough - ivermectin's H over its OH)
        for (const o of others) {
          const d = ownMath.hypot(o.p.x - p.x, o.p.y - p.y);
          r = Math.min(r, o.label ? (d - 0.2 + inkGap(p, o.p, o.letters) + 0.3) / 2 : d);
        }
        // (as far clear of a name's letters as the drawing reckons a
        // labelled atom must be, or the drawing turns the name round to
        // keep clear of the H - and into whatever is on its other side:
        // within that, by a hair or more, a step the worse)
        for (const b of nameBoxes) {
          const d = atomDepth(b, p, true, 1);
          r = Math.min(r, d > 0 ? 0.3 - d : 0.4 - d);
        }
        for (const [u, v] of bonds) {
          // (a label's room from a bond, a little less than from an atom)
          r = Math.min(r, toSegment(p, u, v) + 0.15);
          if (segmentsCross(at, p, u, v)) r = Math.min(r, 0);
        }
        for (const o of own) {
          const d = Math.abs(ownMath.atan2(ownMath.sin(o - angle), ownMath.cos(o - angle)));
          if (d < (35 * Math.PI) / 180) r = Math.min(r, d);
        }
        // (into one of its own rings only as a steroid's are: straight up or
        // down, into a ring with no double bond's second line inside it -
        // else it reads as pointing into the ring, as lovastatin's and
        // yohimbine's did; the maintainer, 2026-10-11. An H hemmed in by
        // three rings or more goes where there is room, as before:
        // strychnine's)
        const upright = Math.abs(ownMath.sin(angle)) > 0.97;
        const into = insides.length <= 2 && insides.some((s) => (s.unsaturated || !upright) && insidePolygon(p, s.polygon));
        // (room enough is room enough: then the way it ought to point)
        return Math.min(r, 0.85) - (into ? 0.3 : 0);
      };
      const [t0] =
        mol.systemOf[c] >= 0
          ? splitOutside(
              own,
              mol.ringsOf[c].map((r) => angleOf(sub(centroid(mol.rings[r].map((v) => pos.get(v)!)), at))),
              1,
            )
          : splitWidestGap(own, 1);
      // the sense it will take, to know which way is upright for it
      let sense = 0;
      for (const lift of [1, -1]) {
        const probe = { x: at.x + ownMath.cos(t0), y: at.y + ownMath.sin(t0) };
        const drawn = t.neighbours.map((n) => (n === -1 ? probe : pos.get(n) ?? null));
        const lifts = t.neighbours.map((n) => (n === -1 ? lift : 0));
        if (drawnVolume(at, drawn, lifts) === t.volume) sense = lift;
      }
      const fusion = mol.systemOf[c] >= 0 && !mol.neighbours[c].some((n) => !ringBond(c, n));
      const preferred = fusion && sense ? (sense > 0 ? Math.PI / 2 : -Math.PI / 2) : t0;
      let bestT = t0;
      let bestRoom = -Infinity;
      for (let k = 0; k < 24; k++) {
        const angle = (k * Math.PI) / 12;
        // (upright, or straight out of the rings, first among equals)
        const lean = Math.abs(ownMath.atan2(ownMath.sin(angle - preferred), ownMath.cos(angle - preferred)));
        const r = room(angle) - 0.02 * lean;
        spots.push({ at: { x: at.x + ownMath.cos(angle), y: at.y + ownMath.sin(angle) }, room: r });
        if (r > bestRoom + 1e-9) {
          bestRoom = r;
          bestT = angle;
        }
      }
      hPos = { x: at.x + ownMath.cos(bestT), y: at.y + ownMath.sin(bestT) };
      hRoom = bestRoom;
      // (an H drawn so that a bond to an acyl carbon stays plain, only where it has room: with less than half a bond's, hemmed in by
      //  the labels beside it - amphotericin B's C16 between its OH and its acid - that bond carries the mark, as before, and nothing
      //  is crowded for it)
      if (afterTheH.size && hRoom < ROOM_FOR_AN_H_BESIDE_AN_ACYL) {
        for (const x of choices) if (afterTheH.has(x.to)) x.rank -= ACYL_AFTER_AN_H - ACYL_AFTER_A_CHAIN;
        choices.sort(byWant);
      }
      // (and, at a fusion, how far off upright it leans)
      if (fusion) hLean = ownMath.asin(Math.min(1, Math.abs(ownMath.cos(bestT))));
    }
    // A wedge that says the configuration only as the bonds round it fall
    // exactly - two of them in a line, or all of them on one side of the
    // centre (a bridgehead drawn flat, ibogaine's) - reads by luck: a
    // reader may take it the other way. So each choice
    // is first taken only where it reads the same with any one of the bonds
    // in the page turned a little either way; failing every one of them,
    // as it reads.
    const reads = (drawn: (Point | null)[], lift: number[]) => drawnVolume(at, drawn, lift) === t.volume;
    // (and never with every bond on one side of the centre: four bonds in a
    // half of the page - bilobalide's carbons between its lactones - say
    // nothing a reader agrees on, however they are wedged)
    const spread = (drawn: (Point | null)[]) => {
      const t = drawn.flatMap((p) => (p ? [ownMath.atan2(p.y - at.y, p.x - at.x)] : [])).sort((a, b) => a - b);
      if (t.length < 3) return true;
      const widest = Math.max(...t.map((a, k) => (k + 1 < t.length ? t[k + 1] : t[0] + 2 * Math.PI) - a));
      return widest < Math.PI - TURN_TEST;
    };
    const surely = (drawn: (Point | null)[], lift: number[]) =>
      reads(drawn, lift) &&
      (drawn.filter(Boolean).length < 4 || spread(drawn)) &&
      drawn.every((p, i) =>
        !p || lift[i] !== 0 ||
        [-TURN_TEST, TURN_TEST].every((d) => reads(drawn.map((q, j) => (j === i && q ? turnAbout(q, at, d) : q)), lift)),
      );
    let pick: { choice: Choice; stereo: "up" | "down"; strict: boolean; also?: number } | null = null;
    // Two bonds that are to carry a solid and a hashed wedge, side by side:
    // an acyclic centre's, drawn as the layout draws one (ST-1.1.1), and a
    // spiro atom's two bonds of one ring (ST-1.3.4) - each way round, as
    // its configuration reads.
    const beside = into.get(c) ?? [];
    for (const pair of beside.length > 1 ? [[beside[0], beside[1]]] : hasH ? [] : wedgePairs(c)) {
      for (const strict of [true, false]) {
        for (const stereo of ["up", "down"] as const) {
          const lift = t.neighbours.map((n) => (n === pair[0] ? (stereo === "up" ? 1 : -1) : n === pair[1] ? (stereo === "up" ? -1 : 1) : 0));
          const drawn = t.neighbours.map((n) => pos.get(n) ?? null);
          if (strict ? surely(drawn, lift) : reads(drawn, lift)) {
            pick = { choice: { to: pair[0], rank: 0 }, stereo, strict, also: pair[1] };
            break;
          }
        }
        if (pick) break;
      }
      if (pick) break;
    }
    // (a choice read with its centre's bonds drawn - its H too where it is drawn whatever is wedged - surely, or failing that as it reads)
    const sure = (choice: Choice, stereo: "up" | "down", strict: boolean) => {
      const place = (n: number) => (n === -1 ? hPos : pos.get(n) ?? null);
      const lift = t.neighbours.map((n) => (n === choice.to ? (stereo === "up" ? 1 : -1) : 0));
      const drawn = t.neighbours.map((n) => (n === -1 && choice.to !== -1 && !keptH ? null : place(n)));
      return strict ? surely(drawn, lift) : reads(drawn, lift);
    };
    // (an H kept drawn - drawn whatever is wedged, and so read with every choice: where its roomiest spot leaves the centre read surely
    //  by none - all four bonds on one side of it, two in a line - at the roomiest spot clear of its bonds where one does)
    const surelyBySome = () => choices.some((choice) => (choice.side ? [choice.side > 0 ? "up" : "down"] as const : (["up", "down"] as const)).some((st) => sure(choice, st, true)));
    if (keptH && !pick && !surelyBySome()) {
      const best = hPos;
      const found = [...spots].sort((p, q) => q.room - p.room).find((spot) => spot.room > 0 && ((hPos = spot.at), surelyBySome()));
      if (found) hRoom = found.room;
      else hPos = best;
    }
    for (const strict of pick ? [] : [true, false]) {
      for (const choice of choices) {
        // (on a bond into a bridge, only the mark that says the side it is drawn on)
        for (const stereo of choice.side ? ([choice.side > 0 ? "up" : "down"] as const) : (["up", "down"] as const)) {
          if (sure(choice, stereo, strict)) {
            pick = { choice, stereo, strict };
            break;
          }
        }
        if (pick) break;
      }
      if (pick) break;
    }
    return { c, hasH, keptH, hPos, hRoom, hLean, pick };
  };
  type Plan = ReturnType<typeof plan>;
  const commit = ({ c, hasH, keptH, hPos, pick }: Plan) => {
    // (an H kept drawn: there, plain where its mark is on another bond - or none could be put)
    if (keptH && pick?.choice.to !== -1) hydrogens.push({ on: c, at: hPos! });
    for (const choice of pick ? [pick.choice] : []) {
      let done = false;
      for (const stereo of [pick!.stereo]) {
        {
          wedges.push({ from: c, to: choice.to, stereo });
          narrowEnds.add(c);
          if (choice.to === -1) hydrogens.push({ on: c, at: hPos! });
          else {
            used.add(key(c, choice.to));
            wideEnds.add(choice.to);
          }
          // (and the other of a pair, the other way)
          const also = pick!.also;
          if (also != null) {
            wedges.push({ from: c, to: also, stereo: stereo === "up" ? "down" : "up" });
            used.add(key(c, also));
            wideEnds.add(also);
          }
          // A ring atom's two groups - erythromycin's OH and methyl on one
          // carbon - each show which face they are on: the one in front on
          // a wedge, the other behind on hashes. (With the ring bonds in the
          // page, one stands out of it and the other behind.) Only two
          // simple groups: a group that is a ring's atom or itself a centre -
          // salinomycin's next ring beside its methyl - keeps a plain bond,
          // the small group alone marked (ST-1.3.1, ST-0.5; the maintainer's
          // ruling).
          const out = mol.neighbours[c].filter((n) => !ringBond(c, n));
          const other = out.find((n) => n !== choice.to);
          const simple = (n: number) => mol.systemOf[n] < 0 && !isCentre(n);
          // (only where the two wedges read as the one did: a chair's middle atom, its axial bond drawn across the ring, has its two
          // groups on either side of its ring bonds, a wedge and hashes across from each other, its plain bonds
          // not side by side, that say nothing: it keeps the one wedge)
          const up = stereo === "up" ? 1 : -1;
          const both = (n: number) => (n === choice.to ? up : n === other ? -up : 0);
          const t = tetra.get(c)!;
          if (
            !hasH &&
            out.length === 2 &&
            out.includes(choice.to) &&
            other != null &&
            !used.has(key(c, other)) &&
            single(c, other) &&
            simple(choice.to) &&
            simple(other) &&
            readsAs(
              c,
              t.neighbours.map((n) => pos.get(n) ?? null),
              t.neighbours.map(both),
            )
          ) {
            wedges.push({ from: c, to: other, stereo: stereo === "up" ? "down" : "up" });
            used.add(key(c, other));
            wideEnds.add(other);
          }
          done = true;
          break;
        }
      }
      if (done) break;
    }
  };

  // Of centres with as few ways, the one that costs the others near it
  // least, shown before them, goes first: each is weighed as things stand,
  // and again once another is shown - an H drawn, or a bond taken, changes
  // what is left for the rest. Two fusion Hs wanting one spot: the one
  // that takes it upright may leave the other its ring bond, where the
  // other way round both lean 30 degrees. Of centres that cost as much,
  // the one shown best first - a wedge that reads for sure before one that
  // reads only as the bonds fall, a better bond before a worse, an H with
  // more room before one with less - and the canonical rank only between
  // centres shown as well.
  const quality = (p: Plan): number[] => [
    p.pick ? (p.pick.strict ? 0 : 1) : 2,
    p.pick ? p.pick.choice.rank : 0,
    p.pick?.choice.to === -1 ? -p.hRoom : 0,
  ];
  const better = (p: Plan, q: Plan) => {
    const a = quality(p);
    const b = quality(q);
    for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-9) return a[i] < b[i];
    return p.c < q.c;
  };
  // what a way of showing a centre costs: none at all, the most; one that
  // reads only as the bonds fall; a wedge on a ring bond as much as an H
  // left half a bond's room, or one at a fusion of rings laid 60 degrees
  // off upright
  const cost = (p: Plan) =>
    !p.pick
      ? 20
      : (p.pick.strict ? 0 : 4) +
        p.pick.choice.rank / 50 +
        (p.pick.choice.to === -1 ? 5 * (0.85 - p.hRoom) + (2 * p.hLean) / (Math.PI / 3) : 0);
  const apart = (c: number, d: number) => {
    const u = pos.get(c)!;
    const v = pos.get(d)!;
    return ownMath.hypot(u.x - v.x, u.y - v.y);
  };
  // (a centre's plan reads what is shown within about three bonds of it,
  // and its cost to others what is shown within about seven: each is kept
  // until something is shown nearer than that)
  const planned = new Map<number, Plan>();
  const harmed = new Map<number, number>();
  const left = [...centres];
  while (left.length) {
    const fewest = Math.min(...left.map(options));
    const plans = left.filter((c) => options(c) === fewest).map((c) => planned.get(c) ?? planned.set(c, plan(c)).get(c)!);
    let best = plans[0];
    let least = Infinity;
    for (const p of plans) {
      // (what showing it costs the others near it, shown after it)
      let harm = harmed.get(p.c);
      if (harm == null) {
        harm = 0;
        if (plans.length > 1) {
          const mark = { w: wedges.length, h: hydrogens.length, used: new Set(used), wide: new Set(wideEnds), narrow: new Set(narrowEnds) };
          commit(p);
          for (const q of plans) if (q !== p && apart(p.c, q.c) < 4) harm += cost(plan(q.c)) - cost(q);
          wedges.length = mark.w;
          hydrogens.length = mark.h;
          used.clear();
          mark.used.forEach((v) => used.add(v));
          wideEnds.clear();
          mark.wide.forEach((v) => wideEnds.add(v));
          narrowEnds.clear();
          mark.narrow.forEach((v) => narrowEnds.add(v));
        }
        harmed.set(p.c, harm);
      }
      if (harm < least - 1e-9 || (Math.abs(harm - least) <= 1e-9 && better(p, best))) {
        least = harm;
        best = p;
      }
    }
    commit(best);
    left.splice(left.indexOf(best.c), 1);
    for (const c of left) {
      if (apart(c, best.c) < 5) planned.delete(c);
      if (apart(c, best.c) < 9) harmed.delete(c);
    }
  }
  return { wedges, hydrogens };
}

/**
 * The paper between an H written at `h` and a label at `p` of `letters`
 * letters, in bond lengths: each letter's ink half a bond high, the first
 * centred on its atom and 0.4 across the rest after it, as the drawing
 * measures labels' ink (metrics.ts, inkBoxes); the larger of the two gaps,
 * across and up, below nothing where they overlap.
 */
function inkGap(h: Point, p: Point, letters: number): number {
  const x0 = p.x - 0.25;
  const x1 = p.x + 0.25 + 0.4 * (letters - 1);
  return Math.max(x0 - (h.x + 0.25), h.x - 0.25 - x1, Math.abs(h.y - p.y) - 0.5);
}

/** How near 180 degrees two bonds in the page may be and still not be one line, for a pair of wedges opposite them (the reader's own). */
const PAIR_IN_LINE = (10 * Math.PI) / 180;

/** How far each bond in the page round a centre is turned, either way, to ask whether a wedge reads the same. */
const TURN_TEST = (12 * Math.PI) / 180;

/** How near parallel to the main chain's bond two along a bond at a run's end is drawn to carry the zigzag on (`placeStereo`). */
const ZIGZAG_ON = (20 * Math.PI) / 180;

/** What a bond along a peptide's main chain adds to its rank as a place for a mark: more than a drawn H's, so it is taken last. */
const MAIN_CHAIN_LAST = 50;

/**
 * What a bond two rings share adds to its rank as a place for the mark of a centre whose bonds all lie in rings, where one of them
 * lies in one ring only: more than a bond of one ring can have added - to a centre (4), to a chain's middle (2), to a double bond (1),
 * a run of wedges (20) - so that every bond of one ring comes first.
 */
const RING_BOND_SHARED = 30;

/**
 * The rank of a centre's H as a place for its mark where fewer H's are asked and it need not be drawn: after every bond out of the
 * rings or on the chain - an end (0), a chain (2), to an acyl carbon (+3.5), to a centre (+4), along a peptide's main chain (+50), a
 * run of wedges (+20) - and before every ring bond (100 and more).
 */
const H_AFTER_THE_CHAIN = 90;

/** The rank of a centre's H where no H is asked: after every bond, every ring bond too (some 200 at most). */
const H_WHERE_NOTHING_ELSE = 1000;

/** The rank of a bridgehead's bond into a one-atom bridge drawn inside its ring as a place for its mark: first, before an H that must be drawn (-10). */
const INTO_INSIDE_BRIDGE = -20;

/** What a bond to an acyl carbon adds to a chain's rank as a place for a mark: taken after every other chain's, before a drawn H. */
const ACYL_AFTER_A_CHAIN = 1;

/** The same at a ring atom with an H: taken after the drawn H, before a bond to another centre. */
const ACYL_AFTER_AN_H = 3.5;

/** The room (`room`, in bond lengths) an H must have to be drawn so that a bond to an acyl carbon stays plain: half a bond. */
const ROOM_FOR_AN_H_BESIDE_AN_ACYL = 0.5;

/** How much nearer the bisector of a centre's other bonds one of two bonds as wanted must be drawn to be taken first. */
const TIE_BY_DRAWING = (2 * Math.PI) / 180;

/** How many atoms the group of centre `c` that starts at `n` has, `c` in no ring. */
function beyond(mol: Molecule, c: number, n: number): number {
  const seen = new Set([c, n]);
  for (const u of seen) if (u !== c) for (const v of mol.linked[u]) seen.add(v);
  return seen.size - 1;
}

/** `p` turned about `c` by `t`. */
function turnAbout(p: Point, c: Point, t: number): Point {
  const x = p.x - c.x;
  const y = p.y - c.y;
  return { x: c.x + x * ownMath.cos(t) - y * ownMath.sin(t), y: c.y + x * ownMath.sin(t) + y * ownMath.cos(t) };
}

/** How far `p` is from the segment `u`-`v`. */
function toSegment(p: Point, u: Point, v: Point): number {
  const vx = v.x - u.x;
  const vy = v.y - u.y;
  const l2 = vx * vx + vy * vy;
  const k = l2 ? Math.max(0, Math.min(1, ((p.x - u.x) * vx + (p.y - u.y) * vy) / l2)) : 0;
  return ownMath.hypot(p.x - (u.x + k * vx), p.y - (u.y + k * vy));
}
