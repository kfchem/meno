import { container, FakeNode } from "../../test/fakeDom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DURATION, EASE_LEAVE } from "../theme/motion";
import PageOver from "./PageOver";

// A panel's pages, one over the other (docs/LOOK.md, *Motion*): mounted into a stand-in document (src/test/fakeDom), where nothing is
// laid out or drawn - each page says how high it is, and each easing the browser is given is kept, to be gone on with by hand.

/** An easing given to the browser: of what, between which values, how, and how far it is seen to be. */
type Run = { of: FakeNode; frames: Record<string, string | number>[]; how: { duration: number; easing: string; fill?: string }; seen: number | null; cancelled: boolean; onfinish: (() => void) | null; effect: { setKeyframes: (f: Run["frames"]) => void } };
let runs: Run[] = [];
/** What is watched for its size, and what is done as it changes. */
let watched: { of: FakeNode; changed: () => void }[] = [];
class Watch {
  constructor(private readonly changed: () => void) {}
  observe(of: FakeNode) { watched.push({ of, changed: this.changed }); }
  disconnect() { watched = watched.filter((w) => w.changed !== this.changed); }
}
/** The panel's own height and how far it is scrolled down: the room is all it holds. */
const PANEL = { clientHeight: 700, scrollTop: 0 };
const going = (el: FakeNode, what: string) => runs.filter((r) => r.of === el && what in r.frames[0] && !r.cancelled && r.seen !== null).pop();
const tall = (el: FakeNode): number => Number(el.getAttribute("data-tall") ?? 0) || Math.max(0, ...el.childNodes.map(tall));
const inFlow = (room: FakeNode) => room.childNodes.filter((c) => !c.hasAttribute("data-leaving"));

const roots: Root[] = [];
beforeEach(() => {
  [runs, watched] = [[], []];
  vi.stubGlobal("ResizeObserver", Watch);
  PANEL.scrollTop = 0;
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  Object.defineProperties(FakeNode.prototype, {
    children: { configurable: true, get(this: FakeNode) { return this.childNodes; } },
    offsetHeight: {
      configurable: true,
      get(this: FakeNode) {
        const eased = going(this, "height")?.seen;
        return eased ?? (this.style.height ? parseFloat(this.style.height) : this.hasAttribute("data-tall") || !this.childNodes.length ? tall(this) : Math.max(...(inFlow(this).length ? inFlow(this) : this.childNodes).map(tall)));
      },
    },
    clientHeight: { configurable: true, get: () => PANEL.clientHeight },
    scrollTop: { configurable: true, get: () => PANEL.scrollTop },
    // (the panel holds the room alone)
    scrollHeight: { configurable: true, get(this: FakeNode) { return Math.max(PANEL.clientHeight, (this.childNodes[0] as unknown as HTMLElement).offsetHeight); } },
    animate: {
      configurable: true,
      value(this: FakeNode, frames: Run["frames"], how: Run["how"]) {
        const run: Run = { of: this, frames, how, seen: parseFloat(String(Object.values(frames[0])[0])), cancelled: false, onfinish: null, effect: { setKeyframes: (f) => void (run.frames = f) } };
        runs.push(run);
        return Object.assign(run, { cancel: () => void (run.cancelled = true) });
      },
    },
  });
  vi.stubGlobal("getComputedStyle", (el: FakeNode) => ({ overflowY: el.getAttribute("data-panel") ? "auto" : "visible", opacity: String(going(el, "opacity")?.seen ?? 1) }));
});
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  for (const k of ["children", "offsetHeight", "clientHeight", "scrollTop", "scrollHeight", "animate"]) delete (FakeNode.prototype as unknown as Record<string, unknown>)[k];
  vi.unstubAllGlobals();
});

const HIGH: Record<string, number> = { long: 5000, short: 400, other: 900 };
async function panel(first: string) {
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  const show = (page: string) =>
    act(async () =>
      root.render(
        <div data-panel="yes">
          <PageOver page={page}>
            <p data-tall={HIGH[page]}>{page}</p>
          </PageOver>
        </div>,
      ),
    );
  await show(first);
  const room = () => at.childNodes[0].childNodes[0];
  const page = (name: string) => room().childNodes.find((p) => p.textContent === name);
  return { show, room, page, names: () => room().childNodes.map((p) => p.textContent) };
}
const EVEN = { duration: DURATION.quick * 1000, easing: `cubic-bezier(${EASE_LEAVE.join(",")})` };
const last = (what: string, of?: FakeNode) => runs.filter((r) => what in r.frames[0] && (!of || r.of === of)).pop()!;
const between = (r: Run) => r.frames.map((f) => parseFloat(String(Object.values(f)[0])));
/** Every easing under way brought to its end. */
const end = () => act(async () => { for (const r of [...runs]) if (!r.cancelled && r.seen !== null) { r.seen = null; r.onfinish?.(); } });

describe("a panel's pages, one over the other", () => {
  it("the page it opens with is simply there", async () => {
    const { names, page } = await panel("long");
    expect(names()).toEqual(["long"]);
    expect(page("long")!.hasAttribute("inert")).toBe(false);
    expect(runs).toEqual([]);
  });

  it("another chosen comes in over the one left, which stays till it is there, both ways evenly in one time, the room with them", async () => {
    const { show, names, page, room } = await panel("long");
    await show("short");
    expect(names()).toEqual(["long", "short"]);
    const [out, come, high] = [last("opacity", page("long")), last("opacity", page("short")), last("height", room())];
    expect(between(out)).toEqual([1, 0]);
    expect(between(come)).toEqual([0, 1]);
    expect(between(high)).toEqual([5000, 400]);
    for (const r of [out, come, high]) expect(r.how).toMatchObject(EVEN);
    // (unseen till it is taken away)
    expect(out.how.fill).toBe("forwards");
    expect(room().style.overflowY).toBe("clip");
    await end();
    expect(names()).toEqual(["short"]);
    // (as it was before: nothing left on the room)
    expect([room().style.overflowY, room().style.height]).toEqual(["", ""]);
  });

  it("the one left takes no key, no click and no reading out, out of the new one's way", async () => {
    const { show, page } = await panel("long");
    await show("short");
    expect(page("long")!.hasAttribute("inert")).toBe(true);
    expect(page("long")!.className).toContain("absolute");
    expect(page("short")!.hasAttribute("inert")).toBe(false);
    expect(page("short")!.className).not.toContain("absolute");
  });

  it("the first chosen again half-way: on from what is seen, of both and of the room", async () => {
    const { show, names, page, room } = await panel("long");
    await show("short");
    const [out, come, high] = [last("opacity", page("long")), last("opacity", page("short")), last("height", room())];
    [out.seen, come.seen, high.seen] = [0.7, 0.3, 3600];
    await show("long");
    expect(between(last("opacity", page("long")))).toEqual([0.7, 1]);
    expect(between(last("opacity", page("short")))).toEqual([0.3, 0]);
    expect(between(last("height", room()))).toEqual([3600, 5000]);
    expect([out, come, high].map((r) => r.cancelled)).toEqual([true, true, true]);
    expect(page("long")!.hasAttribute("inert")).toBe(false);
    await end();
    expect(names()).toEqual(["long"]);
  });

  it("where nothing is eased, the one left is simply gone", async () => {
    const { show, page } = await panel("long");
    delete (FakeNode.prototype as unknown as Record<string, unknown>).animate;
    await show("short");
    expect([page("long"), page("short")].map(Boolean)).toEqual([false, true]);
  });

  it("a line that comes into the new page meanwhile has its room too, and nothing is watched once they are over", async () => {
    const { show, page, room } = await panel("long");
    await show("short");
    page("short")!.childNodes[0].setAttribute("data-tall", 428);
    expect(watched.map((w) => w.of)).toEqual([page("short")]);
    watched[0].changed();
    expect(between(last("height", room()))).toEqual([5000, 428]);
    await end();
    expect(watched).toEqual([]);
  });

  it("scrolled further down than the new page reaches: the room goes by just what brings the panel back up", async () => {
    const { show, room } = await panel("long");
    PANEL.scrollTop = 30;
    await show("short");
    // (700 high, scrolled by 30: 730 seen from its top, and 700 with nothing to scroll)
    expect(between(last("height", room()))).toEqual([730, 700]);
    await end();
    PANEL.scrollTop = 30;
    await show("long");
    expect(between(last("height", room()))).toEqual([400, 5000]);
  });
});
