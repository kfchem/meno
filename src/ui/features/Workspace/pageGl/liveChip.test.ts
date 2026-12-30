import { describe, expect, it } from "vitest";
import { COPIES_WHY } from "../workflow/copies";
import { colourHex, COLORS } from "../../../theme/colors";
import type { ChipFacts } from "../utils/chipSaid";
import { FRAMES_CHIP_GAP } from "../utils/molecule3d";
import { CHIP, CHIP_SHUT } from "./chips";
import { barsLaid, barsName, barTone, chipHeights, chipMeasures, chipPressed, chipRise, frameAtBars, frameAtSlider, liveChip, LIVE, thumbMiddle, toneColour, type ChipState } from "./liveChip";
import type { Box } from "./shapes";
import { textWidth, wrapRuns, wrapText } from "./texts";
import { pagePx } from "./units";

const kcal = (e: number) => e / 627.509474;
const VIEW = { zoom: 1 / pagePx(1), dpr: 1 };

/** The chip told `c`, at rest unless `over` says otherwise. */
function state(c: ChipFacts, over: Partial<ChipState> = {}): ChipState {
  const measures = chipMeasures(c, c.frame);
  return {
    key: "chip:4",
    facts: c,
    measures,
    frame: c.frame,
    pointed: null,
    opacity: CHIP_SHUT.opacity,
    fill: CHIP_SHUT.fill,
    read: { grown: 0, shown: 0 },
    made: { grown: 0, shown: 0, turn: 0, pointed: false },
    widths: { shut: measures.said + 2 * CHIP.side, open: Math.max(measures.width, measures.said) + 2 * CHIP.side, details: measures.details.width },
    shuts: false,
    opens: true,
    raised: false,
    seen: true,
    ...over,
  };
}
const opened = (c: ChipFacts, over: Partial<ChipState> = {}) => state(c, { read: { grown: 1, shown: 1 }, opacity: 1, fill: 1, shuts: true, opens: false, ...over });
const words = (d: ReturnType<typeof liveChip>) => d.texts.map((t) => t.text).join(" ");
const boxes = (d: ReturnType<typeof liveChip>, part: string) => d.shapes.filter((s): s is Box => s.kind === "box" && s.key.includes(part));

describe("a frames chip at rest, drawn by WebGL", () => {
  const c: ChipFacts = { count: 19, frame: 6, energies: Array.from({ length: 19 }, (_, i) => kcal(i * 0.1)) };

  it("is as wide as what it says and its room either side, as tall as its line, its padding and its line - hung its gap below where it hangs, its middle under it", () => {
    const s = state(c);
    const d = liveChip(s, { x: 10, y: 5 }, VIEW);
    const box = d.shapes[0] as Box;
    expect(box.x1 - box.x0).toBeCloseTo(pagePx(s.measures.said + 2 * CHIP.side), 9);
    expect(box.y1 - box.y0).toBeCloseTo(pagePx(CHIP.line + 2 * CHIP.pad + 2 * CHIP.border), 9);
    expect(box.y1).toBeCloseTo(5 - pagePx(FRAMES_CHIP_GAP), 9);
    expect((box.x0 + box.x1) / 2).toBeCloseTo(10, 9);
    expect(box).toMatchObject({ radiusPx: CHIP.radius, fill: COLORS.background, fillAlpha: CHIP_SHUT.fill, opacity: CHIP_SHUT.opacity, line: { widthPx: 1, color: COLORS.hairline }, shadow: CHIP.shadow });
    // (it takes the pointer over its box, a hand's pointer: a click opens it)
    expect(d.regions).toEqual([{ key: "chip:4", part: "chip", rect: { x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1 }, z: 0, cursor: "pointer" }]);
    // (none of its bars, slider or details while shut)
    expect(d.shapes).toHaveLength(1);
    expect(d.heightPx).toBe(chipHeights(s).height);
  });

  it("says its runs one after another from its room's edge, each in its tone, on one baseline", () => {
    const d = liveChip(state(c), { x: 10, y: 5 }, VIEW);
    const box = d.shapes[0] as Box;
    expect(d.texts.map((t) => t.text)).toEqual(["7 / 19", " · 0.60 kcal/mol"]);
    expect(d.texts.map((t) => t.color)).toEqual([COLORS.quiet, COLORS.ink]);
    expect(d.texts[0].x).toBeCloseTo(box.x0 + pagePx(CHIP.side), 9);
    expect(d.texts[1].x).toBeCloseTo(d.texts[0].x + pagePx(textWidth("7 / 19", 11)), 9);
    expect(d.texts[1].y).toBe(d.texts[0].y);
    expect(d.texts[0].y).toBeLessThan(box.y1);
    expect(d.texts[0].y).toBeGreaterThan(box.y0);
    expect(d.texts.every((t) => t.opacity === CHIP_SHUT.opacity)).toBe(true);
  });

  it("holds what the calculation found in itself, shut - drawn only as it opens, never over the molecule", () => {
    const results = [{ id: "dipole", on: "molecule" as const, group: "Properties", label: "Dipole moment", quantity: "dipole" as const, value: 1.85, rank: 2 }];
    const r: ChipFacts = { count: 5, frame: 2, about: "Tight", results };
    expect(words(liveChip(state(r), { x: 0, y: 0 }, VIEW))).not.toContain("Dipole moment");
    const d = liveChip(opened(r), { x: 0, y: 0 }, VIEW);
    expect(words(d)).toContain("Dipole moment");
    // (opened, it grows down, away from the molecule: its top where it hangs)
    expect(d.box.y1).toBeCloseTo(-pagePx(FRAMES_CHIP_GAP), 9);
  });

  it("takes no pointer hidden - a single geometry's, its molecule let go - so it covers nothing under it, a set's port say", () => {
    const one: ChipFacts = { count: 1, frame: 0, about: "a calculation" };
    expect(liveChip(state(one, { seen: false, opacity: 0 }), { x: 0, y: 0 }, VIEW).regions).toEqual([]);
  });
});

describe("a frames chip opened", () => {
  it("names its bars, and lays them on whole device pixels, each as wide as the next and as far from it - a row even", () => {
    for (const dpr of [1, 2])
      for (const count of [2, 3, 7, 13]) {
        const energies = Array.from({ length: count }, (_, i) => i * 1e-4);
        const d = liveChip(opened({ count, frame: 0, energies }), { x: 0.37, y: 0 }, { ...VIEW, dpr });
        const bars = boxes(d, ":bar:").map((b) => [b.x0, b.x1 - b.x0]);
        expect(bars).toHaveLength(count);
        const device = (v: number) => (v / pagePx(1)) * dpr;
        expect(new Set(bars.map(([, w]) => device(w).toFixed(6))).size).toBe(1);
        expect(new Set(bars.slice(1).map(([x], i) => device(x - bars[i][0]).toFixed(6))).size).toBe(1);
        expect(bars.every(([, w]) => Math.abs(device(w) - Math.round(device(w))) < 1e-6)).toBe(true);
      }
    expect(words(liveChip(opened({ count: 4, frame: 0, energies: [0, 1e-3, 2e-3, 3e-3] }), { x: 0, y: 0 }, VIEW))).toContain("Energy above the lowest, each frame");
    expect(words(liveChip(opened({ count: 2, frame: 0, energies: [0, 1e-3], conformers: true }), { x: 0, y: 0 }, VIEW))).toContain("each conformer");
    // (told from a conformer that is none of these: which, in no more than the bars' width - its number of four figures too)
    const rest = { count: 2, frame: 0, energies: [0.0017, 0.003], conformers: true, zero: { energy: 0, number: 10, by: "" } };
    expect(words(liveChip(opened(rest), { x: 0, y: 0 }, VIEW))).toContain("Above the lowest, #10, not among these");
    expect(textWidth(barsName({ zero: { number: 1000, energy: 0, by: "" } }), LIVE.groupSize)).toBeLessThanOrEqual(LIVE.width);
    // (and each bar as tall as that: 4 px at the lowest, and the rest by its energy above it - 17 parts of 30 here, none at the foot)
    const tall = boxes(liveChip(opened(rest), { x: 0, y: 0 }, VIEW), ":bar:").map((b) => b.y1 - b.y0);
    expect(tall[1]).toBeCloseTo(pagePx(LIVE.bars), 1);
    expect(tall[0]).toBeCloseTo(pagePx(4 + ((LIVE.bars - 4) * 17) / 30), 1);
  });

  it("colours the frame shown in Meno's colour and the one pointed at a shade of it, and puts the slider's thumb at the frame shown", () => {
    const c: ChipFacts = { count: 5, frame: 2, energies: [0, 1e-3, 2e-3, 3e-3, 4e-3] };
    // (what it says is of the frame pointed at: useFramesChip measures it so)
    const d = liveChip(opened(c, { pointed: 4, measures: chipMeasures(c, 4) }), { x: 0, y: 0 }, VIEW);
    const bars = boxes(d, ":bar:");
    expect(bars[2].fill).toBe(COLORS.base);
    expect(bars[4].fill).toBe(colourHex(140, 172, 184));
    expect(bars[0].fill).toBe(colourHex(207, 222, 229));
    const thumb = d.shapes.find((s) => s.key.endsWith(":thumb"))!;
    if (thumb.kind !== "ring") throw new Error("a ring");
    expect(thumb.x).toBeCloseTo((bars[2].x0 + bars[2].x1) / 2, 9);
    // (the frame pointed at is the one it says)
    expect(words(d)).toContain("5 / 5");
  });

  it("keeps the slider's thumb under the bar of the frame shown, the first and the last too, and all of it can be pressed", () => {
    for (const [count, over] of [[2, ":bar:"], [3, ":bar:"], [40, ":bar:"], [60, ":bar:"], [200, ":shownLine"]] as const) {
      for (const frame of [0, 1, count >> 1, count - 1]) {
        const d = liveChip(opened({ count, frame, energies: Array.from({ length: count }, (_, i) => kcal(i * 0.1)) }), { x: 3, y: 0 }, VIEW);
        const thumb = d.shapes.find((s) => s.key.endsWith(":thumb"))!;
        if (thumb.kind !== "ring") throw new Error("a ring");
        const shown = boxes(d, over)[over === ":bar:" ? frame : 0];
        expect(thumb.x, `${frame} of ${count}`).toBeCloseTo((shown.x0 + shown.x1) / 2, 9);
        const pressed = d.regions!.find((r) => r.part === "slider")!;
        if (!("rect" in pressed)) throw new Error("a box");
        expect(thumb.x - pagePx(LIVE.thumb / 2)).toBeGreaterThanOrEqual(pressed.rect.x0);
        expect(thumb.x + pagePx(LIVE.thumb / 2)).toBeLessThanOrEqual(pressed.rect.x1);
        const { left, width, bars } = d.slider!;
        expect(frameAtSlider(count, width, (thumb.x - left) / pagePx(1), bars), `${frame} of ${count}`).toBe(frame);
      }
    }
    // (with no energies there is no bar to lie under: from end to end within its track)
    const bare = liveChip(opened({ count: 3, frame: 0 }), { x: 0, y: 0 }, VIEW);
    const [thumb, track] = [bare.shapes.find((s) => s.key.endsWith(":thumb"))!, boxes(bare, ":track")[0]];
    if (thumb.kind !== "ring") throw new Error("a ring");
    expect(thumb.x).toBeCloseTo(track.x0 + pagePx(LIVE.thumb / 2), 9);
  });

  it("draws a long run of frames as one profile, broken at one that did not finish - never drawn at the foot, as if the lowest", () => {
    // (200 frames, too many for a bar each: the 101st, not converged, far the lowest)
    const energies = Array.from({ length: 200 }, (_, i) => (i === 100 ? -77 : -76 + i * 1e-5));
    const failed = energies.map((_, i) => (i === 100 ? { kind: "not-converged" as const, why: "x" } : null));
    const d = liveChip(opened({ count: 200, frame: 0, energies, failed, conformers: true }), { x: 0, y: 0 }, VIEW);
    expect(boxes(d, ":bar:")).toHaveLength(0);
    expect(d.polys).toHaveLength(2);
    expect(boxes(d, ":unfinished:100:").length).toBeGreaterThan(0);
    expect(boxes(d, ":unfinished:").every((b) => b.key.includes(":unfinished:100:"))).toBe(true);
  });

  it("outlines a bar that did not finish at the foot, dashed, and says why in the page's tip as it is pointed at", () => {
    const energies = [-76, -76.0015936014, -77];
    const failed = [null, null, { kind: "not-converged" as const, why: "stopped at 200 cycles" }];
    const c: ChipFacts = { count: 3, frame: 0, energies, failed, conformers: true };
    const d = liveChip(opened(c, { pointed: 2 }), { x: 0, y: 0 }, VIEW);
    expect(boxes(d, ":bar:2")[0].line).toMatchObject({ dashed: { onPx: 2, offPx: 1 } });
    expect(d.tip).toMatchObject({ text: "not converged" });
    expect(liveChip(opened(c, { pointed: 1 }), { x: 0, y: 0 }, VIEW).tip).toBeUndefined();
  });

  it("says under a conformer set's bars what its energies are, in the words of what made them - but not a calculation's, which says its own line", () => {
    const energies = [0, kcal(0.5), kcal(1.2)];
    const made = { how: [], energies: "Field X" };
    expect(words(liveChip(opened({ count: 3, frame: 2, energies, made }), { x: 0, y: 0 }, VIEW))).toContain("Energies from Field X");
    expect(chipMeasures({ count: 3, frame: 0, energies, made: { how: [] } }, 0).under).toEqual([]);
    expect(chipMeasures({ count: 3, frame: 0, energies, made, about: "a calculation" }, 0).under.map((l) => l.text).join(" ")).not.toContain("Energies from");
  });

  it("shows a conformer set of one as a set, with its one bar; a single geometry read from a file has none", () => {
    expect(boxes(liveChip(opened({ count: 1, frame: 0, energies: [-100], populations: [1], conformers: true }), { x: 0, y: 0 }, VIEW), ":bar:")).toHaveLength(1);
    expect(chipMeasures({ count: 1, frame: 0, energies: [-100] }, 0).single).toBe(true);
  });

  it("keeps how it was made folded under a chevron alone in the chip's middle, its name in the tip while shut: its rows come only as it opens, no wider than 300 px", () => {
    const made = { method: "ETKDG v3 + MMFF94", how: [{ label: "Kept", text: "17 of 50 embedded, then pruned to those within a few kcal/mol of the lowest of them all" }] };
    const c: ChipFacts = { count: 3, frame: 0, energies: [0, 1e-3, 2e-3], made, conformers: true };
    const shut = liveChip(opened(c), { x: 0, y: 0 }, VIEW);
    // (pointing down, shut, in the chip's middle - the maintainer, 2026-11-06 - and no words beside it)
    expect(shut.icons?.map((i) => [i.icon, i.turn, i.x])).toEqual([["chevron-right", Math.PI / 2, 0]]);
    expect(words(shut)).not.toContain("How it was made");
    expect(words(shut)).not.toContain("ETKDG");
    const fold = shut.regions!.find((r) => r.part === "fold")!;
    expect("rect" in fold && (fold.rect.x0 + fold.rect.x1) / 2).toBeCloseTo(0, 9);
    // (its name said in the page's tip as it is pointed at, and only then)
    expect(shut.tip).toBeUndefined();
    expect(liveChip(opened(c, { made: { grown: 0, shown: 0, turn: 0, pointed: true } }), { x: 0, y: 0 }, VIEW).tip).toMatchObject({ text: "How it was made", x: 0 });
    // (opened, not: its rows say it, and the tip would lie over them)
    expect(liveChip(opened(c, { made: { grown: 1, shown: 1, turn: 1, pointed: true } }), { x: 0, y: 0 }, VIEW).tip).toBeUndefined();
    const m = chipMeasures(c, 0);
    expect(m.details.made!.width).toBeLessThanOrEqual(LIVE.madeMost);
    const open = liveChip(opened(c, { made: { grown: 1, shown: 1, turn: 1, pointed: false } }), { x: 0, y: 0 }, VIEW);
    expect(words(open)).toContain("ETKDG v3 + MMFF94");
    // (turned up, opened; it stays where it was, the chip widened about it)
    expect(open.icons![0].turn).toBeCloseTo((3 * Math.PI) / 2, 9);
    expect(open.icons![0].x).toBe(shut.icons![0].x);
    expect(open.heightPx).toBeCloseTo(shut.heightPx + m.details.made!.height, 9);
    // (widened both ways about its middle as it opens, as the whole chip does - the maintainer, 2026-11-06)
    expect((open.box.x0 + open.box.x1) / 2).toBeCloseTo((shut.box.x0 + shut.box.x1) / 2, 9);
    expect(open.box.x1 - open.box.x0).toBeGreaterThan(shut.box.x1 - shut.box.x0);
  });

  it("eases a bar's colour between the rest's, the pointed one's and the shown one's, as its HTML eased its fill", () => {
    expect(toneColour(0)).toBe(colourHex(207, 222, 229));
    expect(toneColour(1)).toBe(colourHex(140, 172, 184));
    expect(toneColour(2)).toBe(COLORS.base);
    expect(toneColour(0.5)).toBe(colourHex(174, 197, 207));
    expect([barTone(2, 2, 4), barTone(4, 2, 4), barTone(0, 2, 4)]).toEqual([2, 1, 0]);
    // (told the tones, it draws them)
    const c: ChipFacts = { count: 3, frame: 0, energies: [0, 1e-3, 2e-3] };
    expect(boxes(liveChip(opened(c, { tones: [2, 0.5, 0] }), { x: 0, y: 0 }, VIEW), ":bar:")[1].fill).toBe(toneColour(0.5));
  });

  it("finds the frame under the pointer on its bars and its slider, as they are drawn", () => {
    const b = barsLaid(5, LIVE.width, 2);
    for (let i = 0; i < 5; i++) expect(frameAtBars(b, (b.fromD + i * b.stepD + b.barD / 2) / b.k)).toBe(i);
    expect(frameAtBars(b, -10)).toBe(0);
    expect(frameAtBars(b, 1000)).toBe(4);
    for (let i = 0; i < 5; i++) expect(frameAtSlider(5, LIVE.width, thumbMiddle(i, 5, LIVE.width, b), b)).toBe(i);
    expect(frameAtSlider(5, LIVE.width, -10, b)).toBe(0);
    expect(frameAtSlider(5, LIVE.width, 1000, b)).toBe(4);
    // (no bars over it: from the thumb's middle at either end the first frame and the last, however many, and the middle between)
    for (const n of [2, 5, 40]) {
      expect(frameAtSlider(n, LIVE.width, LIVE.thumb / 2, null), `${n}`).toBe(0);
      expect(frameAtSlider(n, LIVE.width, LIVE.width - LIVE.thumb / 2, null), `${n}`).toBe(n - 1);
      expect(frameAtSlider(n, LIVE.width, LIVE.width / 2, null), `${n}`).toBe(Math.round((n - 1) / 2));
    }
  });
});

describe("a single geometry's chip", () => {
  const LONG = "A generative model 4.8.24 · sampled from its prior (priors v2), seed 7, on the CPU; its stereo, unspecified in the SMILES, enumerated";

  it("wraps a long line within 20rem, each line centred, rather than running on past the window", () => {
    const m = chipMeasures({ count: 1, frame: 0, about: LONG }, 0);
    expect(m.lines!.length).toBeGreaterThan(1);
    expect(m.lines!.every((l) => l.width <= LIVE.saidMost + 1e-6)).toBe(true);
    expect(m.said).toBe(LIVE.saidMost);
    const d = liveChip(state({ count: 1, frame: 0, about: LONG }), { x: 0, y: 0 }, VIEW);
    expect(d.heightPx).toBeCloseTo(2 * CHIP.border + 2 * CHIP.pad + m.lines!.length * CHIP.line, 9);
  });

  it("keeps its title whole on a line of its own, cut at 14rem, and breaks a word only where it is wider than a line", () => {
    const lines = wrapRuns(
      [
        { text: "A very long title indeed for a chip", color: "a", atomic: true },
        { text: " · " + "x".repeat(120), color: "b" },
      ],
      11,
      120,
    );
    expect(lines[0].runs[0]).toMatchObject({ text: "A very long title indeed for a chip", color: "a" });
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.slice(1).every((l) => l.width <= 120 + 1e-6)).toBe(true);
  });
});

describe("rows told apart by a colour", () => {
  const rows = [
    { label: "first", text: "The one the others are on", dot: "#112233" },
    { label: "Structure 2", text: "0.31 Å over 24 atoms", dot: "#445566" },
    { label: "", text: "The same structure" },
  ];
  const c: ChipFacts = { count: 1, frame: 0, title: "RMSD 0.31 Å", groups: [{ group: "RMSD after superposing", rows }] };
  const dots = (d: ReturnType<typeof liveChip>) => d.shapes.filter((s) => s.kind === "ring");

  it("have it as a dot before their names, the names one room further in - and one without it has none", () => {
    const d = liveChip(opened(c), { x: 0, y: 0 }, VIEW);
    expect(dots(d).map((s) => (s as { fill: string }).fill)).toEqual(["#112233", "#445566"]);
    const names = ["first", "Structure 2"].map((t) => d.texts.find((x) => x.text === t)!);
    dots(d).forEach((s, i) => expect(names[i].x - (s as { x: number }).x).toBeCloseTo(pagePx(LIVE.dot / 2 + LIVE.dotGap), 6));
    // (its room is counted: a row is that much wider than without it)
    const plain: ChipFacts = { ...c, groups: [{ ...c.groups![0], rows: rows.map(({ dot: _, ...r }) => r) }] };
    expect(chipMeasures(c, 0).details.width - chipMeasures(plain, 0).details.width).toBeCloseTo(LIVE.dot + LIVE.dotGap, 6);
  });

  it("shut, show none of it; opening, it comes in with the words", () => {
    expect(dots(liveChip(state(c), { x: 0, y: 0 }, VIEW))).toEqual([]);
    const half = liveChip(opened(c, { read: { grown: 1, shown: 0.5 } }), { x: 0, y: 0 }, VIEW);
    expect(dots(half).map((s) => (s as { opacity: number }).opacity)).toEqual([0.5, 0.5]);
  });
});

describe("words laid in lines", () => {
  it("break after a hyphen inside a word as CSS's do - never before a figure", () => {
    const w = textWidth("Method: GFN2-", 11) + 1;
    expect(wrapText("Method: GFN2-xTB", 11, w).map((l) => l.text)).toEqual(["Method: GFN2-", "xTB"]);
    expect(wrapText("charge -12 here", 11, textWidth("charge -1", 11)).map((l) => l.text)).toEqual(["charge", "-12 here"]);
  });
});

describe("a frames chip marked with a dot where its search found a lower conformer", () => {
  const c: ChipFacts = { count: 3, frame: 1, energies: [0, kcal(0.5), kcal(1)], conformers: true, found: "lower" };
  const plain: ChipFacts = { ...c, found: undefined };
  const at = { x: 10, y: 5 };
  const lower = { kind: "lower" as const, shown: 1, pointed: false };
  const dotOf = (d: ReturnType<typeof liveChip>) => d.shapes.find((x) => x.key === "chip:4:mark");
  it("never changes its width or its words for it", () => {
    expect(chipMeasures(c, 1)).toEqual(chipMeasures(plain, 1));
    const d = liveChip(state(c, { mark: lower }), at, VIEW);
    const bare = liveChip(state(plain), at, VIEW);
    expect(d.box).toEqual(bare.box);
    expect(d.texts).toEqual(bare.texts);
  });
  it("draws it 6 page px across in Meno's own colour, centred on its outline at the upper right of its right cap, over the rest", () => {
    const d = liveChip(state(c, { mark: lower }), at, VIEW);
    const dot = dotOf(d)!;
    expect(dot).toMatchObject({ kind: "ring", diameterPx: 6, fill: COLORS.base, z: 3 });
    expect(dot.opacity).toBeCloseTo(CHIP_SHUT.opacity, 9);
    expect(dot.line).toBeUndefined();
    // (shut: 28 page px tall - its cap's radius 14 - so 14 (1 - 1/sqrt 2) in from its right side and its top)
    const off = pagePx(14 * (1 - Math.SQRT1_2));
    expect(d.heightPx).toBe(28);
    expect("x" in dot && dot.x).toBeCloseTo(d.box.x1 - off, 9);
    expect("y" in dot && dot.y).toBeCloseTo(d.box.y1 - off, 9);
    expect(LIVE.mark).toBe(6);
  });
  it("in the accent where the conformer shown left the energy window", () => {
    const d = liveChip(state({ ...c, found: "window" }, { mark: { ...lower, kind: "window" } }), at, VIEW);
    expect(dotOf(d)!.fill).toBe(COLORS.attention);
  });
  it("takes a press over it, above the chip, with the pointer's hand, and the page's tip over it says what it tells", () => {
    const d = liveChip(state(c, { mark: lower }), at, VIEW);
    const dot = dotOf(d)!;
    const r = d.regions!.find((x) => x.part === "mark")!;
    expect(r).toMatchObject({ key: "chip:4", z: 3, cursor: "pointer" });
    expect("rect" in r && (r.rect.x0 + r.rect.x1) / 2).toBeCloseTo("x" in dot ? dot.x : NaN, 9);
    expect("rect" in r && (r.rect.y0 + r.rect.y1) / 2).toBeCloseTo("y" in dot ? dot.y : NaN, 9);
    expect("rect" in r && r.rect.x1 - r.rect.x0).toBeCloseTo(pagePx(LIVE.markHit), 9);
    expect(d.tip).toBeUndefined();
    const pointed = liveChip(state(c, { mark: { ...lower, pointed: true } }), at, VIEW);
    expect(pointed.tip).toMatchObject({ key: "chip:4:mark", text: "Lower conformer found", x: "x" in dot ? dot.x : NaN, y: "y" in dot ? dot.y : NaN, w: pagePx(6), h: pagePx(6) });
    const window = liveChip(state({ ...c, found: "window" }, { mark: { kind: "window", shown: 1, pointed: true } }), at, VIEW);
    expect(window.tip!.text).toBe("The conformer shown left the energy window: the lowest is shown");
  });
  it("scales with the page: at twice the zoom its size and place in page px are the same", () => {
    const d = liveChip(state(c, { mark: lower }), at, VIEW);
    const z2 = liveChip(state(c, { mark: lower }), at, { zoom: 2 * VIEW.zoom, dpr: 1 });
    expect(dotOf(z2)).toEqual(dotOf(d));
  });
  it("eases in at its opacity, takes no press until half in, and draws nothing without a mark", () => {
    const half = liveChip(state(c, { mark: { ...lower, shown: 0.4 } }), at, VIEW);
    expect(dotOf(half)!.opacity).toBeCloseTo(0.4 * CHIP_SHUT.opacity, 9);
    expect(half.regions!.some((x) => x.part === "mark")).toBe(false);
    const none = liveChip(state(plain), at, VIEW);
    expect(dotOf(none)).toBeUndefined();
    expect(none.regions!.some((x) => x.part === "mark")).toBe(false);
  });
  it("opened, it stands on the opened chip's outline the same way", () => {
    const d = liveChip(opened(c, { mark: lower }), at, VIEW);
    const dot = dotOf(d)!;
    const off = pagePx(Math.min(CHIP.radius, d.heightPx / 2) * (1 - Math.SQRT1_2));
    expect("x" in dot && dot.x).toBeCloseTo(d.box.x1 - off, 9);
    expect("y" in dot && dot.y).toBeCloseTo(d.box.y1 - off, 9);
  });
});

describe("a press on a chip", () => {
  it("on its dot, leaves it as it is: open or shut (the lowest is shown - useFramesChip)", () => {
    const at = { single: false, expanded: false, pinned: false, hasMore: false };
    expect(chipPressed(at, "mark")).toEqual({ expanded: false, pinned: false, fold: false });
    expect(chipPressed({ ...at, expanded: true }, "mark")).toEqual({ expanded: true, pinned: false, fold: false });
  });
  const at = { single: false, expanded: false, pinned: false, hasMore: false };
  it("opens a set's on a click, shuts it on its words, and leaves it as it is on its bars and slider", () => {
    expect(chipPressed(at, "chip").expanded).toBe(true);
    expect(chipPressed({ ...at, expanded: true }, "said").expanded).toBe(false);
    expect(chipPressed({ ...at, expanded: true }, "chip").expanded).toBe(true);
    expect(chipPressed({ ...at, expanded: true }, "bars")).toEqual({ expanded: true, pinned: false, fold: false });
    expect(chipPressed({ ...at, expanded: true }, "fold").fold).toBe(true);
  });
  it("pins a single geometry's open, and shut again, only where it has more to say than its line", () => {
    expect(chipPressed({ ...at, single: true, hasMore: true }, "chip").pinned).toBe(true);
    expect(chipPressed({ ...at, single: true, hasMore: true, pinned: true }, "chip").pinned).toBe(false);
    expect(chipPressed({ ...at, single: true }, "chip")).toEqual({ expanded: false, pinned: false, fold: false });
    // (a press on its bars or its slider shows a frame, and neither pins it nor opens it)
    for (const part of ["bars", "slider"]) expect(chipPressed({ ...at, single: true, hasMore: true }, part), part).toEqual({ expanded: false, pinned: false, fold: false });
  });
});

describe("a set whose copies of one conformer may be there", () => {
  const at = { x: 0, y: 0 };
  const c: ChipFacts = { count: 100, frame: 0, conformers: true, energies: Array.from({ length: 100 }, () => -1), noShares: COPIES_WHY };
  it("says in the page's tip, shut and pointed at, that shares come after Remove duplicates - and nothing of the kind otherwise", () => {
    expect(liveChip(state(c, { pointedAt: true }), at, VIEW).tip?.text).toBe("Copies of one conformer are among these: shares come after Remove duplicates");
    expect(liveChip(state(c), at, VIEW).tip).toBeUndefined();
    expect(liveChip(state({ ...c, noShares: undefined }, { pointedAt: true }), at, VIEW).tip).toBeUndefined();
    // (its share, come after the rest, eases in alone)
    const eased = liveChip(state({ ...c, noShares: undefined, populations: Array.from({ length: 100 }, () => 0.01) }, { sharesShown: 0.4 }), at, VIEW).texts;
    const seen = (what: RegExp) => eased.find((t) => what.test(t.text))!.opacity!;
    expect(seen(/%/) / seen(/kcal/)).toBeCloseTo(0.4, 10);
    // (opened, its rows say it)
    expect(liveChip(state(c, { pointedAt: true, read: { grown: 1, shown: 1 } }), at, VIEW).tip).toBeUndefined();
  });
});

describe("a chip opened near the lower edge of what is in view", () => {
  const c: ChipFacts = { count: 14, frame: 2, conformers: true, energies: Array.from({ length: 14 }, (_, i) => kcal(i * 0.3)), about: "Tight" };
  const at = { x: 3, y: 2 };
  const px = pagePx(1);
  const whole = chipHeights(opened(c)).height;
  /** Hung `under` page px over the lower edge, `over` under the upper one. */
  const room = (under: number, over = 900) => ({ under: under * px, over: over * px });
  const box = (d: ReturnType<typeof liveChip>) => d.box;

  it("stands whole in view, its bars over its line, as much higher as it would run out - and where there is room, where it hangs", () => {
    const low = liveChip(opened(c, { room: room(60) }), at, VIEW);
    expect(box(low).y0).toBeGreaterThanOrEqual(at.y - 60 * px);
    expect((box(low).y0 - (at.y - 60 * px)) / px).toBeCloseTo(8, 6);
    expect((box(low).y1 - box(low).y0) / px).toBeCloseTo(whole, 6);
    expect(low.bars!.foot).toBeGreaterThan(low.texts.find((t) => /kcal/.test(t.text) && !/above|Above/.test(t.text))!.y);
    const free = liveChip(opened(c, { room: room(whole + FRAMES_CHIP_GAP + 9) }), at, VIEW);
    expect(free.box).toEqual(liveChip(opened(c), at, VIEW).box);
  });

  it("goes there as it opens, from where it hangs, no step in it; shut, it hangs as ever", () => {
    const rises = [0, 0.25, 0.5, 0.75, 1].map((grown) => chipRise(opened(c, { read: { grown, shown: 1 }, room: room(60) })));
    const all = whole + FRAMES_CHIP_GAP + 8 - 60;
    rises.forEach((r, i) => expect(r).toBeCloseTo((all * i) / 4, 6));
  });

  it("never runs out above for it: in a view too low for all of it, its top is what is seen", () => {
    const d = liveChip(opened(c, { room: room(60, 20) }), at, VIEW);
    expect((at.y + 20 * px - d.box.y1) / px).toBeCloseTo(8, 6);
  });
});
