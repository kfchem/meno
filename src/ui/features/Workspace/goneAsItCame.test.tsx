import { container, FakeNode } from "../../../test/fakeDom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readTable } from "../../../lib/table";
import { DURATION, LEAVE } from "../../theme/motion";
import { Page, PageContext } from "../../page";
import IconTips, { ICON_TIP_REST_MS } from "./components/IconTips";
import { createWorkspaceDocument } from "./document";
import { connectStoreToDocument, EditorProvider, storeOf } from "./store";
import { columnOverOf } from "./components/columnOver";
import TextColumn from "./TextColumn";

// What goes out of view goes as it came, not at once (docs/LOOK.md, *Motion*): an icon's name, and a tab of the column. Mounted into a
// stand-in document (src/test/fakeDom); nothing is drawn, so what is easing stays till it is said to be over.

// (motion's own elements: each as it stands, told how it goes, and kept by the presence it is in till `over` is called)
const { over } = vi.hoisted(() => ({ over: new Set<() => void>() }));
vi.mock("motion/react", async (importOriginal) => {
  const real = await importOriginal<typeof import("motion/react")>();
  const { createElement, useEffect } = await import("react");
  type Eased = { exit?: unknown; animate?: unknown; initial?: unknown; transition?: unknown; onAnimationComplete?: unknown };
  const kinds = new Map<string, (p: Eased) => unknown>();
  const eased = (tag: string) => {
    if (!kinds.has(tag))
      kinds.set(tag, function Eased({ exit, animate: _a, initial: _i, transition: _t, onAnimationComplete: _c, ...rest }) {
        const [here, gone] = real.usePresence();
        useEffect(() => void (here || over.add(gone!)), [here, gone]);
        return createElement(tag, { ...rest, "data-exit": JSON.stringify(exit) });
      });
    return kinds.get(tag);
  };
  return { ...real, motion: new Proxy({}, { get: (_, tag: string) => eased(tag) }) };
});

const roots: Root[] = [];
const heard = new Map<string, (e: unknown) => void>();
const hears = { addEventListener: (k: string, f: (e: unknown) => void) => void heard.set(k, f), removeEventListener: (k: string) => void heard.delete(k) };
class Watch { observe() {} disconnect() {} }
beforeEach(() => {
  vi.useFakeTimers();
  over.clear();
  for (const k of ["ResizeObserver", "MutationObserver", "IntersectionObserver"]) vi.stubGlobal(k, Watch);
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  Object.assign(window, { ...hears, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: never) => clearTimeout(t), setInterval: (f: () => void, ms: number) => setInterval(f, ms), clearInterval: (t: never) => clearInterval(t), innerWidth: 1500, innerHeight: 900 });
  Object.defineProperty(FakeNode.prototype, "children", { configurable: true, get(this: FakeNode) { return this.childNodes; } });
  Object.assign(FakeNode.prototype, { getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }), scrollTo: () => undefined, offsetWidth: 40, offsetHeight: 20 });
});
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  heard.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function mounted(what: ReactElement) {
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  await act(async () => root.render(what));
  return at;
}
const everything = (at: FakeNode): FakeNode[] => at.childNodes.flatMap((c) => (c.nodeType === 1 ? [c, ...everything(c)] : []));
const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

describe("an icon's name", () => {
  it("pressed, the icon's name fades out where it stood, said no more, and is then gone", async () => {
    const layer = container();
    const page = Object.assign(Object.create(Page.prototype) as Page, {});
    Object.defineProperties(page, { within: { value: hears }, layer: { value: layer } });
    await mounted(
      <PageContext.Provider value={page}>
        <IconTips />
      </PageContext.Provider>,
    );
    const icon = { closest: () => icon, getAttribute: () => "Bond", isConnected: true, getBoundingClientRect: () => ({ left: 100, top: 100, right: 132, bottom: 132 }) };
    const names = () => everything(layer).filter((e) => e.getAttribute("role") === "tooltip");
    await act(async () => heard.get("pointerover")!({ target: icon }));
    await wait(ICON_TIP_REST_MS);
    expect(names().map((n) => [n.textContent, n.className.includes("meno-fade-in"), n.hasAttribute("aria-hidden")])).toEqual([["Bond", true, false]]);
    const stood = { ...names()[0].style };
    await act(async () => heard.get("pointerdown")!({}));
    expect(names().map((n) => [n.textContent, n.className.includes("meno-fade-out"), n.getAttribute("aria-hidden")])).toEqual([["Bond", true, "true"]]);
    expect(names()[0].style).toMatchObject({ left: stood.left, top: stood.top });
    await wait(DURATION.quick * 1000);
    expect(names()).toEqual([]);
  });
});

describe("a tab of the column", () => {
  it("closed, gives its room and its gap up as it fades, no tab for the keys, the pointer or a screen reader meanwhile", async () => {
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const [a, b] = ["a.csv", "b.csv"].map((name) => st().placeTable(readTable("name,energy (kcal/mol)\na,1.5\n"), { x: 0, y: 0 }, name)!);
    st().readSetTable(a);
    st().readSetTable(b);
    const at = await mounted(
      <EditorProvider tabId="t" document={doc}>
        <TextColumn />
      </EditorProvider>,
    );
    const tabs = () => everything(at).filter((e) => e.getAttribute("role") === "tab" && !!e.getAttribute("title"));
    expect(tabs().map((t) => t.hasAttribute("inert"))).toEqual([false, false]);
    await act(async () => st().stopReadingSetTable(a));
    expect(tabs().map((t) => t.hasAttribute("inert"))).toEqual([true, false]);
    // (its room, and the 4 px between it and the next)
    expect(JSON.parse(tabs()[0].getAttribute("data-exit")!)).toEqual({ opacity: 0, width: 0, marginRight: -4, transition: { ...LEAVE } });
    await act(async () => over.forEach((f) => f()));
    expect(tabs().map((t) => t.hasAttribute("inert"))).toEqual([false]);
  });
});

describe("what a tab of the column shows", () => {
  it("is there from the frame another is chosen or the shown one closed, what was shown over it, out of reach, till it has gone", async () => {
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const [a, b, c] = ["a.csv", "b.csv", "c.csv"].map((name) => st().placeTable(readTable("name,energy (kcal/mol)\na,1.5\n"), { x: 0, y: 0 }, name)!);
    for (const t of [c, b, a]) st().readSetTable(t);
    const way = columnOverOf(store);
    let asked = 0;
    way.drawnBy({ draws: () => true, ask: () => void asked++ });
    const at = await mounted(
      <EditorProvider tabId="t" document={doc}>
        <TextColumn />
      </EditorProvider>,
    );
    /** Each body there is: its name, whether it is out of reach, how strong it is drawn. */
    const bodies = () =>
      everything(at)
        .filter((e) => e.getAttribute("data-column-body"))
        .map((e) => [e.getAttribute("data-column-body"), e.hasAttribute("inert"), +Number((e as unknown as HTMLElement).style.opacity || 1).toFixed(3)]);
    // (the column opened: simply there)
    expect(bodies()).toEqual([[`set-${a}`, false, 1]]);
    expect(asked).toBe(0);
    await act(async () => st().showSetTable(b));
    expect(bodies()).toEqual([[`set-${a}`, true, 1], [`set-${b}`, false, 0]]);
    expect(asked).toBe(1);
    await act(async () => void way.step(1 / 60));
    expect(bodies()).toEqual([[`set-${a}`, true, 1], [`set-${b}`, false, 0.139]]);
    // (closed on the way: its neighbour comes from what is seen)
    await act(async () => st().stopReadingSetTable(b));
    expect(bodies().filter(([, out]) => !out).length).toBe(1);
    await act(async () => { while (way.step(1 / 60)); });
    expect(bodies()).toEqual([[`set-${a}`, false, 1]]);
    await act(async () => st().stopReadingSetTable(a));
    expect(bodies()).toEqual([[`set-${a}`, true, 1], [`set-${c}`, false, 0]]);
    await act(async () => { while (way.step(1 / 60)); });
    expect(bodies()).toEqual([[`set-${c}`, false, 1]]);
  });
});
