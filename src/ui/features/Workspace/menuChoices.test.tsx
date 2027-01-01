import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import MenuChoice, { ChoiceOptions, ChoicesOpen, type ChoiceSet } from "./MenuChoice";
import { shortcutLabel } from "../../../lib/doc/shortcuts";
import { alignChoice, arrowChoices, bracketFormChoice, bracketWordChoice, columnChoice, crossingChoice, cycleGapChoice, labelSideChoice, labelWeightChoice, linkChoices, lineUpChoice, magnifyChoice, numberKindChoice, orbitalChoices, paperChoice, pushSourceChoice, shapeLineChoice, slideShapeChoice, stepChoice, toldApartChoice, wordsFontChoices } from "./menuChoices";
import { MagnificationChoices } from "./components/MagnifiedMark";
import { SystemTypefaces, TypefaceRow } from "../TextEditor/TextMenuHost";
import { typefaceChoice } from "../TextEditor/textMenu";

// Each set of choices in a right-click menu, one row (docs/EDITOR-2D.md, *What a right-click gives*): the row says what the
// thing has now, the one on among its choices is that, and a choice picked sets that and nothing else.

const none = () => {};

/** What the set says, which choice is on, and the choices' names. */
const read = (set: ChoiceSet) => ({ now: set.now, on: set.options.filter((o) => o.on).map((o) => o.name), names: set.options.map((o) => o.name) });

/** Each spy of `spies` called so far, by name, with what. */
const calls = (spies: Record<string, ReturnType<typeof vi.fn>>) => Object.fromEntries(Object.entries(spies).filter(([, f]) => f.mock.calls.length).map(([k, f]) => [k, f.mock.calls]));

/** The set's choice named `name` picked. */
const pick = (set: ChoiceSet, name: string) => set.options.find((o) => o.name === name)!.pick();

describe("a step added for what is selected", () => {
  it("is one of what a talk can do, none of them on, each pressed making one of that", () => {
    const made = vi.fn();
    const set = stepChoice(made);
    expect([set.name, read(set)]).toEqual(["Add a step", { now: "", on: [], names: ["Fade in", "Fade out"] }]);
    pick(set, "Fade out");
    expect(calls({ made })).toEqual({ made: [["out"]] });
  });

  it("is, too, becoming something else, where what is selected can", () => {
    const morph = vi.fn();
    const set = stepChoice(vi.fn(), morph);
    expect(read(set).names).toEqual(["Fade in", "Fade out", "Morph into…"]);
    pick(set, "Morph into…");
    expect(morph).toHaveBeenCalledTimes(1);
  });
});

describe("a reaction arrow's choices", () => {
  const spies = () => ({ setKind: vi.fn(), setHeads: vi.fn(), setFull: vi.fn(), setLonger: vi.fn(), setWeight: vi.fn() });

  it("say its kind, heads and line as they are, and each choice sets that alone", () => {
    const s = spies();
    const [kind, heads, line] = arrowChoices({ kind: null, heads: 2, full: false, longer: "even", weight: "thin", ...s });
    expect([read(kind), read(heads), read(line)]).toEqual([
      { now: "Reaction arrow", on: ["Reaction arrow"], names: ["Reaction arrow", "Equilibrium", "Retrosynthetic", "No reaction", "Dipole"] },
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

  it("are half or full heads on an equilibrium, setting that alone; none on a retrosynthetic or a dipole arrow", () => {
    const s = spies();
    const [, heads] = arrowChoices({ kind: "equilibrium", heads: 1, full: false, longer: "even", weight: "regular", ...s });
    expect(read(heads)).toEqual({ now: "Half", on: ["Half"], names: ["Half", "Full"] });
    pick(heads, "Full");
    expect(calls(s)).toEqual({ setFull: [[true]] });
    for (const kind of ["retrosynthetic", "dipole"] as const) expect(arrowChoices({ kind, heads: 1, full: false, longer: "even", weight: "regular", ...s }).map((c) => c.name)).toEqual(["Kind", "Line"]);
  });

  it("are which line of an equilibrium is the longer, setting that alone; none on any other arrow", () => {
    const s = spies();
    const sets = (kind: "equilibrium" | "retrosynthetic" | "noReaction" | "dipole" | null, longer: "even" | "forward" | "backward") => arrowChoices({ kind, heads: 1, full: false, longer, weight: "regular", ...s });
    const names = ["Even", "Forward longer", "Backward longer"];
    expect(sets("equilibrium", "even").map((c) => c.name)).toEqual(["Kind", "Heads", "Lengths", "Line"]);
    expect(read(sets("equilibrium", "even")[2])).toEqual({ now: "Even", on: ["Even"], names });
    expect(read(sets("equilibrium", "forward")[2])).toEqual({ now: "Forward longer", on: ["Forward longer"], names });
    expect(read(sets("equilibrium", "backward")[2])).toEqual({ now: "Backward longer", on: ["Backward longer"], names });
    for (const name of names) pick(sets("equilibrium", "even")[2], name);
    expect(calls(s)).toEqual({ setLonger: [["even"], ["forward"], ["backward"]] });
    for (const kind of [null, "retrosynthetic", "noReaction", "dipole"] as const) expect(sets(kind, "forward").map((c) => c.name)).not.toContain("Lengths");
  });

  it("pick the dipole arrow as any other kind", () => {
    const s = spies();
    pick(arrowChoices({ kind: null, heads: 1, full: false, longer: "even", weight: "regular", ...s })[0], "Dipole");
    expect(calls(s)).toEqual({ setKind: [["dipole"]] });
  });
});

describe("an orbital's choices", () => {
  it("say which it is and its size, each choice setting that alone; a bond's are the bond's two", () => {
    const s = { setForm: vi.fn(), setSize: vi.fn() };
    const [form, size] = orbitalChoices({ form: "sp3", onBond: false, size: 1, ...s });
    expect([read(form), read(size)]).toEqual([
      { now: "sp\u00b3", on: ["sp\u00b3"], names: ["s", "p", "sp", "sp\u00b2", "sp\u00b3"] },
      { now: "Regular", on: ["Regular"], names: ["Small", "Regular", "Large"] },
    ]);
    pick(form, "p");
    expect(calls(s)).toEqual({ setForm: [["p"]] });
    s.setForm.mockClear();
    pick(size, "Small");
    expect(calls(s)).toEqual({ setSize: [[0.65]] });
    expect(read(orbitalChoices({ form: "pi", onBond: true, size: 1, ...s })[0])).toEqual({ now: "\u03c0", on: ["\u03c0"], names: ["\u03c3", "\u03c0"] });
  });

  it("say a size drawn by hand as it is, and nothing where several differ", () => {
    const s = { setForm: vi.fn(), setSize: vi.fn() };
    expect(orbitalChoices({ form: null, onBond: false, size: 1.2, ...s }).map((c) => c.now)).toEqual(["", "120 %"]);
    expect(orbitalChoices({ form: "p", onBond: false, size: null, ...s }).map((c) => c.now)).toEqual(["p", ""]);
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

  it("what superposed structures are told apart by: their colours, or paleness", () => {
    const onPale = vi.fn();
    const told = toldApartChoice({ pale: false, onPale });
    expect(read(told)).toEqual({ now: "Colour", on: ["Colour"], names: ["Colour", "Paleness"] });
    pick(told, "Paleness");
    expect(onPale.mock.calls).toEqual([[true]]);
    expect(read(toldApartChoice({ pale: true, onPale })).now).toBe("Paleness");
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

  it("labels regular or bold - Mixed where they are not alike", () => {
    const set = vi.fn();
    const labels = labelWeightChoice({ bold: false, names: ["Regular", "Bold"], set });
    // (the key that does the same, at the end of its row)
    expect(labels.options.map((o) => o.keys)).toEqual([undefined, shortcutLabel("B")]);
    expect(renderToString(<ChoiceOptions options={labels.options} shut={() => {}} />)).toContain(`${shortcutLabel("B")}</kbd>`);
    expect(read(labels)).toEqual({ now: "Regular", on: ["Regular"], names: ["Regular", "Bold"] });
    pick(labels, "Bold");
    expect(read(labelWeightChoice({ bold: true, names: ["Regular", "Bold"], set }))).toMatchObject({ now: "Bold", on: ["Bold"] });
    const mixed = labelWeightChoice({ bold: null, names: ["Regular", "Bold"], set });
    expect(read(mixed)).toMatchObject({ now: "Mixed", on: [] });
    pick(mixed, "Regular");
    expect(set.mock.calls).toEqual([[true], [false]]);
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

describe("a slide's shape", () => {
  it("is the one it has, and the other picked changes it", () => {
    const onShape = vi.fn();
    expect(read(slideShapeChoice({ standard: false, onShape }))).toEqual({ now: "16:9", on: ["16:9"], names: ["16:9", "4:3"] });
    const standard = slideShapeChoice({ standard: true, onShape });
    expect(read(standard)).toEqual({ now: "4:3", on: ["4:3"], names: ["16:9", "4:3"] });
    pick(standard, "16:9");
    expect(onShape.mock.calls).toEqual([[]]);
  });
});

describe("a print frame's paper", () => {
  it("has a journal's column beside its paper: 84 and 178 mm, and the width typed that it has; the one it is not says nothing", () => {
    const picked: unknown[] = [];
    const onPaper = (p: unknown) => picked.push(p);
    const on = (width: number) => columnChoice({ paper: { width }, onPaper });
    expect([on(84).name, on(84).now, on(84).options.map((o) => [o.name, o.on])]).toEqual(["Column", "84 mm", [["84 mm", true], ["178 mm", false]]]);
    expect(on(114.3).options.map((o) => [o.name, o.on])).toEqual([["84 mm", false], ["178 mm", false], ["114.3 mm", true]]);
    expect(paperChoice({ paper: { width: 84 }, onPaper }).now).toBe("");
    const a4 = columnChoice({ paper: { size: "a4" }, onPaper });
    expect([a4.now, a4.options.some((o) => o.on)]).toEqual(["", false]);
    a4.options[1].pick();
    expect(picked).toEqual([{ width: 178 }]);
  });

  it("is one row saying the paper it has and the way it lies, the four easing open under it; one picked gives that paper alone", () => {
    const onPaper = vi.fn();
    const set = paperChoice({ paper: { size: "letter", landscape: true }, onPaper });
    expect(read(set)).toEqual({ now: "Letter landscape", on: ["Letter landscape"], names: ["A4 portrait", "A4 landscape", "Letter portrait", "Letter landscape"] });
    expect(set.name).toBe("Paper");
    pick(set, "A4 portrait");
    expect(onPaper.mock.calls).toEqual([[{ size: "a4" }]]);
  });
});

describe("the magnification mark's choices", () => {
  /** The choices shown, the one on in the accent colour. */
  const shown = (html: string) => [...html.matchAll(/role="menuitemradio" aria-checked="(true|false)" class="([^"]*)"><span[^>]*>([^<]+)<\/span>/g)].map((m) => ({ name: m[3], on: m[1] === "true", accent: m[2].includes("text-accel-base") }));

  it("shut until the mark is pressed; open, eased in under it, the one shown now in the accent colour - 100 % among them", () => {
    expect(renderToString(<MagnificationChoices k={1.5} open={false} shut={none} onSet={none} />)).toBe("");
    const html = renderToString(<MagnificationChoices k={1.5} open shut={none} onSet={none} />);
    expect(html).toMatch(/role="group" aria-label="Magnification"/);
    expect(shown(html).map((c) => c.name)).toEqual(["50 %", "75 %", "100 %", "125 %", "150 %", "200 %", "300 %"]);
    expect(shown(html).filter((c) => c.on)).toEqual([{ name: "150 %", on: true, accent: true }]);
    expect(shown(html).filter((c) => c.accent)).toHaveLength(1);
    expect(html).not.toContain("Back to");
  });
});

describe("the Typeface row of the text menu", () => {
  it("says the typeface the words have - Mixed where more than one - each suggested one in itself, a pick setting it alone", () => {
    const onPick = vi.fn();
    const set = typefaceChoice("Arial", ["IBM Plex Sans", "Arial", "Arial"], onPick);
    expect(read(set)).toEqual({ now: "Arial", on: ["Arial"], names: ["IBM Plex Sans", "Arial"] });
    expect(set.options.map((o) => o.face)).toEqual(["IBM Plex Sans", "Arial"]);
    pick(set, "IBM Plex Sans");
    expect(onPick.mock.calls).toEqual([["IBM Plex Sans"]]);
    expect(read(typefaceChoice(null, ["Arial"], none))).toEqual({ now: "Mixed", on: [], names: ["Arial"] });
  });

  it("is one row, shut as the menu opens; open, the suggested ones eased in under it, then this computer's - never a list to its side", () => {
    const face = { now: () => "Arial", suggested: ["IBM Plex Sans", "Arial"], set: none };
    const shut = renderToString(<TypefaceRow face={face} system={["Georgia"]} onPick={none} />);
    expect(shut).toMatch(/aria-expanded="false" aria-label="Typeface: Arial" data-choice="Typeface"/);
    expect(shut).not.toContain('role="menuitemradio"');
    const open = renderToString(
      <ChoicesOpen value={{ open: "Typeface", setOpen: none }}>
        <TypefaceRow face={face} system={["Georgia", "arial"]} onPick={none} />
      </ChoicesOpen>,
    );
    const names = [...open.matchAll(/role="menuitemradio" aria-checked="(true|false)"[^>]*><span[^>]*>([^<]+)<\/span>/g)].map((m) => `${m[2]}${m[1] === "true" ? " (on)" : ""}`);
    expect(names).toEqual(["IBM Plex Sans", "Arial (on)", "Georgia"]);
    expect(open).toMatch(/role="group" aria-label="On this computer"/);
    // (outside the app, no typefaces of this computer: no heading for them)
    const alone = renderToString(
      <ChoicesOpen value={{ open: "Typeface", setOpen: none }}>
        <TypefaceRow face={face} system={[]} onPick={none} />
      </ChoicesOpen>,
    );
    expect(alone).not.toContain("On this computer");
  });

  it("lays out only the typefaces of this computer in view, however many there are, each in itself - the rest scrolled to", () => {
    const families = Array.from({ length: 400 }, (_, k) => `Face ${k}`);
    const html = renderToString(<SystemTypefaces families={families} now="Face 1" onPick={none} />);
    const shown = [...html.matchAll(/role="menuitemradio" aria-checked="(true|false)"[^>]*><span[^>]*font-family:&#x27;([^&]+)&#x27;[^>]*>([^<]+)<\/span>/g)].map((m) => ({ face: m[2], name: m[3], on: m[1] === "true" }));
    expect(shown.length).toBeGreaterThanOrEqual(6);
    expect(shown.length).toBeLessThanOrEqual(10);
    expect(shown.map((f) => f.name)).toEqual(families.slice(0, shown.length));
    expect(shown.every((f) => f.face === f.name)).toBe(true);
    expect(shown.filter((f) => f.on).map((f) => f.name)).toEqual(["Face 1"]);
    // (the list as tall as all of them, to scroll through; six seen at once)
    expect(html).toContain("height:12800px");
    expect(html).toContain("max-height:192px");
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
    const shown = [...html.matchAll(/role="menuitemradio" aria-checked="(true|false)" class="([^"]*)"><span[^>]*>([^<]+)<\/span>/g)].map((m) => ({ name: m[3], on: m[1] === "true", accent: m[2].includes("text-accel-base") }));
    expect(shown).toEqual([
      { name: "Thin", on: false, accent: false },
      { name: "Regular", on: true, accent: true },
      { name: "Thick", on: false, accent: false },
    ]);
    expect(html).not.toContain('aria-label="Chosen"');
    // (as wide as the menu, never widening it as it opens: a long choice cut short)
    expect(html).toMatch(/role="group" aria-label="Line" class="[^"]*\bw-0 min-w-full\b/);
    expect(html).toMatch(/role="menuitemradio" aria-checked="false" class="[^"]*"><span class="min-w-0 truncate">Thin<\/span>/);
  });
});

describe("what is selected lined up with each other", () => {
  const ways = (...on: string[]) => (["left", "centre", "right", "top", "middle", "bottom", "across", "down"] as const).map((way) => ({ way, on: on.includes(way) }));

  it("has each way by its edges, middles or gaps, and says what holds now, its gaps too - or nothing", () => {
    const set = vi.fn();
    expect(read(lineUpChoice({ ways: ways(), set }))).toEqual({
      now: "",
      on: [],
      names: ["Left edges", "Centres", "Right edges", "Top edges", "Middles", "Bottom edges", "Equal gaps across", "Equal gaps down"],
    });
    expect(read(lineUpChoice({ ways: ways("middle"), set }))).toMatchObject({ now: "Middles", on: ["Middles"] });
    expect(read(lineUpChoice({ ways: ways("middle", "across"), set }))).toMatchObject({ now: "Middles, equal gaps", on: ["Middles", "Equal gaps across"] });
    expect(lineUpChoice({ ways: ways("down"), set }).now).toBe("Equal gaps down");
    // (of one size and in line: every edge and the middles hold, the first is said)
    expect(lineUpChoice({ ways: ways("top", "middle", "bottom"), set }).now).toBe("Top edges");
    pick(lineUpChoice({ ways: ways(), set }), "Equal gaps across");
    expect(set.mock.calls).toEqual([["across"]]);
  });

  it("is a row that says its name alone where nothing holds", () => {
    const row = (...on: string[]) => renderToString(<MenuChoice set={lineUpChoice({ ways: ways(...on), set: none })} />);
    expect(row()).toContain('aria-label="Line up"');
    expect(row("left")).toContain('aria-label="Line up: Left edges"');
  });
});

describe("brackets' choices", () => {
  it("are square or round, setting that alone", () => {
    const onRound = vi.fn();
    const set = bracketFormChoice({ round: false, onRound });
    expect(read(set)).toEqual({ now: "Square", on: ["Square"], names: ["Square", "Round"] });
    pick(set, "Round");
    expect(onRound.mock.calls).toEqual([[true]]);
  });

  it("at the corner are a double dagger, nothing, and another word written; the charge of what is inside first, where it has one", () => {
    const s = { set: vi.fn(), onWrite: vi.fn() };
    expect(read(bracketWordChoice({ word: null, own: "", ...s }))).toEqual({ now: "Nothing", on: ["Nothing"], names: ["\u2021", "Nothing", "Write\u2026"] });
    const charged = bracketWordChoice({ word: null, own: "2+", ...s });
    expect(read(charged)).toEqual({ now: "2+", on: ["2+"], names: ["2+", "\u2021", "Nothing", "Write\u2026"] });
    // (nothing at the corner, said so, where a charge would come by itself; the charge again as it comes)
    pick(charged, "Nothing");
    pick(charged, "2+");
    pick(charged, "\u2021");
    expect(s.set.mock.calls).toEqual([[""], [null], ["\u2021"]]);
    pick(charged, "Write\u2026");
    expect(s.onWrite).toHaveBeenCalledTimes(1);
  });

  it("list the word written there, on", () => {
    const set = bracketWordChoice({ word: "TS1", own: "", set: none, onWrite: none });
    expect(read(set)).toEqual({ now: "TS1", on: ["TS1"], names: ["\u2021", "Nothing", "TS1", "Write\u2026"] });
  });
});
