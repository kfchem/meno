import { describe, expect, it } from "vitest";
import { CHECK_OPTIONS } from "../workflow/checkOptions";
import { soughtOptions } from "../../../../lib/chem/conformersSought";
import { KINDS, madeName } from "../workflow/kinds";
import { compareNeeds, FLOOR_REFUSED, howOf, RANK_KEEP_NEEDED, rankNeeds, REACH_REFUSED, kindSaid } from "../workflow/kindSaid";
import { cardLines, listLines, SETTING_MOST, settingLines, settingWhole, WORDS_COL } from "./cardFace";
import { textWidth } from "./texts";
import type { Option } from "../../../../lib/options";

const DOT = " · ";
/** A step's setting on its card, as Workflow2D says it: what it does, and how - its options as they are. */
const settingOf = (name: string, how: string) => [name, how].filter(Boolean).join(DOT);
/** The parts a setting's line breaks between: its parts joined by dots, and inside each the items of a list it names. */
const pieces = (text: string) => text.split(DOT).flatMap((p) => p.split(", "));
/** Where `lines` break inside a piece of `text` (not after a dot or a list's comma): each such piece, and whether it is wider than a line by itself. */
function breaksInside(text: string, lines: string[]): { piece: string; wide: boolean }[] {
  expect(lines.join(" "), "the words are the setting's, nothing put in or left out").toBe(text);
  const out: { piece: string; wide: boolean }[] = [];
  let at = 0;
  for (let i = 0; i < lines.length - 1; i++) {
    at += lines[i].length;
    const between = lines[i].endsWith(" ·") || lines[i].endsWith(",") || lines[i + 1].startsWith("· ");
    if (!between) {
      const before = text.slice(0, at);
      const piece = pieces(text)[pieces(before).length - 1];
      out.push({ piece, wide: textWidth(`${piece},`, 11) > WORDS_COL });
    }
    at += 1;
  }
  return out;
}

type Value = string | number | boolean;
/** What an option can be besides its default: each other choice, a number a step on and at either end, a switch the other way, a word typed. */
function otherValues(o: Option): Value[] {
  const all: Value[] =
    o.type === "choice" ? o.choices.map((c) => c.value)
    : o.type === "number" ? [Number.isFinite(o.default) ? o.default + (o.step ?? 1) : 1, ...(o.min != null ? [o.min] : []), ...(o.max != null ? [o.max] : [])]
    : o.type === "switch" ? [!o.default]
    : o.type === "atoms" ? ["1 2 3"]
    : ["energy"];
  return all.filter((v) => v !== o.default);
}

describe("a step's setting on its card", () => {
  it("is whole in the case seen, Check structures as it is first added: its list broken between its items, none cut", () => {
    const text = settingOf("Check structures", howOf(CHECK_OPTIONS, undefined));
    expect(text).toBe("Check structures · Set aside: more than one part, too many bonds, H+, radicals");
    const lines = settingLines(text, WORDS_COL);
    expect(lines.some((l) => l.includes("…"))).toBe(false);
    expect(breaksInside(text, lines).filter((b) => !b.wide)).toEqual([]);
    expect(lines.some((l) => l.includes("too many bonds"))).toBe(true);
    for (const l of lines) expect(textWidth(l, 11)).toBeLessThanOrEqual(WORDS_COL + 1e-6);
  });

  it("says what is asked about once it is chosen, and before that nothing of it", () => {
    expect(settingOf("Check structures", howOf(CHECK_OPTIONS, { unsaid: "ask" }))).toBe("Check structures · Paired or not: Ask · Set aside: more than one part, too many bonds, H+, radicals");
    expect(settingOf("Check structures", howOf(CHECK_OPTIONS, { carrier: "ask" }))).toBe("Check structures · N-H not placed: Ask · Set aside: more than one part, too many bonds, H+, radicals");
  });

  it("is whole for every kind of step as it is first added, broken only between its parts where each fits a line", () => {
    for (const k of KINDS) {
      const text = settingOf(k.name, howOf(k.options ?? [], undefined, kindSaid(k.kind).how));
      const lines = settingLines(text, WORDS_COL);
      expect(lines.length, text).toBeLessThanOrEqual(SETTING_MOST);
      expect(lines.join(" "), text).toBe(text);
      expect(breaksInside(text, lines).filter((b) => !b.wide), text).toEqual([]);
    }
  });

  it("is whole for every kind of step with any one of its options changed, by itself or with the choice it waits for", () => {
    let walked = 0;
    for (const k of KINDS) {
      const options = [...(k.options ?? []), ...(k.own ?? [])];
      const chosen = (o: Option, v: Value): Record<string, Value> => ({ ...(o.type === "choice" ? o.choices.find((c) => c.value === v)?.sets : {}), [o.id]: v });
      for (const o of options) {
        const gate = options.find((g) => g.id === o.when?.id);
        for (const v of otherValues(o)) {
          for (const own of [chosen(o, v), ...(gate && !o.when!.in.includes(gate.default) ? [{ ...chosen(gate, o.when!.in[0]), ...chosen(o, v) }] : [])]) {
            const text = settingOf(k.name, howOf(options, own, kindSaid(k.kind).how));
            expect(settingLines(text, WORDS_COL).join(" "), `${k.kind}: ${JSON.stringify(own)}`).toBe(text);
            walked++;
          }
        }
      }
    }
    expect(walked).toBeGreaterThan(200);
  });

  it("is whole for Compare torsions matched on a property, by a name of two dozen ordinary letters, set to ask or not", () => {
    const k = KINDS.find((x) => x.kind === "compare-torsions")!;
    const options = [...(k.options ?? []), ...(k.own ?? [])];
    for (const property of ["Entry", "product", "reaction coordinate step", "Compound number (parent)"])
      for (const several of ["aside", "ask"]) {
        const text = settingOf(k.name, howOf(options, { reference: "property", property, several }, kindSaid(k.kind).how));
        expect(text).toContain(`matched on ${property}`);
        expect(text).toContain("Klyne");
        expect([property, settingLines(text, WORDS_COL).join(" ")]).toEqual([property, text]);
      }
  });

  it("says Render by its width and what is chosen: a look alone, not the parts it is made of, and a part that is not as the look has it", () => {
    const render = KINDS.find((k) => k.kind === "render")!.own!;
    const look = render.find((o) => o.id === "look")!;
    const crystal = look.type === "choice" ? look.choices.find((c) => c.value === "glass")!.sets! : {};
    const said = (own: Record<string, Value>) => howOf(render, own);
    expect(said({})).toBe("2400 px");
    expect(said({ shape: "1:1", shading: "toon" })).toBe("2400 px · Shape: Square · Shading: Toon");
    expect(said({ ...crystal, look: "glass" })).toBe("2400 px · Look: Crystal");
    expect(said({ ...crystal, look: "glass", molecules: "clay" })).toBe("2400 px · Look: Crystal · Molecules: Clay");
    // (its default is said, where the look has another)
    expect(said({ ...crystal, look: "glass", surfaces: "meno" })).toBe("2400 px · Look: Crystal · Surfaces: As the canvas draws them");
  });

  it("takes the card down a line for each line it takes", () => {
    const one = cardLines({ summary: "Optimise", state: { text: "Ready", tone: "quiet" } });
    const text = settingOf("Check structures", howOf(CHECK_OPTIONS, undefined));
    const more = cardLines({ summary: text, state: { text: "Ready", tone: "quiet" } });
    expect(more.summary).toEqual(settingLines(text, WORDS_COL));
    expect(more.words - one.words).toBe((more.summary.length - 1) * 16);
  });

  it("is cut only past its most lines, its last line ending in an ellipsis", () => {
    const long = settingOf("Note", Array.from({ length: 40 }, (_, i) => `word${i}`).join(" "));
    const lines = settingLines(long, WORDS_COL);
    expect(lines).toHaveLength(SETTING_MOST);
    expect(lines[SETTING_MOST - 1].endsWith("…")).toBe(true);
    // (the opened card: the same lines, the last of them and those past it whole)
    const whole = settingWhole(long, WORDS_COL);
    expect(whole.length).toBeGreaterThan(SETTING_MOST);
    expect(whole.slice(0, SETTING_MOST - 1)).toEqual(lines.slice(0, SETTING_MOST - 1));
    expect(whole.join(" ")).toBe(long);
  });
});

describe("a number that is not given yet", () => {
  // (a made-up step as a plugin's: its window has no value until the chemist gives one)
  const options = [
    { id: "count", label: "Most conformers", type: "number", default: 50 },
    { id: "window", label: "New conformers within", type: "number", default: Number.NaN, min: 0, unit: "kcal/mol" },
    { id: "field", label: "Force field", type: "choice", default: "a", choices: [{ value: "a", label: "A" }] },
  ] as const;
  it("says nothing on its card, the others said as they are", () => {
    expect(howOf(options, undefined)).toBe("50 \u00b7 Force field: A");
    expect(howOf(options, { window: "" })).toBe("50 \u00b7 Force field: A");
  });
  it("is said with its unit once it is given", () => {
    expect(howOf(options, { window: 5 })).toBe("50 \u00b7 5 kcal/mol \u00b7 Force field: A");
  });
});

describe("a number that is none, on any step's card", () => {
  it("is never said as NaN: each number of each kind of step emptied, its line and its result's name say none", () => {
    for (const k of KINDS) {
      // (Meno's options of the kind, those it gives any plugin's step of it, and a Conformers step's, its window the chemist's own)
      const options = [...(k.options ?? []), ...(k.own ?? []), ...(k.kind === "conformers" ? soughtOptions("needed", 10, {}) : [])];
      for (const o of options.filter((x) => x.type === "number")) {
        for (const v of [Number.NaN, "", Number.POSITIVE_INFINITY]) {
          const own = { [o.id]: v };
          const said = `${howOf(options, own, k.runs === "entries" ? kindSaid(k.kind).how : undefined)} | ${madeName(k.kind, options, own)}`;
          expect(said, `${k.kind}: ${o.id} given ${String(v)}`).not.toMatch(/NaN|Infinity|undefined/);
        }
      }
    }
  });

  it("says what the run would say of it instead, where the step runs only with one", () => {
    expect(rankNeeds({ property: "energy", keep: Number.NaN })).toBe(RANK_KEEP_NEEDED);
    expect(rankNeeds({ property: "energy", keep: 0 })).toBe(RANK_KEEP_NEEDED);
    expect(rankNeeds({ property: "energy", keep: 2 })).toBeUndefined();
    expect(compareNeeds({ reach: Number.NaN })).toBe(REACH_REFUSED);
    expect(compareNeeds({ reach: 1.25, floor: Number.NaN })).toBe(FLOOR_REFUSED);
    expect(compareNeeds({ reach: 1.25, floor: 0.4 })).toBeUndefined();
  });
});

describe("a list's lines", () => {
  it("break after a comma, an item wider than a line by itself among its own words", () => {
    expect(listLines("a, b, c", 11, 1000)).toEqual(["a, b, c"]);
    const lines = listLines("one item, another item, a third", 11, textWidth("another item,", 11));
    expect(lines).toEqual(["one item,", "another item,", "a third"]);
    const wide = listLines("a very long item indeed that runs on, short", 11, textWidth("a very long item", 11));
    expect(wide.join(" ")).toBe("a very long item indeed that runs on, short");
    expect(wide.length).toBeGreaterThan(2);
  });
});
