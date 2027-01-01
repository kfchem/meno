import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EASE, EASE_LEAVE, eased } from "./motion";

// What is chosen goes over evenly, by one rule of App.css, for whatever says to a reader that it is (docs/LOOK.md, *Motion*).

const css = readFileSync("src/App.css", "utf8");
/** The rules of App.css that give a curve to what is chosen: their selector, and the curve. */
const rules = [...css.matchAll(/^((?::is\([^{}]*?)) \{\s*transition-timing-function: var\((--[\w-]+)\);\s*\}/gm)].map((m) => [m[1].replace(/\s+/g, " "), m[2]]);
/** The largest share of the whole way in one frame of sixty a second, over 150 ms. */
const largest = (curve: typeof EASE) => Math.max(...Array.from({ length: 9 }, (_, i) => eased(curve, (i + 1) / 9) - eased(curve, i / 9)));

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? sources(join(dir, f.name)) : /\.tsx$/.test(f.name) && !/\.(test|fixture)\./.test(f.name) ? [join(dir, f.name)] : []));

describe("what is chosen", () => {
  it("goes on the even curve, no quarter of it in one frame, its marks with it; under the pointer or pressed on Meno's", () => {
    expect(rules).toHaveLength(2);
    const [chosen, hand] = rules;
    expect(chosen[1]).toBe("--ease-meno-leave");
    for (const said of ["[aria-checked]", "[aria-pressed]", "[aria-selected]", "[data-chosen]", '[role="switch"]', "circle"]) expect(chosen[0]).toContain(said);
    expect(hand).toEqual([expect.stringContaining(":hover"), "--ease-meno"]);
    expect(largest(EASE_LEAVE)).toBeLessThan(0.25);
    expect(largest(EASE)).toBeGreaterThan(0.4);
  });

  it("says that it is wherever a colour or a row is drawn as chosen", () => {
    const silent: string[] = [];
    for (const file of sources("src/ui")) {
      // (each element by its own opening: from its `<` to the next)
      for (const tag of readFileSync(file, "utf8").split(/\n\s*(?=<[a-z])/)) {
        if (/^<(button|label|div|li)\b/.test(tag) && /ring-2 ring-offset-1 ring-gh-gray|\$\{ring\(/.test(tag) && !/aria-(pressed|checked|selected)=|data-chosen=/.test(tag)) silent.push(`${file}: ${tag.slice(0, 60)}`);
      }
    }
    expect(silent).toEqual([]);
  });
});
