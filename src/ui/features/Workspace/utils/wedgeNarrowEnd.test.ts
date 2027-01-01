import { describe, expect, it } from "vitest";
import { ownSmilesPlaced } from "../chem/fromSmiles";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";

/**
 * Where a wedge freshly given to a bond is narrow (docs/EDITOR-2D.md, *Where a fresh wedge is narrow*), by every way a chemist gives one:
 * the key 1 on a selected bond, a click on it, the wedge from its menu. Each drawing is Meno's own from SMILES; atoms are named by their
 * place in it (atom k: the k-th atom written, its id as placed).
 */
async function page(smiles: string) {
  const model = await ownSmilesPlaced(smiles);
  return seeded(model);
}

function seeded(model: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: Math.max(...model.atoms.map((a) => a.id), ...model.bonds.map((b) => b.id)) + 1 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  /** The id of the atom written k-th (from 1). */
  const atom = (k: number) => model.atoms[k - 1].id;
  /** The bond between the atoms written j-th and k-th. */
  const bond = (j: number, k: number): Bond => {
    const [p, q] = [atom(j), atom(k)];
    const b = st().model.bonds.find((x) => (x.a === p && x.b === q) || (x.a === q && x.b === p));
    if (!b) throw new Error(`no bond ${j}-${k}`);
    return b;
  };
  /** Where bond j-k is narrow once wedged in each way, from the drawing as it was: key 1, a click, the menu's wedge. */
  const narrowEach = (j: number, k: number) => {
    const id = bond(j, k).id;
    const out: Record<string, number | undefined> = {};
    for (const [way, act] of [
      ["key", () => st().bondKey(id, 1)],
      ["click", () => st().bondClicked(id, 1)],
      ["menu", () => st().setBondsKind([id], "wedge")],
    ] as const) {
      act();
      const now = st().model.bonds.find((x) => x.id === id)!;
      expect(now.stereo, `${way} on ${j}-${k}`).toBe("up");
      out[way] = now.narrow;
      doc.undo();
    }
    return out;
  };
  return { doc, st, atom, bond, narrowEach };
}

/** The same end by every way. */
const everyWay = (at: number) => ({ key: at, click: at, menu: at });

describe("a wedge freshly given to a bond from a ring to a group is narrow at the ring's atom, never at the group's own centre", () => {
  it("tert-butylcyclohexane: at ring C1, not at the tert-butyl's C - written either way round", async () => {
    // (CC(C)(C)C1CCCCC1: atom 2 the tert-butyl's C, 5 ring C1)
    const tbu = await page("CC(C)(C)C1CCCCC1");
    expect(tbu.narrowEach(2, 5)).toEqual(everyWay(tbu.atom(5)));
    // (C1CCCCC1C(C)(C)C: atom 6 ring C1, 7 the tert-butyl's C)
    const ringFirst = await page("C1CCCCC1C(C)(C)C");
    expect(ringFirst.narrowEach(6, 7)).toEqual(everyWay(ringFirst.atom(6)));
  });

  it("tert-butylcyclohexane with the tert-butyl a label: at ring C1", async () => {
    const m = await ownSmilesPlaced("CC1CCCCC1");
    // (the methyl, atom 1, labelled t-Bu as typed "tBu")
    const t = seeded({ ...m, atoms: m.atoms.map((a, i) => (i === 0 ? { ...a, el: "t-Bu", typed: "tBu" } : a)) });
    expect(t.narrowEach(1, 2)).toEqual(everyWay(t.atom(2)));
  });

  it("4-tert-butylcyclohexan-1-ol: at C4 on its bond to the tert-butyl, at C1 on its bond to the O - each the stereocentre", async () => {
    // (OC1CCC(CC1)C(C)(C)C: atom 2 C1, 5 C4, 8 the tert-butyl's C)
    const t = await page("OC1CCC(CC1)C(C)(C)C");
    expect(t.narrowEach(5, 8)).toEqual(everyWay(t.atom(5)));
    expect(t.narrowEach(1, 2)).toEqual(everyWay(t.atom(2)));
  });

  it("methyl-, isopropyl- and phenylcyclohexane: at ring C1 - the isopropyl's CH and the phenyl's carbon cannot be stereocentres - written either way round", async () => {
    const me = await page("CC1CCCCC1");
    expect(me.narrowEach(1, 2)).toEqual(everyWay(me.atom(2)));
    // (CC(C)C1CCCCC1: atom 2 the isopropyl's CH, 4 ring C1)
    const ipr = await page("CC(C)C1CCCCC1");
    expect(ipr.narrowEach(2, 4)).toEqual(everyWay(ipr.atom(4)));
    const iprRingFirst = await page("C1CCCCC1C(C)C");
    expect(iprRingFirst.narrowEach(6, 7)).toEqual(everyWay(iprRingFirst.atom(6)));
    // (c1ccccc1C1CCCCC1: atom 6 the phenyl's carbon, 7 cyclohexyl C1 - both ring atoms, of rings of six)
    const ph = await page("c1ccccc1C1CCCCC1");
    expect(ph.narrowEach(6, 7)).toEqual(everyWay(ph.atom(7)));
    const phRingFirst = await page("C1CCCCC1c1ccccc1");
    expect(phRingFirst.narrowEach(6, 7)).toEqual(everyWay(phRingFirst.atom(6)));
  });

  it("a ring's own bond, C1-C2 of tert-butylcyclohexane: at C1, which can be a stereocentre", async () => {
    // (CC(C)(C)C1CCCCC1: atom 5 C1, 6 C2)
    const t = await page("CC(C)(C)C1CCCCC1");
    expect(t.narrowEach(6, 5)).toEqual(everyWay(t.atom(5)));
  });

  it("a bond drawn out from ring C1 to a new atom: at C1, the atom it was drawn from", async () => {
    const t = await page("C1CCCCC1");
    const ring = t.atom(1);
    const a = t.st().model.atoms.find((x) => x.id === ring)!;
    const out = t.st().addAtom(a.x + 1, a.y + 1, "C");
    const id = t.st().addBond(ring, out);
    t.st().bondKey(id, 1);
    expect(t.st().model.bonds.find((x) => x.id === id)).toMatchObject({ stereo: "up", narrow: ring });
  });
});

describe("where one end is a stereocentre, or can be one, and the other is not", () => {
  it("a bond between two rings: at the ring atom that is a stereocentre (4-methylcyclohexyl C1), though the other ring is larger", async () => {
    // (C1CCCCCCC1C1CCC(C)CC1: atom 8 cyclooctyl C1, 9 the 4-methylcyclohexyl's C1 - cis or trans to its methyl)
    const t = await page("C1CCCCCCC1C1CCC(C)CC1");
    expect(t.narrowEach(8, 9)).toEqual(everyWay(t.atom(9)));
  });

  it("both ends stereocentres - (4-methylcyclohexyl)ethanol's ring C1 and CH(OH): at the ring's atom", async () => {
    // (CC1CCC(CC1)C(C)O: atom 5 ring C1, 8 the CH(OH))
    const t = await page("CC1CCC(CC1)C(C)O");
    expect(t.narrowEach(8, 5)).toEqual(everyWay(t.atom(5)));
  });

  it("both ends stereocentres in a chain - pentane-2,3-diol's C2-C3: at C3, the end with more of the structure on its side", async () => {
    // (CC(O)C(O)CC: atom 2 C2, 4 C3)
    const t = await page("CC(O)C(O)CC");
    expect(t.narrowEach(2, 4)).toEqual(everyWay(t.atom(4)));
  });

  it("both ends stereocentres, one only by its two alike groups' configurations - 3-chloropentane-2,4-diol's C2-C3: at C3, the larger side", async () => {
    // (CC(O)C(Cl)C(O)C: atom 2 C2, 4 C3 - its two CH(OH)CH3 alike, a centre where they are of opposite configurations)
    const t = await page("CC(O)C(Cl)C(O)C");
    expect(t.narrowEach(2, 4)).toEqual(everyWay(t.atom(4)));
  });
});

describe("where neither end is a stereocentre, nor can be one", () => {
  it("tert-butyl- and isopropylbenzene: at the ring's carbon - the tert-butyl's three methyls and the isopropyl's two are alike", async () => {
    // (CC(C)(C)c1ccccc1: atom 2 the tert-butyl's C, 5 the ring's carbon; CC(C)c1ccccc1: atom 2 the isopropyl's CH, 4 the ring's)
    const tbu = await page("CC(C)(C)c1ccccc1");
    expect(tbu.narrowEach(2, 5)).toEqual(everyWay(tbu.atom(5)));
    const ipr = await page("CC(C)c1ccccc1");
    expect(ipr.narrowEach(2, 4)).toEqual(everyWay(ipr.atom(4)));
  });

  it("a ring's atom and a chain's: at the ring's, though the chain is longer (octylbenzene)", async () => {
    // (c1ccccc1CCCCCCCC: atom 6 the ring's carbon, 7 the chain's CH2)
    const t = await page("c1ccccc1CCCCCCCC");
    expect(t.narrowEach(7, 6)).toEqual(everyWay(t.atom(6)));
  });

  it("in a chain: at the end with more of the structure on its side - 2,2-dimethylheptane's C3, not the tert-butyl's C", async () => {
    // (CC(C)(C)CCCCC: atom 2 C2, 5 C3)
    const t = await page("CC(C)(C)CCCCC");
    expect(t.narrowEach(2, 5)).toEqual(everyWay(t.atom(5)));
  });
});

describe("a wedge already drawn keeps its narrow end", () => {
  it("the key 1's round turns the tert-butylcyclohexane's wedge narrow at C1 to hashed, then plain, then round again narrow at the tert-butyl's C", async () => {
    const t = await page("CC(C)(C)C1CCCCC1");
    const id = t.bond(2, 5).id;
    const ends = [0, 1, 2, 3].map(() => {
      t.st().bondKey(id, 1);
      const b = t.st().model.bonds.find((x) => x.id === id)!;
      return [b.stereo, b.narrow];
    });
    expect(ends).toEqual([
      ["up", t.atom(5)],
      ["down", t.atom(5)],
      ["none", t.atom(2)],
      ["up", t.atom(2)],
    ]);
  });

  it("a wedge narrow at the tert-butyl's C, held so or read so from a file with no narrow end, stays narrow there through the round", async () => {
    const m = await ownSmilesPlaced("CC(C)(C)C1CCCCC1");
    const [tbu, c1] = [m.atoms[1].id, m.atoms[4].id];
    const at = (b: Bond) => (b.a === tbu && b.b === c1) || (b.a === c1 && b.b === tbu);
    for (const narrow of [tbu, undefined]) {
      const t = seeded({ ...m, bonds: m.bonds.map((b) => (at(b) ? { ...b, stereo: "up" as const, ...(narrow != null ? { narrow } : {}) } : b)) });
      const id = t.bond(2, 5).id;
      t.st().bondKey(id, 1);
      expect(t.st().model.bonds.find((x) => x.id === id), `narrow ${narrow}`).toMatchObject({ stereo: "down", narrow: tbu });
    }
  });
});
