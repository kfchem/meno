/**
 * No Clean-up loses an H (docs/EDITOR-2D.md, *Abbreviations*): a group written by name takes away only the H's its label says, whatever
 * the element they are on, and none that carries something of its own - a mass number, a map number, a wedge, an arrow, a colour the
 * atom it is on has not. By the Clean-up key, under every choice of *Labels*, on Draw flat, as a SMILES or a MOL block is placed, and
 * by a conversation. And the drawing made is held to the structure's own atoms (./atomsHeld). Known answers: formulas counted by hand.
 */
import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { elementOf } from "../../../../lib/chem/elements";
import type { Relation } from "../../../../lib/chem/relation";
import { styleOf } from "../../../../lib/chem/style";
import { measured } from "../../../../testing/timeouts";
import { setConnectionMaker } from "../conversation/connections";
import { scriptedModel } from "../conversation/scripted";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { atomsHeld } from "./atomsHeld";
import { cleanUp, laidOut } from "./cleanUp";
import { DRAWN_FLAT } from "./cleanUpSaid";
import { stereoOf } from "./stereoOf";
import { nextFree } from "./pieces";
import { drawingOf, structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn } from "./identityOf";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));
afterEach(() => setConnectionMaker(() => null));

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
/** `smiles` placed, each `[H]` of it an H drawn as an atom - and an H with something of its own as it is. */
async function drawn(smiles: string): Promise<Model> {
  // (a SMILES's plain H's are their atoms' own: read as 1H's, then only H's)
  const m = await placed(smiles.replace(/\[H\]/g, "[1H]"));
  return { ...m, atoms: m.atoms.map(({ isotope, ...a }) => (isotope && !(a.el === "H" && isotope === 1) ? { ...a, isotope } : a)) };
}

/** What `m` holds, as one line: C8 H19 Al1, 2H1. */
const held = (m: Model) => [...atomsHeld(m)].sort(([p], [q]) => (p < q ? -1 : 1)).map(([el, n]) => `${el}:${n}`).join(" ");
const labels = (m: Model) => m.atoms.filter((a) => a.el !== "*" && !elementOf(a.el)).map((a) => a.el).sort();

/** The ways a structure on the page is cleaned up whole: the key, each choice of *Labels*, and Draw flat. */
const WAYS: [string, CleanUpOptions | undefined][] = [
  ["the key", undefined],
  ...(["auto", "byName", "byNameAlkylsDrawn", "drawnOut", "kept"] as const).map((l): [string, CleanUpOptions] => [l, { ...CLEAN_UP_DEFAULTS, labels: l }]),
  ["Draw flat", DRAWN_FLAT],
];

/** `m` after one Clean-up, and the arrows on the page then. */
async function cleaned(m: Model, options?: CleanUpOptions, relations: Relation[] = []): Promise<{ model: Model; relations: readonly Relation[] }> {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10, relations, nextRelationId: relations.length + 1 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store, null, options);
  return { model: store.getState().model, relations: doc.getState().relations ?? [] };
}

describe("a hydride keeps its H through Clean-up, its groups written by name", () => {
  const HYDRIDES: [string, string, string][] = [
    ["diisobutylaluminium hydride", "CC(C)C[Al]([H])CC(C)C", "Al:1 C:8 H:19"],
    ["diethylaluminium hydride", "CC[Al]([H])CC", "Al:1 C:4 H:11"],
    ["diphenylaluminium hydride", "c1ccccc1[Al]([H])c1ccccc1", "Al:1 C:12 H:11"],
    ["isobutylaluminium dihydride", "CC(C)C[Al]([H])[H]", "Al:1 C:4 H:11"],
    ["dibutylgallium hydride", "CCCC[Ga]([H])CCCC", "C:8 Ga:1 H:19"],
    ["dibutylindium hydride", "CCCC[In]([H])CCCC", "C:8 H:19 In:1"],
    ["dimethylthallium hydride", "C[Tl]([H])C", "C:2 H:7 Tl:1"],
    ["ethylberyllium hydride", "CC[Be][H]", "Be:1 C:2 H:6"],
    ["butylmagnesium hydride", "CCCC[Mg][H]", "C:4 H:10 Mg:1"],
    ["ethylzinc hydride", "CC[Zn][H]", "C:2 H:6 Zn:1"],
    ["dibutylborane", "CCCCB([H])CCCC", "B:1 C:8 H:19"],
    ["triethylsilane", "CC[Si]([H])(CC)CC", "C:6 H:16 Si:1"],
    ["triethylgermane", "CC[Ge]([H])(CC)CC", "C:6 Ge:1 H:16"],
    ["tributylstannane", "CCCC[Sn]([H])(CCCC)CCCC", "C:12 H:28 Sn:1"],
    ["diphenylphosphine", "c1ccccc1P([H])c1ccccc1", "C:12 H:11 P:1"],
    ["the anion of a dialkoxyaluminium dihydride", "COCCO[Al-]([H])([H])OCCOC", "Al:1 C:6 H:16 O:4"],
  ];
  it("H drawn: its formula the same whichever way it is cleaned up", async () => {
    for (const [name, smiles, formula] of HYDRIDES) {
      const m = await drawn(smiles);
      expect(held(m), `${name}, drawn`).toBe(formula);
      for (const [way, options] of WAYS) expect(held((await cleaned(m, options)).model), `${name}, ${way}`).toBe(formula);
    }
  }, measured(3000));

  it("diisobutylaluminium hydride by name, alkyls drawn: AlHiBu on the other isobutyl; where the drawing's count gives the aluminium no H, none is written", async () => {
    const byName = { ...CLEAN_UP_DEFAULTS, labels: "byNameAlkylsDrawn" as const };
    expect(labels((await cleaned(await drawn("CC(C)C[Al]([H])CC(C)C"), byName)).model)).toEqual(["AlHiBu"]);
    const none = await drawn("CC(C)C[Al](Cl)CC(C)C");
    expect(held((await cleaned(none, byName)).model)).toBe(held(none));
  });
});

describe("an H with a mark of its own is in no label", () => {
  const LABELLED: [string, string, string][] = [
    ["Boc-N(D)-Me", "CC(C)(C)OC(=O)N([2H])C", "2H:1 C:6 H:12 N:1 O:2"],
    ["Boc-N(T)-Me", "CC(C)(C)OC(=O)N([3H])C", "3H:1 C:6 H:12 N:1 O:2"],
    ["Cbz-N(D)-Me", "O=C(OCc1ccccc1)N([2H])C", "2H:1 C:9 H:10 N:1 O:2"],
    ["Ms-N(D)-Bn", "CS(=O)(=O)N([2H])Cc1ccccc1", "2H:1 C:8 H:10 N:1 O:2 S:1"],
    ["Ts-ND2", "Cc1ccc(cc1)S(=O)(=O)N([2H])[2H]", "2H:2 C:7 H:7 N:1 O:2 S:1"],
    ["acetanilide-N-d", "CC(=O)N([2H])c1ccccc1", "2H:1 C:8 H:8 N:1 O:1"],
    ["triethylsilane-d", "CC[Si]([2H])(CC)CC", "2H:1 C:6 H:15 Si:1"],
    ["diphenylphosphine-d", "[2H]P(c1ccccc1)c1ccccc1", "2H:1 C:12 H:10 P:1"],
    ["diisobutylaluminium deuteride", "CC(C)C[Al]([2H])CC(C)C", "2H:1 Al:1 C:8 H:18"],
    ["anisole-d3, its OCD3", "[2H]C([2H])([2H])Oc1ccccc1", "2H:3 C:7 H:5 O:1"],
    ["Boc-NH-Me, its Boc's carbonyl 13C", "CC(C)(C)O[13C](=O)NC", "13C:1 C:5 H:13 N:1 O:2"],
    ["Boc-15NH-Me", "CC(C)(C)OC(=O)[15NH]C", "15N:1 C:6 H:13 O:2"],
  ];
  it("a deuterium or a tritium stays where a SMILES gives it, and through every Clean-up of the drawing", async () => {
    for (const [name, smiles, formula] of LABELLED) {
      const m = await placed(smiles);
      expect(held(m), `${name}, placed`).toBe(formula);
      for (const [way, options] of WAYS) expect(held((await cleaned(m, options)).model), `${name}, ${way}`).toBe(formula);
    }
    // (the Boc written, the N and its D drawn)
    expect(labels((await cleaned(await placed("CC(C)(C)OC(=O)N([2H])CCCC"))).model)).toEqual(["Boc"]);
  }, measured(3000));

  it("an H on a stereogenic P is its centre's still: methyl(phenyl)phosphine oxide and its deuteride, each a centre after as before", async () => {
    for (const smiles of ["C[P@H](=O)c1ccccc1", "C[P@@H](=O)c1ccccc1", "C[P@]([2H])(=O)c1ccccc1"]) {
      const m = await placed(smiles);
      const said = identityOfDrawn(m).text;
      expect(stereoOf(m).centres.size, smiles).toBe(1);
      for (const [way, options] of WAYS) {
        const after = (await cleaned(m, options)).model;
        expect(held(after), `${smiles}, ${way}`).toBe(held(m));
        expect(stereoOf(after).centres.size, `${smiles}, ${way}`).toBe(1);
        if (!labels(after).length) expect(identityOfDrawn(after).text, `${smiles}, ${way}`).toBe(said);
      }
    }
  });

  it("as a MOL block is placed, and laid out afresh as a molecule from 3D is", async () => {
    // Boc-N(D)-Me, its places nobody's: a row
    const [xs, els] = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], ["C", "C", "C", "C", "O", "C", "O", "N", "H", "C"]];
    const bonds = [[1, 2, 1], [2, 3, 1], [2, 4, 1], [2, 5, 1], [5, 6, 1], [6, 7, 2], [6, 8, 1], [8, 9, 1], [8, 10, 1]];
    const n = (v: number) => String(v).padStart(3);
    const block = [
      "",
      "  Meno",
      "",
      `${n(els.length)}${n(bonds.length)}  0  0  0  0  0  0  0  0999 V2000`,
      ...els.map((el, i) => `${(1.3 * xs[i]).toFixed(4).padStart(10)}${(i % 2 ? 0.75 : 0).toFixed(4).padStart(10)}${"0.0000".padStart(10)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
      ...bonds.map(([a, b, o]) => `${n(a)}${n(b)}${n(o)}  0`),
      "M  ISO  1   9   2",
      "M  END",
    ].join("\n");
    const m = await drawingOf(block, style);
    expect(held(m)).toBe("2H:1 C:6 H:12 N:1 O:2");
    expect(held(await laidOut(m, style, undefined, undefined, true))).toBe("2H:1 C:6 H:12 N:1 O:2");
  });

  it("by a conversation's clean_up, as by the key", async () => {
    const m = await drawn("CC(C)C[Al]([H])CC(C)C");
    const frame = { x0: -40, y0: -40, x1: 40, y1: 40 };
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const id = store.getState().addConversation(frame)!;
    store.getState().updateConversation(id, { frame, rights: { read: true, propose: true } });
    setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "change", args: { command: "clean_up", ids: [`structure:${Math.min(...m.atoms.map((a) => a.id))}`], options: { labels: "byNameAlkylsDrawn" } } }] }, { text: "Done." }]));
    await store.getState().sendToConversation(id, "Go.");
    expect(labels(doc.getState().model)).toEqual(["AlHiBu"]);
    expect(held(doc.getState().model)).toBe("Al:1 C:8 H:19");
  });
});

describe("what an atom or a bond has of its own is swallowed by no label", () => {
  // the cyclohexylmethyl amide N of a Boc, with an H drawn on the N and one on a methyl of the tert-butyl
  const SMILES = "CC(C)(C[H])OC(=O)N([H])CC1CCCCC1";
  const parts = async () => {
    const m = await drawn(SMILES);
    const near = (id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
    const el = (id: number) => m.atoms.find((a) => a.id === id)!.el;
    const n = m.atoms.find((a) => a.el === "N")!.id;
    const hOnN = near(n).find((id) => el(id) === "H")!;
    const hInside = m.atoms.find((a) => a.el === "H" && a.id !== hOnN)!.id;
    const carbonyl = near(n).find((id) => near(id).filter((x) => el(x) === "O").length === 2)!;
    const bond = (a: number, b: number) => m.bonds.find((x) => [x.a, x.b].includes(a) && [x.a, x.b].includes(b))!.id;
    return { m, n, hOnN, hInside, carbonyl, onN: bond(n, hOnN), inside: bond(near(hInside)[0], hInside), between: bond(n, carbonyl) };
  };
  const by = (labels: CleanUpOptions["labels"]) => ({ ...CLEAN_UP_DEFAULTS, labels });
  const THREE = [undefined, by("byName"), by("drawnOut")] as const;

  it("with nothing of its own on any, the whole of it is NHBoc, by the key and by name", async () => {
    const { m } = await parts();
    expect(labels((await cleaned(m)).model)).toEqual(["NHBoc"]);
    expect(labels((await cleaned(m, by("byName"))).model)).toEqual(["NHBoc"]);
  });

  it("an atom's: a mass, a map number, a radical, a valence set, an enhanced stereo group, an R group's number, a note of the reaction's, a file's group - on an H drawn, in the group or on its atom, on a heavy atom of the group, on the atom it hangs by", async () => {
    const { m, ...at } = await parts();
    const OWN: Partial<Atom>[] = [{ isotope: 2 }, { map: 3 }, { radical: "doublet" }, { valence: 5 }, { stereoGroup: { kind: "abs" } }, { rgroups: [1] }, { invRet: "invert" }, { exactChange: true }, { hCount: 1 }];
    for (const own of OWN)
      for (const place of ["hOnN", "hInside", "carbonyl", "n"] as const)
        for (const options of THREE) {
          const after = (await cleaned({ ...m, atoms: m.atoms.map((a) => (a.id === at[place] ? { ...a, ...own } : a)) }, options)).model;
          expect(after.atoms.find((a) => a.id === at[place]), `${JSON.stringify(own)} on ${place}, ${options?.labels ?? "the key"}`).toMatchObject(own);
        }
  }, measured(1500));

  it("a bond's: a query, a reacting centre - to an H drawn or between the group and the atom it hangs by", async () => {
    const { m, ...at } = await parts();
    const OWN: Partial<Bond>[] = [{ query: "any" }, { reactingCentre: 4 }];
    for (const own of OWN)
      for (const place of ["onN", "inside", "between"] as const)
        for (const options of THREE) {
          const after = (await cleaned({ ...m, bonds: m.bonds.map((b) => (b.id === at[place] ? { ...b, ...own } : b)) }, options)).model;
          expect(after.bonds.find((b) => b.id === at[place]), `${JSON.stringify(own)} ${place}, ${options?.labels ?? "the key"}`).toMatchObject(own);
        }
  });

  it("an H drawn that an arrow points to stays, and the arrow on it, beside the Boc", async () => {
    const { m, n, hOnN, onN } = await parts();
    const base = nextFree(m);
    const page: Model = { ...m, atoms: [...m.atoms, { id: base, x: 30, y: 30, r: 0.9, el: "O", charge: -1 }] };
    const arrows: Relation[] = [
      { id: 1, kind: "electrons", ends: [{ atom: base }, { atom: hOnN }] },
      { id: 2, kind: "electrons", ends: [{ bond: onN }, { atom: n }] },
    ];
    for (const options of THREE) {
      const after = await cleaned(page, options, arrows);
      expect(after.relations.map((r) => r.ends)).toEqual(arrows.map((r) => r.ends));
      expect(after.model.atoms.some((a) => a.id === hOnN)).toBe(true);
    }
    expect(labels((await cleaned(page, undefined, arrows)).model)).toEqual(["Boc"]);
  });

  it("a colour or a highlight an H or its bond has and its atom has not keeps it drawn; a structure all in one colour, highlighted or numbered whole, is NHBoc as any", async () => {
    const { m, hOnN, onN } = await parts();
    for (const look of [{ color: "#d81b60" }, { highlight: "#ffd54f" }]) {
      const onAtom = (await cleaned({ ...m, atoms: m.atoms.map((a) => (a.id === hOnN ? { ...a, ...look } : a)) })).model;
      expect(onAtom.atoms.find((a) => a.id === hOnN)).toMatchObject(look);
      const onBond = (await cleaned({ ...m, bonds: m.bonds.map((b) => (b.id === onN ? { ...b, ...look } : b)) })).model;
      expect(onBond.bonds.find((b) => b.id === onN)).toMatchObject(look);
      const whole = { atoms: m.atoms.map((a) => ({ ...a, ...look })), bonds: m.bonds.map((b) => ({ ...b, ...look })) };
      expect(labels((await cleaned(whole)).model)).toEqual(["NHBoc"]);
    }
    expect(labels((await cleaned({ ...m, atoms: m.atoms.map((a) => ({ ...a, numberShown: "order" as const })) })).model)).toEqual(["NHBoc"]);
  });

  it("placed from a SMILES: a mass, a map number and a charge at each of those places are there, and stay through the key", async () => {
    const CASES: [string, Partial<Atom>][] = [
      ["CC(C)(C)OC(=O)N([2H])CC1CCCCC1", { el: "H", isotope: 2 }],
      ["CC(C)(C[2H])OC(=O)NCC1CCCCC1", { el: "H", isotope: 2 }],
      ["CC(C)(C)O[13C](=O)NCC1CCCCC1", { el: "C", isotope: 13 }],
      ["CC(C)(C)OC(=O)[15NH]CC1CCCCC1", { el: "N", isotope: 15 }],
      ["CC(C)(C)OC(=O)N([H:7])CC1CCCCC1", { el: "H", map: 7 }],
      ["CC(C)(C[H:7])OC(=O)NCC1CCCCC1", { el: "H", map: 7 }],
      ["CC(C)(C)O[C:7](=O)NCC1CCCCC1", { el: "C", map: 7 }],
      ["CC(C)(C)OC(=O)[NH:7]CC1CCCCC1", { el: "N", map: 7 }],
      ["CC(C)(C)OC(=[OH+])NCC1CCCCC1", { el: "O", charge: 1 }],
      ["CC(C)(C)OC(=O)[NH2+]CC1CCCCC1", { el: "N", charge: 1 }],
    ];
    for (const [smiles, own] of CASES) {
      const m = await placed(smiles);
      expect(m.atoms.filter((a) => Object.entries(own).every(([k, v]) => a[k as keyof Atom] === v)), smiles).toHaveLength(1);
      for (const options of THREE) {
        const after = (await cleaned(m, options)).model;
        expect(after.atoms.filter((a) => Object.entries(own).every(([k, v]) => a[k as keyof Atom] === v)), `${smiles}, ${options?.labels ?? "the key"}`).toHaveLength(1);
        expect(held(after), smiles).toBe(held(m));
      }
    }
  }, measured(1500));
});
