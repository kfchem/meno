/**
 * Tetrapyrroles - porphine, a porphyrin, a chlorin such as chlorophyll's - drawn as their usual drawings have them
 * (docs/LAYOUT-2D.md, *Rings of rings*): the ring of sixteen a square, the four pyrroles at its corners, each N on a diagonal
 * pointing to the middle, and the one atom linking each two pyrroles at the middle of a side. A ring fused on at a link
 * (chlorophyll's ring E) at the bottom, by the lower right corner; with none, the square stood with its groups' weight at the
 * bottom (heme's two propionic acids hang down). A metal given as an ion of its own (chlorophyll's Mg2+, heme's Fe2+) is set at
 * the middle of the four N, and no bond is added to it. One bound to the N is there too, on its bonds (./metalInSquare).
 */
import type { Point } from "./geometry";
import { metal as anyMetal } from "../chem/perception/elements";
import { perceive, type LayoutInput, type Molecule } from "./perceive";
import * as ownMath from "../ownMath";

/** The size of a tetrapyrrole's inner ring: four N, eight alpha carbons, four links. */
export const TETRAPYRROLE = 16;

/** A five-membered ring's radius at a bond length of 1. */
const R5 = 1 / (2 * ownMath.sin(Math.PI / 5));

/**
 * How far each N stands from the middle of the square, at a bond length of 1: so each link is one bond from the two alpha
 * carbons it joins. That gives each link 131.6 degrees, and each alpha carbon 123.2 outside its pyrrole on its N's side and 128.8
 * on the other.
 */
const N_OUT = 1.511;

/**
 * The square (`TETRAPYRROLE`): the four pyrroles at its corners, upper left, upper right, lower right and lower left in turn,
 * each N pointing to the middle, and the four links at the middles of the sides. `pyrroles[k]`: pyrrole k's atoms in order round
 * it from its N, the atom after N the alpha carbon towards pyrrole k + 1; `links[k]`: the atom between pyrrole k and pyrrole
 * k + 1. Returns each atom's place, the middle at the origin, +y up the page.
 */
export function tetrapyrroleSquare(pyrroles: readonly (readonly number[])[], links: readonly number[]): Map<number, Point> {
  const pos = new Map<number, Point>();
  const corners = [135, 45, -45, -135].map((d) => (d * Math.PI) / 180);
  pyrroles.forEach((ring, k) => {
    const e = { x: ownMath.cos(corners[k]), y: ownMath.sin(corners[k]) };
    const c = { x: (N_OUT + R5) * e.x, y: (N_OUT + R5) * e.y };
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
    const e = { x: ownMath.cos(corners[k]), y: ownMath.sin(corners[k]) };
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

/** A tetrapyrrole read on a ring of sixteen: its pyrroles in order along the ring, each from its N, and the links between. */
type Read = { pyrroles: { ring: number[]; index: number }[]; links: number[] };

/**
 * The tetrapyrrole a ring of sixteen is, or null: four five-membered rings, each sharing three atoms with it - an N between
 * two of its carbons - and one atom between each two of them. An N bonded to anything but an H outside its pyrrole (a metal
 * drawn bonded to it, a group on it) is no such ring. `rings`: the rings to look among (the ring system's), each found by its index
 * there.
 */
function readTetrapyrrole(mol: Molecule, macro: readonly number[], rings: readonly (readonly number[])[]): Read | null {
  const n = macro.length;
  if (n !== TETRAPYRROLE) return null;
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
  const links: number[] = [];
  for (let k = 0; k < 4; k++) {
    const between: number[] = [];
    for (let j = (found[k].nAt + 1) % n; j !== found[(k + 1) % 4].nAt; j = (j + 1) % n) if (!inPyrrole.has(macro[j])) between.push(macro[j]);
    if (between.length !== 1) return null;
    links.push(between[0]);
  }
  return { pyrroles: found.map(({ ring, index }) => ({ ring, index })), links };
}

/**
 * A tetrapyrrole's ring of sixteen laid as its square (`tetrapyrroleSquare`), or null where the ring is no tetrapyrrole. Where a
 * ring is fused on at a link (chlorophyll's ring E), that link is put between the lower right and the lower left pyrroles, at the
 * bottom; the whole is stood upright again once its piece is laid (`tetrapyrroleUpright`). `pos` gets the places; returns the
 * rings placed, by index in `rings`.
 */
export function tetrapyrroleLaid(mol: Molecule, macro: readonly number[], rings: readonly (readonly number[])[], pos: Map<number, Point>): number[] | null {
  const read = readTetrapyrrole(mol, macro, rings);
  if (!read) return null;
  const fused = read.links.findIndex((l) => rings.some((r) => r !== macro && r.includes(l)));
  const shift = fused >= 0 ? (fused + 2) % 4 : 0;
  const order = [0, 1, 2, 3].map((k) => (k + shift) % 4);
  const square = tetrapyrroleSquare(
    order.map((k) => read.pyrroles[k].ring),
    order.map((k) => read.links[k]),
  );
  for (const [a, p] of square) pos.set(a, p);
  return [rings.indexOf(macro), ...read.pyrroles.map((p) => p.index)];
}

/** The tetrapyrrole among some atoms (a piece's): its ring of sixteen and its four N, or null. */
export function tetrapyrroleIn(mol: Molecule, atoms: ReadonlySet<number>): { ring: number[]; ns: number[] } | null {
  for (const ring of mol.rings) {
    if (ring.length !== TETRAPYRROLE || !atoms.has(ring[0])) continue;
    const read = readTetrapyrrole(mol, ring, mol.rings);
    if (read) return { ring, ns: read.pyrroles.map((p) => p.ring[0]) };
  }
  return null;
}

/**
 * The metal bound to the N of a tetrapyrrole, and the ring's four N and four links, or null: a zinc porphyrin's Zn, however its bonds are drawn - plain,
 * lent (`->`), or some each way - and with two of the four N drawn bound or more, the rest being its donors all the same. Any other atom
 * bound to all four N (a silicon phthalocyanine's Si, a phosphorus porphyrin's P) is taken as one. None where the metal is bound to another
 * atom of the ring as well, or to the N of a second tetrapyrrole (two rings face to face on one cerium). Of several, the first by its place.
 */
export function metalOfTetrapyrrole(input: LayoutInput): { metal: number; ns: number[]; links: number[] } | null {
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  for (const [metal, { el }] of input.atoms.entries()) {
    const donors = near[metal].filter((a) => input.atoms[a].el === "N" && near[a].length === 3);
    const least = anyMetal.has(el) ? 2 : 4;
    if (donors.length < least) continue;
    // (the rings there are without it: with it, each pyrrole and the next make a ring of six with the metal, and no ring of sixteen is found)
    const mol = perceive({ atoms: input.atoms.map(({ el }) => ({ el })), bonds: input.bonds.filter(({ a, b }) => a !== metal && b !== metal).map(({ a, b, order }) => ({ a, b, order })) });
    const on = mol.rings.flatMap((ring) => {
      const read = ring.length === TETRAPYRROLE ? readTetrapyrrole(mol, ring, mol.rings) : null;
      if (!read) return [];
      const ns = read.pyrroles.map((p) => p.ring[0]);
      const own = new Set(read.pyrroles.flatMap((p) => p.ring).concat(read.links));
      return near[metal].some((a) => own.has(a)) ? [{ ns, links: read.links, only: near[metal].every((a) => !own.has(a) || ns.includes(a)) }] : [];
    });
    if (on.length === 1 && on[0].only && on[0].ns.filter((a) => donors.includes(a)).length >= least) return { metal, ns: on[0].ns, links: on[0].links };
  }
  return null;
}

/**
 * The turn (radians, counterclockwise) that stands a laid tetrapyrrole upright about the middle of its four N: its N on the
 * diagonals, and of the four ways that puts them, a ring fused on at a link at the bottom (and a little to the right, by the
 * lower right corner), else the rest of its piece's atoms outside rings as low as they go (heme's acids hang down), else the
 * least turn.
 */
export function tetrapyrroleUpright(mol: Molecule, piece: readonly number[], found: { ring: number[]; ns: number[] }, at: (a: number) => Point): number {
  const { ns } = found;
  const middle = nsMiddle(ns, at);
  const t0 = ownMath.atan2(at(ns[0]).y - middle.y, at(ns[0]).x - middle.x);
  const fusedOn = fusedOnAtoms(mol, found);
  const chains = piece.filter((a) => !mol.ringsOf[a].length && mol.el[a] !== "H");
  let best = 0;
  let bestScore = -Infinity;
  for (let k = 0; k < 4; k++) {
    const turn = ownMath.atan2(ownMath.sin(Math.PI / 4 + (k * Math.PI) / 2 - t0), ownMath.cos(Math.PI / 4 + (k * Math.PI) / 2 - t0));
    const [c, s] = [ownMath.cos(turn), ownMath.sin(turn)];
    const xOf = (a: number) => c * (at(a).x - middle.x) - s * (at(a).y - middle.y);
    const yOf = (a: number) => s * (at(a).x - middle.x) + c * (at(a).y - middle.y);
    const score = fusedOn.length
      ? fusedOn.reduce((sum, a) => sum - yOf(a) + 0.3 * xOf(a), 0)
      : chains.reduce((sum, a) => sum - yOf(a), 0) - 1e-3 * Math.abs(turn);
    if (score > bestScore + 1e-9) [bestScore, best] = [score, turn];
  }
  return best;
}

/** The atoms of the rings fused on a tetrapyrrole's macrocycle other than its pyrroles (chlorophyll's ring E), outside it. */
function fusedOnAtoms(mol: Molecule, found: { ring: number[]; ns: number[] }): number[] {
  const inRing = new Set(found.ring);
  const pyrrole = new Set(found.ns.flatMap((a) => mol.ringsOf[a].map((k) => mol.rings[k]).filter((r) => r.length === 5).flat()));
  return mol.rings
    .filter((r) => r !== found.ring && r.some((a) => inRing.has(a)) && !r.every((a) => pyrrole.has(a)))
    .flat()
    .filter((a) => !inRing.has(a));
}

/**
 * Whether a tetrapyrrole stood upright has the ring fused on it (chlorophyll's ring E) left of its middle - the frame set down the
 * other way round from the way it is drawn, ring E by the lower right corner, the pyrroles in turn clockwise from the upper left.
 */
export function tetrapyrroleMirrored(mol: Molecule, found: { ring: number[]; ns: number[] }, at: (a: number) => Point): boolean {
  const fusedOn = fusedOnAtoms(mol, found);
  if (!fusedOn.length) return false;
  return fusedOn.reduce((s, a) => s + at(a).x, 0) / fusedOn.length < nsMiddle(found.ns, at).x;
}

/** The middle of a tetrapyrrole's four N. */
export function nsMiddle(ns: readonly number[], at: (a: number) => Point): Point {
  return { x: ns.reduce((s, a) => s + at(a).x, 0) / ns.length, y: ns.reduce((s, a) => s + at(a).y, 0) / ns.length };
}
