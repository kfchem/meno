import { describe, expect, it } from "vitest";
import { CURSORS, cursorCss, cursorSvg, holdCursor, installCursors, setCursor, writeCursor, type CursorName } from "./cursors";

const NAMES = Object.keys(CURSORS) as CursorName[];

describe("Meno's pointers", () => {
  it("are each an SVG of its size, its ink over a white edge", () => {
    for (const name of NAMES) {
      const svg = cursorSvg(name);
      expect(svg).toMatch(/^<svg [^>]*width="24" height="24" viewBox="0 0 24 24">/);
      expect(svg.indexOf('stroke="#ffffff"')).toBeLessThan(svg.indexOf(`stroke="${CURSORS[name].ink}"`));
      // (twice the size, for a screen of twice the pixels: the same drawing)
      expect(cursorSvg(name, 2)).toContain('width="48" height="48" viewBox="0 0 24 24"');
      expect(svg).not.toMatch(/NaN|undefined/);
    }
  });

  it("are given by `data-cursor`, at the screen's scale where the webview reads it, the system's behind", () => {
    const css = cursorCss();
    for (const name of NAMES) {
      const rule = css.split("\n").find((r) => r.startsWith(`[data-cursor="${name}"]`))!;
      expect(rule).toBeDefined();
      // (1x first, kept where the second is not read; each with its spot, the middle, and the system's)
      const [plain, scaled] = rule.split("; cursor: ");
      expect(plain).toContain(`url("data:image/svg+xml,`);
      expect(plain.endsWith(`12 12, ${CURSORS[name].fallback}`)).toBe(true);
      expect(scaled).toMatch(/^-webkit-image-set\(url\(.+\) 1x, url\(.+\) 2x, url\(.+\) 3x\) 12 12, /);
    }
    // (no hands: the system's grab and grabbing only behind Meno's turning pointers)
    expect(CURSORS.turn.fallback).toBe("grab");
    expect(CURSORS.sideways.fallback).toBe("ew-resize");
  });

  it("are written into the page once, and asked for and let go on an element", () => {
    // (the page as far as it is touched: its head, and its elements by id)
    const added: { id: string; textContent: string }[] = [];
    const page = {
      getElementById: (id: string) => added.find((e) => e.id === id) ?? null,
      createElement: () => ({ id: "", textContent: "" }),
      head: { appendChild: (e: { id: string; textContent: string }) => added.push(e) },
    } as unknown as Document;
    installCursors(page);
    installCursors(page);
    expect(added).toHaveLength(1);
    expect(added[0]).toEqual({ id: "meno-cursors", textContent: cursorCss() });
    const el = { dataset: {} as DOMStringMap } as HTMLElement;
    setCursor(el, "turning");
    expect(el.dataset.cursor).toBe("turning");
    setCursor(el, null);
    expect("cursor" in el.dataset).toBe(false);
  });

  it("are held over the whole page for a drag, before any other asked for, and let go", () => {
    const css = cursorCss();
    for (const name of NAMES) {
      const rule = css.split("\n").find((r) => r.startsWith(`[data-cursor-held="${name}"]`))!;
      // (over every element under the page's root, and over a pointer asked for there - words' text cursor, set on the element itself)
      expect(rule.startsWith(`[data-cursor-held="${name}"], [data-cursor-held="${name}"] * {`)).toBe(true);
      expect(rule.match(/!important/g)).toHaveLength(2);
      expect(rule).toContain(`12 12, ${CURSORS[name].fallback} !important`);
    }
    const win = new EventTarget();
    const page = { documentElement: { dataset: {} as DOMStringMap }, defaultView: win } as unknown as Document;
    const letGo = holdCursor("sideways", page);
    expect(page.documentElement.dataset.cursorHeld).toBe("sideways");
    letGo();
    expect("cursorHeld" in page.documentElement.dataset).toBe(false);
    // (held again before the first is let go, of the same name or another: the later hold's, until its own release)
    const first = holdCursor("sideways", page);
    const second = holdCursor("sideways", page);
    first();
    expect(page.documentElement.dataset.cursorHeld).toBe("sideways");
    second();
    expect("cursorHeld" in page.documentElement.dataset).toBe(false);
  });

  it("have a crosshair to aim with: four arms about the spot, the middle open, the system's crosshair behind", () => {
    const { lines, fills, fallback, ink } = CURSORS.crosshair;
    expect(fallback).toBe("crosshair");
    expect(ink).toBe(CURSORS.move.ink);
    expect(fills).toBe("");
    const arms = [...lines.matchAll(/M([\d.]+),([\d.]+) L([\d.]+),([\d.]+)/g)].map((m) => m.slice(1).map(Number));
    expect(arms).toHaveLength(4);
    // (each along a line through the spot, the four in pairs about it - so the spot is the middle - and none reaching it: what is under it seen)
    let sx = 0;
    let sy = 0;
    for (const [x0, y0, x1, y1] of arms) {
      expect((x0 === 12 && x1 === 12) || (y0 === 12 && y1 === 12)).toBe(true);
      expect(Math.min(Math.hypot(x0 - 12, y0 - 12), Math.hypot(x1 - 12, y1 - 12))).toBeGreaterThanOrEqual(3.5);
      sx += x0 + x1 - 24;
      sy += y0 + y1 - 24;
    }
    expect([sx, sy]).toEqual([0, 0]);
    // (drawn at 1x, 2x and 3x, of lines alone, the white edge under the ink)
    for (const scale of [1, 2, 3]) {
      const svg = cursorSvg("crosshair", scale);
      expect(svg).toContain(`width="${24 * scale}" height="${24 * scale}" viewBox="0 0 24 24"`);
      expect(svg).not.toContain('d=""');
      expect(svg.match(/<path /g)).toHaveLength(2);
    }
    expect(cursorCss()).toContain('[data-cursor="crosshair"] {');
  });

  it("are written on an element itself where they are to win over one asked for, and taken off again", () => {
    // (the element's style as far as it is touched: what was written last, and each value written)
    const written: string[] = [];
    const style = {
      get cursor() {
        return written[written.length - 1] ?? "";
      },
      set cursor(v: string) {
        written.push(v);
      },
    };
    const el = { style } as unknown as HTMLElement;
    writeCursor(el, "crosshair");
    // (1x first, kept where the second is not read; then at the screen's scale - as a rule of cursorCss has them)
    const rule = cursorCss().split("\n").find((r) => r.startsWith('[data-cursor="crosshair"]'))!;
    expect(rule).toBe(`[data-cursor="crosshair"] { cursor: ${written[0]}; cursor: ${written[1]}; }`);
    expect(written[1]).toMatch(/^-webkit-image-set\(/);
    writeCursor(el, null);
    expect(el.style.cursor).toBe("");
  });

  it("let go where the drag is lost: the window left, or the pointer taken from it", () => {
    for (const lost of ["blur", "pointercancel"]) {
      const win = new EventTarget();
      const page = { documentElement: { dataset: {} as DOMStringMap }, defaultView: win } as unknown as Document;
      const letGo = holdCursor("sideways", page);
      win.dispatchEvent(new Event(lost));
      expect("cursorHeld" in page.documentElement.dataset).toBe(false);
      // (the drag's own release later, as its gesture ends: nothing more to let go, and a later hold kept)
      holdCursor("corner-up", page);
      letGo();
      expect(page.documentElement.dataset.cursorHeld).toBe("corner-up");
      win.dispatchEvent(new Event(lost));
      expect("cursorHeld" in page.documentElement.dataset).toBe(false);
    }
  });
});
