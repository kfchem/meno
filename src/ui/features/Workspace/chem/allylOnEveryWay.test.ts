/** The side of a group on an allyl's end on every way a complex goes out of the page and comes back, and what is said where none is given: answers worked out by hand. */
import { describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { drawnOf } from "../fileActions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { partToCopy, readRecord, recordText } from "../utils/copyPaste";
import { editorModelOf, processFileContent } from "../utils/io";
import { templateDrawing, templateTaken } from "../utils/templates";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { checked, readOf, untoldSaid } from "../workflow/checkStructures";
import { allyl, benzyl, type Drawn, renumbered, waved } from "./allylEnds.fixture";
import { cleanUp } from "./cleanUp";
import { smilesToCopy } from "./drawnSmiles";
import { allylChain } from "./eta";
import { forFlatReaders } from "./drawing";
import { molblockArriving, opensAt, structureFromSmiles } from "./fromSmiles";
import { smilesSaid, stereoOpenSaid } from "./openSaid";
import { allylEndsNotGiven, identityInputOf, identityOfDrawn, labelsDrawnOut } from "./identityOf";

const style = styleOf(createWorkspaceDocument().getState().style);
function page(m?: Model) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  if (m) doc.edit("draw", (d) => ({ ...d, model: { atoms: m.atoms, bonds: m.bonds }, nextId: 5000 }));
  return store;
}
const all = (m: Model) => new Set(m.atoms.map((a) => a.id));
async function cleaned(m: Model): Promise<Model> {
  const store = page(m);
  store.getState().setSel({ atoms: all(m), bonds: new Set() });
  await cleanUp(store, [...all(m)], CLEAN_UP_DEFAULTS, { part: store.getState().sel });
  return store.getState().model;
}
function turnedOver(m: Model, axis: "vertical" | "horizontal"): Model {
  const store = page(m);
  store.getState().turnOver(all(m), axis);
  return store.getState().model;
}
function pasted(put: Model): Model {
  const store = page();
  store.getState().pasteModel(put);
  return store.getState().model;
}
const opened = async (m: Model, version: "V2000" | "V3000") =>
  editorModelOf((await processFileContent("a.mol", writeMolfile(forFlatReaders(m), { title: "", version }))).model) as Model;
const WAYS: Record<string, (m: Model) => Model | Promise<Model>> = {
  "Turn over, left to right": (m) => turnedOver(m, "vertical"),
  "Turn over, top to bottom": (m) => turnedOver(m, "horizontal"),
  "saved and opened": (m) => {
    const store = page();
    store.getState().openWorkspace(readWorkspace(workspaceText(page(m).getState()))!, true);
    return store.getState().model;
  },
  "copied and pasted": (m) => pasted(readRecord(recordText(partToCopy(drawnOf(page(m).getState()), { atoms: all(m), bonds: new Set() }, null)!))!),
  "kept as a template": (m) => pasted(templateDrawing({ id: "a", name: "a", saved: 0, drawing: JSON.parse(recordText(templateTaken(page(m).getState(), { atoms: [...all(m)], arrows: [], pluses: [], captions: [] })!)) })!),
  "a V3000 file": (m) => opened(m, "V3000"),
  "a V2000 file": (m) => opened(m, "V2000"),
};
/** The page's style changed to a journal's, and its bonds drawn in it. */
WAYS["in another style"] = (m) => {
  const store = page(m);
  store.getState().setDocumentStyle({ preset: "rsc", changes: {} });
  return store.getState().model;
};
const input = (m: Model) => identityInputOf(labelsDrawnOut(m)).input;
const sides = (m: Model) => input(m).bonds.flatMap((b) => (b.allyl ? [b.allyl] : [])).sort();

/** (`wavy`: the groups' bonds drawn wavy, by their numbers.) */
const TABLE: [name: string, drawn: Drawn, sides: string[], open: number, wavy?: number[]][] = [
  ["syn-crotyl", { groups: [[0, "syn", "C"]] }, ["syn"], 0],
  ["anti-crotyl", { groups: [[0, "anti", "C"]] }, ["anti"], 0],
  ["anti-crotyl by three lines", { groups: [[0, "anti", "C"]], form: "lines" }, ["anti"], 0],
  ["syn-crotyl by a line and a double bond", { groups: [[0, "syn", "C"]], form: "half" }, ["syn"], 0],
  ["crotyl, its side not given", { groups: [[0, "line", "C"]] }, [], 1],
  ["syn-cinnamyl", { groups: [[2, "syn", "Ph"]] }, ["syn"], 0],
  ["syn,anti-1,3-dimethylallyl", { groups: [[0, "syn", "C"], [2, "anti", "C"]] }, ["anti", "syn"], 0],
  ["1,3-diphenylallyl, neither side given", { groups: [[0, "line", "Ph"], [2, "line", "Ph"]] }, [], 2],
  ["1,3-diphenylallyl, one side given", { groups: [[0, "syn", "Ph"], [2, "line", "Ph"]] }, ["syn"], 1],
  ["crotyl on a wavy bond", { groups: [[0, "syn", "C"]] }, [], 1, [500]],
  ["crotyl on a wavy bond, by three lines", { groups: [[0, "anti", "C"]], form: "lines" }, [], 1, [500]],
  ["1,3-diphenylallyl, one on a wavy bond", { groups: [[0, "syn", "Ph"], [2, "syn", "Ph"]] }, ["syn"], 1, [501]],
];
/** The wavy bonds of `m`, each by the elements it goes from and to, and whether it starts at an allyl's end. */
const wavyIn = (m: Model) => {
  const ends = allylEndsNotGiven(m);
  return m.bonds.filter((b) => b.stereo === "wavy" && ends.includes(b.narrow ?? b.a)).length;
};

describe("the side of a group on an allyl's end", () => {
  for (const [name, drawn, want, open, wavy = []] of TABLE)
    it(`${name}: kept on every way`, async () => {
      const m = waved(allyl(drawn), wavy);
      const text = identityOfDrawn(m).text;
      const got: Record<string, unknown> = {};
      for (const base of ["as drawn", "cleaned up"])
        for (const [way, go] of Object.entries(WAYS)) {
          const after = await go(base === "as drawn" ? m : await cleaned(m));
          got[`${base}, ${way}`] = [sides(after), allylEndsNotGiven(after).length, identityOfDrawn(after).text === text, wavyIn(after)];
        }
      // (an end left open is cleaned up onto a wavy bond, starting at the end's carbon)
      expect(got).toEqual(Object.fromEntries(Object.keys(got).map((way) => [way, [want, open, true, way.startsWith("cleaned") ? open : wavy.length]])));
    }, 60_000);
});

describe("an end no side is given of", () => {
  it.each(["C[CH]1[CH]2[CH2][Pd]12Cl", "c1ccccc1[CH]2[CH]3[CH2][Pd]23(Cl)P(C)(C)C", "[CH]1(c3ccccc3)[CH]2[CH](c3ccccc3)[Pd]12Cl"])("copied as SMILES and typed again is the same, open: %s", async (smiles) => {
    const m = (await structureFromSmiles(smiles, style)) as unknown as Model;
    const copied = smilesToCopy(m);
    expect(copied.left).toEqual([]);
    const again = (await structureFromSmiles(copied.smiles, style)) as unknown as Model;
    expect([wavyIn(again), identityOfDrawn(again).text]).toEqual([wavyIn(m), identityOfDrawn(m).text]);
    expect(wavyIn(m)).toBe(allylEndsNotGiven(m).length);
  });
  it.each([
    ["crotyl", { groups: [[0, "syn", "C"]] }, 1, 1],
    ["crotyl by three lines", { groups: [[0, "anti", "C"]], form: "lines" }, 1, 1],
    ["1,3-diphenylallyl", { groups: [[0, "syn", "Ph"], [2, "syn", "Ph"]] }, 2, 2],
    ["its other bond double", { groups: [[0, "syn", "C"], [2, "syn", "Ph"]], orders: [1, 2] }, 2, 2],
    ["two unlike groups on one end", { groups: [[0, "syn", "Et"], [0, "anti", "C"]] }, 1, 2],
    ["cyclohexenyl", { ring: 6 }, 0, 0],
    ["allyl", {}, 0, 0],
  ] as [string, Drawn, number, number][])("in a file with no coordinates is drawn so: %s", async (_name, drawn, open, wavy) => {
    for (const m of [allyl(drawn), renumbered(allyl(drawn))])
      for (const version of ["V2000", "V3000"] as const) {
        const block = writeMolfile(forFlatReaders({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: 0, y: 0 })) }), { title: "", version });
        const got = editorModelOf((await processFileContent("a.mol", block)).model) as Model;
        expect([version, sides(got).filter(() => open > 0), allylEndsNotGiven(got).length, wavyIn(got), got.bonds.filter((b) => b.stereo === "either").length]).toEqual([version, [], open, wavy, 0]);
        // (on one star its chain is bent, not straight on as beside a double bond left open)
        const chain = allylChain(got.bonds.find((b) => b.endpoints?.length === 3) ?? {}, got.bonds);
        const [p, q, r] = (chain ?? []).map((id) => got.atoms.find((a) => a.id === id)!);
        if (version === "V3000" && drawn.form !== "lines" && !drawn.ring) expect(Math.abs(Math.sin(Math.atan2(p.y - q.y, p.x - q.x) - Math.atan2(r.y - q.y, r.x - q.x)))).toBeCloseTo(0.87, 1);
      }
  });
});

describe("an eta-3 benzyl is read as an allyl is", () => {
  it("its CHR has a side, and its ring none", async () => {
    const [plain, syn, anti, open] = ([null, "syn", "anti", "line"] as const).map((side) => benzyl(side));
    expect([plain, syn, anti, open].map((m) => [allylEndsNotGiven(m).length, identityInputOf(m).input.bonds.find((_, k) => m.bonds[k].id === 500)?.allyl ?? "-"])).toEqual([[0, "-"], [0, "syn"], [0, "anti"], [1, "-"]]);
    expect(new Set([plain, syn, anti, open].map((m) => identityOfDrawn(m).text)).size).toBe(4);
    for (const m of [plain, syn, anti, open]) expect(identityOfDrawn(await cleaned(m)).text).toBe(identityOfDrawn(m).text);
  });
  it("one compound whichever way its ring's double bonds are drawn", () => {
    for (const side of [null, "syn", "anti"] as const) expect(identityOfDrawn(benzyl(side, [1, 3, 5])).text).toBe(identityOfDrawn(benzyl(side, [0, 2, 4])).text);
  });
});

describe("a side not given is said", () => {
  /** What the step's line says of them, but that a palladium's own electrons are not told. */
  const line = (...m: Model[]) =>
    untoldSaid(m.map((x) => checked(readOf(x), new Set())))
      ?.split(" \u00b7 ")
      .filter((said) => !said.includes("radicals"))
      .join() || null;
  it("by Check structures, which keeps the structure", () => {
    for (const [name, drawn, , open, wavy = []] of TABLE) expect(line(waved(allyl(drawn), wavy)), name).toBe(open ? "1 with an allyl's syn or anti not given" : null);
    expect(line(allyl({ groups: [[0, "line", "C"]] }), allyl({ groups: [[0, "syn", "C"]] }), allyl({ groups: [[2, "line", "Ph"]] }))).toBe("2 with an allyl's syn or anti not given");
  });
  it("and nothing where a side sets nothing: no group, two alike, a ring, a group on the middle, no metal", () => {
    for (const drawn of [{}, { groups: [[0, "syn", "C"], [0, "anti", "C"]] }, { ring: 6 }, { groups: [[1, "syn", "C"]] }, { groups: [[0, "line", "C"]], form: "none" }] as Drawn[]) {
      expect(allylEndsNotGiven(allyl(drawn)), JSON.stringify(drawn)).toEqual([]);
      expect(line(allyl(drawn)), JSON.stringify(drawn)).toBeNull();
    }
  });
  it("two methyls on an end, one of them by its label, are alike", () => {
    const m = allyl({ groups: [[0, "syn", "C"], [0, "syn", "C"]] });
    expect(allylEndsNotGiven({ ...m, atoms: m.atoms.map((a) => (a.id === 5 ? { ...a, el: "Me" } : a)) })).toEqual([]);
  });
  it("nor of an allyl whose end has its configuration given by a wedge", () => {
    const m = allyl({ groups: [[0, "line", "C"]], form: "lines", orders: [1, 2] });
    expect(allylEndsNotGiven(m)).toEqual([1]);
    expect(allylEndsNotGiven({ ...m, bonds: m.bonds.map((b) => (b.id === 500 ? { ...b, stereo: "up" as const, narrow: 1 } : b)) })).toEqual([]);
  });
  it("of what is asked about alone: its palladium and chlorine leave nothing open", async () => {
    const m = allyl({ groups: [[0, "line", "C"]] });
    const of = async (els: readonly string[]) => stereoOpenSaid((await opensAt(m, m.atoms.filter((a) => els.includes(a.el)).map((a) => a.id))()) as never);
    expect([await of(["Pd", "Cl"]), await of(["C", "Pd"])]).toEqual([null, "1 allyl end not specified"]);
  });
  it("by the notice of a structure found by its name, which comes as a MOL block", async () => {
    const said = async (m: Model) => stereoOpenSaid((await (await molblockArriving(writeMolfile(forFlatReaders(m), { title: "", version: "V3000" }), style)).opens!()) as never);
    expect([await said(allyl({ groups: [[0, "line", "C"]] })), await said(allyl({ groups: [[0, "anti", "C"]] }))]).toEqual(["1 allyl end not specified", null]);
  });
  it.each([
    ["C[CH]1[CH]2[CH2][Pd]12Cl", "1 allyl end not specified"],
    ["C[CH]1=[CH]2[CH2][Pd]12Cl", "1 allyl end not specified"],
    ["C/[CH]1=[CH]2/[CH2][Pd]12Cl", ""],
    ["[CH2]1[CH]2[CH2][Pd]12Cl", ""],
    ["C[CH]1[CH]2[CH2][Pd]123Cl[Pd]45(Cl3)[CH2][CH]4[CH]5C", "2 allyl ends not specified"],
    ["C[CH]1[CH]2[CH2][Pd]12OC(C)CC", "1 stereocentre and 1 allyl end not specified"],
    ["CC=CC", "1 double bond not specified"],
  ])("by the notice of a typed SMILES: %s", async (smiles, said) => {
    const m = await structureFromSmiles(smiles, style);
    expect(smilesSaid(m)).toBe(said);
    const again = await opensAt(m, m.atoms.map((a) => a.id))();
    expect(stereoOpenSaid(again === "not told" ? undefined : again) ?? "").toBe(said);
  });
});
