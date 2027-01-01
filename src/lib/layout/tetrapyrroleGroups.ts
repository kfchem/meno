/**
 * What hangs from a tetrapyrrole's square, set so that it reads (docs/LAYOUT-2D.md, *Rings of rings*): a haem's two acids and its vinyls, a
 * uroporphyrin's eight acids. Each group can lie two ways, as laid and turned over in the bond that holds it; which, is chosen for all of
 * them together, by the drawing alone, an acid's C=O, or an amide's, at a group's end the upper of its two:
 *
 * - nothing near anything else, a label's H counted, an acid's OH with it;
 * - two alike either side of a link each other's mirror image, wherever that is as clear;
 * - then as far apart as they go.
 *
 * And then an acid whose OH is plainly less clear so has it above and its C=O below.
 */
import { sideAtoms, type Grown } from "./assemble";
import { dist, len, mirror, sub, type Point } from "./geometry";
import { hydrogenSpot } from "./names";
import { orderOf, type Molecule } from "./perceive";
import { placesRound, type Tetrapyrrole } from "./tetrapyrrole";
import * as ownMath from "../ownMath";

/** How near an atom of a group, or its label's H, may come to anything else before the drawing is the worse for it, in bond lengths: a letter's width and as much again of paper between two labels. */
const ROOM = 1.5;

/** Two ways whose nearness differs by less than this are as clear. */
const AS_CLEAR = 1e-3;

/** By how much less near anything an acid's OH has to lie above its C=O to be set there: less, one H about 1.3 bonds from an atom and not 1.5, is not seen. */
const CLEARER = 0.05;

/** How many ways of the groups together are tried at most; of more groups each only as it can be turned over, not as the one alike across a link lies. */
const WAYS = 65_536;

/** Two drawings of a group are one where no atom of them is further apart. */
const AS_ONE = 0.02;

/** By how much one place of an acid's two O is above the other to be the upper one. */
const UPPER = 0.1;

type Way = Map<number, Point>;
type Ends = { c: number; oxo: number; other: number };
type Group = { on: number; root: number; atoms: number[]; ends: Ends[]; said: string; ways: Way[] };

/** The groups on `found`'s square, laid in `pos`, each set the way it reads best. `long`: how many atoms on a group is a chain with a rule of its own, left as it lies. */
export function tetrapyrroleGroups(mol: Molecule, piece: readonly number[], found: Tetrapyrrole, pos: Grown, middle: Point, long: number): void {
  if (found.joined) return;
  const heavy = piece.filter((a) => mol.el[a] !== "H");
  const places = placesRound(mol, found);
  const groups: (Group | null)[] = places.map(({ atom, atoms, roots }) => {
    if (roots.length !== 1 || atoms.length < 2) return null;
    const [root] = roots;
    if (sideAtoms(mol, atom, root).some((a) => mol.ringsOf[a].length) || reach(mol, root, atom) >= long) return null;
    const laid: Way = new Map(atoms.map((a) => [a, pos.get(a)!]));
    const ends = atoms.flatMap((c) => endsOf(mol, c) ?? []);
    return { on: atom, root, atoms, ends, said: said(mol, root, atom), ways: [laid, over(laid, pos.get(atom)!, pos.get(root)!)].map((way) => upright(way, ends)) };
  });
  const moved = groups.filter((g) => g !== null);
  if (!moved.length) return;

  // (two alike either side of a link: each as the other lies as well, seen in the line through the link)
  const pairs: { p: Group; q: Group; like: Map<number, number>; seen: (at: Point) => Point }[] = [];
  for (let k = 0; k < 4; k++) {
    const [p, q] = [groups[3 * k + 1], groups[(3 * k + 3) % 12]];
    if (!p || !q || p.said !== q.said) continue;
    const link = pos.get(places[3 * k + 2].atom)!;
    pairs.push({ p, q, like: matched(mol, p.root, p.on, q.root, q.on), seen: (at) => mirror(at, middle, link) });
  }
  const across = ({ p, q, like, seen }: (typeof pairs)[number], way: Way): Way => upright(new Map(p.atoms.map((a) => [like.get(a)!, seen(way.get(a)!)])), q.ends);
  const own = new Map(moved.map((g) => [g, [...g.ways]]));
  for (const pair of pairs) {
    const back = { ...pair, p: pair.q, q: pair.p, like: new Map([...pair.like].map(([a, b]) => [b, a])) };
    for (const { p, q, as } of [{ p: pair.p, q: pair.q, as: pair }, { p: pair.q, q: pair.p, as: back }])
      for (const way of own.get(p)!) {
        const seen = across(as, way);
        if (!q.ways.some((w) => oneDrawing(w, seen))) q.ways.push(seen);
      }
  }
  if (moved.reduce((n, g) => n * g.ways.length, 1) > WAYS) for (const g of moved) g.ways = own.get(g)!;

  // how near each way of each group lies to what does not move, and to each way of each other one
  const roots = new Set(moved.map((g) => g.root));
  const free = new Set(moved.flatMap((g) => g.atoms.filter((a) => !roots.has(a))));
  const still = inkOf(mol, heavy.filter((a) => !free.has(a)), (a) => pos.get(a)!);
  // (an acid's OH with its H, its C=O up: without it a way was taken as clear in which one of a uroporphyrin's OH had no room but above)
  const ink = moved.map((g) => g.ways.map((way) => inkOf(mol, g.atoms.filter((a) => a !== g.root), (a) => way.get(a)!)));
  const alone = ink.map((ways) => ways.map((way) => nearness(way, still)));
  const both = ink.map((ways, i) => ink.map((others, j) => (j < i ? ways.map((way) => others.map((other) => nearness(way, other))) : [])));
  const unlike = pairs.map((pair) => ({ i: moved.indexOf(pair.p), j: moved.indexOf(pair.q), as: pair.p.ways.map((way) => pair.q.ways.map((w) => !oneDrawing(w, across(pair, way)))) }));

  let best: { chosen: number[]; near: number; uneven: number; spread: number } | null = null;
  const chosen = moved.map(() => 0);
  const tryAll = (i: number, near: number, spread: number) => {
    if (best && near > best.near + AS_CLEAR) return;
    if (i === moved.length) {
      const uneven = unlike.filter((u) => u.as[chosen[u.i]][chosen[u.j]]).length;
      const better = !best || near < best.near - AS_CLEAR || uneven < best.uneven || (uneven === best.uneven && spread < best.spread - 1e-9);
      if (better) best = { chosen: [...chosen], near: Math.min(near, best?.near ?? near), uneven, spread };
      return;
    }
    for (let k = 0; k < moved[i].ways.length; k++) {
      chosen[i] = k;
      const met = [alone[i][k], ...chosen.slice(0, i).map((c, j) => both[i][j][k][c])];
      tryAll(i + 1, met.reduce((s, m) => s + m.near, near), met.reduce((s, m) => s + m.spread, spread));
    }
  };
  tryAll(0, 0, 0);
  moved.forEach((g, i) => {
    for (const [a, p] of g.ways[best!.chosen[i]]) pos.set(a, p);
  });

  // an acid's two O the other way round where its OH is clearer so
  for (const { c, oxo, other } of moved.flatMap((g) => g.ends)) {
    const rest = inkOf(mol, heavy.filter((a) => a !== c && !mol.neighbours[c].includes(a)), (a) => pos.get(a)!);
    const near = () => nearness(inkOf(mol, [oxo, other], (a) => pos.get(a)!), rest).near;
    const swap = () => {
      const [p, q] = [pos.get(oxo)!, pos.get(other)!];
      pos.set(oxo, q).set(other, p);
    };
    const up = near();
    swap();
    if (up <= near() + CLEARER) swap();
  }
}

/** A way of a group with the C=O of each of its `ends` the upper of the two. */
function upright(way: Way, ends: readonly Ends[]): Way {
  const set = new Map(way);
  for (const { oxo, other } of ends) {
    const [p, q] = [way.get(oxo)!, way.get(other)!];
    if (p.y < q.y - UPPER) set.set(oxo, q).set(other, p);
  }
  return set;
}

/** A group turned over in the bond that holds it. */
const over = (way: Way, on: Point, root: Point): Way => new Map([...way].map(([a, p]) => [a, mirror(p, on, root)]));

const oneDrawing = (p: Way, q: Way): boolean => [...p].every(([a, at]) => dist(at, q.get(a)!) < AS_ONE);

/** The most bonds along a group from its first atom. */
const reach = (mol: Molecule, a: number, from: number): number => 1 + Math.max(0, ...mol.neighbours[a].filter((b) => b !== from && mol.el[b] !== "H").map((b) => reach(mol, b, a)));

/** A group with no ring as a text, from its atom `a` on: its atoms and bonds, the same for two alike. */
function said(mol: Molecule, a: number, from: number): string {
  const on = mol.neighbours[a].filter((b) => b !== from).map((b) => said(mol, b, a)).sort();
  return `${orderOf(mol, a, from)}${mol.el[a]}${mol.hs[a]},${mol.charge[a]}(${on.join("")})`;
}

/** Which atom of one group each atom of another alike is, from their first atoms on. */
function matched(mol: Molecule, a: number, from: number, b: number, other: number): Map<number, number> {
  const next = (x: number, y: number) => mol.neighbours[x].filter((v) => v !== y).sort((p, q) => (said(mol, p, x) < said(mol, q, x) ? -1 : said(mol, p, x) > said(mol, q, x) ? 1 : 0));
  const theirs = next(b, other);
  return new Map([[a, b] as const, ...next(a, from).flatMap((v, i) => [...matched(mol, v, a, theirs[i], b)])]);
}

/** The two ends of a carbon that is an acid's or an amide's: the O of its C=O, and its OH, O- or NH2. Null for any other. */
function endsOf(mol: Molecule, c: number): Ends | null {
  if (mol.el[c] !== "C" || mol.neighbours[c].length !== 3) return null;
  const ends = mol.neighbours[c].filter((v) => mol.neighbours[v].length === 1);
  const oxo = ends.find((v) => mol.el[v] === "O" && orderOf(mol, c, v) === 2);
  const other = ends.find((v) => v !== oxo && ["O", "N"].includes(mol.el[v]) && orderOf(mol, c, v) === 1);
  return oxo == null || other == null ? null : { c, oxo, other };
}

/** What is drawn at some atoms: each atom's place, and beside a label with an H, its H's. */
function inkOf(mol: Molecule, atoms: readonly number[], at: (a: number) => Point): { at: Point; h: boolean }[] {
  return atoms.flatMap((a) => {
    const p = at(a);
    if (mol.el[a] === "C" || !mol.hs[a] || mol.neighbours[a].length !== 1) return [{ at: p, h: false }];
    const on = mol.neighbours[a][0];
    const way = sub(at(on), p);
    const l = len(way);
    const h = hydrogenSpot([{ x: way.x / l, y: way.y / l }]);
    return [{ at: p, h: false }, { at: { x: p.x + h.x, y: p.y + h.y }, h: true }];
  });
}

/** How near two parts of a drawing lie: by how much nearer than `ROOM`, squared and summed; and how far from spread out, over their atoms. */
function nearness(p: readonly { at: Point; h: boolean }[], q: readonly { at: Point; h: boolean }[]): { near: number; spread: number } {
  let [near, spread] = [0, 0];
  for (const a of p)
    for (const b of q) {
      const d = dist(a.at, b.at);
      if (d < ROOM) near += ownMath.sq(ROOM - d);
      if (!a.h && !b.h) spread += 1 / Math.max(d * d, 0.01);
    }
  return { near, spread };
}
