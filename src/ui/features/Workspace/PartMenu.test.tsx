import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import PartMenu, { type MenuTarget } from "./PartMenu";
import type { MenuScope } from "./utils/menuScope";
import { BOND_ICONS, bondIconAsLying } from "./menuIcons";
import { ICONS_WIDEST, MENU_ICONS_MOST } from "./menuIconLines";

// Vitest runs in Node, with no page to mount on: the server's renderer
// draws the menu, and what it lists is read off that.

// (what the menu reads of the identities' answers as it is drawn - chem/identityOff `useIdentitiesAnswered`, the real store - kept:
//  a menu that reads their count renders again as each lands, one that reads a value that never changes does not)
const read = vi.hoisted(() => ({ answers: [] as ((s: { answered: number }) => unknown)[] }));
vi.mock("./chem/identityOff", async (importOriginal) => {
  const real = await importOriginal<typeof import("./chem/identityOff")>();
  const followed = (pick: (s: { answered: number }) => unknown) => {
    read.answers.push(pick);
    return real.useIdentitiesAnswered(pick as (s: { answered: number }) => number);
  };
  return { ...real, useIdentitiesAnswered: Object.assign(followed, real.useIdentitiesAnswered) };
});

const none = () => {};
const target = (t: Partial<MenuTarget>): MenuTarget => ({
  kind: null,
  id: null,
  selection: "none",
  at: { x: 0, y: 0 },
  x: 10,
  y: 10,
  within: { width: 800, height: 600 },
  ...t,
});

/** The menu for `t`: the names along its top, in order, those listed under them, and the whole of it. */
function menu(t: MenuTarget, extra: Partial<Parameters<typeof PartMenu>[0]> = {}) {
  const html = renderToString(
    <PartMenu
      target={t}
      onDelete={none}
      onCleanUp={none}
      onMake3d={none}
      onTurnOver={none}
      onCharge={none}
      onRadical={none}
      radical={false}
      onArrowStyle={none}
      onEditText={none}
      onRunStep={none}
      onStepOptions={none}
      onSaveAbbreviation={none}
      onSaveTemplate={none}
      clipboard={{ onCut: none, onCopy: none, onCopySmiles: none, onPaste: none, onSelectAll: none }}
      onClose={none}
      {...extra}
    />,
  );
  // (the icons along its top, on one line or more: the thing's own, and the selection's - cut and copy, and more where the thing's
  //  items do not reach it - after them)
  const block = html.match(/<div role="group" aria-label="Frequent"[^>]*>((?:<div[^>]*>.*?<\/div>)*)<\/div>/);
  const iconLines = [...(block?.[1] ?? "").matchAll(/<div[^>]*>(.*?)<\/div>/g)].map((l) =>
    [...l[1].matchAll(/<button[^>]*?aria-label="([^"]+)"[^>]*>/g)].map((b) => ({ name: b[1], sel: b[0].includes('data-of="selection"') })),
  );
  const all = iconLines.flat();
  const icons = all.filter((i) => !i.sel).map((i) => i.name);
  const selIcons = all.filter((i) => i.sel).map((i) => i.name);
  const rows = iconLines.map((l) => l.map((i) => i.name));
  const rest = block ? html.replace(block[0], "") : html;
  const listed = [...rest.matchAll(/<button[^>]*><span>([^<]+)<\/span>/g)].map((m) => m[1]);
  // (what it acts on: its lines saying so, in order)
  const lines = [...html.matchAll(/<div role="note"[^>]*>([^<]+)<\/div>/g)].map((m) => m[1]);
  // (each set of choices, shut: its name, and what it says the thing has now - MenuChoice)
  const chosen = Object.fromEntries([...html.matchAll(/aria-label="([^"]*)" data-choice="([^"]*)"/g)].map((m) => [m[2], m[1].slice(m[2].length + 2)]));
  return { icons, selIcons, rows, listed, lines, chosen, html };
}

/** What the selection's menu lists for a drawing, after a structure's own rows: none of a thing's own menu. */
const SELECTION_ROWS = ["Copy as SMILES", "Turn over left to right", "Turn over top to bottom", "Save as abbreviation…", "Save as template…"];

/** The menu of whole structures selected - "This structure", "2 structures" - right-clicked on an atom (or a bond) of them. */
function onStructure(extra: Partial<Parameters<typeof PartMenu>[0]> = {}, count = "This structure", kind: "atom" | "bond" = "atom") {
  const scope = { menu: "structure" as const, thing: "This structure", count, more: true, ofKind: "6 atoms", whole: true };
  return menu(target({ kind, id: 1, selection: "here", drawing: true }), { scope, ...extra });
}

/** An atom right-clicked in a selection of several kinds - atoms and bonds, less than whole structures: the menu as it was. */
const mixedScope = { menu: "mixed" as const, thing: "This atom", count: "3 atoms, 2 bonds", more: true, ofKind: "3 atoms", whole: false };

describe("a bond's menu", () => {
  it("says which of two crossing bonds is in front as it holds, in one row: in front, behind, or no gap where neither is said", () => {
    const said = (front: boolean, behind: boolean) => menu(target({ kind: "bond", id: 2 }), { crossing: { front, behind, onFront: none, onBehind: none } }).chosen.Crossing;
    expect(said(false, true)).toBe("Behind");
    expect(said(true, false)).toBe("In front");
    expect(said(false, false)).toBe("No gap");
  });

  it("chooses its kind in the first row, the rest of its kinds under it, Delete last, and lists what else it does", () => {
    const m = menu(target({ kind: "bond", id: 2 }), { bondKind: { current: "double", choose: none } });
    expect(m.icons).toEqual(["Single bond", "Double bond", "Triple bond", "Wedge", "Hashed wedge", "More kinds of bond", "Delete bond"]);
    // (its second row hidden until "more" is pressed - and shown at once where the bond is one of those kinds)
    expect(m.html).not.toContain("Other kinds");
    const open = menu(target({ kind: "bond", id: 2 }), { bondKind: { current: "dashed", choose: none } }).html;
    const other = open.match(/aria-label="Other kinds"[^>]*>(.*?)<\/div>/)?.[1] ?? "";
    expect([...other.matchAll(/aria-label="([^"]+)"/g)].map((x) => x[1])).toEqual(["Quadruple bond", "Wavy bond", "Bold bond", "Bold dashed bond", "Dashed bond", "Dative bond"]);
    expect(open).toMatch(/aria-label="Dashed bond" aria-pressed="true"/);
    // (each as large as the first row's, its icon as large: the same square, nothing scaled down)
    const size = (html: string, name: string) => html.match(new RegExp(`aria-label="${name}"[^>]*style="([^"]+)"`))?.[1];
    expect(size(open, "Dashed bond")).toBe(size(open, "Single bond"));
    expect(size(open, "Wavy bond")).toBe("width:36px;height:36px");
    expect(other).not.toContain("scale-90");
    // (nothing listed but its own: no structure's rows, no Select this structure)
    expect(m.listed).toEqual([]);
    // (the current kind marked)
    expect(m.html).toMatch(/aria-label="Double bond" aria-pressed="true"/);
    expect(m.html).toMatch(/aria-label="Single bond" aria-pressed="false"/);
  });
});

describe("a bond's kinds in its menu", () => {
  it("show a kind the bond does not take as not to be pressed, and say why", () => {
    const quadruple = (html: string) => html.match(/<button[^>]*aria-label="Quadruple bond"[^>]*>/)?.[0] ?? "";
    const refused = menu(target({ kind: "bond", id: 2 }), { bondKind: { current: "bold", refused: { quadruple: "only between two d-block metals" }, choose: none } }).html;
    expect(quadruple(refused)).toContain('disabled=""');
    expect(quadruple(refused)).toContain('aria-description="Quadruple bond: only between two d-block metals"');
    expect(refused).toContain('<span data-tip="Quadruple bond: only between two d-block metals"');
    expect(refused.match(/<button[^>]*aria-label="Wavy bond"[^>]*>/)![0]).not.toContain("disabled=");
    const taken = menu(target({ kind: "bond", id: 2 }), { bondKind: { current: "quadruple", refused: {}, choose: none } }).html;
    expect(quadruple(taken)).toContain('aria-pressed="true"');
    expect(quadruple(taken)).not.toContain("disabled=");
  });

  const drawn = (icon: unknown) => renderToString(<>{icon}</>);
  it("draw the bond's own kind as it lies: a wedge narrow at the right turned end for end, a double bond's second line above or below", () => {
    for (const kind of ["wedge", "hashed-wedge"] as const) {
      expect(drawn(bondIconAsLying(kind, { narrowLeft: false, side: "center" })), kind).toContain('transform="rotate(180 10 10)"');
      expect(drawn(bondIconAsLying(kind, { narrowLeft: false, side: "center" }))).toContain(drawn(BOND_ICONS[kind]).match(/<path[^>]*>/)![0]);
      expect(bondIconAsLying(kind, { narrowLeft: true, side: "center" }), kind).toBe(BOND_ICONS[kind]);
    }
    expect(drawn(bondIconAsLying("double", { narrowLeft: true, side: "upper" }))).toContain('d="M6.5 17.2 L17.2 6.5 M4.6 11.7 L11.7 4.6"');
    expect(drawn(bondIconAsLying("double", { narrowLeft: true, side: "lower" }))).toContain('d="M2.8 13.5 L13.5 2.8 M8.3 15.4 L15.4 8.3"');
    expect(bondIconAsLying("double", { narrowLeft: true, side: "center" })).toBe(BOND_ICONS.double);
    expect(bondIconAsLying("single", { narrowLeft: false, side: "upper" })).toBe(BOND_ICONS.single);
  });

  it("show each kind's key only where the menu acts on the one bond, and the bond's own kind drawn as it lies", () => {
    const keys = (html: string) => [...html.matchAll(/aria-label="(Single bond|Double bond|Triple bond)"[^>]*data-tip="([^"]+)"/g)].map((m) => m[2]);
    const lie = { narrowLeft: false, side: "center" as const };
    const one = menu(target({ kind: "bond", id: 2 }), { bondKind: { current: "wedge", lie, one: true, choose: none } }).html;
    expect(keys(one)).toEqual(["Single bond (1)", "Double bond (2)", "Triple bond (3)"]);
    const several = menu(target({ kind: "bond", id: 2 }), { bondKind: { current: "wedge", lie, one: false, choose: none } }).html;
    expect(keys(several)).toEqual(["Single bond", "Double bond", "Triple bond"]);
    const wedge = (html: string) => html.match(/aria-label="Wedge"[^>]*>(.*?)<\/button>/)?.[1] ?? "";
    expect(wedge(one)).toContain("rotate(180 10 10)");
    // (a kind not the bond's own, as it always is)
    expect(menu(target({ kind: "bond", id: 2 }), { bondKind: { current: "single", lie, one: true, choose: none } }).html.match(/aria-label="Wedge"[^>]*>(.*?)<\/button>/)?.[1]).not.toContain("rotate");
  });
});

describe("the right-click menu", () => {
  it("lists Chain from here for an atom that can take another bond - and not for a bond, or an atom that cannot", () => {
    expect(menu(target({ kind: "atom", id: 1 }), { onChain: none }).listed).toEqual(["Chain from here", "Unpaired electron"]);
    expect(menu(target({ kind: "atom", id: 1 })).listed).not.toContain("Chain from here");
    expect(menu(target({ kind: "bond", id: 2 }), { onChain: none }).listed).not.toContain("Chain from here");
  });

  it("lists Edit label first among an atom's entries", () => {
    expect(menu(target({ kind: "atom", id: 1 }), { onEditLabel: none, onChain: none }).listed).toEqual(["Edit label", "Chain from here", "Unpaired electron"]);
    expect(menu(target({ kind: "bond", id: 2 }), { onEditLabel: none }).listed).not.toContain("Edit label");
  });

  it("lists Edit label on the selection's menu where an atom selected alone is right-clicked", () => {
    const here = { ...target({ selection: "here", drawing: true }), kind: "atom" as const, id: 1 };
    expect(menu(here, { onEditLabel: none }).listed).toContain("Edit label");
    // (none given - the selection more than that atom - none listed)
    expect(menu(here).listed).not.toContain("Edit label");
    expect(menu(target({ selection: "here", drawing: true }), { onEditLabel: none }).listed).not.toContain("Edit label");
  });

  it("shows Clean up this part among the atoms' icons where part of a structure is selected, the key on it", () => {
    const scope = { menu: "kind" as const, thing: "This atom", count: "3 atoms", more: true, ofKind: "3 atoms", whole: false };
    const m = menu(target({ kind: "atom", id: 1, selection: "here" }), { onCleanUpPart: none, scope });
    expect(m.icons).toEqual(["Charge one up", "Charge one down", "Clean up this part", "Delete"]);
    // (the key cleans the part: shown beside it)
    const key = (name: string) => new RegExp(`aria-label="${name}"[^>]*data-tip="${name} \\(`).test(m.html);
    expect(key("Clean up this part")).toBe(true);
    expect([...menu(target({ kind: "atom", id: 1 })).icons, ...menu(target({ kind: "atom", id: 1 })).listed]).not.toContain("Clean up this part");
    // (on empty space, the selection's own entry cleans whole structures: the key on it only where the key does that too)
    const tip = (html: string) => /aria-label="Clean up these structures"[^>]*data-tip="Clean up these structures \(/.test(html);
    expect(tip(menu(target({ selection: "here", drawing: true })).html)).toBe(true);
    expect(tip(menu(target({ selection: "here", drawing: true }), { keyCleansPart: true }).html)).toBe(false);
  });

  it("puts what is done most to an atom first, as icons, Delete at the end, and lists the rest - its own, nothing of its structure", () => {
    expect(menu(target({ kind: "atom", id: 1 }))).toMatchObject({
      icons: ["Charge one up", "Charge one down", "Delete atom"],
      listed: ["Unpaired electron"],
    });
    expect(menu(target({ kind: "bond", id: 2 })).icons).toEqual(["Delete bond"]);
    // (a label read as something else than was typed: had back as typed, beside what else concerns the label)
    expect(menu(target({ kind: "atom", id: 1 }), { onExpand: none, asTyped: { typed: "obz", run: none } }).listed).toEqual([
      "Unpaired electron",
      "Expand abbreviation",
      "As typed: obz",
    ]);
  });

  it("offers what lies on a slide a step in the talk, last among its own rows, and once where the selection's rows are there too", () => {
    const own = (kind: MenuTarget["kind"]) => menu(target({ kind, id: 1, selection: "here", drawing: false }), { onExport: none, onSlideAround: none, onStep: none, onBoxAround: none }).listed;
    for (const kind of ["arrow", "plus", "caption", "pdf", "picture", "text", "shape", "ink", "cycle", "molecule3d"] as const) expect(own(kind).filter((n) => n === "Add a step"), kind).toHaveLength(1);
    for (const kind of ["arrow", "caption"] as const) expect(own(kind).slice(-1), kind).toEqual(["Add a step"]);
    // (an atom, a bond: a step is a whole structure's, whose menu has it; what lies on no slide is offered none)
    for (const kind of ["atom", "bond"] as const) expect(own(kind), kind).not.toContain("Add a step");
    expect(menu(target({ kind: "arrow", id: 1, selection: "here", drawing: false }), { onExport: none }).listed).not.toContain("Add a step");
    // (things of several kinds selected, one of them right-clicked: once, among the selection's)
    const mixed = menu(target({ kind: "arrow", id: 1, selection: "here", drawing: false }), { onExport: none, onSlideAround: none, onStep: none, scope: { menu: "mixed", thing: "This arrow", count: "3 things", more: true, ofKind: "", whole: false } });
    expect(mixed.listed.filter((n) => n === "Add a step")).toHaveLength(1);
  });

  it("on empty space beside a selection of one kind, is the selection's menu with Paste first - nothing of the page's own", () => {
    const here = target({ selection: "here", drawing: true });
    const scope = { menu: "selection" as const, thing: "3 atoms", count: "3 atoms", more: true, ofKind: "", whole: false };
    const m = menu(here, { onExport: none, onSlideAround: none, onBoxAround: none, canvas: [{ name: "Fit to content", part: "drawing", keys: "", run: none }], scope });
    expect(m.lines).toEqual(["3 atoms"]);
    expect(m.icons).toEqual(["Paste"]);
    expect(m.selIcons).toEqual(["Cut", "Copy", "Clean up these structures", "3D structures", "Delete selection"]);
    expect(m.listed).toEqual(["Copy as SMILES", "Export…", "Turn over left to right", "Turn over top to bottom", "Slide around these", "Box around these", "Save as abbreviation…", "Save as template…"]);
    expect(m.html).toContain('aria-label="Selection"');
    // (one arrow selected: "this"; nothing drawn, nothing of a drawing's)
    const one = menu(target({ selection: "here", drawing: false }), { onExport: none, onSlideAround: none, onBoxAround: none, scope: { ...scope, thing: "1 arrow", count: "1 arrow", more: false } });
    expect([one.icons, one.selIcons, one.listed]).toEqual([["Paste"], ["Cut", "Copy", "Delete selection"], ["Export…", "Slide around this", "Box around this"]]);
    // (several things: lined up first of how they lie on the page, over a line - with no drawing, first of what is made round them)
    const lineUp = { ways: [{ way: "left" as const, on: true }], set: none };
    const after = (html: string, name: string) => new RegExp(`role="separator"[^>]*></div>(?:<div>)?<button[^>]*><span>${name}`).test(html);
    const lined = menu(here, { onExport: none, onSlideAround: none, onBoxAround: none, scope, lineUp });
    expect(lined.listed).toEqual(["Copy as SMILES", "Export…", "Line up", "Turn over left to right", "Turn over top to bottom", "Slide around these", "Box around these", "Save as abbreviation…", "Save as template…"]);
    expect(lined.chosen).toMatchObject({ "Line up": "Left edges" });
    expect(["Line up", "Turn over left to right", "Slide around these", "Box around these"].filter((n) => after(lined.html, n))).toEqual(["Line up", "Slide around these"]);
    const plain = menu(target({ selection: "here", drawing: false }), { onExport: none, onSlideAround: none, onBoxAround: none, scope: { ...scope, thing: "2 pictures", count: "2 pictures" }, lineUp });
    expect(plain.listed).toEqual(["Export…", "Line up", "Slide around these", "Box around these"]);
    expect(["Line up", "Slide around these", "Box around these"].filter((n) => after(plain.html, n))).toEqual(["Line up"]);
    // (what lies on a slide: a step of it made, in the same group - or, a slide round it not offered, the first of that group)
    const onSlide = menu(target({ selection: "here", drawing: false }), { onExport: none, onSlideAround: none, onStep: none, onBoxAround: none, scope: { ...scope, thing: "2 pictures", count: "2 pictures" } });
    expect(onSlide.listed).toEqual(["Export…", "Slide around these", "Add a step", "Box around these"]);
    expect(["Slide around these", "Add a step", "Box around these"].filter((n) => after(onSlide.html, n))).toEqual(["Slide around these"]);
    const alone = menu(target({ selection: "here", drawing: false }), { onExport: none, onStep: none, onPrintFrameAround: none, onBoxAround: none, scope: { ...scope, thing: "2 pictures", count: "2 pictures" } });
    expect(["Add a step", "Print frame around these", "Box around these"].filter((n) => after(alone.html, n))).toEqual(["Add a step"]);
    // (opened on an atom of it: the atom's menu, no paste there)
    expect(menu({ ...here, kind: "atom", id: 1 }).icons).not.toContain("Paste");
  });

  it("on empty space beside a selection of several kinds, is the menu it was: the page's - Paste, Select all, its commands - and the selection's under it", () => {
    const here = target({ selection: "here", drawing: true });
    const scope = { menu: "mixed" as const, thing: "3 atoms, 1 arrow", count: "3 atoms, 1 arrow", more: true, ofKind: "", whole: false };
    const m = menu(here, { onExport: none, canvas: [{ name: "Fit to content", part: "drawing", keys: "", run: none }], scope });
    expect(m.icons).toEqual(["Paste", "Select all"]);
    expect(m.selIcons).toEqual(["Cut", "Copy", "Clean up these structures", "3D structures", "Delete selection"]);
    expect(m.listed).toEqual(["Fit to content", "Copy as SMILES", "Export…", "Turn over left to right", "Turn over top to bottom", "Save as abbreviation…", "Save as template…"]);
  });

  it("offers an atom map on whole structures selected - made between two, or, on a structure in maps, what they do - and never on an atom", () => {
    expect(onStructure({ pageMap: { onMake: none } }, "2 structures").listed).toEqual(["Atom map", ...SELECTION_ROWS]);
    const held = { standing: "ready" as const, shown: true, maps: 3, chosen: 0, onShow: none, onOther: none, onExport: none };
    expect(onStructure({ pageMap: { held } }).listed).toEqual(["Hide atom map", "Other map", "Export reaction in 3D…", ...SELECTION_ROWS]);
    expect(onStructure({ pageMap: { held: { ...held, shown: false, maps: 1 } } }).listed).toEqual(["Show atom map", "Export reaction in 3D…", ...SELECTION_ROWS]);
    // (partial: shown, the atoms not paired named, its export said to need them all; of a structure edited since: said, and made again)
    expect(onStructure({ pageMap: { held: { ...held, standing: "incomplete", maps: 1, unpaired: "Not mapped: O of Before" } } }, "This structure", "bond").listed).toEqual([
      "Hide atom map",
      "Not mapped: O of Before",
      "Export reaction in 3D… (needs every atom mapped)",
      ...SELECTION_ROWS,
    ]);
    expect(onStructure({ pageMap: { held: { ...held, standing: "changed", onAgain: none } } }).listed).toEqual(["Atom map of the structure before its edit", "Map again", ...SELECTION_ROWS]);
    // (an atom's menu, or a bond's: their own rows only - the map is the structure's, and its arrow's)
    expect(menu(target({ kind: "atom", id: 1 }), { pageMap: { held } }).listed).toEqual(["Unpaired electron"]);
    expect(menu(target({ kind: "bond", id: 2 }), { pageMap: { onMake: none, held } }).listed).toEqual([]);
  });

  it("says a metal alone is mapped, under the export that holds no more of it", () => {
    const metalAlone = "Only LnPd is mapped, not what is bonded to it";
    const held = { standing: "ready" as const, shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onExport: none, metalAlone };
    expect(onStructure({ pageMap: { held } }).listed).toEqual(["Hide atom map", "Export reaction in 3D…", metalAlone, ...SELECTION_ROWS]);
  });

  it("offers a map's conformers paired, the line saying how many", () => {
    const held = { standing: "ready" as const, shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onExport: none, conformers: ["Conformers: 6 × 3 = 18 pairs"], pair: { name: "Pair conformers: 6 × 3 = 18 pairs", run: none } };
    expect(onStructure({ pageMap: { held } }).listed).toEqual(["Hide atom map", "Export reaction in 3D…", "Conformers: 6 × 3 = 18 pairs", "Pair conformers: 6 × 3 = 18 pairs", ...SELECTION_ROWS]);
    // (paired: its export says how many it writes, and no pairing offered again)
    const { pair: _pair, ...paired } = { ...held, paired: 18 };
    expect(onStructure({ pageMap: { held: paired } }).listed).toEqual(["Hide atom map", "Export reaction in 3D… (18 pairs of conformers)", "Conformers: 6 × 3 = 18 pairs", ...SELECTION_ROWS]);
  });

  it("offers a complete map renumbered, and says a partial one needs every atom mapped", () => {
    const held = { standing: "ready" as const, shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onRenumber: none, onExport: none };
    expect(onStructure({ pageMap: { held } }).listed).toEqual(["Hide atom map", "Renumber atoms", "Export reaction in 3D…", ...SELECTION_ROWS]);
    expect(onStructure({ pageMap: { held: { ...held, standing: "incomplete" } } }).listed).toContain("Renumber atoms (needs every atom mapped)");
  });

  it("says under Renumber atoms, once renumbered, whether IUPAC's rules decided every number", () => {
    const held = { standing: "ready" as const, shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onRenumber: none, onExport: none };
    const noteAfter = (html: string) => html.match(/<span>Renumber atoms<\/span>.*?<\/button><div[^>]*>([^<]+)<\/div>/)?.[1];
    expect(noteAfter(onStructure({ pageMap: { held: { ...held, numbering: "IUPAC numbering" } } }).html)).toBe("IUPAC numbering");
    expect(noteAfter(onStructure({ pageMap: { held } }).html)).toBeUndefined();
  });

  it("says on a mapped structure how many conformer pairs its sides make, and those not numbered", () => {
    const held = { standing: "ready" as const, shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onExport: none, conformers: ["Conformers: 6 × 3 = 18 pairs", "Not numbered: 1 of 6 conformers of Before"] };
    expect(onStructure({ pageMap: { held } }).listed).toEqual(["Hide atom map", "Export reaction in 3D…", "Conformers: 6 × 3 = 18 pairs", "Not numbered: 1 of 6 conformers of Before", ...SELECTION_ROWS]);
  });

  it("offers the structures selected made one, and one of several parts taken apart - on their menu, not an atom's", () => {
    expect(onStructure({ parts: { onJoin: none } }, "2 structures").listed).toEqual(["Make one structure", ...SELECTION_ROWS]);
    expect(onStructure({ parts: { onSeparate: none } }).listed).toEqual(["Separate", ...SELECTION_ROWS]);
    expect(menu(target({ kind: "atom", id: 1 }), { parts: { onSeparate: none } }).listed).toEqual(["Unpaired electron"]);
    // (a selection of several kinds: as before)
    expect(menu({ ...target({ selection: "here", drawing: true }), kind: "atom", id: 1 }, { scope: mixedScope, parts: { onJoin: none } }).listed).toContain("Make one structure");
  });

  it("offers a record of a stack of drawings its stack laid out as a grid - or, laid out, stacked again - on the structure's menu", () => {
    expect(onStructure({ records: { spread: false, run: none } }).listed).toEqual(["Lay out as a grid", ...SELECTION_ROWS]);
    expect(onStructure({ records: { spread: true, run: none } }, "This structure", "bond").listed).toEqual(["Stack again", ...SELECTION_ROWS]);
    expect(menu(target({ kind: "atom", id: 1 }), { records: { spread: false, run: none } }).listed).toEqual(["Unpaired electron"]);
    expect(menu({ ...target({ selection: "here", drawing: true }), kind: "atom", id: 1 }, { scope: mixedScope, records: { spread: false, run: none } }).listed).toContain("Lay out as a grid");
  });

  it("offers on empty space Paste and Select all, and what the workspace does as a whole - nothing Quick Add puts down", () => {
    const { icons, listed } = menu(target({}), { canvas: [{ name: "New text file", part: "texts", keys: "", run: none }, { name: "Fit to content", part: "drawing", keys: "", run: none, divider: true }] });
    expect(icons).toEqual(["Paste", "Select all"]);
    expect(listed).toEqual(["New text file", "Fit to content"]);
  });

  it("keeps a PDF's page icons in their places, the way on that is not there shown but not to be pressed", () => {
    const pdf = { spread: false, icon: false, onSpread: none, onIcon: none, onRead: none, onNext: none, onNumbers: none, onPages: none, onSave: none };
    const { html } = menu(target({ kind: "pdf", id: 1 }), { pdf });
    expect(html).toMatch(/aria-label="Previous page"[^>]*disabled=""/);
    expect(html).not.toMatch(/aria-label="Next page"[^>]*disabled=""/);
    // (named from round it, as a disabled button is not sent the pointer in every engine; the one to be pressed, from itself)
    expect(html).toMatch(/<span data-tip="Previous page \(←\)"[^>]*><button[^>]*aria-label="Previous page"(?![^>]*data-tip)[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*aria-label="Next page"[^>]*data-tip="Next page \(→\)"/);
  });

  it("offers a PDF's pages spread, some in places of their own, put back in their rows", () => {
    const spread = { spread: true, icon: false, onSpread: none, onIcon: none, onRead: none, onNumbers: none, onPages: none, onSave: none };
    expect(menu(target({ kind: "pdf", id: 1 }), { pdf: spread }).listed).not.toContain("Put pages in rows");
    expect(menu(target({ kind: "pdf", id: 1 }), { pdf: { ...spread, onRows: none } }).listed).toEqual(expect.arrayContaining(["Gather pages", "Put pages in rows"]));
  });

  it("offers words' bold, italic and a list among their icons - pressed in as they are - their size, line spacing and typeface under them, and how their lines lie in one row after", () => {
    const font = <div aria-label="Font rows">rows</div>;
    const words = { font, bold: true, italic: false, list: false, onBold: none, onItalic: none, onList: none };
    const { icons, listed, chosen, html } = menu(target({ kind: "caption", id: 1 }), { captionAlign: { now: "right", set: none }, words, onColour: none });
    expect(icons).toEqual(["Edit text", "Bold", "Italic", "Bullets", "Colour…", "Delete text"]);
    // (the font in the menu itself, under the icons and before the alignment: no card to open first)
    const at = (s: string) => html.indexOf(s);
    expect(at('aria-label="Font rows"')).toBeGreaterThan(at('aria-label="Frequent"'));
    expect(at('aria-label="Font rows"')).toBeLessThan(at('data-choice="Align"'));
    // (raised and lowered letters: the keys', and the menu's of words being written - not here)
    expect(listed).toEqual(["Align"]);
    expect(chosen).toEqual({ Align: "Right" });
    expect(html).toMatch(/aria-label="Bold" aria-pressed="true"/);
    expect(html).toMatch(/aria-label="Italic" aria-pressed="false"/);
  });

  it("offers a shape its colour and Delete as icons - no words: a shape is a shape - and a rectangle's corners, its line and its place among the shapes listed", () => {
    const shape = { onCorners: none, width: 2, onWidth: none, dash: false, onDash: none };
    const { icons, listed, chosen } = menu(target({ kind: "shape", id: 1 }), { shape, onColour: none, onFrontBack: none });
    expect(icons).toEqual(["Colour…", "Delete shape"]);
    expect(listed).toEqual(["Line", "Dashed line", "Corners…", "Bring to front", "Send to back"]);
    expect(chosen).toEqual({ Line: "2 pt" });
    // (as the bonds, as one is made, said so; an ellipse or a line has no corners)
    const plain = menu(target({ kind: "shape", id: 1 }), { shape: { ...shape, width: null, onCorners: undefined } });
    expect(plain.chosen).toEqual({ Line: "As bonds" });
    expect(plain.listed).not.toContain("Corners…");
    // (an arrow is the page's one Arrow, not a shape: its own menu, called so)
    const arrow = menu(target({ kind: "arrow", id: 1 }));
    expect(arrow.html).toContain('aria-label="Arrow"');
    expect(arrow.icons).toContain("Delete arrow");
    // (and the selection a box round it)
    expect(menu(target({ selection: "here", drawing: true }), { onBoxAround: none }).listed).toContain("Box around these");
  });
});

describe("the menu of a molecule in 3D, and of a measurement on one", () => {
  const molecule3d = (extra: object = {}) => ({
    otherLook: { name: "Space-filling", atoms: "space" as const, run: none },
    chosen: 0,
    onMeasure: none,
    onResetTurn: none,
    onTurnOnce: none,
    onCut: none,
    onCopy: none,
    ...extra,
  });
  /** "This molecule": right-clicked off its atoms, on its mark, or on it selected whole - it selected alone. */
  const thisMolecule = { menu: "thing" as const, thing: "This molecule", count: "This molecule", more: false, ofKind: "1 molecule", whole: false };
  const onMolecule = (extra: Partial<Parameters<typeof PartMenu>[0]> = {}) => menu(target({ kind: "molecule3d", id: 1, selection: "here", drawing: false }), { scope: thisMolecule, ...extra });
  /** What makes something of it, and what is offered of every selection: given, as the workspace gives them. */
  const outs = { onAddText: none, onRender: none, magnify: { now: 1, set: none }, onExport: none, onUseAsInput: none, onSlideAround: none, onBoxAround: none };
  /** The menu of the atoms and bonds selected in it, right-clicked on one of them: `chosen` atoms along their path, said as `count`. */
  const onParts = (count: string, chosen: number, at: { atom: number } | { bond: number }, extra: Partial<Parameters<typeof PartMenu>[0]> = {}) =>
    menu(target({ kind: "molecule3d", id: 1, parts3d: true, ...at }), {
      molecule3d: molecule3d({ chosen, onSetChosen: none }),
      scope: { menu: "mixed", thing: count.startsWith("This") ? count : "This atom", count, more: !count.startsWith("This"), ofKind: count, whole: false },
      ...outs,
      ...extra,
    });

  it("on an atom: said so, nothing but what acts on it - its R and S and its number shown - and no icons, nothing of the molecule's", () => {
    const one = onParts("This atom", 1, { atom: 2 }, {
      stereo: { name: "Show R/S of this atom", run: none },
      numbers: { items: [{ name: "Show this atom's number", run: none }], kinds: [{ name: "Atom order", checked: true, run: none }, { name: "Atom map", checked: false, run: none }] },
    });
    expect(one.lines).toEqual(["This atom"]);
    expect(one.icons).toEqual([]);
    expect(one.selIcons).toEqual([]);
    // (the kind of number is the molecule's, so not here; the apostrophe as the page writes it)
    expect(one.listed).toEqual(["Show R/S of this atom", "Show this atom&#x27;s number"]);
    expect(one.html).toContain('aria-label="Atom"');
    expect(one.html).not.toMatch(/[Mm]olecule/);
  });

  it("on two atoms, three and four: their distance, angle or torsion angle measured and set, and nothing else", () => {
    const two = onParts("2 atoms", 2, { atom: 2 });
    expect(two.lines).toEqual(["2 atoms"]);
    expect(two.listed).toEqual(["Measure distance", "Set distance…"]);
    // (a forming bond marked on the two, or its mark taken off: after them, one in the other's place)
    for (const [on, name] of [[false, "Forming bond"], [true, "Remove forming bond"]] as const)
      expect(onParts("2 atoms", 2, { atom: 2 }, { molecule3d: molecule3d({ chosen: 2, onSetChosen: none, forming: { on, run: none } }) }).listed).toEqual(["Measure distance", "Set distance…", name]);
    const three = onParts("3 atoms", 3, { atom: 2 }, { stereo: { name: "Show R/S of 3 atoms", run: none } });
    expect(three.listed).toEqual(["Measure angle", "Set angle…", "Show R/S of 3 atoms"]);
    // (a line between what is measured and what is shown on them)
    expect(three.html).toMatch(/role="separator"[^>]*><\/div><button[^>]*><span>Show R\/S of 3 atoms/);
    const four = onParts("4 atoms", 4, { atom: 2 });
    expect(four.listed).toEqual(["Measure torsion angle", "Set torsion angle…"]);
    expect(four.icons).toEqual([]);
    expect(four.html).toContain('aria-label="Selection"');
    expect(four.html).not.toMatch(/[Mm]olecule/);
  });

  it("on an atom of a PDB entry: the residue, what is near it, its chain, each to be selected, before what is seen of them", () => {
    const row = (name: string) => ({ name, now: "", options: [{ name: "One", on: false, pick: none }] });
    const one = onParts("This atom", 1, { atom: 2 }, { molecule3d: molecule3d({ chosen: 1, select: row("Select"), chains: [row("Atoms of HIS 57")] }) });
    expect(one.listed.filter((x) => /^Select|^Atoms/.test(x))).toEqual(["Select", "Atoms of HIS 57"]);
    // (the molecule's own menu has none: it is selected whole)
    expect(onMolecule({ molecule3d: molecule3d({ select: row("Select") }) }).html).not.toContain('data-choice="Select"');
  });

  it("on an atom of a PDB entry: cut, copied and deleted by themselves, as no other molecule's are", () => {
    const icons = (taken: boolean) => ["Cut", "Copy", "Delete"].filter((name) => onParts("This atom", 1, { atom: 2 }, { molecule3d: molecule3d({ chosen: 1, taken }) }).html.includes(`aria-label="${name}"`));
    expect(icons(true)).toEqual(["Cut", "Copy", "Delete"]);
    expect(icons(false)).toEqual([]);
  });

  it("on a bond: its length measured and set", () => {
    const bond = onParts("This bond", 2, { bond: 0 });
    expect(bond.lines).toEqual(["This bond"]);
    expect(bond.icons).toEqual([]);
    expect(bond.listed).toEqual(["Measure distance", "Set distance…"]);
    expect(bond.html).toContain('aria-label="Bond"');
  });

  it("on an atom or a bond of a PDB entry's ligand: below what acts on it, that ligand's bond orders and hydrogens, each row naming it", () => {
    const numbers = { items: [{ name: "Show this atom's number", run: none }], kinds: [] };
    const orders = { onOrdersFromSmiles: none, onEstimateOrders: none, hydrogensWait: true };
    const unknown = onParts("This atom", 1, { atom: 2 }, { molecule3d: molecule3d({ chosen: 1, ofLigand: true, ...orders }), numbers });
    // (its hydrogens wait for its bond orders: said, and not to be pressed)
    expect(unknown.listed).toEqual([
      "Show this atom&#x27;s number",
      "Ligand&#x27;s bond orders from SMILES…",
      "Estimate ligand&#x27;s bond orders from distances",
      "Add hydrogens to ligand… (needs its bond orders)",
    ]);
    expect(unknown.html).toMatch(/<button[^>]*disabled=""[^>]*><span>Add hydrogens to ligand… \(needs its bond orders\)/);
    expect(unknown.html).toMatch(/role="separator"[^>]*><\/div><button[^>]*><span>Ligand&#x27;s bond orders from SMILES…/);
    expect(unknown.icons).toEqual([]);
    const known = onParts("This bond", 2, { bond: 0 }, { molecule3d: molecule3d({ chosen: 2, ofLigand: true, onAddHydrogens: none }) });
    expect(known.listed).toEqual(["Measure distance", "Add hydrogens to ligand…"]);
    expect(known.html).not.toContain('disabled=""');
    // (on a chain's atom, its chains' hydrogens - as on the entry's own menu)
    expect(onParts("This atom", 1, { atom: 2 }, { molecule3d: molecule3d({ chosen: 1, ofLigand: true, onAddToChains: none }) }).listed).toEqual(["Add hydrogens to chains…"]);
    expect(onMolecule({ molecule3d: molecule3d({ ofLigand: true, onOrdersFromDictionary: none, onAddToChains: none }) }).listed).toEqual(["Reset orientation", "Bond orders from the CCD", "Add hydrogens to chains…"]);
    // (an entry with one ligand: the ligand's and the chains' on the one menu, each by its name)
    expect(onMolecule({ molecule3d: molecule3d({ ofLigand: true, onAddHydrogens: none, onAddToChains: none }) }).listed).toEqual(["Reset orientation", "Add hydrogens to ligand…", "Add hydrogens to chains…"]);
    // (its waters' alone, its chains having theirs)
    expect(onParts("This atom", 1, { atom: 2 }, { molecule3d: molecule3d({ chosen: 1, ofLigand: true, onAddToWaters: none }) }).listed).toEqual(["Add hydrogens to waters…"]);
    expect(onMolecule({ molecule3d: molecule3d({ ofLigand: true, onOrdersFromDictionary: none, onAddToWaters: none }) }).listed).toEqual(["Reset orientation", "Bond orders from the CCD", "Add hydrogens to waters…"]);
    // (or that it is whole without, where they cannot be given theirs - in the same place on both)
    expect(onParts("This atom", 1, { atom: 2 }, { molecule3d: molecule3d({ chosen: 1, ofLigand: true, onWholeWithoutH: none }) }).listed).toEqual(["Complete without hydrogens"]);
    expect(onMolecule({ molecule3d: molecule3d({ ofLigand: true, onOrdersFromDictionary: none, onWholeWithoutH: none }) }).listed).toEqual(["Reset orientation", "Bond orders from the CCD", "Complete without hydrogens"]);
    // (what is the whole entry's stays on its own menu; and of a molecule that is no entry, all of it does)
    expect(onParts("This atom", 1, { atom: 2 }, { molecule3d: molecule3d({ chosen: 1, ofLigand: true, onOrdersFromDictionary: none, onDrawFormula: none }) }).listed).toEqual([]);
    expect(onParts("This atom", 1, { atom: 2 }, { molecule3d: molecule3d({ chosen: 1, ...orders, onWholeWithoutH: none }) }).listed).toEqual([]);
  });

  it("on a PDB entry: its ribbon and its atoms, each a row whose choices open in place - on the entry's own menu, and by name on its atoms'", () => {
    const row = (name: string, now: string) => ({ name, now, options: ["Shown", "Hidden"].map((x) => ({ name: x, on: x === now, pick: none })) });
    const own = onMolecule({ molecule3d: molecule3d({ chains: [row("Ribbon", "Shown"), row("Atoms", "Hidden")] }), ...outs });
    expect(own.chosen).toMatchObject({ Ribbon: "Shown", Atoms: "Hidden" });
    expect(own.listed.slice(0, 3)).toEqual(["Ribbon", "Atoms", "Reset orientation"]);
    const numbers = { items: [{ name: "Show this atom's number", run: none }], kinds: [] };
    const part = onParts("This atom", 1, { atom: 2 }, { molecule3d: molecule3d({ chosen: 1, chains: [row("Atoms of PHE 43", "Hidden"), row("Ribbon of chain A", "")] }), numbers });
    expect(part.listed).toEqual(["Show this atom&#x27;s number", "Atoms of PHE 43", "Ribbon of chain A"]);
    expect(part.html).toMatch(/role="separator"[^>]*><\/div>.{0,200}Atoms of PHE 43/);
    // (its chain's ribbon drawn: its colour, after them)
    const coloured = onParts("This atom", 1, { atom: 2 }, { molecule3d: molecule3d({ chosen: 1, chains: [row("Ribbon of chain A", "Shown")], ribbonColour: { name: "Ribbon colour of chain A…", run: none } }) });
    expect(coloured.listed).toEqual(["Ribbon of chain A", "Ribbon colour of chain A…"]);
  });

  it("on the menu of a molecule whose hydrogens wait for its bond orders: said so, in the place of Add hydrogens…", () => {
    const wait = onMolecule({ molecule3d: molecule3d({ onOrdersFromSmiles: none, onEstimateOrders: none, hydrogensWait: true }) });
    expect(wait.listed).toEqual(["Reset orientation", "Bond orders from SMILES…", "Estimate bond orders from distances", "Add hydrogens… (needs its bond orders)"]);
    expect(wait.html).toMatch(/<button[^>]*disabled=""[^>]*><span>Add hydrogens… \(needs its bond orders\)/);
    // (a PDB entry's: its ligand's, never its chains')
    expect(onMolecule({ molecule3d: molecule3d({ ofLigand: true, onOrdersFromDictionary: none, onAddHydrogens: none }) }).listed).toEqual(["Reset orientation", "Bond orders from the CCD", "Add hydrogens to ligand…"]);
  });

  it("off its atoms or on its mark: \"This molecule\", its look, its turn, cut, copy and Delete as icons, and its rows in groups", () => {
    const m = onMolecule({ molecule3d: molecule3d(), ...outs });
    expect(m.lines).toEqual(["This molecule"]);
    expect(m.icons).toEqual(["Space-filling", "Turn once", "Cut", "Copy", "Delete molecule"]);
    expect(m.selIcons).toEqual([]);
    // (what is offered of every selection - a slide or a box round it - is the selection's menu's, not here)
    expect(m.listed).toEqual(["Reset orientation", "Add text", "Render…", "Magnification", "Export…", "Use as input"]);
    expect(m.html).toContain('aria-label="Molecule"');
    // (nothing measured from it: that is its atoms' menu)
    expect(onMolecule({ molecule3d: molecule3d({ chosen: 3 }) }).listed).toEqual(["Reset orientation"]);
  });

  it("Paleness by share under Show one conformer, ticked while it is so; not there where it is not offered", () => {
    const overlay = { on: true, conformers: true, set: none };
    const ticked = (on: boolean) => {
      const m = onMolecule({ molecule3d: molecule3d({ overlay, overlayByShare: { on, set: none } }) });
      expect(m.listed.slice(0, 2)).toEqual(["Show one conformer", "Paleness by share"]);
      return /aria-label="Chosen"/.test(m.html);
    };
    expect([ticked(true), ticked(false)]).toEqual([true, false]);
    expect(onMolecule({ molecule3d: molecule3d({ overlay }) }).listed).not.toContain("Paleness by share");
    // (there, not to be chosen, and saying why, where copies of one conformer are in the set)
    const cannot = onMolecule({ molecule3d: molecule3d({ overlay, overlayByShare: { why: "copies are among these" } }) });
    expect(cannot.listed.slice(0, 2)).toEqual(["Show one conformer", "Paleness by share"]);
    expect(cannot.html).toContain("copies are among these");
  });

  it("a chip's own menu hides it, last and under a line; one of no molecule on the page is only copied", () => {
    const chip = (more: Partial<MenuTarget>) => menu(target({ kind: "chip", id: 1, copy: { all: "1 / 3", energies: "1\t0.00" }, ...more })).html;
    const html = chip({ onHideChip: none });
    const at = ["Copy energies", "separator", "Hide"].map((w) => html.lastIndexOf(w));
    expect(at[0]).toBeGreaterThan(-1);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    expect(chip({})).not.toContain("Hide");
  });

  it("shows the chip under it again where it is hidden, after its conformers together; none hidden, no row", () => {
    const overlay = { on: false, conformers: true, set: () => {} };
    expect(onMolecule({ molecule3d: molecule3d({ overlay, onShowChip: () => {} }) }).listed.slice(0, 2)).toEqual(["Show all conformers", "Show chip"]);
    expect(onMolecule({ molecule3d: molecule3d({ overlay }) }).listed).not.toContain("Show chip");
  });

  it("holds every row it can have in its groups - shown, turned, made of, conformers, results, made from it - a line above each", () => {
    const m = onMolecule({
      molecule3d: molecule3d({
        overlay: { on: false, conformers: true, set: none },
        overlayByShare: { on: true, set: none },
        framesConformers: { on: true, set: none },
        onTurnLikeDrawing: none,
        onRemake: none,
        onDrawFormula: none,
        onOrdersFromDictionary: none,
        onOrdersFromSmiles: none,
        onEstimateOrders: none,
        onAddHydrogens: none,
        onWholeWithoutH: none,
        onJoinConformers: none,
        stack: { spread: false, run: none },
        lists: [{ name: "Energies", open: none }],
        output: { name: "job.log", show: none },
      }),
      stereo: { name: "Show R/S", run: none },
      numbers: { items: [{ name: "Show atom numbers", run: none }], kinds: [{ name: "Atom order", checked: true, run: none }, { name: "Atom map", checked: false, run: none }] },
      ...outs,
    });
    expect(m.listed).toEqual([
      "Show R/S",
      "Show atom numbers",
      "Numbers",
      "Show all conformers",
      "Paleness by share",
      "Frames are conformers",
      "Reset orientation",
      "Turn like the drawing",
      "Make again from the drawing",
      "Draw as formula",
      "Bond orders from the CCD",
      "Bond orders from SMILES…",
      "Estimate bond orders from distances",
      "Add hydrogens…",
      "Complete without hydrogens",
      "Join as conformers",
      "Lay out as a grid",
      "Energies",
      "Show job.log",
      "Add text",
      "Render…",
      "Magnification",
      "Export…",
      "Use as input",
    ]);
    const after = (name: string) => new RegExp(`role="separator"[^>]*></div><button[^>]*><span>${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    for (const first of ["Reset orientation", "Make again from the drawing", "Join as conformers", "Energies", "Add text"]) expect(m.html).toMatch(after(first));
    expect(m.html).not.toMatch(after("Show R/S"));
    expect(m.html).not.toMatch(after("Bond orders from the CCD"));
    expect(m.chosen).toMatchObject({ Numbers: "Atom order", Magnification: "100 %" });
  });

  it("several selected: the rows of a selection of several molecules, as before", () => {
    const scope = { menu: "mixed" as const, thing: "This molecule", count: "2 molecules", more: true, ofKind: "2 molecules", whole: false };
    const m = menu(target({ kind: "molecule3d", id: 1, selection: "here", drawing: false }), { scope, molecule3d: molecule3d(), ...outs });
    expect(m.lines).toEqual(["2 molecules"]);
    expect(m.icons).toEqual(["Space-filling", "Turn once", "Cut", "Copy", "Delete selection"]);
    expect(m.listed).toEqual(["Reset orientation", "Add text", "Render…", "Magnification", "Export…", "Use as input", "Slide around these", "Box around these"]);
  });

  it("offers its magnification in one row, saying the one it is shown at - its true size among the choices", () => {
    expect(onMolecule({ molecule3d: molecule3d(), magnify: { now: 1, set: none } }).chosen).toEqual({ Magnification: "100 %" });
    expect(onMolecule({ molecule3d: molecule3d(), magnify: { now: 1.5, set: none } }).chosen).toEqual({ Magnification: "150 %" });
    expect(onMolecule({ molecule3d: molecule3d(), magnify: { now: 1.5, set: none } }).listed).not.toContain("Back to 100 %");
    expect(onMolecule({ molecule3d: molecule3d() }).listed).not.toContain("Magnification");
  });

  it("offers to set a measurement right-clicked, where it can be set", () => {
    const t = target({ kind: "measure3d", id: 1, measure: 1 });
    expect(menu(t, { measure3d: { atoms: 2, onSet: none } })).toMatchObject({ icons: ["Delete measurement"], listed: ["Set distance…"] });
    expect(menu(t).listed).toEqual([]);
  });
});

describe("the menu of a PDF", () => {
  const pdf = { spread: false, icon: false, onSpread: none, onIcon: none, onRead: none, onNext: none, onNumbers: none, onPages: none, onSave: none };
  /** Its menu where nothing is picked on it: its pages, and it as a file. */
  const PAGES = ["Spread pages", "Page numbers…", "Pages…", "Save as PDF…"];
  /** The keys a row shows, by its name. */
  const keysOf = (html: string, name: string) => html.match(new RegExp(`<span>${name}</span><kbd[^>]*>([^<]*)</kbd>`))?.[1];

  it("with nothing picked on it: its page icons, Delete, and its pages and it as a file, in groups", () => {
    const m = menu(target({ kind: "pdf", id: 1 }), { pdf });
    expect(m.icons).toEqual(["Read", "Previous page", "Next page", "Minimize to an icon", "Delete PDF"]);
    expect(m.listed).toEqual(PAGES);
    expect(m.html).toMatch(/role="separator"[^>]*><\/div><button[^>]*><span>Save as PDF…/);
  });

  it("with words selected: Copy words first, with its key - the key copies them - and what they hold read as structures", () => {
    const m = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, onCopy: none, onStructures: none } });
    expect(m.listed).toEqual(["Copy words", "3D structures", ...PAGES]);
    expect(keysOf(m.html, "Copy words")).toMatch(/C$/);
  });

  it("with structures picked: copied and put on the page, named so - no key, which does not copy them", () => {
    const m = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, onCopyStructures: none, onPutStructures: none } });
    expect(m.listed).toEqual(["Copy structures", "Put structures on the page", ...PAGES]);
    expect(keysOf(m.html, "Copy structures")).toBe("");
    // (words and structures are never picked at once; given both, the key is on the words alone)
    const both = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, onCopy: none, onCopyStructures: none, onPutStructures: none } });
    expect(both.listed.slice(0, 3)).toEqual(["Copy words", "Copy structures", "Put structures on the page"]);
    expect(keysOf(both.html, "Copy words")).toMatch(/C$/);
    expect(keysOf(both.html, "Copy structures")).toBe("");
  });

  it("with a box drawn: its picture copied and put on the page, named so, and read as a structure", () => {
    const m = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, onCopyBox: none, onPutBox: none, onStructures: none }, onReadStructure: none });
    expect(m.listed).toEqual(["Copy picture", "Put picture on the page", "Read as structure", "3D structures", ...PAGES]);
  });

  it("holds every row it can have in its groups: what is picked, what is read, its pages, it as a file", () => {
    const m = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, onCopy: none, onStructures: none, onCompounds: none, onRows: none, onWrite: none, onPrint: none, spread: true } });
    expect(m.listed).toEqual(["Copy words", "3D structures", "Compounds as a set", "Gather pages", "Put pages in rows", "Page numbers…", "Pages…", "Write on it", "Save as PDF…", "Print…"]);
    for (const first of ["3D structures", "Gather pages", "Save as PDF…"]) expect(m.html).toMatch(new RegExp(`role="separator"[^>]*></div><button[^>]*><span>${first}`));
    // (spread, its pages are not turned)
    expect(m.icons).toEqual(["Read", "Minimize to an icon", "Delete PDF"]);
  });

  it("offers Print… greyed where its author does not allow printing - why is in the manual, not on the menu", () => {
    const allowed = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, onPrint: none } });
    expect(allowed.listed.slice(-2)).toEqual(["Save as PDF…", "Print…"]);
    expect(allowed.html).not.toMatch(/<button[^>]*disabled=""[^>]*><span>Print…/);
    const refused = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, onPrint: none, printNot: true } });
    expect(refused.listed.slice(-1)).toEqual(["Print…"]);
    expect(refused.html).toMatch(/<button[^>]*disabled=""[^>]*><span>Print…<\/span>/);
    // (printing is offered where the PDF's pages can be printed)
    expect(menu(target({ kind: "pdf", id: 1 }), { pdf }).listed).not.toContain("Print…");
  });

  it("selected on the page: cut and copied beside its icons, Delete last; several selected, made one from the selection's rows", () => {
    const one = menu(target({ kind: "pdf", id: 1, selection: "here" }), { pdf, onCombinePdfs: none, onExport: none, onSlideAround: none });
    expect(one.icons).toEqual(["Read", "Previous page", "Next page", "Minimize to an icon", "Delete PDF"]);
    expect(one.selIcons).toEqual(["Cut", "Copy"]);
    expect(one.rows).toEqual([["Read", "Previous page", "Next page", "Minimize to an icon", "Cut", "Copy", "Delete PDF"]]);
    // (nothing of a selection's: no new PDF of one, no slide round it)
    expect(one.listed).toEqual(PAGES);
    const scope = { menu: "mixed" as const, thing: "This PDF", count: "2 PDFs", more: true, ofKind: "2 PDFs", whole: false };
    const two = menu(target({ kind: "pdf", id: 1, selection: "here" }), { pdf, scope, onCombinePdfs: none, onPdfsCompounds: none });
    // (what is read from them - one table of their compounds - before a new PDF of them)
    expect(two.listed.filter((n) => n === "Compounds as a set" || n === "Combine into one PDF")).toEqual(["Compounds as a set", "Combine into one PDF"]);
  });

  it("right-clicked on a link: the link's row first - Open link, its address its tip, or Go to page 3 - a rule under it; none elsewhere", () => {
    const run = vi.fn();
    const web = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, link: { name: "Open link", tip: "https://example.com/", run } } });
    expect(web.listed).toEqual(["Open link", ...PAGES]);
    expect(web.html).toMatch(/<button[^>]*data-tip="https:\/\/example.com\/"[^>]*><span>Open link<\/span>/);
    expect(web.html).toMatch(/<span>Open link<\/span>.*?role="separator"[^>]*><\/div><button[^>]*><span>Spread pages/);
    // (a place in the PDF: its page named, no tip; the icons as they were)
    const inside = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, link: { name: "Go to page 3", run } } });
    expect(inside.listed).toEqual(["Go to page 3", ...PAGES]);
    expect(inside.html).not.toMatch(/<button[^>]*data-tip=[^>]*><span>Go to page 3/);
    expect(inside.icons).toEqual(["Read", "Previous page", "Next page", "Minimize to an icon", "Delete PDF"]);
    // (with words selected on it too: the link still first, then what is picked)
    const words = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, onCopy: none, link: { name: "Open link", tip: "https://example.com/", run } } });
    expect(words.listed.slice(0, 2)).toEqual(["Open link", "Copy words"]);
    // (selected on the page with more: still there, first)
    const scope = { menu: "mixed" as const, thing: "This PDF", count: "2 PDFs", more: true, ofKind: "2 PDFs", whole: false };
    expect(menu(target({ kind: "pdf", id: 1, selection: "here" }), { pdf: { ...pdf, link: { name: "Open link", run } }, scope }).listed[0]).toBe("Open link");
    expect(run).not.toHaveBeenCalled();
  });
});

describe("the menu of a picture, a film, a text's sheet, a slide and writing by hand", () => {
  const picture = { film: false, playing: null, onPlay: none, onSave: none };

  it("a picture: cut, copied - for Meno and other programs alike - and deleted as icons; saved, read and its PDF shown, listed", () => {
    const m = menu(target({ kind: "picture", id: 1, selection: "here" }), { picture, onReadStructure: none, onShowSource: none, onExport: none, onBoxAround: none });
    expect(m.icons).toEqual(["Delete picture"]);
    expect(m.selIcons).toEqual(["Cut", "Copy"]);
    expect(m.listed).toEqual(["Save picture…", "Read as structure", "Show in the PDF"]);
    expect(menu(target({ kind: "picture", id: 1, selection: "here" }), { picture }).listed).toEqual(["Save picture…"]);
  });

  it("a film: saved, and played or paused where it lies", () => {
    const m = menu(target({ kind: "picture", id: 1, selection: "here" }), { picture: { ...picture, film: true, playing: true } });
    expect(m.selIcons).toEqual(["Cut", "Copy"]);
    expect(m.listed).toEqual(["Save film…", "Pause"]);
    expect(menu(target({ kind: "picture", id: 1, selection: "here" }), { picture: { ...picture, film: true, playing: false } }).listed).toEqual(["Save film…", "Play"]);
  });

  it("a text's sheet that holds coordinates: read, made an icon, cut, copied and deleted as icons; its structures and its table listed", () => {
    const text = { icon: false, onRead: none, onIcon: none, onStructures: none, onTable: none };
    const m = menu(target({ kind: "text", id: 1, selection: "here" }), { text, onExport: none, onSlideAround: none });
    expect(m.rows).toEqual([["Read", "Minimize to an icon", "Cut", "Copy", "Delete text"]]);
    expect(m.listed).toEqual(["3D structures", "Put on the page as a table"]);
    expect(menu(target({ kind: "text", id: 1, selection: "here" }), { text: { ...text, icon: true, onStructures: undefined, onTable: undefined } }).listed).toEqual([]);
  });

  it("a slide: its talk's icons, cut, copied and deleted; put beside its copy, its shape in one row, what is on it selected, its steps listed, it exported, and all the slides written as a PDF", () => {
    const slide = { onPresent: none, onLater: none, onDuplicate: none, around: false, onAround: none, standard: false, onShape: none, onSelectOn: none, onSteps: none, onPdf: none };
    const m = menu(target({ kind: "slide", id: 1, selection: "here" }), { slide, onExport: none, onSlideAround: none, onBoxAround: none });
    expect(m.icons).toEqual(["Present from here", "Earlier in the talk", "Later in the talk", "Show the page around it", "Delete slide"]);
    expect(m.selIcons).toEqual(["Cut", "Copy"]);
    expect(m.listed).toEqual(["Duplicate", "Shape", "Select what is on it", "Steps", "Export…", "Slides as PDF…"]);
    expect(m.chosen).toEqual({ Shape: "16:9" });
    expect(menu(target({ kind: "slide", id: 1, selection: "here" }), { slide: { ...slide, standard: true } }).chosen).toEqual({ Shape: "4:3" });
  });

  it("a print frame: its paper in one row and a journal's column in the next, the one it is said; printed and exported", () => {
    const frame = { onPaper: none, onPrint: none, onSelectOn: none };
    const at = target({ kind: "slide", id: 1, selection: "here" });
    const m = menu(at, { printFrame: { ...frame, paper: { width: 178 } }, onExport: none });
    expect(m.listed).toEqual(["Print…", "Paper", "Column", "Select what is on it", "Export…"]);
    expect(m.chosen).toEqual({ Paper: "", Column: "178 mm" });
    const paper = menu(at, { printFrame: { ...frame, paper: { size: "a4" } }, onExport: none });
    expect([paper.chosen, paper.listed.includes("Export…")]).toEqual([{ Paper: "A4 portrait", Column: "" }, false]);
  });

  it("writing by hand: its colour, cut, copied and deleted, as icons", () => {
    const m = menu(target({ kind: "ink", id: 1, selection: "here" }), { onColour: none, onExport: none });
    expect(m.rows).toEqual([["Colour…", "Cut", "Copy", "Delete writing"]]);
    expect(m.listed).toEqual([]);
  });
});

describe("the menu of a conversation, right-clicked on its frame", () => {
  const scope = { menu: "thing" as const, thing: "This conversation", count: "This conversation", more: false, ofKind: "1 conversation", whole: false };
  it("says so, and offers what a click and the key do there: read in the column, deleted", () => {
    const m = menu(target({ kind: "conversation", id: 1 }), { scope, conversation: { onRead: none, talking: false } });
    expect(m.lines).toEqual(["This conversation"]);
    expect(m.icons).toEqual(["Read", "Delete conversation"]);
    expect(m.selIcons).toEqual([]);
    expect(m.listed).toEqual([]);
    expect(m.html).toContain('aria-label="Conversation"');
    expect(m.html).not.toMatch(/aria-label="Delete conversation"[^>]*disabled=""/);
  });
  it("while it talks, not deleted - as the key does not", () => {
    const m = menu(target({ kind: "conversation", id: 1 }), { scope, conversation: { onRead: none, talking: true } });
    expect(m.html).toMatch(/aria-label="Delete conversation"[^>]*disabled=""/);
  });
});

describe("a menu's rules", () => {
  it("are drawn only between items shown: never first, never two together, never last - a group left empty draws none", async () => {
    const { withRules } = await import("./menuRules");
    const rules = (items: { name: string; divider?: boolean }[]) => withRules(items).map((i) => (i.divider ? `| ${i.name}` : i.name));
    expect(rules([{ name: "a", divider: true }, { name: "b" }, { name: "c", divider: true }])).toEqual(["a", "b", "| c"]);
    expect(rules([])).toEqual([]);
    // (a group whose items are all left out: nothing of it, not its rule)
    expect(rules([{ name: "a" }, ...[].map((name: string) => ({ name, divider: true })), { name: "b", divider: true }])).toEqual(["a", "| b"]);
  });

  it("puts no rule under the row of icons, nor at the top of a menu with none, whatever a menu's first listed item says", () => {
    // (on empty space, a workspace in a document's object: the first command listed begins a group)
    const m = menu(target({}), { canvas: [{ name: "Fit to content", part: "drawing", keys: "", run: none, divider: true }, { name: "Styles…", part: "drawing", keys: "", run: none, divider: true }] });
    expect(m.listed).toEqual(["Fit to content", "Styles…"]);
    const rest = m.html.replace(/<div role="group" aria-label="Frequent".*?<\/div>/, "");
    expect(rest.indexOf('role="separator"')).toBeGreaterThan(rest.indexOf("Fit to content"));
    expect(rest.match(/role="separator"/g)).toHaveLength(1);
    // (a molecule in 3D whose first listed item begins a group: its rule not drawn under the icons)
    const m3 = menu(target({ kind: "molecule3d", id: 1 }), {
      molecule3d: { otherLook: { name: "Ball and stick", atoms: "balls", run: none }, onResetTurn: none, onTurnOnce: none, onRemake: none, onCut: none, onCopy: none } as never,
    });
    const listed3 = m3.html.replace(/<div role="group" aria-label="Frequent".*?<\/div>/, "");
    const first = listed3.indexOf('role="menuitem"');
    expect(first).toBeGreaterThan(-1);
    expect(listed3.slice(0, first)).not.toContain('role="separator"');
  });
});

describe("a set's menu", () => {
  it("opens a large result set as a table in the column, first - and offers it for no other set", () => {
    const set = target({ kind: "set", id: 4 });
    const large = menu(set, { onOpenAsTable: none, keepInFile: { kept: true, set: none } }).listed;
    expect(large[0]).toBe("Open as a table");
    expect(menu(set, { keepInFile: { kept: true, set: none } }).listed).not.toContain("Open as a table");
  });

  it("offers a result set wired on - held off the page, or shown - to be shown on the page, first; and no other set", () => {
    const set = target({ kind: "set", id: 4 });
    expect(menu(set, { shownOnPage: { shown: false, set: none }, onOpenAsTable: none }).listed.slice(0, 2)).toEqual(["Show on the page", "Open as a table"]);
    expect(menu(set).listed).not.toContain("Show on the page");
  });

  it("cleans up a set's structures, above its table - with the key where the key does the same, and only where it holds any", () => {
    const set = target({ kind: "set", id: 4 });
    const own = menu(set, { setCleanUp: { run: none, key: true }, onOpenAsTable: none, onSaveProcedure: none });
    expect(own.listed).toEqual(["Clean up its structures", "Open as a table", "Save as procedure…"]);
    expect(own.html).toMatch(/Clean up its structures<\/span><kbd[^>]*>(⇧⌘K|Ctrl\+Shift\+K)</);
    // (something else selected: the key acts on that)
    expect(menu(set, { setCleanUp: { run: none, key: false } }).html).not.toMatch(/⇧⌘K|Ctrl\+Shift\+K/);
    expect(menu(set, { onOpenAsTable: none }).listed).not.toContain("Clean up its structures");
  });

  it("writes out what a set holds, beside its table - and only where there is anything to write", () => {
    const set = target({ kind: "set", id: 4 });
    expect(menu(set, { onOpenAsTable: none, onExport: none, onSaveProcedure: none }).listed).toEqual(["Open as a table", "Export…", "Save as procedure…"]);
    expect(menu(set, { onOpenAsTable: none, onExport: undefined }).listed).not.toContain("Export…");
  });

  it("offers on a wire from a result set held off the page to show its results, and Delete wire still", () => {
    const wire = target({ kind: "wire", id: 9 });
    const held = menu(wire, { shownOnPage: { shown: false, set: none } });
    expect([...held.listed, ...held.icons]).toEqual(expect.arrayContaining(["Show its results on the page", "Delete wire"]));
    const plain = menu(wire);
    expect([...plain.listed, ...plain.icons]).not.toContain("Show its results on the page");
  });

  it("says what goes with a set that holds its molecules itself, before it is deleted", () => {
    const set = target({ kind: "set", id: 7 });
    // (in words, listed - not an icon whose name shows only on hover)
    const own = menu(set, { setHoldsOwn: "118 molecules" });
    expect([own.icons, own.listed[own.listed.length - 1]]).toEqual([[], "Delete set and the 118 molecules it holds"]);
    const plain = menu(set);
    expect([plain.icons, plain.listed.some((n) => n.includes("it holds"))]).toEqual([["Delete set"], false]);
  });
});

describe("an arrow's menu and its atom map", () => {
  const arrowMenu = (atomMap?: object, own: object = {}) =>
    menu(target({ kind: "arrow", id: 1 }), {
      arrow: {
        kind: null,
        setKind: none,
        heads: 1,
        setHeads: none,
        full: false,
        setFull: none,
        dash: false,
        setDash: none,
        weight: "regular",
        setWeight: none,
        ...(atomMap ? { atomMap } : {}),
        ...own,
      } as never,
    });
  it("puts text over it by a row beside the head and the step it can have", () => {
    const own = { onAddHead: none, onAddStep: none, onAddText: none };
    const { listed } = arrowMenu(undefined, own);
    const at = listed.indexOf("Add a head");
    expect(listed.slice(at, at + 3)).toEqual(["Add a head", "Add a reaction step", "Add text"]);
  });

  const map = (over: object = {}) => ({ standing: "none", shown: false, maps: 0, chosen: 0, onMake: none, onShow: none, onOther: none, onExport: none, ...over });

  it("makes the map of an arrow that means a reaction, and has none for one that does not", () => {
    expect(arrowMenu(map()).listed).toContain("Atom map");
    // (an arrow that means none is given no map at all: its menu has no such row - nothing disabled to teach a rule)
    expect(arrowMenu().listed).not.toContain("Atom map");
  });

  it("says a map from before is not a reaction's now, and takes it off - nothing else of it", () => {
    const listed = arrowMenu(map({ standing: "refused", onRemove: none })).listed;
    expect(listed).toContain("Not a reaction now");
    expect(listed).toContain("Remove map");
    expect(listed).not.toContain("Atom map");
    expect(listed).not.toContain("Hide atom map");
    expect(listed).not.toContain("Show atom map");
  });
});

describe("an arrow's menu and its scheme's numbers", () => {
  const arrow = { kind: null, setKind: none, heads: 1, setHeads: none, full: false, setFull: none, dash: false, setDash: none, weight: "regular", setWeight: none };
  const listed = (over: object) => menu(target({ kind: "arrow", id: 1 }), { arrow: { ...arrow, ...over } as never }).listed;

  it("numbers the compounds where its scheme has them, before the arrow's style; nothing where it has none", () => {
    const offered = listed({ numberCompounds: { from: 1, run: none } });
    expect(offered).toContain("Number compounds");
    expect(offered.indexOf("Number compounds")).toBe(offered.indexOf("Arrow style…") - 1);
    expect(listed({})).not.toContain("Number compounds");
  });

  it("offers one more step among what the arrow itself is given, after its heads; none where it has no starting material", () => {
    const offered = listed({ onAddHead: none, onAddStep: none });
    expect(offered.indexOf("Add a reaction step")).toBe(offered.indexOf("Add a head") + 1);
    expect(listed({ onAddHead: none })).not.toContain("Add a reaction step");
  });

  it("opens no field for the first number until the item is pressed: none as the menu opens", () => {
    const html = menu(target({ kind: "arrow", id: 1 }), { arrow: { ...arrow, numberCompounds: { from: 5, run: none } } as never }).html;
    expect(html).not.toContain('aria-label="Start at"');
  });
});

describe("the right-click's one rule (docs/EDITOR-2D.md, *Selecting*)", () => {
  const atomHere = (scope: MenuScope) => ({ ...target({ selection: "here", drawing: true }), kind: "atom" as const, id: 1, scope });

  it("on an atom selected alone - as a right-click on it leaves it - is the atom's menu, 'This atom': its own icons, no cut or copy - a part of a structure, its keys do that - and nothing of the selection's", () => {
    const t = atomHere({ menu: "thing", thing: "This atom", count: "This atom", more: false, ofKind: "1 atom", whole: false });
    const m = menu(t, { scope: t.scope, onColour: none, onExport: none, onSlideAround: none, onBoxAround: none });
    expect(m.lines).toEqual(["This atom"]);
    expect(m.icons).toEqual(["Charge one up", "Charge one down", "Colour…", "Delete atom"]);
    expect(m.selIcons).toEqual([]);
    expect(m.listed).toEqual(["Unpaired electron"]);
    expect(m.html).toContain('aria-label="Atom"');
    expect(m.html).toContain("min-width:240px");
  });

  it("on an atom selected with others of its kind alone is the atom's menu acting on all of them: plain names, the first line counting them, Delete just that", () => {
    const t = atomHere({ menu: "kind", thing: "This atom", count: "3 atoms", more: true, ofKind: "3 atoms", whole: false });
    const m = menu(t, { scope: t.scope, onColour: none, onExport: none });
    expect(m.lines).toEqual(["3 atoms"]);
    expect(m.icons).toEqual(["Charge one up", "Charge one down", "Colour…", "Delete"]);
    expect(m.selIcons).toEqual([]);
    expect(m.listed).toEqual(["Unpaired electron"]);
    // (and its key, + : it acts on them all as the item does)
    expect(m.html).toContain('data-tip="Charge one up (+)"');
    expect(m.html).toContain('aria-label="Atom"');
  });

  it("on a metal of six donors selected alone ends with how they stand as drawn, a line that is not pressed; on several atoms it is not there", () => {
    const donorsSaid = "Octahedron; mirror image not stated";
    const t = atomHere({ menu: "thing", thing: "This atom", count: "This atom", more: false, ofKind: "1 atom", whole: false });
    const m = menu(t, { scope: t.scope, donorsSaid });
    expect(m.listed).toEqual(["Unpaired electron", donorsSaid]);
    expect(m.html).toMatch(/<button[^>]*disabled=""[^>]*><span>Octahedron; mirror image not stated/);
    // (as it is on the metal of a structure selected whole)
    expect(onStructure({ donorsSaid }).listed).toContain(donorsSaid);
    const more = atomHere({ menu: "kind", thing: "This atom", count: "3 atoms", more: true, ofKind: "3 atoms", whole: false });
    expect(menu(more, { scope: more.scope, donorsSaid }).listed).not.toContain(donorsSaid);
  });

  it("on an atom selected with things of other kinds is the menu it was: its own items named for the atoms they reach, the selection's beside them", () => {
    const t = atomHere(mixedScope);
    const m = menu(t, { scope: t.scope, onColour: none });
    expect(m.lines).toEqual(["3 atoms, 2 bonds"]);
    expect(m.icons).toEqual(["Charge one up on 3 atoms", "Charge one down on 3 atoms", "Clean up these structures", "3D structures", "Colour…", "Delete selection"]);
    expect(m.selIcons).toEqual(["Cut", "Copy"]);
    expect(m.listed).toContain("Unpaired electron on 3 atoms");
    expect(m.listed).toContain("Copy as SMILES");
    expect(m.listed).not.toContain("Select this structure");
    expect(m.html).toContain('data-tip="Charge one up on 3 atoms (+)"');
  });

  it("on a shape selected with more is the shape's menu under one line counting the selection: its own items reaching the shapes selected, Delete the selection", () => {
    const shape = { onCorners: none, width: 2, onWidth: none, dash: false, onDash: none };
    const scope = { menu: "mixed" as const, thing: "This shape", count: "2 atoms, 1 shape", more: true, ofKind: "1 shape", whole: false };
    const m = menu({ ...target({ selection: "here", drawing: true }), kind: "shape", id: 1 }, { scope, shape, onColour: none, onFrontBack: none });
    expect(m.lines).toEqual(["2 atoms, 1 shape"]);
    expect(m.icons).toEqual(["Colour…", "Delete selection"]);
    expect(m.selIcons).toEqual(["Cut", "Copy"]);
    // (one line: the shape's colour, then cut and copy, Delete at the right end)
    expect(m.rows).toEqual([["Colour…", "Cut", "Copy", "Delete selection"]]);
    expect(m.listed).toEqual(["Line", "Dashed line", "Corners…", "Copy as SMILES", "Bring to front", "Send to back", "Turn over left to right", "Turn over top to bottom", "Save as abbreviation…", "Save as template…"]);
  });
});

describe("a structure drawn as a Fischer projection", () => {
  it("is offered Read as Fischer projection where it is so drawn, and not where it is not - on the structure's menu", () => {
    expect(onStructure({ fischer: { run: none } }).listed).toEqual(["Read as Fischer projection", ...SELECTION_ROWS]);
    expect(onStructure().listed).not.toContain("Read as Fischer projection");
    expect(menu(target({ kind: "atom", id: 1 }), { fischer: { run: none } }).listed).not.toContain("Read as Fischer projection");
  });
});

describe("a menu's icons on one line", () => {
  it("holds the fullest menu found - an atom selected with things of other kinds, with its arrows - on one line, the menu as wide as they need", () => {
    const t = { ...target({ selection: "here", drawing: true }), kind: "atom" as const, id: 1, scope: mixedScope };
    const m = menu(t, { scope: t.scope, onColour: none, onPush: none });
    expect(m.rows).toHaveLength(1);
    expect(m.rows[0]).toHaveLength(MENU_ICONS_MOST);
    expect(m.rows[0][MENU_ICONS_MOST - 1]).toBe("Delete selection");
    expect(m.html).toContain(`min-width:${ICONS_WIDEST + 10}px`);
  });

  it("keeps a menu of few icons at its least width, 240 px", () => {
    const m = menu({ ...target({ selection: "here", drawing: true }), kind: "shape", id: 1 }, { scope: { menu: "mixed", thing: "This shape", count: "2 atoms, 1 shape", more: true, ofKind: "1 shape", whole: false }, onColour: none, shape: { onCorners: none, width: 2, onWidth: none, dash: false, onDash: none } });
    expect(m.html).toContain("min-width:240px");
  });
});

describe("the menu of whole structures selected (docs/EDITOR-2D.md, *What a right-click gives*)", () => {
  const sets = ["Charge one up", "Charge one down", "Edit label", "Chain from here", "Unpaired electron", "Single bond", "Double bond", "Triple bond", "Wedge", "Hashed wedge", "More kinds of bond", "In front", "Behind", "Electron-pushing arrow", "Fishhook arrow", "Arrow between atoms"];
  const extra = { onColour: none, onEditLabel: none, onChain: none, onPush: none, onLink: none, bondKind: { current: "single" as const, choose: none }, crossing: { front: false, behind: false, onFront: none, onBehind: none } };
  const all = { onAddText: none, onExport: none, onSlideAround: none, onBoxAround: none, onUseAsInput: none };

  it("on an atom of one is the structure's, 'This structure': its icons, then cut and copy, Delete at the end - and its rows, then the selection's", () => {
    const m = onStructure({ ...extra, ...all });
    expect(m.lines).toEqual(["This structure"]);
    expect(m.rows).toEqual([["Clean up this structure", "3D structure", "Colour…", "Cut", "Copy", "Delete structure"]]);
    expect(m.selIcons).toEqual(["Cut", "Copy"]);
    expect(m.listed).toEqual(["Add text", "Copy as SMILES", "Export…", "Turn over left to right", "Turn over top to bottom", "Slide around this", "Box around this", "Use as input", "Save as abbreviation…", "Save as template…"]);
    expect(m.html).toContain('aria-label="Structure"');
    for (const name of sets) expect([...m.icons, ...m.listed]).not.toContain(name);
  });

  it("on a bond of one is the same menu, nothing of the bond's", () => {
    const atom = onStructure({ ...extra, ...all });
    const bond = onStructure({ ...extra, ...all }, "This structure", "bond");
    expect([bond.rows, bond.listed]).toEqual([atom.rows, atom.listed]);
  });

  it("of two is theirs, '2 structures', each row named for them; the rows about one structure left out", () => {
    const m = onStructure({ ...extra, ...all, fischer: { run: none }, parts: { onJoin: none, onSeparate: none }, records: { spread: false, run: none } }, "2 structures");
    expect(m.lines).toEqual(["2 structures"]);
    expect(m.rows).toEqual([["Clean up these structures", "3D structures", "Colour…", "Cut", "Copy", "Delete"]]);
    expect(m.listed).toEqual(["Make one structure", "Copy as SMILES", "Export…", "Turn over left to right", "Turn over top to bottom", "Slide around these", "Box around these", "Use as input", "Save as abbreviation…", "Save as template…"]);
  });

  it("of two offers them as a table right under Use as input, in its group; of one, none", () => {
    const m = onStructure({ ...all, onSelectionAsTable: none }, "2 structures");
    expect(m.listed.slice(m.listed.indexOf("Use as input"))).toEqual(["Use as input", "Open as a table", "Save as abbreviation…", "Save as template…"]);
    expect(onStructure({ ...all }).listed).not.toContain("Open as a table");
  });

  it("on the page beside them is the same menu, Paste first - nothing of the page's own", () => {
    const scope = { menu: "structure" as const, thing: "This structure", count: "This structure", more: true, ofKind: "", whole: true };
    const page = menu(target({ selection: "here", drawing: true }), { ...all, scope, canvas: [{ name: "Fit to content", part: "drawing", keys: "", run: none }] });
    expect(page.lines).toEqual(["This structure"]);
    expect(page.rows).toEqual([["Paste", "Clean up this structure", "3D structure", "Cut", "Copy", "Delete structure"]]);
    expect(page.listed).toEqual(["Add text", "Copy as SMILES", "Export…", "Turn over left to right", "Turn over top to bottom", "Slide around this", "Box around this", "Use as input", "Save as abbreviation…", "Save as template…"]);
    expect(page.html).toContain('aria-label="Structure"');
  });

  it("is the same menu as before where the selection is of several kinds", () => {
    const m = menu({ ...target({ selection: "here", drawing: true }), kind: "atom", id: 1 }, { ...extra, scope: mixedScope });
    expect(m.icons).toEqual(["Charge one up on 3 atoms", "Charge one down on 3 atoms", "Clean up these structures", "3D structures", "Electron-pushing arrow", "Fishhook arrow", "Arrow between atoms", "Colour…", "Delete selection"]);
    expect(m.listed).toContain("Edit label");
    expect(m.listed).toContain("Chain from here");
  });
});

describe("the Label weight row (docs/EDITOR-2D.md, *Label weight*)", () => {
  const labelWeight = { bold: true, names: ["Regular", "Bold"] as [string, string], set: none };
  const bondKind = { current: "single" as const, choose: none };
  const magnify = { now: 1, set: none };
  const parts = { menu: "parts" as const, thing: "This atom", count: "3 atoms, 2 bonds", more: true, ofKind: "3 atoms", whole: false };

  it("is where the thing's look is set: beside a label's side, a part's or a structure's magnification, a ring's colour", () => {
    const atom = menu(target({ kind: "atom", id: 1 }), { onEditLabel: none, onChain: none, labelSide: { now: null, sides: ["left"], set: none }, labelWeight });
    expect(atom.listed).toEqual(["Edit label", "Label side", "Label weight", "Chain from here", "Unpaired electron"]);
    expect(atom.chosen["Label weight"]).toBe("Bold");
    const part = menu(target({ kind: "atom", id: 1, selection: "here", drawing: true }), { scope: parts, bondKind, magnify, labelWeight: { ...labelWeight, bold: null } });
    expect(part.listed).toEqual(["Unpaired electron", "Magnification", "Label weight"]);
    expect(part.chosen["Label weight"]).toBe("Mixed");
    expect(onStructure({ magnify, labelWeight: { ...labelWeight, bold: false } }).chosen).toEqual({ Magnification: "100 %", "Label weight": "Regular" });
    expect(menu({ ...target({ kind: "ring", id: 1 }), ring: "1-2-3-4-5-6" }, { onColour: none, asChair: { run: none }, labelWeight }).listed).toEqual(["Label weight", "Draw as chair"]);
    expect(menu({ ...target({ selection: "here", drawing: true }), kind: "atom", id: 1 }, { scope: mixedScope, magnify, labelWeight }).chosen).toEqual({ Magnification: "100 %", "Label weight": "Bold" });
  });

  it("is not there where no label is, nor on a bond", () => {
    expect(menu(target({ kind: "atom", id: 1 }), { onEditLabel: none }).listed).not.toContain("Label weight");
    expect(menu(target({ kind: "bond", id: 2 }), { bondKind }).listed).not.toContain("Label weight");
  });
});

describe("a thing's menu holds only its own rows (docs/EDITOR-2D.md, *What a right-click gives*)", () => {
  // (what the selection's menu offers, given each time: none of it may show on a thing's own menu)
  const selection = { onExport: none, onSlideAround: none, onBoxAround: none, onUseAsInput: none, onAddText: none };
  // (one thing right-clicked, selected alone by it: its menu, its first line naming it)
  const one = (kind: MenuTarget["kind"], thing: string) => [target({ kind, id: 1, selection: "here", drawing: false }), { scope: { menu: "thing" as const, thing, count: thing, more: false, ofKind: "", whole: false } }] as const;

  it("an atom: charges, the arrows from it, colour, Delete; its label, chain and electron listed", () => {
    const m = menu(target({ kind: "atom", id: 1 }), { ...selection, onColour: none, onEditLabel: none, onChain: none, onPush: none, onLink: none, onCleanUpPart: undefined });
    expect(m.icons).toEqual(["Charge one up", "Charge one down", "Electron-pushing arrow", "Fishhook arrow", "Arrow between atoms", "Colour…", "Delete atom"]);
    expect(m.selIcons).toEqual([]);
    expect(m.listed).toEqual(["Edit label", "Chain from here", "Unpaired electron"]);
    expect(m.html).toContain('aria-label="Atom"');
  });

  it("an atom whose label is read as other than typed: its full valence takes Chain from here away, As typed is its own", () => {
    const m = menu(target({ kind: "atom", id: 1 }), { ...selection, onColour: none, onEditLabel: none, onPush: none, onLink: none, asTyped: { typed: "o", run: none } });
    expect(m.icons).toEqual(["Charge one up", "Charge one down", "Electron-pushing arrow", "Fishhook arrow", "Arrow between atoms", "Colour…", "Delete atom"]);
    expect(m.listed).toEqual(["Edit label", "Unpaired electron", "As typed: o"]);
  });

  it("a bond: its kinds, colour, Delete; the arrows from it listed; in front or behind where it crosses another", () => {
    const bondKind = { current: "single" as const, choose: none };
    const m = menu(target({ kind: "bond", id: 2 }), { ...selection, onColour: none, onPush: none, onLink: none, bondKind });
    expect(m.icons).toEqual(["Single bond", "Double bond", "Triple bond", "Wedge", "Hashed wedge", "More kinds of bond", "Colour…", "Delete bond"]);
    expect(m.selIcons).toEqual([]);
    expect(m.listed).toEqual(["Electron-pushing arrow", "Fishhook arrow", "Arrow between atoms"]);
    expect(m.html).toContain('aria-label="Bond"');
    const crossing = menu(target({ kind: "bond", id: 2 }), { ...selection, onColour: none, onPush: none, onLink: none, bondKind, crossing: { front: false, behind: true, onFront: none, onBehind: none } });
    expect(crossing.listed).toEqual(["Electron-pushing arrow", "Fishhook arrow", "Arrow between atoms", "Crossing"]);
    expect(crossing.chosen).toEqual({ Crossing: "Behind" });
  });

  it("a ring: its colour, and drawn as a chair - or why not - whatever is selected elsewhere", () => {
    for (const selected of ["none", "elsewhere"] as const) {
      const ring = { ...target({ kind: "ring", id: 1, selection: selected }), ring: "1-2-3-4-5-6" };
      const m = menu(ring, { ...selection, onColour: none, asChair: { run: none } });
      expect([m.icons, m.selIcons, m.listed]).toEqual([["Colour…"], [], ["Draw as chair"]]);
      const refused = menu(ring, { ...selection, onColour: none, asChair: { why: "A ring of six with a group on it" } });
      expect(refused.listed).toEqual(["Draw as chair"]);
      expect(refused.html).toContain('data-tip="A ring of six with a group on it"');
      expect(menu(ring, { ...selection, onColour: none }).listed).toEqual([]);
    }
  });

  it("a ring drawn with depth: flipped and laid flat - that ring alone, whatever is selected elsewhere", () => {
    for (const selected of ["none", "elsewhere"] as const) {
      const ring = { ...target({ kind: "ring", id: 1, selection: selected }), ring: "1-2-3-4-5-6" };
      const m = menu(ring, { ...selection, onColour: none, projection: { flat: none, flip: none } });
      expect([m.icons, m.selIcons, m.listed]).toEqual([["Colour…"], [], ["Flip chair", "Draw flat"]]);
      // (a Haworth ring, or a chair that cannot be flipped: laid flat only)
      expect(menu(ring, { ...selection, onColour: none, projection: { flat: none } }).listed).toEqual(["Draw flat"]);
    }
  });

  it("a reaction arrow: its own rows, cut and copy beside them - no Export, no Slide or Box around", () => {
    const arrow = { kind: null, setKind: none, heads: 1, setHeads: none, full: false, setFull: none, dash: false, setDash: none, weight: "regular", setWeight: none } as never;
    const [at, own] = one("arrow", "This arrow");
    const m = menu(at, { ...selection, ...own, onColour: none, arrow });
    expect(m.lines).toEqual(["This arrow"]);
    expect(m.rows).toEqual([["Colour…", "Cut", "Copy", "Delete arrow"]]);
    expect(m.listed).toEqual(["Kind", "Heads", "Line", "Dashed line", "Arrow style…"]);
    expect(m.chosen).toEqual({ Kind: "Reaction arrow", Heads: "At the end", Line: "Regular" });
    // (several arrows: the same menu, for them all)
    const two = menu(at, { ...selection, onColour: none, arrow, scope: { menu: "kind", thing: "This arrow", count: "2 arrows", more: true, ofKind: "2 arrows", whole: false } });
    expect([two.lines, two.rows, two.listed]).toEqual([["2 arrows"], [["Colour…", "Cut", "Copy", "Delete"]], [...m.listed, "Box around these"]]);
    expect(two.html).toContain('aria-label="Arrow"');
  });

  it("never taller than the canvas, 16 px clear of its top and bottom: past that it scrolls inside, no system bar beside its rows to push Delete out of it", () => {
    const m = menu({ ...target({ kind: "atom", id: 1 }), within: { width: 800, height: 400 } });
    // (400, less 16 above and below, less the menu's own border and room, 10)
    expect(m.html).toContain("max-height:358px");
    const box = m.html.match(/<div class="([^"]*)" style="max-height:358px"/)!;
    expect(box[1].split(" ")).toEqual(expect.arrayContaining(["overflow-y-auto", "[scrollbar-width:none]", "[&amp;::-webkit-scrollbar]:hidden"]));
    // (all of it within that box, the icons and Delete among them)
    expect(m.html.indexOf('aria-label="Frequent"')).toBeGreaterThan(box.index!);
    expect(m.html.match(/^<div[^>]*role="menu"[^>]*>/)![0]).not.toContain("overflow");
  });

  it("several of one kind - arrows, plus signs, words, shapes, cycles: lined up on their own menu, once, and a box put round them; one alone, neither", () => {
    const lineUp = { ways: [{ way: "middle" as const, on: true }], set: none };
    const arrow = { kind: null, setKind: none, heads: 1, setHeads: none, full: false, setFull: none, dash: false, setDash: none, weight: "regular", setWeight: none } as never;
    const words = { font: <div aria-label="Font rows">rows</div>, bold: false, italic: false, list: false, onBold: none, onItalic: none, onList: none };
    const shape = { width: null, onWidth: none, dash: false, onDash: none };
    const cycle = { onIn: none, onOut: none, ccw: false, onTurn: none, gap: 0.75, setGap: none };
    const extra = { ...selection, onColour: none, arrow, words, shape, cycle, captionAlign: { now: "left" as const, set: none }, onFitWords: none, lineUp };
    const listed = {
      arrow: ["Kind", "Heads", "Line", "Dashed line", "Line up", "Arrow style…"],
      plus: ["Line up"],
      caption: ["Align", "Line up", "As wide as its words"],
      shape: ["Line", "Dashed line", "Line up"],
      cycle: ["Arrow coming in", "Arrow going out", "Line up", "Turn anticlockwise", "Arrows"],
    } as const;
    for (const kind of ["arrow", "plus", "caption", "shape", "cycle"] as const) {
      const [at, own] = one(kind, "This");
      const m = menu(at, { ...extra, scope: { menu: "kind", thing: "This", count: "2 of it", more: true, ofKind: "2 of it", whole: false } });
      expect(m.listed, kind).toEqual([...listed[kind], "Box around these"]);
      expect(m.chosen, kind).toMatchObject({ "Line up": "Middles" });
      const alone = menu(at, { ...extra, ...own }).listed;
      expect(alone.filter((n) => n === "Line up" || n.startsWith("Box around")), kind).toEqual([]);
    }
  });

  it("over everything else, or under it: on every kind that lies on the page, once - with how it is lined up, where that is there", () => {
    const FRONT_BACK = ["Bring to front", "Send to back"];
    const run: boolean[] = [];
    const extra = {
      ...selection,
      onColour: none,
      onFrontBack: (front: boolean) => run.push(front),
      shape: { width: null, onWidth: none, dash: false, onDash: none },
      cycle: { onIn: none, onOut: none, ccw: false, onTurn: none, gap: 0.75, setGap: none },
      push: { half: false, setHalf: none },
    };
    const own = { menu: "thing" as const, thing: "This", count: "This", more: false, ofKind: "1 of it", whole: false };
    for (const kind of ["arrow", "plus", "caption", "shape", "cycle", "ink", "picture", "pdf", "text", "push"] as const) {
      const at = { ...target({ selection: kind === "push" ? "none" : "here" }), kind, id: 1 };
      const listed = menu(at, { ...extra, scope: own }).listed;
      expect(listed.filter((n) => FRONT_BACK.includes(n)), kind).toEqual(FRONT_BACK);
      // (where it overlaps nothing: not there)
      expect(menu(at, { ...extra, onFrontBack: undefined, scope: own }).listed, kind).toEqual(listed.filter((n) => !FRONT_BACK.includes(n)));
    }
    // (several of one kind; several kinds together, right-clicked on one of them: the selection's, once)
    const lineUp = { ways: [{ way: "middle" as const, on: true }], set: none };
    const [plus] = one("plus", "This");
    expect(menu(plus, { ...extra, lineUp, scope: { ...own, menu: "kind", more: true } }).listed).toEqual(["Line up", ...FRONT_BACK, "Box around these"]);
    const mixed = menu(plus, { ...extra, lineUp, scope: { ...own, menu: "mixed", more: true } }).listed;
    expect(mixed.filter((n) => FRONT_BACK.includes(n))).toEqual(FRONT_BACK);
    expect(mixed.filter((n) => n.startsWith("Box around"))).toEqual(["Box around these"]);
    expect(mixed.indexOf("Bring to front")).toBe(mixed.indexOf("Line up") + 1);
    // (whole structures', on one of them; not an atom's or a bond's, parts of one)
    expect(onStructure({ onFrontBack: none }).listed).toEqual(expect.arrayContaining(FRONT_BACK));
    for (const kind of ["atom", "bond", "ring"] as const) expect(menu(target({ kind, id: 1 }), { ...extra, scope: own }).listed, kind).not.toContain("Bring to front");
    const molecule3d = { otherLook: { name: "Balls and sticks", atoms: "balls" as const, run: none }, onTurnOnce: none, onResetTurn: none, onCut: none, onCopy: none, chosen: 0, onMeasure: none } as never;
    const molecule = target({ kind: "molecule3d", id: 1, selection: "here", drawing: false });
    expect(menu(molecule, { molecule3d, scope: own, onFrontBack: none }).listed).toEqual(["Reset orientation", ...FRONT_BACK]);
  });

  it("a plus sign: cut, copy, Delete - nothing listed", () => {
    const [at, own] = one("plus", "This plus sign");
    const m = menu(at, { ...selection, ...own });
    expect([m.lines, m.rows, m.listed]).toEqual([["This plus sign"], [["Cut", "Copy", "Delete plus"]], []]);
    expect(m.html).toContain('aria-label="Plus"');
  });

  it("words, and a compound number - words too: their own rows, cut and copy beside them - no Export, no Slide or Box around", () => {
    const words = { font: <div aria-label="Font rows">rows</div>, bold: false, italic: false, list: false, onBold: none, onItalic: none, onList: none };
    const [at, own] = one("caption", "This text");
    const m = menu(at, { ...selection, ...own, onColour: none, words, captionAlign: { now: "left", set: none } });
    expect(m.lines).toEqual(["This text"]);
    expect(m.rows).toEqual([["Edit text", "Bold", "Italic", "Bullets", "Colour…", "Cut", "Copy", "Delete text"]]);
    expect(m.listed).toEqual(["Align"]);
    expect(m.chosen).toEqual({ Align: "Left" });
    expect(m.html).toContain('aria-label="Text"');
    // (tied to a structure, and as wide as something: set free of it, made as wide as their words again - after the alignment)
    const tied = menu(at, { ...selection, ...own, onColour: none, words, captionAlign: { now: "left", set: none }, onFreeText: none, onFitWords: none });
    expect(tied.listed).toEqual(["Align", "Free from its structure", "As wide as its words"]);
    // (a compound's number - Number compounds wrote it: words, said to be a number)
    const [nat, nown] = one("caption", "This number");
    const n = menu(nat, { ...selection, ...nown, onColour: none, words, captionAlign: { now: "center", set: none }, onFreeText: none });
    expect([n.lines, n.rows, n.listed, n.chosen]).toEqual([["This number"], m.rows, ["Align", "Free from its structure"], { Align: "Centre" }]);
  });

  it("an equilibrium arrow: half or full heads in the Heads row, its longer line in the Lengths row; a retrosynthetic or a dipole arrow, neither row; a bent arrow, Straighten", () => {
    const arrow = { kind: "equilibrium", setKind: none, heads: 1, setHeads: none, full: true, setFull: none, longer: "forward", setLonger: none, dash: true, setDash: none, weight: "thick", setWeight: none } as never;
    const [at, own] = one("arrow", "This arrow");
    const eq = menu(at, { ...selection, ...own, onColour: none, arrow });
    expect(eq.listed).toEqual(["Kind", "Heads", "Lengths", "Line", "Dashed line", "Arrow style…"]);
    expect(eq.chosen).toEqual({ Kind: "Equilibrium", Heads: "Full", Lengths: "Forward longer", Line: "Thick" });
    expect(eq.html).toMatch(/Dashed line<\/span><svg[^>]*aria-label="Chosen"/);
    const retro = menu(at, { ...selection, ...own, onColour: none, arrow: { ...(arrow as object), kind: "retrosynthetic" } as never });
    expect(retro.listed).toEqual(["Kind", "Line", "Dashed line", "Arrow style…"]);
    const dipole = menu(at, { ...selection, ...own, onColour: none, arrow: { ...(arrow as object), kind: "dipole" } as never });
    expect(dipole.listed).toEqual(["Kind", "Line", "Dashed line", "Arrow style…"]);
    expect(dipole.chosen).toEqual({ Kind: "Dipole", Line: "Thick" });
    const bent = menu(at, { ...selection, ...own, onColour: none, arrow: { ...(arrow as object), kind: null, onStraighten: none } as never });
    expect(bent.listed).toEqual(["Kind", "Heads", "Line", "Dashed line", "Straighten", "Arrow style…"]);
  });

  it("a reaction arrow that can have more heads: Add a head; with several, no Kind and no Heads row, and on the line to one of them, Remove this head - which is what the Delete key takes there", () => {
    const plain = { kind: null, setKind: none, heads: 1, setHeads: none, full: false, setFull: none, longer: "even", setLonger: none, dash: false, setDash: none, weight: "regular", setWeight: none, onAddHead: none };
    const [at, own] = one("arrow", "This arrow");
    const rows = (arrow: object) => menu(at, { ...selection, ...own, onColour: none, arrow: arrow as never });
    expect(rows(plain).listed).toEqual(["Add a head", "Kind", "Heads", "Line", "Dashed line", "Arrow style…"]);
    const several = { ...plain, branched: true, onStraighten: none };
    expect(rows(several).listed).toEqual(["Add a head", "Line", "Dashed line", "Straighten", "Arrow style…"]);
    const onOne = rows({ ...several, onRemoveHead: { run: none, byKey: true } });
    expect(onOne.listed).toEqual(["Remove this head", "Add a head", "Line", "Dashed line", "Straighten", "Arrow style…"]);
    // (Delete arrow, the whole of it, is there still)
    expect(onOne.rows.flat()).toContain("Delete arrow");
  });

  it("an arrow between atoms: its heads and how they are drawn, each one row; dashed; laid as Meno lays it where set by hand", () => {
    const link = { heads: [true, false] as const, setHeads: none, filled: true, setFilled: none, dash: false, setDash: none };
    const m = menu(target({ kind: "push", id: 1 }), { ...selection, onColour: none, link });
    expect(m.icons).toEqual(["Colour…", "Delete arrow"]);
    expect(m.listed).toEqual(["Heads", "Head", "Dashed"]);
    expect(m.chosen).toEqual({ Heads: "At the first end", Head: "Filled" });
    expect(menu(target({ kind: "push", id: 1 }), { ...selection, onColour: none, link: { ...link, onUnside: none } }).listed).toEqual(["Heads", "Head", "Dashed", "Lay as Meno does"]);
  });

  it("an orbital's: its phases swapped, its colour, deleted; which it is and its size, each one row; laid again where it was turned by hand", () => {
    const orbital = { form: "p" as const, setForm: none, onBond: false, size: 1, setSize: none, onSwap: none, onLay: none };
    const m = menu(target({ kind: "push", id: 1 }), { ...selection, onColour: none, orbital });
    expect(m.icons).toEqual(["Swap phases", "Colour\u2026", "Delete orbital"]);
    expect(m.listed).toEqual(["Orbital", "Size", "Lay as Meno does"]);
    // (an s has one phase, and points no way)
    const s = menu(target({ kind: "push", id: 1 }), { ...selection, onColour: none, orbital: { ...orbital, form: "s", onSwap: undefined, onLay: undefined } });
    expect([s.icons, s.listed]).toEqual([["Colour\u2026", "Delete orbital"], ["Orbital", "Size"]]);
    // (over what it is on, or under it)
    expect(menu(target({ kind: "push", id: 1 }), { ...selection, onColour: none, orbital, onFrontBack: none }).listed).toEqual(["Orbital", "Size", "Lay as Meno does", "Bring to front", "Send to back"]);
  });

  it("an electron-pushing arrow from a negative charge: where it leaves from, one row", () => {
    const push = { half: false, setHalf: none, source: { fromPair: true, set: none }, pair: { shown: true, set: none } };
    const m = menu(target({ kind: "push", id: 1 }), { ...selection, onColour: none, push });
    expect(m.icons).toEqual(["Full head", "Fishhook (half head)", "Colour…", "Delete arrow"]);
    expect(m.listed).toEqual(["From", "Lone pair"]);
    expect(m.chosen).toEqual({ From: "A lone pair" });
  });

  it("a catalytic cycle: its arrows' gap one row, said as it is", () => {
    const cycle = { onIn: none, onOut: none, ccw: false, onTurn: none, gap: 0.75, setGap: none };
    const m = menu(target({ kind: "cycle", id: 1 }), { ...selection, onColour: none, cycle });
    expect(m.icons).toEqual(["Colour…", "Delete cycle"]);
    expect(m.listed).toEqual(["Arrow coming in", "Arrow going out", "Turn anticlockwise", "Arrows"]);
    expect(m.chosen).toEqual({ Arrows: "Apart" });
  });

  it("a catalytic cycle's arrow: *Atom map* where it has none, and a reaction arrow's rows where it has one", () => {
    const base = { onIn: none, onOut: none, onRemoveArrow: none, ccw: false, onTurn: none, gap: 0.75, setGap: none };
    const made = { shown: true, maps: 2, chosen: 0, complete: true, onMake: none, onShow: none, onOther: none, onExport: none };
    const rows = (atomMap: Partial<typeof made> & { standing: "none" | "changed" | "incomplete" | "ready" }) => menu(target({ kind: "cycle", id: 1 }), { ...selection, onColour: none, cycle: { ...base, atomMap: { ...made, ...atomMap } } }).listed;
    const [before, after] = [["Arrow coming in", "Arrow going out", "Remove this arrow"], ["Turn anticlockwise", "Arrows"]];
    expect(rows({ standing: "none", shown: false })).toEqual([...before, "Atom map", ...after]);
    expect(rows({ standing: "changed" })).toEqual([...before, "Atom map", "Hide atom map", ...after]);
    const ready = rows({ standing: "ready" });
    expect(ready.slice(0, 3)).toEqual(before);
    expect(ready.slice(-2)).toEqual(after);
    expect(ready.slice(3, -2)).toEqual(["Hide atom map", "Other map", "Export reaction in 3D…"]);
    expect(rows({ standing: "incomplete" })).not.toContain("Atom map");
    // (the structures on it numbered: after its map's rows, where there are any to number)
    const numbered = menu(target({ kind: "cycle", id: 1 }), { ...selection, onColour: none, cycle: { ...base, atomMap: { ...made, standing: "none" as const, shown: false }, numberCompounds: { from: 1, run: none } } }).listed;
    expect(numbered).toEqual([...before, "Atom map", "Number compounds", ...after]);
  });

  it("several bonds selected, and nothing else: the bond's menu, for them all - no keys beside the kinds", () => {
    const bondKind = { current: "single" as const, choose: none, one: false };
    const scope = { menu: "kind" as const, thing: "This bond", count: "2 bonds", more: true, ofKind: "2 bonds", whole: false };
    const m = menu(target({ kind: "bond", id: 2, selection: "here", drawing: true }), { ...selection, scope, onColour: none, onPush: none, onLink: none, bondKind });
    expect(m.lines).toEqual(["2 bonds"]);
    expect(m.icons).toEqual(["Single bond", "Double bond", "Triple bond", "Wedge", "Hashed wedge", "More kinds of bond", "Colour…", "Delete"]);
    expect(m.selIcons).toEqual([]);
    expect(m.listed).toEqual(["Electron-pushing arrow", "Fishhook arrow", "Arrow between atoms"]);
    expect(m.html).toContain('aria-label="Bond"');
  });

  it("atoms and bonds selected, less than whole structures: their rows together, acting on them all - on an atom or a bond of them alike", () => {
    const bondKind = { current: "double" as const, choose: none, one: false };
    const scope = { menu: "parts" as const, thing: "This atom", count: "2 atoms, 1 bond", more: true, ofKind: "2 atoms", whole: false };
    const extra = { ...selection, scope, onColour: none, onPush: none, onLink: none, onEditLabel: none, onChain: none, bondKind, onCleanUpPart: none };
    const onAtom = menu(target({ kind: "atom", id: 1, selection: "here", drawing: true }), extra);
    expect(onAtom.lines).toEqual(["2 atoms, 1 bond"]);
    expect(onAtom.icons).toEqual(["Charge one up", "Charge one down", "Single bond", "Double bond", "Triple bond", "Wedge", "Hashed wedge", "More kinds of bond", "Clean up this part", "Colour…", "Delete"]);
    expect(onAtom.selIcons).toEqual([]);
    expect(onAtom.listed).toEqual(["Unpaired electron"]);
    const onBond = menu(target({ kind: "bond", id: 2, selection: "here", drawing: true }), { ...extra, scope: { ...scope, thing: "This bond", ofKind: "1 bond" } });
    expect([onBond.lines, onBond.icons, onBond.listed]).toEqual([onAtom.lines, onAtom.icons, onAtom.listed]);
  });

  it("atoms and bonds selected together: the rings they hold whole drawn as chairs, flipped and laid flat - after the rest, those rings alone", () => {
    const scope = { menu: "parts" as const, thing: "This atom", count: "12 atoms, 12 bonds", more: true, ofKind: "12 atoms", whole: false };
    const extra = { ...selection, scope, onColour: none, onPush: none, onLink: none, onEditLabel: none, onChain: none, onCleanUpPart: none };
    const at = target({ kind: "atom", id: 1, selection: "here", drawing: true });
    expect(menu(at, extra).listed).toEqual(["Unpaired electron"]);
    expect(menu(at, { ...extra, asChair: { run: none }, projection: { flat: none, flip: none } }).listed).toEqual(["Unpaired electron", "Draw as chair", "Flip chair", "Draw flat"]);
    expect(menu(at, { ...extra, asChair: { why: "A ring of six with a group on it" } }).listed).toEqual(["Unpaired electron", "Draw as chair"]);
    // (one group, set apart from the rows above it)
    const html = menu(at, { ...extra, projection: { flat: none, flip: none } }).html;
    expect(html.indexOf("Flip chair")).toBeGreaterThan(html.lastIndexOf('role="separator"'));
  });
});

describe("structures superposed, on the menu", () => {
  const base = { otherLook: { name: "Balls and sticks", atoms: "balls" as const, run: none }, onTurnOnce: none, chosen: 0, onMeasure: none, onResetTurn: none, onCut: none, onCopy: none };
  const superposition = { pale: true, onPale: none, onSeparate: none };

  it("lists Superpose beside a selection that offers it, and on a molecule of it - there once", () => {
    const beside = target({ selection: "here", drawing: false });
    expect(menu(beside, { onSuperpose: none }).listed).toContain("Superpose");
    expect(menu(beside).listed).not.toContain("Superpose");
    const on = target({ kind: "molecule3d", id: 1, selection: "here" });
    const listed = menu(on, { onSuperpose: none, molecule3d: { ...base, onSuperpose: none } as never }).listed;
    expect(listed.filter((name) => name === "Superpose")).toHaveLength(1);
    expect(menu(on, { molecule3d: base as never }).listed).not.toContain("Superpose");
  });

  it("lists Separate for a superposition, and what its structures are told apart by as one row, its choices shut", () => {
    for (const m of [
      menu(target({ kind: "molecule3d", id: 1 }), { molecule3d: { ...base, superposition } as never }),
      menu(target({ selection: "here", drawing: false }), { superposition }),
    ]) {
      expect(m.listed).toContain("Separate");
      expect(m.listed).not.toContain("Superpose");
      expect(m.chosen["Told apart by"]).toBe("Paleness");
      expect(m.listed).not.toContain("Colour");
    }
  });
});

describe("frames and molecules taken as conformers, on the menu", () => {
  it("lists Join as conformers on the page beside a selection that offers it, and on a molecule of it; Frames are conformers on a molecule", () => {
    const page = menu(target({ selection: "here", drawing: false }), { onJoinConformers: none });
    expect(page.listed).toContain("Join as conformers");
    expect(menu(target({ selection: "here", drawing: false })).listed).not.toContain("Join as conformers");
    const base = { otherLook: { name: "Balls and sticks", atoms: "balls" as const, run: none }, onTurnOnce: none, chosen: 0, onMeasure: none, onResetTurn: none, onCut: none, onCopy: none };
    const on = menu(target({ kind: "molecule3d", id: 1, selection: "here" }), { molecule3d: { ...base, onJoinConformers: none, framesConformers: { on: false, set: none } } as never });
    expect(on.listed).toContain("Join as conformers");
    expect(on.listed).toContain("Frames are conformers");
    // (on a molecule, the page's own item is not listed a second time)
    expect(menu(target({ kind: "molecule3d", id: 1, selection: "here" }), { onJoinConformers: none, molecule3d: base as never }).listed).not.toContain("Join as conformers");
  });

  // (a molecule with more listed under Join as conformers: laid out as a grid, its output, Reset orientation)
  const base = { otherLook: { name: "Balls and sticks", atoms: "balls" as const, run: none }, onTurnOnce: none, chosen: 0, onMeasure: none, onResetTurn: none, onCut: none, onCopy: none };
  const joining = { ...base, onJoinConformers: none, framesConformers: { on: false, set: none }, stack: { spread: false, run: none }, output: { name: "made-up.out", show: none } } as never;
  const onMolecule = target({ kind: "molecule3d", id: 1, selection: "here" });

  it("keeps Join as conformers in its row once its molecules are known since not to be one compound: said so, not to be chosen, nothing moved", () => {
    const pages = [
      { at: onMolecule, extra: { molecule3d: joining } },
      { at: target({ selection: "here", drawing: true }), extra: { onJoinConformers: none, onUseAsInput: none } },
    ];
    for (const { at, extra } of pages) {
      const open = menu(at, { ...extra, joinKnownNot: () => false });
      const known = menu(at, { ...extra, joinKnownNot: () => true });
      const k = open.listed.indexOf("Join as conformers");
      expect(k).toBeGreaterThan(-1);
      // (one item under it at least, so that a row taken away would have moved it)
      expect(open.listed.length).toBeGreaterThan(k + 1);
      expect(known.listed[k]).toBe("Join as conformers (not one compound)");
      expect(known.listed.filter((_, i) => i !== k)).toEqual(open.listed.filter((_, i) => i !== k));
      expect(open.html).toMatch(/<button(?![^>]*disabled="")[^>]*><span>Join as conformers<\/span>/);
      expect(known.html).toMatch(/disabled=""[^>]*><span>Join as conformers \(not one compound\)<\/span>/);
    }
  });

  it("is drawn again as each structure's identity is answered while it lists Join as conformers, and not for any other menu", () => {
    read.answers.length = 0;
    menu(onMolecule, { molecule3d: joining, joinKnownNot: () => false });
    expect(read.answers.length).toBeGreaterThan(0);
    const listing = read.answers[read.answers.length - 1];
    expect(listing({ answered: 3 })).not.toEqual(listing({ answered: 4 }));
    read.answers.length = 0;
    menu(onMolecule, { molecule3d: base as never });
    expect(read.answers.every((pick) => pick({ answered: 3 }) === pick({ answered: 4 }))).toBe(true);
  });

  it("lists Label checked on a label marked as one to check, and on its structure, all of them at once", () => {
    const labels = { n: 2, run: none };
    expect(menu(target({ kind: "atom", id: 1 }), { labels: { ...labels, here: none } }).listed).toEqual(["Unpaired electron", "Label checked"]);
    expect(menu(target({ kind: "atom", id: 1 }), { labels }).listed).toEqual(["Unpaired electron"]);
    expect(onStructure({ labels }).listed).toEqual(["Labels checked", ...SELECTION_ROWS]);
    expect(onStructure({ labels: { ...labels, n: 1 } }).listed).toEqual(["Label checked", ...SELECTION_ROWS]);
    expect(onStructure({ labels }, "2 structures").listed).toEqual(SELECTION_ROWS);
  });

  it("says what was read nearly was checked, among the rows of the structure, the words, the arrow or the shape it is of", () => {
    const row = "Checked against the file";
    expect(onStructure({ nearly: none }).listed).toEqual([row, ...SELECTION_ROWS]);
    expect(onStructure({ nearly: none }, "2 structures").listed).toEqual(SELECTION_ROWS);
    const shape = { stroke: null, dash: false, setDash: none, onDash: none } as never;
    for (const [kind, more] of [["atom", {}], ["bond", {}], ["caption", {}], ["arrow", {}], ["shape", { shape }]] as const) {
      expect(menu(target({ kind, id: 1 }), { ...more, nearly: none }).listed, kind).toContain(row);
      expect(menu(target({ kind, id: 1 }), more).listed, kind).not.toContain(row);
    }
  });

  it("on a cycle, dims the row adding an arrow of a way one near there already goes, and keeps the other way's", () => {
    const cycle = { onIn: none, onOut: none, ccw: false, onTurn: none, gap: 0.5, setGap: none };
    const at = (extra: object) => menu(target({ kind: "cycle", id: 1 }), { cycle: { ...cycle, ...extra } }).html;
    const html = at({ inHere: true, onRemoveArrow: none });
    expect(html).toMatch(/disabled=""[^>]*><span>Arrow coming in \(one is here\)<\/span>/);
    expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*><span>Arrow going out<\/span>/);
    const plain = at({});
    expect(plain).toMatch(/<button(?![^>]*disabled="")[^>]*><span>Arrow coming in<\/span>/);
  });
});

describe("brackets in the menus", () => {
  const scope = { menu: "parts", thing: "This atom", count: "2 atoms, 1 bond", more: true, ofKind: "2 atoms", whole: false } as MenuScope;

  it("are put round atoms and bonds selected, or round one atom's structure; not offered where there is nothing for them to go round", () => {
    expect(menu(target({ kind: "atom", id: 1, selection: "here" }), { scope, onBracketsAround: none }).listed).toContain("Brackets around these");
    expect(menu(target({ kind: "atom", id: 1 }), { onBracketsAround: none }).listed).toContain("Brackets around this");
    expect(menu(target({ kind: "atom", id: 1 })).listed.filter((n) => n.startsWith("Brackets"))).toEqual([]);
  });

  it("stand beside a box in the menu of whole structures", () => {
    const m = menu(target({ selection: "here" }), { onBoxAround: none, onBracketsAround: none, scope: { ...scope, menu: "selection", thing: "2 structures", count: "2 structures" } as MenuScope });
    const at = m.listed.indexOf("Box around these");
    expect(at).toBeGreaterThanOrEqual(0);
    expect(m.listed[at + 1]).toBe("Brackets around these");
  });

  it("of a repeat unit are deleted alone, their count written, their form chosen, and what is in them selected", () => {
    const m = menu(target({ kind: "unit", id: 5 }), { unit: { onCount: none, round: true, onRound: none, onSelect: none } });
    expect(m.icons).toEqual(["Delete brackets"]);
    expect(m.listed).toEqual(expect.arrayContaining(["Write count\u2026", "Select what is in them"]));
    expect(m.chosen).toMatchObject({ Form: "Round" });
    // (a group a file brings that is no repeat unit has no count of its own to write)
    expect(menu(target({ kind: "unit", id: 5 }), { unit: { round: false, onRound: none, onSelect: none } }).listed).not.toContain("Write count\u2026");
  });
});

describe("a structure's properties", () => {
  const order = (html: string, words: string[]) => words.map((w) => html.indexOf(w));
  it("the chip's menu: the row under the pointer, each other value, all, and Hide under a line; only copied where it cannot be hidden", () => {
    const lines = [{ name: "Copy formula", text: "CH4O" }, { name: "Copy molecular weight", text: "32.04" }, { name: "Copy exact mass", text: "32.0262" }];
    const chip = (more: Partial<MenuTarget>) => menu(target({ kind: "chip", id: null, lines, properties: { at: 2, all: "x" }, ...more })).html;
    const at = order(chip({ onHideChip: none }), ["Copy exact mass", "separator", "Copy formula", "Copy molecular weight", "Copy all", "Hide"]);
    expect(at[0]).toBeGreaterThan(-1);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    // (said once: first, and not again among the rest)
    expect(chip({}).split(">Copy exact mass<").length).toBe(2);
    expect(chip({})).not.toContain("Hide");
  });
  it("shown or hidden from the menu of the selection, not from an atom's", () => {
    const properties = { name: "Show properties", run: none };
    expect(onStructure({ properties }).listed).toContain("Show properties");
    expect(menu(target({ kind: "atom", id: 1 }), { properties }).html).not.toContain("Show properties");
  });
});
