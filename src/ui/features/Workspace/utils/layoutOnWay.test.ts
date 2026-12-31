import { describe, expect, it } from "vitest";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import type { Atom, Bond, Circle, Layout, LineSeg } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { partsOf, planGlide } from "./glide";
import { measured } from "../../../../testing/timeouts";
import { layoutOnWay, wayBetween, type LaidDrawing } from "./layoutOnWay";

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

/** Where there is ink of a drawing, in steps of `STEP` over the room of a bond along x about `at`: each point of ink, by its number. None of it see-through. */
const STEP = 0.02;
function ink(l: Layout, [x0, y0, x1, y1]: readonly [number, number, number, number]): Set<number> {
  const out = new Set<number>();
  const wide = Math.ceil((x1 - x0) / STEP);
  const fill = (points: readonly { x: number; y: number }[], within: (x: number, y: number) => boolean) => {
    const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
    for (let j = Math.max(0, Math.floor((Math.min(...ys) - y0) / STEP)); j <= (Math.min(y1, Math.max(...ys)) - y0) / STEP; j++)
      for (let i = Math.max(0, Math.floor((Math.min(...xs) - x0) / STEP)); i <= (Math.min(x1, Math.max(...xs)) - x0) / STEP; i++) if (within(x0 + i * STEP, y0 + j * STEP)) out.add(j * wide + i);
  };
  const there = (kind: "lines" | "polys" | "fills", i: number) => {
    expect(l.faint?.[kind]?.[i] ?? 1, `how strong ${kind} ${i} is`).toBe(1);
    return true;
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

  it("tells a charge's sign and its circle its own atom's, and a radical's dot, whichever atom they stand nearest to", () => {
    // (diethylamine: set beside the NH2, the sign stands nearer to the end of the chain than to the N)
    const chain = (n: Partial<Atom>, el: "N" | "C") => ({
      atoms: [0, 1, 2, 3, 4].map((i): Atom => ({ id: i + 1, x: 1.3 * i, y: i % 2 ? 0.75 : 0, r: 0.9, el: i === 2 ? el : "C", ...(i === 2 ? n : {}) })),
      bonds: [0, 1, 2, 3].map((i) => ({ a1: i, a2: i + 1, order: 1 as const })),
    });
    for (const [n, el] of [[{ charge: 1 }, "N"], [{ charge: 1 }, "C"], [{ radical: "doublet" }, "C"]] as const) {
      const [bare, marked] = [drawing([chain({}, el)]), drawing([chain(n, el)])];
      const { whose, lines, polys, fills } = marked.layout.parts![0];
      const plain = bare.layout.parts![0];
      const more = { lines: lines - plain.lines, polys: polys - plain.polys, fills: fills - plain.fills };
      expect(more).toEqual("charge" in n ? { lines: 2, polys: 40, fills: 0 } : { lines: 0, polys: 0, fills: 1 });
      for (const kind of ["lines", "polys", "fills"] as const) if (more[kind]) expect(new Set(whose![kind].slice(-more[kind]))).toEqual(new Set([-3]));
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

  it("is on no way where nothing of it is drawn otherwise, nor where an atom came to it", () => {
    const kept = structureLayouts();
    const a = zigzag({}, "N", kept);
    expect(from(a, zigzag({}, "N")).goes).toBe(false);
    const more = zigzag({ order: 2 }, "N");
    const atoms = [...more.atoms, { id: 9, el: "C", x: 6.24, y: 0 } as Atom];
    const bonds = [...more.bonds, { id: 19, a1: 3, a2: 4, order: 1, stereo: "none" } as Bond];
    const grown = { atoms, bonds, layout: layoutByStructure(atoms, bonds, opts, 40, structureLayouts(), [], false, new Map()) };
    expect(from(a, grown).goes).toBe(false);
    expect(from(grown, a).goes).toBe(false);
    expect(layoutOnWay(from(a, grown), 0).lines).toEqual(grown.layout.lines);
    // (nor where another drawing stands in its place, its atoms numbered as those there were: a file opened)
    const other = zigzag({ order: 2 }, "N");
    const moved = other.atoms.map((x) => ({ ...x, x: x.x + 0.2 }) as Atom);
    const opened = { ...other, atoms: moved, layout: layoutByStructure(moved, other.bonds as Bond[], opts, 40, structureLayouts(), [], false, new Map()) };
    expect(from(a, opened).goes).toBe(false);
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
