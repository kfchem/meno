import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CORNER_GAP, cornerEased, cornerRight, NOTICES_WIDTH, usePageCorner } from "./pageCorner";

describe("the page's bottom-right corner", () => {
  beforeEach(() => usePageCorner.setState({ right: CORNER_GAP, of: null }));

  it("lies where it always has with no panel at the window's right side", () => {
    expect(CORNER_GAP).toBe(12);
    expect(cornerRight(0)).toBe(12);
    // (nothing sensible said: as with no panel)
    expect(cornerRight(-40)).toBe(12);
    expect(cornerRight(Number.NaN)).toBe(12);
  });

  it("lies left of a panel by the same distance", () => {
    expect(cornerRight(320)).toBe(332);
    expect(cornerRight(487.5)).toBe(499.5);
    // (in a window 1024 wide: room enough beside a column 440 wide)
    expect(cornerRight(440, 1024)).toBe(452);
  });

  it("stands in the window's own corner where a column filling the workspace, or a narrow window, leaves it no room beside the panel", () => {
    expect(NOTICES_WIDTH).toBe(320);
    expect(cornerRight(1024, 1024)).toBe(12);
    expect(cornerRight(500, 640)).toBe(12);
    // (just room: 12 on either side of them)
    expect(cornerRight(680, 1024)).toBe(692);
    expect(cornerRight(681, 1024)).toBe(12);
    // (a window narrower than the notices: at its right corner, as ever)
    expect(cornerRight(200, 300)).toBe(12);
  });

  it("follows the tab in front: one no longer in front lets go only of what it said itself", () => {
    const { say, letGo } = usePageCorner.getState();
    say("tab-a", 332);
    expect(usePageCorner.getState().right).toBe(332);
    // (another tab comes to the front and speaks before the first lets go)
    say("tab-b", 12);
    letGo("tab-a");
    expect(usePageCorner.getState()).toMatchObject({ right: 12, of: "tab-b" });
    say("tab-b", 422);
    letGo("tab-b");
    expect(usePageCorner.getState()).toMatchObject({ right: 12, of: null });
  });
});

describe("the stack as its place changes", () => {
  afterEach(() => void vi.unstubAllGlobals());
  type Way = { id: string; from: string; to: string; ms: number; cancel: () => void };
  /** The stack, seen `translate` from its place, and the ways it is going. */
  const stack = () => {
    const at = { translate: "none" };
    let ways: Way[] = [];
    vi.stubGlobal("getComputedStyle", () => at);
    const el = {
      animate: ([from, to]: { translate: string }[], { duration }: { duration: number }) => {
        const way: Way = { id: "", from: from.translate, to: to.translate, ms: duration, cancel: () => void (ways = ways.filter((w) => w !== way)) };
        ways.push(way);
        return way;
      },
      getAnimations: () => [...ways],
    } as unknown as HTMLElement;
    return { el, at, ways: () => ways.map(({ from, to, ms }) => [from, to, Math.round(ms)]) };
  };

  it("goes over a move's time from where it was seen, where it changes sides", () => {
    const { el, at, ways } = stack();
    // (its right edge 936 px further in: seen from 936 px to the right of its new place)
    cornerEased(el, 936, 1280);
    expect(ways()).toEqual([["936px 0", "0 0", 220]]);
    // (and back, still on its way: from where it is seen, the one way left)
    at.translate = "400px";
    cornerEased(el, -936, 1280);
    expect(ways()).toEqual([["-536px 0", "0 0", 220]]);
  });

  it("is at its place at once as it goes along with a panel, and does so in a narrow window too", () => {
    const { el, ways } = stack();
    for (const by of [0, 90, -200, 320]) cornerEased(el, by, 1280);
    for (const by of [90, -140]) cornerEased(el, by, 640);
    expect(ways()).toEqual([]);
    // (the narrowest window: from beside the widest panel it stands beside, to the window's corner)
    cornerEased(el, CORNER_GAP - cornerRight(640 - NOTICES_WIDTH - 2 * CORNER_GAP, 640), 640);
    expect(ways()).toEqual([["-296px 0", "0 0", 220]]);
  });

  it("is at its place at once where the window's engine has no such easing", () => {
    expect(() => cornerEased({} as HTMLElement, 936, 1280)).not.toThrow();
  });
});
