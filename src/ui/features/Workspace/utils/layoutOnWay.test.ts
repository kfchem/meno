import { describe, expect, it } from "vitest";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { NOBODY, type Atom, type Bond, type Circle, type Layout, type LineSeg, type Poly } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { glideAt, partsOf, planGlide } from "./glide";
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

/** What is drawn at any strength, each by its numbers. */
const seen = (l: Layout, kind: "lines" | "polys" | "fills") =>
  (l[kind] as object[])
    .filter((_, i) => (l.faint?.[kind]?.[i] ?? 1) > 0)
    .map((x) => JSON.stringify("points" in x ? (x.points as { x: number; y: number }[]).map((p) => [p.x, p.y]).sort() : "x1" in x ? [x] : [(x as Circle).c, (x as Circle).r]))
    .sort();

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
    end.layout.lines.forEach((l) => expect(last.lines.some((m) => Math.hypot(l.x1 - m.x1, l.y1 - m.y1, l.x2 - m.x2, l.y2 - m.y2) < 1e-6)).toBe(true));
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
      expect(lines.length).toBeGreaterThanOrEqual(12);
      for (const l of lines) for (const p of [{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }]) expect(off(p)).toBeLessThan(L / 3);
      for (const t of now.texts.filter((x) => at.has(end.atoms[x.atom!].id))) {
        const a = at.get(end.atoms[t.atom!].id)!;
        expect(Math.hypot(t.x - a.x, t.y - a.y)).toBeLessThan(1e-9);
      }
    }
  });

  it("fades out what only the start has and in what only the end has, and nothing both have", () => {
    // (the wedge goes over from the methyl to the oxygen: each opens from the plain line it has in the other's drawing, which fades, or folds onto it)
    expect(was.layout.polys.length).toBeGreaterThan(0);
    for (const e of [0.25, 0.75]) {
      const { faint, polys, lines, parts } = layoutOnWay(way, e);
      expect(polys).toHaveLength(end.layout.polys.length + 1);
      expect(faint!.polys).toBeUndefined();
      expect([...faint!.lines!].filter((s) => s < 1).sort()).toEqual([0.25, 0.75]);
      expect(lines.slice(0, parts![0].lines)).toHaveLength(end.layout.parts![0].lines + 1);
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
    // (as strong as it was, what was on its way out or in)
    const sum = (l: Layout) => [...(l.faint?.lines ?? [])].filter((s) => s > 0 && s < 1).map((s) => Math.round(s * 1e6) / 1e6).sort();
    expect(sum(back)).toEqual(sum(half));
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
    expect(low.faint?.lines?.length).toBe(low.lines.length);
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

  it("has a double bond's second line go across to its other side, whole", () => {
    const [left, right] = [zigzag({ order: 2, doubleMode: "left" }), zigzag({ order: 2, doubleMode: "right" })];
    const [a, b] = [left, right].map((d) => middle(d.layout).find((v) => Math.abs(v) > 0.1)!);
    expect(a * b).toBeLessThan(0);
    const now = layoutOnWay(from(left, right), 0.25);
    expect(middle(now)).toHaveLength(2);
    expect(middle(now).find((v) => Math.abs(v) > 1e-3)).toBeCloseTo(a + (b - a) * 0.25, 3);
    expect(whole(now)).toBe(true);
  });

  it("has a wedge open from its bond's line and fold onto it, the line fading; a hashed bond's strokes fade", () => {
    const [plain, wedge, hashed] = [zigzag({}), zigzag({ stereo: "up", narrow: 1 }), zigzag({ stereo: "down", narrow: 1 })];
    const wide = (l: Layout) => Math.max(...l.polys[0].points.map((q) => Math.abs((q.x - 1.56) * (-dy / long) + (q.y - 0.9) * (dx / long))));
    const full = wide(wedge.layout);
    const opening = from(plain, wedge);
    expect(layoutOnWay(opening, 0).faint!.polys![0]).toBe(0);
    for (const e of [0.25, 0.75]) {
      const now = layoutOnWay(opening, e);
      expect(wide(now)).toBeCloseTo(full * e, 6);
      expect(now.faint?.polys).toBeUndefined();
      expect([...now.faint!.lines!].filter((v) => v < 1).map((v) => +v.toFixed(6))).toEqual([1 - e]);
      expect(wide(layoutOnWay(from(wedge, plain), e))).toBeCloseTo(full * (1 - e), 6);
    }
    const strokes = layoutOnWay(from(plain, hashed), 0.25);
    const n = hashed.layout.lines.length - 2;
    expect(n).toBeGreaterThan(2);
    expect([...strokes.faint!.lines!].filter((v) => v < 1).map((v) => +v.toFixed(6)).sort()).toEqual([...Array(n).fill(0.25), 0.75]);
    // (each stroke where it is at the end: none of them come out of the line)
    for (const l of hashed.layout.lines.filter((x) => Math.hypot(x.x2 - x.x1, x.y2 - x.y1) < 0.5)) expect(strokes.lines.some((x) => Math.hypot(x.x1 - l.x1, x.y1 - l.y1) < 1e-9)).toBe(true);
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
  const from = (a: LaidDrawing, b: LaidDrawing) => wayBetween(a, b, { parts: [] }, inks, () => labelReach(b.layout, b.atoms, opts));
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
      expect(now.faint!.circles![0]).toBeCloseTo(0.25, 6);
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
});
