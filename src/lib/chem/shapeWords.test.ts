import { describe, expect, it } from "vitest";
import { acsWorldOptions } from "./acs";
import type { LayoutOptions } from "./layout2d";
import { chargeSaid, shapeExtent, shapeWord, shapeWordBox } from "./shapeWords";
import type { ShapeGeometry } from "./shapes";

const opts: LayoutOptions = acsWorldOptions([], [], { units: "world" });
const box: ShapeGeometry = { kind: "brackets", x0: 0, y0: 0, x1: 8, y1: 5 };

describe("what stands at the upper right of brackets", () => {
  it("says a charge as it is typed either way round, with a hyphen or a minus sign, and after a double dagger", () => {
    const said: [string, number | null][] = [["2+", 2], ["+", 1], ["-", -1], ["\u2212", -1], ["3-", -3], ["+2", 2], ["-2", -2], [" 2+ ", 2], ["\u2021-", -1], ["\u20212+", 2], ["\u2021", null], ["TS1", null], ["2", null], ["n", null], ["a+", null], ["", null]];
    for (const [word, charge] of said) expect([word, chargeSaid(word)]).toEqual([word, charge]);
  });

  it("is set outside the upper corner: a charge as small as an atom's, a double dagger and words as large as the labels", () => {
    const [charge, dagger, word] = ["2+", "\u2021", "TS1"].map((w) => shapeWord({ ...box, word: w }, opts)!);
    expect(charge.fontPx).toBeLessThan(opts.fontPx);
    expect([dagger.fontPx, word.fontPx]).toEqual([opts.fontPx, opts.fontPx]);
    for (const t of [charge, dagger, word]) expect(shapeWordBox(t, opts).x0).toBeGreaterThan(box.x1);
  });

  it("writes a minus sign for a hyphen", () => {
    expect((shapeWord({ ...box, word: "-" }, opts)!.runs ?? []).map((r) => r.text).join("")).toBe("\u2212");
  });

  it("is written at brackets alone, in their colour, and not where there is none", () => {
    expect(shapeWord({ ...box, kind: "rect", word: "2+" }, opts)).toBeNull();
    expect(shapeWord({ ...box, word: "  " }, opts)).toBeNull();
    expect(shapeWord({ ...box, word: "2+", stroke: "#cc0000" }, opts)!.color).toBe("#cc0000");
  });

  it("is counted in how far the brackets reach on the page", () => {
    const bare = shapeExtent(box, opts);
    const worded = shapeExtent({ ...box, word: "\u2021" }, opts);
    expect(worded.x1).toBeGreaterThan(bare.x1 + 0.2);
    expect([worded.x0, worded.y0]).toEqual([bare.x0, bare.y0]);
  });
});
