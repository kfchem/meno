// Who reads and draws a SMILES, and a molecule in 3D as a formula: Meno, no plugin asked though one is there; or the plugin the chemist chose
// for it, first and alone, on every path (lib/roles/worker `filledByMeno`, lib/roles/chosen).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import type { Molecule3D } from "../store/types";

// (a plugin that fills both roles, there where a test says so; its answer to each a chain of three carbons, which no test here asks for, or
//  what it fails with; what it is asked is what is looked at)
const SKETCHKIT = { id: "sketchkit", name: "Sketchkit" } as PythonPlugin;
const there = vi.hoisted(() => ({ filling: [] as PythonPlugin[], asked: [] as string[], fails: null as Error | null }));
const PROPANE = "\n  Meno\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0  0\n    1.2990    0.7500    0.0000 C   0  0\n    2.5981    0.0000    0.0000 C   0  0\n  1  2  1  0\n  2  3  1  0\nM  END\n";
vi.mock("../../../../lib/calc/catalog", async (actual) => ({ ...(await actual<typeof import("../../../../lib/calc/catalog")>()), pluginsFilling: () => there.filling }));
vi.mock("../../../../lib/plugins/process", async (actual) => {
  const chem = {
    asking: () => chem,
    request: async (op: string, args: { smiles?: string }) => {
      there.asked.push(args.smiles === undefined ? op : `${op} ${args.smiles}`);
      if (there.fails) throw there.fails;
      return { molblock: PROPANE, perceived: true };
    },
  };
  return { ...(await actual<typeof import("../../../../lib/plugins/process")>()), workerRunning: () => true, workerOf: async () => ({ version: "1.0.0", chem }) };
});
// (Meno's own layout refusing, where a test says so)
const door = vi.hoisted(() => ({ refuses: false }));
vi.mock("./cleanUp", async (actual) => {
  const all = await actual<typeof import("./cleanUp")>();
  return { ...all, laidOut: (...a: Parameters<typeof all.laidOut>) => (door.refuses ? Promise.reject(new Error("no room for it")) : all.laidOut(...a)) };
});

const { fillReading, reading } = await import("../../../../lib/calc/reading");
const { readingHere } = await import("../../../../lib/calc/readingHere");
const { ChemRefusal, ChemTimeout } = await import("../../../../lib/roles/errors");
const { chosenFailed, chosenWorker } = await import("../../../../lib/roles/chosen");
const { filledByMeno } = await import("../../../../lib/roles/worker");
const { useAppSettings } = await import("../../../../lib/settings/appSettings");
const { createWorkspaceDocument, emptyWorkspaceDocument } = await import("../document");
const { connectStoreToDocument, createEditorStore } = await import("../store");
const { makeStructure, planStructure } = await import("../conversation/change");
const { formulaOf } = await import("./make3d");
const { structureFromSmiles, smilesBlock, smilesMadeDrawn, NOT_LAID_OUT } = await import("./fromSmiles");

const ROOMY = { frame: { x0: -500, y0: -500, x1: 500, y1: 500 } } as Parameters<typeof planStructure>[1];
const choose = (roles: Record<string, string>, removed: string[] = []) => useAppSettings.setState((s) => ({ ...s, plugins: { ...s.plugins, roles, removed } }));
const BOTH = { smiles: "sketchkit", drawing: "sketchkit" };

/** Ethene in 3D, its bonds single as a file of coordinates gives them. */
const ethene: Molecule3D = {
  id: 1,
  at: { x: 0, y: 0 },
  atoms: [[-0.67, 0], [0.67, 0], [-1.24, 0.93], [-1.24, -0.93], [1.24, 0.93], [1.24, -0.93]].map(([x, y], i) => ({ el: i < 2 ? "C" : "H", x, y, z: 0 })),
  bonds: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
};
const els = (m: { atoms: { el: string }[] }) => m.atoms.map((a) => a.el).join("");
/** What each path of a SMILES draws of ethanol, by its elements; or why not. */
const PATHS: Record<string, (smiles: string) => Promise<string>> = {
  "typed or pasted": async (s) => els(await structureFromSmiles(s)),
  "made by a step": async (s) => els(await smilesMadeDrawn(s)),
  "in a conversation": async (s) => planStructure(emptyWorkspaceDocument(), ROOMY, s).then((put) => (put.ok ? els(put.plan) : Promise.reject(new Error(put.why)))),
};
/** A molecule in 3D drawn as the page asks for it. */
const formula = (m: Molecule3D) => formulaOf(() => chosenWorker("drawing"), m, 0);

const before = reading();
beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  fillReading({ ...before, smilesDrawn: readingHere.smilesDrawn });
  Object.assign(there, { filling: [SKETCHKIT], asked: [], fails: null });
  door.refuses = false;
});
afterEach(() => {
  choose({});
  fillReading(before);
});

describe("where nobody chose a plugin, Meno reads and draws, and none is asked though one is there", () => {
  it.each(Object.entries(PATHS))("a SMILES %s", async (_, draw) => {
    expect(await draw("CCO")).toBe("CCO");
    // (and where Meno's engine does not lay it out, that is said)
    door.refuses = true;
    await expect(draw("CCO")).rejects.toThrow(NOT_LAID_OUT.replace(/\.$/, ""));
    expect(there.asked).toEqual([]);
  });

  it("a SMILES's block, and a molecule in 3D", async () => {
    expect(await smilesBlock("CCO")).toContain("COUNTS 3 2 ");
    expect((await formula(ethene)).model.bonds.map((b) => b.order)).toEqual([2]);
    door.refuses = true;
    expect(await smilesBlock("CCO")).toBeNull();
    await expect(formula(ethene)).rejects.toThrow("no room for it");
    expect(there.asked).toEqual([]);
  });
});

describe("the plugin chosen for it reads and draws, first and alone", () => {
  beforeEach(() => choose(BOTH));

  it.each(Object.entries(PATHS))("a SMILES %s, one Meno's reader refuses too", async (_, draw) => {
    expect(await draw("CCO")).toBe("CCC");
    expect(await draw("CC(C")).toBe("CCC");
    expect(there.asked).toEqual(["from_smiles CCO", "from_smiles CC(C"]);
  });

  it("text after a space is the field's to refuse, and is not sent", async () => {
    await expect(structureFromSmiles("CCO ethanol")).rejects.toMatchObject({ name: "SmilesNotRead", at: 3 });
    expect(there.asked).toEqual([]);
    expect(els(await structureFromSmiles(" CCO ethanol", undefined, "ignore"))).toBe("CCC");
    expect(there.asked).toEqual(["from_smiles CCO"]);
  });

  it("what stands between bars after a SMILES is not sent, and is said beside the drawing", async () => {
    const drawn = await structureFromSmiles("C[C@H](F)Cl |&1:1|");
    expect(there.asked).toEqual(["from_smiles C[C@H](F)Cl"]);
    expect(drawn.unshown).toEqual([expect.stringContaining("AND and OR groups")]);
    expect((await structureFromSmiles("CC(C |&1:1|")).unshown).toEqual(["What the text says after the SMILES, between bars, is not drawn."]);
    expect((await structureFromSmiles("CCO")).unshown).toBeUndefined();
  });

  it("nor sent from a conversation, and said there too", async () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const put = await planStructure(doc.getState(), ROOMY, "C[C@H](F)Cl |&1:1|");
    expect(there.asked).toEqual(["from_smiles C[C@H](F)Cl"]);
    const made = put.ok ? makeStructure(() => doc.getState(), store.getState(), put.plan) : put;
    expect(JSON.stringify(made)).toContain("AND and OR groups");
  });

  it("a SMILES's block, and a molecule in 3D, its orders with it", async () => {
    expect(await smilesBlock("[He]")).toContain("COUNTS 3 2 ");
    const { model, ordersUnknown } = await formula(ethene);
    expect([els(model), ordersUnknown]).toEqual(["CCC", false]);
    expect(there.asked).toEqual(["from_smiles [He]", "drawing_of"]);
  });

  it("what it cannot do is said in its words, and Meno does not step in", async () => {
    there.fails = new ChemRefusal("the valence of atom 2 is not allowed");
    for (const [path, draw] of Object.entries(PATHS)) await expect(draw("CCO"), path).rejects.toThrow("Sketchkit: the valence of atom 2 is not allowed");
    expect(await smilesBlock("CCO")).toBeNull();
    const refused = await formula(ethene).catch((e: unknown) => chosenFailed(e, "drawing", "formula"));
    expect(refused).toMatchObject({ message: "Sketchkit: the valence of atom 2 is not allowed" });
    // (an interpreter's lines and a file's place are not words; nor is no answer at all)
    for (const [fails, said] of [
      [new ChemRefusal("Traceback (most recent call last):\n  KeyError: 'x'"), "This SMILES could not be made into a structure."],
      [new ChemRefusal("cannot open /home/someone/data/x.py"), "This SMILES could not be made into a structure."],
      [new ChemTimeout("Sketchkit did not answer from_smiles in time"), "Sketchkit did not answer. Try again."],
    ] as const) {
      there.fails = fails;
      await expect(structureFromSmiles("F/C=C/F")).rejects.toThrow(said);
    }
    expect(chosenFailed(there.fails, "drawing", "formula").message).toBe("Sketchkit did not answer. Try again.");
  });
});

describe("a plugin chosen that is not here any more", () => {
  it.each([
    ["taken away", () => choose(BOTH, ["sketchkit"])],
    ["not among those that fill the role", () => (choose(BOTH), void (there.filling = []))],
  ])("%s: Meno does it, and the choice is kept for when it is back", async (_, gone) => {
    gone();
    expect([filledByMeno("smiles"), filledByMeno("drawing")]).toEqual([true, true]);
    for (const draw of Object.values(PATHS)) expect(await draw("CCO")).toBe("CCO");
    expect((await formula(ethene)).model.bonds.map((b) => b.order)).toEqual([2]);
    expect(there.asked).toEqual([]);
    expect(useAppSettings.getState().plugins.roles).toEqual(BOTH);
    there.filling = [SKETCHKIT];
    choose(BOTH);
    expect(await PATHS["typed or pasted"]("CCO")).toBe("CCC");
  });
});
