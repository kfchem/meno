/**
 * Where a chair's groups and the links between chairs stand (docs/LAYOUT-2D.md, *Sugars and nucleosides*; docs/EDITOR-2D.md,
 * *Projections*): the one place that sets them, for Clean-up, for a SMILES drawn and for *Draw as chair*, so that none of them draws one
 * compound otherwise than another.
 *
 * Every bond from a ring atom of a chair stands exactly on its place's direction, axial or equatorial, so that the place can be told from
 * the drawing alone: a link's bond always, a free group's wherever its label can stand there. Each chair's ring and each group's first atom
 * stand where the chair puts them, and the link between two chairs runs along the two places it holds: the right-hand unit - a chain's reducing end -
 * stays; each unit further from it is moved, held level, with all beyond it, so that the link's atom sits one bond from each of its two ring
 * atoms. Which picture each unit is drawn in - as it stands, or turned over where its link would otherwise run straight through its atom or
 * fold back - is chosen where the units are laid out (./sugarChairs); a link whose angle is still out of `LINK_ANGLE` is said here.
 * Then, where a label meets a label, or a bond that is not its own, the free groups concerned turn about their ring atoms, apart, by the
 * least angle that clears them by the page's label clearance. A free group is turned only where its label could not stand otherwise, by
 * the least angle. Two free groups open the angle between their bonds by at most `PAIR_OPENING` degrees, half each; a free group whose
 * partner is a link's atom or bond, which is never turned, takes the whole opening alone, at most `GROUP_TURN` degrees from its place's
 * direction. A group is never turned to bend or open a link; a ring atom never moves; no bond changes its length. The turns are chosen
 * first by what stands on the chairs, then by each group whole and what stands around them: where turning alone does not clear a label,
 * a CH2OH is drawn the other way round on its bond, or a label of a group read the other way, HO for OH (`ChairsPlaced.reads`). What is
 * left is said (`ChairFault`): a structure laid out with one is drawn flat.
 *
 * A label is an atom's symbol, or its name, and its H where the page writes them: the page's one rule for where the H goes
 * (names `hydrogenSpot`, metrics `hydrogenWritten`) and the boxes the layout gives letters (names `nameBox`). The page's label clearance
 * is the workspace's first style's. Everything is decided by the units and the drawing's geometry, never by the atoms' order.
 */
import { bondFraction, DEFAULT_STYLE_CHOICE, styleOf } from "../chem/style";
import { hydrogenWritten } from "./metrics";
import { bondsFromRight, hydrogenSpot, isName, nameBox, rowSideFree, segmentMeetsBox, type Box, type LabelSide } from "./names";
import * as ownMath from "../ownMath";

/**
 * How far, in degrees, one bond of a chair may stand off the exact direction of its place: no bond of a chair is drawn, or read, as far off
 * its place as the next of the page's drawing directions, which stand 30 degrees apart. The same number is how far a bond drawn by hand may
 * stand off its place and still be read as on it (projections/chair `placeHeld`), so that Meno reads back what it draws when the depth is
 * lost. The layout turns a group so far only where its partner may not move (`chairsPlaced`).
 */
export const GROUP_TURN = 30;

/**
 * How far, in degrees, the angle between the bonds of two free groups whose labels meet is opened at most, half by each: as each of two
 * free groups has always turned at most 20 degrees.
 */
export const PAIR_OPENING = 40;

/** How fine the turns are tried, in degrees. */
const STEP = 0.25;

/** The angle at a link's atom between two chairs, in degrees, as the two places give it: never above `most` nor below `least`. */
export const LINK_ANGLE = { most: 150, least: 75 } as const;

/** Whether an angle at a link's atom, in degrees, is within `LINK_ANGLE`. */
export const linkAngleHeld = (deg: number) => deg >= LINK_ANGLE.least - 1e-6 && deg <= LINK_ANGLE.most + 1e-6;

/** The page's label clearance, as a share of a bond: the workspace's first style's. */
export const LABEL_CLEARANCE = (() => {
  const style = styleOf(DEFAULT_STYLE_CHOICE);
  return bondFraction(style.labelClearance, style);
})();

/** A drawing that holds chairs: every atom's place (y up), label, H and neighbours, a bond's length, and each chair's ring, C1 first and its ring O last. */
export type ChairPicture = {
  x: readonly number[];
  y: readonly number[];
  el: readonly string[];
  hs: readonly number[];
  neighbours: readonly (readonly number[])[];
  /** The side a label was set to run to by the chemist, where one was. */
  sides?: readonly (LabelSide | undefined)[];
  /**
   * The way a label was put to read (`Atom.reads`, the layout's `reads`): its H on that side of its row - HO for OH - where its bonds
   * leave that side free (names `rowSideFree`), as the page draws it; else as its bonds give it.
   */
  reads?: readonly (LabelSide | undefined)[];
  L: number;
  units: readonly (readonly number[])[];
  /**
   * Atoms beside the chairs that their labels are kept clear of too, and that never move: the rest of a drawing a chair is drawn into by
   * hand (a ring drawn flat, a chair that is no sugar's).
   */
  around?: readonly number[];
  /**
   * How far, in degrees, the bond to each group's first atom stands off its place already - turned clear before, a chair drawn by hand
   * earlier - the way a turn here counts (counterclockwise in `x`, `y`): it counts toward the group's turns. None where it is on it.
   */
  offPlace?: readonly (number | undefined)[];
  /** The links stand as they are drawn (*Draw as chair*, each chair drawn onto the drawing as it is): none is moved, nor said. */
  asDrawn?: boolean;
};

/** The chairs of a drawing placed (`chairsPlaced`): every atom's new place, the way each label reads, and what is left wrong. */
export type ChairsPlaced = { x: number[]; y: number[]; reads: (LabelSide | undefined)[]; faults: ChairFault[] };

/** What is left wrong on the chairs: two labels meeting, a label on a bond (`atoms`: the label's atom and the bond's two), a link out of its angles. */
export type ChairFault = { kind: "labels" | "label on bond" | "link"; atoms: number[] };

type Pt = { x: number; y: number };

const rad = (deg: number) => (deg * Math.PI) / 180;
/** `v` turned by `deg` degrees about `about` (the origin where none is given). */
const turned = (v: Pt, deg: number, about: Pt = { x: 0, y: 0 }): Pt => {
  if (!deg) return { x: v.x, y: v.y };
  const [c, s] = [ownMath.cos(rad(deg)), ownMath.sin(rad(deg))];
  const [dx, dy] = [v.x - about.x, v.y - about.y];
  return { x: about.x + (c * dx - s * dy), y: about.y + (s * dx + c * dy) };
};
/** `v` mirrored across the line through `p` and `q`. */
const mirroredAcross = (v: Pt, p: Pt, q: Pt): Pt => {
  const d = { x: q.x - p.x, y: q.y - p.y };
  const l = d.x * d.x + d.y * d.y || 1;
  const t = ((v.x - p.x) * d.x + (v.y - p.y) * d.y) / l;
  const foot = { x: p.x + t * d.x, y: p.y + t * d.y };
  return { x: 2 * foot.x - v.x, y: 2 * foot.y - v.y };
};
const angleAt = (u: Pt, v: Pt) => (ownMath.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / (ownMath.hypot(u.x, u.y) * ownMath.hypot(v.x, v.y))))) * 180) / Math.PI;
/** A tuple compared in order. */
const before = (p: readonly number[], q: readonly number[]) => {
  for (let i = 0; i < Math.min(p.length, q.length); i++) if (Math.abs(p[i] - q[i]) > 1e-9) return p[i] - q[i];
  return p.length - q.length;
};

/** A group on a chair a turn may move: its ring atom, its first atom, and every atom hanging from it (the first among them). */
type Group = { at: number; first: number; atoms: number[] };

/**
 * The chairs of `p` with their links joined and their groups turned clear, as said in the module: every atom's new place, and what is left
 * wrong (none, where the chairs are clear).
 */
export function chairsPlaced(p: ChairPicture): ChairsPlaced {
  const x = [...p.x];
  const y = [...p.y];
  const reads = p.x.map((_, a) => p.reads?.[a]);
  if (!p.units.length) return { x, y, reads, faults: [] };
  const { units, unitOf, ringIndex, links, groups, scope, hanging } = chairsOf(p);
  // 1. Each link joined along its two places, from the right-hand unit outward: its far unit, and all beyond it, moved
  const linkFaults: ChairFault[] = [];
  const reached = new Set([0]);
  const pending = p.asDrawn ? [] : [...links];
  for (; !p.asDrawn; ) {
    const next = pending
      .filter((l) => reached.has(unitOf.get(l.ends[0])!) !== reached.has(unitOf.get(l.ends[1])!))
      .map((l) => {
        const near = reached.has(unitOf.get(l.ends[0])!) ? l.ends[0] : l.ends[1];
        return { l, near, far: near === l.ends[0] ? l.ends[1] : l.ends[0] };
      })
      .sort((a, b) => before([unitOf.get(a.near)!, ringIndex.get(a.near)!], [unitOf.get(b.near)!, ringIndex.get(b.near)!]))[0];
    if (!next) {
      // (a unit no link reaches from the first: the next by the order, on its own)
      const left = units.findIndex((_, u) => !reached.has(u));
      if (left < 0 || !pending.length) break;
      reached.add(left);
      continue;
    }
    const { l, near, far } = next;
    pending.splice(pending.indexOf(l), 1);
    reached.add(unitOf.get(far)!);
    const side = hanging(l.at, far, new Set([l.at]));
    if (side.includes(near)) {
      // (the chain closes on itself: nothing is moved)
      linkFaults.push({ kind: "link", atoms: [near, l.at, far] });
      continue;
    }
    // (each of the link's bonds along its place, one bond long)
    const along = (v: Pt) => {
      const len = ownMath.hypot(v.x, v.y) || 1;
      return { x: (v.x / len) * p.L, y: (v.y / len) * p.L };
    };
    const un = along({ x: x[l.at] - x[near], y: y[l.at] - y[near] });
    const uf = along({ x: x[l.at] - x[far], y: y[l.at] - y[far] });
    if (!linkAngleHeld(angleAt({ x: -un.x, y: -un.y }, { x: -uf.x, y: -uf.y }))) linkFaults.push({ kind: "link", atoms: [near, l.at, far] });
    const o = { x: x[near] + un.x, y: y[near] + un.y };
    const shift = { x: o.x - uf.x - x[far], y: o.y - uf.y - y[far] };
    x[l.at] = o.x;
    y[l.at] = o.y;
    for (const a of side) {
      x[a] += shift.x;
      y[a] += shift.y;
    }
  }

  // 2. Each label clear of every other and of every bond not its own: groups turned apart as they stand on the chairs, then as they
  //    stand whole - a CH2OH drawn the other way round on its bond where turns do not clear it - and last a group's label read the other
  //    way where nothing else does
  const exact = { x: [...x], y: [...y] };
  const turns = groups.map(() => 0);
  const mirrored = groups.map(() => false);
  // (how far each group stands off its place already, turned before - none in a chair just laid out - which counts toward its turns)
  const off = groups.map((g) => p.offPlace?.[g.first] ?? 0);
  const around = [...new Set(p.around ?? [])].filter((a) => !scope.includes(a));
  const all = [...scope, ...around];
  const { ownerOf, keys } = withKeys(p, { units, unitOf, ringIndex, groups, scope: all }, exact.x, exact.y);
  const placeAll = (t: readonly number[], m: readonly boolean[] = mirrored) => {
    const px = [...exact.x];
    const py = [...exact.y];
    groups.forEach((g, k) => {
      if (!t[k] && !m[k]) return;
      const c = { x: exact.x[g.at], y: exact.y[g.at] };
      const f = { x: exact.x[g.first], y: exact.y[g.first] };
      for (const a of g.atoms) {
        const v0 = { x: exact.x[a], y: exact.y[a] };
        const v = turned(m[k] && a !== g.first ? mirroredAcross(v0, c, f) : v0, t[k], c);
        px[a] = v.x;
        py[a] = v.y;
      }
    });
    return { px, py };
  };
  // (the turns are chosen first by what stands on the chairs - the ring atoms, the links and each group's first atom - and the bonds
  // between them, so that a chair is turned alike however what hangs further out was drawn; then by all of it)
  const onChairs = [...new Set([...units.flat(), ...links.map((l) => l.at), ...groups.map((g) => g.first)])];
  // (the atoms off the chairs that are never turned: a link's, and one that leads on to a ring - a unit still drawn flat beside a chair
  //  drawn by hand, an aglycone)
  const held = new Set([...links.map((l) => l.at), ...scope.filter((a) => !unitOf.has(a) && !ownerOf.has(a) && p.neighbours[a].some((b) => unitOf.has(b)))]);
  const name = (f: ChairFault) => f.kind + ":" + f.atoms.join(",");
  // (who turns for a fault - the group each side is in where it is a free group - and how far at most from its place: a group alone
  //  whose partner is such an atom or its bond, never turned, takes the whole opening, at most GROUP_TURN; else each of two free groups
  //  half of PAIR_OPENING, and a group whose partner is no group's - a ring atom's label, a ring bond - as much)
  const moversOf = (f: ChairFault) => {
    const [a, ...rest] = f.atoms;
    const otherOwner =
      f.kind === "labels"
        ? ownerOf.get(rest[0])
        : (() => {
            const [q, r] = rest;
            const k = ownerOf.get(q) ?? ownerOf.get(r);
            if (k == null) return undefined;
            const g = groups[k];
            const inside = (v: number) => v === g.at || g.atoms.includes(v);
            return inside(q) && inside(r) ? k : undefined;
          })();
    const movers = [...new Set([ownerOf.get(a), otherOwner].filter((k): k is number => k != null))];
    const partnerFixed =
      movers.length === 1 &&
      (ownerOf.get(a) === movers[0] ? (f.kind === "labels" ? held.has(rest[0]) : rest.some((v) => held.has(v))) : held.has(a));
    return { movers, most: partnerFixed ? GROUP_TURN : PAIR_OPENING / 2 };
  };
  const within = (k: number, t: number, most: number) => Math.abs(t + off[k]) <= most + 1e-9;
  // (the way group `k` turns away from the other side of fault `f`, the drawing as `now` has it: `own`, the atom of the fault that
  //  turns with it; by default its first atom)
  const awayOf = (f: ChairFault, k: number, now: { px: readonly number[]; py: readonly number[] }, own = false) => {
    const [a, ...rest] = f.atoms;
    const g = groups[k];
    const pt = (v: number): Pt => ({ x: now.px[v], y: now.py[v] });
    const onBond = () => nearestOn(pt(a), pt(rest[0]), pt(rest[1]));
    const mine = ownerOf.get(a) === k;
    const q = mine ? (f.kind === "labels" ? pt(rest[0]) : onBond()) : pt(a);
    const from = !own ? pt(g.first) : mine ? pt(a) : f.kind === "labels" ? pt(rest[0]) : onBond();
    const c = pt(g.at);
    const v = { x: from.x - c.x, y: from.y - c.y };
    const w = { x: q.x - c.x, y: q.y - c.y };
    return v.x * w.y - v.y * w.x > 0 ? -1 : 1;
  };
  const faultsAt = (px: readonly number[], py: readonly number[]) => labelFaults(p, px, py, onChairs, keys, reads, true);
  const tried = new Set<string>();
  let now = placeAll(turns);
  for (let round = 0; round < 8 * (groups.length + 1); round++) {
    const found = faultsAt(now.px, now.py);
    const f = found.find((g) => !tried.has(name(g)));
    if (!f) break;
    const { movers, most } = moversOf(f);
    if (!movers.length) {
      tried.add(name(f));
      continue;
    }
    // (each away from the other: from the other label, or the nearest point of the bond)
    const signs = movers.map((k) => awayOf(f, k, now));
    const had = new Set(found.map(name));
    let done = false;
    for (let by = STEP; by <= 2 * GROUP_TURN + 1e-9 && !done; by += STEP) {
      const t = [...turns];
      movers.forEach((k, i) => (t[k] += signs[i] * by));
      if (movers.some((k) => !within(k, t[k], most))) break;
      const tryAt = placeAll(t);
      const after = faultsAt(tryAt.px, tryAt.py).map(name);
      if (after.includes(name(f)) || after.some((n) => !had.has(n))) continue;
      movers.forEach((k) => (turns[k] = t[k]));
      now = tryAt;
      done = true;
    }
    if (!done) tried.add(name(f));
  }
  // (then what is left as the groups stand whole - a CH2OH's O against a label - and against what is around the chairs: each fault
  //  turned apart by the least turn that clears it, either way; where none does, a CH2OH of it drawn the other way round on its bond;
  //  and where that does not, a label of it that is a group's and has an H read the other way, HO for OH - never one whose side the
  //  chemist set - its group turned the least that clears it then; each taken only where it adds no fault and brings no two labels
  //  that meet closer)
  type Reads = (LabelSide | undefined)[];
  const whole = (px: readonly number[], py: readonly number[], r: readonly (LabelSide | undefined)[]) => labelFaults(p, px, py, all, keys, r);
  let found = whole(now.px, now.py, reads);
  const left = new Set<string>();
  for (let round = 0; round < 8 * (groups.length + 1) && found.length; round++) {
    const f = found.find((g) => !left.has(name(g)));
    if (!f) break;
    const had = new Set(found.map(name));
    // (two labels that meet and stay so never closer than they were)
    const meeting = found.filter((g) => g.kind === "labels" && g !== f).map((g) => g.atoms);
    const gapsAt = (px: readonly number[], py: readonly number[], r: Reads) =>
      meeting.map(([a, b]) => boxesGap(labelBoxes(p, px, py, a, r[a]), labelBoxes(p, px, py, b, r[b])));
    const gapsBefore = gapsAt(now.px, now.py, reads);
    const clears = (t: readonly number[], m: readonly boolean[], r: Reads) => {
      const at = placeAll(t, m);
      const after = whole(at.px, at.py, r);
      const names = after.map(name);
      if (names.includes(name(f)) || names.some((n) => !had.has(n))) return null;
      return gapsAt(at.px, at.py, r).some((g, i) => g < gapsBefore[i] - 1e-9) ? null : { t, m, r, at, after };
    };
    const { movers, most } = moversOf(f);
    // (the least turn of the movers, either way, from `m` and `r` - group `k` alone where given, at most `limit` off its place)
    const leastTurn = (ks: readonly number[], limit: number, m: readonly boolean[], r: Reads, from = 0) => {
      const ways = ks.length === 1 ? [[1], [-1]] : [[1, 1], [1, -1], [-1, 1], [-1, -1]];
      for (let by = from; by <= 2 * GROUP_TURN + 1e-9; by += STEP) {
        for (const w of by ? ways : [ways[0]]) {
          const t = [...turns];
          ks.forEach((k, i) => (t[k] += w[i] * by));
          if (ks.some((k) => !within(k, t[k], limit))) continue;
          const c = clears(t, m, r);
          if (c) return c;
        }
      }
      return null;
    };
    // (a CH2OH of it the other way round on its bond first, which keeps every bond of the chairs on its place; then the least turn; then
    //  the two together)
    const owners = [...new Set(f.atoms.map((a) => ownerOf.get(a)).filter((k): k is number => k != null))].filter((k) => !mirrored[k] && mirrorable(p, groups[k]));
    const over = (k: number) => mirrored.map((v, j) => v || j === k);
    let done: ReturnType<typeof clears> = null;
    for (const k of owners) done ??= clears(turns, over(k), reads);
    if (!done && movers.length) done = leastTurn(movers, most, mirrored, reads, STEP);
    for (const k of owners) done ??= leastTurn([k], movers.includes(k) ? most : PAIR_OPENING / 2, over(k), reads, STEP);
    const readers = (f.kind === "labels" ? f.atoms : [f.atoms[0]]).filter((r) => ownerOf.has(r) && readsOther(p, now.px, now.py, r, reads));
    for (const a of readers) {
      if (done) break;
      const k = ownerOf.get(a)!;
      const r = [...reads];
      r[a] = readsOther(p, now.px, now.py, a, reads);
      done = leastTurn([k], movers.includes(k) ? most : PAIR_OPENING / 2, mirrored, r);
    }
    if (!done) {
      left.add(name(f));
      continue;
    }
    done.t.forEach((v, k) => (turns[k] = v));
    done.m.forEach((v, k) => (mirrored[k] = v));
    done.r.forEach((v, a) => (reads[a] = v));
    now = done.at;
    found = done.after;
  }
  return { x: now.px, y: now.py, reads, faults: [...linkFaults, ...labelFaults(p, now.px, now.py, all, keys, reads)] };
}

/** The chairs of a drawing as the turns see them: the units in their order, the links, the free groups, and the atoms the check covers. */
function chairsOf(p: ChairPicture) {
  const mean = (r: readonly number[], v: readonly number[]) => r.reduce((s, a) => s + v[a], 0) / r.length;
  // (the units from the right-hand one - a chain's reducing end - leftward, then downward: by the drawing, never the atoms' order)
  const units = [...p.units].sort((r, s) => before([-mean(r, p.x), -mean(r, p.y)], [-mean(s, p.x), -mean(s, p.y)]));
  const unitOf = new Map<number, number>();
  const ringIndex = new Map<number, number>();
  units.forEach((r, u) => r.forEach((a, i) => (unitOf.set(a, u), ringIndex.set(a, i))));
  // (the atoms the chairs reach: what is checked)
  const reach = new Set<number>(units.flat());
  for (const a of [...reach]) for (const b of p.neighbours[a]) reach.add(b);
  // links: an atom off the rings bound to two of them, of two units
  const links = [...reach].flatMap((a) => {
    if (unitOf.has(a) || p.neighbours[a].length !== 2) return [];
    const [r, s] = p.neighbours[a];
    return unitOf.has(r) && unitOf.has(s) && unitOf.get(r) !== unitOf.get(s) ? [{ at: a, ends: [r, s] as [number, number] }] : [];
  });
  const isLink = new Set(links.map((l) => l.at));
  // what hangs from `first` away from `at`
  const hanging = (at: number, first: number, stop: ReadonlySet<number> = new Set()) => {
    const out = [first];
    const seen = new Set([at, first]);
    for (let h = 0; h < out.length; h++) {
      for (const n of p.neighbours[out[h]]) {
        if (seen.has(n) || stop.has(n)) continue;
        seen.add(n);
        out.push(n);
      }
    }
    return out;
  };
  // free groups: what hangs is a tree that reaches no ring
  const groups: Group[] = [];
  units.forEach((ring) => {
    for (const at of ring) {
      for (const first of p.neighbours[at]) {
        if (unitOf.has(first) || isLink.has(first)) continue;
        const atoms = hanging(at, first);
        const own = new Set(atoms);
        const edges = atoms.reduce((s, a) => s + p.neighbours[a].filter((b) => own.has(b) && b > a).length, 0);
        if (atoms.some((a) => unitOf.has(a)) || edges !== atoms.length - 1) continue;
        groups.push({ at, first, atoms });
      }
    }
  });
  for (const g of groups) for (const a of g.atoms) reach.add(a);
  return { units, unitOf, ringIndex, links, groups, scope: [...reach], hanging };
}

/**
 * Each atom the check covers, in a fixed order - its unit, its ring atom, how many bonds out, the way it points from its ring atom - and
 * the free group each atom is in: by the drawing and the units, never the atoms' order.
 */
function withKeys(
  p: ChairPicture,
  c: Pick<ReturnType<typeof chairsOf>, "units" | "unitOf" | "ringIndex" | "groups" | "scope">,
  x: readonly number[],
  y: readonly number[],
) {
  const { units, unitOf, ringIndex, groups, scope } = c;
  const ownerOf = new Map<number, number>();
  const out = new Map<number, number>();
  groups.forEach((g, k) => {
    out.set(g.first, 1);
    for (const a of g.atoms) {
      ownerOf.set(a, k);
      for (const b of p.neighbours[a]) if (g.atoms.includes(b) && !out.has(b)) out.set(b, out.get(a)! + 1);
    }
  });
  const keyOf = (a: number): number[] => {
    if (unitOf.has(a)) return [unitOf.get(a)!, ringIndex.get(a)!, 0, 0];
    const k = ownerOf.get(a);
    const at = k != null ? groups[k].at : p.neighbours[a].find((b) => unitOf.has(b));
    const o = units[0][0];
    if (at == null) return [units.length, 0, 0, Math.round((x[a] - x[o]) * 1e6), Math.round((y[a] - y[o]) * 1e6)];
    return [unitOf.get(at)!, ringIndex.get(at)!, out.get(a) ?? 1, Math.round(ownMath.atan2(y[a] - y[at], x[a] - x[at]) * 1e6)];
  };
  return { scope, ownerOf, keys: new Map(scope.map((a) => [a, keyOf(a)])) };
}

/**
 * The faults on the chairs of a drawing as it stands, nothing turned (`ChairFault`): a label on a label, or on a bond not its own - nearer
 * than `clearance`, a share of a bond, the page's unless given; 0, one that lies on the other.
 */
export function chairFaults(p: ChairPicture, clearance: number = LABEL_CLEARANCE): ChairFault[] {
  if (!p.units.length) return [];
  const { scope, keys } = withKeys(p, chairsOf(p), p.x, p.y);
  return labelFaults(p, p.x, p.y, scope, keys, p.reads ?? [], false, clearance);
}

/** The point of the segment from `p` to `q` nearest `a`. */
function nearestOn(a: Pt, p: Pt, q: Pt): Pt {
  const d = { x: q.x - p.x, y: q.y - p.y };
  const l = d.x * d.x + d.y * d.y || 1;
  const t = Math.max(0, Math.min(1, ((a.x - p.x) * d.x + (a.y - p.y) * d.y) / l));
  return { x: p.x + t * d.x, y: p.y + t * d.y };
}

/**
 * Whether a group may be drawn the other way round on its bond - mirrored across the line of its bond to its ring atom, the same group
 * seen turned half a turn about that bond: a CH2X whose X ends there (a CH2OH), whose first atom, with two H, is no centre and holds
 * no double bond to its ring atom, so that the compound reads the same either way.
 */
function mirrorable(p: ChairPicture, g: Group): boolean {
  return g.atoms.length === 2 && (p.hs[g.first] ?? 0) >= 2 && p.neighbours[g.first].length === 2;
}

/** Whether an atom carries a label on the page: anything but a bare carbon or a star. */
const labelled = (el: string) => el !== "C" && el !== "*";

/** The ways an atom's bonds leave it where it stands at `px`, `py`, as unit vectors. */
function waysOf(p: ChairPicture, px: readonly number[], py: readonly number[], a: number): Pt[] {
  return p.neighbours[a].map((b) => {
    const d = ownMath.hypot(px[b] - px[a], py[b] - py[a]) || 1;
    return { x: (px[b] - px[a]) / d, y: (py[b] - py[a]) / d };
  });
}

/** Where the page writes an atom's H, from the atom, in bonds: on its row on the side it is put to read where that is free, else as its bonds and the chemist's side give it. */
function hydrogenAt(ways: readonly Pt[], side: LabelSide | undefined, read: LabelSide | undefined): Pt {
  return !side && read && rowSideFree(ways, read) ? hydrogenSpot(ways, read) : hydrogenSpot(ways, side);
}

/**
 * The other way atom `a`'s label may be put to read, where it stands at `px`, `py`: an element's label with H, written beside its symbol
 * on its row, whose side nobody set - HO for OH, HOH2C for CH2OH - where its bonds leave that side of its row free, as the page then
 * draws it (names `rowSideFree`). None for any other label.
 */
function readsOther(p: ChairPicture, px: readonly number[], py: readonly number[], a: number, reads: readonly (LabelSide | undefined)[]): LabelSide | undefined {
  if (!labelled(p.el[a]) || isName(p.el[a]) || !((p.hs[a] ?? 0) > 0) || p.sides?.[a] || !p.neighbours[a].length) return undefined;
  const ways = waysOf(p, px, py, a);
  const h = hydrogenAt(ways, undefined, reads[a]);
  if (Math.abs(h.y) > 1e-9) return undefined;
  const other = h.x < 0 ? "right" : "left";
  return rowSideFree(ways, other) ? other : undefined;
}

/** The boxes an atom's label takes on the page, where it stands at `px`, `py` and reads as `read` says: its symbol or name, and its H with its count. */
function labelBoxes(p: ChairPicture, px: readonly number[], py: readonly number[], a: number, read?: LabelSide): Box[] {
  const ways = waysOf(p, px, py, a);
  const side = p.sides?.[a];
  const abs = (b: Box, at: Pt = { x: 0, y: 0 }): Box => ({ x0: px[a] + (at.x + b.x0) * p.L, x1: px[a] + (at.x + b.x1) * p.L, y0: py[a] + (at.y + b.y0) * p.L, y1: py[a] + (at.y + b.y1) * p.L });
  const el = p.el[a];
  if (isName(el)) return [abs(nameBox(el, side === "left" || (side !== "right" && bondsFromRight(ways)), side === "above" || side === "below" ? side : undefined, ways))];
  const out = [abs(nameBox(el, false))];
  const hs = p.hs[a] ?? 0;
  if (hs > 0 && (ways.length || side)) {
    const w = hydrogenWritten(hydrogenAt(ways, side, read), hs);
    const h = nameBox("H", false);
    out.push(abs({ ...h, x1: h.x1 + (hs > 1 ? 0.28 : 0) }, w));
  }
  return out;
}

/**
 * The labels of `scope` that meet another label, or a bond not their own, by less than the page's label clearance: each once, in the order
 * of `keys` (the chairs' own order of their atoms). A label's H goes where its bonds, all of them, put it.
 */
/** The gap between two labels' boxes: the least, over their boxes, of how far apart they stand along x or y; below 0 where they meet. */
function boxesGap(us: readonly Box[], vs: readonly Box[]): number {
  let gap = Infinity;
  for (const u of us) for (const v of vs) gap = Math.min(gap, Math.max(v.x0 - u.x1, u.x0 - v.x1, v.y0 - u.y1, u.y0 - v.y1));
  return gap;
}

function labelFaults(
  p: ChairPicture,
  px: readonly number[],
  py: readonly number[],
  scope: readonly number[],
  keys: ReadonlyMap<number, number[]>,
  /** The way each label reads (`ChairPicture.reads`). */
  reads: readonly (LabelSide | undefined)[] = p.reads ?? [],
  /** Only the bonds between atoms of `scope`. */
  closed = false,
  clearance: number = LABEL_CLEARANCE,
): ChairFault[] {
  const c = clearance * p.L;
  const inScope = new Set(scope);
  const marked = scope.filter((a) => labelled(p.el[a]));
  const boxes = new Map(marked.map((a) => [a, labelBoxes(p, px, py, a, reads[a])]));
  const out: { f: ChairFault; key: number[] }[] = [];
  const keyOf = (a: number) => keys.get(a) ?? [Infinity];
  for (const [i, a] of marked.entries()) {
    for (const b of marked.slice(i + 1)) {
      if (p.neighbours[a].includes(b)) continue;
      if (boxesGap(boxes.get(a)!, boxes.get(b)!) >= c - 1e-9) continue;
      const [s, t] = before(keyOf(a), keyOf(b)) <= 0 ? [a, b] : [b, a];
      out.push({ f: { kind: "labels", atoms: [s, t] }, key: [...keyOf(s), ...keyOf(t)] });
    }
  }
  // (a bond's own end under a label is the label's: the bond stops short of it there)
  const trim = 0.3 * p.L;
  for (const q of scope) {
    for (const r of p.neighbours[q]) {
      if ((r < q && inScope.has(r)) || (closed && !inScope.has(r))) continue;
      const len = ownMath.hypot(px[r] - px[q], py[r] - py[q]) || 1;
      const d = { x: (px[r] - px[q]) / len, y: (py[r] - py[q]) / len };
      const s0 = labelled(p.el[q]) ? Math.min(trim, len / 2) : 0;
      const s1 = labelled(p.el[r]) ? Math.min(trim, len / 2) : 0;
      const from = { x: px[q] + d.x * s0, y: py[q] + d.y * s0 };
      const to = { x: px[r] - d.x * s1, y: py[r] - d.y * s1 };
      for (const a of marked) {
        if (a === q || a === r) continue;
        const meets = boxes.get(a)!.some((b) => segmentMeetsBox(from, to, { x0: b.x0 - c, x1: b.x1 + c, y0: b.y0 - c, y1: b.y1 + c }));
        if (!meets) continue;
        const [s, t] = before(keyOf(q), keyOf(r)) <= 0 ? [q, r] : [r, q];
        out.push({ f: { kind: "label on bond", atoms: [a, s, t] }, key: [...keyOf(a), ...keyOf(s), ...keyOf(t)] });
      }
    }
  }
  return out.sort((u, v) => before(u.key, v.key)).map((o) => o.f);
}
