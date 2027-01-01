import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { DURATION } from "../../theme/motion";
import QuickAdd, { DrawAs, FoundRows, Under } from "./QuickAdd";
import { CALC_MOST, CALC_ROW, LIST_LEAST, LIST_MOST, listWidth, stepsMost } from "./quickAddLabel";
import { pastedAs } from "./quickAddPaste";
import { calcMadeWith, panelShows, toggledPanel, type QuickPanel } from "./quickAddPanel";
import { registerKinds } from "../../../lib/io/kinds";
import { MANIFESTS } from "../../../lib/plugins/known";
import { resolve } from "./chem/resolve";
import { fieldReadings } from "./quickAddSmiles";

// Vitest runs in Node, with no page to mount on: the server's renderer
// draws Quick Add, and what its rows hold is read off that.

const none = () => {};

/** Quick Add as it opens: the names in its first row, in order, and in the rows its groups open below it. */
function rows() {
  const html = renderToString(
    <QuickAdd x={10} y={10} within={{ width: 800, height: 600 }} steps={[]} onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={async () => {}} onStep={none} onClose={none} />,
  );
  const first = html.match(/<div role="toolbar" aria-label="Add"[^>]*><div class="flex items-center gap-0.5">(.*?)<div class="mx-1/)?.[1] ?? "";
  const group = (name: string) => html.match(new RegExp(`<div role="group" aria-label="${name}"[^>]*>(.*?)</div>`))?.[1] ?? "";
  const names = (s: string) => [...s.matchAll(/<button[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]);
  return { first: names(first), scheme: names(group("Scheme")), orbitals: names(group("Orbital")), marks: names(group("Marks on the page")), projections: names(group("Projections")) };
}

describe("Quick Add", () => {
  it("has in its first row what makes a structure and a scheme's words and arrow, then two groups - each opening a row of its own (layout A, 2026-10-29)", () => {
    const { first, scheme, orbitals, marks, projections } = rows();
    expect(first).toEqual(["Bond", "Chain", "SMILES", "Text", "Arrow", "Scheme", "Marks on the page", "Projections", "Conversation"]);
    // (Scheme: the "+", the electron-pushing arrow, the orbitals, the catalytic cycle, the slide, the print frame and the column beside it; one arrow on the page, the Arrow, in the first row)
    expect(scheme).toEqual(["Plus", "Electron-pushing arrow", "Arrow between atoms", "Orbital", "Table", "Catalytic cycle", "Slide", "Print frame", "Column print frame"]);
    // (Orbital, a row under Scheme's: an atom's orbitals, then a bond's)
    expect(orbitals).toEqual(["s orbital", "p orbital", "sp orbital", "sp\u00b2 orbital", "sp\u00b3 orbital", "\u03c3 orbital", "\u03c0 orbital"]);
    // (Marks on the page: the shapes - a rectangle, its corners rounded from its menu, an ellipse, a line and brackets - and the pen)
    expect(marks).toEqual(["Rectangle", "Ellipse", "Line", "Brackets", "Pen"]);
    // (Projections: the solids put down as a drawing is made of them - the chair first)
    expect(projections).toEqual(["Chair", "Haworth ring", "Newman projection"]);
  });

  it("its rules and its SMILES field span the row whole: each icon, the gaps between them, the divider", () => {
    const html = renderToString(
      <QuickAdd x={10} y={10} within={{ width: 800, height: 600 }} steps={[]} onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={async () => {}} onStep={none} onClose={none} />,
    );
    const first = html.match(/<div class="flex items-center gap-0.5">(.*?)<div class="mx-1/)?.[1] ?? "";
    // (36 px an icon, the Calculations one after the divider among them, and 2 the gap before each but the first; 8 + 1 px the divider)
    const icons = (first.match(/<button/g)?.length ?? 0) + 1;
    const row = icons * (36 + 2) + 9;
    expect(html).toMatch(new RegExp(`<form class="[^"]*border-t[^"]*" style="width:${row}px"`));
    expect(html).toMatch(new RegExp(`aria-label="Scheme" class="[^"]*border-t[^"]*" style="width:${row}px"`));
    expect(html).toMatch(new RegExp(`aria-label="Marks on the page" class="[^"]*border-t[^"]*" style="width:${row}px"`));
    expect(html).toMatch(new RegExp(`aria-label="Projections" class="[^"]*border-t[^"]*" style="width:${row}px"`));
  });
});

describe("Quick Add's groups", () => {
  const html = () =>
    renderToString(<QuickAdd x={10} y={10} within={{ width: 800, height: 600 }} steps={[]} onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={async () => {}} onStep={none} onClose={none} />);

  it("open one row at a time: a group pressed opens its own in place of another's, and pressed again shuts it", () => {
    expect(toggledPanel("none", "scheme")).toBe("scheme");
    expect(toggledPanel("scheme", "marks")).toBe("marks");
    expect(toggledPanel("marks", "marks")).toBe("none");
    expect(toggledPanel("marks", "projections")).toBe("projections");
    expect(toggledPanel("smiles", "scheme")).toBe("scheme");
  });

  it("the orbitals open a row under Scheme's, which stays: Orbital pressed again shuts its own alone, Scheme both", () => {
    expect(toggledPanel("scheme", "orbitals")).toBe("orbitals");
    expect(["scheme", "orbitals", "marks"].map((id) => panelShows("orbitals", id as QuickPanel))).toEqual([true, true, false]);
    expect(toggledPanel("orbitals", "orbitals")).toBe("scheme");
    expect(toggledPanel("orbitals", "scheme")).toBe("none");
    expect(toggledPanel("orbitals", "marks")).toBe("marks");
    expect(panelShows("scheme", "orbitals")).toBe(false);
  });

  it("say they open and are shut, mark only themselves as opening a row, and keep a shut row out of the keys' reach", () => {
    const h = html();
    // (each of the first row's buttons, by name: what it says of opening, and whether it carries the corner mark)
    const buttons = [...h.matchAll(/<button ([^>]*)>(.*?)<\/button>/g)].map((m) => ({
      name: /aria-label="([^"]+)"/.exec(m[1])?.[1],
      expanded: /aria-expanded="(true|false)"/.exec(m[1])?.[1],
      mark: m[2].includes('viewBox="0 0 6 4"'),
    }));
    const of = (name: string) => buttons.find((b) => b.name === name)!;
    expect(of("Scheme")).toMatchObject({ expanded: "false", mark: true });
    expect(of("Marks on the page")).toMatchObject({ expanded: "false", mark: true });
    expect(of("Orbital")).toMatchObject({ expanded: "false", mark: true });
    for (const name of ["Bond", "Chain", "Text", "Arrow", "Plus", "p orbital"]) expect(of(name), name).toMatchObject({ expanded: undefined, mark: false });
    // (its groups' rooms - the field's, the scheme's, the orbitals', the marks', the steps' - each come and go in the time a menu does, evenly
    //  both ways: of two that change places the one gives what the other takes. What is said of a word typed has a way of its own)
    const rooms = [...h.matchAll(/<div class="grid transition-\[grid-template-rows,opacity\] ([^"]*)" style="grid-template-rows:0fr/g)].map((m) => m[1]).filter((c) => !c.includes("motion-reduce"));
    expect(rooms.length).toBeGreaterThanOrEqual(5);
    expect(new Set(rooms)).toEqual(new Set([`duration-${DURATION.base * 1000} ease-meno-leave`]));
    // (a shut row is inert: hidden, it takes no focus)
    for (const name of ["Scheme", "Orbital", "Marks on the page"]) expect(h, name).toMatch(new RegExp(`inert=""><div role="group" aria-label="${name}"`));
  });
});

describe("what the SMILES field's text will be drawn as", () => {
  const drawAs = (text: string, choice = 0) => {
    const { readings } = resolve(text, "molecule");
    return renderToString(<DrawAs offered={readings} chosen={readings[choice]} onChoose={none} />);
  };

  it("NBS: N-bromosuccinimide and the SMILES each offered, with its formula, the one chosen in Meno's colour", () => {
    const html = drawAs("NBS");
    expect([...html.matchAll(/role="radio" aria-checked="(\w+)"/g)].map((m) => m[1])).toEqual(["true", "false"]);
    expect(html).toContain("SMILES");
    expect(html).toContain("N-bromosuccinimide");
    expect(html.match(/border-accel-base/g)).toHaveLength(1);
    expect(html.match(/aria-checked="true"[^>]*>N-bromosuccinimide/)).not.toBeNull();
    expect(drawAs("NBS", 1).match(/aria-checked="true"[^>]*>SMILES/)).not.toBeNull();
  });

  it("words: said to be text, and over the arrow where they go over one, beside the structure the text is", () => {
    const words = (text: string, over: boolean) => {
      const { readings } = fieldReadings(text, true, undefined, undefined, undefined, { read: () => ({ reading: { typed: text, as: "words", over }, first: true }), draw: none });
      return renderToString(<DrawAs offered={readings} chosen={readings[0]} onChoose={none} />);
    };
    const html = words("THF", true);
    expect(html).toContain('aria-label="Set or draw as"');
    expect(html).toMatch(/aria-checked="true" aria-label="Text over the arrow"/);
    expect(html).toMatch(/aria-checked="false" aria-label="tetrahydrofuran/);
    expect(words("rt", false).match(/role="radio"[^>]*aria-label="([^"]+)"/g)).toHaveLength(1);
    expect(words("rt", false)).toContain('aria-label="Text"');
  });

  it("the text looked up as a name: a row of its own, last; chosen in Meno's colour; dimmed where it cannot go out", () => {
    const { readings } = resolve("CCO", "molecule");
    const row = (chosen: boolean, dim: boolean, text = "Look up \u201cCCO\u201d at Names Service") =>
      renderToString(<DrawAs offered={readings} chosen={chosen ? undefined : readings[0]} onChoose={none} lookup={{ text, chosen, dim, onChoose: none }} />);
    const html = row(false, false);
    expect([...html.matchAll(/role="radio" aria-checked="(\w+)"/g)].map((m) => m[1])).toEqual(["true", "false"]);
    expect(html).toMatch(/aria-checked="false"[^>]*>Look up \u201cCCO\u201d at Names Service<\/button><\/div>$/);
    expect(row(true, false)).toMatch(/aria-checked="true"[^>]*class="[^"]*border-accel-base[^"]*">Look up/);
    expect(row(false, true, "Names Service needs the network; Meno is offline")).toMatch(/aria-disabled="true"[^>]*class="[^"]*opacity-60[^"]*">Names Service needs the network; Meno is offline/);
  });

  it("stands on one line, always: the chips never wrap, so the card keeps its height from key to key", () => {
    const { readings } = resolve("NBS", "molecule");
    const html = renderToString(<DrawAs offered={readings} chosen={readings[0]} onChoose={none} lookup={{ text: "Look up \u201cNBS\u201d at Names Service", typed: "NBS", chosen: false, dim: false, onChoose: none }} />);
    const row = /<div role="radiogroup" aria-label="Draw as" class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(row.split(" ")).toContain("flex-nowrap");
    expect(row.split(" ")).not.toContain("flex-wrap");
    expect(row.split(" ")).toContain("overflow-hidden");
  });

  it("the lookup gives way first: only the typed text inside its quotes is shortened, the words about it whole, its name the whole text", () => {
    // (a reading beside it, whatever it reads: the chips as DrawAs is given them)
    const { readings } = resolve("CCO", "molecule");
    const text = "Look up \u201cLook\u201d at Names Service";
    const html = renderToString(<DrawAs offered={readings} chosen={readings[0]} onChoose={none} lookup={{ text, typed: "Look", chosen: false, dim: false, onChoose: none }} />);
    const chip = /<button type="button" role="radio" aria-checked="false" aria-label="([^"]*)"[^>]*class="([^"]*)">(.*?)<\/button><\/div>$/.exec(html);
    expect(chip?.[1]).toBe(text);
    // (it shrinks before a reading does, and never below the words about the typed text)
    expect(chip?.[2]).toMatch(/shrink-\[100000\]/);
    expect(chip?.[2]).toMatch(/grid-cols-\[auto_minmax\(0,max-content\)_auto\]/);
    expect(chip?.[2]).not.toMatch(/\btruncate\b/);
    // (split at the quotes, not where the words happen to hold the same letters)
    expect(chip?.[3]).toBe('<span class="whitespace-pre">Look up \u201c</span><span data-typed="" class="truncate">Look</span><span class="whitespace-pre">\u201d at Names Service</span>');
    // (a reading's chip shortened only after it: shrinking as a chip does, its words cut short with an ellipsis)
    const reading = /<button type="button" role="radio" aria-checked="true"[^>]*class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(reading).toMatch(/\btruncate\b/);
    expect(reading).not.toMatch(/shrink/);
    // (what it says where it cannot go out holds no typed text: shortened whole, as before)
    const away = renderToString(<DrawAs offered={readings} chosen={readings[0]} onChoose={none} lookup={{ text: "Looking up\u2026", chosen: false, dim: false, onChoose: none }} />);
    expect(away).toMatch(/class="[^"]*\btruncate\b[^"]*">Looking up\u2026<\/button>/);
  });

  it("a name being looked up: a mark turning beside the words, and Stop beside the row, come after a moment - neither where nothing is looked up", () => {
    const { readings } = resolve("NBS", "molecule");
    const row = (over: object) => renderToString(<DrawAs offered={readings} chosen={undefined} onChoose={none} lookup={{ text: "Looking up\u2026", chosen: true, dim: false, onChoose: none, ...over }} />);
    // (the clock standing still: a runner that stalls adds no second to those said)
    const clock = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    onTestFinished(() => clock.mockRestore());
    const going = row({ since: 1_000_000, onStop: none });
    expect(going).toMatch(/<svg[^>]*animate-spin[^>]*>.*Looking up\u2026/);
    expect(going).toMatch(/<button type="button" class="meno-in-a-moment[^"]*">Stop<\/button>/);
    // (whole, whatever readings stand beside it: they are shortened instead)
    expect(/<button type="button" role="radio" aria-checked="true"[^>]*class="([^"]*)"/.exec(going)?.[1].split(" ")).toContain("shrink-0");
    // (a quick one shows no seconds; one that has gone on does)
    expect(going).not.toContain("tabular-nums");
    expect(row({ since: 1_000_000 - 4200, onStop: none }).replace(/<!-- -->/g, "")).toMatch(/tabular-nums[^>]*>4 s</);
    const still = row({});
    expect(still).not.toContain("animate-spin");
    expect(still).not.toContain("Stop");
  });

  it("compounds found while another could not be looked up now: how many said in words under the rows, which ones on hovering, and a way to look up again - nothing of it where all were", () => {
    const f = { id: "J1.001A", page: "https://names.example/1", title: "testamine", smiles: "CCN", structureOnly: true as const };
    const html = (unasked?: { id: string; title: string }[]) =>
      renderToString(<FoundRows answers={[{ by: { id: "names", name: "Names Service" }, found: { found: [f], more: 0, unasked } }]} chosen={0} onChoose={none} onAgain={none} />).replace(/<!-- -->/g, "");
    const short = html([{ id: "J1.002B", title: "testamine" }]);
    expect(short).toContain('<span title="testamine \u00b7 J1.002B">1 more could not be looked up now</span>');
    expect(short).toMatch(/<button type="button"[^>]*>Look up again<\/button>/);
    expect(html([{ id: "J1.002B", title: "a" }, { id: "J1.003C", title: "a" }])).toContain("2 more could not be looked up now");
    for (const whole of [html([]), html()]) {
      expect(whole).toContain("J1.001A");
      expect(whole).not.toContain("could not");
      expect(whole).not.toContain("Look up again");
    }
  });

  it("compounds whose entries differ on the configuration: said in words on the second line of each such row, and to assistive technology - on no other", () => {
    const f = (id: string, more: object = {}) => ({ id, title: "mirror oil", smiles: "CC(N)O", structureOnly: true as const, ...more });
    const found = [f("1", { configurationDiffers: true }), f("2", { configurationDiffers: true, centres: { defined: 1, undefined: 1 }, doubleBonds: { defined: 0, undefined: 0 } }), f("3")];
    const html = renderToString(<FoundRows answers={[{ by: { id: "names", name: "Names dictionary" }, found: { found, more: 0, unasked: [] } }]} chosen={0} onChoose={none} onAgain={none} />).replace(/<!-- -->/g, "");
    const rows = html.split("<button").slice(1);
    expect(rows.map((r) => /<span class="block truncate text-gh-gray">([^<]*)</.exec(r)?.[1])).toEqual(["Entries differ on the configuration", "Entries differ on the configuration, 1 of 2 stereocentres not defined", undefined]);
    expect(rows.map((r) => /aria-label="([^"]*)"/.exec(r)?.[1])).toEqual(["mirror oil \u00b7 1, Entries differ on the configuration", "mirror oil \u00b7 2, Entries differ on the configuration, 1 of 2 stereocentres not defined", "mirror oil \u00b7 3"]);
  });

  it("a formula's counts set below the line at the drawing's size, never a font's subscript digits", () => {
    const html = drawAs("DMF");
    expect(html).toContain("N,N-dimethylformamide");
    expect(html).toMatch(/font-size:0.75em[^>]*>3</);
    expect(html).not.toMatch(/[\u2080-\u2089]/);
  });

  it("a ring's size: named with its formula on the dictionary's own chip, as DMF is - cyclooctane; on an atom, cyclooctyl, and beside it the ring with the atom in it, spiro where the atom is in one already", () => {
    const words = (html: string) => html.replace(/<[^>]+>/g, "").replace(/<!-- -->/g, "");
    const ring = (toAtom: boolean, inRing = true) => {
      const { readings } = fieldReadings("8", true, { on: toAtom ? "atom" : "point", draw: none, inRing: () => inRing });
      return renderToString(<DrawAs offered={readings} chosen={readings[0]} onChoose={none} />);
    };
    expect(words(ring(false))).toBe("cyclooctane \u00b7 C8H16");
    // (on an atom, a chip each for the ring joined to it and the ring it is itself in: the first the one chosen)
    const chips = (inRing: boolean) => [...ring(true, inRing).matchAll(/<button ([^>]*)>(.*?)<\/button>/g)].map(([, tag, inside]) => [words(inside), /aria-checked="(\w+)"/.exec(tag)?.[1]]);
    expect(chips(true)).toEqual([["cyclooctyl \u00b7 C8H15", "true"], ["Spiro ring of 8", "false"]]);
    expect(chips(false)).toEqual([["cyclooctyl \u00b7 C8H15", "true"], ["Ring of 8 with this atom", "false"]]);
    expect(ring(false)).toContain('aria-label="cyclooctane \u00b7 C8H16"');
    // (the same row and chip as a molecule the dictionary has, chosen: only what it says differs)
    const chip = (html: string) => /^(<div [^>]*>)<button ([^>]*)>/.exec(html.replace(/ aria-label="[^"]*"/g, ""))?.slice(1);
    expect(chip(ring(false))).toEqual(chip(drawAs("DMF")));
    expect(chip(ring(false))).toBeDefined();
  });

  it("a group joined to an atom: named with its formula, each count below the line - phenyl's C6H5 read as a formula, not as Ph's other name", () => {
    const { readings } = fieldReadings("Ph", true, { on: "atom", draw: none });
    const html = renderToString(<DrawAs offered={readings} chosen={readings[0]} onChoose={none} />);
    expect(html.replace(/<[^>]+>/g, "").replace(/<!-- -->/g, "")).toBe("phenyl · C6H5");
    expect(html).toMatch(/font-size:0.75em[^>]*>6</);
    expect(html).toMatch(/font-size:0.75em[^>]*>5</);
  });

  it("a label that is its formula said once (PdCl2), one that is not with its formula (Et3N)", () => {
    const words = (html: string) => html.replace(/<[^>]+>/g, "").replace(/<!-- -->/g, "");
    expect(words(drawAs("pdcl2"))).toBe("PdCl2");
    expect(words(drawAs("Et3N"))).toBe("Et3N \u00b7 C6H15N");
  });
});

describe("what is pasted in the SMILES field", () => {
  afterEach(() => registerKinds([]));
  // (made up: an output's banner, then a geometry as a text of coordinates would have it)
  const QUANTA = ["", "                                 ~ Q   U   A   N   T   A ~", "", "O 0.000000 0.000000 0.117300", "H 0.000000 0.757200 -0.469200", "H 0.000000 -0.757200 -0.469200"].join("\n");
  const all = { output: true, coordinates: true };

  it("is a calculation's output, whole, where its program's banner says so - its plugin added or only offered - never read as coordinates", () => {
    for (const [added, offered] of [[MANIFESTS, []], [[], MANIFESTS]] as const) {
      registerKinds(added, offered);
      expect(pastedAs(QUANTA, all)).toEqual({ output: QUANTA });
    }
    // (where Quick Add takes no output - where it is opened for nothing to put down - coordinates, as before)
    expect(pastedAs(QUANTA, { output: false, coordinates: true })).toMatchObject({ structures: [{ atoms: expect.any(Array) }] });
  });

  it("is coordinates in a text where no banner says it is an output; and typed as it is where it is neither", () => {
    registerKinds(MANIFESTS);
    const water = QUANTA.split("\n").slice(3).join("\n");
    expect(pastedAs(water, all)).toMatchObject({ structures: [{ atoms: [{ el: "O" }, { el: "H" }, { el: "H" }] }] });
    expect(pastedAs("c1ccccc1O", all)).toBeNull();
  });

  it("is a SMILES broken over two lines, joined; two on two lines, or words, as they are", () => {
    expect(pastedAs("CC(=O)Oc1ccc\ncc1C(=O)O", all)).toEqual({ smiles: "CC(=O)Oc1ccccc1C(=O)O" });
    for (const two of ["CCO\nCCN", "CC(=O)Oc1ccc\ncc1C(=O)O\nCCO", "acetic\nacid", "C1CC\n\nCC1"]) expect(pastedAs(two, all)).toBeNull();
  });
});

describe("how the calculations' list stands", () => {
  it("as wide as its widest name, with what stands about it - whoever's it is - between the least and the most", () => {
    expect(listWidth([])).toBe(LIST_LEAST);
    const long = listWidth(["Tight", "A plugin with a long name that goes on"]);
    expect(long).toBeGreaterThan(LIST_LEAST);
    expect(listWidth(["A plugin with a long name that goes on", "Tight"])).toBe(long);
    // (never wider than the most: a longer name is cut, said whole on hover)
    expect(listWidth(["A plugin whose name runs on and on, far past what a row can hold"])).toBe(LIST_MOST);
  });

  it("shows never fewer than six of the steps of the one open, however many rows there are", () => {
    expect(stepsMost(40)).toBe(6 * CALC_ROW);
    expect(stepsMost(2)).toBe(CALC_MOST - 2 * CALC_ROW);
  });
});

describe("Quick Add's Calculations rows", () => {
  const STEPS = [
    { by: "tight", name: "Tight", steps: [{ kind: "optimise" as const, name: "Optimise", icon: "curve" as const }] },
    { by: "meno", name: "Meno", steps: [{ kind: "energy" as const, name: "Energy", icon: "level" as const }] },
  ];
  const html = (wired: boolean, steps = STEPS) =>
    renderToString(
      <QuickAdd x={10} y={10} within={{ width: 800, height: 600 }} wired={wired} steps={steps} onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={async () => {}} onStep={none} onClose={none} />,
    );

  it("are not made as Quick Add opens shut on them: its first frame holds only what shows", () => {
    expect(html(false)).not.toContain(">Optimise<");
    expect(html(false)).not.toContain("No step added takes this");
  });

  it("are made at once where Quick Add opens on them, from a wire: the steps, or the words that there are none", () => {
    expect(html(true)).toContain(">Optimise<");
    expect(html(true, [])).toContain("No step added takes this");
  });

  it("are made the first time Calculations is opened, and kept once it is shut again - and only then", () => {
    // (shut, never opened: none; opened: made; shut again, or another row opened: kept)
    expect(calcMadeWith("none", false)).toBe(false);
    expect(calcMadeWith("scheme", false)).toBe(false);
    expect(calcMadeWith("calculations", false)).toBe(true);
    expect(calcMadeWith("none", true)).toBe(true);
    expect(calcMadeWith("smiles", true)).toBe(true);
    // (pressed open, pressed shut: a chemist's two presses, the rule asked after each)
    const afterOpen = calcMadeWith(toggledPanel("none", "calculations"), false);
    expect(calcMadeWith(toggledPanel("calculations", "calculations"), afterOpen)).toBe(true);
  });

  it("from a wire, Quick Add is as wide as its widest step's name and what stands about it, measured with its rows", () => {
    // (the rows' box: the list's width of the names above - the card's own, less its 8 px)
    const width = listWidth(STEPS.flatMap((g) => [g.name, ...g.steps.map((k) => k.name)]));
    expect(html(true)).toContain(`style="width:${width}px"`);
  });
});

describe("Quick Add opened by Space pressed twice", () => {
  const typed = (x = 400, y = 300) =>
    renderToString(<QuickAdd typed x={x} y={y} within={{ width: 800, height: 600 }} steps={[]} onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={async () => {}} onStep={none} onClose={none} />);

  it("is its field for a SMILES or a name alone, open, the caret's to take: no row of icons, no rule over it", () => {
    const html = typed();
    expect(html).not.toContain('class="flex items-center gap-0.5"');
    expect(html).not.toContain('aria-label="Calculations"');
    expect(html).toMatch(/grid-template-rows:1fr;opacity:1"><div class="-m-1 p-1 overflow-hidden"><form class="pb-0.5 [^"]*"/);
    expect(html).toContain('aria-label="SMILES"');
    expect(html).not.toMatch(/inert=""><form/);
  });

  it("leaves its field's focus ring room above and below it, as Quick Add's own field has: its clip reaches over the card's padding, taking no room", () => {
    const html = typed();
    // (the card's padding, 4 px, and a ring of 2 px: the clip begins 4 px above the field and ends 4 px below the form, its own room given back)
    expect(html).toMatch(/class="absolute z-50 rounded-lg border border-gh-line bg-white p-1 /);
    expect(html).toMatch(/<div class="-m-1 p-1 overflow-hidden"><form class="pb-0.5 [^"]*"/);
    // (Quick Add's own: the rule over the field leaves its room, the clip at its sides alone)
    const quick = renderToString(
      <QuickAdd x={10} y={10} within={{ width: 800, height: 600 }} steps={[]} onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={async () => {}} onStep={none} onClose={none} />,
    );
    expect(quick).toMatch(/<div class="-mx-1 px-1 overflow-hidden" inert=""><form class="mt-1 pt-1 pb-0.5 border-t border-gh-line [^"]*"/);
  });

  it("has each line under its field standing in what eases it: the chips, the compounds found, what is being laid out, what a lookup or a reading said, where chemistry stands, the offer", () => {
    const html = typed();
    const after = /<form [^>]*><input [^>]*\/>(.*)<\/form>/.exec(html)?.[1] ?? "";
    const lines = [...after.matchAll(/<div class="grid transition-\[grid-template-rows,opacity\] duration-200 ease-meno motion-reduce:transition-none" style="grid-template-rows:0fr;opacity:0"><div class="min-h-0 overflow-hidden" inert="" aria-hidden="true"><\/div><\/div>/g)];
    // (the compounds a name is of, the chips - a group typed among them, as the dictionary's molecules are - a group refused, the compounds found, what is
    //  being laid out, where a name stopped being read, none found, a lookup's error, where chemistry stands, an error, the name's offer, a plugin's offer - and nothing else)
    expect(lines).toHaveLength(12);
    expect(lines.map((m) => m[0]).join("")).toBe(after);
  });

  it("stands about the point it is given - the middle of the view - as wide as Quick Add's field", () => {
    const html = typed(400, 300);
    const row = 10 * (36 + 2) + 8 + 9;
    expect(html).toMatch(new RegExp(`left:${400 - row / 2}px;top:${300 - 22}px`));
    expect(html).toMatch(new RegExp(`<form class="pb-0.5 [^"]*" style="width:${row - 8}px"`));
  });

  it("comes in eased, as Quick Add does: from nothing, a little lower and smaller, about its middle", () => {
    const html = typed();
    const card = /<div role="toolbar"[^>]*style="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(card).toMatch(/opacity:0/);
    expect(card).toMatch(/transform:translateY\(4px\) scale\(0\.985\)/);
    expect(card).toMatch(/transform-origin:center/);
  });
});

describe("a line under the SMILES field", () => {
  it("comes eased, as the card's panels open - from nothing to its height, faded in - and, shut, takes no room and no keys", () => {
    const open = renderToString(<Under shown>words</Under>);
    expect(open).toBe('<div class="grid transition-[grid-template-rows,opacity] duration-200 ease-meno motion-reduce:transition-none" style="grid-template-rows:1fr;opacity:1"><div class="min-h-0 overflow-hidden">words</div></div>');
    const shut = renderToString(<Under shown={false}>words</Under>);
    expect(shut).toMatch(/style="grid-template-rows:0fr;opacity:0"><div class="min-h-0 overflow-hidden" inert="" aria-hidden="true"><\/div>/);
  });
});
