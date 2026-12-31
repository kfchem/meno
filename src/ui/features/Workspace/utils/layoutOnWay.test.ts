import { describe, expect, it } from "vitest";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import type { Atom, Bond, Circle, Layout, LineSeg } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { partsOf, planGlide } from "./glide";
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
