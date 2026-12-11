import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import PartMenu, { type MenuTarget } from "./PartMenu";
import { BOND_ICONS, bondIconAsLying } from "./menuIcons";
import { ICONS_WIDEST, MENU_ICONS_MOST, iconsWidth } from "./menuIconLines";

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
      onSelectStructure={none}
      onTurnOver={none}
      onCharge={none}
      onRadical={none}
      radical={false}
      onArrowStyle={none}
      onEditText={none}
      onRunStep={none}
      onStepOptions={none}
      onSaveAbbreviation={none}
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
  return { icons, selIcons, rows, listed, lines, html };
}

describe("a bond's menu", () => {
  it("marks which of two crossing bonds is in front as it holds: the held item shown as chosen, the other not", () => {
    const chosen = (front: boolean, behind: boolean) => {
      const html = menu(target({ kind: "bond", id: 2 }), { crossing: { front, behind, onFront: none, onBehind: none } }).html;
      const mark = (name: string) => new RegExp(`<span>${name}</span><svg[^>]*aria-label="Chosen"`).test(html);
      return [mark("In front"), mark("Behind")];
    };
    expect(chosen(false, true)).toEqual([false, true]);
    expect(chosen(true, false)).toEqual([true, false]);
    expect(chosen(false, false)).toEqual([false, false]);
  });

  it("chooses its kind in the first row, the rest of its kinds under it, Delete last, and lists what else it does", () => {
    const m = menu(target({ kind: "bond", id: 2 }), { bondKind: { current: "double", choose: none } });
    expect(m.icons).toEqual(["Single bond", "Double bond", "Triple bond", "Wedge", "Hashed wedge", "More kinds of bond", "Delete bond"]);
    // (its second row hidden until "more" is pressed - and shown at once where the bond is one of those kinds)
    expect(m.html).not.toContain("Other kinds");
    const open = menu(target({ kind: "bond", id: 2 }), { bondKind: { current: "dashed", choose: none } }).html;
    const other = open.match(/aria-label="Other kinds"[^>]*>(.*?)<\/div>/)?.[1] ?? "";
    expect([...other.matchAll(/aria-label="([^"]+)"/g)].map((x) => x[1])).toEqual(["Wavy bond", "Bold bond", "Bold dashed bond", "Dashed bond", "Dative bond"]);
    expect(open).toMatch(/aria-label="Dashed bond" aria-pressed="true"/);
    // (each as large as the first row's, its icon as large: the same square, nothing scaled down)
    const size = (html: string, name: string) => html.match(new RegExp(`aria-label="${name}"[^>]*style="([^"]+)"`))?.[1];
    expect(size(open, "Dashed bond")).toBe(size(open, "Single bond"));
    expect(size(open, "Wavy bond")).toBe("width:36px;height:36px");
    expect(other).not.toContain("scale-90");
    expect(m.listed).toEqual(["Clean up this structure", "3D structure", "Select this structure"]);
    // (the current kind marked)
    expect(m.html).toMatch(/aria-label="Double bond" aria-pressed="true"/);
    expect(m.html).toMatch(/aria-label="Single bond" aria-pressed="false"/);
  });
});

describe("a bond's kinds in its menu", () => {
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
    expect(menu(target({ kind: "atom", id: 1 }), { onChain: none }).listed).toEqual(["Chain from here", "Unpaired electron", "Select this structure"]);
    expect(menu(target({ kind: "atom", id: 1 })).listed).not.toContain("Chain from here");
    expect(menu(target({ kind: "bond", id: 2 }), { onChain: none }).listed).not.toContain("Chain from here");
  });

  it("lists Edit label first among an atom's entries", () => {
    expect(menu(target({ kind: "atom", id: 1 }), { onEditLabel: none, onChain: none }).listed).toEqual(["Edit label", "Chain from here", "Unpaired electron", "Select this structure"]);
    expect(menu(target({ kind: "bond", id: 2 }), { onEditLabel: none }).listed).not.toContain("Edit label");
  });

  it("lists Edit label on the selection's menu where an atom selected alone is right-clicked", () => {
    const here = { ...target({ selection: "here", drawing: true }), kind: "atom" as const, id: 1 };
    expect(menu(here, { onEditLabel: none }).listed).toContain("Edit label");
    // (none given - the selection more than that atom - none listed)
    expect(menu(here).listed).not.toContain("Edit label");
    expect(menu(target({ selection: "here", drawing: true }), { onEditLabel: none }).listed).not.toContain("Edit label");
  });

  it("shows Clean up this part next after Clean up this structure where part of the structure is selected, the key on it alone", () => {
    const m = menu(target({ kind: "atom", id: 1, selection: "here" }), { onCleanUpPart: none });
    const names = [...m.icons, ...m.listed];
    expect(names.indexOf("Clean up this part")).toBe(names.indexOf("Clean up this structure") + 1);
    // (the key cleans the part: shown beside it, and not beside the structure's)
    const key = (name: string) => new RegExp(`aria-label="${name}"[^>]*data-tip="${name} \\(`).test(m.html);
    expect([key("Clean up this part"), key("Clean up this structure")]).toEqual([true, false]);
    expect([...menu(target({ kind: "atom", id: 1 })).icons, ...menu(target({ kind: "atom", id: 1 })).listed]).not.toContain("Clean up this part");
    // (on empty space, the selection's own entry cleans whole structures: the key on it only where the key does that too)
    const tip = (html: string) => /aria-label="Clean up these structures"[^>]*data-tip="Clean up these structures \(/.test(html);
    expect(tip(menu(target({ selection: "here", drawing: true })).html)).toBe(true);
    expect(tip(menu(target({ selection: "here", drawing: true }), { keyCleansPart: true }).html)).toBe(false);
    expect(key("Clean up this structure")).toBe(false);
  });

  it("puts what is done most to an atom first, as icons, Delete at the end, and lists the rest", () => {
    expect(menu(target({ kind: "atom", id: 1 }))).toMatchObject({
      icons: ["Charge one up", "Charge one down", "Clean up this structure", "3D structure", "Delete atom"],
      listed: ["Unpaired electron", "Select this structure"],
    });
    expect(menu(target({ kind: "bond", id: 2 })).icons).toEqual(["Clean up this structure", "3D structure", "Delete bond"]);
    // (a label read as something else than was typed: had back as typed, beside what else concerns the label)
    expect(menu(target({ kind: "atom", id: 1 }), { onExpand: none, asTyped: { typed: "obz", run: none } }).listed).toEqual([
      "Unpaired electron",
      "Expand abbreviation",
      "As typed: obz",
      "Select this structure",
    ]);
  });

  it("on empty space with a selection, is the page's menu - Paste, Select all - with the selection's own under it: cut, copy, clean-up, 3D, Delete, and Export among the rest", () => {
    const here = target({ selection: "here", drawing: true });
    const { icons, selIcons, listed, lines } = menu(here, { onExport: none, scope: { thing: "3 atoms", count: "3 atoms", more: true, ofKind: "", whole: false } });
    expect(icons).toEqual(["Paste", "Select all"]);
    expect(selIcons).toEqual(["Cut", "Copy", "Clean up these structures", "3D structures", "Delete selection"]);
    expect(listed).toEqual(["Copy as SMILES", "Export…", "Turn over left to right", "Turn over top to bottom", "Save as abbreviation…"]);
    expect(lines).toEqual(["3 atoms"]);
    // (opened on an atom of it: the atom's menu, no paste there)
    expect(menu({ ...here, kind: "atom", id: 1 }).icons).not.toContain("Paste");
  });

  it("offers an atom map between the structures selected on the one right-clicked - and, on a structure in maps, what they do", () => {
    const here = { ...target({ selection: "here", drawing: true }), kind: "atom" as const, id: 1 };
    expect(menu(here, { pageMap: { onMake: none } }).listed).toEqual(["Unpaired electron", "Atom map", "Select this structure", "Copy as SMILES", "Turn over left to right", "Turn over top to bottom", "Save as abbreviation…"]);
    const held = { standing: "ready" as const, shown: true, maps: 3, chosen: 0, onShow: none, onOther: none, onExport: none };
    expect(menu(target({ kind: "atom", id: 1 }), { pageMap: { held } }).listed).toEqual(["Unpaired electron", "Hide atom map", "Other map", "Export reaction in 3D…", "Select this structure"]);
    expect(menu(target({ kind: "atom", id: 1 }), { pageMap: { held: { ...held, shown: false, maps: 1 } } }).listed).toEqual(["Unpaired electron", "Show atom map", "Export reaction in 3D…", "Select this structure"]);
    // (partial: shown, the atoms not paired named, its export said to need them all; of a structure edited since: said, and made again)
    expect(menu(target({ kind: "bond", id: 2 }), { pageMap: { held: { ...held, standing: "incomplete", maps: 1, unpaired: "Not mapped: O of Before" } } }).listed).toEqual([
      "Hide atom map",
      "Not mapped: O of Before",
      "Export reaction in 3D… (needs every atom mapped)",
      "Select this structure",
    ]);
    expect(menu(target({ kind: "bond", id: 2 }), { pageMap: { held: { ...held, standing: "changed", onAgain: none } } }).listed).toEqual(["Atom map of the structure before its edit", "Map again", "Select this structure"]);
  });

  it("offers a map's conformers paired, the line saying how many", () => {
    const held = { standing: "ready" as const, shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onExport: none, conformers: ["Conformers: 6 × 3 = 18 pairs"], pair: { name: "Pair conformers: 6 × 3 = 18 pairs", run: none } };
    expect(menu(target({ kind: "atom", id: 1 }), { pageMap: { held } }).listed).toEqual(["Unpaired electron", "Hide atom map", "Export reaction in 3D…", "Conformers: 6 × 3 = 18 pairs", "Pair conformers: 6 × 3 = 18 pairs", "Select this structure"]);
    // (paired: its export says how many it writes, and no pairing offered again)
    const { pair: _pair, ...paired } = { ...held, paired: 18 };
    expect(menu(target({ kind: "atom", id: 1 }), { pageMap: { held: paired } }).listed).toEqual(["Unpaired electron", "Hide atom map", "Export reaction in 3D… (18 pairs of conformers)", "Conformers: 6 × 3 = 18 pairs", "Select this structure"]);
  });

  it("offers a complete map renumbered, and says a partial one needs every atom mapped", () => {
    const held = { standing: "ready" as const, shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onRenumber: none, onExport: none };
    expect(menu(target({ kind: "atom", id: 1 }), { pageMap: { held } }).listed).toEqual(["Unpaired electron", "Hide atom map", "Renumber atoms", "Export reaction in 3D…", "Select this structure"]);
    expect(menu(target({ kind: "atom", id: 1 }), { pageMap: { held: { ...held, standing: "incomplete" } } }).listed).toContain("Renumber atoms (needs every atom mapped)");
  });

  it("says under Renumber atoms, once renumbered, whether IUPAC's rules decided every number", () => {
    const held = { standing: "ready" as const, shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onRenumber: none, onExport: none };
    const noteAfter = (html: string) => html.match(/<span>Renumber atoms<\/span>.*?<\/button><div[^>]*>([^<]+)<\/div>/)?.[1];
    expect(noteAfter(menu(target({ kind: "atom", id: 1 }), { pageMap: { held: { ...held, numbering: "IUPAC numbering" } } }).html)).toBe("IUPAC numbering");
    expect(noteAfter(menu(target({ kind: "atom", id: 1 }), { pageMap: { held } }).html)).toBeUndefined();
  });

  it("says on a mapped structure how many conformer pairs its sides make, and those not numbered", () => {
    const held = { standing: "ready" as const, shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onExport: none, conformers: ["Conformers: 6 × 3 = 18 pairs", "Not numbered: 1 of 6 conformers of Before"] };
    expect(menu(target({ kind: "atom", id: 1 }), { pageMap: { held } }).listed).toEqual(["Unpaired electron", "Hide atom map", "Export reaction in 3D…", "Conformers: 6 × 3 = 18 pairs", "Not numbered: 1 of 6 conformers of Before", "Select this structure"]);
  });

  it("offers the structures selected made one, and one of several parts taken apart", () => {
    const here = { ...target({ selection: "here", drawing: true }), kind: "atom" as const, id: 1 };
    expect(menu(here, { parts: { onJoin: none } }).listed).toContain("Make one structure");
    expect(menu(target({ kind: "atom", id: 1 }), { parts: { onSeparate: none } }).listed).toEqual(["Unpaired electron", "Separate", "Select this structure"]);
  });

  it("offers a record of a stack of drawings its stack laid out as a grid - or, laid out, stacked again", () => {
    expect(menu(target({ kind: "atom", id: 1 }), { records: { spread: false, run: none } }).listed).toEqual(["Unpaired electron", "Select this structure", "Lay out as a grid"]);
    expect(menu(target({ kind: "bond", id: 2 }), { records: { spread: true, run: none } }).listed).toEqual(["Select this structure", "Stack again"]);
    expect(menu({ ...target({ selection: "here", drawing: true }), kind: "atom", id: 1 }, { records: { spread: false, run: none } }).listed).toContain("Lay out as a grid");
  });

  it("offers on empty space Paste and Select all, and what the workspace does as a whole - nothing Quick Add puts down", () => {
    const { icons, listed } = menu(target({}), { canvas: [{ name: "Open…", keys: "", run: none }, { name: "Fit to content", keys: "", run: none, divider: true }] });
    expect(icons).toEqual(["Paste", "Select all"]);
    expect(listed).toEqual(["Open…", "Fit to content"]);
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

  it("offers to print a PDF - and where its author does not allow it, says so beside the command, which cannot be pressed", () => {
    const pdf = { spread: false, icon: false, onSpread: none, onIcon: none, onRead: none, onNumbers: none, onPages: none, onSave: none, onPrint: none };
    const allowed = menu(target({ kind: "pdf", id: 1 }), { pdf });
    expect(allowed.listed.slice(allowed.listed.indexOf("Save as PDF…"))).toEqual(["Save as PDF…", "Print…"]);
    expect(allowed.html).not.toMatch(/<button[^>]*disabled=""[^>]*><span>Print…/);
    const refused = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, printNot: true } });
    expect(refused.listed).toContain("Print… (its author does not allow printing)");
    expect(refused.html).toMatch(/<button[^>]*disabled=""[^>]*><span>Print… \(its author does not allow printing\)/);
  });

  it("offers a new PDF from a PDF - its pages numbered, or arranged - and it written to a file; several selected, made one", () => {
    const pdf = { spread: false, icon: false, onSpread: none, onIcon: none, onRead: none, onNumbers: none, onPages: none, onSave: none };
    const one = menu(target({ kind: "pdf", id: 1 }), { pdf });
    expect(one.listed).toEqual(expect.arrayContaining(["Page numbers…", "Pages…", "Save as PDF…"]));
    expect(one.listed).not.toContain("Combine into one PDF");
    // (a rule above the group: it begins one)
    expect(one.html).toMatch(/role="separator"[^>]*><\/div><button[^>]*><span>Page numbers…/);
    const two = menu(target({ kind: "pdf", id: 1 }), { pdf, onCombinePdfs: none });
    expect(two.listed.slice(two.listed.indexOf("Page numbers…"))).toEqual(["Page numbers…", "Pages…", "Combine into one PDF", "Save as PDF…"]);
    // (printing is offered where the PDF's pages can be printed)
    expect(one.listed).not.toContain("Print…");
  });

  it("offers a PDF's compounds as a set, after writing on it - the group's first where writing is not offered", () => {
    const pdf = { spread: false, icon: false, onSpread: none, onIcon: none, onRead: none, onNumbers: none, onPages: none, onSave: none };
    expect(menu(target({ kind: "pdf", id: 1 }), { pdf }).listed).not.toContain("Compounds as a set");
    const both = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, onWrite: none, onCompounds: none } });
    expect(both.listed.slice(both.listed.indexOf("Write on it"), both.listed.indexOf("Write on it") + 2)).toEqual(["Write on it", "Compounds as a set"]);
    // (in the group writing on it begins: no rule between them)
    expect(both.html).toMatch(/<span>Write on it<\/span><kbd[^>]*><\/kbd><\/button><button[^>]*><span>Compounds as a set/);
    const alone = menu(target({ kind: "pdf", id: 1 }), { pdf: { ...pdf, onCompounds: none } });
    expect(alone.html).toMatch(/role="separator"[^>]*><\/div><button[^>]*><span>Compounds as a set/);
  });

  it("offers words' bold, italic and a list among their icons - ticked as they are - their size, line spacing and typeface under them, and how their lines lie listed", () => {
    const font = <div aria-label="Font rows">rows</div>;
    const words = { font, bold: true, italic: false, list: false, onBold: none, onItalic: none, onList: none, onSup: none, onSub: none };
    const { icons, listed, html } = menu(target({ kind: "caption", id: 1 }), { captionAlign: { now: "right", set: none }, words, onColour: none });
    expect(icons).toEqual(["Edit text", "Bold", "Italic", "Bullets", "Colour…", "Delete text"]);
    // (the font in the menu itself, under the icons and above the list: no card to open first)
    const at = (s: string) => html.indexOf(s);
    expect(at('aria-label="Font rows"')).toBeGreaterThan(at('aria-label="Frequent"'));
    expect(at('aria-label="Font rows"')).toBeLessThan(at("Align left"));
    expect(listed).toEqual(["Align left", "Align centre", "Align right", "Justify", "Superscript", "Subscript"]);
    // (their keys named by what they give - + and = - not where they lie, which a keyboard decides)
    expect(html).toMatch(/Superscript<\/span>[\s\S]*?<kbd[^>]*>(Ctrl\+\+|⌘\+)<\/kbd>/);
    expect(html).toMatch(/Subscript<\/span>[\s\S]*?<kbd[^>]*>(Ctrl\+=|⌘=)<\/kbd>/);
    expect(html).not.toMatch(/Shift\+=|⇧⌘=/);
    expect(html).toMatch(/aria-label="Bold" aria-pressed="true"/);
    expect(html).toMatch(/aria-label="Italic" aria-pressed="false"/);
    expect(html).toMatch(/Align right<\/span><svg[^>]*aria-label="Chosen"/);
    expect(html).not.toMatch(/Align left<\/span><svg[^>]*aria-label="Chosen"/);
  });

  it("offers a shape its colour and Delete as icons - no words: a shape is a shape - and a rectangle's corners, its line and its place among the shapes listed", () => {
    const shape = { onCorners: none, width: 2, onWidth: none, dash: false, onDash: none, onFront: none, onBack: none };
    const { icons, listed, html } = menu(target({ kind: "shape", id: 1 }), { shape, onColour: none });
    expect(icons).toEqual(["Colour…", "Delete shape"]);
    expect(listed).toEqual(["Corners…", "Line as bonds", "1 pt line", "2 pt line", "Dashed line", "Bring to front", "Send to back"]);
    expect(html).toMatch(/2 pt line<\/span><svg[^>]*aria-label="Chosen"/);
    // (as the bonds, as one is made, ticked so; an ellipse or a line has no corners)
    const plain = menu(target({ kind: "shape", id: 1 }), { shape: { ...shape, width: null, onCorners: undefined } });
    expect(plain.html).toMatch(/Line as bonds<\/span><svg[^>]*aria-label="Chosen"/);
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
    chosen: 3,
    onMeasure: none,
    onResetTurn: none,
    onTurnOnce: none,
    onCut: none,
    onCopy: none,
    onSelectWhole: none,
    ...extra,
  });
  it("offers to set what is selected of it, beside measuring it, where it can be set", () => {
    const t = target({ kind: "molecule3d", id: 1 });
    expect(menu(t, { molecule3d: molecule3d({ onSetChosen: none }) }).listed).toEqual(["Measure angle", "Set angle…", "Reset orientation"]);
    // (a torsion angle about a ring's bond cannot be set: measured only)
    expect(menu(t, { molecule3d: molecule3d({ chosen: 4 }) }).listed).toEqual(["Measure torsion angle", "Reset orientation"]);
  });
  it("offers its other look and Turn once as icons, and Reset orientation in words", () => {
    const m = menu(target({ kind: "molecule3d", id: 1 }), { molecule3d: molecule3d({ chosen: 0 }) });
    expect(m.icons).toEqual(expect.arrayContaining(["Space-filling", "Turn once"]));
    expect(m.icons).not.toContain("Reset orientation");
    expect(m.listed[0]).toBe("Reset orientation");
  });
  it("offers what completes a file's molecule - its bond orders, its hydrogens - together, under a line", () => {
    const t = target({ kind: "molecule3d", id: 1 });
    const { listed, html } = menu(t, { molecule3d: molecule3d({ chosen: 0, onOrdersFromDictionary: none, onOrdersFromSmiles: none, onEstimateOrders: none, onAddHydrogens: none }) });
    expect(listed).toEqual(["Reset orientation", "Bond orders from the CCD", "Bond orders from SMILES…", "Estimate bond orders from distances", "Add hydrogens…"]);
    // (after Reset orientation: one line, above the first of them)
    expect(html).toMatch(/role="separator"[^>]*><\/div><button[^>]*><span>Bond orders from the CCD/);
    // (after another item: one line, above the first of them)
    const after = menu(t, { molecule3d: molecule3d({ chosen: 0, onTurnLikeDrawing: none, onOrdersFromDictionary: none, onOrdersFromSmiles: none }) }).html;
    expect(after).toMatch(/role="separator"[^>]*><\/div><button[^>]*><span>Bond orders from the CCD/);
    expect(after).not.toMatch(/role="separator"[^>]*><\/div><button[^>]*><span>Bond orders from SMILES/);
    expect(menu(t, { molecule3d: molecule3d({ chosen: 0, onAddHydrogens: none }) }).listed).toEqual(["Reset orientation", "Add hydrogens…"]);
    // (a skeleton that has no hydrogens to add, said whole by the chemist)
    expect(menu(t, { molecule3d: molecule3d({ chosen: 0, onWholeWithoutH: none }) }).listed).toEqual(["Reset orientation", "Complete without hydrogens"]);
  });
  it("offers its magnification, and back to its true size where it is not at it", () => {
    const t = target({ kind: "molecule3d", id: 1 });
    expect(menu(t, { molecule3d: molecule3d({ chosen: 0 }), magnify: { now: 1, set: none } }).listed).toContain("Magnification");
    expect(menu(t, { molecule3d: molecule3d({ chosen: 0 }), magnify: { now: 1, set: none } }).listed).not.toContain("Back to 100 %");
    expect(menu(t, { molecule3d: molecule3d({ chosen: 0 }), magnify: { now: 1.5, set: none } }).listed).toContain("Back to 100 %");
    expect(menu(t, { molecule3d: molecule3d({ chosen: 0 }) }).listed).not.toContain("Magnification");
  });
  it("on an atom or a bond of it, acts on the atoms and bonds selected first, then offers its own rows as the molecule's and Select this molecule", () => {
    const t = target({ kind: "molecule3d", id: 1, parts3d: true, atom: 2 });
    const four = menu(t, {
      molecule3d: molecule3d({ chosen: 4 }),
      scope: { thing: "This atom", count: "4 atoms", more: true, ofKind: "4 atoms", whole: false },
      stereo: { name: "Show R/S of 2 atoms", run: none },
      numbers: { items: [{ name: "Show atom numbers", run: none }], kinds: [] },
      onAddText: none,
    });
    expect(four.lines).toEqual(["4 atoms"]);
    // (the molecule's own icons, named as its; Delete the molecule's, never "Delete selection")
    expect(four.icons).toEqual(["Cut molecule", "Copy molecule", "Space-filling", "Turn once", "Delete molecule"]);
    expect(four.selIcons).toEqual([]);
    expect(four.listed).toEqual(["Measure torsion angle", "Show R/S of 2 atoms", "Show atom numbers", "Select this molecule", "Add text", "Reset orientation"]);
    expect(four.html).toContain('aria-label="Selection"');
    // (one atom: said so, nothing to measure)
    const one = menu(t, { molecule3d: molecule3d({ chosen: 0 }), scope: { thing: "This atom", count: "This atom", more: false, ofKind: "1 atom", whole: false } });
    expect(one.lines).toEqual(["This atom"]);
    expect(one.listed).toEqual(["Select this molecule", "Reset orientation"]);
    expect(one.html).toContain('aria-label="Atom"');
    // (a bond alone: its length)
    const bond = menu(target({ kind: "molecule3d", id: 1, parts3d: true, bond: 0 }), { molecule3d: molecule3d({ chosen: 2 }), scope: { thing: "This bond", count: "This bond", more: false, ofKind: "1 bond", whole: false } });
    expect(bond.lines).toEqual(["This bond"]);
    expect(bond.listed[0]).toBe("Measure distance");
    expect(bond.html).toContain('aria-label="Bond"');
  });
  it("offers to set a measurement right-clicked, where it can be set", () => {
    const t = target({ kind: "measure3d", id: 1, measure: 1 });
    expect(menu(t, { measure3d: { atoms: 2, onSet: none } })).toMatchObject({ icons: ["Delete measurement"], listed: ["Set distance…"] });
    expect(menu(t).listed).toEqual([]);
  });
});

describe("the menu of writing by hand", () => {
  it("offers its colour and Delete, as icons", () => {
    expect(menu(target({ kind: "ink", id: 1 }), { onColour: none }).icons).toEqual(["Colour…", "Delete writing"]);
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
    const m = menu(target({}), { canvas: [{ name: "Fit to content", keys: "", run: none, divider: true }, { name: "Styles…", keys: "", run: none, divider: true }] });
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
  const arrowMenu = (atomMap?: object) =>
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
      } as never,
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

  it("opens no field for the first number until the item is pressed: none as the menu opens", () => {
    const html = menu(target({ kind: "arrow", id: 1 }), { arrow: { ...arrow, numberCompounds: { from: 5, run: none } } as never }).html;
    expect(html).not.toContain('aria-label="Start at"');
  });
});

describe("the right-click's one rule (docs/EDITOR-2D.md, *Selecting*)", () => {
  const atomHere = (scope: { thing: string; count: string; more: boolean; ofKind: string; whole: boolean }) => ({ ...target({ selection: "here", drawing: true }), kind: "atom" as const, id: 1, scope });

  it("on an atom selected alone - as a right-click on it leaves it - is the atom's menu, 'This atom', with cut and copy after its icons on one line, the menu as wide as the eight need", () => {
    const t = atomHere({ thing: "This atom", count: "This atom", more: false, ofKind: "1 atom", whole: false });
    const m = menu(t, { scope: t.scope, onColour: none });
    expect(m.lines).toEqual(["This atom"]);
    expect(m.icons).toEqual(["Charge one up", "Charge one down", "Clean up this structure", "3D structure", "Colour…", "Delete atom"]);
    expect(m.selIcons).toEqual(["Cut", "Copy"]);
    expect(m.rows).toEqual([["Charge one up", "Charge one down", "Clean up this structure", "3D structure", "Colour…", "Cut", "Copy", "Delete atom"]]);
    // (eight icons, a gap between kinds, the icons' margins and the border: wider than the 240 px it least was)
    expect(m.html).toContain(`min-width:${iconsWidth(8, 1) + 10}px`);
    expect(m.listed).toContain("Copy as SMILES");
  });

  it("on an atom selected with others is still the atom's menu, every icon in its place, its own items named for the atoms they reach and the first line counting them", () => {
    const t = atomHere({ thing: "This atom", count: "3 atoms", more: true, ofKind: "3 atoms", whole: false });
    const m = menu(t, { scope: t.scope, onColour: none });
    expect(m.lines).toEqual(["3 atoms"]);
    expect(m.icons).toEqual(["Charge one up on 3 atoms", "Charge one down on 3 atoms", "Clean up these structures", "3D structures", "Colour…", "Delete selection"]);
    expect(m.selIcons).toEqual(["Cut", "Copy"]);
    expect(m.listed).toContain("Unpaired electron on 3 atoms");
    // (and its key, + : it acts on the selection as the item does)
    expect(m.html).toContain('data-tip="Charge one up on 3 atoms (+)"');
  });

  it("on a shape selected with more is the shape's menu under one line counting the selection: its own items reaching the shapes selected, Delete the selection", () => {
    const shape = { onCorners: none, width: 2, onWidth: none, dash: false, onDash: none, onFront: none, onBack: none };
    const scope = { thing: "This shape", count: "2 atoms, 1 shape", more: true, ofKind: "1 shape", whole: false };
    const m = menu({ ...target({ selection: "here", drawing: true }), kind: "shape", id: 1 }, { scope, shape, onColour: none });
    expect(m.lines).toEqual(["2 atoms, 1 shape"]);
    expect(m.icons).toEqual(["Colour…", "Delete selection"]);
    expect(m.selIcons).toEqual(["Cut", "Copy"]);
    // (one line: the shape's colour, then cut and copy, Delete at the right end)
    expect(m.rows).toEqual([["Colour…", "Cut", "Copy", "Delete selection"]]);
    expect(m.listed).toEqual(["Corners…", "Line as bonds", "1 pt line", "2 pt line", "Dashed line", "Bring to front", "Send to back", "Copy as SMILES", "Turn over left to right", "Turn over top to bottom", "Save as abbreviation…"]);
  });
});

describe("a structure drawn as a Fischer projection", () => {
  it("is offered Read as Fischer projection where it is so drawn, and not where it is not", () => {
    expect(menu(target({ kind: "atom", id: 1 }), { fischer: { run: none } }).listed).toContain("Read as Fischer projection");
    expect(menu(target({ kind: "atom", id: 1 })).listed).not.toContain("Read as Fischer projection");
  });
});

describe("a menu's icons on one line", () => {
  it("holds the fullest menu found - an atom selected, with its arrows - on one line, the menu as wide as they need", () => {
    const t = { ...target({ selection: "here", drawing: true }), kind: "atom" as const, id: 1, scope: { thing: "This atom", count: "This atom", more: false, ofKind: "1 atom", whole: false } };
    const m = menu(t, { scope: t.scope, onColour: none, onPush: none });
    expect(m.rows).toHaveLength(1);
    expect(m.rows[0]).toHaveLength(MENU_ICONS_MOST);
    expect(m.rows[0][MENU_ICONS_MOST - 1]).toBe("Delete atom");
    expect(m.html).toContain(`min-width:${ICONS_WIDEST + 10}px`);
  });

  it("keeps a menu of few icons at its least width, 240 px", () => {
    const m = menu({ ...target({ selection: "here", drawing: true }), kind: "shape", id: 1 }, { scope: { thing: "This shape", count: "2 atoms, 1 shape", more: true, ofKind: "1 shape", whole: false }, onColour: none, shape: { onCorners: none, width: 2, onWidth: none, dash: false, onDash: none, onFront: none, onBack: none } });
    expect(m.html).toContain("min-width:240px");
  });
});

describe("the menu of whole structures selected", () => {
  const whole = { thing: "This atom", count: "3 atoms, 2 bonds", more: true, ofKind: "3 atoms", whole: true };
  const boundHere = (kind: "atom" | "bond") => ({ ...target({ selection: "here", drawing: true }), kind, id: 1, scope: whole });
  const sets = ["Charge one up", "Charge one down", "Charge one up on 3 atoms", "Edit label", "Chain from here", "Unpaired electron", "Unpaired electron on 3 atoms", "Single bond", "Double bond", "Triple bond", "Wedge", "Hashed wedge", "More kinds of bond", "In front", "Behind", "Electron-pushing arrow", "Fishhook arrow"];
  const extra = { scope: whole, onColour: none, onEditLabel: none, onChain: none, onPush: none, bondKind: { current: "single" as const, choose: none }, crossing: { front: false, behind: false, onFront: none, onBehind: none } };

  it("on an atom of them lists nothing that sets an atom's property, and keeps what acts on the structures as a whole", () => {
    const m = menu(boundHere("atom"), extra);
    for (const name of sets) {
      expect(m.icons).not.toContain(name);
      expect(m.listed).not.toContain(name);
    }
    expect(m.icons).toEqual(["Clean up these structures", "3D structures", "Colour…", "Delete selection"]);
    expect(m.selIcons).toEqual(["Cut", "Copy"]);
    // (six icons fit the menu's least width: one line, cut and copy a small gap after the structures' own, Delete at its right end)
    expect(m.rows).toEqual([["Clean up these structures", "3D structures", "Colour…", "Cut", "Copy", "Delete selection"]]);
    expect(m.html).toMatch(/class="ml-1 meno-press[^"]*"[^>]*>/);
    expect(m.listed).toContain("Select this structure");
    expect(m.listed).toContain("Copy as SMILES");
    expect(m.listed).toContain("Turn over left to right");
  });

  it("on a bond of them lists nothing that sets a bond's kind or order", () => {
    const m = menu(boundHere("bond"), extra);
    for (const name of sets) {
      expect(m.icons).not.toContain(name);
      expect(m.listed).not.toContain(name);
    }
    expect(m.icons).toEqual(["Clean up these structures", "3D structures", "Colour…", "Delete selection"]);
  });

  it("is the same menu as before where the selection is not whole structures", () => {
    const m = menu(boundHere("atom"), { ...extra, scope: { ...whole, whole: false } });
    expect(m.icons).toEqual(["Charge one up on 3 atoms", "Charge one down on 3 atoms", "Clean up these structures", "3D structures", "Electron-pushing arrow", "Fishhook arrow", "Colour…", "Delete selection"]);
    expect(m.listed).toContain("Edit label");
    expect(m.listed).toContain("Chain from here");
  });
});

describe("frames and molecules taken as conformers, on the menu", () => {
  it("lists Join as conformers on the page beside a selection that offers it, and on a molecule of it; Frames are conformers on a molecule", () => {
    const page = menu(target({ selection: "here", drawing: false }), { onJoinConformers: none });
    expect(page.listed).toContain("Join as conformers");
    expect(menu(target({ selection: "here", drawing: false })).listed).not.toContain("Join as conformers");
    const base = { otherLook: { name: "Balls and sticks", atoms: "balls" as const, run: none }, onTurnOnce: none, chosen: 0, onMeasure: none, onResetTurn: none, onCut: none, onCopy: none, onSelectWhole: none };
    const on = menu(target({ kind: "molecule3d", id: 1, selection: "here" }), { molecule3d: { ...base, onJoinConformers: none, framesConformers: { on: false, set: none } } as never });
    expect(on.listed).toContain("Join as conformers");
    expect(on.listed).toContain("Frames are conformers");
    // (on a molecule, the page's own item is not listed a second time)
    expect(menu(target({ kind: "molecule3d", id: 1, selection: "here" }), { onJoinConformers: none, molecule3d: base as never }).listed).not.toContain("Join as conformers");
  });

  // (a molecule with more listed under Join as conformers: laid out as a grid, its output, Reset orientation)
  const base = { otherLook: { name: "Balls and sticks", atoms: "balls" as const, run: none }, onTurnOnce: none, chosen: 0, onMeasure: none, onResetTurn: none, onCut: none, onCopy: none, onSelectWhole: none };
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
