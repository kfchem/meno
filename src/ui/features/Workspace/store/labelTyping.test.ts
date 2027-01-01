import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument, setAtomChemistry } from "../document";
import { acsWorldOptions, NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { wordSpace } from "../../../../lib/chem/captions";
import { labelSetOf, layoutMolecule, runsPlaces, runsWidth, type Atom as LAtom, type TextRun } from "../../../../lib/chem/layout2d";
import { clickSpread, DRAW_BACK_MS, SPREAD_MS } from "../components/selectionShade";
import { lettersOver, WRITE_MS, writeMoving, writingAt, writtenLetters } from "../utils/writtenLetters";
import { LabelWords } from "../utils/labelWords";
import { frameClock } from "../../../theme/motion";

/** Runs set alike side by side as one. */
const joined = (runs: readonly TextRun[]) =>
  runs.reduce<TextRun[]>((out, { text, sub, sup, italic, mark }) => {
    const last = out[out.length - 1];
    if (last && !!last.sub === !!sub && !!last.sup === !!sup && !!last.italic === !!italic && !last.mark && !mark) last.text += text;
    else out.push({ text, sub, sup, italic, mark });
    return out;
  }, []);

/** Two carbons bonded, as the canvas has them. */
function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const c = st().addAtom(0, 0, "C");
  const x = st().addAtom(NOMINAL_BOND_LENGTH, 0, "C");
  st().addBond(c, x, 1);
  return { doc, st, c, x };
}

describe("a click on an atom (docs/EDITOR-2D.md, How it is worked)", () => {
  it("selects the atom alone at once - and the second click of a double-click takes it back, as it was", () => {
    const { st, c, x } = editor();
    st().setSel({ atoms: new Set([c]), bonds: new Set() }, c);
    st().clickSelectAtom(x);
    expect([...st().sel.atoms]).toEqual([x]);
    expect(st().clickShade).toMatchObject({ atomId: x, fresh: true, back: false });
    expect(st().clickTakeBack(x)).toBe(true);
    expect([...st().sel.atoms]).toEqual([c]);
    expect(st().selAnchor).toBe(c);
    expect(st().clickShade).toMatchObject({ atomId: x, back: true });
    // (once only, and only the atom clicked)
    expect(st().clickTakeBack(x)).toBe(false);
  });

  it("takes nothing back once something else is selected since, or another atom is pressed", () => {
    const { st, c, x } = editor();
    st().clickSelectAtom(x);
    expect(st().clickTakeBack(c)).toBe(false);
    st().selectStructure(x);
    expect(st().clickTakeBack(x)).toBe(false);
    expect(st().sel.atoms.size).toBe(2);
  });

  it("spreads its shade only where the atom was not selected before", () => {
    const { st, x } = editor();
    st().setSel({ atoms: new Set([x]), bonds: new Set() }, x);
    st().clickSelectAtom(x);
    expect(st().clickShade?.fresh).toBe(false);
  });

  it("spreads its shade from the atom in SPREAD_MS, and draws it back in DRAW_BACK_MS - eased, from nothing to whole and back", () => {
    expect(SPREAD_MS).toBe(160);
    expect(DRAW_BACK_MS).toBe(140);
    expect(clickSpread(0, false)).toBe(0);
    expect(clickSpread(SPREAD_MS / 2, false)).toBeGreaterThan(0.5);
    expect(clickSpread(SPREAD_MS, false)).toBe(1);
    expect(clickSpread(0, true)).toBe(1);
    expect(clickSpread(DRAW_BACK_MS / 2, true)).toBeLessThan(0.5);
    expect(clickSpread(DRAW_BACK_MS, true)).toBe(0);
  });
});

describe("a label written over an atom: begun, kept and let go", () => {
  it("grows its first letter out of the atom where begun by a letter - not from the menu, which may select what it says", () => {
    const { st, x } = editor();
    st().beginLabelEdit(x, "o");
    expect(st().labelEdit).toMatchObject({ active: true, value: "o", grow: true, selectAll: false });
    st().cancelLabelEdit();
    st().beginLabelEdit(x, "C", { select: true });
    expect(st().labelEdit).toMatchObject({ active: true, value: "C", grow: false, selectAll: true });
  });

  it("tells how it ended: kept and changed, kept as it was, or let go", () => {
    const { st, x } = editor();
    st().beginLabelEdit(x, "O");
    const n = st().labelEdit.n;
    st().commitLabelEdit("O");
    expect(st().labelEnd).toMatchObject({ n, atomId: x, how: "kept" });
    st().beginLabelEdit(x, "");
    st().setLabelEditValue("O");
    st().commitLabelEdit("O");
    expect(st().labelEnd?.how).toBe("same");
    st().beginLabelEdit(x, "N");
    st().cancelLabelEdit();
    expect(st().labelEnd?.how).toBe("cancelled");
    expect(st().model.atoms.find((a) => a.id === x)?.el).toBe("O");
    // (a cancel with nothing being written tells nothing new)
    const was = st().labelEnd;
    st().cancelLabelEdit();
    expect(st().labelEnd).toBe(was);
  });
});

describe("a label's letters as they are written over its atom", () => {
  const o = acsWorldOptions([], [], { units: "world" });
  const set = labelSetOf(o);
  it("are bold over an atom whose label is, where they are regular over another: as the label is drawn once kept", () => {
    const { items } = writtenLetters("NH2", o.fontPx, set);
    const over = lettersOver({ weight: "bold" }, items);
    expect(over.flatMap((t) => t.runs ?? []).map((r) => r.bold)).toEqual(over.flatMap((t) => t.runs ?? []).map(() => true));
    expect(over.map((t) => [t.text, t.x, t.y])).toEqual(items.map((t) => [t.text, t.x, t.y]));
    expect(lettersOver({}, items)).toBe(items);
    expect(lettersOver(undefined, items)).toBe(items);
  });

  it("sets its first letter on the atom - a two-letter symbol's middle", () => {
    const one = writtenLetters("O", o.fontPx, set);
    expect(one.dx).toBeCloseTo(0, 9);
    const more = writtenLetters("OMe", o.fontPx, set);
    expect(more.dx).toBeGreaterThan(0);
    // (its items about the atom: the set's middle that far right of it)
    expect(more.items[0].x - more.laid.items[0].x).toBeCloseTo(more.dx, 9);
    expect(writtenLetters("Cl", o.fontPx, set).dx).toBe(0);
  });

  it("leaves its letters where they are as a space is typed at either end - the space hangs off them, the caret past it", () => {
    const at = (t: string) => writtenLetters(t, o.fontPx, set).items.map((i) => ({ x: i.x, text: i.text }));
    expect(at("OMe ")).toEqual(at("OMe"));
    expect(at("OMe  ")).toEqual(at("OMe"));
    expect(at(" O")).toEqual(at("O"));
    expect(writtenLetters("Cl ", o.fontPx, set).dx).toBe(0);
    // (one typed between its letters: set as typed, the letters after it on by a space)
    expect(at("Grubbs II")[0].text).toBe("Grubbs II");
    expect(at("Grubbs  II")[0].text).toBe("Grubbs  II");
  });

  it("sets its letters as the drawing sets them once it is kept, so that none moves or turns at Enter", () => {
    const shown = (runs: readonly TextRun[]) => runs.map((r) => (r.mark ? `(${r.text})` : r.sub ? `_${r.text}` : r.sup ? `^${r.text}` : r.italic ? `/${r.text}/` : r.text)).join("|");
    const known: [string, Partial<LAtom>, string, string?][] = [
      // (butyl on sulfur on an atom, where words on the page name tin's bond)
      ["Sn-Bu", { el: "Sn-Bu" }, "S|/n/|-Bu"],
      ["Os-Bu", { el: "Os-Bu" }, "O|/s/|-Bu"],
      ["N3", { el: "N3" }, "N|_3"],
      // (a charge of one a sign in the letters while they are written, and in its circle once kept, as NH3+'s is: the letters before it stay)
      ["PF6-", { el: "PF6-" }, "PF|_6|^\u2212", "PF|_6|(\u2212)"],
      ["R12", { el: "R#", rgroups: [12] }, "R|^12"],
    ];
    for (const [text, atom, as, kept = as] of known) {
      expect(shown(writtenLetters(text, o.fontPx, set).items[0].runs!), text).toBe(as);
      const drawn = layoutMolecule([{ id: 0, x: 0, y: 0, el: "C" }, { id: 1, x: NOMINAL_BOND_LENGTH, y: 0, el: "C", ...atom }], [{ a1: 0, a2: 1, order: 1 }], o, 1).texts.filter((t) => t.atom === 1);
      expect(drawn.map((t) => shown(joined(t.runs!))), text).toEqual([kept]);
    }
    // (an element with its charge as ever)
    expect(shown(writtenLetters("Fe2+", o.fontPx, set).items[0].runs!)).toBe("Fe|^2+");
    expect(shown(writtenLetters("NH3+", o.fontPx, set).items[0].runs!)).toBe("NH|_3|^+");
  });

  it("sets the label an atom has already as it is kept: the number of the R atom behind R2N raised, and lowered once the letters say another", () => {
    const over: Partial<LAtom> & { el: string } = { el: "R2N", abbrev: { atoms: [{ x: 0, y: 0, el: "N" }, { x: 1, y: 0, el: "R#", rgroups: [2] }], bonds: [{ a1: 0, a2: 1, order: 1 }], attach: [0] } };
    const shown = (text: string, on?: typeof over) => writtenLetters(text, o.fontPx, set, on).items[0].runs!.map((r) => (r.sub ? "_" : r.sup ? "^" : "") + r.text).join("");
    expect(shown("R2N", over)).toBe("R^2N");
    expect(shown("R2N+", { ...over, charge: 1 })).toBe("R^2N^+");
    expect(shown("R2NH", over)).toBe("R_2NH");
    expect(shown("R2N")).toBe("R_2N");
  });

  it("raises an R atom's number typed so, R^2N, and its caret has a place at every letter typed, the ^ of no width", () => {
    const { items, places } = writtenLetters("R^2N", o.fontPx, set);
    const runs = items[0].runs!;
    expect(runs.map((r) => (r.sub ? "_" : r.sup ? "^" : "") + r.text).join("")).toBe("R^2N");
    const along = runsPlaces(runs, o.fontPx, set);
    const half = runsWidth([{ text: "R" }], o.fontPx, set) / 2;
    expect(places.at.map((p) => p.x)).toEqual([along[0], along[1], along[1], along[2], along[3]].map((x) => expect.closeTo(x - half, 9)));
    // (a charge typed so has them too)
    for (const p of writtenLetters("SO4^2-", o.fontPx, set).places.at) expect(p.x).not.toBeNaN();
    const words = new LabelWords("R");
    words.edit({ from: 1, to: 1, insert: "\u00b2" });
    words.edit({ from: 3, to: 3, insert: "N" });
    expect(words.text).toBe("R^2N");
  });

  it("keeps a label as it was opened and closed: an R atom of two numbers, a label nobody reads with a group behind it", () => {
    const { doc, st, x } = editor();
    const closed = (chem: Parameters<typeof setAtomChemistry>[2], typed?: string) => {
      doc.edit("set", (d) => setAtomChemistry(d, x, chem));
      const was = st().model.atoms.find((a) => a.id === x)!;
      st().beginLabelEdit(x);
      const opened = st().labelEdit.value;
      if (typed) st().setLabelEditValue(typed);
      st().commitLabelEdit(typed ?? opened);
      return { opened, was, is: st().model.atoms.find((a) => a.id === x)! };
    };
    const two = closed({ el: "R#", rgroups: [1, 2] });
    expect(two.opened).toBe("R1,2");
    expect(two.is).toEqual(two.was);
    expect(closed({ el: "R#", rgroups: [1, 2] }, "R1,3").is).toMatchObject({ el: "R#", rgroups: [1, 3] });
    const abbrev = { atoms: [{ x: 0, y: 0, el: "O" }, { x: 1, y: 0, el: "C" }], bonds: [{ a1: 0, a2: 1, order: 1 as const }], attach: [0] };
    const kept = closed({ el: "Linker", abbrev });
    expect(kept.was.abbrev).toBeDefined();
    expect(kept.is).toEqual(kept.was);
    // (another label typed over it is that label, with nothing of the group's)
    expect(closed({ el: "Linker", abbrev }, "Linkers").is.abbrev).toBeUndefined();
  });

  it("has a caret's place before each letter and at the end, a space's width for each space at its ends", () => {
    const { places, items } = writtenLetters("N3 ", o.fontPx, set);
    const along = runsPlaces(items[0].runs!, o.fontPx, set);
    expect(places.at).toHaveLength(4);
    // (the N on the atom: its left edge half its width before it)
    const half = runsWidth([{ text: "N" }], o.fontPx, set) / 2;
    expect(places.at.map((p) => p.x)).toEqual([0, along[1], along[2], along[2] + wordSpace(o.fontPx, set)].map((x) => expect.closeTo(x - half, 9)));
    expect(writtenLetters(" O", o.fontPx, set).places.at.map((p) => p.x)[1]).toBeCloseTo(-runsWidth([{ text: "O" }], o.fontPx, set) / 2, 9);
    expect(writtenLetters("", o.fontPx, set)).toMatchObject({ items: [], dx: 0, places: { at: [{ line: 0, x: 0 }] } });
  });

  it("brings the bonds round over WRITE_MS a step at a time, each step from where the one before had come", () => {
    expect(WRITE_MS).toBe(120);
    const first = { n: 1, text: "O", items: [], since: 0, hidden: true };
    const next = { n: 2, text: "OM", items: [], since: 60, was: first, hidden: true };
    expect(writingAt(first, 0).k).toBe(0);
    // (eased in and out: gentle off the start, half way at half the time)
    expect(writingAt(first, 10).k).toBeLessThan(0.01);
    expect(writingAt(first, 60).k).toBeCloseTo(0.5, 9);
    const at = writingAt(next, 90);
    expect(at.k).toBeGreaterThan(0);
    expect(at.was?.k).toBeGreaterThan(writingAt(first, 60).k);
    // (there: what it came from let go)
    expect(writingAt(next, 60 + WRITE_MS)).toEqual({ items: [], k: 1, hidden: true });
    expect(writeMoving(next, 100)).toBe(true);
    expect(writeMoving(next, 60 + WRITE_MS)).toBe(false);
  });
});

describe("a short motion's clock, counted by the frames drawn", () => {
  it("takes a frame slow to come no further than one on time - a busy canvas skips none of the motion", () => {
    const c = frameClock();
    c.tick(1 / 60);
    expect(c.now()).toBeCloseTo(1000 / 60, 9);
    // (a tenth of a second late: a 60th of one)
    c.tick(0.1);
    expect(c.now()).toBeCloseTo(2000 / 60, 9);
    // (a 120 Hz display's frames as they come)
    c.tick(1 / 120);
    expect(c.now()).toBeCloseTo(2000 / 60 + 1000 / 120, 9);
  });
});

describe("a label typed over an atom that is selected with others (docs/EDITOR-2D.md, Labels typed in place)", () => {
  it("is written on every atom selected, in one undo step - atoms alone", () => {
    const { doc, st, c, x } = editor();
    const before = st().model.bonds.length;
    const depth = doc.history().undoDepth;
    st().setSel({ atoms: new Set([c, x]), bonds: new Set([st().model.bonds[0].id]) }, c);
    // (begun on the atoms selected, as a letter typed over one of them begins it: utils/labelTyping `labelBegunOn`)
    st().beginLabelEdit(c, "N", { atoms: [c, x] });
    st().setLabelEditValue("N");
    st().commitLabelEdit();
    expect(st().model.atoms.map((a) => a.el)).toEqual(["N", "N"]);
    // (the bond selected with them is as it was)
    expect(st().model.bonds).toHaveLength(before);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(st().model.atoms.map((a) => a.el)).toEqual(["C", "C"]);
  });

  it("is that atom's alone where it is not selected, where it is selected alone, or where it was begun from a menu", () => {
    const { doc, st, c, x } = editor();
    const write = (atom: number, begin: () => void) => {
      begin();
      st().setLabelEditValue("O");
      st().commitLabelEdit();
      expect(st().model.atoms.find((a) => a.id === atom)!.el).toBe("O");
    };
    // (the other atom selected, this one not)
    st().setSel({ atoms: new Set([x]), bonds: new Set() }, x);
    write(c, () => st().beginLabelEdit(c, "O"));
    expect(st().model.atoms.find((a) => a.id === x)!.el).toBe("C");
    // (selected alone)
    st().setSel({ atoms: new Set([x]), bonds: new Set() }, x);
    write(x, () => st().beginLabelEdit(x, "O"));
    expect(st().model.atoms.find((a) => a.id === c)!.el).toBe("O");
    doc.undo();
    doc.undo();
    // (both selected, but begun from a menu: no letter typed)
    st().setSel({ atoms: new Set([c, x]), bonds: new Set() }, c);
    write(c, () => st().beginLabelEdit(c, "", { select: true }));
    expect(st().model.atoms.find((a) => a.id === x)!.el).toBe("C");
  });

  it("leaves an atom that is not selected alone, with two others selected - and puts it back in one undo step", () => {
    const { doc, st, c, x } = editor();
    const y = st().addAtom(2 * NOMINAL_BOND_LENGTH, 0, "C");
    st().setSel({ atoms: new Set([c, x]), bonds: new Set() }, c);
    const depth = doc.history().undoDepth;
    // (a letter typed over y, which is not among the two selected)
    st().beginLabelEdit(y, "N");
    st().setLabelEditValue("N");
    st().commitLabelEdit();
    const el = (id: number) => st().model.atoms.find((a) => a.id === id)!.el;
    expect([el(c), el(x), el(y)]).toEqual(["C", "C", "N"]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect([el(c), el(x), el(y)]).toEqual(["C", "C", "C"]);
  });

  it("keeps each atom's own element and radical, where only a charge is typed", () => {
    const { doc, st, c, x } = editor();
    doc.edit("set", (d) => setAtomChemistry(d, c, { el: "N", radical: "doublet" }));
    st().setSel({ atoms: new Set([c, x]), bonds: new Set() }, c);
    st().beginLabelEdit(c, "+", { atoms: [c, x] });
    st().setLabelEditValue("+");
    st().commitLabelEdit();
    const [n, carbon] = [c, x].map((id) => st().model.atoms.find((a) => a.id === id)!);
    expect([n.el, n.charge, n.radical]).toEqual(["N", 1, "doublet"]);
    expect([carbon.el, carbon.charge, carbon.radical]).toEqual(["C", 1, undefined]);
  });
});
