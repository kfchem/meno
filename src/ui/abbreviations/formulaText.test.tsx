// A label set in a line of the interface's own - Quick Add's rows, the list of abbreviations - as the page draws it: its charge of one in a
// circle where the style circles charges, of the size and at the height the drawing has it; a formula, a name and words with none.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { acsWorldOptions } from "../../lib/chem/acs";
import { buildTextLabels, labelSetOf, markCircle, placeLabel, type Atom } from "../../lib/chem/layout2d";
import { FormulaText, NamedText } from "./FormulaText";

const html = (text: string, circled?: boolean) => renderToStaticMarkup(<FormulaText text={text} circled={circled} />);
/** What it reads as, its marks left out. */
const words = (h: string) => h.replace(/<[^>]*>/g, "");

describe("a label in a line of the interface", () => {
  it("has its charge of one in a circle, a plus of two lines and a minus of one, and reads as before", () => {
    for (const [text, says, plus] of [["BF4-", "BF4\u2212", false], ["NMe3+", "NMe3+", true], ["CH(NH3+)CO2-", "CH(NH3+)CO2\u2212", false]] as const) {
      expect(html(text, true).match(/<circle/g), text).toHaveLength(text === "CH(NH3+)CO2-" ? 2 : 1);
      expect(/M0 -[\d.]+V/.test(html(text, true).split("<circle").pop()!), text).toBe(plus);
      expect(words(html(text, true)), text).toBe(says);
      // (the sign itself for who hears it, the drawn one not said twice)
      expect(html(text, true)).toContain('aria-hidden="true"');
    }
  });

  it("has none in a style without circles, for a charge of more than one, nor in words that ask for none", () => {
    for (const h of [html("BF4-", false), html("BF4-"), html("PO3(2-)", true), html("[SiF6]2-", true), html("CO2Me", true)]) expect(h).not.toContain("<circle");
    expect(words(html("BF4-"))).toBe("BF4\u2212");
  });

  it("is a molecular formula's: each count below the line, its charge at the end above it", () => {
    const runs = (text: string) => [...renderToStaticMarkup(<FormulaText text={text} counts />).matchAll(/<span([^>]*)>([^<]*)</g)].map(([, a, t]) => [t, /top:-/.test(a) ? "high" : /top:/.test(a) ? "low" : ""]);
    expect(runs("C2H3NaO2")).toEqual([["C", ""], ["2", "low"], ["H", ""], ["3", "low"], ["NaO", ""], ["2", "low"]]);
    expect(runs("C2O4-2")).toEqual([["C", ""], ["2", "low"], ["O", ""], ["4", "low"], ["2\u2212", "high"]]);
    expect([runs("Na+"), runs("")]).toEqual([[["Na", ""], ["+", "high"]], []]);
  });

  it("is set so in a list of structures too: its counts low, how many there are of it as it is, and the same words", () => {
    const said = (text: string) => {
      const h = renderToStaticMarkup(<NamedText text={text} />);
      return { words: words(h), low: [...h.matchAll(/top:[^-][^>]*>([^<]*)</g)].map((m) => m[1]), high: [...h.matchAll(/top:-[^>]*>([^<]*)</g)].map((m) => m[1]) };
    };
    expect(said("C4H8O2")).toEqual({ words: "C4H8O2", low: ["4", "8", "2"], high: [] });
    expect(said("2 HCl, C4H8O2 and O4S 2-")).toEqual({ words: "2 HCl, C4H8O2 and O4S2\u2212", low: ["4", "8", "2", "4"], high: ["2\u2212"] });
    expect(said("H4N+ and 5 structures")).toEqual({ words: "H4N+ and 5 structures", low: ["4"], high: ["+"] });
  });

  it("has the circle the drawing has: as large for its letters, and as high over their line", () => {
    const opts = acsWorldOptions([], [], { units: "world" });
    const [t] = buildTextLabels([{ id: 1, x: 0, y: 0, el: "BF4-" } as Atom], opts, []);
    const placed = placeLabel(t, 1, labelSetOf(opts));
    const { c, r } = markCircle(placed.find((run) => run.mark)!);
    const h = html("BF4-", true);
    const small = Number(/font-size:([\d.]+)em/.exec(h.slice(0, h.indexOf("<circle")).split("<span").pop()!)![1]);
    const rise = -Number(/top:(-[\d.]+)em/.exec(h)![1]) * small;
    const [, up] = /vertical-align:(-?[\d.]+)em/.exec(h)!;
    const tall = Number(/<svg[^>]* height="([\d.]+)em"/.exec(h)![1]);
    expect(Number(/<circle r="([\d.]+)"/.exec(h)![1]) * small).toBeCloseTo(r, 9);
    expect(rise + (Number(up) + tall / 2) * small).toBeCloseTo(c.y - placed[0].y, 6);
  });
});
