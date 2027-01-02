import { container, FakeNode } from "../../../../test/fakeDom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DURATION, EASE_SLIDE } from "../../../theme/motion";
import ColumnTable, { ROW_PX, type ShownColumn } from "./ColumnTable";
import { onWay, waysOf } from "./rowsGo";

// A table's rows as it is sorted anew (docs/LOOK.md, *Motion*): mounted into a stand-in document (src/test/fakeDom), where nothing is
// laid out - the box is as high as is said here, and each easing the browser is given is kept, to be gone on with by hand.

const system = vi.hoisted(() => ({ lessMotion: false }));
vi.mock("motion/react", async (actual) => ({ ...(await actual<typeof import("motion/react")>()), useReducedMotion: () => system.lessMotion }));

/** How high the table's box is, its row of names in it. */
const HIGH = 10 * ROW_PX;
type Run = { of: FakeNode; from: number; to: number; ms: number; easing: string; currentTime: number; cancelled: boolean; onfinish: (() => void) | null };
let runs: Run[] = [];
const roots: Root[] = [];
const moved = (f: { transform: string }) => Number(/^translateY\((-?[\d.]+)px\)$/.exec(f.transform)![1]);
beforeEach(() => {
  runs = [];
  system.lessMotion = false;
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  const has = (k: string, d: PropertyDescriptor) => Object.defineProperty(FakeNode.prototype, k, { configurable: true, ...d });
  has("children", { get(this: FakeNode) { return this.childNodes; } });
  has("clientHeight", { get: () => HIGH });
  for (const k of ["scrollTop", "scrollLeft", "clientWidth", "scrollWidth"]) has(k, { get: () => 0 });
  has("animate", {
    value(this: FakeNode, frames: { transform: string }[], how: { duration: number; easing: string }) {
      const run: Run = { of: this, from: moved(frames[0]), to: moved(frames[1]), ms: how.duration, easing: how.easing, currentTime: 0, cancelled: false, onfinish: null };
      runs.push(run);
      return Object.assign(run, { cancel: () => void (run.cancelled = true) });
    },
  });
});
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  for (const k of ["children", "clientHeight", "scrollTop", "scrollLeft", "clientWidth", "scrollWidth", "animate"]) delete (FakeNode.prototype as unknown as Record<string, unknown>)[k];
  vi.unstubAllGlobals();
});

type Row = { at: number; value: number };
const COLUMNS: ShownColumn<Row>[] = [{ key: "v", name: "Value", title: "Value", width: "80px", numeric: true, value: (r) => r.value, text: (r) => String(r.value) }];
/** What React was told of an element. */
const told = (el: FakeNode) => (el as unknown as Record<string, Record<string, (e: object) => void>>)[Object.keys(el).find((k) => k.startsWith("__reactProps"))!];

/** A table of `values`, mounted: its rows as drawn, and its heads pressed. */
async function table(values: readonly number[]) {
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  const rows = values.map((value, i) => ({ at: i, value }));
  await act(async () => root.render(<ColumnTable name="t" rows={rows} columns={COLUMNS} said="" place="" of={rows} />));
  const drawn = () => at.all("div").filter((d) => d.getAttribute("role") === "row" && d.hasAttribute("aria-selected"));
  const row = (n: number) => drawn().find((d) => d.all("span")[0].textContent === String(n + 1))!;
  return { drawn, row, sort: (head: string) => act(async () => told(at.all("button").find((b) => b.textContent.trim() === head)!).onClick({})), click: (el: FakeNode, keys: object = {}) => act(async () => told(el).onClick(keys)) };
}
const topOf = (el: FakeNode) => parseFloat(el.style.top);
const live = () => runs.filter((r) => !r.cancelled);

describe("the ways of a table's rows", () => {
  const seen = { top: 2400, height: 240 };
  it("go from where a row was seen to its new place, one far off from the edge of what is seen, none further than the view and a row", () => {
    const was = new Map([[1, 2424], [2, 96000], [3, 2500], [4, 0], [5, 2448]]);
    const now = new Map([[1, 2500], [2, 2424], [3, 9600], [4, 96000], [5, 2448]]);
    const ways = waysOf(was, now, seen, 24);
    expect(ways.get(1)).toEqual({ from: 2424, to: 2500 });
    expect(ways.get(2)).toEqual({ from: 2640, to: 2424 });
    expect(ways.get(3)).toEqual({ from: 2500, to: 2640 });
    // (seen neither before nor after, or where it was: none)
    expect([...ways.keys()]).toEqual([1, 2, 3]);
    for (const w of ways.values()) expect(Math.abs(w.to - w.from)).toBeLessThanOrEqual(seen.height + 24);
  });

  it("set off gently: a fiftieth of the way in the first frame, half of it half-way", () => {
    expect(onWay({ from: 0, to: 100 }, 1000 / 60)).toBeLessThan(2);
    expect(onWay({ from: 0, to: 100 }, (DURATION.move * 1000) / 2)).toBeCloseTo(50, 1);
    expect(onWay({ from: 0, to: 100 }, DURATION.move * 1000)).toBe(100);
  });
});

describe("a table sorted by a column's head", () => {
  it("draws each row first where it stood, and sends it to its place in one time, `move`; then all is as it was drawn before", async () => {
    const t = await table([3, 1, 2]);
    expect(runs).toHaveLength(0);
    const stood = new Map([0, 1, 2].map((n) => [n, topOf(t.row(n))]));
    await t.sort("Value");
    expect([1, 2, 0].map((n) => topOf(t.row(n)) / ROW_PX)).toEqual([0, 1, 2]);
    expect(runs).toHaveLength(3);
    for (const n of [0, 1, 2]) {
      const run = runs.find((r) => r.of === t.row(n))!;
      expect(topOf(t.row(n)) + run.from).toBe(stood.get(n));
      expect(run.to).toBe(0);
      expect([run.ms, run.easing]).toEqual([DURATION.move * 1000, `cubic-bezier(${EASE_SLIDE.join(",")})`]);
    }
  });

  it("sorted again on the way, goes on from where the rows stand", async () => {
    const t = await table([3, 1, 2]);
    await t.sort("Value");
    const stands = new Map(runs.map((r) => [r.of, topOf(r.of) + onWay({ from: r.from, to: r.to }, 90)]));
    for (const r of runs) r.currentTime = 90;
    const first = [...runs];
    await t.sort("Value");
    expect(first.every((r) => r.cancelled)).toBe(true);
    expect(live().length).toBeGreaterThan(0);
    for (const r of live()) expect(topOf(r.of) + r.from).toBeCloseTo(stands.get(r.of)!, 6);
  });

  it("moves only what is in view of 5,000 rows, at most as far as the view is high, the rows gone out of it drawn till they are there", async () => {
    const values = Array.from({ length: 5000 }, (_, i) => (i * 2741) % 5000);
    const t = await table(values);
    const before = t.drawn().length;
    await t.sort("Value");
    const inView = HIGH / ROW_PX - 1;
    // (those that were in view and those that are now - one of them both, the first, which stays where it is)
    expect(runs).toHaveLength(2 * inView - 2);
    for (const r of runs) expect(Math.abs(r.to - r.from)).toBeLessThanOrEqual(HIGH);
    expect(t.drawn().length).toBeLessThanOrEqual(before + inView + 1);
    // (one gone far down says its own place in the table while it goes)
    expect(t.row(1).getAttribute("aria-rowindex")).toBe(String(values[1] + 2));
    await act(async () => runs[0].onfinish!());
    expect(t.drawn().length).toBe(before);
  });

  it("a row pressed on its way is the row chosen", async () => {
    const t = await table([3, 1, 2]);
    await t.sort("Value");
    const el = runs[0].of;
    const n = [0, 1, 2].find((k) => t.row(k) === el)!;
    await t.click(el);
    expect([0, 1, 2].filter((k) => t.row(k).getAttribute("aria-selected") === "true")).toEqual([n]);
    // (and it goes on its way)
    expect(live()).toHaveLength(3);
  });

  it("is there at once for a person who asked their system for less motion", async () => {
    system.lessMotion = true;
    const t = await table([3, 1, 2]);
    await t.sort("Value");
    expect(runs).toHaveLength(0);
    expect([1, 2, 0].map((n) => topOf(t.row(n)) / ROW_PX)).toEqual([0, 1, 2]);
  });

  it("a row's colour comes and goes in `quick`, as a highlight does", async () => {
    const t = await table([3, 1, 2]);
    const look = (n: number) => t.row(n).getAttribute("class")!.split(" ");
    expect(look(0)).toEqual(expect.arrayContaining(["transition-[background-color,border-radius]", "ease-meno-leave", "bg-white"]));
    expect(t.row(0).style.transitionDuration).toBe(`${DURATION.quick * 1000}ms`);
    await t.click(t.row(0));
    expect(look(0)).toEqual(expect.arrayContaining(["transition-[background-color,border-radius]", "ease-meno", "bg-gh-base"]));
    expect(look(0)).not.toContain("bg-white");
  });

  it("rows chosen one under another are one area: round at its outer corners, and not between them", async () => {
    const t = await table([1, 2, 3]);
    const round = (n: number) => t.row(n).getAttribute("class")!.split(" ").filter((c) => c.startsWith("rounded"));
    expect([0, 1, 2].map(round)).toEqual([0, 1, 2].map(() => ["rounded-t-md", "rounded-b-md"]));
    await t.click(t.row(0));
    await t.click(t.row(1), { shiftKey: true });
    expect([0, 1, 2].map(round)).toEqual([["rounded-t-md"], ["rounded-b-md"], ["rounded-t-md", "rounded-b-md"]]);
  });
});
