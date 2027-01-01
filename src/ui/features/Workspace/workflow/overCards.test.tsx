import { container, FakeNode } from "../../../../test/fakeDom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import type { WorkflowStep } from "../store/types";
import { DURATION } from "../../../theme/motion";
import { OPENING } from "../choicesOpen";
import { kindInfo } from "./kinds";
import { SHUTS_MS, useOverCards } from "./overCards";
import StepCard, { type StepCardProps } from "./StepCard";

// A step's card opened, shut and run (docs/LOOK.md, *Motion*), mounted into a stand-in document (src/test/fakeDom), where nothing is laid out.

const roots: Root[] = [];
const mount = () => {
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  return { at, draw: (what: React.ReactNode) => act(async () => root.render(what)) };
};
beforeEach(() => {
  vi.useFakeTimers();
  // (the stand-in's window has no clock of its own: the one the test moves on)
  Object.assign(window, { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t) });
});
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the cards over the others", () => {
  /** What each drawing was told, of a page first shown with `first` open. */
  const page = async (first: number | null) => {
    const { draw } = mount();
    const told: { open: number | null; over: number[]; comes: boolean }[] = [];
    const Page = ({ open }: { open: number | null }) => {
      const { over, comes } = useOverCards(open);
      told.push({ open, over: [...over], comes: comes(4) });
      return null;
    };
    const open = async (id: number | null) => {
      const from = told.length;
      await draw(<Page open={id} />);
      return told.slice(from);
    };
    await open(first);
    return { open, last: () => told[told.length - 1], told, wait: (ms: number) => act(async () => void vi.advanceTimersByTime(ms)) };
  };

  it("a card shut stays over them from the very drawing that shuts it - never once left out - till its options are shut", async () => {
    const p = await page(null);
    await p.open(4);
    expect((await p.open(null)).map((t) => t.over)).toEqual([[4]]);
    await p.wait(OPENING.duration * 1000);
    expect(p.last().over).toEqual([4]);
    await p.wait(SHUTS_MS - OPENING.duration * 1000 + 1);
    expect(p.last().over).toEqual([]);
  });

  it("one opened while another shuts: both over the rest, each its own time", async () => {
    const p = await page(4);
    for (const t of await p.open(6)) expect(t.over).toEqual([4, 6]);
    await p.wait(100);
    for (const t of await p.open(null)) expect(t.over).toEqual([4, 6]);
    await p.wait(SHUTS_MS - 99);
    expect(p.last().over).toEqual([6]);
    await p.wait(100);
    expect(p.last().over).toEqual([]);
  });

  it("one opened again while it shuts stays, past the time it had to shut in", async () => {
    const p = await page(4);
    await p.open(null);
    await p.wait(100);
    for (const t of await p.open(4)) expect(t.over).toEqual([4]);
    await p.wait(SHUTS_MS * 2);
    expect(p.last().over).toEqual([4]);
  });

  it("one open as the page is first shown is simply there; opened by hand, and opened again, it comes to open", async () => {
    const shown = await page(4);
    expect(shown.told.every((t) => !t.comes)).toBe(true);
    await shown.open(null);
    await shown.wait(1000);
    for (const t of await shown.open(4)) expect(t.comes).toBe(true);
    const by = await page(null);
    for (const t of await by.open(4)) expect(t.comes).toBe(true);
  });
});

const noop = () => {};
const card = (more: Partial<StepCardProps> = {}) => (
  <StepCard step={{ id: 1, kind: "tag", x: 0, y: 0, options: {} } as unknown as WorkflowStep} info={kindInfo("tag")} who="Meno" how="" state="ready" open inputs={[]} optionList={[]} options={{}} kinds={[]} runs={[]} onOptions={noop} onKind={noop} onShowRun={noop} onKeepRun={noop} onCardDown={noop} onContextMenu={noop} onHover={noop} onClose={noop} {...more} />
);

describe("a step's options opened", () => {
  it("grow from nothing with their strength, from the first frame, where the card came to open - and are there where the page is first shown", () => {
    /** The box the options are in, as first drawn: how high, and how strong. */
    const box = (html: string) => /<div class="flow-root overflow-clip[^"]*" style="([^"]*)">(?:(?!flow-root).)*No options/s.exec(html)?.[1];
    expect(box(renderToString(card({ comes: true })))).toBe("height:0px;opacity:0");
    expect(box(renderToString(card()))).toBe("height:auto;opacity:1");
  });
});

describe("a step run with its options open", () => {
  /** The heights the browser was given to go between. */
  let went: string[][] = [];
  const has = (k: string, d: PropertyDescriptor) => Object.defineProperty(FakeNode.prototype, k, { configurable: true, ...d });
  const words = (n: FakeNode): string => n.childNodes.map((c) => (c.nodeType === 3 ? String((c as unknown as { data?: string; nodeValue?: string }).data ?? (c as unknown as { nodeValue?: string }).nodeValue ?? "") : words(c))).join("");
  beforeEach(() => {
    went = [];
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.stubGlobal("getComputedStyle", () => ({ overflowY: "visible", opacity: "1" }));
    has("children", { get(this: FakeNode) { return this.childNodes; } });
    // (a line of 26 letters or fewer 22 px high, more of them two lines, 38)
    has("offsetHeight", { get(this: FakeNode) { return words(this).length > 26 ? 38 : 22; } });
    has("animate", { value(frames: Record<string, string>[], how: { duration: number }) { if ("height" in frames[0]) went.push([...frames.map((f) => f.height), String(how.duration)]); return { cancel: noop, effect: { setKeyframes: noop } }; } });
  });
  afterEach(() => { for (const k of ["children", "offsetHeight", "animate"]) delete (FakeNode.prototype as unknown as Record<string, unknown>)[k]; });

  it("the height of its words goes over as they become two lines, and what counts on is written at once", async () => {
    const { draw } = mount();
    await draw(card({ state: "ready" }));
    expect(went).toEqual([]);
    await draw(card({ state: "ready", refused: "It takes structures in 3D, and this set holds none" }));
    expect(went).toEqual([["22px", "38px", String(DURATION.quick * 1000)]]);
    went = [];
    const running = (since: number, line?: string) => card({ state: "running", run: { since, ended: 0, total: 1, ...(line ? { line } : {}) } });
    await draw(running(Date.now()));
    expect(went).toHaveLength(1);
    await draw(running(Date.now() - 5000));
    expect(went).toHaveLength(1);
    // (its log says a line: its room comes; another line of it is written in the room there is)
    await draw(running(Date.now(), "cycle 1"));
    expect(went).toHaveLength(2);
    await draw(running(Date.now(), "cycle 2"));
    expect(went).toHaveLength(2);
  });
});
