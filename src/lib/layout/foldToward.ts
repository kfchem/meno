/**
 * A drawing folded toward a shape (docs/LAYOUT-2D.md, *A drawing folded toward a shape*): the drawing `layout2D` made of a structure,
 * brought nearer to a width by a height - square, wide, tall - for one Clean-up. A fold turns what lies beyond a single bond over that
 * bond, as IUPAC turns a portion of a structure to make it fit (Brecher 2008, GR-0.6): a chain bends there, a ring system or a branch
 * hangs the other way; and the whole may be turned a quarter. Nothing else is touched: no bond's length, no ring's shape, no angle at
 * an atom, no double bond, no configuration - a centre turned over with its side has its wedge and hashes exchanged - and no ring
 * system drawn in perspective, nor a metal's surroundings, is turned over. The fewest folds that bring it there are taken, and none
 * that puts anything on anything the drawing as it came has not.
 */
import { canonicalRanks, reordered, restored, walkOrder } from "./canonical";
import { measureLaidOut, withLabelsRead, type Layout2D } from "./engine";
import type { Point } from "./geometry";
import { hydrogenRunsInto, hydrogensMeet, hydrogenWritten, pointToSegment, SCORE_WEIGHTS, type LayoutMetrics } from "./metrics";
import { hydrogenSpot, isName, nameBox } from "./names";
import { isMetal, key, orderOf, perceive, type LayoutInput, type Molecule } from "./perceive";
import { readStereo, sameConfiguration } from "./drawn";
import { drawnOf, turnedDoubleBonds } from "./readBack";
import { backbone, residueRuns } from "../chem/perception/residues";
import * as ownMath from "../ownMath";

/**
 * The shape asked for, a width by a height - a ratio only, no size - and, where the way round is asked for besides, that: the whole
 * turned by `turn` (radians, anticlockwise), or until the bond between two atoms lies level or upright. With a way round asked for the
 * whole is not turned to fit.
 */
export type ShapeAsked = { w: number; h: number; way?: { turn: number } | { bond: readonly [number, number]; lies: "level" | "upright" } };

/** How much nearer the shape, as the logarithm of the outline's ratio over the shape's, a drawing must come by folds to be taken: a fifth. */
const NEARER = 0.2;
/** And by a turn of the whole alone: half as near again - a ring turned a quarter is a little wider, and is no wide drawing. */
const NEARER_TURNED = 0.4;
/** An outline this near the shape asked for has it, where no fold comes nearer by a step: 1.4 times too wide or too high. */
const THERE = 0.35;
/** And this near, nothing is folded. */
const AT_IT = 0.2;
/** What a fold costs, against the outline's: the fewest that bring a drawing to its shape. */
const FOLD = 0.25;
/** What a fold costs besides at a bond between two double bonds: drawn trans where nothing asks for more. */
const CONJUGATED = 0.05;
/** What a ring system of two rings or more seen from its other face costs. */
const OVER = 0.1;
/** What chains running neither level nor upright cost, all of them so. */
const ASKEW = 0.6;
/** What turning the whole costs. */
const TURNED = 0.2;
/** What a peptide costs whose first residues do not run from left to right, the more the longer it is from 48 residues on; or whose C end lies above its N end: a sequence folded reads as lines of text do. */
const BACKWARD = 0.4;
const UPWARD = 0.15;
/** And what it costs with its N end away from the top left of its backbone, all the way across or all the way down: a bond or two away, nothing. */
const AWAY = 0.4;
const AT_CORNER = 1.5;
/** What two atoms too near each other cost while the search goes on: none such is ever taken. */
const NEAR = 0.6;
/** Two atoms nearer than a bond is long (squared) nearly touch: counted in one number with the pairs too near each other, each as `TIGHT` more. */
const TOUCHING = 1 - 1e-6;
const TIGHT = 100_000;
/** How many drawings are folded on at a time, and at most how many folds are made. */
const BEAM = 40;
const MOST_FOLDS = 24;
/** How many rounds of folds are made with none better before the search ends. */
const PATIENCE = 4;
/** How far the search goes at most, in atoms looked at against atoms: so many for each atom, and so many in all. Counted, never timed, so that it ends the same everywhere. */
const WORK = 200_000;
const WORK_MOST = 60e6;
/** How many of the best drawings are measured as finished drawings. */
const MEASURED = 24;
/** And, looked for a second time, how many of them without a fault are chosen among: the time a second search takes is saved here. */
const CHOSEN_AMONG = 6;

/** The natural logarithm, by plain arithmetic: the same in every engine. */
function ln(v: number): number {
  let x = v;
  let k = 0;
  while (x > 1.5) {
    x /= 2;
    k++;
  }
  while (x < 0.75) {
    x *= 2;
    k--;
  }
  const t = (x - 1) / (x + 1);
  const s = t * t;
  return 2 * t * (1 + s * (1 / 3 + s * (1 / 5 + s * (1 / 7 + s * (1 / 9 + s * (1 / 11 + s / 13)))))) + k * 0.6931471805599453;
}

/** A single bond a drawing folds at: its end that stays (`a`), its end that is turned over (`b`), all that is turned over with it - which ring systems of two rings or more among it -, all that is not, and what a fold there costs. */
type Fold = { a: number; b: number; side: Int32Array; rest: Int32Array; cost: number; systems: readonly number[] };

/** How a drawing is turned over or round as a whole, once turned to fit: left to right, top to bottom, or both, which is half a turn. */
type Flip = { x: 1 | -1; y: 1 | -1 };
const AS_IS: Flip = { x: 1, y: 1 };
const FLIPS: readonly Flip[] = [AS_IS, { x: -1, y: -1 }, { x: 1, y: -1 }, { x: -1, y: 1 }];

/** A drawing on the way: where each atom is, which folds are made, how many pairs of atoms are too near each other, what it costs, and how the whole is turned to fit and turned over. */
type State = { x: Float64Array; y: Float64Array; made: Uint8Array; folds: number; bends: number; near: number; cost: number; turn: number; flip: Flip; seen: string };

/**
 * `laid`, the drawing `layout2D` made of `input`, folded toward the shape `asked`: that drawing itself where it has the shape already;
 * null where neither a fold nor a turn comes nearer. The same for every order of the atoms.
 */
export function foldedToward(input: LayoutInput, laid: Layout2D, asked: ShapeAsked): Layout2D | null {
  const n = input.atoms.length;
  const to = walkOrder(input, canonicalRanks(input));
  const back = new Array<number>(n);
  to.forEach((t, o) => (back[t] = o));
  const way = asked.way && "bond" in asked.way ? { ...asked.way, bond: [to[asked.way.bond[0]], to[asked.way.bond[1]]] as const } : asked.way;
  const own = reordered(input, to);
  const folded = inOwnOrder(own, restored(laid, back), { ...asked, ...(way ? { way } : {}) });
  return folded && restored(folded, to);
}

/**
 * The atoms of a drawing that stay as they lie however it is folded: its largest ring system, or, of a chain, the first three from its
 * end further left. What a way round is told by where a shape is asked for besides: the same before and after.
 */
export function stayingPart(input: LayoutInput, laid: Layout2D): number[] {
  const to = walkOrder(input, canonicalRanks(input));
  const back = new Array<number>(to.length);
  to.forEach((t, o) => (back[t] = o));
  const own = restored(laid, back);
  return stays(perceive(reordered(input, to)), own.x, own.y).map((a) => back[a]);
}

/**
 * Whether a drawing shows part of its structure in perspective - a cage, a chair -, which is never turned: not a flat drawing whose depths say
 * only which of two crossing bonds passes in front (bridgeInside, cageFlat), a layer each side of the rest.
 */
export function inSpace(laid: Layout2D): boolean {
  const layer = (z: number | null) => z == null || Math.abs(z) < 1e-6 || Math.abs(Math.abs(z) - 1) < 1e-6;
  return laid.solid.some((s) => s) || !!laid.marked?.some((m) => m) || !laid.depth.every(layer);
}

/** An outline, never thinner than a bond is long: a chain of two atoms has a height. */
const thick = (o: { w: number; h: number }) => ({ w: Math.max(o.w, 1), h: Math.max(o.h, 1) });

/** How far an outline is from the shape asked for: the logarithm of how many times too wide, or too high, it is. */
const offBy = (o: { w: number; h: number }, asked: ShapeAsked) => Math.abs(ln((o.w * asked.h) / (o.h * asked.w)));

/** The outline of atoms where they lie. */
const outlineOf = (at: readonly Point[]) => {
  const [xs, ys] = [at.map((p) => p.x), at.map((p) => p.y)];
  return thick({ w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
};

/**
 * Whether a drawing (`now`, in bonds) came no nearer the shape asked for than it was (`was`) and is not that shape to look at: neither
 * about it, nor, asked wide or high, so far that way already - gramicidin S, a third wider than high, asked square, and asked wide. Not
 * benzene asked square, nor tetracene, longer still, asked wide.
 */
export function shapeMissed(was: readonly Point[], now: readonly Point[], asked: ShapeAsked): boolean {
  const o = outlineOf(now);
  const off = offBy(o, asked);
  if (off <= AT_IT || off < offBy(outlineOf(was), asked) - 1e-6) return false;
  const way = Math.sign(asked.w - asked.h);
  const beyond = ln((o.w * asked.h) / (o.h * asked.w)) * way > 0;
  return !(ln(o.w / o.h) * way > AT_IT && (off <= THERE || beyond));
}

/** Whether atoms set anew (`now`, in bonds) have lost the shape asked for that they had, or were nearer to (`was`): *Reaction*, *Alike across the arrow*, with *Shape*. */
export function shapeLost(was: readonly Point[], now: readonly Point[], asked: ShapeAsked): boolean {
  const off = (at: readonly Point[]) => offBy(outlineOf(at), asked);
  return off(now) > Math.max(THERE, off(was) + NEARER);
}

function inOwnOrder(input: LayoutInput, laid: Layout2D, asked: ShapeAsked): Layout2D | null {
  const n = input.atoms.length;
  const mol = perceive(input);
  // (the H's drawn as atoms, each a point of its own beside the atoms, going where its centre goes)
  const m = n + laid.hydrogens.length;
  // (and, for the search alone, the H's a label in a chain carries over or under it, each a point too)
  const lettered = letteredHydrogens(mol, laid);
  const beside = [...laid.hydrogens, ...lettered];
  const x = Float64Array.from([...laid.x, ...beside.map((h) => h.at.x)]);
  const y = Float64Array.from([...laid.y, ...beside.map((h) => h.at.y)]);
  const inDepth = (a: number) => laid.depth[a] != null || laid.solid[a] || !!laid.marked?.[a];
  const faceOn = new Set(mol.eta.flatMap((e) => e.atoms));
  const kept = input.atoms.map((atom, a) => isMetal(atom.el) || faceOn.has(a) || !!atom.pi);
  for (const [a, b] of [...laid.bold, ...laid.toward, ...laid.dashed]) kept[a] = kept[b] = true;
  // (turned over by nothing: what is seen from one side, and what lies in front or behind - a flat drawing with one bond in front of another,
  //  which may still be turned in its plane, as nothing else of these is)
  const held = kept.map((k, a) => k || inDepth(a));
  const stands = inSpace(laid) || kept.some((k) => k);
  const search = searchOf(mol, beside.map((h) => h.on), m, x, y, held, stands, asked);
  const plain = search.start;
  const r0 = search.shapeOf(plain);
  if (r0.off <= AT_IT && !asked.way) return laid;
  let found = search.run();
  const before = measureLaidOut(input, laid);
  const faults = (k: LayoutMetrics) => [k.overlaps, k.crossings, k.wrongDoubles, k.clashes, k.misshapenRings, k.hydrogensInTheWay, k.crowdedLabels];
  const most = faults(before);
  // (and no two atoms nearer each other than a bond is long, or than the nearest two were)
  const room = Math.min(1, nearest(mol, laid));
  /**
   * The best of `found`, the least cost first, that has no fault more than the drawing had and reads as it does. `clearOnly`: none finished and
   * measured that has a label's H in the way as it lies, which costs little to see and a finished drawing much.
   */
  const bestOf = (found: readonly State[], clearOnly: boolean) => {
    const drawn: { s: State; out: Layout2D; cost: number }[] = [];
    let measured = 0;
    for (const s of found) {
      const off = search.shapeOf(s).off;
      if (search.moved(s) ? r0.off - off < (s.folds ? NEARER : NEARER_TURNED) : r0.off > THERE) continue;
      if (measured++ >= MEASURED) break;
      if (drawn.length && (s.cost > drawn[0].cost + 0.15 || (!clearOnly && drawn.length >= CHOSEN_AMONG))) break;
      if (clearOnly && search.inTheWay(s, s.turn, s.flip) > Math.max(search.inWay0, before.hydrogensInTheWay)) continue;
      const out = withLabelsRead(input, drawnAs(mol, laid, s, search.folds, m));
      const now = measureLaidOut(input, out);
      if (faults(now).some((c, k) => c > most[k] + 1e-9) || nearest(mol, out) < room - 1e-6) continue;
      const reads = SCORE_WEIGHTS.readingOrder * now.readingOrder + SCORE_WEIGHTS.ringOrder * now.ringOrder + SCORE_WEIGHTS.face * now.face;
      drawn.push({ s, out, cost: s.cost + 0.03 * reads });
    }
    drawn.sort((p, q) => Math.round(p.cost * 1e6) - Math.round(q.cost * 1e6));
    return drawn.find((d) => readsAs(input, laid, d.out));
  };
  let best = bestOf(found, true);
  const again = !best && r0.off > THERE;
  if (again) {
    // (the best may all have one H of a label in the way, which a further fold clears: looked for once more with that weighed too)
    found = search.run(true);
    best = bestOf(found, false);
  }
  // (one that lies the way asked already - wide, asked wide, whether less so or more -, by more than an outline taken for square: as it is)
  const lies = ln(r0.w / r0.h) * Math.sign(asked.w - asked.h) > AT_IT;
  if (!best) return r0.off <= THERE || lies ? drawnAs(mol, laid, plain, search.folds, m) : null;
  // (a fatty acid as oleic acid, folded back on itself with its carboxyl under its tail: turned over whole, read from the carboxyl first, and of its C=O
  //  and its other O either way about the one with the C=O up)
  const under = asked.way ? null : carboxylUnder(mol, best.out);
  if (under) {
    const over: State = { ...best.s, flip: { x: 1, y: -1 } };
    const up = [over, ...search.foldedAt(over, under.bond)].flatMap((s) => bestOf([s], !again)?.out ?? []);
    if (up.length) return up.reduce((p, q) => (q.y[under.oxo] > p.y[under.oxo] + 1e-6 ? q : p));
  }
  if (search.readsAsText(best.s)) return best.out;
  // (a peptide's that does not read as lines of text do: the best that does and has the shape, or is as near it, of all of them turned over or
  //  round; or else what comes nearest to that)
  const turned = search.turnedToRead(found);
  const near = Math.max(THERE, search.shapeOf(best.s).off);
  return (bestOf(turned.filter((s) => search.moved(s) && search.readsAsText(s) && search.shapeOf(s).off <= near), !again) ?? bestOf(turned, !again) ?? best).out;
}

/**
 * Whether a drawing is that of a fatty acid with one double bond or two in its chain, or of its methyl ester, and nothing besides, folded
 * back on itself - both ends of the chain on one side of its middle - with the carboxyl under the tail: docs/LAYOUT-2D.md, *A chain folded
 * back on itself*. Oleic acid lies level but for the step at its double bond, its tail the lower, and folds so from there. One whose ends
 * lie side by side, an upright U, has neither under the other. Not a saturated acid's, which lies as its folds leave it. Given as the bond
 * from the carboxyl's carbon to the chain and the O of its C=O; null where it is not so.
 */
function carboxylUnder(mol: Molecule, out: Layout2D): { bond: readonly [number, number]; oxo: number } | null {
  const [acid, ...more] = [...mol.acyls.values()];
  if (!acid?.chain || more.length || (acid.kind !== "acid" && acid.kind !== "ester") || acid.form !== "O") return null;
  const { chain } = acid;
  // (the acid's two O, and a methyl ester's CH3)
  if (mol.el.filter((el) => el !== "H").length !== chain.length + (acid.kind === "ester" ? 3 : 2)) return null;
  const doubles = chain.slice(1).filter((a, i) => orderOf(mol, chain[i], a) === 2).length;
  if (doubles < 1 || doubles > 2) return null;
  const [head, tail] = [chain[0], chain[chain.length - 1]];
  const xs = chain.map((i) => out.x[i]);
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  return (out.x[head] - middle) * (out.x[tail] - middle) > 0 && out.y[head] < out.y[tail] - 1 ? { bond: [head, chain[1]], oxo: acid.double } : null;
}

/** The drawing `s` made of `laid`: each atom and drawn H where it is, a centre turned over an odd number of times with its wedges and hashes exchanged, the whole turned, and turned over. */
function drawnAs(mol: Molecule, laid: Layout2D, s: State, folds: readonly Fold[], m: number): Layout2D {
  const over = new Uint8Array(m).fill(s.flip.x === s.flip.y ? 0 : 1);
  folds.forEach((f, k) => {
    if (s.made[k]) for (const i of f.side) if (i < m) over[i] ^= 1;
  });
  const [c, d] = [ownMath.cos(s.turn), ownMath.sin(s.turn)];
  const at = (i: number): Point => (s.turn === 0 ? { x: s.flip.x * s.x[i], y: s.flip.y * s.y[i] } : { x: s.flip.x * (s.x[i] * c - s.y[i] * d), y: s.flip.y * (s.x[i] * d + s.y[i] * c) });
  const all = Array.from({ length: m }, (_, i) => at(i));
  // (a label's side found for the drawing as it was is found again; a chair's groups keep theirs, turned over with nothing)
  const { reads, ...rest } = laid;
  const chairs = reads?.map((r, i) => (r && !over[i] && s.turn === 0 && mol.neighbours[i].some((j) => laid.solid[j]) ? r : undefined));
  return {
    ...rest,
    x: all.slice(0, mol.n).map((p) => p.x),
    y: all.slice(0, mol.n).map((p) => p.y),
    wedges: laid.wedges.map((w) => (over[w.from] ? { ...w, stereo: w.stereo === "up" ? "down" : "up" } : { ...w })),
    hydrogens: laid.hydrogens.map((h, k) => ({ on: h.on, at: all[mol.n + k] })),
    ...(chairs?.some((r) => r) ? { reads: chairs } : {}),
  };
}

/** Whether `out` reads as `laid` does (readBack): the same centres shown, each in the same configuration, and no double bond turned that was not. */
function readsAs(input: LayoutInput, laid: Layout2D, out: Layout2D): boolean {
  if (turnedDoubleBonds(input, out).length > turnedDoubleBonds(input, laid).length) return false;
  const [was, is] = [laid, out].map((d) => {
    const { atoms, bonds } = drawnOf(input, d);
    return readStereo(atoms, bonds).tetra;
  });
  return was.size === is.size && [...was].every(([c, t]) => is.has(c) && sameConfiguration(t, is.get(c)!));
}

/** How near the nearest two atoms of a drawing are that no bond joins. */
function nearest(mol: Molecule, d: Layout2D): number {
  let least = Infinity;
  for (let a = 0; a < mol.n; a++) for (let b = a + 1; b < mol.n; b++) if (!mol.bondIndex.has(key(a, b))) least = Math.min(least, ownMath.sq(d.x[a] - d.x[b]) + ownMath.sq(d.y[a] - d.y[b]));
  return Math.sqrt(least);
}

/** Where the H of each label in a chain or a ring is written - an amide's N, a pyrrole's: over or under it, away from its bonds. */
function letteredHydrogens(mol: Molecule, laid: Layout2D): { on: number; at: Point }[] {
  return mol.el.flatMap((el, a) => {
    const of = mol.neighbours[a];
    if (el === "C" || !mol.hs[a] || of.length < 2) return [];
    const [dx, dy] = of.reduce(([p, q], b) => [p + laid.x[b] - laid.x[a], q + laid.y[b] - laid.y[a]], [0, 0]);
    const d = ownMath.hypot(dx, dy);
    return d < 0.1 ? [] : [{ on: a, at: { x: laid.x[a] - (0.6 * dx) / d, y: laid.y[a] - (0.6 * dy) / d } }];
  });
}

/** The atoms reached from `b` not through `a`. */
function beyond(mol: Molecule, a: number, b: number): number[] {
  const seen = new Set([b]);
  const todo = [b];
  while (todo.length) {
    const v = todo.pop()!;
    for (const w of mol.neighbours[v]) {
      if ((v === b && w === a) || seen.has(w)) continue;
      seen.add(w);
      todo.push(w);
    }
  }
  return [...seen].sort((p, q) => p - q);
}

/** Whether a bond is an acid's own: an ester's O or an amide's N with its carbonyl carbon, or the like - which is drawn trans, and never folded. */
function acylBond(mol: Molecule, a: number, b: number): boolean {
  const carbonyl = (c: number, h: number) =>
    mol.el[c] === "C" &&
    (mol.el[h] === "O" || mol.el[h] === "S" || mol.el[h] === "N") &&
    mol.neighbours[c].some((o) => o !== h && (mol.el[o] === "O" || mol.el[o] === "S" || mol.el[o] === "N") && mol.bonds[mol.bondIndex.get(key(c, o))!].order === 2);
  return carbonyl(a, b) || carbonyl(b, a);
}

function searchOf(mol: Molecule, on: readonly number[], drawn: number, x0: Float64Array, y0: Float64Array, held: readonly boolean[], stands: boolean, asked: ShapeAsked) {
  const { n } = mol;
  const m = x0.length;
  // the part that stays as it lies: what is held, else the largest ring system, else the end of the longest chain further left
  const heldAt = held.findIndex((h) => h);
  const anchor = heldAt >= 0 ? heldAt : stays(mol, x0, y0)[0];
  const double = (a: number, but: number) => mol.neighbours[a].some((o) => o !== but && mol.bonds[mol.bondIndex.get(key(a, o))!].order > 1);
  const axes = new Set((mol.input.axes ?? []).map((t) => key(t.atoms[0], t.atoms[1])));
  const systems = mol.systems.filter((s) => s.rings.length > 1).map((s) => s.atoms[0]);
  const folds: Fold[] = [];
  for (const { a: p, b: q, order } of mol.bonds) {
    if (order !== 1 || mol.ringBonds.has(key(p, q)) || axes.has(key(p, q))) continue;
    if (mol.neighbours[p].length < 2 || mol.neighbours[q].length < 2 || acylBond(mol, p, q)) continue;
    if (isMetal(mol.el[p]) || isMetal(mol.el[q])) continue;
    const far = beyond(mol, p, q);
    const [a, b, side] = far.includes(anchor) ? [q, p, beyond(mol, q, p)] : [p, q, far];
    if (side.some((i) => held[i])) continue;
    const inside = new Set(side);
    on.forEach((a, k) => inside.has(a) && inside.add(n + k));
    const rest: number[] = [];
    for (let i = 0; i < m; i++) if (!inside.has(i)) rest.push(i);
    folds.push({ a, b, side: Int32Array.from([...inside].sort((s, t) => s - t)), rest: Int32Array.from(rest), cost: FOLD + (double(p, q) && double(q, p) ? CONJUGATED : 0), systems: systems.flatMap((s, i) => (inside.has(s) ? [i] : [])) });
  }
  // how near another atom may come to each: a vertex, a label, a label with its H, a name
  const reach = new Float64Array(m);
  const labels: { i: number; right: readonly [number, number]; left: readonly [number, number] }[] = [];
  for (let i = 0; i < m; i++) {
    const bare = i < n && mol.el[i] === "C" && !mol.charge[i];
    reach[i] = i >= n ? 0.5 : bare ? 0.68 : isName(mol.el[i]) ? 0.6 + 0.22 * mol.el[i].length : mol.hs[i] && mol.neighbours[i].length < 2 ? 0.85 : 0.72;
    if (bare || i >= n || mol.el[i] === "*") continue;
    // (how far its words reach to the left and to the right of it, written to the right and to the left)
    const more = mol.hs[i] && mol.neighbours[i].length < 2 ? (mol.hs[i] > 1 ? 1 : 0.7) : 0.25;
    const words = (left: boolean) => {
      const box = nameBox(mol.el[i], left);
      return [-box.x0, box.x1] as const;
    };
    labels.push(isName(mol.el[i]) ? { i, right: words(false), left: words(true) } : { i, right: [0.25, more], left: [more, 0.25] });
  }
  // (an H drawn or lettered is no vertex: near, never touching)
  const tooNearBy = (i: number, j: number, d2: number) => (i < n && j < n && d2 < TOUCHING ? 1 + TIGHT : d2 < 0.8 ? 2 : 1);
  const near = (s: { x: Float64Array; y: Float64Array }, f: Fold) => {
    let c = 0;
    for (const i of f.side) {
      if (i === f.b) continue;
      const [xi, yi, ri] = [s.x[i], s.y[i], reach[i]];
      for (const j of f.rest) {
        if (j === f.a) continue;
        const dx = s.x[j] - xi;
        const dy = s.y[j] - yi;
        const r = ri + reach[j];
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r) c += tooNearBy(i, j, d2);
      }
    }
    return c;
  };
  // (the pairs too near each other as the drawing came, three bonds or more apart: no more than those are ever taken)
  const apart = pairsApart(mol, on);
  let near0 = 0;
  for (let i = 0; i < m; i++) {
    for (let j = i + 1; j < m; j++) {
      const d2 = ownMath.sq(x0[i] - x0[j]) + ownMath.sq(y0[i] - y0[j]);
      if (d2 < ownMath.sq(reach[i] + reach[j]) && apart(i, j)) near0 += tooNearBy(i, j, d2);
    }
  }
  /** How many pairs more than the drawing came with are too near each other, one that nearly touches counted twice. */
  const tooNear = (c: number) => {
    const [tight, tight0] = [Math.floor(c / TIGHT), Math.floor(near0 / TIGHT)];
    return Math.max(0, c - tight * TIGHT - (near0 - tight0 * TIGHT)) + Math.max(0, tight - tight0);
  };
  const lettered = mol.el.flatMap((el, a) => (el !== "C" && mol.hs[a] && mol.neighbours[a].length ? [a] : []));
  // (the atoms, then the H's drawn as atoms - `drawn` of them all, before the H's lettered -, and what joins them)
  const joined = [...mol.bonds.map(({ a, b }) => [a, b] as const), ...on.slice(0, drawn - n).map((a, k) => [a, n + k] as const)];
  /**
   * How many labels' H's run into another label, its H, a vertex or a bond, the whole turned as it is to lie, and turned over: a label stays upright, so that a
   * quarter turn sets side by side two that stood one over the other (as metrics `hydrogensInTheWay` counts them in the finished drawing).
   */
  const inTheWay = (s: { x: Float64Array; y: Float64Array }, turn: number, flip: Flip = AS_IS) => {
    const [c, d] = turn === 0 ? [1, 0] : turn === -Math.PI / 2 ? [0, -1] : [ownMath.cos(turn), ownMath.sin(turn)];
    const x = Float64Array.from({ length: drawn }, (_, i) => flip.x * (s.x[i] * c - s.y[i] * d));
    const y = Float64Array.from({ length: drawn }, (_, i) => flip.y * (s.x[i] * d + s.y[i] * c));
    const spots = lettered.map((a) => {
      const ways = mol.neighbours[a].map((b) => {
        const l = ownMath.hypot(x[b] - x[a], y[b] - y[a]) || 1;
        return { x: (x[b] - x[a]) / l, y: (y[b] - y[a]) / l };
      });
      const w = hydrogenWritten(hydrogenSpot(ways), mol.hs[a]);
      return { a, x: x[a] + w.x, y: y[a] + w.y, count: w.count };
    });
    return spots.filter((h, i) => {
      for (let b = 0; b < drawn; b++) {
        if (b !== h.a && hydrogenRunsInto({ x: x[b] - h.x, y: y[b] - h.y }, b >= n || mol.el[b] !== "C" || !!mol.charge[b], h.count)) return true;
      }
      if (spots.some((o, j) => j > i && hydrogensMeet(h, o))) return true;
      return joined.some(([p, q]) => {
        // (far off: most are)
        if (p === h.a || q === h.a || Math.abs(x[p] - h.x) > 1.4 || Math.abs(y[p] - h.y) > 1.4) return false;
        return pointToSegment(h.x, h.y, x[p], y[p], x[q], y[q]) < 0.3;
      });
    }).length;
  };
  // the stretches of four bonds in no ring: straight, each says which way its chain runs
  const four: [number, number][] = [];
  const open = (a: number, b: number) => !mol.ringBonds.has(key(a, b));
  for (let a = 0; a < n; a++) {
    const walk = (v: number, from: number, left: number) => {
      for (const w of mol.neighbours[v]) {
        if (w === from || !open(v, w)) continue;
        if (left === 1) {
          if (w > a) four.push([a, w]);
        } else walk(w, v, left - 1);
      }
    };
    walk(a, -1, 4);
  }
  /** How many chains run straight and neither level nor upright, once turned by an angle whose cosine and sine are `c` and `d`. */
  const askew = (s: { x: Float64Array; y: Float64Array }, c: number, d: number) => {
    let sum = 0;
    for (const [a, b] of four) {
      const dx = s.x[b] - s.x[a];
      const dy = s.y[b] - s.y[a];
      const l2 = dx * dx + dy * dy;
      if (l2 < 11) continue;
      const [u, v] = [dx * c - dy * d, dx * d + dy * c];
      const t = (2 * u * v) / l2;
      sum += t * t;
    }
    return sum;
  };
  const ratio = asked.w / asked.h;
  // the ways round the whole may lie: as it came; a quarter turn on, read from the top down; or the one asked for
  // (none is turned to fit that `stands`: a chair, a cage seen in space, a metal's surroundings)
  const turns = (s: { x: Float64Array; y: Float64Array }): number[] => {
    if (!asked.way) return stands ? [0] : [0, -Math.PI / 2];
    if ("turn" in asked.way) return [asked.way.turn];
    const [p, q] = asked.way.bond;
    const now = ownMath.atan2(s.y[q] - s.y[p], s.x[q] - s.x[p]);
    let t = (asked.way.lies === "level" ? 0 : Math.PI / 2) - now;
    t -= Math.PI * Math.round(t / Math.PI);
    return [t <= -Math.PI / 2 + 1e-12 ? t + Math.PI : t];
  };
  /** The width and height of the drawing with its labels, turned by an angle whose cosine and sine are `c` and `d`. */
  const outline = (s: { x: Float64Array; y: Float64Array }, c: number, d: number) => {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < m; i++) {
      const u = s.x[i] * c - s.y[i] * d;
      const v = s.x[i] * d + s.y[i] * c;
      if (u < x0) x0 = u;
      if (u > x1) x1 = u;
      if (v < y0) y0 = v;
      if (v > y1) y1 = v;
    }
    for (const { i, right, left } of labels) {
      const u = s.x[i] * c - s.y[i] * d;
      const v = s.x[i] * d + s.y[i] * c;
      let side = 0;
      for (const j of mol.neighbours[i]) side += (s.x[j] - s.x[i]) * c - (s.y[j] - s.y[i]) * d;
      const [l, r] = side > 0.1 ? left : right;
      if (u - l < x0) x0 = u - l;
      if (u + r > x1) x1 = u + r;
      if (v - 0.3 < y0) y0 = v - 0.3;
      if (v + 0.3 > y1) y1 = v + 0.3;
    }
    return { w: x1 - x0, h: y1 - y0 };
  };
  const askew0 = askew({ x: x0, y: y0 }, 1, 0);
  const straight = Math.max(6, four.reduce((c, [a, b]) => c + (ownMath.sq(x0[a] - x0[b]) + ownMath.sq(y0[a] - y0[b]) >= 11 ? 1 : 0), 0));
  const chains = residueRuns(mol.residues).filter((run) => run.length > 2).map((run) => backbone(mol.residues, run));
  /** How far its peptides are read against the way they are written. */
  const readBack = (s: { x: Float64Array; y: Float64Array }) => {
    let sum = 0;
    for (const chain of chains) {
      const [a, b, z] = [chain[0], chain[Math.min(8, chain.length - 1)], chain[chain.length - 1]];
      const [dx, dy] = [s.x[b] - s.x[a], s.y[b] - s.y[a]];
      if (dx < 0.8 * ownMath.hypot(dx, dy)) sum += BACKWARD * Math.max(1, chain.length / 48);
      if (s.y[z] > s.y[a] + 1) sum += UPWARD;
    }
    return sum;
  };
  /** How far its peptides are from being read as lines of text are, `s` turned to fit and turned over by `flip`: their N end at the top left, so that no row stands above it, their first residues to the right - or, turned a quarter, down. */
  const readWrong = (s: State, flip: Flip) => {
    const quarter = s.turn === -Math.PI / 2;
    const [c, d] = quarter ? [0, -1] : [ownMath.cos(s.turn), ownMath.sin(s.turn)];
    let sum = 0;
    for (const chain of chains) {
      const at = chain.map((i) => ({ x: flip.x * (s.x[i] * c - s.y[i] * d), y: flip.y * (s.x[i] * d + s.y[i] * c) }));
      const [a, b] = [at[0], at[Math.min(8, at.length - 1)]];
      const on = quarter ? a.y - b.y : b.x - a.x;
      if (on < 0.8 * ownMath.hypot(b.x - a.x, b.y - a.y)) sum += BACKWARD * Math.max(1, chain.length / 48);
      const [left, right] = [Math.min(...at.map((p) => p.x)), Math.max(...at.map((p) => p.x))];
      const [low, high] = [Math.min(...at.map((p) => p.y)), Math.max(...at.map((p) => p.y))];
      sum += AWAY * (Math.max(0, a.x - left - AT_CORNER) / Math.max(1, right - left) + Math.max(0, high - a.y - AT_CORNER) / Math.max(1, high - low));
    }
    return sum;
  };
  /** Whether a drawing is another than the one it began from: folded, or turned to fit. */
  const moved = (s: State) => s.folds > 0 || s.turn !== start0;
  /** Whether its peptides are read as lines of text are - or it is the drawing as it was, or one whose way round is asked for. */
  const readsAsText = (s: State) => !!asked.way || !moved(s) || readWrong(s, s.flip) < 1e-9;
  /** Drawings turned over or round as a whole so that their peptides are read as text is, which costs nothing, each beside itself as it came. */
  const turnedToRead = (found: readonly State[]): State[] =>
    found
      .flatMap((s) => {
        const bare = s.cost - readBack(s);
        const ways = (heldAt >= 0 || !moved(s) ? [AS_IS] : FLIPS).map((flip) => ({ ...s, flip, cost: bare + (moved(s) ? readWrong(s, flip) : 0) }));
        const best = ways.reduce((p, q) => (q.cost < p.cost - 1e-9 ? q : p));
        return best === ways[0] ? [best] : [best, ways[0]];
      })
      .sort(cheapest);
  const each = Math.max(0.4, Math.min(1, 4 / Math.sqrt(folds.length)));
  /** What a drawing costs: the area of the smallest box of the shape asked for that holds it, its own outline's, its folds, and its chains askew; at the best of the ways round it may lie. */
  const costed = (s: Omit<State, "cost" | "turn" | "flip" | "seen">): { cost: number; turn: number } => {
    let best = { cost: Infinity, turn: 0 };
    let over = 0;
    if (systems.length) {
      const odd = new Uint8Array(systems.length);
      folds.forEach((f, k) => {
        if (s.made[k]) for (const i of f.systems) odd[i] ^= 1;
      });
      over = odd.reduce((t, v) => t + v, 0);
    }
    const against = chains.length ? readBack(s) : 0;
    // (level or upright: the same as the drawing lies and a quarter turn on)
    let square = -1;
    for (const turn of turns(s)) {
      const quarter = turn === -Math.PI / 2;
      const [c, d] = turn === 0 ? [1, 0] : quarter ? [0, -1] : [ownMath.cos(turn), ownMath.sin(turn)];
      const o = thick(outline(s, c, d));
      // (the smallest box of the shape that holds the outline: as wide as `ratio` times its height)
      const high = Math.max(o.h, o.w / ratio);
      const off = Math.abs(ln(o.w / o.h / ratio));
      const slanting = turn === 0 || quarter ? (square < 0 ? (square = askew(s, 1, 0)) : square) : askew(s, c, d);
      const cost = ln(high * high * ratio) + 0.5 * ln(o.w * o.h) + Math.max(0, off - 0.4) + s.bends * each + against + (OVER * over) + (ASKEW * Math.max(0, slanting - askew0)) / straight + (quarter ? TURNED : 0);
      if (cost < best.cost - 1e-9) best = { cost, turn };
    }
    return best;
  };
  const shapeOf = (s: State) => {
    const [c, d] = [ownMath.cos(s.turn), ownMath.sin(s.turn)];
    const o = thick(outline(s, c, d));
    return { ...o, off: Math.abs(ln(o.w / o.h / ratio)) };
  };
  /** A drawing's places, as a text: two ways of folds to one drawing are one. */
  const kinds = Int32Array.from({ length: n }, (_, i) => Math.imul(mol.el[i].charCodeAt(0) * 31 + mol.hs[i], 83492791));
  const seenAs = (s: { x: Float64Array; y: Float64Array }) => {
    let [h, g] = [0, 0];
    for (let i = 0; i < n; i++) {
      const [u, v] = [Math.round(s.x[i] * 100), Math.round(s.y[i] * 100)];
      const k = (Math.imul(u, 73856093) ^ Math.imul(v, 19349663) ^ kinds[i]) >>> 0;
      h = (h + Math.imul(k ^ (k >>> 13), 1540483477)) >>> 0;
      g = (g + Math.imul(k ^ (k >>> 11), 0x9e3779b1)) >>> 0;
    }
    return `${h},${g}`;
  };
  const base = { x: x0, y: y0, made: new Uint8Array(folds.length), folds: 0, bends: 0, near: near0 };
  const start0 = turns(base)[0];
  const start: State = { ...base, turn: start0, flip: AS_IS, cost: costed(base).cost, seen: seenAs(base) };
  const better = (p: State, q: State) => Math.round(p.cost * 1e6) - Math.round(q.cost * 1e6) || (p.seen < q.seen ? -1 : 1);
  const cheapest = (p: State, q: State) => Math.round(p.cost * 1e6) - Math.round(q.cost * 1e6) || p.folds - q.folds || (p.seen < q.seen ? -1 : 1);
  const most = Math.min(WORK * n, WORK_MOST);
  const inWay0 = inTheWay(base, start0);
  /** A drawing's places with what lies beyond a fold's bond turned over it. */
  const overBond = (s: { x: Float64Array; y: Float64Array }, f: Fold) => {
    const [x, y] = [s.x.slice(), s.y.slice()];
    const [ax, ay] = [s.x[f.a], s.y[f.a]];
    const [ux, uy] = [s.x[f.b] - ax, s.y[f.b] - ay];
    const l2 = ux * ux + uy * uy;
    for (const i of f.side) {
      const [vx, vy] = [s.x[i] - ax, s.y[i] - ay];
      const t = (2 * (vx * ux + vy * uy)) / l2;
      x[i] = ax + t * ux - vx;
      y[i] = ay + t * uy - vy;
    }
    return { x, y };
  };
  /** `s` folded at one bond more, or no longer folded there, at no cost; none where the bond is no fold. */
  const foldedAt = (s: State, [a, b]: readonly [number, number]): State[] =>
    folds.flatMap((f, k) => {
      if (!((f.a === a && f.b === b) || (f.a === b && f.b === a))) return [];
      const [at, made] = [overBond(s, f), s.made.slice()];
      made[k] ^= 1;
      return [{ ...s, ...at, made, seen: seenAs(at) }];
    });
  /** The drawings folds lead to, the least cost first; `lettersToo`: each weighed besides with its labels' H's that run into something. */
  const run = (lettersToo = false): State[] => {
    const seen = new Set([start.seen]);
    const clean: State[] = [{ ...start, ...costed(base) }];
    let beam: State[] = [start];
    let work = 0;
    let best = clean[0].cost;
    let since = 0;
    for (let round = 0; round < MOST_FOLDS && beam.length && since < PATIENCE && work < most; round++) {
      const next: (State & { from: State; by: Fold })[] = [];
      for (const s of beam) {
        for (let k = 0; k < folds.length; k++) {
          if (s.made[k]) continue;
          const f = folds[k];
          work += 6 * m;
          const { x, y } = overBond(s, f);
          const text = seenAs({ x, y });
          if (seen.has(text)) continue;
          seen.add(text);
          const made = s.made.slice();
          made[k] = 1;
          const now = { x, y, made, folds: s.folds + 1, bends: s.bends + f.cost, near: near0 };
          next.push({ ...now, ...costed(now), flip: AS_IS, seen: text, from: s, by: f });
        }
      }
      // (what is too near what is looked at from the best on, as far as the best are not yet known: it only ever costs more)
      next.sort(better);
      const looked: State[] = [];
      // (what the best of them cost, the least first)
      const costs: number[] = [];
      for (const { from, by, ...s } of next) {
        if ((costs.length === BEAM && s.cost > costs[BEAM - 1]) || work >= most) break;
        work += by.side.length * by.rest.length;
        s.near = from.near - (from.near ? near(from, by) : 0) + near(s, by);
        const close = tooNear(s.near);
        s.cost += NEAR * close;
        // (as much as two atoms too near each other: folded on, or away)
        if (lettersToo && !close) {
          s.cost += NEAR * Math.max(0, inTheWay(s, s.turn) - inWay0);
          work += lettered.length * n;
        }
        looked.push(s);
        let at = costs.length;
        while (at && costs[at - 1] > s.cost) at--;
        costs.splice(at, 0, s.cost);
        if (costs.length > BEAM) costs.pop();
      }
      looked.sort(better);
      beam = looked.slice(0, BEAM);
      const cleanNow = looked.filter((s) => !tooNear(s.near)).slice(0, BEAM);
      clean.push(...cleanNow);
      const least = cleanNow.length ? cleanNow[0].cost : Infinity;
      if (least < best - 1e-6) [best, since] = [least, 0];
      else since++;
    }
    return clean.sort(cheapest);
  };
  return { inTheWay, inWay0, folds, start, run, foldedAt, shapeOf, moved, readsAsText, turnedToRead };
}

/** Whether two of a drawing's atoms - those of `mol`, then the H's drawn, each on the atom `on` gives - are three bonds or more apart. */
function pairsApart(mol: Molecule, on: readonly number[]): (i: number, j: number) => boolean {
  const near = Array.from({ length: mol.n + on.length }, (_, i) => new Set(i < mol.n ? mol.neighbours[i] : [on[i - mol.n]]));
  on.forEach((a, k) => near[a].add(mol.n + k));
  return (i, j) => !near[i].has(j) && ![...near[i]].some((k) => near[k].has(j));
}

/** `stayingPart`, the atoms in the molecule's own order. */
function stays(mol: Molecule, x: ArrayLike<number>, y: ArrayLike<number>): number[] {
  const largest = mol.systems.reduce<number[] | null>((best, s) => (!best || s.atoms.length > best.length ? s.atoms : best), null);
  if (largest) return [...largest].sort((p, q) => p - q);
  const far = (from: number) => {
    const back = new Map([[from, -1]]);
    const todo = [from];
    let last = from;
    while (todo.length) {
      last = todo.shift()!;
      for (const w of mol.neighbours[last]) {
        if (back.has(w)) continue;
        back.set(w, last);
        todo.push(w);
      }
    }
    const path: number[] = [];
    for (let v = last; v !== -1; v = back.get(v)!) path.push(v);
    return path;
  };
  // (the longest chain, from its end further left, or higher where neither is)
  const path = far(far(0)[0]);
  const [p, q] = [path[0], path[path.length - 1]];
  return (x[p] < x[q] - 1e-6 || (Math.abs(x[p] - x[q]) <= 1e-6 && y[p] > y[q]) ? path : path.reverse()).slice(0, 3);
}
