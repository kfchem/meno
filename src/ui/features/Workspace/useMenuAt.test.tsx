/** Where a menu stands: a page's by its point on the page, the view easing along for it; one asked for in the column by the pointer, over the column, the page left as it is. */
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot } from "@react-three/fiber";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MENU_MARGIN, MENU_OFF } from "./menuAt";
import { useMenuAt, type MenuAnchor } from "./useMenuAt";

afterEach(() => void vi.unstubAllGlobals());

/** A menu 220 by `height` px opened at `from` on a canvas 1200 by 800 px, 600 of it under the column: its corner, how far the page was asked to slide, and whether the view was held for it. */
async function opened(from: { x: number; y: number }, overColumn: boolean, height = 300) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const el = { style: { left: "", top: "" }, offsetWidth: 220, offsetHeight: height };
  const pans: [number, number][] = [];
  let held = false;
  const anchor: MenuAnchor = { project: (p) => p, world: (p) => p, room: () => ({ width: 1200, height: 800, cover: 600 }), pan: (dx, dy) => void pans.push([dx, dy]), hold: () => ((held = true), () => undefined) };
  const Menu = () => (useMenuAt({ current: el as unknown as HTMLElement }, from, anchor, overColumn), null);
  const root = createRoot({ style: {}, width: 10, height: 10, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement);
  const none = () => undefined;
  await act(async () => {
    await root.configure({ gl: { render: none, setSize: none, setPixelRatio: none, getPixelRatio: () => 1, domElement: {}, shadowMap: {}, xr: { addEventListener: none, removeEventListener: none } } as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
    root.render(<Menu />);
  });
  await act(async () => void root.unmount());
  return { left: parseFloat(el.style.left), top: parseFloat(el.style.top), pans, held };
}

describe("where a menu stands", () => {
  it("asked for on a box in the column, by the pointer over the column, with no move of the page", async () => {
    expect(await opened({ x: 800, y: 300 }, true)).toEqual({ left: 800 + MENU_OFF, top: 300 - MENU_OFF, pans: [], held: false });
  });

  it("near the window's edges, whole in it", async () => {
    expect(await opened({ x: 1190, y: 780 }, true)).toEqual({ left: 1200 - MENU_MARGIN - 220, top: 800 - MENU_MARGIN - 300, pans: [], held: false });
    // (taller than the window: its top in)
    expect((await opened({ x: 700, y: 400 }, true, 2000)).top).toBe(MENU_MARGIN);
  });

  it("is told that it was asked for in the column by what asks there alone, which names no kind of thing on the page", () => {
    const text = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
    expect(text("./Workspace.tsx")).toContain("...(menuAsk.kind ? {} : { overColumn: true }),");
    expect(text("./PartMenu.tsx")).toContain("useMenuAt(ref, target, anchor, target.overColumn);");
    expect(text("./TextColumn.tsx")).toMatch(/askPdfMenu\(\{ id, clientX: e\.clientX, clientY: e\.clientY, \.\.\.\(link/);
  });

  it("asked for on the page, by its point there, the view easing along by what lies under the column", async () => {
    expect(await opened({ x: 500, y: 300 }, false)).toEqual({ left: 500 + MENU_OFF, top: 300 - MENU_OFF, pans: [[600 - MENU_MARGIN - (500 + MENU_OFF + 220), 0]], held: true });
  });
});
