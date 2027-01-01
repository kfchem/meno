/**
 * *Clean up with options* as the chemist works it (./CleanUpWithOptions): mounted into a stand-in document (src/test/fakeDom), its rows
 * pressed as a press reaches them - React's own handler on the element - and what one run asks read off. Drawn on its own and in a
 * structure's menu (./PartMenu) by the server's renderer.
 */
import { container, type FakeNode } from "../../../test/fakeDom";
import { afterEach, describe, expect, it } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import { renderToString } from "react-dom/server";
import { bondGiven, CLEAN_UP_ROWS, optionsForm, optionsRead, rowsFor, type CleanUpFacts, type CleanUpOptions } from "../../../lib/chem/cleanUpOptions";
import CleanUpWithOptions, { CLEAN_UP_WITH_OPTIONS } from "./CleanUpWithOptions";
import { askedOf, rowSet } from "./cleanUpChoices";
import { ChoicesOpen } from "./MenuChoice";
import PartMenu, { type MenuTarget } from "./PartMenu";

// (rows eased in and out at once: what is shown is read when the press is done)
MotionGlobalConfig.skipAnimations = true;
const roots: Root[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
});

/** What React gave an element to do on a press. */
function press(el: FakeNode) {
  const props = Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))?.[1] as { onClick?: (e: unknown) => void } | undefined;
  if (!props?.onClick) throw new Error(`nothing to press on ${el.textContent}`);
  props.onClick({ detail: 1, button: 0, preventDefault() {}, stopPropagation() {} });
}

/**
 * The screen in a menu of its own - one row open at a time among it and `beside`, another row of the menu - its runs kept: for
 * structures that hold `facts` (none turnable, by default: no *Way round*), opened on the bond `bond`.
 */
async function mounted(sugar = true, facts: Partial<CleanUpFacts> = {}, bond?: number) {
  const runs: CleanUpOptions[] = [];
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  function Menu() {
    const [open, setOpen] = useState<string | null>(null);
    return (
      <ChoicesOpen value={{ open, setOpen }}>
        <button role="menuitem" onClick={() => setOpen(open === "Beside" ? null : "Beside")}>
          <span>Beside</span>
        </button>
        <CleanUpWithOptions rows={rowsFor({ whole: true, sugar, turnable: false, bond: false, reaction: false, stereoH: false, foldable: false, bridged: false, groups: false, ...facts })} bond={bond} run={(o) => runs.push(o)} />
      </ChoicesOpen>
    );
  }
  await act(async () => root.render(<Menu />));
  const buttons = () => at.all("button");
  const named = (text: string) => {
    const b = buttons().find((x) => x.childNodes[0]?.textContent === text);
    if (!b) throw new Error(`no row ${text}: ${buttons().map((x) => x.textContent).join(" | ")}`);
    return b;
  };
  const tap = async (text: string) => act(async () => press(named(text)));
  // (each option's row: its name and the choice it stands at, as it says them)
  const rows = () => buttons().flatMap((b) => (b.getAttribute("data-choice") ? [b.getAttribute("aria-label")] : []));
  const shown = () => buttons().map((b) => b.childNodes[0]?.textContent);
  return { runs, tap, rows, shown, named };
}

describe("Clean up with options", () => {
  it("opens in place to its options, each at its first choice, and a last row Clean up; shut, it shows none", async () => {
    const s = await mounted();
    expect(s.shown()).toEqual(["Beside", CLEAN_UP_WITH_OPTIONS]);
    expect(s.named(CLEAN_UP_WITH_OPTIONS).getAttribute("aria-expanded")).toBe("false");
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    expect(s.named(CLEAN_UP_WITH_OPTIONS).getAttribute("aria-expanded")).toBe("true");
    expect(s.rows()).toEqual(["Labels: Auto", "Chairs: Auto"]);
    expect(s.shown()).toEqual(["Beside", CLEAN_UP_WITH_OPTIONS, "Labels", "Chairs", "Clean up"]);
  });

  it("lists Chairs only where the structures hold a sugar unit", async () => {
    const s = await mounted(false);
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    expect(s.rows()).toEqual(["Labels: Auto"]);
  });

  it("opens a row to its choices, one row at a time; a choice picked shuts it, the row saying it, and runs nothing", async () => {
    const s = await mounted();
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    await s.tap("Labels");
    expect(s.shown()).toEqual(["Beside", CLEAN_UP_WITH_OPTIONS, "Labels", "Auto", "Written by name", "Written by name, alkyls drawn", "Drawn out", "Kept as written", "Chairs", "Clean up"]);
    // (another row opened: the first shuts)
    await s.tap("Chairs");
    expect(s.shown()).toEqual(["Beside", CLEAN_UP_WITH_OPTIONS, "Labels", "Chairs", "Auto", "Flat", "Clean up"]);
    await s.tap("Flat");
    expect(s.rows()).toEqual(["Labels: Auto", "Chairs: Flat"]);
    expect(s.shown()).toEqual(["Beside", CLEAN_UP_WITH_OPTIONS, "Labels", "Chairs", "Clean up"]);
    expect(s.runs).toEqual([]);
  });

  it("offers Written by name, alkyls drawn next to Written by name, in the one Labels row: picked, the row says it, and the run asks it", async () => {
    const s = await mounted(false);
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    await s.tap("Labels");
    await s.tap("Written by name, alkyls drawn");
    expect(s.rows()).toEqual(["Labels: Written by name, alkyls drawn"]);
    expect(s.runs).toEqual([]);
    await s.tap("Clean up");
    expect(s.runs).toEqual([{ labels: "byNameAlkylsDrawn", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" }]);
  });

  it("runs one Clean-up with what was picked, every option not picked at its first choice", async () => {
    const s = await mounted();
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    await s.tap("Clean up");
    await s.tap("Labels");
    await s.tap("Drawn out");
    await s.tap("Clean up");
    await s.tap("Chairs");
    await s.tap("Flat");
    await s.tap("Clean up");
    await s.tap("Labels");
    await s.tap("Written by name");
    await s.tap("Clean up");
    await s.tap("Labels");
    await s.tap("Kept as written");
    await s.tap("Clean up");
    expect(s.runs).toEqual([
      { labels: "auto", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" },
      { labels: "drawnOut", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" },
      { labels: "drawnOut", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "flat", shape: "asItComes", reaction: "own" },
      { labels: "byName", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "flat", shape: "asItComes", reaction: "own" },
      { labels: "kept", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "flat", shape: "asItComes", reaction: "own" },
    ]);
  });

  it("lists Way round where the structure can be turned: Standard and As it lies; opened on a bond, This bond level and This bond upright too", async () => {
    const s = await mounted(false, { turnable: true });
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    expect(s.rows()).toEqual(["Labels: Auto", "Way round: Standard"]);
    await s.tap("Way round");
    expect(s.shown()).toEqual(["Beside", CLEAN_UP_WITH_OPTIONS, "Labels", "Way round", "Standard", "As it lies", "Clean up"]);
    await s.tap("As it lies");
    expect(s.rows()).toEqual(["Labels: Auto", "Way round: As it lies"]);
    await s.tap("Clean up");
    expect(s.runs).toEqual([{ labels: "auto", wayRound: "asItLies", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" }]);
    const b = await mounted(false, { turnable: true, bond: true }, 1017);
    await b.tap(CLEAN_UP_WITH_OPTIONS);
    await b.tap("Way round");
    expect(b.shown()).toEqual(["Beside", CLEAN_UP_WITH_OPTIONS, "Labels", "Way round", "Standard", "As it lies", "This bond level", "This bond upright", "Clean up"]);
    await b.tap("This bond upright");
    expect(b.rows()).toEqual(["Labels: Auto", "Way round: This bond upright"]);
    // (picked, nothing run; run, the bond by its id)
    expect(b.runs).toEqual([]);
    await b.tap("Clean up");
    expect(b.runs).toEqual([{ labels: "auto", wayRound: { bond: 1017, lies: "upright" }, skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" }]);
  });

  it("lists Reaction where the structure lies in a step whose atom map is made: Each on its own and Alike across the arrow, the run asking the one picked", async () => {
    const s = await mounted(false, { reaction: true });
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    expect(s.rows()).toEqual(["Labels: Auto", "Reaction: Each on its own"]);
    await s.tap("Reaction");
    expect(s.shown()).toEqual(["Beside", CLEAN_UP_WITH_OPTIONS, "Labels", "Reaction", "Each on its own", "Alike across the arrow", "Clean up"]);
    await s.tap("Alike across the arrow");
    expect(s.rows()).toEqual(["Labels: Auto", "Reaction: Alike across the arrow"]);
    expect(s.runs).toEqual([]);
    await s.tap("Clean up");
    expect(s.runs).toEqual([{ labels: "auto", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "alike" }]);
    // (no step mapped: no row)
    const n = await mounted(false, { reaction: false });
    await n.tap(CLEAN_UP_WITH_OPTIONS);
    expect(n.rows()).toEqual(["Labels: Auto"]);
  });

  it("lists no Way round for a structure that holds a ring system in perspective, nor the bond's two with no bond", async () => {
    const s = await mounted(false, { turnable: false, bond: true }, 3);
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    expect(s.rows()).toEqual(["Labels: Auto"]);
    const n = await mounted(false, { turnable: true, bond: true });
    await n.tap(CLEAN_UP_WITH_OPTIONS);
    await n.tap("Way round");
    expect(n.shown().slice(-4)).toEqual(["Way round", "Standard", "As it lies", "Clean up"]);
  });

  it("keeps nothing once shut - pressed again, or another row of the menu opened: opened again, every option at its first choice", async () => {
    const s = await mounted();
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    await s.tap("Labels");
    await s.tap("Drawn out");
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    expect(s.shown()).toEqual(["Beside", CLEAN_UP_WITH_OPTIONS]);
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    expect(s.rows()).toEqual(["Labels: Auto", "Chairs: Auto"]);
    await s.tap("Chairs");
    await s.tap("Flat");
    await s.tap("Beside");
    expect(s.shown()).toEqual(["Beside", CLEAN_UP_WITH_OPTIONS]);
    await s.tap(CLEAN_UP_WITH_OPTIONS);
    expect(s.rows()).toEqual(["Labels: Auto", "Chairs: Auto"]);
    expect(s.runs).toEqual([]);
  });
});

describe("the screen and the form a conversation is told", () => {
  it("are one table: each row's choices, in order, are the form's values, and each pick asks what the form's value asks", () => {
    const form = optionsForm();
    const bond = 12;
    for (const row of CLEAN_UP_ROWS) {
      let picks = {};
      const set = rowSet(row, {}, (field, value) => (picks = { [field]: value }), bond);
      expect(set.options.map((o) => o.name)).toEqual(row.choices.map((c) => c.name));
      const p = form.properties[row.field];
      const [plain, besides] = "enum" in p ? [p] : p.anyOf;
      const values = [...plain.enum, ...(besides && "lies" in besides.properties ? besides.properties.lies.enum : [])];
      expect(values).toEqual(row.choices.map((c) => c.value));
      for (const [i, c] of row.choices.entries()) {
        // (a bond's choice given as the form gives one: the bond by its name)
        const given = "bond" in c ? JSON.stringify(bondGiven(bond, c.value)) : `"${c.value}"`;
        const read = optionsRead(JSON.parse(`{"${row.field}": ${given}}`));
        set.options[i].pick();
        expect(read.ok && read.options).toEqual(askedOf(picks));
      }
    }
  });
});

// (a structure's menu, drawn: the names listed under its icons)
const none = () => {};
const target = (t: Partial<MenuTarget>): MenuTarget => ({ kind: null, id: null, selection: "none", at: { x: 0, y: 0 }, x: 10, y: 10, within: { width: 800, height: 600 }, ...t });
function listed(t: MenuTarget, extra: Partial<Parameters<typeof PartMenu>[0]>) {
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
  const block = html.match(/<div role="group" aria-label="Frequent"[^>]*>((?:<div[^>]*>.*?<\/div>)*)<\/div>/);
  const rest = block ? html.replace(block[0], "") : html;
  return { names: [...rest.matchAll(/<button[^>]*>(?:<span>)?([^<]+)<\/span>/g)].map((m) => m[1]), html };
}
const cleanUpWith = { rows: rowsFor({ whole: true, sugar: false, turnable: false, bond: false, reaction: false, stereoH: false, foldable: false, bridged: false, groups: false }), run: none };
const scope = (menu: "structure" | "mixed" | "selection" | "parts", count: string) => ({ menu, thing: "This structure", count, more: true, ofKind: "6 atoms", whole: menu === "structure" });

describe("a structure's menu", () => {
  it("lists Clean up with options first under its icons, no key beside it, shut - and not at all where no option can change anything", () => {
    const at = target({ kind: "atom", id: 1, selection: "here", drawing: true });
    const m = listed(at, { scope: scope("structure", "This structure"), cleanUpWith });
    expect(m.names[0]).toBe(CLEAN_UP_WITH_OPTIONS);
    // (shut, its chevron where a key would stand: no key)
    expect(m.html).toMatch(/aria-expanded="false"[^>]*><span>Clean up with options<\/span><svg/);
    expect(m.html).not.toContain(">Clean up<");
    expect(listed(at, { scope: scope("structure", "This structure") }).names).not.toContain(CLEAN_UP_WITH_OPTIONS);
  });

  it("lists it in a selection of several kinds' menu and in the selection's on empty space, as their Clean-up of the structures", () => {
    const mixed = listed(target({ kind: "atom", id: 1, selection: "here", drawing: true }), { scope: scope("mixed", "3 atoms, 1 arrow"), cleanUpWith });
    expect(mixed.names).toContain(CLEAN_UP_WITH_OPTIONS);
    const page = listed(target({ kind: null, selection: "here", drawing: true }), { scope: scope("selection", "2 structures"), cleanUpWith });
    expect(page.names[0]).toBe(CLEAN_UP_WITH_OPTIONS);
  });

  it("lists it under Clean up this part, for a part selected, where the part has anything to set - and not where it has none", () => {
    const part = { rows: rowsFor({ whole: false, sugar: false, turnable: true, bond: true, reaction: false, stereoH: false, foldable: false, bridged: false, groups: false }), bond: 1004, run: none };
    const at = target({ kind: "bond", id: 1004, selection: "here", drawing: true });
    const m = listed(at, { scope: scope("parts", "3 atoms, 2 bonds"), onCleanUpPart: none, cleanUpWith: part });
    // (first under the icons, Clean up this part among them)
    expect(m.html).toContain('aria-label="Clean up this part"');
    expect(m.names[0]).toBe(CLEAN_UP_WITH_OPTIONS);
    expect(listed(at, { scope: scope("parts", "3 atoms, 2 bonds"), onCleanUpPart: none }).names).not.toContain(CLEAN_UP_WITH_OPTIONS);
    // (no part to clean up alone: none)
    expect(listed(at, { scope: scope("parts", "3 atoms, 2 bonds"), cleanUpWith: part }).names).not.toContain(CLEAN_UP_WITH_OPTIONS);
  });
});
