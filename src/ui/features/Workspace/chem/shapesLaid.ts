/**
 * A centre of five or six donors whose shape is stated whole (lib/chem/perception/polyhedral) - in a drawing by its wedges, in a SMILES by
 * its `@OH` or `@TB`, in 3D by where its atoms are - laid out in the form a chemist draws it in (Brecher 2006, ST-2.9 to ST-2.11; lib/chem/perception/shapeDrawn
 * `usualForm`): an octahedron as an upright line in the page with two hashed bonds above and two solid below, a
 * trigonal bipyramid about its upright axis, a square pyramid under its upright apex. docs/LAYOUT-2D.md, *A metal with five or six bonds*.
 *
 * Six donors the layout has set on three lines through the centre, each across from the one it is stated to be, stay where they are,
 * chelate rings and all: of the ways the form lies on those lines, half state the one hand and half its mirror image, so the wedges alone
 * say which. Elsewhere each ligand is taken to its places in the form: turned about the centre, a chelate's ring closed again between its two
 * bonds with the rest of it as it was. A macrocycle that holds the centre in its square - a porphyrin, cyclam - stays the square it is laid out as, in plain
 * bonds, and what else the centre holds is on a solid wedge and a hashed one across from it, or on a solid one alone (`onSquare`). What
 * cannot be so laid out is left to the caller, null: never another arrangement.
 *
 * Pure.
 */
import { byStructure } from "../../../../lib/layout/ranks";
import type { Layout2D, LayoutInput } from "../../../../lib/layout/engine";
import { perceive } from "../../../../lib/layout/perceive";
import { comparedTo, mirrored, rotationsOf, type Polyhedral } from "../../../../lib/chem/perception/polyhedral";
import { shapeDrawn, usualForm, type Spoke } from "../../../../lib/chem/perception/shapeDrawn";
import * as ownMath from "../../../../lib/ownMath";

/** A centre to be laid out in its form, its atoms by the layout's: `propeller`, an octahedron drawn down its threefold axis, kept so; `drawn`, by the chemist - one not laid out so is refused, where one a text gives is drawn without its hand. */
export type ShapeToLay = Polyhedral & { propeller?: true; drawn?: true };

type Pt = { x: number; y: number };
const RAD = Math.PI / 180;
/** `t`, in degrees, as the nearest to nought of its turns. */
const near0 = (t: number) => t - 360 * Math.round(t / 360);
/** How far off its line, in degrees, a donor the layout has set on one lies at the most. */
const ON_LINE = 3;

/** Each donor's bond in the form, by donor: where it points, in degrees, and its kind. */
type Placed = Map<number, Spoke>;

/** The atoms `from` reaches in `near` with none of `without` passed. */
export function reached(near: readonly (readonly number[])[], from: number, without: ReadonlySet<number>): Set<number> {
  const seen = new Set([from]);
  for (const todo = [from]; todo.length; )
    for (const v of near[todo.pop()!])
      if (!without.has(v) && !seen.has(v)) {
        seen.add(v);
        todo.push(v);
      }
  return seen;
}

/** `laid` with the centre `shape` in its form, its wedges on it; null where it cannot be. `alone`: the one such centre there is, so that the whole may be turned upright. */
export function shapeLaid(input: LayoutInput, shape: ShapeToLay, laid: Layout2D, alone: boolean): Layout2D | null {
  const m = shape.metal;
  // (drawn in perspective: its ligands have places of their own)
  if (laid.depth[m] != null || shape.sites.some((d) => laid.depth[d] != null || input.atoms[d].el === "*")) return null;
  const single = new Set(input.bonds.flatMap((b) => (b.order === 1 && (b.a === m || b.b === m) ? [b.a === m ? b.b : b.a] : [])));
  const clear = (at: Placed) => [...at].every(([d, s]) => s.kind === "plain" || single.has(d));
  const wedged = (l: Layout2D, at: Placed): Layout2D => ({
    ...l,
    wedges: [...l.wedges.filter((w) => w.from !== m && !(w.to === m && shape.sites.includes(w.from))), ...[...at].flatMap(([d, { kind }]) => (kind === "up" || kind === "down" ? [{ from: m, to: d, stereo: kind }] : []))],
  });

  const lines = shape.shape === "OC-6" ? onLines(shape, laid, clear) : null;
  if (lines) {
    const done = wedged(laid, lines.at);
    // (the line in the page upright, the solid bonds below, where nothing else is laid out to stand another way)
    return lines.off && alone && !laid.reads && laid.depth.every((z) => z == null) ? turnedRound(done, m, -lines.off) : done;
  }
  const square = onSquare(input, shape, laid);
  if (square && clear(square.at)) return wedged(square.over ? turnedOver(laid) : laid, square.at);
  const moved = taken(input, shape, laid, clear);
  return moved && wedged(moved.laid, moved.at);
}

/** The form on the three lines the layout has set six donors on, stating the arrangement asked: `off`, how far, in degrees, it is turned from upright, the least there is. Null where they lie on none, or no turn states it. */
function onLines(shape: ShapeToLay, laid: Layout2D, clear: (at: Placed) => boolean): { at: Placed; off: number } | null {
  const angle = (d: number) => ownMath.atan2(laid.y[d] - laid.y[shape.metal], laid.x[d] - laid.x[shape.metal]) / RAD;
  const form = usualForm("OC-6", shape.propeller);
  const first = angle(shape.sites[0]) - 30;
  const tilt = first - 60 * Math.round(first / 60);
  const ways = [0, 180, 60, -60, 120, -120].flatMap((turn) => {
    const sites = form.map((s) => shape.sites.find((d) => Math.abs(near0(angle(d) - s.angle - turn - tilt)) < ON_LINE));
    if (sites.some((d) => d == null) || comparedTo(shape, { shape: "OC-6", sites: sites as number[] }) !== "same") return [];
    const at: Placed = new Map(form.map((s, c) => [sites[c]!, s]));
    return clear(at) ? [{ at, off: turn }] : [];
  });
  return ways[0] ?? null;
}

/**
 * The bonds of a centre whose macrocycle's four donors are laid out square round it, and one other ligand or two: the four plain, the others
 * a solid wedge and a hashed one, as they read back the arrangement stated (lib/chem/perception/shapeDrawn). `over`: only with the whole
 * drawing seen from behind, as one other ligand, on its solid wedge, lies over the ring's one face and not its other. Null where they
 * are not laid out so, or read as another arrangement either way.
 */
function onSquare(input: LayoutInput, shape: ShapeToLay, laid: Layout2D): { at: Placed; over: boolean } | null {
  const m = shape.metal;
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  const ring = shape.sites.map((d) => reached(near, d, new Set([m]))).map((of) => shape.sites.filter((d) => of.has(d))).find((held) => held.length === 4);
  if (!ring) return null;
  const angle = (d: number) => ownMath.atan2(laid.y[d] - laid.y[m], laid.x[d] - laid.x[m]) / RAD;
  const others = shape.sites.filter((d) => !ring.includes(d));
  for (const over of [false, true]) {
    for (const solid of others) {
      const at: Placed = new Map(shape.sites.map((d) => [d, { angle: over ? 180 - angle(d) : angle(d), kind: ring.includes(d) ? "plain" : d === solid ? "up" : "down" }]));
      const read = shapeDrawn([...at.values()]);
      if (read && comparedTo(shape, { shape: read.shape, sites: read.sites.map((i) => shape.sites[i]) }) === "same") return { at, over };
    }
  }
  return null;
}

/** `laid` seen from behind: left for right, and every wedge the other. */
function turnedOver(laid: Layout2D): Layout2D {
  const reads = laid.reads?.map((side) => (side === "left" ? "right" : side === "right" ? "left" : side));
  return {
    ...laid,
    x: laid.x.map((x) => -x),
    ...(reads ? { reads } : {}),
    wedges: laid.wedges.map((w) => ({ ...w, stereo: w.stereo === "up" ? "down" : "up" })),
    hydrogens: laid.hydrogens.map((h) => ({ ...h, at: { x: -h.at.x, y: h.at.y } })),
  };
}

/** `laid` turned about its atom `m` by `deg`, in the page: every wedge on it says what it said. */
export function turnedRound(laid: Layout2D, m: number, deg: number): Layout2D {
  const [c, s] = [ownMath.cos(deg * RAD), ownMath.sin(deg * RAD)];
  const [ox, oy] = [laid.x[m], laid.y[m]];
  const to = ({ x, y }: Pt) => ({ x: ox + (x - ox) * c - (y - oy) * s, y: oy + (x - ox) * s + (y - oy) * c });
  const at = laid.x.map((x, i) => to({ x, y: laid.y[i] }));
  return { ...laid, x: at.map((p) => p.x), y: at.map((p) => p.y), hydrogens: laid.hydrogens.map((h) => ({ ...h, at: to(h.at) })) };
}

/**
 * `laid` with each ligand of the centre taken to its places in the form, and those places. Of the ways the shape's rotations give, each
 * stating the arrangement: chelates on neighbouring bonds; then a bipyramid from above; then the largest ligand in the page at a bipyramid's middle; then the first by
 * the structure alone (lib/layout/ranks), so that one compound has one drawing. Null where a ligand holds three donors or more, or a
 * chelate's ring does not close between two of the form's bonds.
 */
function taken(input: LayoutInput, shape: ShapeToLay, laid: Layout2D, clear: (at: Placed) => boolean): { laid: Layout2D; at: Placed } | null {
  const m = shape.metal;
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  const reach = new Map(shape.sites.map((d) => [d, reached(near, d, new Set([m]))]));
  const units = [...new Set(shape.sites.map((d) => shape.sites.filter((e) => reach.get(d)!.has(e)).join()))].map((k) => k.split(",").map(Number));
  if (units.some((u) => u.length > 2)) return null;
  const form = usualForm(shape.shape, shape.propeller);
  const order = byStructure(perceive(input));
  const ranked = [...shape.sites].sort(order);
  const gap = (at: Placed, [p, q]: readonly number[]) => Math.abs(near0(at.get(p)!.angle - at.get(q)!.angle));
  // (a bipyramid from above or, where that sets its chelates' bonds nearer each other, from below: solid for hashed, its mirror image's corners)
  const seen = [{ from: shape.sites, form }];
  if (shape.shape === "TBPY-5") seen.push({ from: mirrored(shape).sites, form: form.map((s) => ({ ...s, kind: s.kind === "up" ? "down" : s.kind === "down" ? "up" : s.kind })) });
  const ways = seen.flatMap(({ from, form }, below) => rotationsOf(shape.shape).flatMap((turn) => {
    const sites = turn.map((i) => from[i]);
    const at: Placed = new Map(sites.map((d, c) => [d, form[c]]));
    const wide = units.filter((u) => u.length === 2).map((u) => gap(at, u));
    if (!clear(at) || wide.some((g) => g > 91)) return [];
    // (each worth less than any before it: the chelates' bonds near each other, the size of the ligand beside the axis, the donors' ranks)
    const beside = shape.shape === "TBPY-5" ? -reach.get(sites[2])!.size : 0;
    return [{ at, cost: [wide.reduce((s, g) => s + Math.round(g), 0), below, beside, ...sites.map((d) => ranked.indexOf(d))] }];
  }));
  if (!ways.length) return null;
  const { at } = ways.reduce((p, q) => {
    const k = p.cost.findIndex((c, i) => c !== q.cost[i]);
    return k >= 0 && q.cost[k] < p.cost[k] ? q : p;
  });

  const x = [...laid.x];
  const y = [...laid.y];
  let hydrogens = laid.hydrogens;
  let wedges = laid.wedges;
  const from = (a: number): Pt => ({ x: laid.x[a], y: laid.y[a] });
  /** The atoms `which`, and the hydrogens drawn on them, put where `to` takes them, `over` turned over as well. */
  const put = (which: ReadonlySet<number>, to: (p: Pt) => Pt, over: boolean) => {
    for (const a of which) ({ x: x[a], y: y[a] } = to(from(a)));
    hydrogens = hydrogens.map((h) => (which.has(h.on) ? { ...h, at: to(h.at) } : h));
    if (over) wedges = wedges.map((w) => (which.has(w.from) ? { ...w, stereo: w.stereo === "up" ? "down" : "up" } : w));
  };
  const centre = from(m);
  const spoke = (d: number): Pt => {
    const r = ownMath.hypot(from(d).x - centre.x, from(d).y - centre.y);
    const t = at.get(d)!.angle * RAD;
    return { x: centre.x + r * ownMath.cos(t), y: centre.y + r * ownMath.sin(t) };
  };
  for (const u of units) {
    if (u.length === 1) {
      const [d] = u;
      put(reach.get(d)!, onto(centre, from(d), centre, spoke(d), false), false);
      continue;
    }
    // (a chelate: its two donors on their bonds, what joins them outside kept as it is, moved to where it closes the ring again)
    const [p, q] = u;
    const between = reached(near, near[p].find((v) => v !== m && reached(near, v, new Set([m, p])).has(q)) ?? p, new Set([m, p, q]));
    const ends = [p, q].map((d) => near[d].filter((v) => between.has(v)));
    if (near[p].includes(q) || ends.some((e) => e.length !== 1)) return null;
    const [e, f] = [ends[0][0], ends[1][0]];
    const [P, Q] = [spoke(p), spoke(q)];
    const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const len = (a: Pt, b: Pt) => ownMath.hypot(a.x - b.x, a.y - b.y);
    const reachOut = (len(from(p), from(e)) + len(from(q), from(f))) / 2;
    const aside = (len(P, Q) - len(from(e), from(f))) / 2;
    const out = Math.sqrt(Math.max(0, reachOut * reachOut - aside * aside));
    if (Math.abs(aside) > reachOut - 0.05) return null;
    const M = mid(P, Q);
    const unitOf = (v: Pt) => ({ x: v.x / ownMath.hypot(v.x, v.y), y: v.y / ownMath.hypot(v.x, v.y) });
    const w = unitOf({ x: M.x - centre.x, y: M.y - centre.y });
    const side = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x) > 0;
    const over = side(centre, from(p), from(q)) !== side(centre, P, Q);
    // (the middle of what joins them out from the middle of the two, its line along theirs)
    const middle = { x: M.x + w.x * out, y: M.y + w.y * out };
    if (e === f) put(between, onto(from(e), { x: 2 * from(e).x - centre.x, y: 2 * from(e).y - centre.y }, middle, { x: middle.x + w.x, y: middle.y + w.y }, over), over);
    else {
      const along = unitOf({ x: Q.x - P.x, y: Q.y - P.y });
      const was = mid(from(e), from(f));
      put(between, onto(was, from(f), middle, { x: middle.x + along.x, y: middle.y + along.y }, over), over);
    }
    // (what each donor itself carries, turned with the corner the ring now makes at it)
    for (const [d, n, D] of [[p, e, P], [q, f, Q]] as const) {
      const own = reached(near, d, new Set([m, n]));
      const corner = (o: Pt, a: Pt, b: Pt) => {
        const [i, j] = [unitOf({ x: a.x - o.x, y: a.y - o.y }), unitOf({ x: b.x - o.x, y: b.y - o.y })];
        return { x: o.x + i.x + j.x, y: o.y + i.y + j.y };
      };
      put(own, onto(from(d), corner(from(d), centre, from(n)), D, corner(D, centre, { x: x[n], y: y[n] }), over), over);
    }
  }
  return { laid: { ...laid, x, y, hydrogens, wedges }, at };
}

/** The move that takes `o` to `O` and the way from it to `a` to the way from `O` to `A`, no distance changed: `over`, mirrored across that way too. */
export function onto(o: Pt, a: Pt, O: Pt, A: Pt, over: boolean): (p: Pt) => Pt {
  const [t, T] = [ownMath.atan2(a.y - o.y, a.x - o.x), ownMath.atan2(A.y - O.y, A.x - O.x)];
  const [c, s, C, S] = [ownMath.cos(t), ownMath.sin(t), ownMath.cos(T), ownMath.sin(T)];
  return (p) => {
    const [vx, vy] = [p.x - o.x, p.y - o.y];
    const along = vx * c + vy * s;
    const aside = (vy * c - vx * s) * (over ? -1 : 1);
    return { x: O.x + along * C - aside * S, y: O.y + along * S + aside * C };
  };
}
