import { afterEach, describe, expect, it, vi } from "vitest";
import { bringTab, tabScroll } from "./tabInView";

afterEach(() => void vi.unstubAllGlobals());

/** A row 200 px wide of `content` px, a tab 80 px wide at `at.x` in it, and its frames run by hand. */
function rig(x: number, content = 600, scrolled = 0) {
  const at = { x, content };
  const heard = new Map<string, () => void>();
  const row = {
    scrollLeft: scrolled,
    clientLeft: 0,
    clientWidth: 200,
    get scrollWidth() {
      return at.content;
    },
    getBoundingClientRect: () => ({ left: 10, width: 200 }),
    addEventListener: (type: string, f: () => void) => void heard.set(type, f),
    removeEventListener: (type: string) => void heard.delete(type),
  };
  const tab = { getBoundingClientRect: () => ({ left: 10 + at.x - row.scrollLeft, width: 80 }) };
  let next: ((t: number) => void) | null = null;
  vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => ((next = f), 1));
  vi.stubGlobal("cancelAnimationFrame", () => void (next = null));
  let t = performance.now();
  const run = (frames: number) => {
    const seen: number[] = [];
    for (let k = 0; k < frames && next; k++) {
      const f: (t: number) => void = next;
      next = null;
      f((t += 1000 / 60));
      seen.push(row.scrollLeft);
    }
    return seen;
  };
  return { row, tab, at, heard, run, running: () => !!next };
}

describe("the row of tabs and the chosen one", () => {
  it("shows it clear of the faded ends, and leaves a row alone where it is already", () => {
    expect(tabScroll(rig(300).row, rig(300).tab, 16)).toBe(196);
    const back = rig(100, 600, 300);
    expect(tabScroll(back.row, back.tab, 16)).toBe(84);
    const seen = rig(100, 600, 40);
    expect(tabScroll(seen.row, seen.tab, 16)).toBe(40);
    // (the first and the last: no further than the row goes)
    const first = rig(0, 600, 50);
    expect(tabScroll(first.row, first.tab, 16)).toBe(0);
    const last = rig(520);
    expect(tabScroll(last.row, last.tab, 16)).toBe(400);
  });

  it("goes there over several frames, and is there at once as the column opens", () => {
    const r = rig(300);
    bringTab(r.row, r.tab, 16, false);
    expect(r.row.scrollLeft).toBe(0);
    const seen = r.run(100);
    expect(seen[0]).toBeGreaterThan(0);
    expect(seen[0]).toBeLessThan(60);
    expect(seen[seen.length - 1]).toBe(196);
    expect(r.running()).toBe(false);
    const o = rig(300);
    bringTab(o.row, o.tab, 16, true);
    expect(o.row.scrollLeft).toBe(196);
    expect(o.running()).toBe(false);
  });

  it("follows the tab as one before it closes, and is left to a hand on the row", () => {
    const r = rig(300);
    bringTab(r.row, r.tab, 16, false);
    r.run(3);
    r.at.x = 220;
    r.at.content = 520;
    const seen = r.run(100);
    expect(seen[seen.length - 1]).toBe(116);
    const h = rig(300);
    bringTab(h.row, h.tab, 16, false);
    h.run(3);
    h.heard.get("wheel")!();
    expect(h.running()).toBe(false);
    expect(h.heard.size).toBe(0);
  });
});
