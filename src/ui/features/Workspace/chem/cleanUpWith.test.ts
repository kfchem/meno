/**
 * One Clean-up drawn by the options asked of it (docs/EDITOR-2D.md, *Clean up with options*; lib/chem/cleanUpOptions): each choice through
 * the one door (chem/cleanUp `drawnAfresh`), the same by the screen's picks as by the record a conversation gives, nothing of it kept.
 * Known answers, the plugin stood in for as chem/oneDoor.test.ts stands in for it (testdata/flatSeed).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS, optionsRead, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { elementOf } from "../../../../lib/chem/elements";
import { styleOf } from "../../../../lib/chem/style";
import { askedOf } from "../cleanUpChoices";
import { createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { workspaceText } from "../utils/workspace";
import { cleanUp } from "./cleanUp";
import { DRAWN_FLAT, PLACED } from "./cleanUpSaid";
import { cleanUpRowsAt } from "./cleanUpRows";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn } from "./identityOf";
import { apart, same } from "./testdata/oneDrawing";

vi.mock("../../../../lib/roles/worker", () => ({
  chemWorker: async () => ({
    request: async (op: string, args: { smiles?: string }) => {
      if (op !== "from_smiles") throw new Error(`not asked here: ${op}`);
      const { flatMolfile } = await import("./testdata/flatSeed");
      return { molblock: flatMolfile(args.smiles!) };
    },
  }),
}));

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const bench = ["molecules.json", "heldout.json"].flatMap((f) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string }[]);
const smilesOf = (name: string) => bench.find((m) => m.name === name)!.smiles!;
const style = styleOf(createWorkspaceDocument().getState().style);

function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

/** `m` after one Clean-up asked `options`. */
async function cleaned(m: Model, options?: CleanUpOptions): Promise<Model> {
  const { store } = canvas(m);
  await cleanUp(store, null, options);
  return store.getState().model;
}

const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const labels = (m: Model) => m.atoms.filter((a) => a.el !== "*" && !elementOf(a.el)).map((a) => a.el).sort();
const deep = (m: Model) => m.atoms.filter((a) => a.z != null).length;
/** What a drawing says - the compound, R/S, E/Z - each group written by name drawn out again first, as Expand abbreviation draws it. */
const identity = (m: Model) =>
  identityOfDrawn(m.atoms.filter((a) => !elementOf(a.el) && a.el !== "*").reduce((d, a) => expandAbbreviation(d, a.id), { ...emptyWorkspaceDocument(), model: m, nextId: nextFree(m) }).model).text;
/** `smiles` placed, its atom `at` (by index) typed over with `label`: a label as a chemist types one, nothing held under it. */
async function typed(smiles: string, at: number, label: string): Promise<Model> {
  const P = await placed(smiles);
  return { ...P, atoms: P.atoms.map((a, i) => (i === at ? { id: a.id, x: a.x, y: a.y, r: a.r, el: label } : a)) };
}
/** A label typed alone on the page. */
const alone = (label: string): Model => ({ atoms: [{ id: 1, x: 3, y: 4, r: 0.9, el: label }], bonds: [] });
const asked = (labels: CleanUpOptions["labels"]): CleanUpOptions => ({ ...CLEAN_UP_DEFAULTS, labels });
const CHOICES = ["auto", "byName", "byNameAlkylsDrawn", "drawnOut", "kept"] as const;

/** `m` after one Clean-up asked `options`, how many steps it made to undo, and whether it stays where it is pressed again. */
async function run(m: Model, options: CleanUpOptions): Promise<{ after: Model; steps: number; again: boolean }> {
  const { doc, store } = canvas(m);
  await cleanUp(store, null, options);
  const after = store.getState().model;
  let steps = 0;
  while (doc.history().undoLabel) {
    doc.undo();
    steps++;
  }
  // (undone, the drawing before; redone, after - and the same Clean-up again moves nothing)
  expect(places(store.getState().model)).toEqual(places(m));
  for (let k = 0; k < steps; k++) doc.redo();
  await cleanUp(store, null, options);
  const at = (x: Model) => x.atoms.map((a) => `${a.id} ${a.el} ${a.x.toFixed(6)} ${a.y.toFixed(6)}`);
  return { after, steps, again: JSON.stringify(at(store.getState().model)) === JSON.stringify(at(after)) };
}

/** The drawing's atoms by element and place about its middle, in order: two drawings of one structure the same, ids aside. */
function places(m: Model): string[] {
  const [cx, cy] = [m.atoms.reduce((s, a) => s + a.x, 0) / m.atoms.length, m.atoms.reduce((s, a) => s + a.y, 0) / m.atoms.length];
  return m.atoms.map((a) => `${a.el} ${(a.x - cx).toFixed(3)} ${(a.y - cy).toFixed(3)}`).sort();
}

describe("Labels", () => {
  it("paclitaxel: Auto writes OAc twice, OBz and NHBz (42 atoms); Drawn out leaves every group drawn out, as placed from its SMILES (64 atoms)", async () => {
    const P = await placed(smilesOf("Paclitaxel"));
    expect([P.atoms.length, labels(P)]).toEqual([64, []]);
    const auto = await cleaned(P, { ...CLEAN_UP_DEFAULTS, labels: "auto" });
    expect([auto.atoms.length, labels(auto)]).toEqual([42, ["NHBz", "OAc", "OAc", "OBz"]]);
    const out = await cleaned(P, { ...CLEAN_UP_DEFAULTS, labels: "drawnOut" });
    expect([out.atoms.length, labels(out)]).toEqual([64, []]);
    expect(places(out)).toEqual(places(P));
    // (each choice: what the drawing says - R/S, E/Z, the compound - as before)
    expect(identity(auto)).toBe(identity(P));
    expect(identity(out)).toBe(identity(P));
  }, 120000);
});

describe("Labels: every choice", () => {
  it("paclitaxel: Written by name writes nine - NHBz, OBz, two OAc, the side chain's phenyl, four methyls, counted by hand from the rule; Kept as written writes none", async () => {
    const P = await placed(smilesOf("Paclitaxel"));
    const named = await cleaned(P, asked("byName"));
    expect(labels(named)).toEqual(["Me", "Me", "Me", "Me", "NHBz", "OAc", "OAc", "OBz", "Ph"]);
    const kept = await cleaned(P, asked("kept"));
    expect([kept.atoms.length, labels(kept)]).toEqual([64, []]);
    expect(identity(named)).toBe(identity(P));
    expect(identity(kept)).toBe(identity(P));
  }, 120000);

  it("judges a label already on the page: Auto draws out a Ph typed on a carbon and keeps an OTBS typed on an alcohol's O as it was; R stays in every choice", async () => {
    const ph = await typed("CC1CCCCC1", 0, "Ph");
    const auto = await cleaned(ph, asked("auto"));
    expect([ph.atoms.length, auto.atoms.length, labels(auto)]).toEqual([7, 12, []]);
    expect(identity(auto)).toBe(identity(ph));
    const tbs = await typed("OC1CCCCC1", 0, "OTBS");
    const kept = await cleaned(tbs, asked("auto"));
    // (the same atom, its id and its words: written again as it was)
    expect(kept.atoms.find((a) => a.id === tbs.atoms[0].id)?.el).toBe("OTBS");
    expect([kept.atoms.length, labels(kept)]).toEqual([7, ["OTBS"]]);
    // (the atom itself, not one written in its place: the side the chemist set it to run to, from its menu, kept with it)
    const left = { ...tbs, atoms: tbs.atoms.map((a, i) => (i === 0 ? { ...a, labelSide: "left" as const } : a)) };
    const { x: _x, y: _y, ...was } = left.atoms[0];
    const { x: _nx, y: _ny, ...now } = (await cleaned(left, asked("auto"))).atoms.find((a) => a.id === was.id)!;
    expect(now).toEqual(was);
    // (and Drawn out draws it out as one with no side set: a side is a label's, and nothing of the label is weighed once it is drawn out)
    for (const side of ["left", "above"] as const) {
      const set = { ...tbs, atoms: tbs.atoms.map((a, i) => (i === 0 ? { ...a, labelSide: side } : a)) };
      const d = apart(await cleaned(tbs, asked("drawnOut")), await cleaned(set, asked("drawnOut")));
      expect([d.shared, same(d)], `${side}: ${JSON.stringify(d)}`).toEqual([14, true]);
    }
    const r = await typed("CC1CCCCC1", 0, "R");
    for (const l of CHOICES) expect(labels(await cleaned(r, asked(l))), l).toEqual(["R"]);
  }, 120000);

  it("a whole ion alone: Auto and both Written by name choices keep PF6- and BF4- as they are, no step to undo; Drawn out draws them out; NH4+, no group of Meno's, stays; acetate alone is drawn out", async () => {
    for (const ion of ["PF6-", "BF4-"]) {
      for (const l of ["auto", "byName", "byNameAlkylsDrawn", "kept"] as const) {
        const r = await run(alone(ion), asked(l));
        expect([labels(r.after), r.steps], `${ion} ${l}`).toEqual([[ion], 0]);
      }
      const out = await run(alone(ion), asked("drawnOut"));
      expect([out.after.atoms.length, labels(out.after), out.steps, out.again], ion).toEqual([ion === "PF6-" ? 7 : 5, [], 1, true]);
      expect(identity(out.after), ion).toBe(identity(alone(ion)));
    }
    for (const l of CHOICES) expect(labels(await cleaned(alone("NH4+"), asked(l))), l).toEqual(["NH4+"]);
    const acetate = await cleaned(alone("OAc-"), asked("auto"));
    expect([acetate.atoms.length, labels(acetate)]).toEqual([4, []]);
    // (drawn out, the key writes it again as its formula: a whole ion)
    expect(labels(await cleaned(await cleaned(alone("BF4-"), asked("drawnOut")), asked("auto")))).toEqual(["BF4-"]);
  }, 120000);

  it("Kept as written: a Ph, an OTBS and a PF6- typed stay, in their words, and no other label is written; paclitaxel with one OAc left a label keeps that one alone", async () => {
    const page = await typed("CC1CCC(O)CC1", 0, "Ph");
    const both = { ...page, atoms: page.atoms.map((a, i) => (i === 5 ? { id: a.id, x: a.x, y: a.y, r: a.r, el: "OTBS" } : a)) };
    const three: Model = { atoms: [...both.atoms, { id: 900, x: 20, y: 0, r: 0.9, el: "PF6-" }], bonds: both.bonds };
    const kept = await cleaned(three, asked("kept"));
    expect(kept.atoms.filter((a) => !elementOf(a.el)).map((a) => `${a.id} ${a.el}`).sort()).toEqual(three.atoms.filter((a) => !elementOf(a.el)).map((a) => `${a.id} ${a.el}`).sort());
    // (Auto, on the same: the Ph on a carbon drawn out, the OTBS and the PF6- as they were)
    expect(labels(await cleaned(three, asked("auto")))).toEqual(["OTBS", "PF6-"]);
    const P = await placed(smilesOf("Paclitaxel"));
    const auto = await cleaned(P, asked("auto"));
    const oac = auto.atoms.find((a) => a.el === "OAc")!;
    const one = auto.atoms.filter((a) => !elementOf(a.el) && a.id !== oac.id).reduce((d, a) => expandAbbreviation(d, a.id), { ...emptyWorkspaceDocument(), model: auto, nextId: nextFree(auto) }).model;
    expect(labels(one)).toEqual(["OAc"]);
    expect(labels(await cleaned(one, asked("kept")))).toEqual(["OAc"]);
    expect(labels(await cleaned(one, asked("auto")))).toEqual(["NHBz", "OAc", "OAc", "OBz"]);
  }, 240000);

  it("each choice, on labels typed and written: the compound, R/S and E/Z as before, one step to undo, and pressed again nothing moves", async () => {
    // ((E)-but-2-enyl, a centre, a Ph typed on a carbon, an OTBS typed on an O)
    const m = await typed("C/C=C/C[C@H](O)CC1CCCCC1", 6, "Ph");
    const both = { ...m, atoms: m.atoms.map((a, i) => (i === 5 ? { id: a.id, x: a.x, y: a.y, r: a.r, el: "OTBS" } : a)) };
    for (const l of CHOICES) {
      const r = await run(both, asked(l));
      // (its labels kept, it is drawn so already: no step)
      expect([r.steps, r.again], l).toEqual([l === "kept" ? 0 : 1, true]);
      expect(identity(r.after), l).toBe(identity(both));
    }
  }, 240000);
});

describe("Labels: Written by name, alkyls drawn", () => {
  it("paclitaxel: writes five - NHBz, OBz, two OAc, the side chain's phenyl - its four methyls drawn, where Written by name writes nine", async () => {
    const P = await placed(smilesOf("Paclitaxel"));
    const named = await cleaned(P, asked("byName"));
    const drawn = await run(P, asked("byNameAlkylsDrawn"));
    expect(labels(named)).toEqual(["Me", "Me", "Me", "Me", "NHBz", "OAc", "OAc", "OBz", "Ph"]);
    // (a methyl written is one atom as one drawn is: as many atoms, four of them carbons)
    expect([named.atoms.length, drawn.after.atoms.length, labels(drawn.after)]).toEqual([37, 37, ["NHBz", "OAc", "OAc", "OBz", "Ph"]]);
    expect([drawn.steps, drawn.again]).toEqual([1, true]);
    expect(identity(drawn.after)).toBe(identity(P));
  }, 120000);

  it("simple compounds, each counted by hand from its rule: a methyl on a carbon drawn; anisole's OMe and trifluorotoluene's CF3 written, their ring drawn", async () => {
    // (name, SMILES, Written by name's labels and atoms, the alkyls-drawn choice's)
    const known: [string, string, string[], number, string[], number][] = [
      ["toluene", "Cc1ccccc1", ["Me"], 7, [], 7],
      ["anisole", "COc1ccccc1", ["Ph"], 3, ["OMe"], 7],
      ["trifluorotoluene", "FC(F)(F)c1ccccc1", ["Ph"], 5, ["CF3"], 7],
      ["tert-butylbenzene", "CC(C)(C)c1ccccc1", ["Me", "Me", "Ph"], 5, [], 10],
      // (neither CO2Me nor Ph: the carbonyl stays drawn, as Meno writes no CO2Me from a structure)
      ["methyl benzoate", "COC(=O)c1ccccc1", ["Bz"], 3, ["OMe"], 9],
    ];
    for (const [name, smiles, byName, byNameAtoms, alkylsDrawn, alkylsDrawnAtoms] of known) {
      const P = await placed(smiles);
      for (const [l, want, atoms] of [
        ["byName", byName, byNameAtoms],
        ["byNameAlkylsDrawn", alkylsDrawn, alkylsDrawnAtoms],
      ] as const) {
        const r = await run(P, asked(l));
        // (no group written: drawn as it was placed, no step)
        expect([labels(r.after), r.after.atoms.length, r.steps, r.again], `${name} ${l}`).toEqual([want, atoms, want.length ? 1 : 0, true]);
        expect(identity(r.after), `${name} ${l}`).toBe(identity(P));
      }
    }
  }, 240000);

  it("a vinyl and an allyl on a carbon drawn; a cyclohexyl written as a phenyl is, only where the structure is built on a ring besides", async () => {
    // (name, SMILES, Written by name's labels and atoms, the alkyls-drawn choice's)
    const known: [string, string, string[], number, string[], number][] = [
      ["vinylcyclohexane", "C=CC1CCCCC1", ["Cy"], 3, [], 8],
      ["allylbenzene", "C=CCc1ccccc1", ["Bn"], 3, [], 9],
      // (each ring a group of the other's: neither is the ring the structure is built on)
      ["cyclohexylbenzene", "C1CCC(CC1)c1ccccc1", ["Ph"], 7, [], 12],
      // (built on its piperidine: the cyclohexyl on a carbon of it written)
      ["4-cyclohexylpiperidine", "C1CC(CCN1)C1CCCCC1", ["Cy"], 7, ["Cy"], 7],
    ];
    for (const [name, smiles, byName, byNameAtoms, alkylsDrawn, alkylsDrawnAtoms] of known) {
      const P = await placed(smiles);
      for (const [l, want, atoms] of [
        ["byName", byName, byNameAtoms],
        ["byNameAlkylsDrawn", alkylsDrawn, alkylsDrawnAtoms],
      ] as const) {
        const r = await run(P, asked(l));
        // (no group written: drawn as it was placed, no step)
        expect([labels(r.after), r.after.atoms.length, r.steps, r.again], `${name} ${l}`).toEqual([want, atoms, want.length ? 1 : 0, true]);
        expect(identity(r.after), `${name} ${l}`).toBe(identity(P));
      }
    }
  }, 240000);
});

describe("Chairs", () => {
  it("lactose and digoxin: Auto draws a chair of every unit, as placed; Flat draws every ring flat, nothing in depth, the compound the same", async () => {
    for (const name of ["Lactose", "Digoxin"]) {
      const P = await placed(smilesOf(name));
      expect(deep(P), name).toBe(name === "Lactose" ? 21 : 27);
      const auto = await cleaned(P, { ...CLEAN_UP_DEFAULTS, chairs: "auto" });
      expect(same(apart(P, auto)), `${name}: ${JSON.stringify(apart(P, auto))}`).toBe(true);
      const flat = await cleaned(P, { ...CLEAN_UP_DEFAULTS, chairs: "flat" });
      expect(deep(flat), name).toBe(0);
      expect(identity(flat), name).toBe(identity(P));
      // (Draw flat asks the same: one record)
      expect(DRAWN_FLAT).toEqual({ ...CLEAN_UP_DEFAULTS, chairs: "flat" });
    }
  }, 240000);
});

describe("what one Clean-up is asked", () => {
  it("none given, or every option left out of what a conversation gives, draws what the key draws", async () => {
    const P = await placed(smilesOf("Paclitaxel"));
    const key = await cleaned(P);
    const read = optionsRead({});
    expect(read.ok).toBe(true);
    expect(places(await cleaned(P, read.ok ? read.options : undefined))).toEqual(places(key));
    expect(places(await cleaned(P, askedOf({})))).toEqual(places(key));
  }, 120000);

  it("by the screen's picks and by the record a conversation gives, each choice, one drawing", async () => {
    const P = await placed(smilesOf("Lactose"));
    for (const given of ['{"labels": "drawnOut"}', '{"labels": "byName"}', '{"labels": "byNameAlkylsDrawn"}', '{"labels": "kept"}', '{"chairs": "flat"}', '{"labels": "drawnOut", "chairs": "flat"}']) {
      const read = optionsRead(JSON.parse(given));
      expect(read.ok, given).toBe(true);
      const byForm = await cleaned(P, read.ok ? read.options : undefined);
      const byScreen = await cleaned(P, askedOf(JSON.parse(given)));
      expect(places(byScreen), given).toEqual(places(byForm));
    }
  }, 240000);

  it("is one undo step, undone to the drawing before, redone to the one after, and nothing of it is saved but the drawing", async () => {
    const P = await placed(smilesOf("Paclitaxel"));
    const { doc, store } = canvas(P);
    const before = JSON.parse(workspaceText(store.getState()));
    await cleanUp(store, null, { labels: "drawnOut", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "flat", shape: "asItComes", reaction: "own" });
    const after = store.getState().model;
    const saved = JSON.parse(workspaceText(store.getState()));
    // (the file differs by the drawing alone: no option, no style item, nothing else written)
    const rest = (w: Record<string, unknown>) => Object.fromEntries(Object.entries(w).filter(([k]) => !["atoms", "bonds", "nextId"].includes(k)));
    expect(rest(saved)).toEqual(rest(before));
    expect(JSON.stringify(saved)).not.toMatch(/drawnOut|chairs/);
    doc.undo();
    expect(places(store.getState().model)).toEqual(places(P));
    doc.redo();
    expect(places(store.getState().model)).toEqual(places(after));
    // (the next plain Clean-up: the key's drawing again)
    await cleanUp(store, null);
    expect(labels(store.getState().model)).toEqual(["NHBz", "OAc", "OAc", "OBz"]);
  }, 120000);

  it("placement is the door asked Labels Drawn out and nothing else", () => {
    expect(PLACED).toEqual({ ...CLEAN_UP_DEFAULTS, labels: "drawnOut" });
  });
});

describe("the options listed for what was right-clicked", () => {
  it("are Labels, Skeleton where a group lies on one, Hydrogens where a stereocentre carries an H, Perspective where rings are bridged, Chairs where a sugar unit is held, Shape where one can be turned or folded - none on an empty page", async () => {
    const names = (m: Model) => cleanUpRowsAt(m, null).map((r) => r.name);
    expect(names(await placed(smilesOf("Paclitaxel")))).toEqual(["Labels", "Skeleton", "Hydrogens", "Perspective", "Shape"]);
    expect(names(await placed(smilesOf("Lactose")))).toEqual(["Labels", "Skeleton", "Hydrogens", "Chairs", "Shape"]);
    // (no configuration given: no Hydrogens)
    expect(names(await placed("CC(C)Cc1ccc(cc1)C(C)C(=O)O"))).not.toContain("Hydrogens");
    expect(names({ atoms: [], bonds: [] })).toEqual([]);
    // (a label alone that Clean-up judges: Labels; one it cannot draw out, nothing)
    expect(names(alone("PF6-"))).toEqual(["Labels"]);
    expect(names(alone("R"))).toEqual([]);
  }, 120000);
});
