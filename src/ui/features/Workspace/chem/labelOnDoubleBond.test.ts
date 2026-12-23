/**
 * A label that writes its first atom's H - CHPh, CHCO2Me - on a double bond, on a single one and in a chain, and a label read outward from
 * a bond on its right - PhHC, BocN: the compound is the one the letters write, the same in every place a drawing is written out. The
 * known answers are by hand: each compound's formula, and the same compound with every atom drawn; the files are read by their own numbers
 * (testdata/contractedBlock).
 */
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { contractToAbbreviation, createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { drawnOf, structureFileText } from "../fileActions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { structureRead } from "../conversation/tools";
import { modelOf } from "../utils/figures";
import { readLabel } from "../utils/labelTyping";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp } from "./cleanUp";
import { drawnSmiles } from "./drawnSmiles";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { drawnBlocksOf } from "./make3d";
import { formulaOfDrawn, formulaWritten } from "./nameLookup";
import { blockOf, bondedByNumbers, formulaByNumbers, saidByNumbers } from "./testdata/contractedBlock";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("the plugin is not here");
  },
}));

const atom = (id: number, el: string, x: number, y: number): Atom => ({ id, el, x, y, r: 0.9 }) as Atom;
const tie = (id: number, a: number, b: number, order: 1 | 2): Bond => ({ id, a, b, order, stereo: "none" }) as Bond;

/** Where a label is put: its drawing, with the label on the right of its bond or on the left, the atom it hangs on, and the compound's SMILES with the group at `*`. */
type Place = { on: string; at: number; drawing: (label: string, left: boolean) => Model; smiles: string };
const flip = (left: boolean, m: Model): Model => (left ? { ...m, atoms: m.atoms.map((a) => ({ ...a, x: -a.x })) } : m);
const ON_CARBON: Place = {
  on: "CH3-CH=",
  at: 2,
  drawing: (label, left) => flip(left, { atoms: [atom(1, "C", 0, 0), atom(2, "C", 1.3, 0.75), atom(3, label, 2.6, 0)], bonds: [tie(11, 1, 2, 1), tie(12, 2, 3, 2)] }),
  smiles: "CC=*",
};
const ON_NITROGEN: Place = {
  on: "CH3-N=",
  at: 2,
  drawing: (label, left) => flip(left, { atoms: [atom(1, "C", 0, 0), atom(2, "N", 1.3, 0.75), atom(3, label, 2.6, 0)], bonds: [tie(11, 1, 2, 1), tie(12, 2, 3, 2)] }),
  smiles: "CN=*",
};
const ON_A_RING: Place = {
  on: "a cyclohexane's =",
  at: 1,
  drawing: (label, left) =>
    flip(left, {
      atoms: [...[0, 1, 2, 3, 4, 5].map((k) => atom(k + 1, "C", 1.5 * Math.cos((k * Math.PI) / 3), 1.5 * Math.sin((k * Math.PI) / 3))), atom(7, label, 3, 0)],
      bonds: [...[0, 1, 2, 3, 4, 5].map((k) => tie(11 + k, k + 1, ((k + 1) % 6) + 1, 1)), tie(17, 1, 7, 2)],
    }),
  smiles: "C1CCCCC1=*",
};
const IN_A_CHAIN: Place = {
  on: "CH3-CH2- -CH3",
  at: 2,
  drawing: (label) => ({ atoms: [atom(1, "C", 0, 0), atom(2, "C", 1.3, 0.75), atom(3, label, 2.6, 0), atom(4, "C", 3.9, 0.75)], bonds: [tie(11, 1, 2, 1), tie(12, 2, 3, 1), tie(13, 3, 4, 1)] }),
  smiles: "CC*C",
};
const PLACES = [ON_CARBON, ON_NITROGEN, ON_A_RING];

/** A label, as it is written at a left end, its group's SMILES from its first atom, and the formulae of the compounds it makes at each of `PLACES`. */
const LABELS: [string, string, string, [string, string, string]][] = [
  ["CHPh", "PhHC", "Cc1ccccc1", ["C9H10", "C8H9N", "C13H16"]],
  ["CHCO2Me", "MeO2CHC", "CC(=O)OC", ["C5H8O2", "C4H7NO2", "C9H14O2"]],
  ["CHCO2Et", "EtO2CHC", "CC(=O)OCC", ["C6H10O2", "C5H9NO2", "C10H16O2"]],
  ["CHCN", "NCHC", "CC#N", ["C4H5N", "C3H4N2", "C8H11N"]],
  ["CHTMS", "TMSHC", "C[Si](C)(C)C", ["C6H14Si", "C5H13NSi", "C10H20Si"]],
  ["CHBn", "BnHC", "CCc1ccccc1", ["C10H12", "C9H11N", "C14H18"]],
  ["CHMe", "MeHC", "CC", ["C4H8", "C3H7N", "C8H14"]],
  ["NBoc", "BocN", "NC(=O)OC(C)(C)C", ["C7H13NO2", "C6H12N2O2", "C11H19NO2"]],
  ["NNHTs", "TsHNN", "NNS(=O)(=O)c1ccc(C)cc1", ["C9H12N2O2S", "C8H11N3O2S", "C13H18N2O2S"]],
  ["PPh3", "Ph3P", "P(c1ccccc1)(c1ccccc1)c1ccccc1", ["C20H19P", "C19H18NP", "C24H25P"]],
];
const EVERY = PLACES.flatMap((place, k) => LABELS.flatMap(([right, left, group, formulae]) => [
  { name: `${place.on}${right}`, at: place.at, drawing: place.drawing(right, false), label: right, smiles: place.smiles.replace("*", group), formula: formulae[k] },
  { name: `${left} at the left of ${place.on}`, at: place.at, drawing: place.drawing(left, true), label: left, smiles: place.smiles.replace("*", group), formula: formulae[k] },
]));

const docOf = (model: Model) => ({ ...emptyWorkspaceDocument(), model, nextId: 1000 });
const keyOf = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
const labelIn = (m: Model, label: string) => m.atoms.find((a) => a.el === label)!.id;
const expanded = (m: Model, label: string) => expandAbbreviation(docOf(m), labelIn(m, label)).model;
const formulaOf = (m: Model) => {
  const f = formulaOfDrawn(labelsDrawnOut(m));
  return f && formulaWritten(f);
};
const filesOf = (m: Model) => {
  const drawn = drawnOf(docOf(m) as unknown as Parameters<typeof drawnOf>[0]);
  return {
    V2000: structureFileText(drawn, "a.mol"),
    V3000: structureFileText(drawn, "a.mol", { version: "V3000" }),
    SD: structureFileText(drawn, "a.sdf"),
    RXN: structureFileText({ ...drawn, arrows: [{ id: 900, x: Math.max(...m.atoms.map((a) => a.x)) + 4, y: 0, angle: 0, length: 3 }] }, "a.rxn").split("$MOL\n")[1],
    "what 3D is made from": drawnBlocksOf(m, m.atoms.map((a) => a.id))[0].molblock,
  };
};

describe("a label on a double bond is the compound its letters write", () => {
  it.each(EVERY)("$name", ({ drawing, label, smiles, formula }) => {
    const known = drawnFromSmiles(smiles) as Model;
    expect(formulaOf(known)).toBe(formula);
    const key = keyOf(known);
    expect(keyOf(drawing)).toBe(key);
    expect(formulaOf(drawing)).toBe(formula);
    expect(keyOf(drawnFromSmiles(drawnSmiles(drawing)) as Model)).toBe(key);
    expect(structureRead(docOf(drawing), 1, drawing.atoms.map((a) => a.id)).smiles).toBe(drawnSmiles(drawing));
    const out = expanded(drawing, label);
    expect(keyOf(out)).toBe(key);
    expect(formulaOf(out)).toBe(formula);
    const byHand = bondedByNumbers(blockOf(known));
    for (const [kind, text] of Object.entries(filesOf(drawing))) {
      expect(formulaByNumbers(text), kind).toBe(formula);
      expect(bondedByNumbers(text), kind).toBe(byHand);
    }
  });
});

const DOORS = Object.keys(filesOf(ON_CARBON.drawing("CHPh", false)));
const read = (m: Model) => ({ key: keyOf(m), formula: formulaOf(m), files: Object.values(filesOf(m)).map(formulaByNumbers) });
const drawnOut = (smiles: string) => drawnFromSmiles(smiles) as Model;

describe("the hydrogens of a label's first atom are those written", () => {
  // (by hand: isopentane's CH, 2-phenylbutane's, and so on - one H, between two bonds as on a double one)
  const chain: [string, string, string][] = [
    ["CHPh", "CCC(C)c1ccccc1", "C10H14"],
    ["CHMe", "CCC(C)C", "C5H12"],
    ["CHCO2Me", "CCC(C)C(=O)OC", "C6H12O2"],
    ["NBoc", "CCN(C)C(=O)OC(C)(C)C", "C8H17NO2"],
  ];
  it.each(chain)("%s between two single bonds is %s", (label, smiles, formula) => {
    const m = IN_A_CHAIN.drawing(label, false);
    const known = { key: keyOf(drawnOut(smiles)), formula, files: DOORS.map(() => formula) };
    expect(read(m)).toEqual(known);
    expect(keyOf(expanded(m, label))).toBe(known.key);
  });

  it("on one single bond an atom one bond short stays so, as it is drawn, from either end", () => {
    const m = (label: string, left: boolean): Model => {
      const d = ON_CARBON.drawing(label, left);
      return { ...d, bonds: d.bonds.map((b) => ({ ...b, order: 1 as const })) };
    };
    for (const [label, left] of [["CHPh", false], ["PhHC", true]] as const) {
      expect(drawnSmiles(m(label, left))).toBe("CC[CH]C1=CC=CC=C1");
      expect(drawnSmiles(expanded(m(label, left), label))).toBe("CC[CH]C1=CC=CC=C1");
      expect(Object.values(filesOf(m(label, left))).map(formulaByNumbers)).toEqual(DOORS.map(() => "C9H11"));
    }
  });

  it("an alkylidene on a metal has its H, and an alkyl on one the H it writes", () => {
    const on = (label: string, order: 1 | 2): Model => ({
      atoms: [atom(1, "Ru", 0, 0), atom(2, "Cl", 0, 1.5), atom(3, "Cl", 0, -1.5), atom(4, label, 1.5, 0)],
      bonds: [tie(11, 1, 2, 1), tie(12, 1, 3, 1), tie(13, 1, 4, order)],
    });
    expect(formulaOf(on("CHPh", 2))).toBe("C7H6Cl2Ru");
    expect(formulaOf(expanded(on("CHPh", 2), "CHPh"))).toBe("C7H6Cl2Ru");
    expect(keyOf(on("CHPh", 2))).toBe(keyOf(expanded(on("CHPh", 2), "CHPh")));
    // (written with its own valence beside a metal, or left to the usual one: one H either way)
    for (const text of Object.values(filesOf(on("CHPh", 2)))) expect(formulaByNumbers(text)).toBe("C7H6Cl2Ru");
    // (as before: one H, the bond's place left as it is drawn)
    expect(formulaOf(on("CHPh", 1))).toBe("C7H6Cl2Ru");
  });

  it("CH2 and NH typed on a double bond are that atom with its H, and BnHN left of a single bond is a benzylamine's N", () => {
    // (by hand: propene, ethanimine, N-ethylbenzylamine)
    const typed = (text: string) => {
      const r = readLabel(text, isElementSymbol);
      return r.kind === "charge" ? text : r.el;
    };
    for (const [label, smiles, formula] of [["CH2", "CC=C", "C3H6"], ["NH", "CC=N", "C2H5N"]] as const) {
      for (const left of [false, true]) expect(read(ON_CARBON.drawing(typed(label), left)), label).toEqual({ key: keyOf(drawnOut(smiles)), formula, files: DOORS.map(() => formula) });
    }
    const m = ON_CARBON.drawing(typed("BnHN"), true);
    const amine = { ...m, bonds: m.bonds.map((b) => ({ ...b, order: 1 as const })) };
    expect(read(amine)).toEqual({ key: keyOf(drawnOut("CCNCc1ccccc1")), formula: "C9H13N", files: DOORS.map(() => "C9H13N") });
    expect(keyOf(expanded(amine, "BnHN"))).toBe(keyOf(drawnOut("CCNCc1ccccc1")));
  });

  it("a label Meno has no group for stays the words it is in every place, at either end", () => {
    for (const [label, left] of [["C(CN)2", false], ["(NC)2C", true], ["CHR", false], ["RHC", true], ["PhHC", false], ["BocN", false]] as const) {
      const m = ON_CARBON.drawing(label, left);
      expect(drawnSmiles(m), label).toBe("CC=*");
      expect(expanded(m, label), label).toBe(m);
      expect(filesOf(m).V2000, label).toContain(label);
      expect(formulaOf(m), label).toBeNull();
    }
  });
});

describe("a label is read the other way round only where all its bonds come in from its right", () => {
  const group = (label: string, to: [number, number][], order: 1 | 2 = 1): Model => ({
    atoms: [atom(1, label, 0, 0), ...to.map(([x, y], k) => atom(k + 2, "C", x, y))],
    bonds: to.map((_, k) => tie(k + 11, 1, k + 2, order)),
  });
  const words = (m: Model) => {
    expect(drawnSmiles(m)).toContain("*");
    expect(formulaOf(m)).toBeNull();
    expect(expanded(m, m.atoms[0].el)).toBe(m);
    for (const text of Object.values(filesOf(m))) expect(text).toMatch(/ \* /);
  };

  it("two bonds both from the right: a ring's atom on its left", () => {
    // (by hand: N-Boc-piperidine, phenylcyclohexane)
    const ring = (label: string): Model => ({
      atoms: [atom(1, label, -1.5, 0), ...[1, 2, 3, 4, 5].map((k) => atom(k + 1, "C", -1.5 * Math.cos((k * Math.PI) / 3), 1.5 * Math.sin((k * Math.PI) / 3)))],
      bonds: [0, 1, 2, 3, 4, 5].map((k) => tie(11 + k, k + 1, ((k + 1) % 6) + 1, 1)),
    });
    for (const [label, smiles, formula] of [["BocN", "C1CCCCN1C(=O)OC(C)(C)C", "C10H19NO2"], ["PhHC", "C1CCCCC1c1ccccc1", "C12H16"], ["MeO2CHC", "C1CCCCC1C(=O)OC", "C8H14O2"]] as const) {
      const m = ring(label);
      expect(read(m), label).toEqual({ key: keyOf(drawnOut(smiles)), formula, files: DOORS.map(() => formula) });
      expect(keyOf(expanded(m, label)), label).toBe(keyOf(drawnOut(smiles)));
    }
  });

  it.each(["BocN", "PhHC", "MeO2CHC"])("%s between a bond on its left and one on its right, or on a bond straight up or down, stays the words it is", (label) => {
    words(group(label, [[-1.3, 0.75], [1.3, 0.75]]));
    for (const y of [1.5, -1.5]) for (const order of [1, 2] as const) words(group(label, [[0, y]], order));
  });

  it("the same groups written from their bond are read there as anywhere", () => {
    // (by hand: ethylidenebenzene's CH2=, N-Boc-methanimine; N-Boc-dimethylamine, cumene)
    for (const y of [1.5, -1.5]) {
      expect(read(group("CHPh", [[0, y]], 2)).formula).toBe("C8H8");
      expect(read(group("NBoc", [[0, y]], 2)).formula).toBe("C6H11NO2");
    }
    expect(read(group("NBoc", [[-1.3, 0.75], [1.3, 0.75]])).formula).toBe("C7H15NO2");
    expect(read(group("CHPh", [[-1.3, 0.75], [1.3, 0.75]])).formula).toBe("C9H12");
  });

  it.each([
    ["NCO", "CN=C=O", "C2H3NO"],
    ["OCN", "COC#N", "C2H3NO"],
    ["NCS", "CN=C=S", "C2H3NS"],
    ["SCN", "CSC#N", "C2H3NS"],
  ])("%s is bonded by its first letter on either side of its bond: %s", (label, smiles, formula) => {
    for (const [x, y] of [[-1.5, 0], [1.5, 0], [0, 1.5], [0, -1.5], [1.3, 0.75], [-1.3, 0.75]] as const) {
      const m = group(label, [[x, y]]);
      expect(read(m), `${x} ${y}`).toEqual({ key: keyOf(drawnOut(smiles)), formula, files: DOORS.map(() => formula) });
      expect(keyOf(expanded(m, label)), `${x} ${y}`).toBe(keyOf(drawnOut(smiles)));
    }
  });

  it("CNO and ONC, which Meno has no group for, stay words on either side", () => {
    for (const label of ["CNO", "ONC"]) for (const x of [-1.5, 1.5]) words(group(label, [[x, 0]]));
  });
});

describe("the side of a double bond into a label", () => {
  // (N-methyl-N-phenyl iminium, drawn with NMe between its two bonds: which side the phenyl's carbon is on is drawn)
  const drawing = (y: number): Model => ({
    atoms: [atom(1, "C", 0, 0), atom(2, "C", 1.3, 0.75), atom(3, "NMe", 2.6, 0), atom(4, "C", 3.9, y)],
    bonds: [tie(11, 1, 2, 1), tie(12, 2, 3, 2), tie(13, 3, 4, 1)],
  });
  const sideOf = (m: Model) => m.bonds.filter((b) => b.order === 2 && [b.a, b.b].includes(2)).map((b) => b.stereo);

  it("is stated where another bond is drawn on the label, and is not where the label ends there", () => {
    expect(sideOf(labelsDrawnOut(drawing(0.75)))).toEqual(["none"]);
    expect(sideOf(expanded(drawing(0.75), "NMe"))).toEqual(["none"]);
    const ends = ON_CARBON.drawing("NMe", false);
    expect(sideOf(labelsDrawnOut(ends))).toEqual(["either"]);
    expect(sideOf(expanded(ends, "NMe"))).toEqual(["either"]);
    for (const [label, left] of [["CHPh", false], ["PhHC", true], ["CHCO2Me", false], ["BocN", true]] as const) {
      const m = ON_CARBON.drawing(label, left);
      expect(sideOf(labelsDrawnOut(m)), label).toEqual(["either"]);
      expect(sideOf(expanded(m, label)), label).toEqual(["either"]);
    }
  });
});

describe("a side stated for a label that holds its group as it was drawn", () => {
  it.each([
    ["E", "C/C=C/c1ccccc1"],
    ["Z", "C/C=C\\c1ccccc1"],
  ])("CHPh put over the CH and the phenyl of (%s)-1-phenylpropene keeps it, and no H is lost", (side, smiles) => {
    const whole = drawnFromSmiles(smiles, "flat", true) as Model;
    const held = contractToAbbreviation(docOf(whole), new Set(whole.atoms.slice(2).map((a) => a.id)), "CHPh").model;
    expect(held.atoms.map((a) => a.el)).toEqual(["C", "C", "CHPh"]);
    expect(keyOf(held)).toBe(keyOf(whole));
    expect(keyOf(whole)).not.toBe(keyOf(drawnOut("CC=Cc1ccccc1")));
    for (const [kind, text] of Object.entries(filesOf(held))) {
      expect(saidByNumbers(text), kind).toBe(side);
      expect(formulaByNumbers(text), kind).toBe("C9H10");
    }
  });
});

describe("a label on a double bond laid out, read from a figure, and in a reaction", () => {
  const page = (m: Model) => {
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: m, nextId: 5000 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    return store;
  };

  it.each(EVERY)("$name: Clean-up with every choice of labels leaves the compound", async ({ drawing, smiles, formula, at }) => {
    const key = keyOf(drawnOut(smiles));
    expect(formulaOf(drawing)).toBe(formula);
    for (const labels of ["auto", "kept", "byName", "drawnOut"] as const) {
      const store = page(drawing);
      await cleanUp(store, 1, { ...CLEAN_UP_DEFAULTS, labels });
      const m = store.getState().model;
      expect(keyOf(m), labels).toBe(key);
      expect(formulaOf(m), labels).toBe(formula);
      expect(Object.values(filesOf(m)).map(formulaByNumbers), labels).toEqual(DOORS.map(() => formula));
      expect(m.bonds.filter((b) => (b.a === at || b.b === at) && b.order === 2), `${labels}: the double bond`).toHaveLength(1);
      if (labels === "drawnOut") expect(m.atoms.every((a) => /^[A-Z][a-z]?$/.test(a.el)), "drawn out").toBe(true);
    }
  });

  it("a label kept that comes to the other side of its bond is written from its bond, and is the same group", async () => {
    // (by hand: ethyl methyl ether, ethyl acetate, propanoic acid, N-Boc-ethylamine)
    for (const [left, right, smiles, order] of [["MeO", "OMe", "CCOC", 1], ["AcO", "OAc", "CCOC(C)=O", 1], ["HO2C", "CO2H", "CCC(=O)O", 1], ["BocHN", "NHBoc", "CCNC(=O)OC(C)(C)C", 1], ["PhHC", "CHPh", "CC=Cc1ccccc1", 2]] as const) {
      const m = ON_CARBON.drawing(left, true);
      const store = page({ ...m, bonds: m.bonds.map((b) => (b.id === 12 ? { ...b, order } : b)) });
      await cleanUp(store, 1, { ...CLEAN_UP_DEFAULTS, labels: "kept" });
      const now = store.getState().model;
      const [on, label] = [now.atoms.find((a) => a.id === 2)!, now.atoms.find((a) => a.id === 3)!];
      expect(label.x, left).toBeGreaterThan(on.x);
      expect(label.el).toBe(right);
      expect(keyOf(now), left).toBe(keyOf(drawnOut(smiles)));
    }
  });

  it("a figure's label is read as it is drawn, from either end", () => {
    const figure = (label: string, s: number) => ({ atoms: [{ x: 0, y: 0 }, { x: 13 * s, y: 7.5 }, { x: 26 * s, y: 0, label }], bonds: [{ a: 0, b: 1, order: 1 }, { a: 1, b: 2, order: 2 }], bond: 15, left: { letters: [] } }) as unknown as Parameters<typeof modelOf>[0];
    const spot = () => ({}) as ReturnType<Parameters<typeof modelOf>[1]>;
    for (const [right, left, group] of LABELS) {
      const key = keyOf(drawnOut(`CC=${group}`));
      expect(keyOf(modelOf(figure(right, 1), spot)), right).toBe(key);
      expect(keyOf(modelOf(figure(left, -1), spot)), left).toBe(key);
    }
  });
});
