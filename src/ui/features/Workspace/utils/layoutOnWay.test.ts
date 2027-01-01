import { describe, expect, it } from "vitest";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { NOBODY, type Atom, type Bond, type Circle, type Layout, type LineSeg, type Poly } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { glideAt, partsOf, planGlide } from "./glide";
import { measured } from "../../../../testing/timeouts";
import { labelReach } from "../workflow/selectionSet";
import { atomsOnWay, layoutOnWay, strokeMade, wayBetween, type LaidDrawing } from "./layoutOnWay";

const L = 1.5;
const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));

/** A phenol, and an ethyl with a stereobond on a carbon beside it, from atom `id`, its ring about `at`, turned by `angle`, turned over or not; wedged at the methyl, or at the oxygen beside it. */
function molecule(id: number, at: { x: number; y: number }, angle: number, over: boolean, wedge: "methyl" | "oxygen"): { atoms: Atom[]; bonds: Omit<Bond, "id">[] } {
  const place = (x: number, y: number) => {
    const v = over ? -y : y;
    return { x: at.x + Math.cos(angle) * x - Math.sin(angle) * v, y: at.y + Math.sin(angle) * x + Math.cos(angle) * v };
  };
  const ring = [0, 1, 2, 3, 4, 5].map((k) => ({ x: L * Math.cos((k * Math.PI) / 3), y: L * Math.sin((k * Math.PI) / 3) }));
  const rest = [{ x: 2 * L, y: 0 }, { x: 2.5 * L, y: 0.866 * L }, { x: 2.5 * L, y: -0.866 * L }, { x: -2 * L, y: 0 }];
  const els = ["C", "C", "C", "C", "C", "C", "C", "C", "O", "O"];
  const atoms = [...ring, ...rest].map((p, i) => ({ id: id + i, el: els[i], ...place(p.x, p.y) }) as Atom);
  const bonds: Omit<Bond, "id">[] = [0, 1, 2, 3, 4, 5].map((k) => ({ a1: k, a2: (k + 1) % 6, order: k % 2 ? 1 : 2, stereo: "none" }) as Omit<Bond, "id">);
  const to = (a1: number, a2: number, up: boolean) => ({ a1, a2, order: 1, stereo: up ? "up" : "none", ...(up ? { narrow: a1 } : {}) }) as Omit<Bond, "id">;
  bonds.push(to(0, 6, false), to(6, 7, wedge === "methyl"), to(6, 8, wedge === "oxygen"), to(3, 9, false));
  return { atoms, bonds };
}

function drawing(of: ReturnType<typeof molecule>[], levels = new Map<number, number>()): LaidDrawing {
  const atoms = of.flatMap((m) => m.atoms);
  let from = 0;
  const bonds = of.flatMap((m) => {
    const out = m.bonds.map((b) => ({ ...b, a1: b.a1 + from, a2: b.a2 + from, ...(b.narrow != null ? { narrow: b.narrow + from } : {}) }) as Bond);
    from += m.atoms.length;
    return out;
  });
  bonds.forEach((b, k) => (b.id = 1000 + k));
  return { atoms, bonds, layout: layoutByStructure(atoms, bonds, opts, 40, structureLayouts(), [], false, levels) };
}

const STILL = molecule(201, { x: 60, y: 0 }, 0.2, false, "methyl");
const was = drawing([molecule(1, { x: 0, y: 0 }, 0.4, false, "methyl"), molecule(101, { x: 20, y: 3 }, 1, false, "methyl"), STILL]);
const end = drawing([molecule(1, { x: 3, y: 8 }, 1.3, true, "oxygen"), molecule(101, { x: 24, y: -4 }, 2, false, "methyl"), STILL]);
const planned = (a: LaidDrawing, b: LaidDrawing) => {
  const at = (d: LaidDrawing) => new Map(d.atoms.map((x) => [x.id, { x: x.x, y: x.y }]));
  const [from, to] = [at(a), at(b)];
  const parts = partsOf(b.atoms, b.bonds.map((x) => ({ a: b.atoms[x.a1].id, b: b.atoms[x.a2].id })));
  return planGlide(from, to, parts.filter((p) => p.some((id) => Math.hypot(from.get(id)!.x - to.get(id)!.x, from.get(id)!.y - to.get(id)!.y) > 1e-3)));
};
const way = wayBetween(was, end, planned(was, end));

/** What is drawn at any strength and of any size, each by its numbers. */
const seen = (l: Layout, kind: "lines" | "polys" | "fills") =>
  (l[kind] as object[])
    .filter((x, i) => (l.faint?.[kind]?.[i] ?? 1) > 0 && (x as Circle).r !== 0)
    .map((x) => JSON.stringify("points" in x ? (x.points as { x: number; y: number }[]).map((p) => [p.x, p.y]).sort() : "x1" in x ? [x] : [(x as Circle).c, (x as Circle).r]))
    .sort();

/** Where there is ink of a drawing, in steps of `STEP` over a room of the page: each point of ink by its number, and how strong it is. */
const STEP = 0.02;
function shades(l: Layout, [x0, y0, x1, y1]: readonly [number, number, number, number]): Map<number, number> {
  const out = new Map<number, number>();
  let strong = 1;
  const wide = Math.ceil((x1 - x0) / STEP);
  const fill = (points: readonly { x: number; y: number }[], within: (x: number, y: number) => boolean) => {
    const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
    for (let j = Math.max(0, Math.floor((Math.min(...ys) - y0) / STEP)); j <= (Math.min(y1, Math.max(...ys)) - y0) / STEP; j++)
      for (let i = Math.max(0, Math.floor((Math.min(...xs) - x0) / STEP)); i <= (Math.min(x1, Math.max(...xs)) - x0) / STEP; i++) if (within(x0 + i * STEP, y0 + j * STEP)) out.set(j * wide + i, Math.max(strong, out.get(j * wide + i) ?? 0));
  };
  const there = (kind: "lines" | "polys" | "fills", i: number) => {
    strong = l.faint?.[kind]?.[i] ?? 1;
    return strong > 0;
  };
  l.lines.forEach((m, k) => {
    if (!there("lines", k)) return;
    const [h, dx, dy] = [m.widthPx / l.zoom / 2, m.x2 - m.x1, m.y2 - m.y1];
    const d = Math.hypot(dx, dy) || 1;
    const box = [{ x: Math.min(m.x1, m.x2) - h, y: Math.min(m.y1, m.y2) - h }, { x: Math.max(m.x1, m.x2) + h, y: Math.max(m.y1, m.y2) + h }];
    fill(box, (x, y) => {
      const [t, n] = [((x - m.x1) * dx + (y - m.y1) * dy) / d, ((y - m.y1) * dx - (x - m.x1) * dy) / d];
      return t >= 0 && t <= d && Math.abs(n) <= h;
    });
  });
  l.fills.forEach((m, k) => there("fills", k) && fill([{ x: m.c.x - m.r, y: m.c.y - m.r }, { x: m.c.x + m.r, y: m.c.y + m.r }], (x, y) => Math.hypot(x - m.c.x, y - m.c.y) <= m.r));
  l.polys.forEach(
    (m, k) =>
      there("polys", k) &&
      fill(m.points, (x, y) => {
        let odd = false;
        m.points.forEach((a, i) => {
          const b = m.points[(i + 1) % m.points.length];
          if (a.y > y !== b.y > y && x < a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)) odd = !odd;
        });
        return odd;
      }),
  );
  return out;
}
/** The points of ink in a room: none of it see-through. */
function ink(l: Layout, room: readonly [number, number, number, number]): Set<number> {
  for (const kind of ["lines", "polys", "fills"] as const) l[kind].forEach((_, i) => expect(l.faint?.[kind]?.[i] ?? 1, `how strong ${kind} ${i} is`).toBe(1));
  return new Set(shades(l, room).keys());
}
/** How many points of ink the one has and the other has not. */
const apart = (a: Set<number>, b: Set<number>) => [...a].filter((x) => !b.has(x)).length + [...b].filter((x) => !a.has(x)).length;

describe("a drawing laid out", () => {
  it("tells whose each line and cap is: a double bond's two lines its own, a join its atom's", () => {
    const { whose, its } = was.layout.parts![0];
    expect(whose!.lines).toHaveLength(was.layout.parts![0].lines);
    const count = new Map<number, number>();
    for (const k of whose!.lines) count.set(k, (count.get(k) ?? 0) + 1);
    its!.bonds.forEach((k, j) => expect(count.get(j) ?? 0, `bond ${k}`).toBe(was.bonds[k].stereo === "up" ? 0 : was.bonds[k].order));
    whose!.lines.forEach((k, i) => {
      const [b, l] = [was.bonds[its!.bonds[k]], was.layout.lines[i]];
      const mid = { x: (was.atoms[b.a1].x + was.atoms[b.a2].x) / 2, y: (was.atoms[b.a1].y + was.atoms[b.a2].y) / 2 };
      expect(Math.hypot((l.x1 + l.x2) / 2 - mid.x, (l.y1 + l.y2) / 2 - mid.y)).toBeLessThan(L / 3);
    });
    const caps = whose!.fills.flatMap((k, i) => (k < 0 ? [[k, i]] : []));
    expect(caps.length).toBeGreaterThan(0);
    for (const [k, i] of caps) {
      const a = was.atoms[its!.atoms[-1 - k]];
      expect(was.layout.fills[i].c).toEqual({ x: a.x, y: a.y });
    }
    expect(whose!.fills).toHaveLength(was.layout.parts![0].fills);
    expect(whose!.fills.some((k) => k >= 0 && k < its!.bonds.length)).toBe(true);
  });

  it("tells a charge's sign and its circle as a sign of its own atom's, and a radical's dot, whichever atom they stand nearest to", () => {
    // (diethylamine: set beside the NH2, the sign stands nearer to the end of the chain than to the N)
    const chain = (n: Partial<Atom>, el: "N" | "C") => ({
      atoms: [0, 1, 2, 3, 4].map((i): Atom => ({ id: i + 1, x: 1.3 * i, y: i % 2 ? 0.75 : 0, el: i === 2 ? el : "C", ...(i === 2 ? n : {}) })),
      bonds: [0, 1, 2, 3].map((i) => ({ a1: i, a2: i + 1, order: 1 as const })),
    });
    for (const [n, el] of [[{ charge: 1 }, "N"], [{ charge: 1 }, "C"], [{ radical: "doublet" }, "C"]] as const) {
      const [bare, marked] = [drawing([chain({}, el)]), drawing([chain(n, el)])];
      const { whose, lines, polys, fills } = marked.layout.parts![0];
      const plain = bare.layout.parts![0];
      const more = { lines: lines - plain.lines, polys: polys - plain.polys, fills: fills - plain.fills };
      expect(more).toEqual("charge" in n ? { lines: 2, polys: 40, fills: 0 } : { lines: 0, polys: 0, fills: 1 });
      for (const kind of ["lines", "polys", "fills"] as const) if (more[kind]) expect(new Set(whose![kind].slice(-more[kind]))).toEqual(new Set([NOBODY + 3]));
    }
  });
});

describe("a drawing on its way between two laid out", () => {
  it("is the one it leaves at the start, to the digit, and the one it goes to at the end", () => {
    const first = layoutOnWay(way, 0);
    for (const kind of ["lines", "polys", "fills"] as const) expect(seen(first, kind)).toEqual(seen(was.layout, kind));
    first.texts.forEach((t) => {
      const id = end.atoms[t.atom!].id;
      const then = was.layout.texts.find((x) => was.atoms[x.atom!].id === id)!;
      expect(Math.hypot(t.x - then.x, t.y - then.y)).toBeLessThan(1e-9);
    });
    expect(layoutOnWay(way, 1)).toBe(end.layout);
    // (and within a rounding of it just before)
    const last = layoutOnWay(way, 1 - 1e-12);
    //  (but the two bonds the wedge went from and to, which are drawn by their shapes until then: a line fewer, a wedge and a line more)
    const met = end.layout.lines.filter((l) => last.lines.some((m) => Math.hypot(l.x1 - m.x1, l.y1 - m.y1, l.x2 - m.x2, l.y2 - m.y2) < 1e-6));
    expect(met).toHaveLength(end.layout.lines.length - 1);
    for (const at of [0.001, 0.5, 0.999]) expect(ink(layoutOnWay(way, at), [-8, -8, 12, 16]).size).toBeGreaterThan(0);
  });

  it("keeps each bond's line and each label by the atoms it is drawn by, at every step", () => {
    const placed = (e: number) => {
      const part = way.plan.parts[0];
      const [c, s, q] = [Math.cos(part.turn * e), Math.sin(part.turn * e), part.over ? 1 - 2 * e : 1];
      return new Map(part.ids.map((id) => {
        const [a, r] = [part.about.get(id)!, part.rest.get(id)!];
        return [id, { x: part.from.x + (part.to.x - part.from.x) * e + c * a.x - s * a.y * q + r.x * e, y: part.from.y + (part.to.y - part.from.y) * e + s * a.x + c * a.y * q + r.y * e }];
      }));
    };
    for (const e of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      const at = placed(e);
      const now = layoutOnWay(way, e);
      // (each line of the first structure within a third of a bond of a segment between two of its atoms joined: none left behind, none ahead)
      const bonds = end.bonds.filter((b) => at.has(end.atoms[b.a1].id)).map((b) => [at.get(end.atoms[b.a1].id)!, at.get(end.atoms[b.a2].id)!]);
      const off = (p: { x: number; y: number }) =>
        Math.min(...bonds.map(([a, b]) => {
          const [dx, dy] = [b.x - a.x, b.y - a.y];
          const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / Math.max(dx * dx + dy * dy, 1e-12)));
          return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
        }));
      const lines: LineSeg[] = now.lines.slice(0, now.parts![0].lines);
      // (the two bonds the wedge goes from and to are outlines meanwhile)
      expect(lines).toHaveLength(end.layout.parts![0].lines - 1);
      for (const l of lines) for (const p of [{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }]) expect(off(p)).toBeLessThan(L / 3);
      for (const t of now.texts.filter((x) => at.has(end.atoms[x.atom!].id))) {
        const a = at.get(end.atoms[t.atom!].id)!;
        expect(Math.hypot(t.x - a.x, t.y - a.y)).toBeLessThan(1e-9);
      }
    }
  });

  it("has nothing see-through where the wedge goes over from one bond to another, and all there is of both", () => {
    // (the wedge goes over from the methyl to the oxygen: the one folds to its bond's line, the other opens out of its own, both at once)
    expect(was.layout.polys.length).toBeGreaterThan(0);
    for (const e of [0.25, 0.75]) {
      const now = layoutOnWay(way, e);
      const there = (kind: "lines" | "polys") => (now[kind] as unknown[]).filter((_, i) => (now.faint?.[kind]?.[i] ?? 1) > 0);
      expect(now.faint).toBeUndefined();
      expect(there("polys")).toHaveLength(end.layout.polys.length + 1);
      expect(there("lines")).toHaveLength(end.layout.lines.length - 1);
    }
    // (every ring bond's own line is whole: 6 of them, with the two bonds to the ring)
    const now = layoutOnWay(way, 0.5);
    expect(now.lines.slice(0, now.parts![0].lines).filter((_, i) => (now.faint?.lines?.[i] ?? 1) === 1).length).toBeGreaterThanOrEqual(8);
    // (the second structure only turned and moved: all of it whole)
    for (const kind of ["lines", "polys", "fills"] as const) {
      const [from, to] = [now.parts![0][kind], now.parts![1][kind]];
      for (let i = from; i < to; i++) expect(now.faint?.[kind]?.[i] ?? 1).toBe(1);
    }
  });

  it("leaves a structure that stays as the end has it, the same objects", () => {
    const now = layoutOnWay(way, 0.4);
    const mine = now.lines.slice(now.parts![1].lines);
    const its = end.layout.lines.slice(end.layout.parts![1].lines);
    expect(mine).toHaveLength(its.length);
    mine.forEach((l, i) => expect(l).toBe(its[i]));
  });

  it("goes on from as far as it had come, where it is sent elsewhere on the way", () => {
    const half = layoutOnWay(way, 0.4);
    const at = new Map(half.texts.map((t) => [t.atom!, t]));
    const { parts } = way.plan;
    const places = end.atoms.map((a) => {
      const p = parts.find((x) => x.ids.includes(a.id));
      if (!p) return a;
      const [g, r] = [p.about.get(a.id)!, p.rest.get(a.id)!];
      const [c, s, q] = [Math.cos(p.turn * 0.4), Math.sin(p.turn * 0.4), p.over ? 0.2 : 1];
      return { ...a, x: p.from.x + (p.to.x - p.from.x) * 0.4 + c * g.x - s * g.y * q + r.x * 0.4, y: p.from.y + (p.to.y - p.from.y) * 0.4 + s * g.x + c * g.y * q + r.y * 0.4 };
    });
    const mid: LaidDrawing = { atoms: places, bonds: end.bonds, layout: half };
    const back = layoutOnWay(wayBetween(mid, was, planned(mid, was)), 0);
    expect(seen(back, "lines")).toEqual(seen(half, "lines"));
    expect(seen(back, "polys")).toEqual(seen(half, "polys"));
    for (const t of back.texts) expect(Math.hypot(t.x - at.get(t.atom!)!.x, t.y - at.get(t.atom!)!.y)).toBeLessThan(1e-9);
  });

  it("says what of it is on each level of the page", () => {
    const levels = new Map([[101, 1]]);
    const of = [molecule(1, { x: 3, y: 8 }, 1.3, true, "oxygen"), molecule(101, { x: 24, y: -4 }, 2, false, "methyl"), STILL];
    const up = drawing(of, levels);
    const now = layoutOnWay(wayBetween(was, up, planned(was, up)), 0.5);
    const [low, high] = [now.byLevel!.get(0)!, now.byLevel!.get(1)!];
    expect(low.lines.length + high.lines.length).toBe(now.lines.length);
    expect(high.lines).toEqual(now.lines.slice(now.parts![0].lines, now.parts![1].lines));
    expect([low.polys.length + high.polys.length, low.fills.length + high.fills.length]).toEqual([now.polys.length, now.fills.length]);
    expect(high.parts).toHaveLength(1);
    expect(high.parts![0].lines).toBe(high.lines.length);
  });
});

describe("a structure drawn otherwise where it stands", () => {
  type Change = { order?: 1 | 2 | 3; stereo?: "up" | "down"; doubleMode?: "left" | "right"; color?: string; narrow?: number };
  /** Four atoms in a zigzag, the bond between the second and the third as `change` has it, laid out in `kept`; the third `el`. */
  const zigzag = (change: Change, el = "C", kept = structureLayouts(), more: Partial<Atom> = {}): LaidDrawing => {
    const atoms = [0, 1, 2, 3].map((i) => ({ id: i + 1, el: i === 2 ? el : "C", x: 1.56 * i, y: i % 2 ? 0.9 : 0, ...(i === 2 ? more : {}) }) as Atom);
    const bonds = [0, 1, 2].map((i) => ({ id: 11 + i, a1: i, a2: i + 1, order: 1, stereo: "none", ...(i === 1 ? change : {}) }) as Bond);
    return { atoms, bonds, layout: layoutByStructure(atoms, bonds, opts, 40, kept, [], false, new Map()) };
  };
  const NONE = { parts: [] };
  const inks = { line: "#141414", label: "#141414" };
  const from = (a: LaidDrawing, b: LaidDrawing) => wayBetween(a, b, NONE, inks);
  /** The lines of the bond in the middle, by how far each lies to its left. */
  const [dx, dy] = [1.56, -0.9];
  const long = Math.hypot(dx, dy);
  const aside = (l: LineSeg) => ((l.x1 + l.x2) / 2 - 2.34) * (-dy / long) + ((l.y1 + l.y2) / 2 - 0.45) * (dx / long);
  const middle = (l: Layout) => l.lines.filter((x) => Math.abs((x.x2 - x.x1) * dy - (x.y2 - x.y1) * dx) < 1e-6 && Math.abs(aside(x)) < 0.6).map((x) => Math.round(aside(x) * 1e4) / 1e4).sort((a, b) => a - b);
  const whole = (l: Layout) => [...(l.faint?.lines ?? []), ...(l.faint?.fills ?? []), ...(l.faint?.polys ?? [])].every((v) => v === 1);

  it("has a line that comes part from its bond's own, and one that goes close onto it, whole all the way", () => {
    const [one, two, three] = [zigzag({ order: 1 }), zigzag({ order: 2, doubleMode: "left" }), zigzag({ order: 3 })];
    const off = middle(two.layout).find((v) => Math.abs(v) > 0.1)!;
    expect(Math.abs(off)).toBeGreaterThan(0.3);
    const up = from(one, two);
    expect(middle(layoutOnWay(up, 0))).toEqual([0, 0]);
    for (const e of [0.25, 0.5]) {
      const now = layoutOnWay(up, e);
      expect(middle(now).find((v) => v !== 0)).toBeCloseTo(off * e, 3);
      expect(whole(now)).toBe(true);
    }
    const down = from(two, one);
    expect(middle(layoutOnWay(down, 0))).toEqual(middle(two.layout));
    expect(middle(layoutOnWay(down, 0.75)).find((v) => v !== 0)).toBeCloseTo(off * 0.25, 3);
    // (a third: to either side, each from the one line there was)
    const both = layoutOnWay(from(one, three), 0.5);
    const [left, , right] = middle(three.layout);
    expect(middle(both)[0]).toBeCloseTo(left / 2, 3);
    expect(middle(both)[2]).toBeCloseTo(right / 2, 3);
    expect(whole(both)).toBe(true);
  });

  it("has the two lines of a double bond that changes sides go beside one another, by the same step, as far apart all the way", () => {
    const by = (doubleMode: "left" | "right" | "center") => zigzag({ order: 2, doubleMode } as Change);
    const sides = { left: by("left"), right: by("right"), center: by("center") };
    const off = middle(sides.left.layout).find((v) => Math.abs(v) > 0.1)!;
    for (const [a, b] of [["left", "right"], ["right", "left"], ["center", "left"], ["left", "center"], ["center", "right"]] as const) {
      const [p, q] = [middle(sides[a].layout), middle(sides[b].layout)];
      expect([p.length, q.length]).toEqual([2, 2]);
      for (const e of [0.1, 0.25, 0.5, 0.9]) {
        const now = middle(layoutOnWay(from(sides[a], sides[b]), e));
        expect(now, `${a} to ${b} at ${e}`).toHaveLength(2);
        now.forEach((v, i) => expect(v).toBeCloseTo(p[i] + (q[i] - p[i]) * e, 3));
        expect(now[1] - now[0]).toBeCloseTo(Math.abs(off), 3);
      }
      expect(whole(layoutOnWay(from(sides[a], sides[b]), 0.5))).toBe(true);
    }
    // (and the round ends a line had go with it: none left where it was)
    const now = layoutOnWay(from(sides.left, sides.right), 0.5);
    const tips = [...now.lines.flatMap((l) => [{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }]), ...sides.left.atoms];
    for (const f of now.fills) expect(Math.min(...tips.map((t) => Math.hypot(t.x - f.c.x, t.y - f.c.y)))).toBeLessThan(1e-6);
  });

  it("has the brackets of a repeat unit come and go where they stand, all their lines as strong as each other, by the same share in every step", () => {
    const [bare, round, square] = [undefined, "paren", "bracket"].map((bracketStyle) => {
      const unit = { sgroups: [{ id: 90, type: "SRU", label: "n", bracketStyle }] } as Partial<Atom>;
      const d = zigzag({});
      const atoms = d.atoms.map((a, i) => (bracketStyle && (i === 1 || i === 2) ? { ...a, ...unit } : a));
      return { atoms, bonds: d.bonds, layout: layoutByStructure(atoms, [...d.bonds], opts, 40, structureLayouts(), [], false, new Map()) };
    });
    /** The lines of the brackets as they are drawn now, by how strong each is; the chain's own three left out. */
    const at = (l: LineSeg) => [l.x1, l.y1, l.x2, l.y2].map((v) => v.toFixed(4)).join(" ");
    const chain = new Set(bare.layout.lines.map(at));
    const brackets = (l: Layout) => l.lines.flatMap((x, i) => (chain.has(at(x)) || (l.faint?.lines?.[i] ?? 1) === 0 ? [] : [[at(x), l.faint?.lines?.[i] ?? 1] as const]));
    for (const d of [round, square]) {
      const drawn = brackets(d.layout);
      expect(drawn.length).toBeGreaterThan(5);
      const [comes, goes] = [from(bare, d), from(d, bare)];
      for (const tint of [0.125, 0.5, 0.875]) {
        // (further on by the drawing's curve than by its own share: it is by this that they go)
        const e = 1 - (1 - tint) ** 3;
        expect(brackets(layoutOnWay(comes, e, tint)).map(([k]) => k).sort()).toEqual(drawn.map(([k]) => k).sort());
        for (const [, v] of brackets(layoutOnWay(comes, e, tint))) expect(v).toBeCloseTo(tint, 5);
        for (const [, v] of brackets(layoutOnWay(goes, e, tint))) expect(v).toBeCloseTo(1 - tint, 5);
      }
      expect(brackets(layoutOnWay(goes, 1, 1))).toEqual([]);
    }
  });

  it("goes over from one colour to another, by its own share, its lines and letters whole", () => {
    const [black, red] = [zigzag({}, "N"), zigzag({ color: "#ff0000" }, "N", structureLayouts(), { color: "#ff0000" } as Partial<Atom>)];
    const now = layoutOnWay(from(black, red), 0.2, 0.5);
    expect(now.lines.map((l) => l.color ?? "own")).toContain("#8a0a0a");
    expect(whole(now)).toBe(true);
    expect(red.layout.texts[0].color ?? red.layout.texts[0].runs?.[0].color).toBe("#ff0000");
    expect(now.texts[0].color).toBe("#8a0a0a");
    expect(layoutOnWay(from(black, red), 0.9, 1).lines.map((l) => l.color)).toEqual(red.layout.lines.map((l) => l.color));
    expect(layoutOnWay(from(red, black), 0).lines.map((l) => l.color)).toEqual(red.layout.lines.map((l) => l.color));
  });

  it("has its bonds cut back for a label that is another from the first frame, as its letters are: no line through letters", () => {
    const [carbon, amine] = [zigzag({ order: 1 }), zigzag({ order: 2, doubleMode: "left" }, "N")];
    const cut = (l: Layout) => Math.min(...l.lines.flatMap((x) => [Math.hypot(x.x1 - 3.12, x.y1), Math.hypot(x.x2 - 3.12, x.y2)]));
    expect(cut(carbon.layout)).toBeLessThan(0.05);
    const start = layoutOnWay(from(carbon, amine), 0);
    expect(start.texts.map((t) => t.text)).toEqual(amine.layout.texts.map((t) => t.text));
    for (const e of [0, 0.3, 0.7]) expect(cut(layoutOnWay(from(carbon, amine), e))).toBeGreaterThan(0.95 * cut(amine.layout));
    // (nor a join's cap left on it)
    expect(start.fills.every((f, i) => (start.faint?.fills?.[i] ?? 1) === 0 || Math.hypot(f.c.x - 3.12, f.c.y) > 0.3)).toBe(true);
  });

  it("has its bonds cut back at once too where one symbol is another in as many letters", () => {
    const [o, s] = [zigzag({}, "O"), zigzag({}, "S")];
    const cut = (l: Layout) => l.lines.flatMap((x) => [Math.hypot(x.x1 - 3.12, x.y1), Math.hypot(x.x2 - 3.12, x.y2)]).filter((d) => d < 1);
    const [was, end] = [cut(o.layout), cut(s.layout)];
    expect(Math.abs(was[0] - end[0])).toBeGreaterThan(0.005);
    expect(cut(layoutOnWay(from(o, s), 0))).toEqual(end.map((d) => expect.closeTo(d, 6)));
  });

  it("has how far a bond's drawing reaches beside it go with its second line", () => {
    const [one, two] = [zigzag({}), zigzag({ order: 2, doubleMode: "left" })];
    const [a, b, half] = [one.layout, two.layout, layoutOnWay(from(one, two), 0.5)].map((l) => l.reach[1]!);
    expect(Math.abs(a.left1 - b.left1)).toBeGreaterThan(0.01);
    for (const k of ["left1", "right1", "left2", "right2"] as const) expect(half[k]).toBeCloseTo((a[k] + b[k]) / 2, 6);
  });

  it("changed again on the way, goes on from what is drawn then, each line known by its bond", () => {
    const [one, two] = [zigzag({ order: 1 }), zigzag({ order: 2, doubleMode: "left" })];
    const off = middle(two.layout).find((v) => Math.abs(v) > 0.1)!;
    // (closing, from 0.4 of the way: what goes is said to be of none in the drawing itself)
    const half = { atoms: one.atoms, bonds: one.bonds, layout: layoutOnWay(from(two, one), 0.4) };
    const again = from(half, zigzag({ order: 2, doubleMode: "left" }));
    expect(middle(layoutOnWay(again, 0))).toEqual(middle(half.layout));
    expect(layoutOnWay(again, 0).lines).toHaveLength(half.layout.lines.length);
    expect(middle(layoutOnWay(again, 0.5)).find((v) => v !== 0)).toBeCloseTo((off * 0.6 + off) / 2, 3);
    expect(whole(layoutOnWay(again, 0.5))).toBe(true);
    // (another structure of the page, changed meanwhile: the first goes on, not there at once)
    const kept = structureLayouts();
    const gone = zigzag({ order: 1 }, "C", kept);
    const mid = { atoms: gone.atoms, bonds: gone.bonds, layout: layoutOnWay(from(two, gone), 0.4) };
    const same = { ...gone, layout: layoutByStructure(gone.atoms as Atom[], gone.bonds as Bond[], opts, 40, kept, [], false, new Map()) };
    expect(from(mid, same).goes).toBe(true);
    // (closing onto its bond's line as it did, though that line is where it was: not a line drawn in to its own middle)
    const on = layoutOnWay(from(mid, same), 0.5);
    expect(middle(on).find((v) => v !== 0)).toBeCloseTo(off * 0.3, 3);
    expect(Math.min(...on.lines.map((l) => Math.hypot(l.x2 - l.x1, l.y2 - l.y1)))).toBeGreaterThan(1.2);
  });

  it("is on no way where nothing of it is drawn otherwise, nor where another drawing is opened in its place", () => {
    const kept = structureLayouts();
    const a = zigzag({}, "N", kept);
    expect(from(a, zigzag({}, "N")).goes).toBe(false);
    // (nor where another drawing stands in its place, its atoms numbered as those there were: a file opened)
    const other = zigzag({ order: 2 }, "N");
    const moved = other.atoms.map((x) => ({ ...x, x: x.x + 0.2 }) as Atom);
    const opened = { ...other, atoms: moved, layout: layoutByStructure(moved, other.bonds as Bond[], opts, 40, structureLayouts(), [], false, new Map()) };
    expect(from(a, opened).goes).toBe(false);
  });
});

describe("a structure that atoms come to, or go from", () => {
  type A = [id: number, x: number, y: number, el?: string, charge?: number];
  type B = [a: number, b: number, order?: 1 | 2 | 3, stereo?: "up" | "down"];
  const laid = (atoms: A[], bonds: B[], on?: LaidDrawing["on"]): LaidDrawing => {
    const as = atoms.map(([id, x, y, el = "C", charge]) => ({ id, el, x, y, ...(charge ? { charge } : {}) }) as Atom);
    const at = (id: number) => as.findIndex((a) => a.id === id);
    const bs = bonds.map(([p, q, order = 1, stereo = "none"]) => ({ id: 100 * p + q, a1: at(p), a2: at(q), order, stereo, ...(stereo !== "none" ? { narrow: at(p) } : {}) }) as Bond);
    return { atoms: as, bonds: bs, layout: layoutByStructure(as, bs, opts, 40, structureLayouts(), [], false, new Map()), ...(on ? { on } : {}) };
  };
  const inks = { line: "#141414", label: "#141414" };
  const from = (a: LaidDrawing, b: LaidDrawing) => wayBetween(a, b, { parts: [] }, inks, { was: () => labelReach(a.layout, a.atoms, opts), end: () => labelReach(b.layout, b.atoms, opts) });
  /** Every line there is, at any strength. */
  const lines = (l: Layout) => l.lines.filter((_, i) => (l.faint?.lines?.[i] ?? 1) > 0);
  const size = (l: LineSeg) => Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
  const strong = (l: Layout) => lines(l).every((x) => (l.faint?.lines?.[l.lines.indexOf(x)] ?? 1) === 1);
  /** The lines that lie level at height `y`, from left to right. */
  const level = (l: Layout, y: number) => lines(l).filter((x) => Math.abs(x.y1 - y) < 1e-6 && Math.abs(x.y2 - y) < 1e-6).map((x) => [Math.min(x.x1, x.x2), Math.max(x.x1, x.x2)]);
  const ETHANE = laid([[1, 0, 0], [2, 1.5, 0]], [[1, 2]]);
  const LONGER = laid([[1, 0, 0], [2, 1.5, 0], [3, 3, 0]], [[1, 2], [2, 3]]);

  it("has a new bond grow out of the atom it is on, from no length, whole all the way, what stood staying", () => {
    const way = from(ETHANE, LONGER);
    expect(way.goes).toBe(true);
    expect(lines(layoutOnWay(way, 0))).toEqual(ETHANE.layout.lines);
    for (const e of [0.2, 0.5, 0.9]) {
      const now = layoutOnWay(way, e);
      expect(level(now, 0)).toEqual([[0, 1.5], [1.5, expect.closeTo(1.5 + 1.5 * e, 6)]]);
      expect(strong(now)).toBe(true);
      expect(atomsOnWay(way, e)!.get(3)).toMatchObject({ x: expect.closeTo(1.5 + 1.5 * e, 6), y: 0 });
    }
    expect(layoutOnWay(way, 1)).toBe(LONGER.layout);
    expect(atomsOnWay(way, 1)).toBeUndefined();
  });

  it("has a bond gone draw back into the atom that is left; and into the middle, where an atom goes out of a chain, each part staying where it is", () => {
    const way = from(LONGER, ETHANE);
    expect(lines(layoutOnWay(way, 0)).length).toBe(2);
    expect(level(layoutOnWay(way, 0.75), 0)).toEqual([[0, 1.5], [1.5, expect.closeTo(1.875, 6)]]);
    expect(strong(layoutOnWay(way, 0.75))).toBe(true);
    expect(layoutOnWay(way, 1)).toBe(ETHANE.layout);
    const chain = laid([[1, 0, 0], [2, 1.5, 0], [3, 3, 0], [4, 4.5, 0], [5, 6, 0]], [[1, 2], [2, 3], [3, 4], [4, 5]]);
    const cut = laid([[1, 0, 0], [2, 1.5, 0], [4, 4.5, 0], [5, 6, 0]], [[1, 2], [4, 5]]);
    const now = layoutOnWay(from(chain, cut), 0.5);
    expect(level(now, 0)).toEqual(expect.arrayContaining([[0, 1.5], [4.5, 6]]));
    // (the atom between goes into the one it is found from first; no line of it is ever longer than it was)
    for (const l of lines(now)) expect(size(l)).toBeLessThan(3);
    expect(lines(layoutOnWay(from(chain, cut), 0)).map((l) => [l.x1, l.x2].sort())).toEqual(expect.arrayContaining(chain.layout.lines.map((l) => [l.x1, l.x2].sort())));
  });

  it("has a double bond's two lines come out of one place, and a wedge open from its narrow end", () => {
    const double = from(ETHANE, laid([[1, 0, 0], [2, 1.5, 0], [3, 3, 0]], [[1, 2], [2, 3, 2]]));
    for (const e of [0.1, 0.5]) {
      const its = lines(layoutOnWay(double, e)).filter((l) => Math.max(l.x1, l.x2) > 1.5 + 1e-6);
      expect(its).toHaveLength(2);
      for (const l of its) expect(size(l)).toBeLessThan(1.5 * e + 1e-6);
      expect(Math.abs(its[0].y1 - its[1].y1)).toBeLessThan(0.6 * e);
    }
    const wedge = from(ETHANE, laid([[1, 0, 0], [2, 1.5, 0], [3, 3, 0]], [[1, 2], [2, 3, 1, "up"]]));
    const { polys, faint } = layoutOnWay(wedge, 0.5);
    expect(polys).toHaveLength(1);
    expect(faint?.polys?.[0] ?? 1).toBe(1);
    const xs = polys[0].points.map((p) => p.x);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([expect.closeTo(1.5, 1), expect.closeTo(2.25, 1)]);
  });

  it("has a ring fused on a bond open evenly out of that bond, whole all the way, and go back into it", () => {
    const y = 1.5;
    const ring = laid([[1, 0, 0], [2, 1.5, 0], [3, 1.5, y], [4, 0, y]], [[1, 2], [2, 3], [3, 4], [4, 1]]);
    for (const [way, e] of [[from(ETHANE, ring), 0.4], [from(ring, ETHANE), 0.6]] as const) {
      const now = layoutOnWay(way, e);
      expect(level(now, 0)).toEqual([[0, 1.5]]);
      expect(level(now, y * 0.4).map((l) => l.map((v) => Math.round(v * 1e6) / 1e6))).toEqual([[0, 1.5]]);
      expect(lines(now)).toHaveLength(4);
      expect(strong(now)).toBe(true);
    }
  });

  /** A ring of six standing on the bond of the atoms 1 and 2, the atoms 3 to 6 from 2 round to 1; `more`, what else it is laid out with. */
  const H = 1.5 * Math.sqrt(3);
  const SIX: A[] = [[1, 0, 0], [2, 1.5, 0], [3, 2.25, H / 2], [4, 1.5, H], [5, 0, H], [6, -0.75, H / 2]];
  const ROUND: B[] = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1]];
  /** Each line and cap drawn, and how strong, with the drawing turned over about the middle of that bond or not. */
  const told = (l: Layout, over: boolean) => {
    const x = (v: number) => (over ? 1.5 - v : v);
    const n = (v: number) => Math.round(v * 1e5) / 1e5 + 0;
    return [
      ...l.lines.map((m, i) => JSON.stringify([[[n(x(m.x1)), n(m.y1)], [n(x(m.x2)), n(m.y2)]].sort((a, b) => a[0] - b[0] || a[1] - b[1]), n(l.faint?.lines?.[i] ?? 1)])),
      ...l.fills.map((m, i) => JSON.stringify([n(x(m.c.x)), n(m.c.y), n(l.faint?.fills?.[i] ?? 1)])),
    ].sort();
  };

  it("has a ring of six on a bond the same ring in every frame, only flatter: as wide at its waist as it has come, its far bond level, alike on both sides", () => {
    const six = laid(SIX, ROUND);
    for (const [way, back] of [[from(ETHANE, six), false], [from(six, ETHANE), true]] as const) {
      for (const e of [0.05, 0.3, 0.7, 0.95]) {
        const now = layoutOnWay(way, back ? 1 - e : e);
        expect(told(now, true)).toEqual(told(now, false));
        expect(strong(now)).toBe(true);
        expect(lines(now)).toHaveLength(6);
        expect(level(now, H * e).map((l) => l.map((v) => Math.round(v * 1e6) / 1e6))).toEqual([[0, 1.5]]);
        const on = atomsOnWay(way, back ? 1 - e : e)!;
        expect(on.get(3)).toMatchObject({ x: expect.closeTo(1.5 + 0.75 * e, 6), y: expect.closeTo((H / 2) * e, 6) });
        expect(on.get(6)).toMatchObject({ x: expect.closeTo(-0.75 * e, 6), y: expect.closeTo((H / 2) * e, 6) });
      }
    }
    // (back in the middle of it: from where it is drawn)
    const half = { ...six, layout: layoutOnWay(from(ETHANE, six), 0.5), on: atomsOnWay(from(ETHANE, six), 0.5) };
    const back = layoutOnWay(from(half, ETHANE), 0.5);
    expect(told(back, true)).toEqual(told(back, false));
    expect(level(back, H / 4)).toHaveLength(1);
  });

  it("has a double bond of it one line at first, its second line parting from it, and the ring's circle and fill open with it from nothing", () => {
    const six = laid(SIX, [[1, 2], [2, 3], [3, 4], [4, 5, 2], [5, 6], [6, 1]]);
    const flat = lines(layoutOnWay(from(ETHANE, six), 0.001)).filter((l) => Math.abs(l.y1 - l.y2) < 1e-6);
    expect(flat).toHaveLength(3);
    for (const l of flat) expect(Math.abs(l.y1)).toBeLessThan(0.01);
    const benzene: B[] = ROUND.map(([a, b], i) => [a, b, i % 2 ? 2 : 1]);
    const base = laid(SIX, benzene);
    const round = layoutByStructure(base.atoms as Atom[], base.bonds as Bond[], { ...opts, aromaticCircle: true, ringFills: { "1-2-3-4-5-6": "#ffcc00" } }, 40, structureLayouts(), [], false, new Map());
    expect(round.circles).toHaveLength(1);
    for (const [way, back] of [[from(ETHANE, { ...base, layout: round }), false], [from({ ...base, layout: round }, ETHANE), true]] as const) {
      const now = layoutOnWay(way, back ? 0.75 : 0.25);
      expect(now.circles[0].c).toEqual({ x: expect.closeTo(0.75, 6), y: expect.closeTo(H / 8, 6) });
      expect(now.circles[0].r).toBeCloseTo(round.circles[0].r / 4, 6);
      // (ink all the way, as the lines of its ring are)
      expect(now.faint?.circles?.[0] ?? 1).toBe(1);
    }
  });

  it("has a part on two atoms no bond is between come in strength, all of it alike, from flat between them: a bridge, or the rest of a ring", () => {
    const [bent, mid]: [A[], B[]] = [[[1, 0, 0], [2, 2.6, 0], [7, 1.3, -0.75]], [[1, 7], [7, 2]]];
    const open = laid(bent, mid);
    const closed = laid([...bent, [3, 2.6, 1.5], [4, 1.3, 2.25], [5, 0, 1.5]], [...mid, [2, 3], [3, 4], [4, 5], [5, 1]]);
    for (const [way, back] of [[from(open, closed), false], [from(closed, open), true]] as const) {
      const now = layoutOnWay(way, back ? 0.8 : 0.2);
      expect(Array.from(now.faint!.lines!).filter((v) => v < 1)).toEqual([0, 0, 0, 0].map(() => expect.closeTo(0.2, 6)));
      expect(atomsOnWay(way, back ? 0.8 : 0.2)!.get(4)).toMatchObject({ x: expect.closeTo(1.3, 6), y: expect.closeTo(0.45, 6) });
      expect(atomsOnWay(way, back ? 0.8 : 0.2)!.get(3)).toMatchObject({ x: expect.closeTo(2.6, 6), y: expect.closeTo(0.3, 6) });
    }
  });

  it("has a ring on one atom open out of that atom, the same ring in every frame, and one more atom on a bond open out of the bond's middle", () => {
    const s = 1.5 / Math.SQRT2;
    const spiro = laid([[1, 0, 0], [2, 1.5, 0], [3, 1.5 + s, s], [4, 1.5 + 2 * s, 0], [5, 1.5 + s, -s]], [[1, 2], [2, 3], [3, 4], [4, 5], [5, 2]]);
    const now = layoutOnWay(from(ETHANE, spiro), 0.4);
    expect(strong(now)).toBe(true);
    for (const l of lines(now).filter((m) => Math.max(m.x1, m.x2) > 1.5 + 1e-6)) expect(size(l)).toBeCloseTo(0.6, 6);
    const three = from(ETHANE, laid([[1, 0, 0], [2, 1.5, 0], [3, 0.75, 1.3]], [[1, 2], [2, 3], [3, 1]]));
    expect(atomsOnWay(three, 0.25)!.get(3)).toMatchObject({ x: expect.closeTo(0.75, 6), y: expect.closeTo(0.325, 6) });
    expect(strong(layoutOnWay(three, 0.25))).toBe(true);
  });

  it("has no line of a ring run through the letters it is fused on: it opens out of as much of the bond as they leave drawn", () => {
    const was = laid([[1, 0, 0, "N"], [2, 1.5, 0]], [[1, 2]]);
    const six = laid(SIX.map(([id, x, y]) => (id === 1 ? [id, x, y, "N"] : [id, x, y])), ROUND);
    const cut = level(six.layout, 0)[0][0];
    expect(cut).toBeGreaterThan(0.3);
    const to = from(was, six);
    expect(atomsOnWay(to, 0)!.get(5)).toMatchObject({ x: expect.closeTo(cut, 6), y: 0 });
    for (const e of [0, 0.05, 0.1, 0.2, 0.4, 0.8]) {
      for (const l of lines(layoutOnWay(to, e))) {
        const [dx, dy] = [l.x2 - l.x1, l.y2 - l.y1];
        const t = Math.max(0, Math.min(1, -(l.x1 * dx + l.y1 * dy) / (dx * dx + dy * dy || 1)));
        expect(Math.hypot(l.x1 + dx * t, l.y1 + dy * t), `${e}`).toBeGreaterThan(0.6 * cut);
      }
    }
  });

  it("has a ring open so between two letters too that stay as they are, their bond drawn as it was", () => {
    const pair: A[] = [[1, 0, 0, "N"], [2, 1.5, 0, "N"], [7, -1, -1], [8, 2.5, -1]];
    const tied: B[] = [[1, 2], [1, 7], [2, 8]];
    const ringed = laid([...pair, ...SIX.slice(2)], [...ROUND, [1, 7], [2, 8]]);
    const [[x0, x1]] = level(ringed.layout, 0);
    expect(x0).toBeGreaterThan(0.1);
    const start = lines(layoutOnWay(from(laid(pair, tied), ringed), 0.001)).filter((l) => Math.max(Math.abs(l.y1), Math.abs(l.y2)) < 0.05);
    expect(start.length).toBeGreaterThan(1);
    for (const l of start) for (const x of [l.x1, l.x2]) expect(x > x0 - 0.02 && x < x1 + 0.02, `${x}`).toBe(true);
  });

  it("has an atom that goes out of a ring draw its two bonds back into it", () => {
    const at = (k: number): A => [k + 1, 1.5 * Math.cos((k * Math.PI) / 3), 1.5 * Math.sin((k * Math.PI) / 3)];
    const six = laid([0, 1, 2, 3, 4, 5].map(at), [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1]]);
    const five = laid([0, 1, 2, 3, 4].map(at), [[1, 2], [2, 3], [3, 4], [4, 5]]);
    const way = from(six, five);
    expect(lines(layoutOnWay(way, 0))).toHaveLength(6);
    const near = layoutOnWay(way, 0.999);
    // (what is left at the end is where it is at the end; the rest has come together, or lies between the two atoms it was bound to)
    const stays = lines(near).filter((l) => five.layout.lines.some((m) => Math.hypot(l.x1 - m.x1, l.y1 - m.y1) + Math.hypot(l.x2 - m.x2, l.y2 - m.y2) < 1e-3));
    expect(stays).toHaveLength(4);
    // (each of its two into the atom it was bound to, none left lying across)
    const [p, q] = [at(4), at(0)];
    const gone = lines(near).filter((l) => size(l) < 0.01);
    expect(gone).toHaveLength(2);
    for (const [, x, y] of [p, q]) expect(gone.some((l) => Math.hypot(l.x1 - x, l.y1 - y) < 0.01)).toBe(true);
    // (and out of them again)
    const back = layoutOnWay(from(five, six), 0.001);
    expect(lines(back).filter((l) => size(l) < 0.01)).toHaveLength(2);
  });

  it("is a way too where only letters of a label go or come, its symbol staying; none where the symbol is another", () => {
    const [n, plus, o] = [laid([[1, 0, 0], [2, 1.5, 0, "NH2"]], [[1, 2]]), laid([[1, 0, 0], [2, 1.5, 0, "NH"]], [[1, 2]]), laid([[1, 0, 0], [2, 1.5, 0, "O"]], [[1, 2]])];
    expect(from(n, plus).goes).toBe(true);
    expect(from(n, n).goes).toBe(false);
    expect(lines(layoutOnWay(from(n, o), 0.3))).toEqual(o.layout.lines);
  });

  it("has the letters of a new atom come with it, faint first, no line of its bond in them; and those of the atom it is on there at once", () => {
    const a = laid([[1, 0, 0], [2, 1.5, 0, "N"]], [[1, 2]]);
    const b = laid([[1, 0, 0], [2, 1.5, 0, "N"], [3, 3, 0, "O"]], [[1, 2], [2, 3]]);
    const way = from(a, b);
    const end = b.layout.texts.find((t) => t.atom === 2)!;
    const [x0, x1] = level(b.layout, 0).find(([x]) => x > 1.5)!;
    const gap = end.x - x1;
    expect(gap).toBeGreaterThan(0.1);
    let last = 0;
    for (const e of [0, 0.1, 0.5, 0.9]) {
      const now = layoutOnWay(way, e);
      const o = now.texts.find((t) => t.atom === 2)!;
      expect(o.opacity).toBeCloseTo(e, 6);
      const its = now.lines.map((l) => [Math.min(l.x1, l.x2), Math.max(l.x1, l.x2)]).filter(([x]) => x > 1.5)[0];
      expect(its[0]).toBeCloseTo(x0, 6);
      expect(o.x - its[1]).toBeCloseTo(gap, 6);
      expect(its[1]).toBeGreaterThanOrEqual(last);
      [, last] = its;
      expect(now.texts.find((t) => t.atom === 1)!.text).toBe(b.layout.texts.find((t) => t.atom === 1)!.text);
      expect(now.texts.find((t) => t.atom === 1)!.opacity).toBeUndefined();
    }
  });

  it("draws a bond back to beside the letters that stand where it was, not into them", () => {
    const a = laid([[1, 0, 0], [2, 1.5, 0, "N"], [3, 3, 0]], [[1, 2], [2, 3]]);
    const b = laid([[1, 0, 0], [2, 1.5, 0, "N"]], [[1, 2]]);
    const room = labelReach(b.layout, b.atoms, opts).get(2)!;
    expect(room.x1).toBeGreaterThan(1.9);
    for (const e of [0, 0.3, 0.9]) {
      const [[x0, x1]] = lines(layoutOnWay(from(a, b), e)).map((l) => [Math.min(l.x1, l.x2), Math.max(l.x1, l.x2)]).filter(([x]) => x > 1.5);
      expect(x0).toBeGreaterThanOrEqual(room.x1 - 1e-6);
      expect(x1).toBeGreaterThanOrEqual(x0 - 1e-6);
    }
  });

  // (a label gone, its bonds coming up to a bare corner; one that is left its symbol alone, for a bond that is new, single or double, out to a
  //  bare end, to letters or in a ring; one bond of two)
  const GOING: [what: string, was: LaidDrawing, end: LaidDrawing, atom: number][] = [
    ["a mass number's label at an end", laid([[1, 0, 0, "CH3"], [2, 1.5, 0]], [[1, 2]]), ETHANE, 1],
    ["a label in a chain", laid([[1, 0, 0], [2, 1.5, 0, "O"], [3, 3, 0]], [[1, 2], [2, 3]]), LONGER, 2],
    ["NH2 that takes a bond", laid([[1, 0, 0], [2, 1.5, 0, "N"]], [[1, 2]]), laid([[1, 0, 0], [2, 1.5, 0, "N"], [3, 2.8, -0.75]], [[1, 2], [2, 3]]), 2],
    ["NH2 that takes a double bond", laid([[1, 0, 0], [2, 1.5, 0, "N"]], [[1, 2]]), laid([[1, 0, 0], [2, 1.5, 0, "N"], [3, 2.8, -0.75]], [[1, 2], [2, 3, 2]]), 2],
    ["NH2 that takes a bond to letters", laid([[1, 0, 0], [2, 1.5, 0, "N"]], [[1, 2]]), laid([[1, 0, 0], [2, 1.5, 0, "N"], [3, 2.8, -0.75, "O"]], [[1, 2], [2, 3]]), 2],
    ["a label that takes a wedge", laid([[1, 0, 0], [2, 1.5, 0, "CH3"]], [[1, 2]]), laid([[1, 0, 0], [2, 1.5, 0], [3, 3, 0]], [[1, 2], [2, 3, 1, "up"]]), 2],
  ];
  for (const [what, was, end, id] of GOING)
    it(`runs no line, and stands no cap, in letters that go till they have, and closes up to its atom after them: ${what}`, () => {
      const way = from(was, end);
      expect([...way.yields]).toEqual([id]);
      const box = labelReach(was.layout, was.atoms, opts).get(id)!;
      const [x0, y0, x1, y1] = [box.x0, box.y0, box.x1, box.y1];
      // (within the letters' reach, but for what the bond that was there keeps beside them)
      const stood = shades(was.layout, [x0, y0, x1, y1]);
      const within = (l: Layout) => [...shades(l, [x0, y0, x1, y1]).keys()].filter((k) => !stood.has(k)).length;
      const e = (ms: number) => 1 - (1 - ms / 220) ** 3;
      expect(within(end.layout)).toBeGreaterThan(5);
      for (const ms of [17, 33, 50, 67, 80, 95]) expect(within(layoutOnWay(way, e(ms))), `${ms} ms on`).toBeLessThanOrEqual(2);
      // (then nearer in every frame, and there before the way is over)
      const near = [100, 117, 133, 150, 167, 180].map((ms) => within(layoutOnWay(way, e(ms))));
      near.slice(1).forEach((n, i) => expect(n).toBeGreaterThanOrEqual(near[i]));
      expect(near[near.length - 1] - within(end.layout)).toBeLessThanOrEqual(2);
    });

  it("has a sign that comes to stand elsewhere by its label go and come whole, no piece of its circle on its way from the one to the other", () => {
    const chain = (more: object): LaidDrawing => {
      const { atoms, bonds } = laid([[1, 0, 0], [2, 1.3, 0.75, "N", 1], [3, 2.6, 0]], [[1, 2], [2, 3]]);
      const as = atoms.map((x) => (x.id === 2 ? { ...x, ...more } : x));
      return { atoms: as, bonds, layout: layoutByStructure(as, [...bonds], opts, 40, structureLayouts(), [], false, new Map()) };
    };
    const [a, b] = [chain({}), chain({ radical: "doublet" })];
    const places = (l: Layout) => [...l.lines.flatMap((m) => [[m.x1, m.y1], [m.x2, m.y2]]), ...l.polys.flatMap((m) => m.points.map((p) => [p.x, p.y])), ...[...l.fills, ...l.circles].map((m) => [m.c.x, m.c.y])].map((p) => p.map((v) => v.toFixed(4)).join());
    const known = new Set([...places(a.layout), ...places(b.layout)]);
    // (the two stand apart by less than a piece of the one may lie from a piece of the other)
    expect(new Set(places(a.layout))).not.toEqual(new Set(places(b.layout)));
    for (const [from_, to] of [[a, b], [b, a]]) for (const e of [0.2, 0.5, 0.8]) expect(places(layoutOnWay(from(from_, to), e)).filter((p) => !known.has(p))).toEqual([]);
  });

  it("has a charge's sign made bold with its label be the one sign all the while, its strokes growing broader, never fainter", () => {
    const { atoms, bonds } = laid([[1, 0, 0], [2, 1.3, 0.75, "N", 1], [3, 2.6, 0]], [[1, 2], [2, 3]]);
    const made = (weight?: "bold"): LaidDrawing => {
      const as = atoms.map((x) => (x.id === 2 && weight ? { ...x, weight } : x));
      return { atoms: as, bonds, layout: layoutByStructure(as, [...bonds], opts, 40, structureLayouts(), [], false, new Map()) };
    };
    const [a, b] = [made(), made("bold")];
    // (its circle, in pieces)
    const broad = (l: Layout) => l.polys.map((p) => Math.hypot(p.points[0].x - p.points[1].x, p.points[0].y - p.points[1].y));
    expect([a.layout.polys.length, b.layout.polys.length]).toEqual([40, 40]);
    expect(broad(b.layout)[0]).toBeGreaterThan(broad(a.layout)[0] * 1.2);
    for (const [from_, to] of [[a, b], [b, a]])
      for (const e of [0.2, 0.5, 0.8]) {
        const l = layoutOnWay(from(from_, to), e);
        expect(l.faint?.polys ?? []).toEqual([]);
        expect(l.polys).toHaveLength(40);
        broad(l).forEach((w, k) => expect(w).toBeCloseTo(broad(from_.layout)[k] + (broad(to.layout)[k] - broad(from_.layout)[k]) * e, 4));
      }
  });

  it("asks no letters to go sooner where no bond is to run through them, and leaves what stays as the end has it", () => {
    const [nh2, nh] = [laid([[1, 0, 0], [2, 1.5, 0, "NH2"]], [[1, 2]]), laid([[1, 0, 0], [2, 1.5, 0, "NH"]], [[1, 2]])];
    const way = from(nh2, nh);
    expect(way.yields.size).toBe(0);
    expect(layoutOnWay(way, 0.4).lines[0]).toBe(nh.layout.lines[0]);
  });

  /** The drawing `e` of the way, as a next change finds it. */
  const midway = (b: LaidDrawing, way: ReturnType<typeof from>, e: number): LaidDrawing => ({ ...b, layout: layoutOnWay(way, e), on: atomsOnWay(way, e) });
  const sorted = (l: Layout) => lines(l).map((x) => [x.x1, x.y1, x.x2, x.y2].map((v) => Math.round(v * 1e6) / 1e6 + 0)).sort((p, q) => p[0] - q[0] || p[2] - q[2]);

  it("has a bond drawn back to beside letters gone as it is there, evenly: no dot of it left standing by them; one drawn back into a bare corner stays whole", () => {
    const chain = (el: string, n: number) => laid([[1, 0, 0], [2, 1.3, 0.75, el], ...([[3, 2.6, 0], [4, 3.9, 0.75]] as A[])].slice(0, n) as A[], ([[1, 2], [2, 3], [3, 4]] as B[]).slice(0, n - 1));
    // (the frames of a way, as the page takes them)
    const steps = Array.from({ length: 14 }, (_, k) => 1 - (1 - Math.min(1, (k + 1) / 13.2)) ** 3);
    for (const n of [3, 4]) {
      const [whole, left] = [chain("N", n), chain("N", 2)];
      const way = from(whole, left);
      /** How strong each thing right of the N is drawn. */
      const right = (l: Layout) => [...l.lines.map((x, i) => [Math.max(x.x1, x.x2), l.faint?.lines?.[i] ?? 1]), ...l.fills.map((f, i) => [f.c.x, l.faint?.fills?.[i] ?? 1])].filter(([x]) => x > 1.35).map(([, v]) => v);
      expect(right(layoutOnWay(way, 0.5)).length).toBeGreaterThan(0);
      expect(right(layoutOnWay(way, 0.5)).every((v) => v === 1)).toBe(true);
      const seen = steps.slice(0, -1).map((e) => Math.max(...right(layoutOnWay(way, e))));
      expect(seen[seen.length - 1]).toBeLessThan(0.05);
      expect(Math.max(...seen.map((v, i) => (i ? seen[i - 1] - v : 0)))).toBeLessThan(0.15);
      expect(seen.every((v, i) => !i || v <= seen[i - 1])).toBe(true);
      const bare = from(chain("C", n), chain("C", 2));
      expect(right(layoutOnWay(bare, 0.9)).length).toBeGreaterThan(0);
      expect(right(layoutOnWay(bare, 0.9)).every((v) => v === 1)).toBe(true);
    }
  });

  it("knows what is drawn by whose it is still, where a bond waits for letters to go: undone meanwhile, nothing stands by them that did not", () => {
    const [amine, imine] = [laid([[1, 0, 0], [2, 1.5, 0, "N"]], [[1, 2]]), laid([[1, 0, 0], [2, 1.5, 0, "N"], [3, 2.8, -0.75]], [[1, 2], [2, 3, 2]])];
    const mid = midway(imine, from(amine, imine), 0.5);
    expect(lines(mid.layout)).toHaveLength(1);
    const back = from(mid, amine);
    const drawn = (l: Layout) => l.fills.filter((_, i) => (l.faint?.fills?.[i] ?? 1) > 0).map((f) => [f.c.x, f.c.y].map((v) => v.toFixed(3)).join());
    for (const e of [0.1, 0.4, 0.8]) expect(new Set(drawn(layoutOnWay(back, e)))).toEqual(new Set(drawn(amine.layout)));
  });

  it("goes on from what is drawn as it is undone, deleted or grown on in the middle", () => {
    const mid = midway(LONGER, from(ETHANE, LONGER), 0.4);
    const back = from(mid, ETHANE);
    expect(sorted(layoutOnWay(back, 0))).toEqual(sorted(mid.layout));
    expect(level(layoutOnWay(back, 0.5), 0)).toEqual([[0, 1.5], [1.5, expect.closeTo(1.8, 6)]]);
    // (and there again before it is gone)
    const half = midway(ETHANE, back, 0.5);
    expect(half.on!.get(3)).toMatchObject({ into: 2 });
    const again = from(half, LONGER);
    expect(sorted(layoutOnWay(again, 0))).toEqual(sorted(half.layout));
    expect(level(layoutOnWay(again, 0.5), 0)).toEqual([[0, 1.5], [1.5, expect.closeTo(2.4, 6)]]);
    expect(strong(layoutOnWay(again, 0.5))).toBe(true);
    expect(atomsOnWay(again, 0)!.get(3)).toMatchObject({ x: expect.closeTo(half.on!.get(3)!.x, 6), y: 0 });
    // (one more out of the one still growing: from where that is drawn)
    const more = laid([[1, 0, 0], [2, 1.5, 0], [3, 3, 0], [4, 4.5, 0]], [[1, 2], [2, 3], [3, 4]]);
    const on = from(mid, more);
    expect(sorted(layoutOnWay(on, 0))).toEqual(sorted(mid.layout));
    expect(level(layoutOnWay(on, 0.5), 0).map((l) => l.map((v) => Math.round(v * 1e6) / 1e6))).toEqual([[0, 1.5], [1.5, 2.55], [2.55, 3.3]]);
  });

  it("takes of a long chain only what is another on its way: beside an atom put on, a line of another colour, one that was faint, a line gone from beside another", () => {
    const chain: A[] = Array.from({ length: 60 }, (_, k) => [k + 1, 1.3 * k, k % 2 ? 0.75 : 0]);
    const bonds: B[] = chain.slice(1).map(([id]) => [id - 1, id, id === 40 ? 2 : 1]);
    const [before, after] = [laid(chain, bonds), laid([...chain, [100, 1.3 * 20, -1.5]], [...bonds, [21, 100]])];
    const onWay = (a: LaidDrawing) => {
      const { marks } = from(a, after);
      return { lines: marks.lines.filter((m) => "mark" in m).length, fills: marks.fills.filter((m) => "mark" in m).length };
    };
    // (the new bond, and where it meets the two beside it)
    const plain = onWay(before);
    expect(plain.lines).toBeLessThanOrEqual(3);
    // (the line `k` of the start changed: `of` what it was)
    const changed = (k: number, of: (l: LineSeg) => LineSeg[]) => ({ ...before, layout: { ...before.layout, lines: before.layout.lines.flatMap((l, i) => (i === k ? of(l) : [l])) } });
    const k = 50;
    expect(onWay(changed(k, (l) => [{ ...l, color: "#ff0000" }])).lines).toBe(plain.lines + 1);
    expect(onWay(changed(k, (l) => [{ ...l, y1: l.y1 + 0.01 }])).lines).toBe(plain.lines + 1);
    const faint = { ...before, layout: { ...before.layout, faint: { lines: Float32Array.from(before.layout.lines, (_, i) => (i === k ? 0.5 : 1)) } } };
    expect(onWay(faint).lines).toBe(plain.lines + 1);
    expect(lines(layoutOnWay(from(faint, after), 0)).length).toBe(lines(layoutOnWay(from(before, after), 0)).length);
    expect(layoutOnWay(from(faint, after), 0.5).faint!.lines!.filter((v) => v > 0.6 && v < 0.9)).toHaveLength(1);
    // (one line more of a bond at the start than at the end: closes onto the one left, not gone at once)
    const [two] = before.layout.parts![0].whose!.lines.flatMap((w, i, all) => (all.indexOf(w) !== i ? [i] : []));
    const single = laid(after.atoms.map((a) => [a.id, a.x, a.y] as A), after.bonds.map((b) => [after.atoms[b.a1].id, after.atoms[b.a2].id] as B));
    const closing = layoutOnWay(from(before, single), 0.5);
    expect(two).toBeGreaterThan(0);
    expect(closing.lines.length).toBe(single.layout.lines.length + 1);
    // (and one more at the end than at the start, the first as it was: parts from that one, not there at once)
    const [part] = before.layout.parts!;
    const without = <T,>(all: readonly T[]) => all.filter((_, i) => i !== two);
    const one: LaidDrawing = { ...before, layout: { ...before.layout, lines: without(before.layout.lines), parts: [{ ...part, lines: part.lines - 1, whose: { ...part.whose!, lines: without(part.whose!.lines) } }] } };
    const parting = layoutOnWay(from(one, after), 0);
    expect(lines(parting).filter((l) => !one.layout.lines.some((m) => Math.hypot(l.x1 - m.x1, l.y1 - m.y1) + Math.hypot(l.x2 - m.x2, l.y2 - m.y2) < 0.1) && size(l) > 0.1)).toEqual([]);
  });

  it("goes on where the ring goes too that an atom on its way out hung on: that one's bond closes into it, wherever it is meanwhile", () => {
    const ring: A[] = [[1, 0, 0], [2, 1.5, 0], [3, 0, 1.5], [4, 1.5, 1.5]];
    const four: B[] = [[1, 2], [1, 3], [3, 4], [4, 2]];
    const full = laid([...ring, [5, -1.06, 2.56]], [...four, [3, 5]]);
    const square = laid(ring, four);
    const mid = midway(square, from(full, square), 0.4);
    const way = from(mid, ETHANE);
    expect(sorted(layoutOnWay(way, 0))).toEqual(sorted(mid.layout));
    // (the ring flat on the bond it was on, half way there at a height of what is left; and the bond of the atom that went first ends at its corner)
    const half = layoutOnWay(way, 0.5);
    const top = lines(half).find((l) => [l.y1, l.y2].every((y) => Math.abs(y - 0.75) < 1e-6))!;
    const [x0, x1] = [Math.min(top.x1, top.x2), Math.max(top.x1, top.x2)];
    expect([x0, x1]).toEqual([expect.closeTo(0, 6), expect.closeTo(1.5, 6)]);
    const last = lines(half).filter((l) => [l.y1, l.y2].some((y) => y > 0.76));
    expect(last).toHaveLength(1);
    expect(Math.min(Math.hypot(last[0].x1, last[0].y1 - 0.75), Math.hypot(last[0].x2, last[0].y2 - 0.75))).toBeLessThan(1e-6);
    expect(layoutOnWay(way, 1)).toBe(ETHANE.layout);
  });

  it("goes on where a piece of a chain goes too that one on its way out hung on, between two atoms that stay: what went first closes into it still", () => {
    const chain: A[] = [[1, 0, 0], [2, 1.3, 0.75], [3, 2.6, 0], [4, 3.9, 0.75], [5, 5.2, 0], [6, 6.5, 0.75], [7, 7.8, 0], [8, 9.1, 0.75], [9, 1.3, 2.25], [10, 10.4, 0], [11, -1.3, 0.75]];
    const bonds: B[] = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [2, 9], [8, 10], [1, 11]];
    const cut = laid(chain.filter(([id]) => ![5, 6, 7].includes(id)), bonds.filter((b) => ![5, 6, 7].some((id) => b.includes(id))));
    const mid = midway(cut, from(laid(chain, bonds), cut), 0.2);
    const left = laid(chain.filter(([id]) => [1, 8, 9, 10, 11].includes(id)), [[8, 10], [1, 11]]);
    const way = from(mid, left);
    expect(sorted(layoutOnWay(way, 0))).toEqual(sorted(mid.layout));
    for (const l of layoutOnWay(way, 0.5).lines) for (const v of [l.x1, l.y1, l.x2, l.y2]) expect(Number.isFinite(v)).toBe(true);
    expect(layoutOnWay(way, 1)).toBe(left.layout);
  });

  it("has a line of which only the far end is elsewhere go there, and a ring's circle go on as its ring's, whichever atom it is nearest to", () => {
    const before = laid([[1, 0, 0], [2, 1.5, 0], [3, 3, 0]], [[1, 2], [2, 3]]);
    const [first, ...rest] = before.layout.lines;
    const half = layoutOnWay(from({ ...before, layout: { ...before.layout, lines: [{ ...first, x2: first.x2 - 0.2 }, ...rest] } }, LONGER), 0.5);
    expect(lines(half).filter((l) => Math.abs(l.x1 - first.x1) < 1e-6).map((l) => l.x2)).toEqual([expect.closeTo(first.x2 - 0.1, 6)]);
    const base = laid(SIX, ROUND.map(([a, b], i) => [a, b, i % 2 ? 2 : 1]));
    const round = () => layoutByStructure(base.atoms as Atom[], base.bonds as Bond[], { ...opts, aromaticCircle: true }, 40, structureLayouts(), [], false, new Map());
    const [ring] = round().circles;
    for (const off of [-0.4, 0.4]) {
      const was = { ...base, layout: { ...round(), circles: [{ ...ring, c: { x: ring.c.x + off, y: ring.c.y + off } }] } };
      expect(layoutOnWay(from(was, { ...base, layout: round() }), 0.5).circles.map((o) => o.c)).toEqual([{ x: expect.closeTo(ring.c.x + off / 2, 6), y: expect.closeTo(ring.c.y + off / 2, 6) }]);
    }
  });

  it("has an atom put where another was grow out while that one goes back, though what is drawn is the same", () => {
    const way = from(ETHANE, laid([[1, 0, 0], [3, 1.5, 0]], [[1, 3]]));
    expect(level(layoutOnWay(way, 0.25), 0).sort((p, q) => p[1] - q[1])).toEqual([[0, expect.closeTo(0.375, 6)], [0, expect.closeTo(1.125, 6)]]);
  });

  it("knows each label by its atom, however many went before it: only those that are another are on their way", () => {
    const [as, bs]: [A[], B[]] = [[], []];
    for (let k = 0; k < 40; k++) {
      as.push([k + 1, 1.3 * k, k % 2 ? 0.75 : 0, k % 2 ? "N" : "C"]);
      if (k) bs.push([k, k + 1]);
    }
    const [was, end] = [laid(as, bs), laid(as.slice(24), bs.slice(24))];
    const way = from(was, end);
    expect(way.goes).toBe(true);
    // (the N the chain is cut beside has one more H: all the others as the end has them, the same objects)
    const drawn = layoutOnWay(way, 0.5).texts;
    expect(end.layout.texts.filter((t) => !drawn.includes(t)).length).toBeLessThanOrEqual(1);
    const coloured = laid(as.slice(24), bs.slice(24));
    coloured.layout.texts.forEach((t) => (t.color = "#ff0000"));
    const half = layoutOnWay(from(was, coloured), 0.5).texts.slice(1);
    expect(half.length).toBeGreaterThan(5);
    for (const t of half) expect(t.color).toBe("#8a0a0a");
  });

  it("has a bond that ends where it was go with its atoms all the same, where the rest of its structure is turned about it", () => {
    const chain = (turn: number) => laid([[1, -1.5, 0], [2, 0, 0], ...[1, 2, 3, 4, 5].map((k): A => [k + 2, 1.5 * k * Math.cos(turn), 1.5 * k * Math.sin(turn)])], [1, 2, 3, 4, 5, 6].map((k): B => [k, k + 1]));
    const [a, b] = [chain(0.3), chain(1.7)];
    const places = (d: LaidDrawing) => new Map(d.atoms.map((x) => [x.id, { x: x.x, y: x.y }]));
    const plan = planGlide(places(a), places(b), [[1, 2, 3, 4, 5, 6, 7]]);
    const way = wayBetween(a, b, plan, inks);
    for (const e of [0.3, 0.6]) {
      const at = glideAt(plan, places(a), e);
      const [first] = layoutOnWay(way, e).lines;
      const [p, q] = [at.get(1)!, at.get(2)!];
      expect(Math.hypot(p.x + 1.5, p.y)).toBeGreaterThan(0.1);
      expect(Math.min(Math.hypot(first.x1 - p.x, first.y1 - p.y), Math.hypot(first.x2 - p.x, first.y2 - p.y))).toBeLessThan(1e-6);
      expect(Math.min(Math.hypot(first.x1 - q.x, first.y1 - q.y), Math.hypot(first.x2 - q.x, first.y2 - q.y))).toBeLessThan(1e-6);
    }
  });

  it("has a charge's sign come and go in the time of a letter, where the symbol it is by stays, or it is by a bare corner; and at once with a symbol that is another", () => {
    const three = (el: string, charge?: number) => laid([[1, 0, 0], [2, 1.3, 0.75, el, charge], [3, 2.6, 0]], [[1, 2], [2, 3]]);
    /** How strong the sign of `d` is drawn, `e` of the way and `tint` of a letter's fade in: each of its strokes, all alike. */
    const sign = (d: Layout, whole: LaidDrawing) => {
      const { layout } = whole;
      const { whose } = layout.parts![0];
      const its = [...layout.polys.filter((_, i) => whose!.polys[i] > NOBODY), ...layout.lines.filter((_, i) => whose!.lines[i] > NOBODY)];
      expect(its).toHaveLength(42);
      return [...new Set(its.map((m) => {
        const kind = "points" in m ? "polys" : "lines";
        const near = (o: object): boolean => Object.entries(m).every(([k, v]) => (k === "color" || k === "widthPx" ? true : k === "points" ? (o as Poly).points.length === v.length && (o as Poly).points.every((q, j) => Math.hypot(q.x - v[j].x, q.y - v[j].y) < 1e-6) : Math.abs((o as Record<string, number>)[k] - v) < 1e-6));
        const i = d[kind].findIndex(near);
        return i < 0 ? 0 : (d.faint?.[kind]?.[i] ?? 1);
      }))];
    };
    for (const [el, was] of [["N", undefined], ["C", undefined]] as const) {
      const [plain, charged] = [three(el, was), three(el, 1)];
      expect(sign(charged.layout, charged)).toEqual([1]);
      const [comes, goes] = [from(plain, charged), from(charged, plain)];
      expect([comes.goes, goes.goes]).toEqual([true, true]);
      for (const [e, tint] of [[0.21, 0.14], [0.5, 0.4], [0.9, 1]]) {
        expect(sign(layoutOnWay(comes, e, tint), charged)).toEqual([expect.closeTo(tint, 6)]);
        expect(sign(layoutOnWay(goes, e, tint), charged)).toEqual([expect.closeTo(1 - tint, 6)]);
      }
    }
    // (another symbol: its letters are there at once, and the sign with them)
    const other = three("N", 1);
    expect(sign(layoutOnWay(from(three("O"), other), 0.2, 0.1), other)).toEqual([1]);
  });

  it("is on no way where a whole structure comes beside one that stays", () => {
    const two = laid([[1, 0, 0], [2, 1.5, 0], [8, 0, 5], [9, 1.5, 5]], [[1, 2], [8, 9]]);
    expect(from(ETHANE, two).goes).toBe(false);
  });

  it("has what goes go on going while something else of it changes", () => {
    const half = midway(ETHANE, from(LONGER, ETHANE), 0.5);
    const now = from(half, laid([[1, 0, 0], [2, 1.5, 0]], [[1, 2, 2]]));
    expect(level(layoutOnWay(now, 0), 0)).toEqual(expect.arrayContaining([[1.5, expect.closeTo(2.25, 6)]]));
    expect(level(layoutOnWay(now, 0.5), 0)).toEqual(expect.arrayContaining([[1.5, expect.closeTo(1.875, 6)]]));
  });

  it("takes what a stroke of the pointer laid down as the atoms made of it: there already, or on from where it is drawn", () => {
    const led = laid([[1, 0, 0], [2, 1.5, 0], [-1, 3, 0]], [[1, 2], [2, -1]]);
    expect(from(strokeMade(led, LONGER), LONGER).goes).toBe(false);
    const late = laid([[1, 0, 0], [2, 1.5, 0], [-1, 2.6, 0]], [[1, 2], [2, -1]]);
    const way = from(strokeMade(late, LONGER), LONGER);
    expect(level(layoutOnWay(way, 0), 0)[1][1]).toBeCloseTo(2.6, 6);
    expect(atomsOnWay(way, 0)!.get(3)!.x).toBeCloseTo(2.6, 6);
    expect(level(layoutOnWay(way, 0.5), 0)[1][1]).toBeCloseTo(2.8, 6);
    // (let go of without a bond: back into the atom it was led from)
    expect(level(layoutOnWay(from(strokeMade(led, ETHANE), ETHANE), 0.5), 0)[1][1]).toBeCloseTo(2.25, 6);
  });

  describe("and bonds of it drawn otherwise meanwhile", () => {
    const C3 = (order: 1 | 2 = 1, stereo?: "up" | "down", el = "C", charge?: number) => laid([[1, 0, 0], [2, 1.3, 0.75], [3, 2.6, 0, el, charge]], [[1, 2], [2, 3, order, stereo]]);
    const C4 = (order: 1 | 2 = 1, stereo?: "up" | "down", el = "C", charge?: number) => laid([[1, 0, 0], [2, 1.3, 0.75], [3, 2.6, 0, el, charge], [4, 3.9, 0.75]], [[1, 2], [2, 3, order, stereo], [3, 4]]);
    const hexagon = (n: number, first: 1 | 2, more: B[] = []) => laid([0, 1, 2, 3, 4, 5].slice(0, n).map((k): A => [k + 1, 1.5 * Math.cos((k * Math.PI) / 3), 1.5 * Math.sin((k * Math.PI) / 3)]), [...[0, 1, 2, 3, 4, 5].flatMap((k): B[] => (k < n - 1 || (n === 6 && k === 5) ? [[k + 1, ((k + 1) % 6) + 1, (k % 2 ? 3 - first : first) as 1 | 2]] : [])), ...more]);
    const open6 = (more: B[] = []) => laid([0, 1, 2, 3, 4, 5].map((k): A => [k + 1, 1.5 * Math.cos((k * Math.PI) / 3), 1.5 * Math.sin((k * Math.PI) / 3)]), [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], ...more]);
    const ROOM = [-2, -2, 4.4, 2] as const;
    /** What the drawings `a` and `b` differ by, in ink, each point as strong as it is there. */
    const change = (a: Layout, b: Layout) => {
      const [p, q] = [shades(a, ROOM), shades(b, ROOM)];
      let n = 0;
      for (const [k, v] of p) n += Math.abs(v - (q.get(k) ?? 0));
      for (const [k, v] of q) if (!p.has(k)) n += v;
      return n;
    };
    /** Each step of a way, `n` in all, from `then` on; the last is the end. */
    const steps = (a: LaidDrawing, b: LaidDrawing, n = 12) => {
      const way = from(a, b);
      return [a.layout, ...Array.from({ length: n }, (_, k) => layoutOnWay(way, (k + 1) / n))];
    };
    const largest = (all: Layout[]) => Math.max(...all.slice(1).map((l, k) => change(all[k], l)));
    const total = (all: Layout[]) => all.slice(1).reduce((n, l, k) => n + change(all[k], l), 0);
    const at = (a: LaidDrawing, b: LaidDrawing, e: number): LaidDrawing => {
      const way = from(a, b);
      return { ...b, layout: layoutOnWay(way, e), on: atomsOnWay(way, e) };
    };
    const CASES: Record<string, [LaidDrawing, LaidDrawing]> = {
      "an atom put on and its bond made double": [C3(), C4(2)],
      "an atom taken off and the double bond single": [C4(2), C3()],
      "an atom put on and the bond wedged": [C3(), C4(1, "up")],
      "an atom put on and a wedge hashed": [C3(1, "up"), C4(1, "down")],
      "a label another as its bond changes order": [C3(1, undefined, "N"), C3(2, undefined, "N")],
      "a label another, its bond double, an atom put on": [C3(1, undefined, "N"), C4(2, undefined, "N")],
      "a charge put on as an atom comes": [C3(1, undefined, "N"), C4(1, undefined, "N", 1)],
      "a wedge at an atom that goes": [C3(1, "up"), laid([[1, 0, 0], [2, 1.3, 0.75]], [[1, 2]])],
      "a hashed wedge at an atom that goes": [C3(1, "down"), laid([[1, 0, 0], [2, 1.3, 0.75]], [[1, 2]])],
      "a corner out of a benzene ring": [hexagon(6, 2), hexagon(5, 2)],
      "a corner out, the double bonds the other way": [hexagon(6, 2), hexagon(5, 1)],
      "a chain closed to a ring, its bonds the other way": [hexagon(5, 1), hexagon(6, 2)],
    };
    for (const [name, [a, b]] of Object.entries(CASES))
      it(`goes over with no jump and comes to the end: ${name}`, () => {
        const all = steps(a, b);
        expect(largest(all) / total(all)).toBeLessThan(0.17);
        // (nothing of it done and undone on the way: hardly more ink goes and comes than what the two differ by)
        expect(change(all[11], b.layout)).toBeLessThan(0.17 * total(all));
        expect(layoutOnWay(from(a, b), 1)).toBe(b.layout);
      });
    const TWICE: Record<string, [LaidDrawing, LaidDrawing, LaidDrawing]> = {
      "an atom deleted during a wedge's way": [C4(), C4(1, "up"), laid([[1, 0, 0], [2, 1.3, 0.75], [3, 2.6, 0]], [[1, 2], [2, 3, 1, "up"]])],
      "the wedge's own atom deleted during its way": [C3(), C3(1, "down"), laid([[1, 0, 0], [2, 1.3, 0.75]], [[1, 2]])],
      "a bond's order during its atom's coming": [laid([[1, 0, 0], [2, 1.3, 0.75]], [[1, 2]]), C3(), C3(2)],
      "a wedge during its atom's coming": [laid([[1, 0, 0], [2, 1.3, 0.75]], [[1, 2]]), C3(), C3(1, "up")],
      "a hashed wedge during its atom's coming, by letters": [laid([[1, 0, 0], [2, 1.3, 0.75]], [[1, 2]]), C3(1, undefined, "N"), C3(1, "down", "N")],
      "a wedge turned hashed during its atom's coming": [laid([[1, 0, 0], [2, 1.3, 0.75]], [[1, 2]]), C3(1, "up"), C3(1, "down")],
      "a bond that closes a ring wedged as it comes": [open6(), open6([[6, 1]]), open6([[6, 1, 1, "up"]])],
      "a bond's order during a ring's opening": [hexagon(2, 1), hexagon(6, 1), hexagon(6, 2)],
      "Undo of an atom and a double bond in the middle": [C3(), C4(2), C3()],
      "Undo of an atom and a hashed wedge in the middle": [C3(), C4(1, "down"), C3()],
      "a charge put on during a wedge's way": [C4(1, undefined, "N"), C4(1, "up", "N"), C4(1, "up", "N", 1)],
      "a charge put on during its atom's coming": [laid([[1, 0, 0], [2, 1.3, 0.75]], [[1, 2]]), C3(1, undefined, "N"), C3(1, undefined, "N", 1)],
    };
    it("has a bond still growing go from one line to two and back as lines, however little of it letters leave drawn, its caps at their ends", () => {
      const ETHYL = laid([[1, 0, 0], [2, 1.3, 0.75]], [[1, 2]]);
      for (const el of ["C", "N"])
        for (const [first, then] of [[1, 2], [2, 1]] as const) {
          const mid = at(ETHYL, C3(first, undefined, el), 0.1);
          for (const e of [0.2, 0.5, 0.8]) {
            const l = layoutOnWay(from(mid, C3(then, undefined, el)), e);
            expect(l.polys).toEqual([]);
            for (const { c } of l.fills) expect(Math.min(...l.lines.flatMap((x) => [Math.hypot(x.x1 - c.x, x.y1 - c.y), Math.hypot(x.x2 - c.x, x.y2 - c.y)]))).toBeLessThan(1e-6);
          }
        }
    });
    it("has a bond that closes a ring come and go in strength, where it is; and the circle of a ring no bond is under as strong as its lines", () => {
      const [open, shut] = [open6(), open6([[6, 1]])];
      const its = shut.layout.lines.findIndex((l) => [l.x1, l.x2].every((x) => x > 0.7) && Math.max(l.y1, l.y2) < 0.1);
      for (const [a, b, e] of [[open, shut, 0.3], [shut, open, 0.7]] as const) {
        const l = layoutOnWay(from(a, b), e);
        const i = l.lines.findIndex((x) => JSON.stringify([x.x1, x.y1, x.x2, x.y2]) === JSON.stringify([shut.layout.lines[its]].map((y) => [y.x1, y.y1, y.x2, y.y2])[0]));
        expect(l.faint!.lines![i]).toBeCloseTo(0.3, 6);
      }
      const round = (d: LaidDrawing): LaidDrawing => ({ ...d, layout: { ...d.layout, circles: [{ c: { x: 0, y: 0 }, r: 0.9, key: "ring" }], parts: d.layout.parts!.map((p, k, all) => ({ ...p, circles: k === all.length - 1 ? 1 : 0 })) } });
      const l = layoutOnWay(from(laid(open6().atoms.slice(0, 3).map((a): A => [a.id, a.x, a.y]), [[1, 2], [2, 3]]), round(open6([[6, 1]]))), 0.25);
      expect(l.circles[0].r).toBeCloseTo(0.9 / 4, 6);
      expect(l.faint!.circles![0]).toBeCloseTo(0.25, 6);
      expect(Math.min(...l.faint!.lines!)).toBeCloseTo(0.25, 6);
    });
    for (const [name, [a, b, c]] of Object.entries(TWICE))
      for (const e of [0.3, 0.7])
        it(`goes on from what is drawn, with no jump: ${name}, ${e} of the way`, () => {
          const mid = at(a, b, e);
          const all = steps(mid, c);
          // (cut back at once for letters that are another; else it sets out from what was drawn, to the digit)
const letters = (d: LaidDrawing) => JSON.stringify(d.layout.texts.map((x) => x.text));
          expect(change(mid.layout, layoutOnWay(from(mid, c), 1e-6)) / total(all)).toBeLessThan(letters(mid) === letters(c) ? 0.003 : 0.03);
          expect(change(all[0], all[1])).toBeGreaterThan(0);
          expect(largest(all) / total(all)).toBeLessThan(0.2);
        });
  });
});

describe("a bond drawn as another kind", () => {
  type Kind = Partial<Pick<Bond, "order" | "stereo" | "narrow" | "display" | "dative" | "doubleMode">>;
  const KINDS: Record<string, Kind> = {
    line: {},
    double: { order: 2, doubleMode: "left" },
    wedge: { stereo: "up", narrow: 1 },
    wedgeBack: { stereo: "up", narrow: 2 },
    hashedWedge: { stereo: "down", narrow: 1 },
    hashedBack: { stereo: "down", narrow: 2 },
    bold: { display: "bold" },
    hashed: { display: "hashed" },
    dashed: { display: "dashed" },
    wavy: { stereo: "wavy" },
    dative: { dative: true },
  };
  /** Four atoms in a zigzag about a bond that lies along x, drawn as `kind`; a nitrogen at its end, or not. */
  const chain = (kind: Kind, el = "C", next: Kind = {}): LaidDrawing => {
    const at = [[-0.9, 1.56], [0, 0], [1.8, 0], [2.7, -1.56]];
    const atoms = at.map(([x, y], i) => ({ id: i + 1, el: i === 2 ? el : "C", x, y }) as Atom);
    const bonds = [0, 1, 2].map((i) => ({ id: 11 + i, a1: i, a2: i + 1, order: 1, stereo: "none", ...(i === 1 ? kind : i === 2 ? next : {}) }) as Bond);
    return { atoms, bonds, layout: layoutByStructure(atoms, bonds, opts, 40, structureLayouts(), [], false, new Map()) };
  };
  const ROOM = [-0.3037, -0.7011, 2.1, 0.7] as const;
  const NONE = { parts: [] };
  const wayOf = (a: LaidDrawing, b: LaidDrawing) => wayBetween(a, b, NONE, { line: "#141414", label: "#141414" });
  const names = Object.keys(KINDS);

  for (const el of ["C", "N"])
    it(`starts from the ink there was and comes to the ink there is to be, from every kind to every other, at ${el === "C" ? "a bare atom" : "a label"}`, () => {
      const drawn = names.map((k) => chain(KINDS[k], el));
      const inks = drawn.map((d) => ink(d.layout, ROOM));
      const line = inks[0].size;
      for (let i = 0; i < names.length; i++)
        for (let j = 0; j < names.length; j++) {
          if (i === j) continue;
          const way = wayOf(drawn[i], drawn[j]);
          // (where the label is another - an H more or less - its bonds are cut back for it at once)
          const [then, now] = [drawn[i], drawn[j]].map((d) => JSON.stringify(d.layout.texts.map((t) => t.runs ?? t.text)));
          if (then === now) expect(apart(ink(layoutOnWay(way, 1e-6), ROOM), inks[i]) / line, `${names[i]} to ${names[j]}, its start`).toBeLessThan(0.07);
          expect(apart(ink(layoutOnWay(way, 1 - 1e-6), ROOM), inks[j]) / line, `${names[i]} to ${names[j]}, its end`).toBeLessThan(0.07);
        }
    }, measured(780));

  /** The ink of the bond in the middle at `y` = 0 or nearby: from where to where along it there is some, piece by piece. */
  const runsOf = (l: Layout, y = 0): [number, number][] => {
    const wide = Math.ceil((ROOM[2] - ROOM[0]) / STEP);
    const row = Math.round((y - ROOM[1]) / STEP) * wide;
    const all = ink(l, ROOM);
    const out: [number, number][] = [];
    for (let i = 0; i < wide; i++) {
      if (!all.has(row + i)) continue;
      const last = out[out.length - 1];
      if (last && i - last[1] === 1) last[1] = i;
      else out.push([i, i]);
    }
    return out.map(([a, b]) => [ROOM[0] + a * STEP, ROOM[0] + b * STEP]);
  };
  const gapsOf = (l: Layout) => runsOf(l).slice(1).map(([a], i) => a - runsOf(l)[i][1]).reduce((a, b) => a + b, 0);

  it("parts a wedge, a bar and a line into strokes whose gaps open from nothing, all the way wider, and closes them again", () => {
    for (const from of ["line", "wedge", "bold"])
      for (const to of ["hashedWedge", "dashed"]) {
        const [a, b] = [chain(KINDS[from]), chain(KINDS[to])];
        for (const [way, at] of [[wayOf(a, b), (e: number) => e], [wayOf(b, a), (e: number) => 1 - e]] as const) {
          const gaps = [1e-6, 0.25, 0.5, 0.75, 1 - 1e-6].map((e) => gapsOf(layoutOnWay(way, at(e))));
          expect(gaps[0], `${from} to ${to}`).toBe(0);
          for (let i = 1; i < gaps.length; i++) expect(gaps[i], `${from} to ${to}, step ${i}`).toBeGreaterThan(gaps[i - 1]);
          // (as many strokes from the first of it as there are at rest)
          expect(runsOf(layoutOnWay(way, at(0.5))).length).toBe(runsOf(b.layout).length);
        }
      }
  }, measured(400));

  it("goes by the plain line, half way, between two kinds with nothing in common, and is never still there", () => {
    const line = ink(chain({}).layout, ROOM);
    for (const [a, b] of [["wavy", "hashedWedge"], ["wavy", "wedge"], ["wedge", "wedgeBack"], ["hashedWedge", "hashedBack"], ["dative", "dashed"], ["dative", "hashedWedge"]]) {
      const way = wayOf(chain(KINDS[a]), chain(KINDS[b]));
      expect(apart(ink(layoutOnWay(way, 0.5), ROOM), line) / line.size, `${a} to ${b}`).toBeLessThan(0.1);
      // (a fifth of either's own shape still there, or there already, a tenth of the way to either side)
      for (const [e, k] of [[0.4, a], [0.6, b]] as const) expect(apart(ink(layoutOnWay(way, e), ROOM), line), `${a} to ${b} at ${e}`).toBeGreaterThan(0.07 * apart(ink(chain(KINDS[k]).layout, ROOM), line));
    }
    // (and not where they have: a wedge parts into its strokes as it is)
    expect(apart(ink(layoutOnWay(wayOf(chain(KINDS.wedge), chain(KINDS.hashedWedge)), 0.5), ROOM), line) / line.size).toBeGreaterThan(0.5);
  });

  it("has a wave grow out of the line, from no height, and a dative bond's head out of the line's end", () => {
    const high = (l: Layout) => {
      const wide = Math.ceil((ROOM[2] - ROOM[0]) / STEP);
      return Math.max(...[...ink(l, ROOM)].filter((n) => (n % wide) * STEP > 0.6 && (n % wide) * STEP < 2).map((n) => Math.abs(ROOM[1] + Math.floor(n / wide) * STEP)));
    };
    for (const kind of ["wavy", "dative"]) {
      const [line, to] = [chain({}), chain(KINDS[kind])];
      const [none, full] = [high(line.layout), high(to.layout)];
      expect(full).toBeGreaterThan(2 * none);
      for (const e of [0.25, 0.5, 0.75]) {
        expect(high(layoutOnWay(wayOf(line, to), e)), `${kind} at ${e}`).toBeCloseTo(none + (full - none) * e, 1);
        expect(high(layoutOnWay(wayOf(to, line), 1 - e)), `${kind} back at ${e}`).toBeCloseTo(none + (full - none) * e, 1);
      }
    }
  });

  it("changed again on the way, goes on from the ink there is, whatever it was and is to be", () => {
    for (const [a, b, c] of [["line", "hashedWedge", "line"], ["wedge", "hashedWedge", "wedge"], ["wavy", "hashedWedge", "dashed"], ["line", "wavy", "line"], ["line", "dative", "wavy"], ["wedge", "wedgeBack", "wedge"], ["line", "wavy", "bold"]])
      for (const e of [0.2, 0.6]) {
        const [from, to, then] = [a, b, c].map((k) => chain(KINDS[k]));
        const half = { atoms: to.atoms, bonds: to.bonds, layout: layoutOnWay(wayOf(from, to), e) };
        const now = ink(half.layout, ROOM);
        const again = wayOf(half, then);
        const what = `${a} to ${b}, at ${e} to ${c}`;
        expect(apart(ink(layoutOnWay(again, 0), ROOM), now), what).toBe(0);
        expect(apart(ink(layoutOnWay(again, 1e-6), ROOM), now) / now.size, what).toBeLessThan(0.07);
        const there = ink(then.layout, ROOM);
        expect(apart(ink(layoutOnWay(again, 1 - 1e-6), ROOM), there) / there.size, what).toBeLessThan(0.07);
      }
  }, measured(320));

  it("goes so, too, where its structure is turned, turned over and moved at the same time", () => {
    const moved = (d: LaidDrawing, over: boolean): LaidDrawing => {
      const atoms = d.atoms.map((a) => ({ ...a, x: 5 + 0.6 * a.x - 0.8 * (over ? -a.y : a.y), y: 3 + 0.8 * a.x + 0.6 * (over ? -a.y : a.y) }) as Atom);
      return { atoms, bonds: d.bonds, layout: layoutByStructure(atoms, d.bonds as Bond[], opts, 40, structureLayouts(), [], false, new Map()) };
    };
    const all = [-3, -3, 9, 9] as const;
    for (const over of [false, true])
      for (const [k, l] of [["wedge", "hashedWedge"], ["hashedWedge", "wedgeBack"], ["line", "wavy"], ["dative", "dashed"]]) {
        const [a, b] = [chain(KINDS[k]), moved(chain(KINDS[l]), over)];
        const way = wayBetween(a, b, planned(a, b));
        const [from, to] = [ink(a.layout, all), ink(b.layout, all)];
        expect(apart(ink(layoutOnWay(way, 1e-6), all), from) / from.size, `${k} to ${l}, its start`).toBeLessThan(0.05);
        expect(apart(ink(layoutOnWay(way, 1 - 1e-6), all), to) / to.size, `${k} to ${l}, its end`).toBeLessThan(0.05);
      }
  });

  it("is known again as what it is: a wave on its way is a wave, not pieces, and a stroke the stroke it was", () => {
    const half = (a: string, b: string): LaidDrawing => ({ ...chain(KINDS[b]), layout: layoutOnWay(wayOf(chain(KINDS[a]), chain(KINDS[b])), 0.6) });
    const back = layoutOnWay(wayOf(half("wavy", "line"), chain(KINDS.wavy)), 0.5);
    expect(back.polys).toHaveLength(0);
    // (an arrow's head half in comes out again)
    const head = layoutOnWay(wayOf(half("dative", "line"), chain(KINDS.dative)), 0.5);
    expect(head.polys.map((p) => p.points.length)).toContain(3);
  });

  it("is cut back from the first frame for a label that is another, by its shape too", () => {
    const [bare, amine] = [chain(KINDS.wedge), chain(KINDS.hashedWedge, "N")];
    const by = [1.7, -0.3, 1.9, 0.3] as const;
    expect(ink(bare.layout, by).size).toBeGreaterThan(20);
    for (const e of [0, 1e-6, 0.3, 0.8]) expect(ink(layoutOnWay(wayOf(bare, amine), e), [1.7, 0.1, 1.9, 0.3]).size, `at ${e}`).toBe(0);
  });

  it("has a wedge fold to its line on the one bond while it opens on the next", () => {
    const [a, b] = [chain({ stereo: "up", narrow: 2 }), chain({}, "C", { stereo: "up", narrow: 2 })];
    const size = (l: Layout) => ink(l, ROOM).size;
    const way = wayOf(a, b);
    const all = [0.01, 0.25, 0.5, 0.75, 0.99].map((e) => size(layoutOnWay(way, e)));
    for (let i = 1; i < all.length; i++) expect(all[i]).toBeLessThan(all[i - 1]);
    const next = (l: Layout) => ink(l, [1.8, -1.9, 3.2, -0.6]).size;
    const its = [0.01, 0.25, 0.5, 0.75, 0.99].map((e) => next(layoutOnWay(way, e)));
    for (let i = 1; i < its.length; i++) expect(its[i]).toBeGreaterThan(its[i - 1]);
  });
});

describe("a double bond that moves to the next", () => {
  const lay = (atoms: Atom[], orders: [number, number, number][]): LaidDrawing => {
    const bonds = orders.map(([a1, a2, order], i) => ({ id: 50 + i, a1, a2, order, stereo: "none" }) as Bond);
    return { atoms, bonds, layout: layoutByStructure(atoms, bonds, opts, 40, structureLayouts(), [], false, new Map()) };
  };
  const long = (l: LineSeg) => Math.hypot(l.x2 - l.x1, l.y2 - l.y1);

  it("slides its second line over there, a line all the way: the bonds' own lines stand", () => {
    const at = [[0, 0], [1.56, 0.9], [3.12, 0], [4.68, 0.9]];
    const atoms = at.map(([x, y], i) => ({ id: i + 1, el: "C", x, y }) as Atom);
    const [a, b] = [lay(atoms, [[0, 1, 2], [1, 2, 1], [2, 3, 1]]), lay(atoms, [[0, 1, 1], [1, 2, 2], [2, 3, 1]])];
    const way = wayBetween(a, b, { parts: [] });
    const own = (l: LineSeg) => atoms.some((p) => Math.hypot(l.x1 - p.x, l.y1 - p.y) < 1e-6) && atoms.some((p) => Math.hypot(l.x2 - p.x, l.y2 - p.y) < 1e-6);
    const [from] = a.layout.lines.filter((l) => !own(l));
    const [to] = b.layout.lines.filter((l) => !own(l));
    for (const e of [0.25, 0.5, 0.75]) {
      const now = layoutOnWay(way, e);
      expect(now.faint).toBeUndefined();
      expect(now.lines).toHaveLength(4);
      const [on] = now.lines.filter((l) => !own(l));
      const mid = (l: LineSeg) => [(l.x1 + l.x2) / 2, (l.y1 + l.y2) / 2];
      mid(on).forEach((v, i) => expect(v).toBeCloseTo(mid(from)[i] + (mid(to)[i] - mid(from)[i]) * e, 6));
      expect(long(on)).toBeGreaterThan(0.6 * Math.min(long(from), long(to)));
    }
  });

  it("goes with all of a ring's at once, the same way round, no two lines on one another", () => {
    const atoms = [0, 1, 2, 3, 4, 5].map((k) => ({ id: k + 1, el: "C", x: 1.8 * Math.cos((k * Math.PI) / 3), y: 1.8 * Math.sin((k * Math.PI) / 3) }) as Atom);
    // (its bonds in an order in which the first to be had would leave the last without)
    const ring = (odd: boolean) => lay(atoms, [0, 4, 2, 1, 3, 5].map((k) => [k, (k + 1) % 6, (k % 2 === 1) === odd ? 2 : 1]));
    for (const [a, b] of [[ring(false), ring(true)], [ring(true), ring(false)]]) {
      const way = wayBetween(a, b, { parts: [] });
      const inner = (l: Layout) => l.lines.filter((m) => Math.hypot(m.x1, m.y1) < 1.7);
      const angle = (m: LineSeg) => Math.atan2(m.y1 + m.y2, m.x1 + m.x2);
      const before = inner(a.layout).map(angle);
      const turned = [0.25, 0.5, 0.75].map((e) => {
        const its = inner(layoutOnWay(way, e));
        expect(its).toHaveLength(3);
        const by = its.map((m) => before.map((v) => Math.atan2(Math.sin(angle(m) - v), Math.cos(angle(m) - v))).sort((x, y) => Math.abs(x) - Math.abs(y))[0]);
        for (const v of by) expect(v).toBeCloseTo(by[0], 6);
        return by[0];
      });
      expect(Math.abs(turned[1])).toBeCloseTo(Math.PI / 6, 6);
      expect(Math.sign(turned[0])).toBe(Math.sign(turned[1]));
    }
  });
});
