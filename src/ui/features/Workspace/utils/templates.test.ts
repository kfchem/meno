import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useAppSettings, acceptAppSettings, settingsFileText } from "../../../../lib/settings/appSettings";
import { labelProblem } from "../../../../lib/chem/abbreviations";
import { styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Drawn, EditorState, Model } from "../store/types";
import { identityOfDrawn } from "../chem/identityOf";
import { enterDoes, fieldReadings, fieldRows, readingSaid, type FieldReading } from "../quickAddSmiles";
import type { FieldAim } from "./fieldAim";
import { groupTyped, namedDrawn, putDownSmiles, putDownTemplate, TEMPLATE_STEP, templateTyped } from "./quickAddSmiles";
import { editorLayoutOptions } from "../layoutOptions";
import { arrowBox, captionBox } from "./extent";
import { arrowReach } from "../../../../lib/chem/arrowBranches";
import { drawnFromSmiles } from "./smilesDrawn";
import { labelIsTemplate, removeTemplate, renameTemplate, saveTemplate, templateDrawing, templateFormula, templateNamed, templateNameProblem, templateSelected, templateTaken } from "./templates";

const L = NOMINAL_BOND_LENGTH;
/** Testosterone, its six stereocentres written by hand. */
const TESTOSTERONE = "C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@]34C)[C@@H]1CC[C@@H]2O";
/** L-alanine as its zwitterion. */
const ALANINE = "C[C@H]([NH3+])C(=O)[O-]";

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}

/** `m` as nobody but a chemist would lay it: turned by 17 degrees and drawn out sideways by a tenth - its wedges saying what they said. */
function laidByHand(m: Model): Model {
  const [c, s] = [Math.cos((17 * Math.PI) / 180), Math.sin((17 * Math.PI) / 180)];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: 1.1 * (a.x * c - a.y * s), y: a.x * s + a.y * c })) };
}

/** `smiles` on the page of `st`, laid by hand, and its atoms selected; their ids, in the SMILES's order. */
function drawnOnPage(st: () => EditorState, smiles: string): number[] {
  const before = new Set(st().model.atoms.map((a) => a.id));
  st().pasteModel(laidByHand(drawnFromSmiles(smiles)));
  const ids = st().model.atoms.filter((a) => !before.has(a.id)).map((a) => a.id);
  st().setSel({ atoms: new Set(ids), bonds: new Set(st().model.bonds.filter((b) => ids.includes(b.a)).map((b) => b.id)) });
  return ids;
}

/** What is selected on the page kept as a template by `name`. */
function keep(st: () => EditorState, name: string): string {
  return saveTemplate(name, templateTaken(st(), templateSelected(st()).of)!);
}

/** Quick Add opened by Space pressed twice on the page of `st`, aimed at `aim`, `text` typed in its field and Enter pressed on row `row`: what was offered and what Enter did. */
function typed(e: ReturnType<typeof editor>, text: string, aim?: FieldAim, row = 0) {
  e.st().setQuickAdd({ at: { x: 40, y: 25 }, x: 100, y: 100, within: { width: 800, height: 600 }, typed: true, ...(aim ? { aim } : {}) });
  const asked = e.st().quickAdd!;
  const onGroup = groupTyped(e.store, asked);
  const onTemplate = templateTyped(e.store, asked);
  const { readings, group, refused } = fieldReadings(text, true, onGroup, onTemplate);
  const rows = fieldRows(readings, false, group);
  const does = enterDoes(rows, row, false, group);
  const chosen: FieldReading | undefined = rows.offered[row];
  if (does === "template" && chosen?.as === "template") onTemplate.draw(chosen);
  else if (does === "group" && !refused) onGroup.draw(group!);
  else if (does === "named" && chosen?.as === "label") putDownSmiles(e.store, asked, namedDrawn(chosen.label));
  return { said: rows.offered.map(readingSaid), does, refused };
}

/** Each atom's place from the first's, to a millionth of a unit. */
const shape = (atoms: Model["atoms"]) => atoms.map((a) => [Number((a.x - atoms[0].x).toFixed(6)), Number((a.y - atoms[0].y).toFixed(6))]);
/** The bonds by their ends' places among the atoms: which, how many and how they are drawn. */
const joins = (m: Model) => {
  const at = new Map(m.atoms.map((a, i) => [a.id, i]));
  return m.bonds.map((b) => [at.get(b.a), at.get(b.b), b.order, b.stereo ?? "none", b.narrow == null ? null : at.get(b.narrow), b.color ?? null]);
};

beforeEach(() => useAppSettings.setState({ templates: [] }));
afterEach(() => useAppSettings.setState({ templates: [], abbreviations: [] }));

describe("a drawing kept as a template, and its name typed", () => {
  it("comes back on another page exactly as it was laid: each atom's place, its wedges and configuration, its colours and its words", () => {
    const from = editor();
    const ids = drawnOnPage(from.st, TESTOSTERONE);
    // (a methyl red, an atom highlighted; and words written among its rings)
    from.st().colourParts({ atoms: [ids[0]], bonds: [] }, "color", "#cd4560");
    from.st().colourParts({ atoms: [ids[11]], bonds: [] }, "highlight", "#2a9d8f");
    const middle = from.st().model.atoms.find((a) => a.id === ids[5])!;
    from.st().addCaption("A/B trans", middle.x, middle.y);
    const was = from.st().model;
    from.st().setSel({ atoms: new Set(ids), bonds: new Set() });
    keep(from.st, "testosterone");

    const to = editor();
    const typedIn = typed(to, "testosterone");
    // (theirs first, then the common compound of that name)
    expect(typedIn).toMatchObject({ said: ["testosterone \u00b7 C19H28O2", "testosterone \u00b7 C19H28O2"], does: "template" });
    const now = to.st().model;
    expect(shape(now.atoms)).toEqual(shape(was.atoms));
    expect(joins(now)).toEqual(joins(was));
    expect(identityOfDrawn(now).text).toBe(identityOfDrawn(drawnFromSmiles(TESTOSTERONE)).text);
    // (not what a layout of Meno's gives: a bond along x is a tenth longer)
    expect(shape(now.atoms)).not.toEqual(shape(drawnFromSmiles(TESTOSTERONE).atoms));
    expect(now.atoms[0].color).toBe("#cd4560");
    expect(now.atoms[11].highlight).toBe("#2a9d8f");
    expect(to.st().captions.map((c) => c.text)).toEqual(["A/B trans"]);
    // (its words stand from the atoms as they stood)
    const [c, d] = [from.st().captions[0], to.st().captions[0]];
    expect([d.x - now.atoms[0].x, d.y - now.atoms[0].y].map((v) => Number(v.toFixed(6)))).toEqual([c.x - was.atoms[0].x, c.y - was.atoms[0].y].map((v) => Number(v.toFixed(6))));
  });

  it("keeps charges, labels and a filled ring, and is one step to undo, and to have back", () => {
    const from = editor();
    drawnOnPage(from.st, ALANINE);
    const ring = drawnOnPage(from.st, "c1ccccc1");
    const key = [...ring].sort((a, b) => a - b).join("-");
    from.st().fillRings([key], "#ffcc00");
    from.st().setSel({ atoms: new Set(from.st().model.atoms.map((a) => a.id)), bonds: new Set() });
    keep(from.st, "Ala and ring");
    const was = from.st().model;

    const to = editor();
    const blank = to.doc.getState();
    typed(to, "ala and ring");
    const now = to.st().model;
    expect(shape(now.atoms)).toEqual(shape(was.atoms));
    expect(now.atoms.map((a) => a.charge ?? 0)).toEqual(was.atoms.map((a) => a.charge ?? 0));
    expect(now.atoms.reduce((n, a) => n + Math.abs(a.charge ?? 0), 0)).toBe(2);
    expect(Object.values(to.st().ringFills)).toEqual(["#ffcc00"]);
    expect(to.doc.history()).toMatchObject({ undoDepth: 1, undoLabel: TEMPLATE_STEP });
    // (selected, to be moved on)
    expect(to.st().sel.atoms.size).toBe(now.atoms.length);
    to.doc.undo();
    expect(to.st().model.atoms).toEqual([]);
    expect(to.st().ringFills).toEqual(blank.ringFills ?? {});
    to.doc.redo();
    expect(shape(to.st().model.atoms)).toEqual(shape(was.atoms));
    expect(Object.values(to.st().ringFills)).toEqual(["#ffcc00"]);
  });

  it("keeps an aromatic ring's circle, of naphthalene's two rings the one that has it, on another page and out of Settings' file", () => {
    const from = editor();
    const ids = drawnOnPage(from.st, "c1ccc2ccccc2c1");
    const all = { ...from.st(), aromaticEnabled: true };
    const rings = Object.keys(templateTaken(all, templateSelected(all).of)!.aromaticRings!);
    // (of a page that gives every aromatic ring its circle, each that can have one)
    expect(rings.length).toBeGreaterThan(0);
    expect(templateTaken(from.st(), templateSelected(from.st()).of)!.aromaticRings).toBeUndefined();
    from.st().toggleRing(rings[0]);
    from.st().setSel({ atoms: new Set(ids), bonds: new Set() });
    keep(from.st, "my naphthalene");
    const { templates } = useAppSettings.getState();
    useAppSettings.setState({ templates: acceptAppSettings(JSON.parse(settingsFileText({ ...acceptAppSettings({}), templates }))).templates });

    const to = editor();
    typed(to, "my naphthalene");
    const at = new Map(from.st().model.atoms.map((a, i) => [a.id, i]));
    const now = to.st().model.atoms.map((a) => a.id);
    const there = rings[0].split("-").map((id) => now[at.get(Number(id))!]).sort((a, b) => a - b).join("-");
    expect(to.st().aromaticRings).toEqual({ [there]: true });
    to.doc.undo();
    expect(to.st().aromaticRings).toEqual({});
  });

  it("goes where the field is aimed on empty page, never over what is there; with an atom or a bond aimed at, it is put down whole on its own", () => {
    const from = editor();
    drawnOnPage(from.st, "C1CCCCC1");
    keep(from.st, "my six");
    const to = editor();
    typed(to, "my six", { at: { x: 7, y: -3 } });
    const mid = (atoms: Model["atoms"]) => ({ x: atoms.reduce((s, a) => s + a.x, 0) / atoms.length, y: atoms.reduce((s, a) => s + a.y, 0) / atoms.length });
    const first = to.st().model.atoms;
    expect(mid(first).x).toBeCloseTo(7, 6);
    expect(mid(first).y).toBeCloseTo(-3, 6);
    // (again at the same place: beside it, clear by more than half a bond, none of the first moved)
    typed(to, "my six", { at: { x: 7, y: -3 } });
    const second = to.st().model.atoms.filter((a) => !first.some((b) => b.id === a.id));
    expect(second).toHaveLength(6);
    expect(Math.min(...second.flatMap((a) => first.map((b) => Math.hypot(a.x - b.x, a.y - b.y))))).toBeGreaterThan(L);
    expect(to.st().model.atoms.slice(0, 6).map((a) => [a.x, a.y])).toEqual(first.map((a) => [a.x, a.y]));
    // (aimed at an atom, and at a bond: no bond made to it, nothing refused)
    for (const aim of [{ atom: first[0].id }, { bond: to.st().model.bonds[0].id }] as FieldAim[]) {
      const before = to.st().model;
      const did = typed(to, "my six", aim);
      expect(did).toMatchObject({ does: "template", refused: null });
      const after = to.st().model;
      expect([after.atoms.length - before.atoms.length, after.bonds.length - before.bonds.length]).toEqual([6, 6]);
    }
  });

  it("has its arrows and words clear of what is there too, wherever it is asked for about a benzene on the page", () => {
    // (cyclohexane with something standing out to its left: an arrow, one with two heads, or words)
    for (const kind of ["arrow", "fork", "words"] as const) {
      const from = editor();
      const ids = drawnOnPage(from.st, "C1CCCCC1");
      const atoms = from.st().model.atoms;
      const mid = { x: atoms.reduce((n, a) => n + a.x, 0) / 6, y: atoms.reduce((n, a) => n + a.y, 0) / 6 };
      const id = kind === "words" ? from.st().addCaption("reflux, 12 h", mid.x - 6 * L, mid.y) : from.st().addArrow(mid.x - 6 * L, mid.y, 0, 4 * L);
      if (kind === "fork") from.st().addArrowHead(id);
      from.store.setState({ sel: { atoms: new Set(ids), bonds: new Set() }, selArrows: new Set(kind === "words" ? [] : [id]), selCaptions: new Set(kind === "words" ? [id] : []) });
      keep(from.st, `with ${kind}`);
      for (let step = -8; step <= 8; step++) {
        const to = editor();
        drawnOnPage(to.st, "c1ccccc1");
        const there = to.st().model.atoms;
        typed(to, `with ${kind}`, { at: { x: there[0].x + step * L, y: there[0].y } });
        const box = kind === "words" ? captionBox(to.st().captions[0], editorLayoutOptions(styleOf(to.st().docStyle))) : arrowBox(to.st().arrows[0]);
        // (its second head and the line to it, too: kept, and in its box)
        if (kind === "fork") {
          const reach = arrowReach(to.st().arrows[0]);
          expect(reach.length).toBeGreaterThan(2);
          expect(box.y1 - box.y0).toBeGreaterThan(L);
          expect(reach.every((p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1)).toBe(true);
        }
        expect(there.filter((p) => p.x > box.x0 - L / 2 && p.x < box.x1 + L / 2 && p.y > box.y0 - L / 2 && p.y < box.y1 + L / 2), `${kind}, ${step} bonds off`).toEqual([]);
        // (as far from its ring as it was kept)
        const ring = to.st().model.atoms.slice(there.length);
        const x = kind === "words" ? to.st().captions[0].x : to.st().arrows[0].x;
        expect(x - ring.reduce((n, a) => n + a.x, 0) / 6).toBeCloseTo(-6 * L, 6);
      }
    }
  });

  it("is brought to the page's style where it was kept in another: its words as large in print, its structure as it was", () => {
    const from = editor();
    const ids = drawnOnPage(from.st, "C1CCCCC1");
    const a = from.st().model.atoms.find((x) => x.id === ids[0])!;
    from.st().addCaption("i", a.x, a.y);
    const part = templateTaken(from.st(), templateSelected(from.st()).of)!;
    expect(part.bondPt).toBeGreaterThan(0);
    expect(part.labelPt).toBeGreaterThan(0);
    saveTemplate("half", { ...part, labelPt: part.labelPt! * 2 });
    const to = editor();
    typed(to, "half");
    expect(shape(to.st().model.atoms)).toEqual(shape(from.st().model.atoms));
    expect(to.st().captions[0].size).toBeCloseTo(part.labelPt! * 2, 6);
  });

  it("leaves behind what is the page's and not the drawing's: a compound's number, and where an atom was read from", () => {
    const from = editor();
    const ids = drawnOnPage(from.st, "C1CCCCC1");
    const a = from.st().model.atoms.find((x) => x.id === ids[0])!;
    const page: EditorState = {
      ...from.st(),
      captions: [
        { id: 1, x: a.x, y: a.y, text: "1a", of: { atom: ids[0] }, number: true },
        { id: 2, x: a.x, y: a.y, text: "endo", of: { atom: ids[0] } },
      ],
      model: { ...from.st().model, atoms: from.st().model.atoms.map((x) => (x.id === ids[0] ? { ...x, unsure: { said: ["C or G?"], as: "C" }, stack: { id: 1 } as never } : x)) },
    };
    const part = templateTaken(page, templateSelected(page).of)!;
    expect(part.captions?.map((c) => c.text)).toEqual(["endo"]);
    expect(part.atoms.some((x) => "unsure" in x || "stack" in x)).toBe(false);
  });

  it("takes words and arrows selected with the drawing, however far from it, and says where something else selected is not kept", () => {
    const from = editor();
    drawnOnPage(from.st, "C1CCCCC1");
    const words = from.st().addCaption("far away", 60, 60);
    const near = from.st().sel;
    expect(templateTaken(from.st(), templateSelected(from.st()).of)!.captions).toBeUndefined();
    from.store.setState({ sel: near, selCaptions: new Set([words]) });
    expect(templateTaken(from.st(), templateSelected(from.st()).of)!.captions?.map((c) => c.text)).toEqual(["far away"]);
    expect(templateSelected(from.st()).more).toBe(false);
    from.store.setState({ sel3d: new Set([1]) });
    expect(templateSelected(from.st()).more).toBe(true);
    // (nor is an orbital free on the page: a template is a drawing's atoms and what is on them)
    const orbital = from.st().putOrbital("p", { at: { x: -30, y: 0 } })!;
    from.store.setState({ sel: near, sel3d: new Set(), selPushes: new Set([orbital]) });
    expect(templateSelected(from.st()).more).toBe(true);
  });
});

describe("a template of a drawing with brackets round it", () => {
  it("does not keep the brackets, and says so", () => {
    const from = editor();
    const ids = drawnOnPage(from.st, "C1CCCCC1");
    const { sel } = from.st();
    expect(templateSelected(from.st()).more).toBe(false);
    from.st().addShape({ kind: "brackets", x0: -5, y0: -5, x1: 5, y1: 5, around: ids });
    from.store.setState({ sel, selShapes: new Set() });
    expect(templateSelected(from.st()).more).toBe(true);
    expect("shapes" in templateTaken(from.st(), templateSelected(from.st()).of)!).toBe(false);
  });
});

describe("what a template's name typed reads as", () => {
  const six = () => {
    const e = editor();
    drawnOnPage(e.st, "C1CCCCC1");
    return templateTaken(e.st(), templateSelected(e.st()).of) as Drawn;
  };

  it("is the template first, typed as it was named, with what else the text is beside it: a pincer named PNP, and the chain of that SMILES", () => {
    saveTemplate("PNP", six());
    expect(typed(editor(), "PNP")).toMatchObject({ said: ["PNP \u00b7 C6H12", "SMILES \u00b7 H5NP2"], does: "template" });
    expect(typed(editor(), "PNP", undefined, 1).does).toBe("smiles");
    // (in letters of an input method's width, and with spaces about it)
    expect(typed(editor(), " \uff30\uff2e\uff30 ").does).toBe("template");
    // (part of its name is not its name)
    expect(typed(editor(), "PN").said).not.toContain("PNP \u00b7 C6H12");
  });

  it("comes after what the text is where it is typed in other capitals: Ph is phenyl still, with a template named ph", () => {
    saveTemplate("ph", six());
    expect(typed(editor(), "Ph")).toMatchObject({ said: ["Ph \u00b7 C6H6", "ph \u00b7 C6H12"], does: "group" });
    expect(typed(editor(), "ph")).toMatchObject({ does: "template" });
    // (nothing else read: in any capitals)
    saveTemplate("Steroid core", six());
    expect(typed(editor(), "steroid  CORE")).toMatchObject({ said: ["Steroid core \u00b7 C6H12"], does: "template" });
  });

  it("comes before a common compound of its name in any capitals, and wherever the field is aimed; after any other compound's", () => {
    saveTemplate("Cholesterol", six());
    saveTemplate("Toluene", six());
    for (const text of ["cholesterol", "Cholesterol", "CHOLESTEROL"])
      expect([text, typed(editor(), text)]).toMatchObject([text, { said: ["Cholesterol \u00b7 C6H12", "cholesterol \u00b7 C27H46O"], does: "template" }]);
    const e = editor();
    drawnOnPage(e.st, "C1CCCCC1");
    const { atoms, bonds } = e.st().model;
    for (const aim of [{ atom: atoms[0].id }, { bond: bonds[0].id }] as FieldAim[]) expect(typed(e, "cholesterol", aim)).toMatchObject({ said: ["Cholesterol \u00b7 C6H12", "cholesterol \u00b7 C27H46O"], does: "template" });
    // (the compound a row away)
    expect(typed(editor(), "cholesterol", undefined, 1).does).toBe("named");
    expect(typed(editor(), "toluene")).toMatchObject({ said: ["toluene \u00b7 C7H8", "Toluene \u00b7 C6H12"], does: "named" });
  });

  it("is put down where what else the text is would be refused: a side chain written with its star, typed at a bond", () => {
    const e = editor();
    drawnOnPage(e.st, "C1CCCCC1");
    const aim: FieldAim = { bond: e.st().model.bonds[0].id };
    // (no template so named: no ring, so refused on a bond)
    expect(typed(e, "*CC(N)=O", aim).refused).not.toBeNull();
    e.st().setQuickAdd(null);
    saveTemplate("*CC(N)=O", six());
    expect(typed(e, "*CC(N)=O", aim)).toMatchObject({ does: "template", refused: null });
    expect(e.st().model.atoms).toHaveLength(12);
  });

  it("is not read where no template has it, nor where its drawing is in a form not known here", () => {
    expect(typed(editor(), "steroid").said).toEqual([]);
    useAppSettings.setState({ templates: [{ id: "t-1", name: "steroid", saved: 0, drawing: { format: "meno-structure", version: 9999, atoms: [{ id: 1, x: 0, y: 0, el: "C" }], bonds: [] } }] });
    expect(templateDrawing(useAppSettings.getState().templates[0])).toBeNull();
    expect(typed(editor(), "steroid").said).toEqual([]);
  });

  it("puts nothing down once its Quick Add has gone, or the template has", () => {
    const id = saveTemplate("six", six());
    const e = editor();
    e.st().setQuickAdd({ at: { x: 0, y: 0 }, x: 0, y: 0, within: { width: 800, height: 600 } });
    const asked = e.st().quickAdd!;
    const reading = templateTyped(e.store, asked).read("six")!.reading;
    e.st().setQuickAdd(null);
    expect(putDownTemplate(e.store, asked, reading)).toBe(false);
    e.st().setQuickAdd(asked);
    removeTemplate(id);
    expect(putDownTemplate(e.store, e.st().quickAdd, reading)).toBe(false);
    expect(e.st().model.atoms).toEqual([]);
  });

  it("has the formula of all of it, its labels drawn out; none where a label is none Meno knows", () => {
    // (anisole written with its label: C7H8O)
    const ring = drawnFromSmiles("c1ccccc1O");
    const labelled = { ...ring, atoms: ring.atoms.map((a) => (a.el === "O" ? { ...a, el: "OMe" } : a)) };
    expect(templateFormula(labelled)).toBe("C7H8O");
    expect(templateFormula({ ...ring, atoms: ring.atoms.map((a) => (a.el === "O" ? { ...a, el: "Linker" } : a)) })).toBe("");
    expect(templateFormula(drawnFromSmiles(ALANINE))).toBe("C3H7NO2");
  });
});

describe("a template's name", () => {
  const one = { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "C" }], bonds: [] };

  it("cannot be what means something already, as an abbreviation's label cannot: an element, a group, a reagent, a ring's size, an orbital, one's own", () => {
    expect(templateNameProblem("")).toBe("Give it a name.");
    expect(templateNameProblem("Ca")).toBe("Ca is an element's symbol.");
    expect(templateNameProblem("Ph")).toBe("Ph already means phenyl.");
    expect(templateNameProblem("DMF")).toBe("DMF already means N,N-dimethylformamide.");
    expect(templateNameProblem("8")).toBe("8 is a ring's size.");
    expect(templateNameProblem("p orbital")).toBe("p orbital is an orbital's name.");
    expect(templateNameProblem("Sigma orbitals")).toBe("Sigma orbitals is an orbital's name.");
    expect(templateNameProblem("n".repeat(81))).toBe("A name is at most 80 characters.");
    useAppSettings.getState().setAbbreviations([{ label: "Xyl", smiles: "*C", name: "my xylyl" }]);
    expect(templateNameProblem("Xyl")).toBe("Xyl is already one of yours: my xylyl.");
    saveTemplate("Steroid", one);
    expect(templateNameProblem("steroid")).toBe("Steroid is already one of your templates.");
    // (a common compound's: one's own goes first)
    for (const n of ["cholesterol", "Cholesterol", "oleic acid", "L-alanine"]) expect(templateNameProblem(n), n).toBeNull();
    // (names of skeletons, with spaces and figures: each may be)
    for (const n of ["taxane core", "ergoline", "PNP", "2nd generation", "TS1", "A ring", "p orbital of ethene"]) expect(templateNameProblem(n), n).toBeNull();
  });

  it("cannot be an abbreviation's label either, written so", () => {
    saveTemplate("Tax", one);
    expect(labelProblem("Tax")).toBeNull();
    expect(labelIsTemplate("Tax")).toBe("Tax is already one of your templates.");
    expect(labelIsTemplate("tax")).toBeNull();
  });

  it("is changed where the new one can be its name, its own in other capitals too, and the drawing is left as it is", () => {
    const id = saveTemplate(" steroid ", one);
    saveTemplate("sugar", one);
    const [{ drawing }] = useAppSettings.getState().templates;
    const names = () => useAppSettings.getState().templates.map((t) => t.name);
    expect(names()).toEqual(["steroid", "sugar"]);
    renameTemplate(id, "Steroid");
    expect(names()).toEqual(["Steroid", "sugar"]);
    renameTemplate(id, "Sugar");
    renameTemplate(id, "Ph");
    renameTemplate(id, "  ");
    expect(names()).toEqual(["Steroid", "sugar"]);
    renameTemplate(id, "gonane  frame");
    expect(names()).toEqual(["gonane frame", "sugar"]);
    expect(useAppSettings.getState().templates[0].drawing).toBe(drawing);
    expect(templateNamed("Steroid")).toBeNull();
    removeTemplate(id);
    expect(names()).toEqual(["sugar"]);
  });

  it("goes with the settings: written in their file and read back, the drawing as it was", () => {
    const e = editor();
    drawnOnPage(e.st, TESTOSTERONE);
    keep(e.st, "testosterone");
    const { templates } = useAppSettings.getState();
    const back = acceptAppSettings(JSON.parse(settingsFileText({ ...acceptAppSettings({}), templates })));
    expect(back.templates).toEqual(templates);
    expect(shape(templateDrawing(back.templates[0])!.atoms)).toEqual(shape(e.st().model.atoms));
  });
});
