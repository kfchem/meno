/**
 * A SMILES's stereo marks read whole (OpenSMILES, *Stereochemistry*): each mark kept as written - its class, its number and its
 * atom's neighbours in the order the specification reads them - and what each states put as Meno's drawing takes it: a tetrahedral
 * centre's configuration (`Configuration`), an allene's axis, which of a metal's neighbours are across (`pairsMarked`); and a
 * trigonal bipyramid's or an octahedron's donors by their corners (`shapedBy`), which the drawing does not show whole yet. The classes'
 * tables are the specification's, entered here from its text. Nothing here is any program's.
 */
import { torsionSense } from "./perception/stereo/senses";
import type { Axial } from "./perception/stereo/types";
import { CHELATE_RING } from "./chelateRing";
import { implicitHydrogens } from "./molecule";
import { comparedTo, mirrored, rotationsOf, type Polyhedral } from "./perception/polyhedral";
import type { Runs } from "./perception/stereo/runs";
import type { Configuration, SmilesAtom } from "./smiles";
import { SmilesError, type Place } from "./smilesError";
import { CLASS_NUMBERS, type StereoClass } from "./smilesText";
import { ordinal } from "./smilesWhy";

/** A stereo mark as read: its atom, its class and number (a bare @ is TH1, or AL1 on an allene's middle atom, or OH1 at a metal of six), and its neighbours in the specification's order, -1 for the atom's own H. */
export type StereoMark = Place & { atom: number; class: StereoClass; number: number; neighbours: number[] };

/** The turn a number states: @, anticlockwise, or @@, clockwise. */
type Turn = "@" | "@@";

/**
 * The shapes four neighbours are drawn through in their written order (*Square Planar Centers*: SP1 the U, SP2 the 4, SP3 the Z), each
 * as the order the four go round in: the U goes round as written; the Z's first two share an edge and its start and end are "never
 * adjacent", so it goes round first, second, fourth, third; the 4's second and third share an edge and its first and second lie
 * across, so it goes round second, third, first, fourth. Which lie across follows: the first and third of each round.
 */
export const SHAPE_ROUND: Record<"U" | "Z" | "4", readonly [number, number, number, number]> = { U: [0, 1, 2, 3], Z: [0, 1, 3, 2], "4": [1, 2, 0, 3] };
/** The square-planar numbers' shapes. */
export const SQUARE_SHAPE: Record<number, "U" | "Z" | "4"> = { 1: "U", 2: "4", 3: "Z" };
/**
 * The octahedral numbers (*Octahedral Centers*, its table): the neighbour across from the first, by its place among the six (b to f:
 * 1 to 5); the shape the other four are drawn through in their written order; and the turn they go round in, seen from the first
 * towards the one across - for the U as written, for the Z by its first two, for the 4 by its second and third.
 */
export const OCTAHEDRAL: Record<number, readonly [number, "U" | "Z" | "4", Turn]> = {
  1: [5, "U", "@"], 2: [5, "U", "@@"], 3: [4, "U", "@"], 16: [4, "U", "@@"], 6: [3, "U", "@"], 18: [3, "U", "@@"], 19: [2, "U", "@"], 24: [2, "U", "@@"], 25: [1, "U", "@"], 30: [1, "U", "@@"],
  4: [5, "Z", "@"], 14: [5, "Z", "@@"], 5: [4, "Z", "@"], 15: [4, "Z", "@@"], 7: [3, "Z", "@"], 17: [3, "Z", "@@"], 20: [2, "Z", "@"], 23: [2, "Z", "@@"], 26: [1, "Z", "@"], 29: [1, "Z", "@@"],
  10: [5, "4", "@"], 8: [5, "4", "@@"], 11: [4, "4", "@"], 9: [4, "4", "@@"], 13: [3, "4", "@"], 12: [3, "4", "@@"], 22: [2, "4", "@"], 21: [2, "4", "@@"], 28: [1, "4", "@"], 27: [1, "4", "@@"],
};
/**
 * The trigonal-bipyramidal numbers (*Trigonal Bipyramidal Centers*, its table): the axis, from and towards, by place among the five (a
 * to e: 0 to 4), and the turn the other three go round in, in their written order, seen along it.
 */
export const TRIGONAL: Record<number, readonly [number, number, Turn]> = {
  1: [0, 4, "@"], 2: [0, 4, "@@"], 3: [0, 3, "@"], 4: [0, 3, "@@"], 5: [0, 2, "@"], 6: [0, 2, "@@"], 7: [0, 1, "@"], 8: [0, 1, "@@"],
  9: [1, 4, "@"], 11: [1, 4, "@@"], 10: [1, 3, "@"], 12: [1, 3, "@@"], 13: [1, 2, "@"], 14: [1, 2, "@@"],
  15: [2, 4, "@"], 20: [2, 4, "@@"], 16: [2, 3, "@"], 19: [2, 3, "@@"], 17: [3, 4, "@"], 18: [3, 4, "@@"],
};
/** How many neighbours each class's mark places. */
export const CLASS_NEIGHBOURS: Record<StereoClass, number> = { TH: 4, AL: 4, SP: 4, TB: 5, OH: 6 };

/** Four neighbours in the order `shape` goes round, `turn` the way. */
function round(four: readonly number[], shape: "U" | "Z" | "4", turn: Turn): number[] {
  const r = SHAPE_ROUND[shape].map((k) => four[k]);
  return turn === "@" ? r : [r[0], r[3], r[2], r[1]];
}

/**
 * The pairs of `neighbours` across from each other that a square-planar mark (SP1-SP3) or an octahedral one (OH1-OH30) states,
 * the neighbours in OpenSMILES's order (the atom before, then ring closures as their digits come, then the atoms after). Null
 * for any other mark, or where the neighbours are not four for SP, six for OH.
 */
export function pairsMarked(mark: string, neighbours: readonly number[]): [number, number][] | null {
  const m = /^(SP|OH)(\d{1,2})$/.exec(mark);
  if (!m) return null;
  const n = Number.parseInt(m[2], 10);
  const across = (four: readonly number[], shape: "U" | "Z" | "4") => {
    const r = SHAPE_ROUND[shape];
    return [
      [r[0], r[2]],
      [r[1], r[3]],
    ].map(([p, q]): [number, number] => (p < q ? [four[p], four[q]] : [four[q], four[p]]));
  };
  if (m[1] === "SP") return neighbours.length === 4 && SQUARE_SHAPE[n] ? across(neighbours, SQUARE_SHAPE[n]) : null;
  if (neighbours.length !== 6 || !OCTAHEDRAL[n]) return null;
  const [to, shape] = OCTAHEDRAL[n];
  return [[neighbours[0], neighbours[to]], ...across(neighbours.filter((_, k) => k !== 0 && k !== to), shape)];
}

/**
 * An octahedral mark's arrangement whole, the hand too: its axis (the first neighbour and the one across) and the other four in the
 * order they go round anticlockwise, seen from the first towards the one across. Null where the neighbours are not six or the number is none.
 */
export function octahedralOf(number: number, neighbours: readonly number[]): { axis: [number, number]; around: number[] } | null {
  const row = OCTAHEDRAL[number];
  if (!row || neighbours.length !== 6) return null;
  const [to, shape, turn] = row;
  return { axis: [neighbours[0], neighbours[to]], around: round(neighbours.filter((_, k) => k !== 0 && k !== to), shape, turn) };
}

/**
 * A trigonal-bipyramidal mark's arrangement: its axis, from and towards, and the other three in the order they go round anticlockwise,
 * seen from the one towards the other. Null where the neighbours are not five or the number is none.
 */
export function trigonalOf(number: number, neighbours: readonly number[]): { axis: [number, number]; around: number[] } | null {
  const row = TRIGONAL[number];
  if (!row || neighbours.length !== 5) return null;
  const [from, to, turn] = row;
  const three = neighbours.filter((_, k) => k !== from && k !== to);
  return { axis: [neighbours[from], neighbours[to]], around: turn === "@" ? three : [three[0], three[2], three[1]] };
}

/** What an octahedral or a trigonal-bipyramidal mark states, as Meno holds it: the centre's neighbours by the shape's corners. Null for any other mark. */
export function shapedBy(mark: Pick<StereoMark, "atom" | "class" | "number" | "neighbours">): Polyhedral | null {
  const read = mark.class === "OH" ? octahedralOf(mark.number, mark.neighbours) : mark.class === "TB" ? trigonalOf(mark.number, mark.neighbours) : null;
  return read && { metal: mark.atom, shape: mark.class === "OH" ? "OC-6" : "TBPY-5", sites: [...read.axis, ...read.around] };
}

/** How a centre's donors stand, as a SMILES's mark can say it: four by which of them lie across from each other, five or six by the corners of their shape. */
export type Standing = Polyhedral | { metal: number; pairs: readonly (readonly [number, number])[] };

/** Whether the donors of one centre stand alike in `p` and `q`. */
export function standsAlike(p: Standing, q: Standing): boolean {
  if (!("pairs" in p) && !("pairs" in q)) return comparedTo(p, q) === "same";
  return "pairs" in p && "pairs" in q && p.pairs.length === q.pairs.length && p.pairs.every((pair) => q.pairs.some((other) => pair.every((d) => other.includes(d))));
}

/**
 * The mark that says how a centre's donors stand, for its neighbours in the order the text gives them: the one number of its class that
 * reads as that (`pairsMarked`, `shapedBy`). Null where none does: a square pyramid, which the specification has no class for, or
 * neighbours that are not those donors.
 */
export function markStating(stands: Standing, neighbours: readonly number[]): string | null {
  const donors = "pairs" in stands ? stands.pairs.flat() : stands.sites;
  if (donors.length !== neighbours.length || new Set(neighbours).size !== neighbours.length || !donors.every((d) => neighbours.includes(d))) return null;
  const cls = "pairs" in stands ? "SP" : stands.shape === "OC-6" ? "OH" : stands.shape === "TBPY-5" ? "TB" : null;
  const metal = stands.metal;
  const read = (number: number): Standing => (cls === "SP" ? { metal, pairs: pairsMarked(`SP${number}`, neighbours)! } : shapedBy({ atom: metal, class: cls!, number, neighbours: [...neighbours] })!);
  const number = cls && Array.from({ length: CLASS_NUMBERS[cls] }, (_, k) => k + 1).find((n) => standsAlike(stands, read(n)));
  return number ? `@${cls}${number}` : null;
}

/** How an atom is named in a sentence: "its 2nd atom, [C@H]". */
export const atomSaid = (index: number, written: string): string => `its ${ordinal(index + 1)} atom, ${written}`;

/** How many neighbours a marked atom has, in words: "1 neighbour", "3 neighbours". */
export const neighboursSaid = (n: number): string => `${n} neighbour${n === 1 ? "" : "s"}`;

/**
 * Whether two neighbours of a metal across from each other are two ends of one chelate - joined, not through the metal, by a ring of
 * `CHELATE_RING` atoms or fewer, which cannot span it: a mark that cannot be, as identity's own fill never puts them so.
 */
export function chelateAcross(metal: number, pairs: readonly [number, number][], around: readonly number[][]): boolean {
  const joined = (p: number, q: number) => {
    let ring = [p];
    const seen = new Set([p, metal]);
    for (let d = 1; d <= CHELATE_RING - 2 && ring.length; d++) {
      const next: number[] = [];
      for (const x of ring)
        for (const y of around[x] ?? []) {
          if (y === q) return true;
          if (y < 0 || seen.has(y)) continue;
          seen.add(y);
          next.push(y);
        }
      ring = next;
    }
    return false;
  };
  return pairs.some(([p, q]) => joined(p, q));
}

/**
 * An allene's axis from the mark on its middle atom (OpenSMILES, *Tetrahedral Allene-like Systems*; @ is AL1 there, @@ AL2): the run
 * of cumulated double bonds "collapsed" into one tetrahedral centre, its neighbours the two ends' other neighbours - the end the middle
 * atom is written from first, each end's in the order a centre's are read (the atom before it, its H, its ring closures, the atoms after
 * it) - and the turn read of those four as of a centre's (*Tetrahedral Centers*). Put as an axis: the ends, a neighbour of each, and
 * the sign of the torsion between them, the collapsed centre's turn kept, since pressing the run flat along its axis turns nothing.
 * A mark not on the middle of an even run, or an end without two neighbours besides the run (a CH2), is refused.
 */
export function alleneAxis(
  at: number,
  turn: Turn,
  atoms: readonly SmilesAtom[],
  around: readonly number[][],
  order: (a: number, b: number) => number,
  runs: Runs,
  said: { written: string; place: Place },
): { axis: Axial; four: number[] } {
  const near = (a: number) => around[a].filter((m) => m >= 0);
  // (each way along the run to its end: the end, and the atom before it)
  const end = (from: number) => {
    const run = runs.from(at, from);
    return { end: run[run.length - 1], before: run[run.length - 2], steps: run.length - 1 };
  };
  const [first, last] = near(at).map(end);
  if (first.steps !== last.steps) throw new SmilesError("mark-count", `${atomSaid(at, said.written)}, is not the middle atom of its run of cumulated double bonds, which its mark needs`, said.place, at);
  // (an end's neighbours but the run, in the order a centre's are read: its H where a bracket's would be, after the atom before it)
  const others = ({ end: e, before }: { end: number; before: number }): number[] => {
    const a = atoms[e];
    const sum = near(e).reduce((t, m) => t + order(e, m), 0);
    const hs = a.hs ?? (a.aromatic ? 0 : implicitHydrogens(a.el, sum, a.charge ?? 0));
    const listed = around[e].includes(-1) ? [...around[e]] : around[e].length && around[e][0] >= 0 && e > around[e][0] ? [around[e][0], ...Array(hs).fill(-1), ...around[e].slice(1)] : [...Array(hs).fill(-1), ...around[e]];
    return listed.filter((m) => m !== before);
  };
  const ends = [first, last];
  const four = ends.flatMap(others);
  if (ends.some((x) => others(x).length !== 2) || ends.some((x) => others(x).every((m) => m < 0)))
    throw new SmilesError("mark-count", `each end of the allene at ${atomSaid(at, said.written)}, needs two neighbours besides it, not both hydrogens`, said.place, at);
  return { axis: { atoms: [first.end, last.end], ...collapsed(turn, four) }, four };
}

/** An allene's `turn` over its ends' four neighbours, two of the one end and then two of the other, as an axis has it: a neighbour of each end that is an atom, and the sign of the torsion between them. */
function collapsed(turn: Turn, four: readonly number[]): Pick<Axial, "refs" | "sense"> {
  // (the collapsed centre's four corners: the first three span a positive volume for @, as a centre's do (`configuration`))
  const corner = [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ];
  if (turn === "@@") [corner[1], corner[2]] = [corner[2], corner[1]];
  const mid = (u: number[], v: number[]) => u.map((x, k) => (x + v[k]) / 2);
  const [near0, near1] = [mid(corner[0], corner[1]), mid(corner[2], corner[3])];
  // (each end's reference: its first neighbour that is an atom)
  const p = four[0] >= 0 ? 0 : 1;
  const q = four[2] >= 0 ? 2 : 3;
  return { refs: [four[p], four[q]], sense: torsionSense(corner[p], near0, near1, corner[q]) as 1 | -1 };
}

/** Whether two axes between the same two atoms turn alike: taken against the other neighbour at one end, an axis's sense is the other. */
export function sameAxis(p: Axial, q: Axial): boolean {
  const refs = p.atoms[0] === q.atoms[0] ? q.refs : [q.refs[1], q.refs[0]];
  return (p.sense === q.sense) === ((p.refs[0] === refs[0]) === (p.refs[1] === refs[1]));
}

/**
 * The mark that states an allene's axis on the middle atom of its run (`alleneAxis`), for the two neighbours of each of its ends,
 * `axis.atoms` in turn, in the order the text gives them, -1 an end's H - whichever end the text has first: two and two changing places
 * turn nothing. An end with not two is the reader's to refuse.
 */
export function turnStating(axis: Axial, own: readonly (readonly number[])[]): Turn {
  return sameAxis(axis, { atoms: axis.atoms, ...collapsed("@", own.flat()) }) ? "@" : "@@";
}

/**
 * A centre's configuration from its neighbours in SMILES order and its turn: @, looking from the first, the other three go round
 * anticlockwise; @@, clockwise (OpenSMILES, *Tetrahedral Centers*). Its own H is "the first atom in the clockwise or anticlockwise
 * accounting": after the atom it is looked from, or looked from itself where the centre is written first. A centre with three
 * neighbours and a lone pair that keeps its configuration (`lonePair`, ./lonePairCentres) has its lone pair taken in the H's place -
 * Meno's own rule, which the specification does not state: neither says where a lone pair goes, and the H's place is where readers
 * that keep such centres put it. Written first, the H's rule would look from it, and readers do not agree: refused; so is one that
 * closes a ring at itself with no double bond on it. Put in the engine's terms - its H last, the sign turned for every place it moves;
 * a lone pair, not an atom, left out.
 */
export function configuration(
  index: number,
  atom: SmilesAtom,
  neighbours: readonly number[],
  turn: Turn,
  at: { first: boolean; closes: boolean; double: boolean; lonePair: boolean },
  said: { written: string; place: Place },
): Configuration {
  const named = atomSaid(index, said.written);
  let around = [...neighbours];
  const three = around.length === 3 && !around.includes(-1) && !(atom.hs ?? 0);
  if (three && !at.lonePair && atom.el !== "C" && atom.el !== "Si")
    throw new SmilesError("centre-count", `${named}, has a mark, but ${atom.el.match(/^[AEFHILMNORSX]/) ? "an" : "a"} ${atom.el} of three neighbours keeps no configuration of its own: its lone pair turns it over at room temperature, or it has none`, said.place, index);
  const lonePair = three && at.lonePair;
  if (lonePair && at.first) throw new SmilesError("centre-count", `${named}, is a centre with a lone pair written first, which is read differently by different readers - write an atom before it`, said.place, index);
  if (lonePair && at.closes && !at.double)
    throw new SmilesError("centre-count", `${named}, is a centre with a lone pair and no double bond that closes a ring at itself, which is read differently by different readers - write the ring closure on another atom`, said.place, index);
  if (lonePair) around.splice(1, 0, -1);
  const hs = atom.hs ?? 0;
  if (hs > 1) throw new SmilesError("centre-count", `${said.written} has ${hs} H; its mark needs four different neighbours`, said.place, index);
  if (around.length !== 4) throw new SmilesError("centre-count", `${said.written} has ${neighboursSaid(neighbours.length)}; its mark needs 4`, said.place, index);
  const h = around.indexOf(-1);
  const moves = h < 0 ? 0 : 3 - h;
  const sign = (turn === "@" ? 1 : -1) * (moves % 2 ? -1 : 1);
  around = h < 0 ? around : [...around.filter((n) => n !== -1), ...(lonePair ? [] : [-1])];
  return { neighbours: around, volume: sign as 1 | -1 };
}

/**
 * Whether an octahedron's hand says anything to a reader of its SMILES: whether its mirror image is another arrangement - no rotation
 * takes the mirror image to it with each neighbour on one whose group is alike (`classes`, the molecule's symmetry classes) and the
 * groups joined as they are (two neighbours joined other than through the metal, as a chelate's two ends are). cis-[Co(NH3)4Cl2] has a
 * mirror plane, and its hand says nothing; [Co(en)3]'s and six unlike groups' does.
 */
export function handMatters(p: Polyhedral, classes: readonly number[], around: readonly number[][]): boolean {
  // (the neighbours joined to each other neither through the metal nor through a third of them: an ethane-1,2-diamine's two N, and of
  //  an EDTA's six donors each N with the other and with its own two O - all six lie in one ligand, and that says nothing of its hand)
  const joins = new Map(p.sites.map((d) => {
    const seen = new Set([p.metal, d]);
    const met = new Set([d]);
    for (const todo = [d]; todo.length; )
      for (const y of around[todo.pop()!] ?? []) {
        if (y < 0 || seen.has(y)) continue;
        seen.add(y);
        if (p.sites.includes(y)) met.add(y);
        else todo.push(y);
      }
    return [d, met] as const;
  }));
  const joined = (a: number, b: number) => joins.get(a)!.has(b);
  const over = mirrored(p).sites;
  return !rotationsOf(p.shape).some((turn) => {
    const to = turn.map((k) => over[k]);
    return p.sites.every((d, k) => classes[d] === classes[to[k]]) && p.sites.every((d, k) => p.sites.every((e, l) => joined(d, e) === joined(to[k], to[l])));
  });
}
