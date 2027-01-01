/**
 * A quadruple bond on the page (lib/chem/perception/graph `isQuadruple`): drawn from a SMILES, written as one, its identity, and in a MOL
 * and an SD file and read back (lib/chem/quadrupleSgroup). The known answers: octachlorodirhenate(III), [Re2Cl8]2-, and the tetraacetates
 * of dimolybdenum and dichromium.
 */
import { describe, expect, it } from "vitest";
import { identityOfDrawn } from "./identityOf";
import { cleanUp } from "./cleanUp";
import { drawnSmiles } from "./drawnSmiles";
import { formulaOf } from "./make3d";
import { undrawnHydrogens } from "./drawing";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles, ownElectrons } from "../utils/smilesDrawn";
import { ordersFromSmiles } from "../../../../lib/chem/ordersFromSmiles";
import { readSmiles } from "../../../../lib/chem/smiles";
import { bondKindMenu } from "../utils/bondKinds";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { quadrupleCopied, quadrupleSaid } from "./quadrupleWritten";
import { smilesGroup } from "../../../../lib/chem/abbreviations";
import { overBondedDrawn, writeMolfile, writeRxnfile } from "../../../../lib/chem/molWriter";
import { isQuadruple } from "../../../../lib/chem/perception/graph";
import { BOND_FIELD, saysQuadruple } from "../../../../lib/chem/quadrupleSgroup";
import { buildEditorModelFromRXN, moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";

const RE2CL8 = "Cl[Re-](Cl)(Cl)(Cl)$[Re-](Cl)(Cl)(Cl)Cl";
const tetraacetate = (m: string) => `[${m}]12(OC(C)=O->3)(OC(C)=O->4)$[${m}]34(OC(C)=O->1)OC(C)=O->2`;
const KNOWN: [string, string, string, number][] = [
  ["octachlorodirhenate(III)", RE2CL8, "Cl8Re2", -2],
  ["dimolybdenum tetraacetate", tetraacetate("Mo"), "C8H12Mo2O8", 0],
  ["dichromium tetraacetate", tetraacetate("Cr"), "C8H12Cr2O8", 0],
];

/** What a drawing is: its formula in Hill's order, its charge, and the hydrogens on each of its metals. */
function whatItIs(m: Model) {
  const hs = undrawnHydrogens(m);
  const n = new Map<string, number>();
  for (const a of m.atoms) {
    n.set(a.el, (n.get(a.el) ?? 0) + 1);
    if (hs.get(a.id)) n.set("H", (n.get("H") ?? 0) + hs.get(a.id)!);
  }
  const els = [...n.keys()].sort();
  const order = n.has("C") ? ["C", ...els.filter((e) => e === "H"), ...els.filter((e) => e !== "C" && e !== "H")] : els;
  return {
    formula: order.map((e) => `${e}${n.get(e)! > 1 ? n.get(e) : ""}`).join(""),
    charge: m.atoms.reduce((q, a) => q + (a.charge ?? 0), 0),
    onMetals: m.atoms.filter((a) => /^(Re|Mo|Cr)$/.test(a.el)).map((a) => hs.get(a.id) ?? 0),
    quadruple: m.bonds.filter(isQuadruple).length,
  };
}
const read = (text: string, format: "mol" | "sdf" = "mol") => moleculesToEditorModel(readMoleculesFromText(text, format)).model as Model;

describe("a quadruple bond on the page", () => {
  it.each(KNOWN)("%s, drawn from its SMILES: its formula and charge, no hydrogen on a metal, no atom of too many bonds; written with one $, the same structure", (_, smiles, formula, charge) => {
    const m = drawnFromSmiles(smiles);
    expect(whatItIs(m)).toEqual({ formula, charge, onMetals: [0, 0], quadruple: 1 });
    expect(overBondedDrawn(m).size).toBe(0);
    const written = drawnSmiles(m);
    expect(written.match(/\$/g)).toHaveLength(1);
    const again = drawnFromSmiles(written);
    expect(whatItIs(again)).toEqual({ formula, charge, onMetals: [0, 0], quadruple: 1 });
    expect(identityOfDrawn(again).text).toBe(identityOfDrawn(m).text);
    expect(identityOfDrawn(drawnFromSmiles(smiles.replace("$", "#"))).text).not.toBe(identityOfDrawn(m).text);
  });

  it("leaves no electron unpaired on an atom written without a hydrogen: [C]$[C] typed is C2, and [C]#[C] has one on each carbon", () => {
    const own = (smiles: string) => [...ownElectrons(readSmiles(smiles))];
    expect(own("[C]$[C]")).toEqual([]);
    expect(own("[C]#[C]")).toEqual([[0, "doublet"], [1, "doublet"]]);
    const orders = (smiles: string) => ordersFromSmiles([{ el: "C", x: 0, y: 0, z: 0 }, { el: "C", x: 1.24, y: 0, z: 0 }], [{ a1: 0, a2: 1, order: 1 }], smiles);
    expect(orders("[C]$[C]")).toMatchObject({ bonds: [{ order: 3, quadruple: true }], radicals: [undefined, undefined] });
    expect(orders("[C]#[C]")).toMatchObject({ bonds: [{ order: 3 }], radicals: ["doublet", "doublet"] });
  });

  it("takes four of a carbon's valence, and is one too many for a nitrogen", () => {
    expect(whatItIs(drawnFromSmiles("C$C"))).toMatchObject({ formula: "C2", quadruple: 1 });
    // (a valence of four set on its carbons, as a file sets one: all of it the bond's, no hydrogen left, and no bond too many)
    const c2 = drawnFromSmiles("C$C");
    expect(overBondedDrawn({ ...c2, atoms: c2.atoms.map((a) => ({ ...a, valence: 4 })) }).size).toBe(0);
    const n2 = drawnFromSmiles("N#N");
    expect(overBondedDrawn(n2).size).toBe(0);
    expect([...overBondedDrawn({ ...n2, bonds: n2.bonds.map((b) => ({ ...b, quadruple: true as const })) }).values()]).toEqual([
      { valence: 4, most: 3 },
      { valence: 4, most: 3 },
    ]);
  });
});

/** A page with `model` on it. */
function page(model?: Model) {
  const doc = createWorkspaceDocument();
  if (model) doc.reset({ ...doc.getState(), model, nextId: 5000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

describe("a quadruple bond on a page cleaned up, and kept in its file", () => {
  /** Its atoms put out of place, each its own way. */
  const askewOf = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a, i) => ({ ...a, x: a.x + 0.4 * Math.sin(5 * i), y: a.y + 0.4 * Math.cos(7 * i) })) });
  const places = (m: Model) => m.atoms.map((a) => [a.x, a.y]);

  it("cleaned up, is the same structure with its quadruple bond, its atoms moved; and so undone and done again", async () => {
    const m = drawnFromSmiles(RE2CL8);
    const askew = askewOf(m);
    const { doc, store } = page(askew);
    const now = () => store.getState().model;
    await cleanUp(store);
    const cleaned = places(now());
    expect(cleaned).not.toEqual(places(askew));
    expect(whatItIs(now())).toEqual(whatItIs(m));
    expect(drawnSmiles(now())).toBe(drawnSmiles(m));
    doc.undo();
    expect(places(now())).toEqual(places(askew));
    expect(whatItIs(now())).toEqual(whatItIs(m));
    doc.redo();
    expect(places(now())).toEqual(cleaned);
    expect(whatItIs(now())).toEqual(whatItIs(m));
  });

  it("cleaned up as the tetraacetates, with a triple bond there too, is the same structure with each bond as it was", async () => {
    for (const smiles of [tetraacetate("Mo"), tetraacetate("Cr"), tetraacetate("Mo").replace("$", "#")]) {
      const m = drawnFromSmiles(smiles);
      const askew = askewOf(m);
      const { store } = page(askew);
      await cleanUp(store);
      const now = store.getState().model;
      expect(places(now)).not.toEqual(places(askew));
      expect(whatItIs(now)).toEqual(whatItIs(m));
      expect(now.bonds.map((b) => [b.order, b.quadruple])).toEqual(askew.bonds.map((b) => [b.order, b.quadruple]));
    }
  });

  it("is kept in the .meno; a file of before, whose bonds say nothing of it, opens with the bonds it has", () => {
    const opened = (model: Model) => {
      const { store } = page();
      store.getState().openWorkspace(readWorkspace(workspaceText(page(model).store.getState()))!, true);
      return store.getState().model;
    };
    const m = drawnFromSmiles(RE2CL8);
    expect(opened(m).bonds.map((b) => [b.order, b.quadruple])).toEqual(m.bonds.map((b) => [b.order, b.quadruple]));
    expect(whatItIs(opened(m))).toEqual(whatItIs(m));
    const before = drawnFromSmiles(RE2CL8.replace("$", "#"));
    expect(workspaceText(page(before).store.getState())).not.toContain("quadruple");
    expect(opened(before).bonds.map((b) => b.order)).toEqual(before.bonds.map((b) => b.order));
    expect(opened(before).bonds.some((b) => "quadruple" in b)).toBe(false);
  });
});

describe("a quadruple bond in a MOL or SD file", () => {
  it.each(KNOWN)("%s, written and read back: a triple bond to the file, with the word on its two atoms - and the same structure to Meno", (_, smiles, formula, charge) => {
    const m = drawnFromSmiles(smiles);
    for (const version of ["auto", "V3000"] as const) {
      const text = writeMolfile(m, { version });
      expect(text).toContain(BOND_FIELD);
      const again = read(text);
      expect(whatItIs(again)).toEqual({ formula, charge, onMetals: [0, 0], quadruple: 1 });
      expect(again.atoms.some((a) => a.sgroups?.length)).toBe(false);
      expect(drawnSmiles(again)).toBe(drawnSmiles(m));
      expect(identityOfDrawn(again).text).toBe(identityOfDrawn(m).text);
      expect(whatItIs(read(`${text}$$$$\n`, "sdf"))).toEqual(whatItIs(m));
      // (and written again, the same file)
      expect(writeMolfile(again, { version }).split("\n").slice(3).filter((l) => /M {2}(V30 .*DAT|SDT|SED|SAL)/.test(l))).toHaveLength(text.split("\n").filter((l) => /M {2}(V30 .*DAT|SDT|SED|SAL)/.test(l)).length);
    }
  });

  it("is kept in an RXN file, on either side of the arrow", () => {
    const [m, triple] = [drawnFromSmiles(RE2CL8), drawnFromSmiles("Cl[Mo]#[Mo]Cl")];
    for (const version of ["auto", "V3000"] as const) {
      const again = buildEditorModelFromRXN(writeRxnfile({ reactants: [m], products: [triple, m], reagents: [] }, { version })).model;
      const orders = again.bonds.filter((b) => b.order === 3).map((b) => [again.atoms.find((a) => a.id === b.a)!.el, isQuadruple(b)]);
      expect(orders).toEqual([["Re", true], ["Mo", false], ["Re", true]]);
    }
  });

  it("leaves another reader no place for a hydrogen: C2's carbons state three bonds and no more; and is read back between two metals alone", () => {
    const text = writeMolfile(drawnFromSmiles("C$C"), { version: "V3000" });
    expect(text.match(/VAL=3/g)).toHaveLength(2);
    expect(text).toMatch(/M {2}V30 1 3 1 2/);
    const carbons = read(text);
    expect(whatItIs(carbons)).toMatchObject({ formula: "C2", quadruple: 0 });
    expect(carbons.atoms.filter((a) => a.sgroups?.some(saysQuadruple))).toHaveLength(2);
    // (a hydrogen that is there is kept: each metal's own)
    const hydride = drawnFromSmiles("[MoH]$[MoH]");
    expect(whatItIs(hydride)).toMatchObject({ formula: "H2Mo2", onMetals: [1, 1] });
    expect(whatItIs(read(writeMolfile(hydride)))).toMatchObject({ formula: "H2Mo2", onMetals: [1, 1], quadruple: 1 });
  });

  it("is said when a MOL, SD or RXN file is written of it, and nothing is said of a file without one", () => {
    const said = (smiles: string) => quadrupleSaid(drawnFromSmiles(smiles), false);
    expect(said("Cl[Mo]#[Mo]Cl")).toBeNull();
    expect(said("Cl[Mo]$[Mo]Cl")).toBe("This kind of file has no quadruple bond. The one here was written as a triple bond with a note on it: Meno opens it as quadruple again, and another program may show a triple bond.");
    expect(said("Cl[Mo]$[Mo]Cl.Cl[Re]$[Re]Cl")).toBe("This kind of file has no quadruple bond. The 2 here were written as triple bonds, each with a note on it: Meno opens them as quadruple again, and another program may show triple bonds.");
    expect(said("C$C")).toBe("This kind of file has no quadruple bond. The one here was written as a triple bond with a note on it: Meno, as another program may, opens it as a triple bond, since only one between two metals is read as quadruple.");
    expect(said("C$C.Cl[Mo]$[Mo]Cl")).toBe("This kind of file has no quadruple bond. The 2 here were written as triple bonds, each with a note on it: Meno opens those between two metals as quadruple again, and the others, as another program may all of them, as triple bonds.");
  });

  it("is said of a copy as of a file, and of molecules in 3D where they are written", () => {
    const drawing = drawnFromSmiles("Cl[Mo]$[Mo]Cl");
    const none = { atoms: [], bonds: [] };
    const solid = (quadruple: boolean) => ({ atoms: [{ el: "Mo", x: 0, y: 0, z: 0 }, { el: "Mo", x: 2.1, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 3, ...(quadruple ? { quadruple: true as const } : {}) }] });
    expect(quadrupleCopied(drawing)).toBe("Pasted in Meno, the bond is quadruple as here. Another program may show a triple bond.");
    expect(quadrupleCopied({ ...none, molecules3d: [solid(true), solid(true)] })).toBe("Pasted in Meno, the 2 bonds are quadruple as here. Another program may show triple bonds.");
    expect([quadrupleCopied(drawnFromSmiles("Cl[Mo]#[Mo]Cl")), quadrupleCopied({ ...none, molecules3d: [solid(false)] })]).toEqual([null, null]);
    // (an SD file holds the drawing and the molecules in 3D, a MOL file the drawing alone)
    expect(quadrupleSaid({ ...drawing, molecules3d: [solid(true)] }, true)).toMatch(/^This kind of file has no quadruple bond\. The 2 here/);
    expect(quadrupleSaid({ ...none, molecules3d: [solid(true)] }, false)).toBeNull();
  });

  it("holds one inside a group's label, and reads it back in the label", () => {
    const group = smilesGroup("*[Mo]$[Mo]Cl");
    const m: Model = {
      atoms: [
        { id: 1, el: "C", x: 0, y: 0, r: 0.9 },
        { id: 2, el: "Mo2Cl", x: 1.4, y: 0, r: 0.9, abbrev: { atoms: group.atoms.map((a, k) => ({ el: a.el, x: 1.4 * k, y: 0 })), bonds: group.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order as 1 | 2 | 3, ...(b.quadruple ? { quadruple: true as const } : {}) })), attach: [0] } },
      ],
      bonds: [{ id: 3, a: 1, b: 2, order: 1 }],
    };
    expect(drawnSmiles(m).match(/\$/g)).toHaveLength(1);
    const again = read(writeMolfile(m));
    expect(again.atoms.find((a) => a.el === "Mo2Cl")?.abbrev?.bonds.filter(isQuadruple)).toHaveLength(1);
    expect(drawnSmiles(again)).toBe(drawnSmiles(m));
  });

  it("is a triple bond where no word says otherwise, as in every file before; the word on a bond another program made single is data", () => {
    const text = writeMolfile(drawnFromSmiles("Cl[Mo]$[Mo]Cl"), { version: "V3000" });
    const bond = /(M {2}V30 \d+ )3( \d+ \d+)/;
    expect(text).toMatch(bond);
    const single = read(text.replace(bond, "$11$2"));
    expect(single.bonds.some((b) => b.quadruple)).toBe(false);
    expect(single.atoms.filter((a) => a.sgroups?.some((g) => g.field?.name === BOND_FIELD))).toHaveLength(2);
    const plain = read(writeMolfile(drawnFromSmiles("Cl[Mo]#[Mo]Cl")));
    expect(plain.bonds.filter((b) => b.order === 3)).toHaveLength(1);
    expect(plain.bonds.some((b) => "quadruple" in b)).toBe(false);
  });

  /** A page with `model` on it, in the editor. */
  const page = (model: Model) => {
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model, nextId: 9000 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    return { doc, st: () => store.getState() };
  };
  /** A file as another program leaves it that made the quadruple bond single and kept the word on its two atoms. */
  const madeSingle = (smiles: string, version: "V2000" | "V3000") => {
    const text = writeMolfile(drawnFromSmiles(smiles), { version });
    const bond = version === "V3000" ? /(M {2}V30 \d+ )3( \d+ \d+)/ : /^( *\d+ +\d+ +)3( +0)/m;
    expect(text).toMatch(bond);
    return text.replace(bond, "$11$2");
  };
  const says = (m: Model) => m.atoms.filter((a) => a.sgroups?.some(saysQuadruple)).length;

  describe.each(["V2000", "V3000"] as const)("the word left on a bond that is another now, in %s", (version) => {
    const write = (m: Model) => writeMolfile(m, { version });
    it("goes with the bond once the bond is changed in Meno: made triple, saved and opened, it is triple", () => {
      const changes: [string, (s: ReturnType<typeof page>["st"], id: number) => void, number][] = [
        ["the bond's menu", (st, id) => bondKindMenu(st(), id)!.choose("triple"), 3],
        ["a patch", (st, id) => st().updateBond(id, { order: 3 }), 3],
        ["made double", (st, id) => st().updateBond(id, { order: 2 }), 2],
      ];
      for (const [how, change, order] of changes) {
        const opened = read(madeSingle("Cl[Mo]$[Mo]Cl", version));
        expect([opened.bonds.map((b) => b.order), says(opened)], how).toEqual([[1, 1, 1], 2]);
        const p = page(opened);
        const between = p.st().model.bonds.find((b) => [b.a, b.b].every((id) => p.st().model.atoms.find((a) => a.id === id)!.el === "Mo"))!;
        change(p.st, between.id);
        expect(says(p.st().model), how).toBe(0);
        const text = write(p.st().model);
        expect(text, how).not.toContain(BOND_FIELD);
        const again = read(text);
        expect(again.bonds.map((b) => [b.order, isQuadruple(b)]).sort(), how).toEqual([[1, false], [1, false], [order, false]]);
        // (undone, the word is there again: the bond it was said of is)
        p.doc.undo();
        expect(says(p.st().model), how).toBe(2);
      }
    });

    it("goes once the bond is given another kind of the same order", () => {
      for (const kind of ["dative", "bold", "wavy"] as const) {
        const p = page(read(madeSingle("Cl[Mo]$[Mo]Cl", version)));
        const el = (id: number) => p.st().model.atoms.find((a) => a.id === id)!.el;
        bondKindMenu(p.st(), p.st().model.bonds.find((b) => el(b.a) === "Mo" && el(b.b) === "Mo")!.id)!.choose(kind);
        expect([p.st().model.bonds.map((b) => b.order), says(p.st().model)], kind).toEqual([[1, 1, 1], 0]);
      }
    });

    it("goes with the bond taken away and drawn anew; and stays, as data, while another bond is changed", () => {
      const p = page(read(madeSingle("Cl[Mo]$[Mo]Cl", version)));
      const el = (id: number) => p.st().model.atoms.find((a) => a.id === id)!.el;
      const other = p.st().model.bonds.find((b) => [el(b.a), el(b.b)].includes("Cl"))!;
      p.st().updateBond(other.id, { order: 2 });
      expect(says(p.st().model)).toBe(2);
      expect(write(p.st().model)).toContain(BOND_FIELD);
      const between = p.st().model.bonds.find((b) => el(b.a) === "Mo" && el(b.b) === "Mo")!;
      p.st().deleteBond(between.id);
      expect(says(p.st().model)).toBe(0);
    });

    it("is not written on a triple bond between two metals, whatever its atoms carry; between others it is data, and is kept", () => {
      // (a triple bond with the word on its atoms: as a workspace has it that opened such a file before Meno knew the word)
      const carried = (smiles: string): Model => {
        const m = drawnFromSmiles(smiles);
        const b = m.bonds.find((x) => x.order === 3)!;
        return { ...m, atoms: m.atoms.map((a) => (a.id === b.a || a.id === b.b ? { ...a, sgroups: [{ id: 900, type: "DAT", field: { name: BOND_FIELD, data: ["quadruple"] } }] } : a)) };
      };
      const metals = write(carried("Cl[Mo]#[Mo]Cl"));
      expect(metals).not.toContain(BOND_FIELD);
      expect(read(metals).bonds.some(isQuadruple)).toBe(false);
      const carbons = write(carried("CC#CC"));
      expect(carbons).toContain(BOND_FIELD);
      expect(says(read(carbons))).toBe(2);
      expect(read(carbons).bonds.some(isQuadruple)).toBe(false);
    });
  });
});

describe("a quadruple bond in 3D, drawn as a formula with no plugin at hand", () => {
  /** Two molybdenums 2.1 Å apart, a chlorine or an H on each, bent. */
  const solid = (on: string, quadruple: boolean) => ({
    id: 1, at: { x: 0, y: 0 }, wholeWithoutH: true,
    atoms: [{ el: on, x: -0.8, y: -2.1, z: 0 }, { el: "Mo", x: 0, y: 0, z: 0 }, { el: "Mo", x: 2.1, y: 0, z: 0 }, { el: on, x: 2.9, y: -2.1, z: 0 }],
    bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 3, ...(quadruple ? { quadruple: true as const } : {}) }, { a1: 2, a2: 3, order: 1 }],
  });
  it.each(["Cl", "H"])("is one again, and a triple bond a triple one (%s on each metal)", async (on) => {
    for (const quadruple of [true, false]) {
      const { model } = await formulaOf(async () => null, solid(on, quadruple) as never, 0);
      expect(identityOfDrawn(model).text, `${quadruple}`).toBe(identityOfDrawn(drawnFromSmiles(on === "H" ? `[MoH]${quadruple ? "$" : "#"}[MoH]` : `Cl[Mo]${quadruple ? "$" : "#"}[Mo]Cl`)).text);
      expect(model.bonds.filter(isQuadruple)).toHaveLength(quadruple ? 1 : 0);
    }
  }, 60000);
});
