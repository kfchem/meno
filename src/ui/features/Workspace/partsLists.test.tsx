// Every list the page offers, entry by entry - its words, keys, rules and order - with every part of the page given and with the drawing
// alone (./pageParts). The lists are kept beside this (__snapshots__): an entry lost, added or moved is a difference there.
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PartMenu from "./PartMenu";
import { offeredWithRules, withRules } from "./menuRules";
import QuickAdd from "./QuickAdd";
import { EVERYTHING } from "../../../test/everyAbility";
import { PagePartsGiven, PageUseGiven, partsHere, type PageParts, type PageUse } from "./pageParts";

const none = () => {};
type Menu = ComponentProps<typeof PartMenu>;

/** What is written in `html`, a line each: a rule as "--", an icon by its name, a row by its words and then its key; one not to be chosen marked. */
const listed = (html: string): string[] =>
  html
    .replace(/<svg.*?<\/svg>/gs, "")
    .replace(/<div[^>]*role="separator"[^>]*>/g, "\n--\n")
    .replace(/<button([^>]*)>/g, (_, has: string) => `\n${/ disabled=""/.test(has) ? "(off) " : ""}${[/aria-label="([^"]+)"/, /data-tip="([^"]+)"/].map((said) => said.exec(has)?.[1]).filter(Boolean).join(" | ")}\n`)
    .replace(/<[^>]+>/g, "\n")
    // (the keys as a Mac writes them, whatever this runs on)
    .replace(/Ctrl\+Shift\+/g, "\u21e7\u2318")
    .replace(/Ctrl\+/g, "\u2318")
    .replace(/\bDel\b/g, "\u232b")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

const quickAdd = (parts: PageParts, use: PageUse = "edited") =>
  listed(
    renderToString(
      <PagePartsGiven.Provider value={partsHere(parts, EVERYTHING)}><PageUseGiven.Provider value={use}>
        <QuickAdd x={10} y={10} within={{ width: 800, height: 600 }} steps={[]} onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={async () => {}} onStep={none} onClose={none} />
      </PageUseGiven.Provider></PagePartsGiven.Provider>,
    ),
  );

/** What a workspace hands its menu for what lies in other parts of the page than the drawing. */
const BEYOND = { onUseAsInput: none, onSelectionAsTable: none, onSlideAround: none, onStep: none, onMorph: none, onPrintFrameAround: none, onRender: none, onExport: none } as Partial<Menu>;

function menu(parts: PageParts, kind: Menu["target"]["kind"], selection: "none" | "here", more: Partial<Menu> = {}, use: PageUse = "edited"): string[] {
  return listed(
    renderToString(
      <PagePartsGiven.Provider value={partsHere(parts, EVERYTHING)}><PageUseGiven.Provider value={use}>
        <PartMenu
          target={{ kind, id: kind == null ? null : 1, selection, at: { x: 0, y: 0 }, x: 200, y: 10, within: { width: 480, height: 640 } }}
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
          onColour={none}
          onAddText={none}
          onBoxAround={none}
          onBracketsAround={none}
          clipboard={{ onCut: none, onCopy: none, onCopySmiles: none, onPaste: none, onSelectAll: none }}
          onClose={none}
          {...BEYOND}
          {...more}
        />
      </PageUseGiven.Provider></PagePartsGiven.Provider>,
    ),
  );
}

const held = { standing: "ready", shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onExport: none };
const structures = { menu: "structure", thing: "", count: "These structures", more: false, ofKind: "", whole: true } as Menu["scope"];
const alone = { menu: "kind", thing: "", count: "This arrow", more: false, ofKind: "" } as Menu["scope"];

const SHOW = { name: "Show properties", run: none };
/** The chip under a structure, its second row pointed at. */
const chipOf = (more: Partial<Menu["target"]>): Menu["target"] => ({
  kind: "chip", id: null, selection: "none", at: { x: 0, y: 0 }, x: 200, y: 10, within: { width: 480, height: 640 },
  lines: [{ name: "Copy formula", text: "C2H6O" }, { name: "Copy molecular weight", text: "46.069" }], properties: { at: 1, all: "" }, ...more,
});

/** Each menu there is on a page with a drawing alone. */
const DRAWN: Record<string, (parts: PageParts) => string[]> = {
  "Quick Add": quickAdd,
  "structures": (p) => menu(p, "atom", "here", { scope: structures, pageMap: { held } as Menu["pageMap"] }),
  "the page beside a selection": (p) => menu(p, null, "here"),
  "the page beside one of no drawing": (p) => menu(p, null, "here", { target: { kind: null, id: null, selection: "here", drawing: false, at: { x: 0, y: 0 }, x: 200, y: 10, within: { width: 480, height: 640 } } }),
  "the empty page": (p) => menu(p, null, "none"),
  "an atom": (p) => menu(p, "atom", "none"),
  "a bond": (p) => menu(p, "bond", "none"),
  "an arrow": (p) => menu(p, "arrow", "here"),
  "an arrow alone": (p) => menu(p, "arrow", "here", { scope: alone }),
  "a plus": (p) => menu(p, "plus", "none"),
  "words": (p) => menu(p, "caption", "here"),
  "writing": (p) => menu(p, "ink", "none"),
  "structures whose properties are not shown": (p) => menu(p, "atom", "here", { scope: structures, properties: SHOW }),
  "the chip of a structure's properties": (p) => menu(p, "chip", "none", { target: chipOf({ onHideChip: none }) }),
};

/** The menus on what lies in the page's other parts. */
const OTHERS: Record<string, (parts: PageParts) => string[]> = {
  "a set": (p) => menu(p, "set", "none", { onOpenAsTable: none, onSaveProcedure: none }),
  "a step": (p) => menu(p, "step", "none", { step: { onRunFrom: none, onShowLog: none, onShowFiles: none, adopt: [{ job: "job 3", run: none }], keepRaw: { kept: true, set: none } } as never }),
  "a step running": (p) => menu(p, "step", "none", { step: { onStop: none } as never }),
  "a wire": (p) => menu(p, "wire", "none", { shownOnPage: { shown: false, set: none } }),
  "a picture": (p) => menu(p, "picture", "none", { picture: { onSave: none } as never, onShowSource: none, onReadStructure: none }),
  "a PDF": (p) => menu(p, "pdf", "none", { pdf: { onSpread: none, onNumbers: none, onPages: none, onSave: none, onPrint: none, onStructures: none, onCompounds: none } as never }),
  "a molecule in 3D": (p) =>
    menu(p, "molecule3d", "none", {
      molecule3d: { otherLook: { name: "Space-filling", atoms: "space", run: none }, chosen: 2, onMeasure: none, onTurnOnce: none, onResetTurn: none, onDrawFormula: none, lists: [{ name: "Energies", open: none }], output: { name: "output", show: none } } as never,
    }),
};

describe("with every part of the page given", () => {
  it.each(Object.entries({ ...DRAWN, ...OTHERS }))("%s", (_, of) => expect(of("all")).toMatchSnapshot());
});

describe("with the drawing alone", () => {
  it.each(Object.entries(DRAWN))("%s", (_, of) => expect(of("drawing")).toMatchSnapshot());
});

describe("on a page looked at", () => {
  const looked = (kind: Menu["target"]["kind"], selection: "none" | "here", more?: Partial<Menu>) => menu("all", kind, selection, more, "looked at").map((line) => line.split(" | ")[0]);

  it("Quick Add has nothing to put down, and what has nothing left in its menu has no menu", () => {
    expect(quickAdd("all", "looked at")).not.toContain("Conversation");
    expect(quickAdd("all", "looked at").join()).not.toMatch(/arrow|Slide|Calculations/i);
    expect([looked("atom", "none"), looked("bond", "none"), looked("plus", "none"), looked("ink", "none"), looked("wire", "none", { shownOnPage: { shown: false, set: none } })]).toEqual([[], [], [], [], []]);
  });

  it("a selection is copied and exported, the page selected whole, a measurement taken off", () => {
    expect(looked("atom", "here", { scope: structures })).toEqual(["These structures", "Copy", "Copy as SMILES", "Export…"]);
    expect(looked(null, "none")).toEqual(["Select all"]);
    expect(looked("measure3d", "none", { measure3d: { atoms: 2, onSet: none } as never })).toEqual(["Delete measurement"]);
  });

  it("a structure's properties are neither shown nor hidden, and its chip's values are copied", () => {
    expect(looked("atom", "here", { scope: structures, properties: SHOW })).toEqual(["These structures", "Copy", "Copy as SMILES", "Export\u2026"]);
    // (its *Hide* is not said on a page looked at - components/PropertyChips2D - and would be left out here if it were)
    for (const more of [{}, { onHideChip: none }]) expect(looked("chip", "none", { target: chipOf(more) })).toEqual(["Copy molecular weight", "--", "Copy formula", "Copy all"]);
  });

  it("a molecule in 3D is measured, turned, copied and its lists read; its look and its drawing are left", () => {
    const lines = looked("molecule3d", "none", { molecule3d: { otherLook: { name: "Space-filling", atoms: "space", run: none }, chosen: 2, onMeasure: none, onSetChosen: none, onTurnOnce: none, onResetTurn: none, onCopy: none, onDrawFormula: none, lists: [{ name: "Energies", open: none }] } as never });
    expect(lines).toEqual(expect.arrayContaining(["Turn once", "Copy", "Reset orientation", "Energies"]));
    expect(lines.join()).not.toMatch(/Space-filling|Set distance|Draw as formula|Delete|Cut|Paste/);
    const ofAtoms = (chosen: number) =>
      looked("molecule3d", "none", { target: { kind: "molecule3d", id: 1, parts3d: true, selection: "none", at: { x: 0, y: 0 }, x: 200, y: 10, within: { width: 480, height: 640 } }, molecule3d: { otherLook: { name: "Space-filling", atoms: "space", run: none }, chosen, onMeasure: none, onSetChosen: none, onTurnOnce: none, onResetTurn: none, onCopy: none } as never });
    expect([2, 3, 4].map((n) => ofAtoms(n).filter((line) => /^(Measure|Set) /.test(line)))).toEqual([["Measure distance"], ["Measure angle"], ["Measure torsion angle"]]);
  });

  it("a table is opened looked at too, and what opens in the column is offered where the column is, a job's folder where jobs are", () => {
    const names = (parts: PageParts, kind: "set" | "step", more: Partial<Menu>, use: PageUse = "edited") => menu(parts, kind, "none", more, use).map((line) => line.split(" | ")[0]);
    const table = { onOpenAsTable: none };
    const jobs = { step: { onRunFrom: none, onShowLog: none, onShowFiles: none } as never };
    expect(looked("set", "none", table)).toEqual(["Open as a table", "Export…"]);
    expect(names(["steps", "texts"], "set", table)).toContain("Open as a table");
    expect(names(["steps"], "set", table)).not.toContain("Open as a table");
    const shown = (parts: PageParts) => names(parts, "step", jobs).filter((n) => n.startsWith("Show"));
    expect([shown(["steps", "results", "texts"]), shown(["steps", "results"]), shown(["steps", "results", "calculations"])]).toEqual([["Show log"], [], ["Show files"]]);
  });

  it("a rule stands between two groups that both have something left, though what began one is left out, and nowhere else", () => {
    const rows = (rules: string) => [...rules].map((c, k) => ({ name: String(k), changes: c === "x" || c === "X", divider: c === "X" || c === "O" }));
    const left = (rules: string) => withRules(offeredWithRules(rows(rules), (i) => !i.changes)).map((i) => (i.divider ? "|" : "") + i.name).join("");
    // (o kept, x left out; a capital begins a group)
    expect(["ooOo", "oXo", "xXo", "oXxOo", "oXX", "oxo", "oXxo"].map(left)).toEqual(["01|23", "0|2", "2", "0|34", "0", "02", "0|3"]);
    const step = menu("all", "step", "none", { step: { onRunFrom: none, onShowLog: none, onShowFiles: none } as never }, "looked at").map((line) => line.split(" | ")[0]);
    expect(step).toEqual(["Show files"]);
  });
});
