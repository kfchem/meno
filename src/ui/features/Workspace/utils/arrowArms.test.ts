import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { armTaken, arrowLines, arrowOfLines, laid as lying } from "../../../../lib/chem/arrowBranches";
import { ARROW_CLEAR, captionLines, captionPlace, wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { cornerAt } from "../../../../lib/chem/reactionArrow";
import { arrowEnds } from "../../../../lib/chem/reactionScheme";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { emptyWorkspaceDocument, updateArrow, type WorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import type { Arrow, Atom, Caption } from "../store/types";
import { ARROW_MOST, arrowsAsLaid, wordsAsLaid, type Laid } from "./arrowWords";

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const set = labelSetOf(opts);
const em = opts.fontPx;
const gap = ARROW_CLEAR * em;
/** The conditions of the look: a Dess-Martin oxidation, as a chemist types them. */
const DMP = "DMP (1.2 equiv), NaHCO3, CH2Cl2, rt, 2 h";
type Pt = { x: number; y: number };

const through = (points: Pt[], id = 1): Arrow => lying({ id, x: 0, y: 0, angle: 0, length: 1 } as Arrow, arrowOfLines({ line: points, branches: [] }, true));
const half = (text: string) => {
  const s = wordsSet({ text, x: 0, y: 0 }, opts, set);
  return { w: s.halfW, h: s.halfH };
};
/** Words put down over an arrow as a drag of them there puts them: over its longest arm (or, -1, under it). */
const over = (text: string, a: Arrow, side = 1, id = 7, others: Caption[] = []): Caption => {
  const { line } = arrowLines(a);
  const lengths = line.slice(1).map((q, i) => Math.hypot(q.x - line[i].x, q.y - line[i].y));
  const k = lengths.indexOf(Math.max(...lengths));
  const [p, q] = [line[k], line[k + 1]];
  const n = { x: (-(q.y - p.y) / lengths[k]) * side, y: ((q.x - p.x) / lengths[k]) * side };
  const at = captionPlace({ x: (p.x + q.x) / 2 + n.x * em, y: (p.y + q.y) / 2 + n.y * em }, half(text), [a], em, others.map((o) => ({ ...o, halfW: half(o.text).w, halfH: half(o.text).h })));
  expect(at.arrow).toBe(a.id);
  return { id, text, x: at.x, y: at.y, arrow: a.id };
};
const doc = (a: Arrow, captions: Caption[], more: Partial<WorkspaceDocument> = {}): WorkspaceDocument => ({ ...emptyWorkspaceDocument(), arrows: [a], captions, ...more }) as WorkspaceDocument;
const laid = (d: WorkspaceDocument, id = 7): Laid => wordsAsLaid(d, opts).find((c) => c.id === id)!;
const linesOf = (c: Laid) => captionLines(c.text, em, set, undefined, c.breaks);
/** The least room between words as they are laid and the arrow's own line: none, where it runs through them. */
const clearOf = (c: Laid, a: Arrow) => {
  const s = wordsSet(c, opts, set);
  const pts = arrowLines(a).line;
  let least = Infinity;
  for (let i = 1; i < pts.length; i++)
    for (let t = 0; t <= 400; t++) {
      const [x, y] = [pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * t) / 400, pts[i - 1].y + ((pts[i].y - pts[i - 1].y) * t) / 400];
      least = Math.min(least, Math.hypot(Math.max(0, Math.abs(x - c.x) - s.halfW), Math.max(0, Math.abs(y - c.y) - s.halfH)));
    }
  return least;
};
/** The corner `c` put in, or moved to, `at`: as the drag of a handle does it, from the arrow and its words as they were taken hold of. */
const cornerTo = (d: WorkspaceDocument, held: WorkspaceDocument, index: number, insert: boolean, at: Pt): WorkspaceDocument => {
  const a = held.arrows[0];
  const { from, to } = arrowEnds(a);
  const corners = [...(a.corners ?? [])];
  corners.splice(index, insert ? 0 : 1, cornerAt(from, to, at));
  return updateArrow(d, a.id, { corners }, undefined, { arrow: a, words: held.captions! });
};
const wide = (text: string) => 2 * half(text).w;

/** The look's arrow: down, and then level, as long as its words and a little more. */
const DOWN = 2.6 * L;
const LEVEL = wide(DMP) + 0.8 * L;
const elbow = through([{ x: 0, y: DOWN }, { x: 0, y: 0 }, { x: LEVEL, y: 0 }]);

describe("the words of an arrow that turns, as an arm of it is bent once more", () => {
  const held = doc(elbow, [over(DMP, elbow)]);

  it("stand over the level arm on one line, as they were put, to begin with", () => {
    expect(laid(held)).toBe(held.captions![0]);
    expect(clearOf(laid(held), elbow)).toBeGreaterThan(0.9 * gap);
  });

  it("never have the line through them, whichever way and however far its middle is taken", () => {
    let d = held;
    for (const x of [0.3, 0.5, 0.65, 0.8])
      for (let y = -6; y <= 6; y += 0.25) {
        d = cornerTo(d, held, 1, true, { x: x * LEVEL, y: y * L });
        const c = laid(d);
        expect(clearOf(c, d.arrows[0]), `${x} ${y}: ${linesOf(c).join(" / ")}`).toBeGreaterThan(0.45 * gap);
        expect(arrowsAsLaid(d, opts)[0]).toBe(d.arrows[0]);
      }
  });

  it("are where they stood in the hand once let go, by whatever way it was taken there, and where they were as it is brought back", () => {
    const at = { x: 0.65 * LEVEL, y: -2 * L };
    let d = held;
    // (by way of where they stand over the middle of one of the two arms)
    for (const p of [{ x: 0.5 * LEVEL, y: -0.2 * L }, { x: 0.9 * LEVEL, y: 0.1 * L }, { x: 0.3 * LEVEL, y: 0.1 * L }, { x: 0.8 * LEVEL, y: 3 * L }, at]) d = cornerTo(d, held, 1, true, p);
    const once = cornerTo(held, held, 1, true, at);
    expect(d.captions![0].x).toBeCloseTo(once.captions![0].x, 9);
    expect(d.captions![0].y).toBeCloseTo(once.captions![0].y, 9);
    expect([laid(d).x, laid(d).y, laid(d).breaks]).toEqual([laid(once).x, laid(once).y, laid(once).breaks]);
    const back = updateArrow(d, 1, { corners: elbow.corners }, undefined, { arrow: elbow, words: held.captions! });
    expect(back.captions![0].x).toBeCloseTo(held.captions![0].x, 9);
    expect(back.captions![0].y).toBeCloseTo(held.captions![0].y, 9);
  });

  it("stand by the longer of the two arms it is parted into, whichever that is", () => {
    const by = (x: number) => laid(cornerTo(held, held, 1, true, { x: x * LEVEL, y: -2 * L })).by?.slice(0, 3);
    expect([by(0.45), by(0.55)]).toEqual(["2/3", "1/3"]);
  });

  it("stand by the longer arm it is parted into, on the side they were, half an em clear of it", () => {
    const d = cornerTo(held, held, 1, true, { x: 0.8 * LEVEL, y: -2 * L });
    const c = laid(d);
    expect(linesOf(c)).toEqual(["DMP (1.2 equiv), NaHCO3, CH2Cl2,", "rt, 2 h"]);
    // (the arm from (0, 0) to there: its middle under them, and they as far off it as words put down by it)
    const u = { x: 0.8 * LEVEL, y: -2 * L };
    const l = Math.hypot(u.x, u.y);
    const [cx, cy] = [c.x - u.x / 2, c.y - u.y / 2];
    const s = wordsSet(c, opts, set);
    expect(Math.abs((cx * u.x + cy * u.y) / l)).toBeLessThanOrEqual(l / 6 + 1e-9);
    expect((-cx * u.y + cy * u.x) / l - (Math.abs(u.y) * s.halfW + Math.abs(u.x) * s.halfH) / l).toBeCloseTo(gap, 6);
  });
});

/** The words' boxes as they are laid: whether two of them lie on each other. */
const overlap = (a: Laid, b: Laid) => {
  const [p, q] = [wordsSet(a, opts, set), wordsSet(b, opts, set)];
  return Math.abs(a.x - b.x) < p.halfW + q.halfW - 1e-6 && Math.abs(a.y - b.y) < p.halfH + q.halfH - 1e-6;
};
/** Numbers from 0 to 1, the same each time. */
const numbers = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

describe("the words of an arrow that turns", () => {
  it("never have its line through them, nor lie on each other, however many corners it has and whichever way they lie", () => {
    const n = numbers(7);
    for (let i = 0; i < 300; i++) {
      const points = [{ x: 0, y: 0 }];
      for (let k = 0; k < 2 + Math.floor(5 * n()); k++) {
        const [at, far] = [2 * Math.PI * n(), (1 + 9 * n()) * L];
        points.push({ x: points[k].x + far * Math.cos(at), y: points[k].y + far * Math.sin(at) });
      }
      const a = through(points);
      const words = [over(["THF", DMP, "H2, Pd/C, EtOH"][i % 3], a)];
      words.push(over("93%", a, -1, 8), over("6 h", a, 1, 9, words));
      // (as they are put; and as one of its corners, or its point, is then taken elsewhere)
      const held = doc(a, words);
      const j = 1 + Math.floor((points.length - 1) * n());
      const moved = points.map((p, k) => (k === j ? { x: p.x + 8 * L * (n() - 0.5), y: p.y + 8 * L * (n() - 0.5) } : p));
      const { id: _id, ...place } = through(moved);
      for (const d of [held, updateArrow(held, 1, place, undefined, { arrow: a, words })]) {
        const all = [7, 8, 9].map((id) => laid(d, id));
        for (const c of all) expect(clearOf(c, d.arrows[0]), `${i}: ${JSON.stringify(arrowLines(d.arrows[0]).line)} ${linesOf(c)}`).toBeGreaterThan(0.45 * gap);
        expect([overlap(all[0], all[1]), overlap(all[0], all[2]), overlap(all[1], all[2])], `${i}`).toEqual([false, false, false]);
      }
    }
  });

  it("stand beside an arm nearer upright than level, half an em clear of it, and go with it as it is turned", () => {
    const tall = through([{ x: 0, y: 8 * L }, { x: 0, y: 0 }, { x: 3 * L, y: 0 }]);
    const held = doc(tall, [over("PCC, CH2Cl2", tall)]);
    const c = laid(held);
    expect(c).toBe(held.captions![0]);
    expect([c.y, c.x - half("PCC, CH2Cl2").w]).toEqual([expect.closeTo(4 * L, 6), expect.closeTo(gap, 6)]);
    // (on one line however long they are, with nothing beside them)
    const long = over(DMP, tall);
    expect(laid(doc(tall, [long]))).toBe(long);
    // (its foot taken aside: the arm leans, and they stand by its middle still, as clear of it)
    const d = cornerTo(held, held, 0, false, { x: 3 * L, y: 0 });
    const [w, u] = [laid(d), { x: 3 / Math.hypot(3, 8), y: -8 / Math.hypot(3, 8) }];
    const s = half("PCC, CH2Cl2");
    expect((w.x - 1.5 * L) * u.x + (w.y - 4 * L) * u.y).toBeCloseTo(0, 6);
    expect(-(w.x - 1.5 * L) * u.y + (w.y - 4 * L) * u.x).toBeCloseTo(gap + Math.abs(u.y) * s.w + Math.abs(u.x) * s.h, 6);
  });

  it("go to the next longest arm that has room, where something stands beside theirs", () => {
    const a = through([{ x: 0, y: 0 }, { x: 0, y: -4 * L }, { x: 12 * L, y: -4 * L }, { x: 12 * L, y: -14 * L }]);
    const words = over("NaBH4, MeOH", a);
    expect(laid(doc(a, [words])).y).toBeCloseTo(-4 * L + gap + half("NaBH4, MeOH").h, 6);
    // (walls of atoms on both sides of the level arm, no word of them between: they go by the long upright one, which has nothing beside it)
    const wall = [-1, 1].flatMap((s, i) => Array.from({ length: 41 }, (_, k) => ({ id: 100 * (i + 1) + k, x: (-1 + 0.3 * k) * L, y: (-4 + 0.75 * s) * L, el: "C" })));
    const bonds = [100, 200].flatMap((from) => Array.from({ length: 40 }, (_, k) => ({ id: from + k, a: from + k, b: from + k + 1, order: 1 as const })));
    const d = doc(a, [{ ...words, text: DMP }], { model: { ...emptyWorkspaceDocument().model, atoms: wall as Atom[], bonds } } as Partial<WorkspaceDocument>);
    const c = laid(d);
    expect(c.by?.startsWith("2/3/")).toBe(true);
    expect(Math.abs(c.x - 12 * L)).toBeCloseTo(gap + wordsSet(c, opts, set).halfW, 6);
  });

  it("keep their order and the room between them as their arm turns", () => {
    const first = over("LiAlH4", elbow);
    const held = doc(elbow, [first, over("THF, 0 \u00b0C", elbow, 1, 8, [first])]);
    const d = updateArrow(held, 1, armTaken(elbow, "head", { x: 14 * L, y: 14 * L }, { near: 0.3 * L, shortest: 0.5 * L }), undefined, { arrow: elbow, words: held.captions! });
    const out = (c: Caption) => (c.y - c.x) / Math.SQRT2;
    const reach = (c: Caption) => (half(c.text).w + half(c.text).h) / Math.SQRT2;
    const [p, q] = [laid(d), laid(d, 8)];
    expect(out(p) - reach(p)).toBeCloseTo(gap, 6);
    expect(out(q) - reach(q) - out(p) - reach(p)).toBeCloseTo(0.25 * em, 6);
  });

  it("moved off its arms' middles by hand, stay where they were put as long as the line is clear of them", () => {
    const words = { ...over("THF", elbow), x: LEVEL * 0.8 };
    expect(laid(doc(elbow, [words]))).toBe(words);
    const on = { ...words, y: 0.1 * em };
    expect(clearOf(laid(doc(elbow, [on])), elbow)).toBeGreaterThan(0.9 * gap);
  });
});

describe("the point of an arrow that turns pulled in", () => {
  const how = { near: 0.3 * L, shortest: 0.5 * L };
  const held = doc(elbow, [over(DMP, elbow)]);
  const pulled = (to: Pt, free = false) => updateArrow(held, 1, armTaken(elbow, "head", to, { ...how, free }), undefined, { arrow: elbow, words: held.captions! });

  it("changes that arm alone, as long as it is pulled, and never drawn out for its words", () => {
    for (const s of [0.9, 0.46, 0.2, 1.4]) {
      // (the pointer a little off the level: the right angle stays one)
      const d = pulled({ x: s * LEVEL, y: 0.04 * s * LEVEL });
      const { line } = arrowLines(arrowsAsLaid(d, opts)[0]);
      expect(line).toHaveLength(3);
      expect(line[0]).toEqual({ x: expect.closeTo(0, 9), y: expect.closeTo(DOWN, 9) });
      expect(line[1]).toEqual({ x: expect.closeTo(0, 9), y: expect.closeTo(0, 9) });
      expect(line[2].y).toBeCloseTo(0, 9);
      expect(line[2].x).toBeCloseTo(s * LEVEL * Math.hypot(1, 0.04), 9);
    }
  });

  it("goes in steps of 15 degrees away from there, and freely once the pointer has paused", () => {
    const at = (deg: number) => ({ x: 10 * Math.cos((deg * Math.PI) / 180), y: 10 * Math.sin((deg * Math.PI) / 180) });
    const angle = (d: WorkspaceDocument) => {
      const { line } = arrowLines(d.arrows[0]);
      return (Math.atan2(line[2].y - line[1].y, line[2].x - line[1].x) * 180) / Math.PI;
    };
    expect(angle(pulled(at(33)))).toBeCloseTo(30, 6);
    expect(angle(pulled(at(33), true))).toBeCloseTo(33, 6);
    expect(angle(pulled(at(3)))).toBeCloseTo(0, 6);
    expect(angle(pulled(at(3), true))).toBeCloseTo(3, 6);
  });

  it("leaves a right angle that lies aslant one", () => {
    const [c, s] = [Math.cos(0.4), Math.sin(0.4)];
    const turned = through([{ x: -3 * s, y: 3 * c }, { x: 0, y: 0 }, { x: 9 * c, y: 9 * s }]);
    const { line } = arrowLines({ ...turned, ...armTaken(turned, "head", { x: 5 * c - 0.3 * s, y: 5 * s + 0.3 * c }, how) } as Arrow);
    expect(line[2].x * c + line[2].y * s).toBeCloseTo(Math.hypot(5, 0.3), 9);
    expect(-line[2].x * s + line[2].y * c).toBeCloseTo(0, 9);
  });

  it("never brings it nearer its corner than an arrow is short", () => {
    const { line } = arrowLines({ ...elbow, ...armTaken(elbow, "head", { x: how.shortest / 10, y: 0 }, how) } as Arrow);
    expect(line[2]).toEqual({ x: expect.closeTo(how.shortest, 9), y: expect.closeTo(0, 9) });
  });

  it("takes its tail alike: the corner and the point where they are", () => {
    const { line } = arrowLines({ ...elbow, ...armTaken(elbow, "tail", { x: 0.1, y: 1.4 * DOWN }, how) } as Arrow);
    expect(line[0]).toEqual({ x: expect.closeTo(0, 9), y: expect.closeTo(Math.hypot(1.4 * DOWN, 0.1), 9) });
    expect(line.slice(1)).toEqual([{ x: expect.closeTo(0, 9), y: expect.closeTo(0, 9) }, { x: expect.closeTo(LEVEL, 9), y: expect.closeTo(0, 9) }]);
  });

  it("has its words over it in as few lines as there is room for, clear of the other arm", () => {
    const lines = (s: number) => linesOf(laid(pulled({ x: s * LEVEL, y: 0 })));
    expect(lines(0.6)).toEqual(["DMP (1.2 equiv), NaHCO3,", "CH2Cl2, rt, 2 h"]);
    // (two where the look had five)
    expect(lines(0.46)).toEqual(["DMP (1.2 equiv),", "NaHCO3, CH2Cl2, rt, 2 h"]);
    for (const s of [0.9, 0.8, 0.7, 0.6, 0.5, 0.46, 0.4, 0.3, 0.2, 0.1]) {
      const d = pulled({ x: s * LEVEL, y: 0 });
      expect(clearOf(laid(d), d.arrows[0])).toBeGreaterThan(0.9 * gap);
    }
  });

  it.each(["acs1996", "nature"])("keeps its words over its arm in the lines they came to, however short it is pulled, at the point or the tail: %s", (preset) => {
    const o = editorLayoutOptions(styleOf({ preset, changes: {} } as Parameters<typeof styleOf>[0]));
    const [os, clear] = [labelSetOf(o), ARROW_CLEAR * o.fontPx];
    const size = (c: Laid | { text: string }) => wordsSet({ x: 0, y: 0, ...c }, o, os);
    const longest = 2 * size({ text: "(1.2 equiv)," }).halfW;
    for (const end of ["head", "tail"] as const) {
      const points = [{ x: 0, y: 2.6 * L }, { x: 0, y: 0 }, { x: 8 * L, y: 0 }];
      const a = through(end === "head" ? points : [...points].reverse());
      const words: Caption = { id: 7, text: DMP, x: 4 * L, y: clear + size({ text: DMP }).halfH, arrow: 1 };
      const at = (d: WorkspaceDocument) => wordsAsLaid(d, o)[0];
      const to = (d: WorkspaceDocument, x: number, free = false) => updateArrow(d, 1, armTaken(a, end, { x, y: 0 }, { ...how, free }), undefined, { arrow: a, words: [words] });
      const start = { ...doc(a, [words]), style: { preset, changes: {} } } as WorkspaceDocument;
      let d = start;
      let had = 0;
      for (let x = 8; x >= 0.5; x -= 0.25) {
        d = to(d, x * L);
        const c = at(d);
        const s = size(c);
        const n = (c.breaks?.length ?? 0) + 1;
        // (more lines as the arm grows shorter, never fewer; over it, and clear of the other arm)
        expect(n).toBeGreaterThanOrEqual(had);
        had = n;
        expect(c.y - s.halfH).toBeCloseTo(clear, 6);
        expect(c.x - s.halfW).toBeGreaterThan(clear - 1e-6);
        if (x * L < longest) expect([n, c.x - s.halfW]).toEqual([5, expect.closeTo(clear, 4)]);
        // (let go there, the pointer held still a moment or not: the same)
        expect(at(to(start, x * L, true))).toMatchObject({ x: expect.closeTo(c.x, 6), y: expect.closeTo(c.y, 6), breaks: c.breaks });
      }
      expect(at(to(d, 8 * L))).toMatchObject({ x: expect.closeTo(at(start).x, 9), y: expect.closeTo(at(start).y, 9), breaks: at(start).breaks });
    }
  });

  it("has them go elsewhere by it, no wider than words go over a level arm, where a structure stands past its point", () => {
    const wall = Array.from({ length: 21 }, (_, k) => ({ id: 100 + k, x: 3 * L, y: (-1 + 0.5 * k) * L, el: "C" }));
    const bonds = Array.from({ length: 20 }, (_, k) => ({ id: 100 + k, a: 100 + k, b: 101 + k, order: 1 as const }));
    const d = { ...pulled({ x: 2 * L, y: 0 }), model: { ...emptyWorkspaceDocument().model, atoms: wall as Atom[], bonds } } as WorkspaceDocument;
    const c = laid(d);
    expect(c.by?.startsWith("1/2/1/")).toBe(false);
    expect(c.breaks?.length).toBeGreaterThan(0);
    expect(2 * wordsSet(c, opts, set).halfW).toBeLessThanOrEqual(ARROW_MOST * em + 1e-9);
    expect(clearOf(c, d.arrows[0])).toBeGreaterThan(0.9 * gap);
  });
});
