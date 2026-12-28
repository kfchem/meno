/** What a drawing in perspective needs to say its stereochemistry to a reader that knows only wedges, placed as the engine places wedges. */
import { withRecognisedDepth } from "../chem/perception/projection/depth";
import { IN_LINE, sameConfiguration } from "../chem/perception/stereo/from2d";
import type { Tetrahedral } from "../chem/perception/stereo/types";
import * as ownMath from "../ownMath";
import { readStereo, unsureStereo, type DrawnAtom, type DrawnBond } from "./drawn";
import type { Point } from "./geometry";
import { key, perceive } from "./perceive";
import { cageViews } from "./recognised";
import { placeStereo, type Stereo, type Wedge } from "./stereo";

/**
 * What a drawing that shows some of its stereochemistry in perspective
 * needs to say it to a reader that knows only wedges - a MOL file, RDKit,
 * another program: a wedge on a bond out of each centre the perspective
 * shows (and an H, where the centre has no other bond to put it on, drawn
 * where the engine would), read as flat. A centre with a wedge of its own
 * says it already. A ring in perspective drawn with no depth, recognised as
 * one (`withRecognisedDepth`), shows its centres as one drawn with depth
 * does: 3D and a file take the configuration read, never the shape drawn.
 * The drawing is left as it is. `kept`: bonds by their atoms that take no
 * wedge - a group's bond out, which is not its own.
 */
export function wedgesForFlat(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], given?: ReadonlyMap<number, Tetrahedral>, kept: readonly (readonly [number, number])[] = []): Stereo {
  // (the centres' configuration: as given - what the drawing keeps, or read from the drawing as it stood where its atoms are then
  //  moved to be written - else as its marks and depth read)
  const tetra = given ?? readStereo(atoms, bonds).tetra;
  const seen = withRecognisedDepth(atoms, bonds, cageViews);
  const wedged = new Set(bonds.flatMap((b) => (b.wedge ? [b.wedge.narrow] : [])));
  const shown = new Map([...tetra].filter(([c]) => seen[c].z != null && !wedged.has(c)));
  if (!shown.size) return { wedges: [], hydrogens: [] };
  // (with every configuration read: which atoms are centres to their neighbours is the core's, of the structure as read)
  const mol = perceive({
    atoms: atoms.map((a, i) => ({ el: a.el ?? "C", hs: a.hs, ...(tetra.has(i) ? { tetra: tetra.get(i) } : {}) })),
    bonds: bonds.map(({ a, b, order }) => ({ a, b, order })),
  });
  // (placed as the engine places them, at its bond length of 1)
  const lengths = bonds.map(({ a, b }) => ownMath.hypot(atoms[a].x - atoms[b].x, atoms[a].y - atoms[b].y)).sort((p, q) => p - q);
  const k = lengths[lengths.length >> 1] || 1;
  const pos = new Map(atoms.map((a, i) => [i, { x: a.x / k, y: a.y / k }]));
  // (on a bond no other centre's wedge is on: two on one bond, one is lost)
  const taken = new Set([...bonds.flatMap((b) => (b.wedge ? [key(b.a, b.b)] : [])), ...kept.map(([a, b]) => key(a, b))]);
  const placed = placeStereo(mol, pos, shown, taken);
  return hydrogensWhereUnread(atoms, bonds, shown, { wedges: placed.wedges, hydrogens: placed.hydrogens.map(({ on, at }) => ({ on, at: { x: at.x * k, y: at.y * k } })) }, k);
}

/** How far an H drawn at a centre keeps from every other atom - its label - and from every bond, in bonds: past these it is clear. */
const H_CLEAR_ATOM = 0.75;
const H_CLEAR_BOND = 0.4;

/** How far `p` is from the segment `u`-`v`. */
function toSegment(p: Point, u: Point, v: Point): number {
  const dx = v.x - u.x;
  const dy = v.y - u.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - u.x) * dx + (p.y - u.y) * dy) / len2)) : 0;
  return ownMath.hypot(p.x - (u.x + t * dx), p.y - (u.y + t * dy));
}

/** How far apart two directions are, 0 to pi. */
const apart = (t: number, u: number) => Math.abs(ownMath.atan2(ownMath.sin(t - u), ownMath.cos(t - u)));


/**
 * The wedges and H's `placed` for the centres `shown`, where a centre's
 * wedge does not say it - left unread, or read only by luck: two of its
 * bonds in one line, as a cage's projection can leave them (epibatidine's
 * C2) or a flat drawing's ring (doxorubicin's C1 of its sugar) - with its
 * H drawn in the widest gap round it, `k` out, and wedged instead, the way
 * that says its configuration; where that reads no surer, or the centre
 * has no H of its own, as placed. Read as a reader of wedges alone reads
 * them: the drawing's depth, where it has one, is not read - it says no
 * centre without the wedges' own drawing in space, which the page's atoms
 * carry and these do not. `onH`: centres that take their mark on the H
 * however their wedge reads, each with the group its wedge was put on - the
 * H drawn beside that group, out of the ring, and the group's bond plain.
 */
export function hydrogensWhereUnread(
  atoms: readonly DrawnAtom[],
  bonds: readonly DrawnBond[],
  shown: ReadonlyMap<number, Tetrahedral>,
  placed: Stereo,
  k: number,
  onH: ReadonlyMap<number, number> = new Map(),
): Stereo {
  const wedges = [...placed.wedges];
  const hydrogens = [...placed.hydrogens];
  // (a centre its wedge does not say read flat - left unread, or read only by luck: two of its bonds in one line, as a cage's
  // projection can leave them, epibatidine's - its H drawn in the widest gap round it and wedged instead, the way that says its
  // configuration; where that reads no surer, as placed)
  const flatOf = (ws: Wedge[], hs: { on: number; at: Point }[]) => {
    const fa: DrawnAtom[] = atoms.map(({ x, y, el, charge, hs: h }, i) => ({ x, y, el, ...(charge ? { charge } : {}), hs: h - hs.filter((q) => q.on === i).length }));
    const fb: DrawnBond[] = bonds.map(({ a, b, order, wedge, either }) => ({ a, b, order, ...(wedge ? { wedge } : {}), ...(either ? { either } : {}) }));
    hs.forEach((q) => {
      fa.push({ x: q.at.x, y: q.at.y, el: "H", hs: 0 });
      fb.push({ a: q.on, b: fa.length - 1, order: 1 });
    });
    for (const w of ws) {
      const to = w.to === -1 ? atoms.length + hs.findIndex((q) => q.on === w.from) : w.to;
      const i = fb.findIndex((b) => (b.a === w.from && b.b === to) || (b.b === w.from && b.a === to));
      if (i >= 0) fb[i] = { ...fb[i], wedge: { narrow: w.from, stereo: w.stereo } };
    }
    return { atoms: fa, bonds: fb };
  };
  // (where in the gap round `c` - about its middle `mid`, `gap` wide - its H stands clearest of every other atom, H and bond: the middle at
  // a bond's length where that is clear, else the place the farthest from them, turned within the gap up to 25 degrees short of its
  // bonds - an H laid on another label, or on a bond, reads as another's: GR-2.1.6, GR-4.3. Always a bond long: a shorter H's wedge,
  // its label's room taken off, reads as a speck)
  const clearestIn = (c: number, mid: number, gap: number): Point => {
    const at = atoms[c];
    const others = [...atoms.flatMap((a, i) => (i === c ? [] : [a])), ...hydrogens.map((q) => q.at)];
    const segs = bonds.filter(({ a, b }) => a !== c && b !== c).map(({ a, b }) => [atoms[a], atoms[b]] as const);
    const room = (p: Point) => Math.min(...others.map((o) => ownMath.hypot(o.x - p.x, o.y - p.y) / (H_CLEAR_ATOM * k)), ...segs.map(([u, v]) => toSegment(p, u, v) / (H_CLEAR_BOND * k)));
    const spot = (turn: number) => ({ x: at.x + k * ownMath.cos(mid + turn), y: at.y + k * ownMath.sin(mid + turn) });
    let best = { p: spot(0), r: room(spot(0)) };
    if (best.r >= 1) return best.p;
    const most = Math.max(0, gap / 2 - (25 * Math.PI) / 180);
    for (let deg = 5; deg <= 90; deg += 5) {
      const turn = (deg * Math.PI) / 180;
      if (turn > most + 1e-9) break;
      for (const t of [turn, -turn]) {
        const r = room(spot(t));
        if (r > best.r + 1e-9) best = { p: spot(t), r };
      }
    }
    return best.p;
  };
  const first = flatOf(wedges, hydrogens);
  const byLuck = new Set(unsureStereo(first.atoms, first.bonds).atoms);
  const readFirst = readStereo(first.atoms, first.bonds).tetra;
  // (a centre with an H placed already is as placed: its H is no other centre's, and a wedge on it says the centre)
  const says = (c: number, t: Tetrahedral) => {
    const r = readFirst.get(c);
    return !!r && sameConfiguration(r, t);
  };
  // (a centre of three bonds whose wedge stands in line with another of its bonds, within IN_LINE: read or not, a form the text grades
  // not acceptable - Brecher 2006, ST-1.2.4 - which a drawing of Meno's own is not to show)
  const inLine = (c: number) => {
    const near = bonds.flatMap(({ a, b }) => (a === c ? [b] : b === c ? [a] : []));
    if (near.length !== 3) return false;
    const way = (n: number) => ownMath.atan2(atoms[n].y - atoms[c].y, atoms[n].x - atoms[c].x);
    return wedges.some((w) => w.from === c && w.to >= 0 && near.some((n) => n !== w.to && apart(way(n), way(w.to)) > Math.PI - IN_LINE));
  };
  /** Whether the centre `c` reads as given, and surely, by a wedge or hashes on its H `h`: then so marked, its other wedges off. */
  const markedOnH = (c: number, t: Tetrahedral, h: { on: number; at: Point }): boolean => {
    const others = wedges.filter((w) => w.from !== c);
    for (const stereo of ["up", "down"] as const) {
      const ws = [...others, { from: c, to: -1, stereo }];
      const hs = [...hydrogens, h];
      const f = flatOf(ws, hs);
      const read = readStereo(f.atoms, f.bonds).tetra.get(c);
      const hIndex = atoms.length + hs.length - 1;
      if (!read || !sameConfiguration(read, t, (n) => (n === hIndex ? -1 : n))) continue;
      if (new Set(unsureStereo(f.atoms, f.bonds).atoms).has(c)) return false;
      wedges.splice(0, wedges.length, ...ws);
      hydrogens.push(h);
      return true;
    }
    return false;
  };
  for (const [c, t] of shown) {
    // (a centre with no H of its own gets none: drawn, it would have five bonds, which reads as no centre)
    const group = onH.get(c);
    if (hydrogens.some((q) => q.on === c) || (group == null && says(c, t) && !byLuck.has(c) && !inLine(c)) || atoms[c].hs < 1) continue;
    const at = atoms[c];
    const way = (n: number) => ownMath.atan2(atoms[n].y - at.y, atoms[n].x - at.x);
    const dirs = bonds.flatMap(({ a, b }) => (a === c ? [b] : b === c ? [a] : [])).map(way).sort((p, q) => p - q);
    const gaps = dirs.map((d, i) => ({ from: d, to: i + 1 < dirs.length ? dirs[i + 1] : dirs[0] + 2 * Math.PI }));
    // (the widest; beside a group left plain, the two gaps at its bond, the wider first)
    const beside = group == null ? gaps : gaps.filter((g) => [g.from, g.to].some((d) => apart(d, way(group)) < 1e-9));
    const widest = beside.sort((p, q) => q.to - q.from - (p.to - p.from)).slice(0, group == null ? 1 : 2);
    for (const { from, to } of widest) if (markedOnH(c, t, { on: c, at: clearestIn(c, (from + to) / 2, to - from) })) break;
  }
  return { wedges, hydrogens };
}
