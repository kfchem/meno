import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import MenuChoice, { ChoicesOpen, type ChoiceSet } from "./MenuChoice";
import { alignChoice, arrowChoices, crossingChoice, cycleGapChoice, labelSideChoice, linkChoices, magnifyChoice, numberKindChoice, pushSourceChoice, shapeLineChoice, wordsFontChoices } from "./menuChoices";

// Each set of choices in a right-click menu, one row (docs/EDITOR-2D.md, *What a right-click gives*): the row says what the
// thing has now, the one on among its choices is that, and a choice picked sets that and nothing else.

const none = () => {};

/** What the set says, which choice is on, and the choices' names. */
const read = (set: ChoiceSet) => ({ now: set.now, on: set.options.filter((o) => o.on).map((o) => o.name), names: set.options.map((o) => o.name) });

/** Each spy of `spies` called so far, by name, with what. */
const calls = (spies: Record<string, ReturnType<typeof vi.fn>>) => Object.fromEntries(Object.entries(spies).filter(([, f]) => f.mock.calls.length).map(([k, f]) => [k, f.mock.calls]));

/** The set's choice named `name` picked. */
const pick = (set: ChoiceSet, name: string) => set.options.find((o) => o.name === name)!.pick();

describe("a reaction arrow's choices", () => {
  const spies = () => ({ setKind: vi.fn(), setHeads: vi.fn(), setFull: vi.fn(), setWeight: vi.fn() });

  it("say its kind, heads and line as they are, and each choice sets that alone", () => {
    const s = spies();
    const [kind, heads, line] = arrowChoices({ kind: null, heads: 2, full: false, weight: "thin", ...s });
    expect([read(kind), read(heads), read(line)]).toEqual([
      { now: "Reaction arrow", on: ["Reaction arrow"], names: ["Reaction arrow", "Equilibrium", "Retrosynthetic", "No reaction"] },
      { now: "At both ends", on: ["At both ends"], names: ["At the end", "At both ends"] },
      { now: "Thin", on: ["Thin"], names: ["Thin", "Regular", "Thick"] },
    ]);
    pick(kind, "No reaction");
    expect(calls(s)).toEqual({ setKind: [["noReaction"]] });
    s.setKind.mockClear();
    pick(heads, "At the end");
    expect(calls(s)).toEqual({ setHeads: [[1]] });
    s.setHeads.mockClear();
    pick(line, "Thick");
    expect(calls(s)).toEqual({ setWeight: [["thick"]] });
  });

  it("are half or full heads on an equilibrium, setting that alone; none on a retrosynthetic arrow", () => {
    const s = spies();
    const [, heads] = arrowChoices({ kind: "equilibrium", heads: 1, full: false, weight: "regular", ...s });
    expect(read(heads)).toEqual({ now: "Half", on: ["Half"], names: ["Half", "Full"] });
    pick(heads, "Full");
    expect(calls(s)).toEqual({ setFull: [[true]] });
    expect(arrowChoices({ kind: "retrosynthetic", heads: 1, full: false, weight: "regular", ...s }).map((c) => c.name)).toEqual(["Kind", "Line"]);
  });
});

describe("an arrow between atoms' choices", () => {
  it("say where its heads are and how they are drawn, each choice setting that alone", () => {
    const s = { setHeads: vi.fn(), setFilled: vi.fn() };
    const [heads, head] = linkChoices({ heads: [false, true], filled: false, ...s });
    expect([read(heads), read(head)]).toEqual([
      { now: "At the second end", on: ["At the second end"], names: ["At both ends", "At the first end", "At the second end", "None"] },
      { now: "Open", on: ["Open"], names: ["Open", "Filled"] },
    ]);
    pick(heads, "None");
    expect(calls(s)).toEqual({ setHeads: [[[false, false]]] });
    s.setHeads.mockClear();
    pick(head, "Filled");
    expect(calls(s)).toEqual({ setFilled: [[true]] });
  });
});

describe("one-row sets of the other menus", () => {
  it("an electron-pushing arrow's start: the charge or a lone pair", () => {
    const set = vi.fn();
    const from = pushSourceChoice({ fromPair: false, set });
    expect(read(from)).toEqual({ now: "The charge", on: ["The charge"], names: ["The charge", "A lone pair"] });
    pick(from, "A lone pair");
    expect(set.mock.calls).toEqual([[true]]);
  });

  it("words' alignment", () => {
    const set = vi.fn();
    const align = alignChoice({ now: "justify", set });
    expect(read(align)).toEqual({ now: "Justify", on: ["Justify"], names: ["Left", "Centre", "Right", "Justify"] });
    pick(align, "Centre");
    expect(set.mock.calls).toEqual([["center"]]);
  });

  it("a shape's line: as the bonds, or a width of its own", () => {
    const onWidth = vi.fn();
    expect(read(shapeLineChoice({ width: null, onWidth }))).toEqual({ now: "As bonds", on: ["As bonds"], names: ["As bonds", "1 pt", "2 pt"] });
    const line = shapeLineChoice({ width: 1, onWidth });
    expect(read(line)).toMatchObject({ now: "1 pt", on: ["1 pt"] });
    pick(line, "As bonds");
    expect(onWidth.mock.calls).toEqual([[null]]);
    // (a width set some other way: said as it is, none of the choices on)
    expect(read(shapeLineChoice({ width: 3, onWidth }))).toMatchObject({ now: "3 pt", on: [] });
  });

  it("a catalytic cycle's arrows' gap", () => {
    const setGap = vi.fn();
    const gap = cycleGapChoice({ gap: 0.25, setGap });
    expect(read(gap)).toEqual({ now: "Close", on: ["Close"], names: ["Close", "A little apart", "Apart", "Well apart"] });
    pick(gap, "Well apart");
    expect(setGap.mock.calls).toEqual([[1]]);
  });

  it("how large a thing is shown: its true size among the choices", () => {
    const set = vi.fn();
    const k = magnifyChoice({ now: 1.5, set });
    expect(read(k)).toEqual({ now: "150 %", on: ["150 %"], names: ["50 %", "75 %", "100 %", "125 %", "150 %", "200 %", "300 %"] });
    pick(k, "100 %");
    expect(set.mock.calls).toEqual([[1]]);
  });

  it("the side an atom's label runs to: Automatic, or one it can be drawn to", () => {
    const set = vi.fn();
    const side = labelSideChoice({ now: null, sides: ["left", "right"], set });
    expect(read(side)).toMatchObject({ now: "Automatic", on: ["Automatic"] });
    expect(side.options).toHaveLength(3);
    side.options[1].pick();
    expect(set.mock.calls).toEqual([["left"]]);
  });

  it("which of two crossing bonds is in front: no gap takes the one said away", () => {
    const s = { onFront: vi.fn(), onBehind: vi.fn() };
    const behind = crossingChoice({ front: false, behind: true, ...s });
    expect(read(behind)).toEqual({ now: "Behind", on: ["Behind"], names: ["In front", "Behind", "No gap"] });
    pick(behind, "No gap");
    expect(calls(s)).toEqual({ onBehind: [[]] });
    s.onBehind.mockClear();
    pick(behind, "In front");
    expect(calls(s)).toEqual({ onFront: [[]] });
    expect(read(crossingChoice({ front: false, behind: false, ...s }))).toMatchObject({ now: "No gap", on: ["No gap"] });
  });

  it("the kind of atom number shown on molecules in 3D", () => {
    const order = vi.fn();
    const map = vi.fn();
    const kinds = numberKindChoice([
      { name: "Atom order", checked: false, run: order },
      { name: "Atom map", checked: true, run: map },
    ]);
    expect(read(kinds)).toEqual({ now: "Atom map", on: ["Atom map"], names: ["Atom order", "Atom map"] });
    pick(kinds, "Atom order");
    expect([order.mock.calls.length, map.mock.calls.length]).toEqual([1, 0]);
  });
});

describe("words' size, line spacing and typeface", () => {
  it("say what the words have - a size typed among none of the choices said as it is - and each choice sets that alone", () => {
    const s = { onSize: vi.fn(), onLines: vi.fn(), onFont: vi.fn() };
    const [size, spacing, face] = wordsFontChoices({ pt: 11, lines: 1.5, family: null, drawing: "Arial", ...s });
    expect(read(size)).toEqual({ now: "11 pt", on: [], names: ["8 pt", "10 pt", "12 pt", "14 pt", "18 pt", "24 pt"] });
    expect(read(spacing)).toEqual({ now: "1.5", on: ["1.5"], names: ["1", "1.15", "1.5", "2"] });
    expect(read(face)).toMatchObject({ now: "Arial", on: ["Arial"] });
    expect(face.options[0].name).toBe("Arial");
    pick(size, "14 pt");
    expect(calls(s)).toEqual({ onSize: [[14]] });
    s.onSize.mockClear();
    // (single spacing: the words' own taken away)
    pick(spacing, "1");
    expect(calls(s)).toEqual({ onLines: [[null]] });
    s.onLines.mockClear();
    pick(face, face.options[1].name);
    expect(calls(s)).toEqual({ onFont: [[face.options[1].name]] });
    s.onFont.mockClear();
    // (the drawing's picked: the words follow it again)
    const own = wordsFontChoices({ pt: 10, lines: 1, family: face.options[1].name, drawing: "Arial", ...s })[2];
    pick(own, "Arial");
    expect(calls(s)).toEqual({ onFont: [[null]] });
  });
});

describe("a set of choices as one row", () => {
  const set: ChoiceSet = { name: "Line", now: "Regular", options: ["Thin", "Regular", "Thick"].map((name) => ({ name, on: name === "Regular", pick: none })) };

  it("is shut as the menu opens: its name and what the thing has now, no choices shown", () => {
    const html = renderToString(<MenuChoice set={set} />);
    expect(html).toMatch(/aria-expanded="false" aria-label="Line: Regular" data-choice="Line"/);
    expect(html).toContain("<span>Line</span>");
    expect(html).not.toContain('role="menuitemradio"');
  });

  it("open, shows each choice under it, the one on in the accent colour - never a tick", () => {
    const html = renderToString(
      <ChoicesOpen value={{ open: "Line", setOpen: none }}>
        <MenuChoice set={set} />
      </ChoicesOpen>,
    );
    expect(html).toMatch(/aria-expanded="true"/);
    const shown = [...html.matchAll(/role="menuitemradio" aria-checked="(true|false)" class="([^"]*)"><span>([^<]+)<\/span>/g)].map((m) => ({ name: m[3], on: m[1] === "true", accent: m[2].includes("text-accel-base") }));
    expect(shown).toEqual([
      { name: "Thin", on: false, accent: false },
      { name: "Regular", on: true, accent: true },
      { name: "Thick", on: false, accent: false },
    ]);
    expect(html).not.toContain('aria-label="Chosen"');
  });
});
