/**
 * Tetrapyrroles - porphine, a porphyrin, a chlorin such as chlorophyll's - drawn as their usual drawings have them
 * (docs/LAYOUT-2D.md, *Rings of rings*): the ring of sixteen a square, the four pyrroles at its corners, each N on a diagonal
 * pointing to the middle, and the one atom linking each two pyrroles at the middle of a side. A ring fused on at a link
 * (chlorophyll's ring E) at the bottom, by the lower right corner; with none, the square stood with its acids, then its groups' weight,
 * at the bottom (heme's two propionic acids hang down). A metal given as an ion of its own (chlorophyll's Mg2+, heme's Fe2+) is set at
 * the middle of the four N, and no bond is added to it. One bound to the N is there too, on its bonds (./metalInSquare).
 *
 * A corrole and a corrin (vitamin B12's ring), whose ring has fifteen atoms as two of the pyrroles are joined directly, are the same as
 * nearly as that shorter side lets them be (`SHORT_N_OUT`).
 */
import type { Point } from "./geometry";
import { metal as anyMetal } from "../chem/perception/elements";
import { canonicalText } from "../chem/perception/symmetry";
import { orderOf, perceive, type LayoutInput, type Molecule } from "./perceive";
import * as ownMath from "../ownMath";

/** The size of a tetrapyrrole's inner ring: four N, eight alpha carbons, four links; and of one with two of its pyrroles joined directly, three links. */
export const TETRAPYRROLE = 16;
const TETRAPYRROLE_SHORT = 15;

/** A five-membered ring's radius at a bond length of 1. */
const R5 = 1 / (2 * ownMath.sin(Math.PI / 5));

/**
 * How far each N stands from the middle of the square, at a bond length of 1: so each link is one bond from the two alpha
 * carbons it joins. That gives each link 131.6 degrees, and each alpha carbon 123.2 outside its pyrrole on its N's side and 128.8
 * on the other.
 */
const N_OUT = 1.511;

/**
 * The same with a short side: how far each N stands from the middle, still pointing to it, so that each of the three links has 131.7
 * degrees, as the square's, and the two pyrroles joined directly are one bond apart. That is all there is to choose, as the whole is its own
 * mirror image across the line through the middle of the short side: the two N by it stand 36.1 degrees off that line, the other two 48.0
 * off its far end. Each carbon beside a link has 120.2 degrees outside its pyrrole on its N's side and 131.8 on the other, each of the two
 * joined directly 107.9 and 144.1 (with every N pointing to the middle no choice of the links' angle brings that below 143.7).
 */
const SHORT_N_OUT = 1.37;

/** The ways from the middle to the N, in radians, upper left, upper right, lower right and lower left: of the square, and of the ring whose short side is at the left. */
function corners(short: boolean): number[] {
  if (!short) return [135, 45, -45, -135].map((d) => (d * Math.PI) / 180);
  // (an alpha carbon off its pyrrole's axis, and out along it from the N)
  const [aside, out] = [R5 * ownMath.sin((2 * Math.PI) / 5), SHORT_N_OUT + R5 * (1 - ownMath.cos((2 * Math.PI) / 5))];
  // (those two of the short side half a bond off the line through its middle)
  const near = ownMath.asin(0.5 / ownMath.hypot(aside, out)) + ownMath.atan2(aside, out);
  // (and the pyrroles each as far round from the next at the three links)
  const far = (Math.PI - near) / 3;
  return [Math.PI - near, far, -far, near - Math.PI];
}

/**
 * The square (`TETRAPYRROLE`): the four pyrroles at its corners, upper left, upper right, lower right and lower left in turn,
 * each N pointing to the middle, and the four links at the middles of the sides. `pyrroles[k]`: pyrrole k's atoms in order round
 * it from its N, the atom after N the alpha carbon towards pyrrole k + 1; `links[k]`: the atom between pyrrole k and pyrrole
 * k + 1. With three links the last pyrrole and the first are joined directly, at the left (`SHORT_N_OUT`). Returns each atom's place,
 * the middle at the origin, +y up the page.
 */
export function tetrapyrroleSquare(pyrroles: readonly (readonly number[])[], links: readonly number[]): Map<number, Point> {
  const pos = new Map<number, Point>();
  const short = links.length < 4;
  const ways = corners(short);
  const nOut = short ? SHORT_N_OUT : N_OUT;
  pyrroles.forEach((ring, k) => {
    const e = { x: ownMath.cos(ways[k]), y: ownMath.sin(ways[k]) };
    const c = { x: (nOut + R5) * e.x, y: (nOut + R5) * e.y };
    const phiN = ownMath.atan2(-e.y, -e.x);
    // (round the ring counterclockwise from N, seen from the page; mirrored below where its next atom is not on the side of the
    // next pyrrole)
    ring.forEach((a, j) => {
      const phi = phiN + (j * 2 * Math.PI) / ring.length;
      pos.set(a, { x: c.x + R5 * ownMath.cos(phi), y: c.y + R5 * ownMath.sin(phi) });
    });
  });
  // each pyrrole's atom after N on the side of the next pyrrole: mirrored across its corner's diagonal where it is not
  pyrroles.forEach((ring, k) => {
    const next = pos.get(pyrroles[(k + 1) % 4][0])!;
    const toward = pos.get(ring[1])!;
    const away = pos.get(ring[ring.length - 1])!;
    if (ownMath.hypot(toward.x - next.x, toward.y - next.y) <= ownMath.hypot(away.x - next.x, away.y - next.y)) return;
    const e = { x: ownMath.cos(ways[k]), y: ownMath.sin(ways[k]) };
    for (const a of ring) {
      const p = pos.get(a)!;
      const d = p.x * e.x + p.y * e.y;
      pos.set(a, { x: 2 * d * e.x - p.x, y: 2 * d * e.y - p.y });
    }
  });
  // each link one bond from the two alpha carbons it joins, outside the line between them
  links.forEach((m, k) => {
    const a = pos.get(pyrroles[k][1])!;
    const next = pyrroles[(k + 1) % 4];
    const b = pos.get(next[next.length - 1])!;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const half = ownMath.hypot(b.x - a.x, b.y - a.y) / 2;
    const out = Math.sqrt(Math.max(0, 1 - half * half));
    const r = ownMath.hypot(mid.x, mid.y) || 1;
    pos.set(m, { x: mid.x + (out * mid.x) / r, y: mid.y + (out * mid.y) / r });
  });
  return pos;
}

/**
 * A tetrapyrrole read on a ring of sixteen: its pyrroles in order along the ring, each from its N, and the links between, the k-th after
 * pyrrole k. On a ring of fifteen three links: the last pyrrole and the first are joined directly.
 */
type Read = { pyrroles: { ring: number[]; index: number }[]; links: number[] };

/**
 * The tetrapyrrole a ring of sixteen is, or null: four five-membered rings, each sharing three atoms with it - an N between
 * two of its carbons - and one atom between each two of them; or a ring of fifteen, with none between two of them. An N bonded to anything but an H outside its pyrrole (a metal
 * drawn bonded to it, a group on it) is no such ring. `rings`: the rings to look among (the ring system's), each found by its index
 * there.
 */
function readTetrapyrrole(mol: Molecule, macro: readonly number[], rings: readonly (readonly number[])[]): Read | null {
  const n = macro.length;
  if (n !== TETRAPYRROLE && n !== TETRAPYRROLE_SHORT) return null;
  const at = new Map(macro.map((a, i) => [a, i]));
  const found: { ring: number[]; index: number; nAt: number }[] = [];
  rings.forEach((r, index) => {
    if (r === macro || r.length !== 5) return;
    if (r.filter((a) => at.has(a)).length !== 3) return;
    const nAtom = r.find((a) => mol.el[a] === "N" && at.has(a));
    if (nAtom == null || mol.neighbours[nAtom].some((v) => !r.includes(v) && mol.el[v] !== "H")) return;
    const i = at.get(nAtom)!;
    const after = macro[(i + 1) % n];
    if (!r.includes(after) || !r.includes(macro[(i - 1 + n) % n])) return;
    // from N, the next atom the one towards the next pyrrole along the ring of sixteen
    const k = r.indexOf(nAtom);
    let ordered = [...r.slice(k), ...r.slice(0, k)];
    if (ordered[1] !== after) ordered = [ordered[0], ...ordered.slice(1).reverse()];
    found.push({ ring: ordered, index, nAt: i });
  });
  if (found.length !== 4) return null;
  found.sort((p, q) => p.nAt - q.nAt);
  const inPyrrole = new Set(found.flatMap((f) => f.ring));
  const between = found.map((f, k) => {
    const own: number[] = [];
    for (let j = (f.nAt + 1) % n; j !== found[(k + 1) % 4].nAt; j = (j + 1) % n) if (!inPyrrole.has(macro[j])) own.push(macro[j]);
    return own;
  });
  if (between.some((b) => b.length > 1)) return null;
  // (the side with none, of fifteen, after the last)
  const from = between.findIndex((b) => !b.length) + 1;
  const order = [0, 1, 2, 3].map((k) => (k + from) % 4);
  return { pyrroles: order.map((k) => ({ ring: found[k].ring, index: found[k].index })), links: order.flatMap((k) => between[k]) };
}

/**
 * A tetrapyrrole's ring laid as its square (`tetrapyrroleSquare`), or null where the ring is no tetrapyrrole. Where a
 * ring is fused on at a link (chlorophyll's ring E), that link is put between the lower right and the lower left pyrroles, at the
 * bottom; the whole is stood upright again once its piece is laid (`tetrapyrroleUpright`). `pos` gets the places; returns the
 * rings placed, by index in `rings`.
 */
export function tetrapyrroleLaid(mol: Molecule, macro: readonly number[], rings: readonly (readonly number[])[], pos: Map<number, Point>): number[] | null {
  const read = readTetrapyrrole(mol, macro, rings);
  if (!read) return null;
  const fused = read.links.findIndex((l) => rings.some((r) => r !== macro && r.includes(l)));
  const shift = fused >= 0 && read.links.length === 4 ? (fused + 2) % 4 : 0;
  const order = [0, 1, 2, 3].map((k) => (k + shift) % 4);
  const square = tetrapyrroleSquare(
    order.map((k) => read.pyrroles[k].ring),
    order.flatMap((k) => read.links[k] ?? []),
  );
  for (const [a, p] of square) pos.set(a, p);
  return [rings.indexOf(macro), ...read.pyrroles.map((p) => p.index)];
}

/** A tetrapyrrole found: its ring of sixteen or fifteen, its four N in order along it, and, of fifteen, the two carbons joined directly, of its last pyrrole and its first. */
export type Tetrapyrrole = { ring: readonly number[]; ns: number[]; joined: readonly [number, number] | null };

const foundOn = (ring: readonly number[], read: Read): Tetrapyrrole => ({
  ring,
  ns: read.pyrroles.map((p) => p.ring[0]),
  joined: read.links.length < 4 ? [read.pyrroles[3].ring[1], read.pyrroles[0].ring[4]] : null,
});

/** The tetrapyrrole among some atoms (a piece's), or null. */
export function tetrapyrroleIn(mol: Molecule, atoms: ReadonlySet<number>): Tetrapyrrole | null {
  for (const ring of mol.rings) {
    if (!atoms.has(ring[0])) continue;
    const read = readTetrapyrrole(mol, ring, mol.rings);
    if (read) return foundOn(ring, read);
  }
  return null;
}

/** Every tetrapyrrole of a molecule. */
export function tetrapyrrolesOf(mol: Molecule): Tetrapyrrole[] {
  return mol.rings.flatMap((ring) => {
    const read = readTetrapyrrole(mol, ring, mol.rings);
    return read ? [foundOn(ring, read)] : [];
  });
}

/**
 * The metal bound to the N of a tetrapyrrole, and the ring with its links and all its `own` atoms, or null: a zinc porphyrin's Zn, however its bonds are drawn - plain,
 * lent (`->`), or some each way - and with two of the four N drawn bound or more, the rest being its donors all the same. Any other atom
 * bound to all four N (a silicon phthalocyanine's Si, a phosphorus porphyrin's P) is taken as one. None where the metal is bound to another
 * atom of the ring as well, or to the N of a second tetrapyrrole (two rings face to face on one cerium). Of several, the first by its place.
 */
export function metalOfTetrapyrrole(input: LayoutInput): (Tetrapyrrole & { metal: number; links: number[]; own: Set<number> }) | null {
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  for (const [metal, { el }] of input.atoms.entries()) {
    const donors = near[metal].filter((a) => input.atoms[a].el === "N" && near[a].length === 3);
    const least = anyMetal.has(el) ? 2 : 4;
    if (donors.length < least) continue;
    // (the rings there are without it: with it, each pyrrole and the next make a ring of six with the metal, and no ring of sixteen or fifteen is found)
    const mol = perceive({ atoms: input.atoms.map(({ el }) => ({ el })), bonds: input.bonds.filter(({ a, b }) => a !== metal && b !== metal).map(({ a, b, order }) => ({ a, b, order })) });
    const on = mol.rings.flatMap((ring) => {
      const read = readTetrapyrrole(mol, ring, mol.rings);
      if (!read) return [];
      const found = foundOn(ring, read);
      const own = new Set(read.pyrroles.flatMap((p) => p.ring).concat(read.links));
      return near[metal].some((a) => own.has(a)) ? [{ ...found, links: read.links, own, only: near[metal].every((a) => !own.has(a) || found.ns.includes(a)) }] : [];
    });
    if (on.length !== 1 || !on[0].only || on[0].ns.filter((a) => donors.includes(a)).length < least) continue;
    const { ring, ns, joined, links, own } = on[0];
    return { metal, ring, ns, joined, links, own };
  }
  return null;
}

/**
 * The turn (radians, counterclockwise) that stands a laid tetrapyrrole upright about the middle of its four N: its N on the
 * diagonals, and of the four ways that puts them, a ring fused on at a link at the bottom (and a little to the right, by the
 * lower right corner), else as its groups have it (`standing`): heme's acids hang down. One with a short side has it at the left, a corrin
 * (its two carbons there saturated) whatever hangs from it, as vitamin B12 is drawn; a corrole on whichever side leaves all that hangs
 * from its ring lowest, the left where that is none's.
 */
export function tetrapyrroleUpright(mol: Molecule, piece: readonly number[], found: Tetrapyrrole, at: (a: number) => Point): number {
  const { ns, joined } = found;
  const middle = nsMiddle(ns, at);
  if (joined) {
    const way = shortWay(joined, middle, at);
    const hangs = hangingFrom(mol, piece, found);
    const down = (turn: number) => hangs.reduce((sum, a) => sum - ownMath.sin(turn) * (at(a).x - middle.x) - ownMath.cos(turn) * (at(a).y - middle.y), 0);
    const turns = (isCorrin(mol, joined) ? [Math.PI] : [Math.PI, Math.PI / 2, -Math.PI / 2, 0]).map((side) => ownMath.atan2(ownMath.sin(side - way), ownMath.cos(side - way)));
    return turns.reduce((best, turn) => (down(turn) > down(best) + LOWER ? turn : best));
  }
  const fusedOn = fusedOnAtoms(mol, found);
  if (!fusedOn.length) return standing(mol, found, at)[0].turn;
  const t0 = ownMath.atan2(at(ns[0]).y - middle.y, at(ns[0]).x - middle.x);
  let best = 0;
  let bestScore = -Infinity;
  for (let k = 0; k < 4; k++) {
    const turn = ownMath.atan2(ownMath.sin(Math.PI / 4 + (k * Math.PI) / 2 - t0), ownMath.cos(Math.PI / 4 + (k * Math.PI) / 2 - t0));
    const [c, s] = [ownMath.cos(turn), ownMath.sin(turn)];
    const xOf = (a: number) => c * (at(a).x - middle.x) - s * (at(a).y - middle.y);
    const yOf = (a: number) => s * (at(a).x - middle.x) + c * (at(a).y - middle.y);
    const score = fusedOn.reduce((sum, a) => sum - yOf(a) + 0.3 * xOf(a), 0);
    if (score > bestScore + 1e-9) [bestScore, best] = [score, turn];
  }
  return best;
}

/** One of the places round a tetrapyrrole's square where a group can be, a pyrrole's outer carbon or a link: its atom, and what hangs there but H. */
type Place = { atom: number; atoms: number[]; roots: number[] };

/** The ring's own atoms: those of the ring of sixteen or fifteen and of its pyrroles. */
export function ownAtoms(mol: Molecule, found: Tetrapyrrole): Set<number> {
  return new Set([...found.ring, ...found.ns.flatMap((a) => mol.ringsOf[a].map((k) => mol.rings[k]).filter((r) => r.length === 5).flat())]);
}

/** The twelve places round a square, in order along its ring: of each pyrrole its two outer carbons, then the link after it. */
export function placesRound(mol: Molecule, found: Tetrapyrrole): Place[] {
  const { ring, ns } = found;
  const own = ownAtoms(mol, found);
  const after = (a: number, by: number) => ring[(ring.indexOf(a) + by + ring.length) % ring.length];
  const outer = (alpha: number) => mol.neighbours[alpha].find((b) => own.has(b) && !ring.includes(b))!;
  return ns.flatMap((n) => [outer(after(n, -1)), outer(after(n, 1)), after(n, 2)]).map((atom) => {
    const roots = mol.neighbours[atom].filter((b) => !own.has(b) && mol.el[b] !== "H");
    const seen = new Set(roots);
    for (const a of seen) for (const b of mol.neighbours[a]) if (!own.has(b) && mol.el[b] !== "H") seen.add(b);
    return { atom, atoms: [...seen], roots };
  });
}

/** How much further along its group each atom is than the one before it, on the way from the ring: a zigzag's step. */
const STEP_OUT = 0.87;

/** An acid's carbon, or an ester's or an amide's: one C=O, and one O or N on a single bond. */
const acidCarbon = (mol: Molecule, c: number): boolean =>
  mol.el[c] === "C" &&
  !mol.ringsOf[c].length &&
  mol.neighbours[c].some((v) => mol.el[v] === "O" && orderOf(mol, c, v) === 2) &&
  mol.neighbours[c].some((v) => ["O", "N"].includes(mol.el[v]) && orderOf(mol, c, v) === 1);

/** Two sums over what hangs from a ring that differ by less are the same. */
const AS_LOW = 1e-6;

/**
 * The ways a square with no ring fused on at a link can stand as it lies, not turned over: four, the best first. `acids` is how high the
 * acids on chains of carbon from it lie, an ester's or an amide's carbon as an acid's: the lowest is best, whatever else hangs from the ring
 * (heme's two at the bottom, and so heme c's under its two cysteines, each on by an S, and heme a's under its long chain). Then `low`, the same of all
 * that hangs from it and is in no ring, summed over its atoms, each as far out from its place as it is bonds from it. Then `reads`, what hangs at each place, read clockwise from the left one of the upper left pyrrole:
 * at the first place where two ways differ, the one with less there - so a porphyrin of nature has its pyrroles A, B, C and D in turn
 * clockwise, a methyl of A at the left, as it is numbered. All of it by the structure, not by how the groups happen to lie.
 */
function standing(mol: Molecule, found: Tetrapyrrole, at: (a: number) => Point): (Standing & { turn: number })[] {
  const { ns } = found;
  const middle = nsMiddle(ns, at);
  const angle = (p: Point) => ownMath.atan2(p.y, p.x);
  const from = (a: number) => ({ x: at(a).x - middle.x, y: at(a).y - middle.y });
  const [first, second] = [angle(from(ns[0])), angle(from(ns[1]))];
  const clockwise = ownMath.sin(second - first) < 0;
  const places = placesRound(mol, found);
  const own = ownAtoms(mol, found);
  const seen = places.map(({ atom, atoms, roots }) => {
    // (the way out from the place, away from the two of the ring beside it)
    const p = from(atom);
    const beside = mol.neighbours[atom].filter((b) => own.has(b)).map(from);
    const out = angle(beside.reduce((s, q) => ({ x: s.x + p.x - q.x, y: s.y + p.y - q.y }), { x: 0, y: 0 }));
    const depth = new Map(roots.map((a) => [a, 1]));
    for (const [a, d] of depth) for (const b of mol.neighbours[a]) if (!own.has(b) && !depth.has(b)) depth.set(b, d + 1);
    const chain = atoms.filter((a) => !mol.ringsOf[a].length);
    const byCarbon = new Set(roots.filter((a) => mol.el[a] === "C"));
    for (const a of byCarbon) for (const b of mol.neighbours[a]) if (!own.has(b) && mol.el[b] === "C") byCarbon.add(b);
    const high = (of: readonly number[], turn: number) => of.reduce((sum, a) => sum + ownMath.hypot(p.x, p.y) * ownMath.sin(angle(p) + turn) + STEP_OUT * depth.get(a)! * ownMath.sin(out + turn), 0);
    const acids = chain.filter((a) => byCarbon.has(a) && acidCarbon(mol, a));
    return {
      acids: (turn: number) => high(acids, turn),
      low: (turn: number) => high(chain, turn),
      reads: { size: atoms.length, said: groupSaid(mol, atom, atoms) },
    };
  });
  return [0, 1, 2, 3]
    .map((k) => {
      const turned = (3 * Math.PI) / 4 - angle(from(ns[k]));
      const turn = ownMath.atan2(ownMath.sin(turned), ownMath.cos(turned));
      // (clockwise as it lies: along the ring from the pyrrole's first outer carbon, or back along it from its second)
      const read = seen.map((_, i) => seen[clockwise ? (3 * k + i) % 12 : (3 * k + 1 - i + 12) % 12].reads);
      const over = (what: "acids" | "low") => seen.reduce((sum, place) => sum + place[what](turn), 0);
      return { turn, acids: over("acids"), low: over("low"), reads: read };
    })
    .sort(byStanding);
}

/** What hangs at a place, as two are told apart: how many atoms, and which group. */
type Reads = { size: number; said: string };

/** A way of standing, by what tells two apart (`standing`). */
type Standing = { acids: number; low: number; reads: Reads[] };

/** Two ways of standing (`standing`), the better first. */
function byStanding(p: Standing, q: Standing): number {
  if (Math.abs(p.acids - q.acids) > AS_LOW) return p.acids - q.acids;
  if (Math.abs(p.low - q.low) > AS_LOW) return p.low - q.low;
  const first = (differ: (a: Reads, b: Reads) => number) => p.reads.reduce((found, a, i) => found || differ(a, q.reads[i]), 0);
  const words = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return first((a, b) => a.size - b.size) || first((a, b) => words(a.said, b.said));
}

/** A group on a ring's atom as a text, the same for the same group wherever it is: its atoms and bonds, the ring's atom written as a star. */
function groupSaid(mol: Molecule, on: number, atoms: readonly number[]): string {
  if (!atoms.length) return "";
  const all = [on, ...atoms];
  const place = new Map(all.map((a, i) => [a, i]));
  return canonicalText({
    atoms: all.map((a) => (a === on ? { el: "*" } : { el: mol.el[a], charge: mol.charge[a], hs: mol.hs[a] })),
    bonds: mol.bonds.flatMap(({ a, b, order }) => (place.has(a) && place.has(b) ? [{ a: place.get(a)!, b: place.get(b)!, order }] : [])),
  });
}

/** By how much, summed over what hangs from a corrole, one side is lower than another to count. */
const LOWER = 0.1;

/** The way from the middle to the short side's middle. */
function shortWay([a, b]: readonly [number, number], middle: Point, at: (a: number) => Point): number {
  return ownMath.atan2((at(a).y + at(b).y) / 2 - middle.y, (at(a).x + at(b).x) / 2 - middle.x);
}

/** Whether the ring of fifteen is a corrin's: the two carbons joined directly saturated. */
const isCorrin = (mol: Molecule, joined: readonly [number, number]): boolean => joined.every((a) => mol.bonds.every((b) => (b.a !== a && b.b !== a) || b.order === 1));

/** All of a piece that hangs from a tetrapyrrole's ring and its pyrroles, but H. */
function hangingFrom(mol: Molecule, piece: readonly number[], found: Tetrapyrrole): number[] {
  const own = ownAtoms(mol, found);
  return piece.filter((a) => !own.has(a) && mol.el[a] !== "H");
}

/** The atoms of the rings fused on a tetrapyrrole's macrocycle other than its pyrroles (chlorophyll's ring E), outside it. */
function fusedOnAtoms(mol: Molecule, found: Tetrapyrrole): number[] {
  const inRing = new Set(found.ring);
  const pyrrole = new Set(found.ns.flatMap((a) => mol.ringsOf[a].map((k) => mol.rings[k]).filter((r) => r.length === 5).flat()));
  return mol.rings
    .filter((r) => r !== found.ring && r.some((a) => inRing.has(a)) && !r.every((a) => pyrrole.has(a)))
    .flat()
    .filter((a) => !inRing.has(a));
}

/**
 * Whether a tetrapyrrole stood upright has the ring fused on it (chlorophyll's ring E) left of its middle - the frame set down the
 * other way round from the way it is drawn, ring E by the lower right corner, the pyrroles in turn clockwise from the upper left. One with
 * none fused on: whether it stands better turned over (`standing`). One with a short side: whether that stands at the right, or at the left the other way up - of the two carbons joined directly the one that
 * carries more groups below the other (vitamin B12's C1, with its methyl, is above C19), or, alike in that, more of what hangs from the
 * ring above the middle than below.
 */
export function tetrapyrroleMirrored(mol: Molecule, piece: readonly number[], found: Tetrapyrrole, at: (a: number) => Point): boolean {
  if (found.joined) {
    const middle = nsMiddle(found.ns, at);
    const left = -ownMath.cos(shortWay(found.joined, middle, at));
    if (Math.abs(left) < 0.5) return false;
    if (left < 0) return true;
    const [groups, others] = found.joined.map((a) => mol.neighbours[a].filter((v) => mol.el[v] !== "H").length);
    const [p, q] = found.joined.map((a) => at(a).y);
    return groups !== others ? groups > others !== p > q : hangingFrom(mol, piece, found).reduce((s, a) => s + at(a).y - middle.y, 0) > LOWER;
  }
  const fusedOn = fusedOnAtoms(mol, found);
  if (!fusedOn.length) return byStanding(standing(mol, found, (a) => ({ x: -at(a).x, y: at(a).y }))[0], standing(mol, found, at)[0]) < 0;
  return fusedOn.reduce((s, a) => s + at(a).x, 0) / fusedOn.length < nsMiddle(found.ns, at).x;
}

/** The middle of a tetrapyrrole's four N, in order along its ring: of a square their mean, and with a short side, between the last and the first, the point as far from each. */
export function nsMiddle(ns: readonly number[], at: (a: number) => Point): Point {
  const between = (a: number, b: number) => ({ x: (at(a).x + at(b).x) / 2, y: (at(a).y + at(b).y) / 2, half: ownMath.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / 2 });
  const [near, far] = [between(ns[3], ns[0]), between(ns[1], ns[2])];
  // (a square's four sides differ by less than any drawing shows)
  if (Math.abs(far.half - near.half) > 0.01) {
    const [dx, dy] = [far.x - near.x, far.y - near.y];
    const along = 0.5 + (far.half * far.half - near.half * near.half) / (2 * (dx * dx + dy * dy));
    return { x: near.x + along * dx, y: near.y + along * dy };
  }
  return { x: ns.reduce((s, a) => s + at(a).x, 0) / ns.length, y: ns.reduce((s, a) => s + at(a).y, 0) / ns.length };
}
