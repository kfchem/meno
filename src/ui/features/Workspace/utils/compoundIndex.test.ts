import { beforeEach, describe, expect, it } from "vitest";
import { cardPlaces, figuresRead, forgetIndex, hurryIndex, indexPdf, indexPlaces, indexProgress, indexWhole, labelPlaces, labelsRead, onIndexGrown, type PageLabels } from "./compoundIndex";

type B = [number, number, number, number];
const fig = (y: number): B => [0, y, 100, y + 50];
const label = (l: string, key = "0:0") => ({ label: l, key, box: [10, 10, 20, 18] as B });
const now = (go: () => void) => go();

describe("a PDF's compounds by their numbers", () => {
  beforeEach(() => forgetIndex("pdf"));

  it("keeps each structure a number is set by, in the order of its pages - a figure read again adding nothing", () => {
    labelsRead("pdf", 3, fig(0), [label("12")]);
    labelsRead("pdf", 1, fig(200), [label("12", "0:1"), label("3")]);
    labelsRead("pdf", 1, fig(0), [label("12")]);
    labelsRead("pdf", 1, fig(0), [label("12")]);
    expect(labelPlaces("pdf", "12").map((p) => [p.page, p.figure[1], p.key])).toEqual([
      [1, 0, "0:0"],
      [1, 200, "0:1"],
      [3, 0, "0:0"],
    ]);
    expect(labelPlaces("pdf", "3")).toHaveLength(1);
    expect(labelPlaces("pdf", "4")).toEqual([]);
    expect(labelPlaces("other", "12")).toEqual([]);
  });

  it("goes through every page in idle time, one at a time, once - a page not read gone through again the next time", async () => {
    const asked: number[] = [];
    let fail = true;
    const read: PageLabels = async (p) => {
      asked.push(p);
      if (p === 1 && fail) return null;
      return [{ figure: fig(0), labels: [label(`${p + 1}`)] }];
    };
    const idles: (() => void)[] = [];
    const later = (go: () => void) => idles.push(go);
    const run = indexPdf("pdf", 3, read, later);
    // (asked again while it goes: the same going)
    expect(indexPdf("pdf", 3, read, later)).toBe(run);
    // (nothing read before the window is idle)
    expect(asked).toEqual([]);
    for (let i = 0; i < 3; i++) {
      await Promise.resolve();
      idles.shift()?.();
      await new Promise((r) => setTimeout(r, 0));
    }
    await run;
    expect(asked).toEqual([0, 1, 2]);
    expect(indexWhole("pdf")).toBe(false);
    expect(labelPlaces("pdf", "3")).toHaveLength(1);
    fail = false;
    await indexPdf("pdf", 3, read, now);
    expect(asked).toEqual([0, 1, 2, 1]);
    expect(indexWhole("pdf")).toBe(true);
    expect(labelPlaces("pdf", "2")).toHaveLength(1);
  });

  it("hurried - a number's card waiting on it - reads on without waiting for an idle moment, the one it waits for too, but yields between pages", async () => {
    const asked: number[] = [];
    const read: PageLabels = async (p) => {
      asked.push(p);
      return [{ figure: fig(0), labels: [label(`${p + 1}`)] }];
    };
    // (an idle moment that never comes - Windows' webview, the pointer moving - and the window's next turns, each kept to be given)
    const never = () => {};
    const turns: (() => void)[] = [];
    const next = (go: () => void) => turns.push(go);
    const run = indexPdf("pdf", 3, read, never, next);
    await Promise.resolve();
    expect(asked).toEqual([]);
    // (hurried: the wait for idle given up, its page read at the window's next turn - not before)
    hurryIndex("pdf");
    expect(turns).toHaveLength(1);
    expect(asked).toEqual([]);
    // (each page after its own turn: never two read in one)
    for (let page = 0; page < 3; page++) {
      turns.shift()!();
      await new Promise((r) => setTimeout(r, 0));
      expect(asked).toEqual([0, 1, 2].slice(0, page + 1));
    }
    await run;
    expect(indexWhole("pdf")).toBe(true);
    expect(labelPlaces("pdf", "3")).toHaveLength(1);
  });

  it("leaves nothing behind: a PDF hurried while none goes waits for idle when it does go, and a run after a hurried one is hurried only if asked again", async () => {
    const read: PageLabels = async (p) => [{ figure: fig(0), labels: [label(`${p + 1}`)] }];
    const idles: (() => void)[] = [];
    const idle = (go: () => void) => idles.push(go);
    const now = (go: () => void) => go();
    // (hurried before any reading: nothing kept, so its first page still waits for idle)
    hurryIndex("pdf");
    const first = indexPdf("pdf", 1, read, idle, now);
    await Promise.resolve();
    expect(idles).toHaveLength(1);
    // (hurried now: read at once, and the run ends)
    hurryIndex("pdf");
    await first;
    // (a later run of it - its pages to read again - waits for idle, as no one has hurried it)
    forgetIndex("pdf");
    idles.length = 0;
    const second = indexPdf("pdf", 1, read, idle, now);
    await Promise.resolve();
    expect(idles).toHaveLength(1);
    idles.shift()!();
    await second;
    expect(indexWhole("pdf")).toBe(true);
  });

  it("keeps with each place the region of the caption that gave the structure its number - the number's own box where none was given", () => {
    labelsRead("pdf", 0, fig(0), [{ ...label("12"), caption: [5, 10, 40, 18] }, label("13", "0:1")]);
    expect(labelPlaces("pdf", "12").map((p) => p.caption)).toEqual([[5, 10, 40, 18]]);
    expect(labelPlaces("pdf", "13").map((p) => p.caption)).toEqual([[10, 10, 20, 18]]);
  });

  it("gives every number with its place in the PDF's order - by page, figure, then where it is set - a picture's marked so", () => {
    labelsRead("pdf", 2, fig(0), [label("9")]);
    labelsRead("pdf", 0, fig(200), [label("4")]);
    labelsRead("pdf", 0, fig(0), [{ ...label("2"), drawn: [10, 30, 20, 60] }, { ...label("1", "0:1"), drawn: [10, 0, 20, 25] }], true);
    expect(indexPlaces("pdf").map((p) => [p.label, p.place.page, p.place.picture ?? false])).toEqual([
      ["1", 0, true],
      ["2", 0, true],
      ["4", 0, false],
      ["9", 2, false],
    ]);
    expect(indexPlaces("other")).toEqual([]);
    // (two figures side by side, and two structures in one: from the left, though the right one is drawn higher; one structure's numbers as a reader orders them)
    const figure = (x: number, y: number): [number, number, number, number] => [x, y, x + 90, y + 50];
    labelsRead("row", 0, figure(100, 40), [{ ...label("3"), drawn: [100, 40, 180, 80] }]);
    labelsRead("row", 0, figure(0, 44), [{ ...label("2b"), drawn: [50, 44, 80, 84] }, { ...label("2a"), drawn: [50, 44, 80, 84] }, { ...label("9", "0:1"), drawn: [0, 48, 40, 88] }]);
    expect(indexPlaces("row").map((p) => p.label)).toEqual(["9", "2a", "2b", "3"]);
    expect(figuresRead("row").map((f) => f.figure[0])).toEqual([0, 100]);
    forgetIndex("row");
  });

  it("tells those listening each time it grows - a figure read, numbering anything or not; one read again tells none - and how far through its pages it is", async () => {
    const told: number[] = [];
    const stop = onIndexGrown("pdf", () => told.push(told.length));
    labelsRead("pdf", 0, fig(0), [label("1")]);
    labelsRead("pdf", 0, fig(0), [label("1")]);
    labelsRead("pdf", 0, fig(100), []);
    // (a figure numbering nothing: told too, its structures the set's)
    expect(told).toEqual([0, 1]);
    expect(figuresRead("pdf").map((f) => f.figure[1])).toEqual([0, 100]);
    expect(indexProgress("pdf")).toBeNull();
    await indexPdf("pdf", 2, async (p) => [{ figure: fig(300 + p), labels: [label(`${p + 5}`)] }], now);
    expect(indexProgress("pdf")).toEqual({ read: 2, past: 2, of: 2 });
    expect(told.length).toBeGreaterThanOrEqual(3);
    stop();
    const was = told.length;
    labelsRead("pdf", 1, fig(0), [label("8")]);
    expect(told).toHaveLength(was);
  });
});

describe("the structures a number's card shows", () => {
  beforeEach(() => forgetIndex("pdf"));
  const generic = (l: string, key = "0:0") => ({ ...label(l, key), generic: true as const });
  /** The PDF's pages, each its figures' labels, gone through whole. */
  const whole = (pages: ReturnType<typeof label>[][]) => indexPdf("pdf", pages.length, async (p) => [{ figure: fig(0), labels: pages[p] }], now, now);

  it("is, for a number drawn nowhere, its family's drawing that stands for it - once the PDF has been gone through whole, never before", async () => {
    // ("12" alone under a drawing with an R group; "12c" set by no structure - nor need "12" be mentioned in the text)
    labelsRead("pdf", 0, fig(0), [generic("12")]);
    expect(cardPlaces("pdf", "12c")).toEqual([]);
    await whole([[generic("12")], []]);
    expect(cardPlaces("pdf", "12c").map((p) => [p.page, p.key, p.generic])).toEqual([[0, "0:0", true]]);
    expect(cardPlaces("pdf", "12")).toEqual(labelPlaces("pdf", "12"));
  });

  it("is a number's own drawing wherever it has one, before and after the PDF is whole", async () => {
    labelsRead("pdf", 0, fig(0), [generic("12")]);
    labelsRead("pdf", 2, fig(0), [label("12c", "0:3")]);
    expect(cardPlaces("pdf", "12c").map((p) => [p.page, p.key])).toEqual([[2, "0:3"]]);
    await whole([[generic("12")], [], [label("12c", "0:3")]]);
    expect(cardPlaces("pdf", "12c").map((p) => [p.page, p.key])).toEqual([[2, "0:3"]]);
  });

  it("is none where the family's drawing does not stand for it; the one that does where two figures number the family", async () => {
    await whole([[label("12")]]);
    expect(cardPlaces("pdf", "12c")).toEqual([]);
    forgetIndex("pdf");
    await indexPdf("pdf", 1, async () => [{ figure: fig(0), labels: [label("12")] }, { figure: fig(200), labels: [generic("12", "0:2")] }], now, now);
    expect(cardPlaces("pdf", "12c").map((p) => [p.figure[1], p.key])).toEqual([[200, "0:2"]]);
  });
});
