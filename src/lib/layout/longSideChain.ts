/**
 * A long side chain of a peptide - a lipidated lysine's acyl chain, a farnesylated cysteine's - run level beside the main chain
 * (docs/LAYOUT-2D.md, *Reading order*, peptides). The main chain is laid level (engine `laidOutOnce`); a side chain off it is grown
 * atom by atom, and a long one wandered off as it grew: down, round and back. Here it leaves its alpha carbon as any side chain does,
 * goes on away from the main chain as a slanted zigzag until it is clear of the side chains beside it, and from there runs level, a
 * plain zigzag along the main chain to its last atom, what hangs from it on the zigzag's own corners.
 */
import { onProlineRing, sideAtoms, type Grown } from "./assemble";
import { add, angleOf, dir, dist, len, mirror, rad, rotate, scale, segmentsCross, sub, type Point } from "./geometry";
import { INK_GAP, inkBoxes } from "./metrics";
import { key, orderOf, straightThrough, type Molecule } from "./perceive";

/** The least atoms along an open side chain, from its first, for it to be a long one: more than any amino acid's own side chain has (arginine's six, an acetylated lysine's seven). */
const LONG = 10;

/** The least bonds the chain runs level for: with fewer it is a slanted zigzag to its end, as grown. */
const LEVEL_LEAST = 4;

/** How near an atom of the chain may come to one of the rest of the drawing, in bond lengths. */
const APART = 1.25;

/** How many bond lengths further past the C end than past the N end the chain must run for it to run toward the N end instead: about four residues' width. */
const PAST_END = 10;

/** How near two of the chain's own atoms not bonded may come, in bond lengths: an acid's O and the O of a C=O two atoms along stand one apart. */
const ON_ITSELF = 0.9;

type Box = { x0: number; x1: number; y0: number; y1: number };

/** A long side chain: the alpha carbon it is on, its longest open path from its first atom on, and every atom of it. */
export type LongSideChain = { readonly alpha: number; readonly path: readonly number[]; readonly side: readonly number[] };

/**
 * The long side chains of a peptide's main chain (`chain`, assemble `levelChainOf`): each on an alpha carbon of the chain, `LONG` atoms
 * or more along no ring from its first - what is on a ring only hung from it or at its far end (biotin's) - with nothing of `LONG` atoms
 * or more hanging from it on the way and no double bond given cis along it, which would turn it off its line. None on a main chain with a
 * ring other than a proline's, which is not laid level; none with an atom that may not be moved (`still`).
 */
export function longSideChains(mol: Molecule, chain: readonly number[], still: (atoms: readonly number[]) => boolean): LongSideChain[] {
  const on = new Set(chain);
  const prolines = new Set([...mol.residues.values()].flatMap((r) => (onProlineRing(mol, r) ? [r.n, r.alpha] : [])));
  if (chain.some((v) => mol.systemOf[v] >= 0 && !prolines.has(v))) return [];
  return chain.flatMap((alpha) => {
    if (!mol.residues.has(alpha) || mol.systemOf[alpha] >= 0) return [];
    return mol.neighbours[alpha].flatMap((first) => {
      if (on.has(first) || mol.systemOf[first] >= 0) return [];
      const side = sideAtoms(mol, alpha, first);
      if (side.some((v) => on.has(v)) || still(side)) return [];
      const path = longestPath(mol, alpha, first);
      if (path.length < LONG || turnsBack(mol, alpha, path)) return [];
      const along = new Set(path);
      const short = path.slice(0, -1).every((p) => offPath(mol, p, along, alpha).every((g) => g.atoms.length < LONG));
      return short ? [{ alpha, path, side }] : [];
    });
  });
}

/** The longest path from a side chain's first atom along atoms on no ring; of those as long, the one that ends on a single bond, then on a carbon. */
function longestPath(mol: Molecule, alpha: number, first: number): number[] {
  const from = new Map([[first, alpha]]);
  const far = new Map([[first, 1]]);
  const todo = [first];
  for (let h = 0; h < todo.length; h++) {
    for (const v of mol.neighbours[todo[h]]) {
      if (from.has(v) || v === alpha || mol.systemOf[v] >= 0) continue;
      from.set(v, todo[h]);
      far.set(v, far.get(todo[h])! + 1);
      todo.push(v);
    }
  }
  const worth = (v: number) => far.get(v)! * 4 + (orderOf(mol, v, from.get(v)!) === 1 ? 2 : 0) + (mol.el[v] === "C" ? 1 : 0);
  const path = [todo.reduce((best, v) => (worth(v) > worth(best) ? v : best), first)];
  while (path[0] !== first) path.unshift(from.get(path[0])!);
  return path;
}

/** The groups hanging off a side chain's path at `p`, each by its first atom and all its atoms. */
function offPath(mol: Molecule, p: number, along: ReadonlySet<number>, alpha: number): { first: number; atoms: number[] }[] {
  return mol.neighbours[p].filter((v) => v !== alpha && !along.has(v)).map((first) => ({ first, atoms: sideAtoms(mol, p, first) }));
}

/** Whether a double bond along a side chain is given cis along it: its two bonds along the path on one side of it. */
function turnsBack(mol: Molecule, alpha: number, path: readonly number[]): boolean {
  const all = [alpha, ...path];
  for (let i = 1; i + 2 < all.length; i++) {
    const b = mol.bondIndex.get(key(all[i], all[i + 1]));
    const st = b == null ? undefined : mol.bonds[b].stereo;
    if (!st) continue;
    // (each group named that is not the path's own neighbour there is across from it)
    const across = st.refs.filter((v) => v !== all[i - 1] && v !== all[i + 2]).length;
    if (st.cis === (across % 2 === 0)) return true;
  }
  return false;
}

/** Whether the bond between two atoms is one whose two sides a drawing states: a double bond, or an amide's or an ester's bond to its C(=O), drawn trans. */
function statesSides(mol: Molecule, a: number, b: number): boolean {
  const acyl = (c: number, x: number) => mol.acyls.has(c) && mol.el[x] !== "C";
  return orderOf(mol, a, b) === 2 || acyl(a, b) || acyl(b, a);
}

/**
 * A side chain laid beside a main chain that runs level: its first bond kept, straight up or down (`up`, 1 or -1), on as a slanted
 * zigzag - straight on away from the chain and 60 degrees off that toward `toward` in turn (1 the C end, -1 the N end) - until `drops` of
 * its bonds run straight away, then level, 30 degrees above and below in turn. What hangs from each atom is carried on its bisector as
 * it hung, what the path ends in with its last bond. An acid it ends in has its C=O up. Null where fewer than `LEVEL_LEAST` bonds are
 * left to run level, or where the turn to level falls on a bond that states its sides (`statesSides`).
 */
function laidBeside(mol: Molecule, c: LongSideChain, pos: Grown, up: number, toward: number, drops: number): Grown | null {
  const { alpha, path } = c;
  const outward = rad(90 * up);
  const slant = toward > 0 ? rad(30 * up) : rad(150 * up);
  const back = -slant;
  const ways = [outward];
  let left = drops - 1;
  let level = 0;
  // (one more than the path has bonds: the way on from its last atom)
  for (let i = 1; i <= path.length; i++) {
    const was = ways[i - 1];
    if (straightThrough(mol, path[i - 1])) ways.push(was);
    else if (was !== slant) ways.push(slant);
    else if (left > 0) {
      ways.push(outward);
      left--;
    } else {
      if (!level && statesSides(mol, path[i - 2], path[i - 1])) return null;
      ways.push(back);
    }
    if (i < path.length && (ways[i] === back || level)) level++;
  }
  if (level < LEVEL_LEAST) return null;
  const out: Grown = new Map(pos);
  const was = (v: number) => pos.get(v)!;
  for (let i = 1; i < path.length; i++) out.set(path[i], add(out.get(path[i - 1])!, scale(dir(ways[i]), dist(was(path[i - 1]), was(path[i])))));
  const along = new Set(path);
  const wayOf = (from: Point, to: Point) => dir(angleOf(sub(to, from)));
  path.forEach((p, i) => {
    const groups = offPath(mol, p, along, alpha);
    if (!groups.length) return;
    const at = out.get(p)!;
    const hung = groups.map((g) => wayOf(was(p), was(g.first))).reduce(add);
    // (one ring the path ends on carries the zigzag on; more than one group there turn with the path's last bond)
    const by =
      i + 1 < path.length
        ? ways[i] + turnTo(ways[i] + Math.PI, ways[i + 1]) / 2 - angleOf(hung)
        : groups.length === 1
          ? ways[i + 1] - angleOf(hung)
          : ways[i] - angleOf(sub(was(p), was(path[i - 1])));
    for (const v of groups.flatMap((g) => g.atoms)) out.set(v, add(at, rotate(sub(was(v), was(p)), by)));
  });
  // (an acid at the end: its O's on the same two places either way, the C=O's the upper)
  const end = path[path.length - 2];
  const acid = mol.acyls.get(end);
  const others = mol.neighbours[end].filter((v) => v !== path[path.length - 3]);
  if (acid?.kind === "acid" && others.length === 2 && others.every((v) => mol.neighbours[v].length === 1)) {
    const [o, h] = others[0] === acid.double ? others : [others[1], others[0]];
    const [po, ph] = [out.get(o)!, out.get(h)!];
    if (po.y < ph.y) out.set(o, ph).set(h, po);
  }
  return out;
}

/** The turn from one way to another, -180 to 180 degrees. */
const turnTo = (from: number, to: number) => angleOf(dir(to - from));

/** Whether two boxes lie `by` apart or more along either side: then nothing in one is nearer than that to anything in the other. */
const clearBy = (a: Box, b: Box, by: number) => a.x0 - b.x1 >= by || b.x0 - a.x1 >= by || a.y0 - b.y1 >= by || b.y0 - a.y1 >= by;

/** Whether two points lie nearer than `by`. */
const within = (p: Point, q: Point, by: number) => Math.abs(p.x - q.x) < by && Math.abs(p.y - q.y) < by && dist(p, q) < by;

/** How far a point lies from a box: 0 within it. */
const toBox = (p: Point, b: Box) => dist(p, { x: Math.min(b.x1, Math.max(b.x0, p.x)), y: Math.min(b.y1, Math.max(b.y0, p.y)) });

/** How far a bond lies from a box: 0 where it meets it. */
function bondToBox(p: Point, q: Point, b: Box): number {
  const corners = [
    { x: b.x0, y: b.y0 },
    { x: b.x1, y: b.y0 },
    { x: b.x1, y: b.y1 },
    { x: b.x0, y: b.y1 },
  ];
  if (corners.some((c, i) => segmentsCross(p, q, c, corners[(i + 1) % 4]))) return 0;
  const d = sub(q, p);
  const l = d.x * d.x + d.y * d.y;
  const along = (c: Point) => Math.min(1, Math.max(0, ((c.x - p.x) * d.x + (c.y - p.y) * d.y) / l));
  return Math.min(toBox(p, b), toBox(q, b), ...corners.map((c) => dist(c, add(p, scale(d, along(c))))));
}

/** The letters written at an atom, its H and count and its charge with them, as boxes on the page; none at a bare vertex. */
function lettersAt(mol: Molecule, a: number, pos: Grown): Box[] {
  if ((mol.el[a] === "C" && mol.charge[a] === 0) || mol.el[a] === "*") return [];
  const at = pos.get(a)!;
  const ways = mol.neighbours[a].flatMap((v) => (pos.has(v) ? [dir(angleOf(sub(pos.get(v)!, at)))] : []));
  const boxes: Box[] = inkBoxes(mol.el[a], mol.hs[a], ways, mol.input.atoms[a]?.labelSide);
  if (mol.charge[a] !== 0) boxes.push({ x0: 0, x1: 0.65, y0: -0.25, y1: 0.5 });
  return boxes.map((b) => ({ x0: at.x + b.x0, x1: at.x + b.x1, y0: at.y + b.y0, y1: at.y + b.y1 }));
}

/** What a chain is laid clear of, and the chain: atoms with their letters, and the bonds between them, each with the box it lies in. */
type Around = { atoms: number[]; letters: Map<number, Box[]>; bonds: { a: number; b: number; box: Box }[] };

/** A bond as `Around` holds it. */
function bondDrawn(a: number, b: number, pos: Grown): Around["bonds"][number] {
  const [p, q] = [pos.get(a)!, pos.get(b)!];
  return { a, b, box: { x0: Math.min(p.x, q.x), x1: Math.max(p.x, q.x), y0: Math.min(p.y, q.y), y1: Math.max(p.y, q.y) } };
}

/** The atoms of `atoms` with their letters and the bonds between them, as drawn. */
function drawnAround(mol: Molecule, atoms: readonly number[], pos: Grown): Around {
  const here = new Set(atoms);
  const letters = new Map(atoms.flatMap((v) => ((b) => (b.length ? [[v, b] as const] : []))(lettersAt(mol, v, pos))));
  return { atoms: [...atoms], letters, bonds: atoms.flatMap((v) => mol.neighbours[v].flatMap((w) => (v < w && here.has(w) ? [bondDrawn(v, w, pos)] : []))) };
}

/**
 * What a side chain as laid is in the way of, by the atoms around it: an atom within `APART` of another (as two ends of bonds that
 * cross always are), letters within `INK_GAP` of another's or of a bond - from its third atom on: the two before stand where any side
 * chain's do.
 */
function inTheWay(mol: Molecule, c: LongSideChain, laid: Grown, around: Around): Set<number> {
  const own = drawnAround(mol, c.side.filter((v) => v !== c.path[0] && v !== c.path[1]), laid);
  own.bonds.push(bondDrawn(c.path[1], c.path[2], laid));
  const at = (v: number) => laid.get(v)!;
  const met = new Set(around.atoms.filter((u) => own.atoms.some((v) => within(at(v), at(u), APART))));
  const ownLetters = [...own.letters.values()].flat();
  const gap = (a: Box, b: Box) => len({ x: Math.max(0, a.x0 - b.x1, b.x0 - a.x1), y: Math.max(0, a.y0 - b.y1, b.y0 - a.y1) });
  const nearLetters = (p: Around["bonds"][number], b: Box) => !clearBy(p.box, b, INK_GAP) && bondToBox(at(p.a), at(p.b), b) < INK_GAP;
  for (const p of around.bonds) if (ownLetters.some((b) => nearLetters(p, b))) met.add(p.a).add(p.b);
  for (const [u, boxes] of around.letters) {
    if (boxes.some((b) => own.bonds.some((p) => nearLetters(p, b)) || ownLetters.some((a) => !clearBy(a, b, INK_GAP) && gap(a, b) < INK_GAP))) met.add(u);
  }
  return met;
}

/** How many pairs of a side chain's own atoms not bonded lie on each other as it is laid: a C=O before its turn to level and an acid after it, both reaching for one place. */
function onItself(mol: Molecule, c: LongSideChain, laid: Grown): number {
  return c.side.reduce((n, v, i) => n + c.side.slice(0, i).filter((u) => !mol.neighbours[v].includes(u) && within(laid.get(v)!, laid.get(u)!, ON_ITSELF)).length, 0);
}

/** Whether a peptide's main chain lies level: each bond of it on no ring 30 degrees above or below level. */
function liesLevel(mol: Molecule, chain: readonly number[], pos: Grown): boolean {
  return chain.slice(1).every((v, i) => {
    if (mol.systemOf[v] >= 0 || mol.systemOf[chain[i]] >= 0) return true;
    return Math.abs(Math.abs(angleOf(sub(pos.get(v)!, pos.get(chain[i])!))) - rad(30)) < rad(1);
  });
}

/**
 * Lays the long side chains `long` of a main chain drawn level beside it (`laidBeside`), each with the fewest bonds away from it that
 * leave it clear of the rest (`inTheWay`) and of itself (`onItself`), and returns those laid; the rest stay as they are, and so do all
 * where the main chain is not level. On each side of the main chain they all run the same way, so that none crosses another's way out, the
 * ones nearest the end they run toward laid first: toward the C end, as the sequence reads - or toward the N end where one of them is
 * clear only so, or where they run past the C end by `PAST_END` bond lengths more than they would past the N end. Each runs further from
 * the main chain than the one before it, so the last of several may have too few bonds left to run level (three between arginines): where
 * neither way lays them all, as few as will do of those nearest the N end run toward it, the rest toward the C end. `still`: the atoms that
 * may not be moved. A side chain beside one, drawn on into its way, is turned over on its first bond where the long one is clear only so -
 * but with `again`, where each is laid once more the way it runs already and nothing else moves.
 */
export function longSideChainsLaid(mol: Molecule, chain: readonly number[], long: readonly LongSideChain[], pos: Grown, still: (atoms: readonly number[]) => boolean, again = false): LongSideChain[] {
  if (!liesLevel(mol, chain, pos)) return [];
  const upOf = (c: LongSideChain) => {
    const way = angleOf(sub(pos.get(c.path[0])!, pos.get(c.alpha)!));
    return [1, -1].find((up) => Math.abs(turnTo(rad(90 * up), way)) < rad(1)) ?? 0;
  };
  const on = new Set(chain);
  const lone = (alpha: number) => mol.neighbours[alpha].filter((v) => !on.has(v));
  const done: LongSideChain[] = [];
  for (const up of [1, -1]) {
    let own = long.filter((c) => upOf(c) === up);
    while (own.length) {
      const toLay = own;
      const theirs = new Set(toLay.flatMap((c) => c.side.filter((v) => v !== c.path[0] && v !== c.path[1])));
      const rest = [...pos.keys()].filter((v) => !theirs.has(v));
      // (each short side chain beside them, by its alpha carbon and its atoms)
      const beside = again
        ? []
        : chain.flatMap((alpha) => {
            const off = lone(alpha);
            const side = off.length === 1 && mol.residues.has(alpha) && mol.systemOf[alpha] < 0 ? sideAtoms(mol, alpha, off[0]) : [];
            return side.length > 1 && !long.some((c) => c.alpha === alpha) && !side.some((v) => on.has(v)) && !still(side) ? [{ alpha, side }] : [];
          });
      // (from the N end: the first `toN` of them run toward it, the rest toward the C end, each lot from the one nearest its end)
      const inOrder = [...toLay].sort((p, q) => chain.indexOf(p.alpha) - chain.indexOf(q.alpha));
      const headed = (toN: number) => {
        let at = pos;
        const laid: number[] = [];
        for (const c of [...inOrder.slice(toN).reverse(), ...inOrder.slice(0, toN)]) {
          const toward = inOrder.indexOf(c) < toN ? -1 : 1;
          const others = [...rest, ...laid].filter((v) => !c.side.includes(v));
          const around = drawnAround(mol, others, at);
          const trials: Grown[] = [];
          for (let drops = 1; 2 * drops <= c.path.length; drops++) {
            const trial = laidBeside(mol, c, at, up, toward, drops);
            if (trial) trials.push(trial);
          }
          // (the fewest of its own atoms on each other first, and of those as few the fewest bonds away)
          const own = new Map(trials.map((trial) => [trial, onItself(mol, c, trial)]));
          trials.sort((p, q) => own.get(p)! - own.get(q)!);
          const met = trials.map(() => new Set<number>());
          let next = trials.find((trial, k) => !(met[k] = inTheWay(mol, c, trial, around)).size);
          for (let k = 0; k < trials.length && !next && beside.length; k++) {
            const over = new Map(trials[k]);
            for (const { alpha, side } of beside) if (side.some((v) => met[k].has(v))) for (const v of side) over.set(v, mirror(over.get(v)!, over.get(alpha)!, over.get(side[0])!));
            if (!inTheWay(mol, c, over, drawnAround(mol, others, over)).size) next = over;
          }
          if (!next) return { failed: c };
          at = next;
          laid.push(...c.side.filter((v) => theirs.has(v)));
        }
        const past = toN ? least(rest, at) - least(laid, at) : least(rest, at, -1) - least(laid, at, -1);
        return { at, past: Math.max(0, past) };
      };
      const runs = (c: LongSideChain) => (pos.get(c.path[c.path.length - 1])!.x >= pos.get(c.alpha)!.x ? 1 : -1);
      const [toC, toN] = (again ? [toLay.filter((c) => runs(c) < 0).length] : [0, toLay.length]).map(headed);
      let taken = toC.at && !(toN?.at && toC.past - toN.past > PAST_END) ? toC : toN?.at ? toN : null;
      // (neither end takes them all: as few of those nearest the N end as leave the rest clear run toward it - parted, none lies across another's way out)
      for (let k = 1; k < toLay.length && !taken && !again; k++) taken = ((parted) => (parted.at ? parted : null))(headed(k));
      if (taken?.at) {
        for (const [v, p] of taken.at) pos.set(v, p);
        done.push(...toLay);
        break;
      }
      // (no way lays them all: the one in the way left as it is, the rest laid round it)
      own = toLay.filter((c) => c !== toC.failed);
    }
  }
  return done;
}

/** The least x of `atoms`, or, `by` -1, of the page seen the other way round. */
const least = (atoms: readonly number[], pos: Grown, by = 1) => atoms.reduce((m, v) => Math.min(m, by * pos.get(v)!.x), Infinity);
