import { describe, expect, it, vi } from "vitest";
import { forgetLaidOut } from "../../../../lib/layout/engine";
import { MENO } from "../../../../lib/chem/style";
import { readSmiles } from "../../../../lib/chem/smiles";
import { pairingDrawn } from "../../../../lib/chem/arrangement";
import type { Model } from "../store/types";
import { readMarks } from "../utils/figures";
import { ARRANGEMENT_SAID } from "../utils/arrangement";
import "../../../../testing/cleaningThere";

// A typed SMILES's mark at a metal (lib/chem/smiles, its `arrangements`; chem/fromSmiles `marksSet`, `marksKept`) through the typed
// route itself: read by Meno's own reader and drawn by its engine, no plugin at hand (found in review).

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const metalMarked = (m: Model, metal: string) => readMarks(m).atoms.get(m.atoms.find((a) => a.el === metal)!.id);
const pairsOf = (smiles: string) => readSmiles(smiles).arrangements ?? [];

/** The pairs across a drawing has at its metal `metal`, by the atoms' places in it (0-based), as Clean-up reads them (lib/chem/arrangement `pairingDrawn`): "p,q" each, sorted; none where they are not plain. */
function drawnPairs(m: Model, metal: string): string | null {
  const c = m.atoms.find((a) => a.el === metal)!;
  const donors = m.bonds.filter((b) => b.a === c.id || b.b === c.id).map((b) => m.atoms.find((a) => a.id === (b.a === c.id ? b.b : b.a))!);
  const partner = pairingDrawn(donors.map((d) => Math.atan2(d.y - c.y, d.x - c.x)));
  if (!partner) return null;
  const index = (id: number) => m.atoms.findIndex((a) => a.id === id);
  return partner.flatMap((j, i) => (i < j ? [[index(donors[i].id), index(donors[j].id)].sort((p, q) => p - q).join(",")] : [])).sort().join(" ");
}

/** A mark's pairs as `drawnPairs` writes them. */
const said = (pairs: readonly (readonly [number, number])[]) => pairs.map(([p, q]) => [p, q].sort((a, b) => a - b).join(",")).sort().join(" ");

/** Never an isomer the text did not write, unsaid: the metal given (no mark) only where its drawing has the mark's pairs. */
function honest(m: Model, smiles: string, metal: string): boolean {
  const mark = pairsOf(smiles).find((x) => m.atoms[x.metal]?.el === metal);
  return metalMarked(m, metal) === ARRANGEMENT_SAID || (!!mark && drawnPairs(m, metal) === said(mark.pairs));
}

describe("a typed SMILES's mark at a metal, through structureFromSmiles itself", () => {
  it("a metal of four given by its square-planar mark is drawn as the X, which states it, with the mark's pairs across - a metal not surely square planar too", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    const { identityOfDrawn, labelsDrawnOut } = await import("./identityOf");
    // (F[Pt@SP1](Cl)(Br)I: a U, F0 across Br3 and Cl2 across I4 - four halides, the Pt not counted surely square planar, so an upright
    //  cross would state no geometry; and trans-[PtCl2(NH3)2], Cl0 across Cl3, whose cross would)
    for (const smiles of ["F[Pt@SP1](Cl)(Br)I", "Cl[Pt@SP1](<-[NH3])(Cl)<-[NH3]"]) {
      const drawn = await structureFromSmiles(smiles, MENO);
      const pt = drawn.atoms.find((a) => a.el === "Pt")!;
      const angles = drawn.bonds.filter((b) => b.a === pt.id || b.b === pt.id).map((b) => drawn.atoms.find((a) => a.id === (b.a === pt.id ? b.b : b.a))!).map((d) => (Math.atan2(d.y - pt.y, d.x - pt.x) * 180) / Math.PI);
      const offDiagonal = angles.map((t) => Math.abs(((((t - 45) % 90) + 135) % 90) - 45));
      expect([smiles, metalMarked(drawn, "Pt"), drawnPairs(drawn, "Pt"), Math.max(...offDiagonal) < 1]).toEqual([smiles, undefined, said(pairsOf(smiles)[0].pairs), true]);
      // (and read back with the arrangement it was given)
      expect(identityOfDrawn(labelsDrawnOut(drawn)).text).toContain("|m");
    }
  });

  it("trans- and cis-[CoCl2(NH3)4]+ are each drawn with the pairs their mark states, given (no mark)", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    for (const smiles of ["Cl[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl", "Cl[Co@OH1+](Cl)([NH3])([NH3])([NH3])[NH3]"]) {
      const drawn = await structureFromSmiles(smiles, MENO);
      expect([smiles, metalMarked(drawn, "Co"), drawnPairs(drawn, "Co")]).toEqual([smiles, undefined, said(pairsOf(smiles)[0].pairs)]);
    }
  });
});

describe("the largest chelate ring a mark cannot put across (seven atoms with the metal)", () => {
  it("a ring of seven is refused, of eight read", () => {
    expect(() => readSmiles("[Co@OH1+]123456.[NH2]1CCCC[NH2]6.Cl2.Cl3.[NH3]4.[NH3]5")).toThrow(/two ends of one chelate across/);
    expect(readSmiles("[Co@OH1+]123456.[NH2]1CCCCC[NH2]6.Cl2.Cl3.[NH3]4.[NH3]5").arrangements).toHaveLength(1);
  });
});

describe("a chelated metal the mark gives the pairs of, through structureFromSmiles itself", () => {
  it("cis- and trans-[Co(en)2Cl2]+ are drawn with the mark's pairs, given; fac-Co(gly)3, which the engine cannot draw so, is marked", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    for (const smiles of ["[Co@OH1+]123456.Cl1.Cl2.[NH2]3CC[NH2]4.[NH2]5CC[NH2]6", "[Co@OH1+]123456.Cl1.[NH2]2CC[NH2]3.[NH2]4CC[NH2]5.Cl6"]) {
      const drawn = await structureFromSmiles(smiles, MENO);
      expect([smiles, metalMarked(drawn, "Co"), drawnPairs(drawn, "Co")]).toEqual([smiles, undefined, said(pairsOf(smiles)[0].pairs)]);
    }
    const fac = "[Co@OH1]123456.[NH2]1CC(=O)O2.O3C(=O)C[NH2]4.[NH2]5CC(=O)O6";
    const drawn = await structureFromSmiles(fac, MENO);
    expect(honest(drawn, fac, "Co")).toBe(true);
  });
});

describe("a metal's mark in a typed SMILES is read by Meno's one SMILES reader alone", () => {
  // (OpenSMILES: a square-planar mark's four neighbours, in the order written - the atom before, ring closures as their digits come,
  //  then the branches and the atom after - trace the square: @SP1 a U (a-b-c-d round it, so a across c and b across d), @SP2 a 4
  //  (a across b), @SP3 a Z (a across d))

  it("a trans-spanning chelate of eight ring atoms: its mark read; drawn with the mark's pairs, or marked - never another isomer unsaid", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    // (Cl[Pt@SP1-2]1(Cl)OCCCCCO1, a Pt(II) with two chlorides and pentane-1,5-diolate: Cl0 Pt1 Cl2 O3 C4-C8 O9. Pt's neighbours as
    //  written: Cl0 (before), O9 (ring closure 1), Cl2 (branch), O3 (after). @SP1, a U: Cl0 across Cl2, O9 across O3 - trans, the diolate
    //  spanning the Pt by its ring of eight (Pt, two O, five C), more than the seven a chelate across cannot pass)
    const smiles = "Cl[Pt@SP1-2]1(Cl)OCCCCCO1";
    expect(pairsOf(smiles)).toEqual([{ metal: 1, pairs: [[0, 2], [9, 3]] }]);
    // (Meno's engine lays no chelate of a metal of four across it: laid out as nobody gave the arrangement, cis, and marked so)
    const trans = await structureFromSmiles(smiles, MENO);
    expect([honest(trans, smiles, "Pt"), metalMarked(trans, "Pt")]).toEqual([true, ARRANGEMENT_SAID]);
    // (the same chelate side by side, cis: its ring too wide for the X's corner, laid out so too - its donors not plainly across in that
    //  drawing, so marked; a ring of seven, which spans only cis, laid out so and given)
    const cis = "Cl[Pt@SP1-2]1(OCCCCCO1)Cl";
    const side = await structureFromSmiles(cis, MENO);
    expect([honest(side, cis, "Pt"), metalMarked(side, "Pt")]).toEqual([true, ARRANGEMENT_SAID]);
    const seven = "Cl[Pt@SP1-2]1(OCCCCO1)Cl";
    const narrow = await structureFromSmiles(seven, MENO);
    expect([honest(narrow, seven, "Pt"), metalMarked(narrow, "Pt"), drawnPairs(narrow, "Pt")]).toEqual([true, undefined, said(pairsOf(seven)[0].pairs)]);
  });

  it("a tetrahedral mark at one metal gives it no arrangement, and the other's mark is read: the one marked, the other drawn as its mark says", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    // (Cl[Pt@SP1-2](Cl)(Br)Br: the Pt's neighbours Cl0, Cl2, Br3, Br4; @SP1, a U: Cl0 across Br3, Cl2 across Br4 - cis-[PtCl2Br2]2-.
    //  Beside it [Pd@-2] on four neighbours, a tetrahedral mark at a square-planar metal: it says nothing of which donors are across)
    const smiles = "Cl[Pt@SP1-2](Cl)(Br)Br.Cl[Pd@-2](Cl)(Br)Br";
    expect(pairsOf(smiles)).toEqual([{ metal: 1, pairs: [[0, 3], [2, 4]] }]);
    // (a tetrahedral configuration at a metal states nothing - its groups are not surely tetrahedral - and is not drawn: the Pd marked,
    //  the Pt given; and so the trans isomer, Cl[Pt@SP1-2](Br)(Cl)Br, Cl0 across Cl3)
    const drawn = await structureFromSmiles(smiles, MENO);
    expect([metalMarked(drawn, "Pt"), metalMarked(drawn, "Pd"), drawnPairs(drawn, "Pt")]).toEqual([undefined, ARRANGEMENT_SAID, "0,3 2,4"]);
    const trans = "Cl[Pt@SP1-2](Br)(Cl)Br.Cl[Pd@-2](Cl)(Br)Br";
    const across = await structureFromSmiles(trans, MENO);
    expect([metalMarked(across, "Pt"), drawnPairs(across, "Pt")]).toEqual([undefined, said(pairsOf(trans)[0].pairs)]);
    // (the Pd unmarked: the Pt given, drawn with its mark's pairs)
    const plain = "Cl[Pt@SP1-2](Cl)(Br)Br.Cl[Pd-2](Cl)(Br)Br";
    const given = await structureFromSmiles(plain, MENO);
    expect([metalMarked(given, "Pt"), metalMarked(given, "Pd"), drawnPairs(given, "Pt")]).toEqual([undefined, ARRANGEMENT_SAID, "0,3 2,4"]);
  });

  it("trans-[Co(en)2Cl2]+: OH1 puts the first neighbour across the last - the two Cl, by their ring-closure digits as written", () => {
    // (OpenSMILES: an octahedral mark's neighbours a to f in the order written - here the metal's ring-closure digits, as they come
    //  on it; @OH1 puts a across f and the four between, b to e, round a U: b across d, c across e.
    //  [Co@OH1+]123456.Cl1.[NH2]2CC[NH2]3.[NH2]4CC[NH2]5.Cl6: Co0 Cl1 N2 C3 C4 N5 N6 C7 C8 N9 Cl10; digits 1-6 close to Cl1, N2,
    //  N5, N6, N9, Cl10. Cl1 across Cl10 - trans; N2 across N6, N5 across N9 - each en's two N side by side)
    expect(pairsOf("[Co@OH1+]123456.Cl1.[NH2]2CC[NH2]3.[NH2]4CC[NH2]5.Cl6")).toEqual([{ metal: 0, pairs: [[1, 10], [2, 6], [5, 9]] }]);
    // (the same atoms, the digits written 1 6 2 3 4 5 on the Co: a-f Cl1, Cl10, N2, N5, N6, N9. Cl1 across N9; Cl10 across N5, N2
    //  across N6 - the two Cl side by side, cis)
    expect(pairsOf("[Co@OH1+]162345.Cl1.[NH2]2CC[NH2]3.[NH2]4CC[NH2]5.Cl6")).toEqual([{ metal: 0, pairs: [[1, 9], [10, 5], [2, 6]] }]);
  });

  it("reads a two-digit ring closure and an atom class at the metal as any other", () => {
    // (Cl[Pt@SP1]%10(Cl)N.N%10: Cl0 Pt1 Cl2 N3 N4; the Pt's neighbours Cl0, N4 (ring closure %10), Cl2, N3. @SP1, a U: Cl0 across
    //  Cl2, N4 across N3 - trans)
    expect(pairsOf("Cl[Pt@SP1]%10(Cl)N.N%10")).toEqual([{ metal: 1, pairs: [[0, 2], [4, 3]] }]);
    // (Cl[Pt@SP1:1](Cl)(N)N: the class says which donor it is, nothing of where; Cl0 across N3, Cl2 across N4 - cis)
    expect(pairsOf("Cl[Pt@SP1:1](Cl)(N)N")).toEqual([{ metal: 1, pairs: [[0, 3], [2, 4]] }]);
  });
});

describe("a metal's mark, put on a page that holds a structure already: by paste as by Quick Add", () => {
  it("[PtCl2Br2]2- with no mark, and an unmarked Pd beside a marked Pt: each metal not given keeps its dashed ring and words on the page", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { writeClipboard } = await import("../../../../lib/clipboard");
    const { structureOnClipboard } = await import("./fromClipboard");
    const { structureFromSmiles } = await import("./fromSmiles");
    const { withoutStereoOpen } = await import("./openSaid");
    const { connectStoreToDocument, createEditorStore } = await import("../store");
    const { createWorkspaceDocument } = await import("../document");
    const { centredAt } = await import("../utils/copyPaste");
    const { putDownSmiles } = await import("../utils/quickAddSmiles");
    const page = () => {
      const doc = createWorkspaceDocument();
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      // (ethanol drawn first: what comes next takes the next numbers)
      store.getState().pasteModel({ atoms: [0, 1, 2].map((k) => ({ id: k + 1, x: -20 + 1.5 * k, y: 0, r: 0.9, el: k === 2 ? "O" : "C" })), bonds: [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 2, b: 3, order: 1 }] } as Model);
      return store;
    };
    // (Cl[Pt-2](Cl)(Br)Br: no mark - cis or trans, nobody gave it)
    const plain = { smiles: "Cl[Pt-2](Cl)(Br)Br", metals: ["Pt"] };
    // (the Pt's mark read and drawn as given - Cl0 across Br3, Cl2 across Br4, cis; the Pd, with none, not given)
    const two = { smiles: "Cl[Pt@SP1-2](Cl)(Br)Br.Cl[Pd-2](Cl)(Br)Br", metals: ["Pd"] };
    for (const { smiles, metals } of [plain, two]) {
      // (pasted as text, as the paste key does: chem/fromClipboard, then put down where asked)
      const pasted = page();
      await writeClipboard([{ flavor: "text", text: smiles }]);
      const found = (await structureOnClipboard(MENO))!;
      pasted.getState().pasteModel(centredAt(withoutStereoOpen(found as typeof found & { stereoOpen?: undefined }), { x: 10, y: 0 }));
      // (typed in Quick Add and drawn on Enter)
      const typed = page();
      typed.getState().setQuickAdd({ at: { x: 10, y: 0 }, x: 0, y: 0, within: { width: 800, height: 600 } });
      expect(putDownSmiles(typed, typed.getState().quickAdd, withoutStereoOpen(await structureFromSmiles(smiles, MENO)))).toBe(true);
      for (const store of [pasted, typed]) {
        const m = store.getState().model;
        const said = readMarks(m).atoms;
        const marked = m.atoms.filter((a) => said.get(a.id) === ARRANGEMENT_SAID).map((a) => a.el).sort();
        expect([smiles, marked]).toEqual([smiles, metals]);
      }
    }
  });
});
