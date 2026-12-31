import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DROP, DURATION, EASE, EASE_LEAVE, FADE, LEAVE, RISE, eased } from "./motion";

describe("eased: a cubic Bézier easing curve, as CSS's cubic-bezier()", () => {
  it("runs from naught to one, on its way all the time, and as CSS has EASE and EASE_LEAVE at their middles", () => {
    for (const curve of [EASE, EASE_LEAVE]) {
      expect([eased(curve, 0), eased(curve, 1)]).toEqual([0, 1]);
      const ys = Array.from({ length: 11 }, (_, k) => eased(curve, k / 10));
      expect(ys.every((y, k) => k === 0 || y >= ys[k - 1])).toBe(true);
    }
    // (quick out of the start: past three quarters at half its time; the leaving one even, a half at half)
    expect(eased(EASE, 0.5)).toBeGreaterThan(0.75);
    expect(eased(EASE_LEAVE, 0.5)).toBeCloseTo(0.5, 3);
  });
});

describe("what comes into view by a fade of its own", () => {
  const css = readFileSync(new URL("../../App.css", import.meta.url), "utf8");
  const animationOf = (name: string) => new RegExp(`\\.${name}[^{}]*\\{\\s*animation: ([^;]*);`).exec(css)?.[1];

  it("comes evenly in the base time in CSS and in motion's components alike, and goes by the leaving curve", () => {
    expect(animationOf("meno-fade-in")).toBe(`meno-fade-in ${DURATION.base * 1000}ms linear both`);
    expect(animationOf("meno-drop-mark")).toBe(`meno-fade-in ${DURATION.base * 1000}ms linear 220ms both`);
    expect(animationOf("meno-fade-out")).toBe(`meno-fade-out ${DURATION.quick * 1000}ms var(--ease-meno-leave) both`);
    expect(FADE.transition).toEqual({ duration: DURATION.base, ease: "linear" });
    expect(RISE.transition.opacity).toEqual({ duration: DURATION.base, ease: "linear" });
    expect(DROP.transition.opacity).toEqual({ duration: DURATION.base, ease: "linear" });
    expect([FADE, RISE, DROP].map((f) => f.exit.transition)).toEqual([LEAVE, LEAVE, LEAVE]);
  });

  it("rises, or drops, by Meno's curve, as any move", () => {
    for (const f of [RISE, DROP]) expect(f.transition).toMatchObject({ duration: DURATION.base, ease: EASE });
  });
});

describe("what only fades", () => {
  it("does so evenly wherever it is: none on the curve of what moves, a third of its way in its first frame", () => {
    const ui = fileURLToPath(new URL("../", import.meta.url));
    const files = readdirSync(ui, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx") && !/\.test\.tsx$/.test(f));
    expect(files.length).toBeGreaterThan(100);
    const found = files.flatMap((f) => {
      const text = readFileSync(ui + f, "utf8");
      return [...text.matchAll(/<motion\.\w+[^>]*?initial=\{\{ opacity: 0 \}\}[\s\S]*?>/g)].filter((m) => /ease: EASE\b/.test(m[0])).map(() => f.split("\\").join("/"));
    });
    expect(found).toEqual([]);
  });

  it("has its time and its curve from here: none writes a number of its own, and none names a time and no curve", () => {
    const ui = fileURLToPath(new URL("../", import.meta.url));
    const files = readdirSync(ui, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx") && !/\.test\.tsx$/.test(f));
    const found = files.flatMap((f) => {
      const text = readFileSync(ui + f, "utf8");
      return [...text.matchAll(/<motion\.\w+[^>]*?initial=\{\{ opacity: 0[^}]*\}\}[\s\S]*?>/g)].filter((m) => /duration: [\d.]/.test(m[0]) || /transition=\{\{ duration: [\w.]+ \}\}/.test(m[0])).map(() => f.split("\\").join("/"));
    });
    expect(found).toEqual([]);
  });
});
