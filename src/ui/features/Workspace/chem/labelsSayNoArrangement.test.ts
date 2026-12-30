import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { identityText } from "../../../../lib/chem/identity";
import { MENO } from "../../../../lib/chem/style";
import { measured } from "../../../../testing/timeouts";
import { contractToAbbreviation, createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { readMarks } from "../utils/figures";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { runMenoDrawn } from "../workflow/meno";
import { cleanUp } from "./cleanUp";
import { structureFromSmiles } from "./fromSmiles";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";

// A label names what a group is made of, not which of its atoms are across from each other: SF4Cl on a phenyl is the cis compound, the
// trans one, or neither said. So a label is written for a centre only where its arrangement is not given, and read as not given.

// (typed SMILES read and drawn by Meno itself: no plugin at hand)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

/** What a drawing is, its labels read; what a SMILES is; and how many marks a drawing carries. */
const drawn = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
const typed = (smiles: string) => identityText(smilesUnplaced(smiles).input);
const marks = (m: Model) => readMarks(m).atoms.size;
const page = (model: Model): WorkspaceDocument => ({ ...emptyWorkspaceDocument(), model, nextId: 1 + Math.max(...model.atoms.map((a) => a.id), ...model.bonds.map((b) => b.id)) });

const SPOKES = [30, 210, 90, 270, 150, 330];
/** A centre of six bonds drawn on six spokes: `across`, two groups after two, each two across from each other; a phenyl or an ethyl as `Ph` or `Et`. */
function spokes(centre: string, across: readonly string[]): Model {
  const atoms: { id: number; el: string; x: number; y: number; r: number }[] = [{ id: 1, el: centre, x: 0, y: 0, r: 0.9 }];
  const bonds: { id: number; a: number; b: number; order: number; stereo: "none" }[] = [];
  const add = (el: string, x: number, y: number, to: number, order = 1) => {
    atoms.push({ id: atoms.length + 1, el, x, y, r: 0.9 });
    bonds.push({ id: 100 + bonds.length, a: to, b: atoms.length, order, stereo: "none" });
    return atoms.length;
  };
  across.forEach((group, k) => {
    const t = (SPOKES[k] * Math.PI) / 180;
    const at = (r: number, turn = 0) => [r * Math.cos(t) - turn * Math.sin(t), r * Math.sin(t) + turn * Math.cos(t)] as const;
    if (group === "Ph") {
      const ring = [[1.5, 0], [2.25, 1.3], [3.75, 1.3], [4.5, 0], [3.75, -1.3], [2.25, -1.3]].map(([r, turn]) => at(r, turn));
      const first = add("C", ...ring[0], 1);
      ring.slice(1).forEach((p, i) => add("C", ...p, first + i, i % 2 ? 1 : 2));
      bonds.push({ id: 100 + bonds.length, a: first + 5, b: first, order: 1, stereo: "none" });
    } else if (group === "Et") add("C", ...at(2.25, 1.3), add("C", ...at(1.5), 1));
    else add(group, ...at(1.5), 1);
  });
  return { atoms, bonds } as Model;
}

/** A label alone, or on a carbon. */
const label = (el: string, onCarbon: boolean): Model =>
  ({
    atoms: [{ id: 1, el, x: 0, y: 0, r: 0.9 }, ...(onCarbon ? [{ id: 2, el: "C", x: -1.5, y: 0, r: 0.9 }] : [])],
    bonds: onCarbon ? [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }] : [],
  }) as Model;

describe("a label read", () => {
  it.each<[string, boolean, string, string[]]>([
    ["SF4Cl", true, "CS(F)(F)(F)(F)Cl", ["C[S@OH1](F)(F)(F)(F)Cl", "C[S@OH1](F)(F)(F)(Cl)F"]],
    ["SeF4Cl", true, "C[Se](F)(F)(F)(F)Cl", ["C[Se@OH1](F)(F)(F)(F)Cl", "C[Se@OH1](F)(F)(F)(Cl)F"]],
    ["SF4CF3", true, "CS(F)(F)(F)(F)C(F)(F)F", ["C[S@OH1](F)(F)(F)(F)C(F)(F)F", "C[S@OH1](F)(F)(F)(C(F)(F)F)F"]],
    ["PtCl2(NH3)2", false, "[NH3][Pt](Cl)(Cl)[NH3]", ["[NH3][Pt@SP1](Cl)(Cl)[NH3]", "[NH3][Pt@SP3](Cl)(Cl)[NH3]"]],
    ["CoCl3(NH3)3", false, "[NH3][Co](Cl)(Cl)(Cl)([NH3])[NH3]", ["[NH3][Co@OH1](Cl)(Cl)(Cl)([NH3])[NH3]", "[NH3][Co@OH1](Cl)(Cl)([NH3])([NH3])Cl"]],
  ])("%s says no arrangement: none of the isomers, and marked where it is drawn out", (el, onCarbon, none, isomers) => {
    const m = label(el, onCarbon);
    const out = expandAbbreviation(page(m), 1).model;
    expect(marks(out)).toBe(1);
    expect(drawn(m)).toBe(drawn(out));
    expect(drawn(m)).toBe(typed(none));
    expect(new Set([drawn(m), ...isomers.map(typed)]).size).toBe(3);
  });

  it.each([
    ["SF5", true],
    ["PdCl2(dppf)", false],
    ["PdCl2(dppe)", false],
    ["Co(acac)3", false],
  ])("%s can be arranged one way only: no mark", (el, onCarbon) => {
    expect(marks(expandAbbreviation(page(label(el, onCarbon)), 1).model)).toBe(0);
  }, measured(1_050));

  it("two labels on one structure each leave their own unsaid: SF4Cl its arrangement, NBoc on a C=N its E or Z, read and drawn out alike", () => {
    // (4-SF4Cl-C6H4-CH=NBoc: the ring a benzene as drawn, the two labels across it)
    const ring = [0, 1, 2, 3, 4, 5].map((k) => ({ id: k + 1, el: "C", x: 1.5 * Math.cos((k * Math.PI) / 3), y: 1.5 * Math.sin((k * Math.PI) / 3), r: 0.9 }));
    const bond = (id: number, a: number, b: number, order: number) => ({ id, a, b, order, stereo: "none" as const });
    const m = {
      atoms: [...ring, { id: 7, el: "SF4Cl", x: 3, y: 0, r: 0.9 }, { id: 8, el: "C", x: -3, y: 0, r: 0.9 }, { id: 9, el: "NBoc", x: -3.75, y: 1.3, r: 0.9 }],
      bonds: [...ring.map((_, k) => bond(11 + k, k + 1, ((k + 1) % 6) + 1, k % 2 ? 1 : 2)), bond(17, 1, 7, 1), bond(18, 4, 8, 1), bond(19, 8, 9, 2)],
    } as Model;
    const read = labelsDrawnOut(m);
    const out = expandAbbreviation(expandAbbreviation(page(m), 7), 9).model;
    for (const x of [read, out]) {
      expect([...readMarks(x).atoms.keys()].map((id) => x.atoms.find((a) => a.id === id)!.el)).toContain("S");
      expect(x.bonds.find((b) => b.id === 19)!.stereo).toBe("either");
    }
    expect(drawn(m)).toBe(drawn(out));
    expect(drawn(m)).toBe(typed("CC(C)(C)OC(=O)N=Cc1ccc(cc1)S(F)(F)(F)(F)Cl"));
    // (as an earlier Meno read both labels: each as it is laid out)
    const before = labelsDrawnOut(m, undefined, true);
    expect(readMarks(before).atoms.size).toBe(0);
    expect(before.bonds.find((b) => b.id === 19)!.stereo).toBe("none");
  });

  it("a label of one element at the tail of an arrow is read for an older file's keys by the bond's order, as it was read then", () => {
    for (const [label, el] of [["OH", "O"], ["NH2", "N"]]) {
      const m = { atoms: [{ id: 1, el: label, x: 0, y: 0, r: 0.9 }, { id: 2, el: "Pd", x: 1.5, y: 0, r: 0.9 }], bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none", dative: true }] } as Model;
      expect([true, false].map((before) => labelsDrawnOut(m, undefined, before).atoms[0].el)).toEqual([el, label]);
    }
  });

  it("is marked on every structure read together, and one drawn beside them is not", () => {
    // (three structures: SF4Cl on a carbon, SeF4Cl on another, and a cis one drawn by the chemist)
    const moved = (m: Model, by: number, y: number): Model => ({ atoms: m.atoms.map((x) => ({ ...x, id: x.id + by, y: x.y + y })), bonds: m.bonds.map((b) => ({ ...b, id: b.id + by, a: b.a + by, b: b.b + by })) });
    const parts = [label("SF4Cl", true), moved(label("SeF4Cl", true), 1000, 20), moved(spokes("S", ["Cl", "F", "Ph", "F", "F", "F"]), 2000, 40)];
    const all = labelsDrawnOut({ atoms: parts.flatMap((m) => m.atoms), bonds: parts.flatMap((m) => m.bonds) });
    expect([...readMarks(all).atoms.keys()].map((id) => all.atoms.find((x) => x.id === id)!.el).sort()).toEqual(["S", "Se"]);
    expect(all.atoms.find((x) => x.id === 2001)!.unsure).toBeUndefined();
  });
});

describe("a group held under a label", () => {
  const TRANS = spokes("S", ["Cl", "Ph", "F", "F", "F", "F"]);
  const group = (m: Model) => new Set(m.atoms.filter((a) => a.el !== "C").map((a) => a.id));

  it("keeps the arrangement it was drawn with, read or drawn out again", () => {
    for (const across of [["Cl", "Ph", "F", "F", "F", "F"], ["Cl", "F", "Ph", "F", "F", "F"]]) {
      const m = spokes("S", across);
      const held = contractToAbbreviation(page(m), group(m), "X");
      expect(drawn(held.model)).toBe(drawn(m));
      const back = expandAbbreviation(held, held.model.atoms.find((a) => a.abbrev)!.id).model;
      expect([drawn(back), marks(back)]).toEqual([drawn(m), 0]);
    }
  });

  it("keeps its mark, where the arrangement was not given", async () => {
    const open = (await structureFromSmiles("ClS(F)(F)(F)(F)c1ccccc1", MENO))!;
    expect(marks(open)).toBe(1);
    const held = contractToAbbreviation(page(open), group(open), "X");
    expect(held.model.atoms.find((a) => a.abbrev)!.abbrev!.atoms.filter((a) => a.arrangementOpen).length).toBe(1);
    expect(drawn(held.model)).toBe(drawn(open));
    expect(drawn(held.model)).not.toBe(drawn(TRANS));
    const back = expandAbbreviation(held, held.model.atoms.find((a) => a.abbrev)!.id).model;
    expect([drawn(back), marks(back)]).toEqual([drawn(open), 1]);
    expect(back.atoms.some((a) => "arrangementOpen" in a)).toBe(false);
  });

  it("is read as it lies, however its structure has been turned since", () => {
    // (1-phenylpropan-1-ol, its side chain with its wedge folded: read as its mirror image where the group is not turned with its bond)
    const m = smilesUnplaced("c1ccccc1[C@H](O)CC").model;
    const at: [number, number][] = [[0, 0], [1.5, 0], [2.25, 1.3], [1.5, 2.6], [0, 2.6], [-0.75, 1.3], [-0.75, -1.3], [-2.25, -1.3], [0, -2.6], [-0.75, -3.9]];
    const heavy = m.atoms.filter((a) => a.el !== "H").slice(0, 10);
    const placed = { atoms: heavy.map((a, i) => ({ ...a, x: at[i][0], y: at[i][1] })), bonds: m.bonds.filter((b) => heavy.some((a) => a.id === b.a) && heavy.some((a) => a.id === b.b)) } as Model;
    const chain = new Set(heavy.slice(6).map((a) => a.id));
    const wedged = { ...placed, bonds: placed.bonds.map((b) => (b.a === heavy[6].id && b.b === heavy[7].id ? { ...b, stereo: "up" as const } : b)) } as Model;
    const held = contractToAbbreviation(page(wedged), chain, "R*").model;
    expect(drawn(wedged)).not.toBe(drawn({ ...wedged, bonds: placed.bonds }));
    for (const deg of [0, 60, 120, 180, 270]) {
      const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      const turned = { ...held, atoms: held.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) };
      expect([deg, drawn(turned) === drawn(wedged)]).toEqual([deg, true]);
    }
  });
});

/** `m` on a page of its own, cleaned up as asked. */
async function cleaned(m: Model, labels: "drawnOut" | "kept" | undefined): Promise<Model> {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), ...page(m) });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, ...(labels ? { labels } : {}) });
  return store.getState().model;
}

describe("Clean-up", () => {
  it.each<[string, string, string[][]]>([
    ["PhSF4Cl", "S", [["Cl", "Ph", "F", "F", "F", "F"], ["Cl", "F", "Ph", "F", "F", "F"]]],
    ["EtSF4Cl", "S", [["Cl", "Et", "F", "F", "F", "F"], ["Cl", "F", "Et", "F", "F", "F"]]],
    ["PhSeF4Cl", "Se", [["Cl", "Ph", "F", "F", "F", "F"], ["Cl", "F", "Ph", "F", "F", "F"]]],
    ["PhSF2Cl3", "S", [["Ph", "Cl", "Cl", "Cl", "F", "F"], ["Ph", "F", "Cl", "Cl", "Cl", "F"], ["Ph", "Cl", "Cl", "F", "Cl", "F"]]],
  ])("leaves each isomer of %s as drawn the isomer it is, unmarked, whatever is asked of labels", { timeout: measured(60000) }, async (_, centre, isomers) => {
    const texts = isomers.map((across) => drawn(spokes(centre, across)));
    expect(new Set(texts).size).toBe(isomers.length);
    for (const [k, across] of isomers.entries())
      for (const labels of [undefined, "drawnOut", "kept"] as const) {
        const after = await cleaned(spokes(centre, across), labels);
        expect([across, labels, drawn(after) === texts[k], marks(after)]).toEqual([across, labels, true, 0]);
      }
  });

  it("still writes a group that can be arranged one way only by its name: SF5", { timeout: measured(30000) }, async () => {
    const after = await cleaned(spokes("S", ["F", "Ph", "F", "F", "F", "F"]), undefined);
    expect(after.atoms.filter((a) => a.el === "SF5" || a.el === "F5S").length).toBe(1);
  });

  it("leaves one not given not given, by its name or with its mark", { timeout: measured(60000) }, async () => {
    const open = (await structureFromSmiles("ClS(F)(F)(F)(F)c1ccccc1", MENO))!;
    for (const labels of [undefined, "drawnOut", "kept"] as const) {
      const after = await cleaned(open, labels);
      expect([labels, drawn(after) === drawn(open)]).toEqual([labels, true]);
      expect(marks(after)).toBe(after.atoms.some((a) => a.el === "S") ? 1 : 0);
    }
    // (and a label typed: drawn out, it is marked)
    const named = { ...open, ...label("SF4Cl", true) };
    const out = await cleaned(named, "drawnOut");
    expect([drawn(out) === drawn(named), marks(out)]).toEqual([true, 1]);
  });
});

describe("PhSF4Cl typed: with no arrangement given, trans, and cis", () => {
  it("is three compounds, only the first marked, and Remove duplicates keeps all three", { timeout: measured(60000) }, async () => {
    const models = [] as Model[];
    for (const smiles of ["ClS(F)(F)(F)(F)c1ccccc1", "Cl[S@OH1](F)(F)(F)(F)c1ccccc1", "Cl[S@OH3](F)(F)(F)(F)c1ccccc1"]) models.push((await structureFromSmiles(smiles, MENO))!);
    expect(models.map(marks)).toEqual([1, 0, 0]);
    expect(new Set(models.map(drawn)).size).toBe(3);
    const ran = runMenoDrawn("duplicates", models.map((m, place) => ({ place, drawn: m })) as Parameters<typeof runMenoDrawn>[1], {});
    expect(ran.said).toBe("3 of 3 entries kept");
  });
});
