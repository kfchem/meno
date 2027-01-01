import { describe, expect, it, vi } from "vitest";
import "../parts/all";

// (the app's reader played here: a figure drawn - empty, unless a test sets one - or one that cannot be read)
const answers: ((ok: boolean) => void)[] = [];
let drawing: unknown = { paths: [], letters: [], pictures: [] };
let objects: { kind: "text" | "path"; box: [number, number, number, number] }[] = [];
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: () => new Promise((done, fail) => answers.push((ok) => (ok ? done(drawing) : fail(new Error("no"))))),
}));
vi.mock("../../../../lib/pdf/figures", async (real) => ({ ...(await real<object>()), objectsHad: () => objects, figuresHad: () => null, figuresOn: async () => [] }));
vi.mock("../../../../lib/pdf/text", () => ({ textHad: () => null }));

const { figureStructuresHad, figureStructuresOn, pdfPageLabels } = await import("./pdfStructures");
(await import("../../../../test/appsPdf")).appsPdf();
const { noteBusy, CALM_MS } = await import("../../../../lib/core/calm");
const { readFileSync } = await import("node:fs");
const { join } = await import("node:path");
/** The reader's answer to the next figure asked for - which, one read ahead, is asked for once the hands rest. */
const answer = async (ok: boolean) => {
  await vi.waitFor(() => expect(answers.length).toBeGreaterThan(0));
  answers.shift()!(ok);
};
const { labelPlaces, wideLeft } = await import("./compoundIndex");
const FIG: [number, number, number, number][] = [[0, 0, 100, 100]];

describe("a figure's structures, waited for", () => {
  it("come to each that waits - one asked for first by the pointer, then waited for - once read", async () => {
    let came = 0;
    expect(figureStructuresHad("a", 0, FIG, 0, () => came++)).toBeNull();
    const waited = figureStructuresOn("a", 0, FIG, 0);
    await answer(true);
    expect(await waited).toMatchObject({ structures: [], labels: [] });
    expect(came).toBe(1);
    // (read: at once, the next time)
    expect(await figureStructuresOn("a", 0, FIG, 0)).toMatchObject({ structures: [] });
  });

  it("come as none where the figure cannot be read, and it is asked for again the next time", async () => {
    const waited = figureStructuresOn("b", 0, FIG, 0);
    await answer(false);
    expect(await waited).toBeNull();
    const again = figureStructuresOn("b", 0, FIG, 0);
    await answer(true);
    expect(await again).toMatchObject({ structures: [] });
  });

  it("come to every one waiting before it is read, as one figure, or as none where it cannot be", async () => {
    const one = figureStructuresOn("c", 0, FIG, 0);
    const two = figureStructuresOn("c", 0, FIG, 0);
    await answer(true);
    const [a, b] = await Promise.all([one, two]);
    expect(a).not.toBeNull();
    expect(b).toBe(a);
    const three = figureStructuresOn("d", 0, FIG, 0);
    const four = figureStructuresOn("d", 0, FIG, 0);
    await answer(false);
    expect(await Promise.all([three, four])).toEqual([null, null]);
  });

  it("put the numbers of a figure the pointer read into its PDF's index", async () => {
    const L = 14.4;
    const pts = [0, 1, 2, 3, 4].map((i) => [10 + i * L * (Math.sqrt(3) / 2), 30 + (i % 2) * L * 0.5]);
    const zigzag = { fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y]) };
    const mid = 10 + 2 * L * (Math.sqrt(3) / 2);
    drawing = { paths: [zigzag], letters: [{ c: "7", box: [mid - 3.4, 30 + 1.4 * L - 3.6, mid + 3.4, 30 + 1.4 * L + 3.6], at: [mid - 3.4, 30 + 1.4 * L + 3.6], size: 10 }], pictures: [] };
    expect(labelPlaces("e", "7")).toEqual([]);
    const read = figureStructuresOn("e", 0, FIG, 0);
    expect(figureStructuresHad("e", 0, FIG, 0)).toBeNull();
    await answer(true);
    expect((await read)?.labels.map((l) => l.label)).toEqual(["7"]);
    expect(labelPlaces("e", "7").map((p) => [p.page, p.figure])).toEqual([[0, FIG[0]]]);
    // (and where its structure is drawn, which the PDF's order goes by)
    expect(labelPlaces("e", "7")[0].drawn).toEqual((await read)!.structures[0].box);
  });
});

describe("a figure read ahead, and the hands", () => {
  it("is not asked for while the hands are busy - a scroll, a pan - but after they rest", async () => {
    vi.useFakeTimers();
    try {
      noteBusy();
      const read = figureStructuresOn("f", 0, FIG, 0);
      await vi.advanceTimersByTimeAsync(CALM_MS - 10);
      expect(answers).toHaveLength(0);
      noteBusy();
      await vi.advanceTimersByTimeAsync(CALM_MS - 10);
      expect(answers).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(20);
      expect(answers).toHaveLength(1);
      answers.shift()!(true);
      vi.useRealTimers();
      expect(await read).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("is asked for at once where the pointer comes to it meanwhile, and the pointer is told when it is read", async () => {
    vi.useFakeTimers();
    try {
      noteBusy();
      const ahead = figureStructuresOn("g", 0, FIG, 0);
      await vi.advanceTimersByTimeAsync(10);
      expect(answers).toHaveLength(0);
      let came = 0;
      expect(figureStructuresHad("g", 0, FIG, 0, () => came++)).toBeNull();
      expect(answers).toHaveLength(1);
      // (and asked again at every move of the pointer: told once, and no second request)
      figureStructuresHad("g", 0, FIG, 0, () => came++);
      expect(answers).toHaveLength(1);
      answers.shift()!(true);
      vi.useRealTimers();
      await ahead;
      expect(came).toBeGreaterThanOrEqual(1);
      expect(answers).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("where a figure is read", () => {
  it("is never on the thread the drawing runs on: the reading is in a worker, and the figure's bytes are unpacked there", () => {
    const here = readFileSync(join(process.cwd(), "src/ui/features/Workspace/utils/pdfStructures.ts"), "utf8");
    expect(here).not.toMatch(/\bpageStructuresOf\b|JSON\.parse/);
    expect(here).toContain("figureReadOff");
    expect(here).toContain(".figureBytes(");
  });
});

describe("a drawing as wide as its page, left out of its figures", () => {
  const line = (pts: [number, number][], close = false) => ({ fill: null, stroke: "#000000ff", width: 0.6, d: [...pts.map(([x, y], i) => [i ? "L" : "M", x, y]), ...(close ? [["Z"]] : [])] });
  const words: typeof objects = [50, 62, 74].map((y) => ({ kind: "text", box: [60, y, 530, y + 9] }));
  const [w, h] = [14.4 * 0.866, 7.2];
  const chain = Array.from({ length: 40 }, (_, i): [number, number] => [60 + i * w, 260 + (i % 2 ? h : 0)]);

  it("is counted on its page where it reads as a structure from edge to edge, and a frame there is not", async () => {
    objects = [...words, { kind: "path", box: [60, 260, 60 + 39 * w, 260 + h] }];
    drawing = { paths: [line(chain)], letters: [], pictures: [] };
    const read = pdfPageLabels("wide")(4);
    await answer(true);
    expect(await read).toEqual([]);
    expect(wideLeft("wide")).toEqual([4]);
    // (a frame of four lines, two of them as long as it is wide; a graph's line of a few long stretches; and a short chain in a shape across the page)
    for (const paths of [[line([[60, 260], [546, 260], [546, 380], [60, 380]], true)], [line([[60, 260], [141, 300], [222, 260], [303, 300], [384, 260], [465, 300], [546, 260]])], [line(chain.slice(0, 12))]]) {
      drawing = { paths, letters: [], pictures: [] };
      const other = pdfPageLabels("frame")(4);
      await answer(true);
      await other;
      expect(wideLeft("frame")).toEqual([]);
    }
    objects = [];
  });
});
