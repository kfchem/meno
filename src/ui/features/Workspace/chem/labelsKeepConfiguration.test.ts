/**
 * A label takes away no E or Z, no axis and no centre that it does not say (docs/LAYOUT-2D.md, *What no label takes in*): the N of an
 * imine, a hydrazone or an azo compound stays drawn, with Boc or Ts as the label on it - whichever door the structure comes by, a SMILES,
 * a MOL block, a conversation, a step's result, the Clean-up key, every choice of *Labels* and Draw flat. And a label that is on such a
 * bond already, NBoc on a C=N, states no side, so none is written (docs/EDITOR-2D.md, *What a label does not say*). Known answers: E of
 * an aldimine R-N=CH-R' is trans, Z is cis, the groups across the double bond the only one at each end.
 */
import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import type { Contraction } from "../../../../lib/chem/contract";
import { elementOf } from "../../../../lib/chem/elements";
import { styleOf } from "../../../../lib/chem/style";
import { measured } from "../../../../testing/timeouts";
import { planStructure } from "../conversation/change";
import { setConnectionMaker } from "../conversation/connections";
import { scriptedModel } from "../conversation/scripted";
import { contractToAbbreviation, createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { sameAtomsHeld } from "./atomsHeld";
import { cleanUp, NOT_ITS_CONFIGURATION } from "./cleanUp";
import { DRAWN_FLAT } from "./cleanUpSaid";
import { drawnSmiles } from "./drawnSmiles";
import { stereoOf } from "./stereoOf";
import { nextFree } from "./pieces";
import { drawingOf, smilesMadeDrawn, structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { biarylWedged } from "./testdata/axesDrawn";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));
// (the groups a Clean-up writes, put wrong here to see what is made of them: none, unless a test sets it)
const wrong = vi.hoisted(() => ({ labels: null as Contraction[] | null, layouts: 0 }));
vi.mock("../../../../lib/chem/contract", async (own) => {
  const real = await own<typeof import("../../../../lib/chem/contract")>();
  return { ...real, labelTrials: (...asked: Parameters<typeof real.labelTrials>) => (wrong.labels ? [wrong.labels][Symbol.iterator]() : real.labelTrials(...asked)) };
});
// (and a layout that puts the group on an imine's N on the bond's other side: as many of them as a test asks for)
vi.mock("./engineLayout", async (own) => {
  const real = await own<typeof import("./engineLayout")>();
  return {
    ...real,
    relayingFrom: function* (...asked: Parameters<typeof real.relayingFrom>): ReturnType<typeof real.relayingFrom> {
      const change = yield* real.relayingFrom(...asked);
      if (!wrong.layouts) return change;
      wrong.layouts--;
      const part = asked[1];
      const double = part.bonds.find((b) => b.order === 2 && [b.a, b.b].some((id) => part.atoms.find((a) => a.id === id)!.el === "N"))!;
      const n = part.atoms.find((a) => a.el === "N" && (a.id === double.a || a.id === double.b))!.id;
      const c = double.a === n ? double.b : double.a;
      const hung = new Set<number>([n]);
      for (const id of hung) for (const b of part.bonds) if (b !== double && (b.a === id || b.b === id)) hung.add(b.a === id ? b.b : b.a);
      const at = (id: number) => change.atoms.find((a) => a.id === id)!;
      const [p, l] = [at(c), Math.hypot(at(n).x - at(c).x, at(n).y - at(c).y)];
      const [ux, uy] = [(at(n).x - p.x) / l, (at(n).y - p.y) / l];
      const over = (a: { x: number; y: number }) => {
        const along = (a.x - p.x) * ux + (a.y - p.y) * uy;
        return { x: 2 * (p.x + along * ux) - a.x, y: 2 * (p.y + along * uy) - a.y };
      };
      return { ...change, atoms: change.atoms.map((a) => (hung.has(a.id) ? { ...a, ...over(a) } : a)) };
    },
  };
});
afterEach(() => {
  wrong.labels = null;
  wrong.layouts = 0;
  setConnectionMaker(() => null);
});

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
/** The labels on `m` - Ts, named as an element is, by the group its atom holds. */
const labels = (m: Model) => m.atoms.filter((a) => a.el !== "*" && (a.abbrev || !elementOf(a.el))).map((a) => a.el).sort();
/** The side of each double bond of `m` that shows one, its labels as the groups they stand for. */
const sides = (m: Model) => [...stereoOf(labelsDrawnOut(m)).doubles.values()].map((d) => (d.cis ? "cis" : "trans"));
/** The structure `m` shows, configuration and all, as one text. */
const structure = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;

/** The ways a structure on the page is cleaned up whole: the key, each choice of *Labels*, and Draw flat. */
const by = (l: CleanUpOptions["labels"]) => ({ ...CLEAN_UP_DEFAULTS, labels: l });
const WAYS: [string, CleanUpOptions | undefined][] = [["the key", undefined], ...(["auto", "byName", "byNameAlkylsDrawn", "drawnOut", "kept"] as const).map((l): [string, CleanUpOptions] => [l, by(l)]), ["Draw flat", DRAWN_FLAT]];

function pageOf(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}
/** `m` after one Clean-up. */
async function cleaned(m: Model, options?: CleanUpOptions): Promise<Model> {
  const { store } = pageOf(m);
  await cleanUp(store, null, options);
  return store.getState().model;
}
/** Every way of cleaning `m` up shows the structure it shows. */
async function heldEveryWay(m: Model, name: string): Promise<void> {
  const was = structure(m);
  for (const [way, options] of WAYS) {
    const after = await cleaned(m, options);
    expect(structure(after), `${name}, ${way}: ${labels(after).join()}`).toBe(was);
    expect(sameAtomsHeld(m, after), `${name}, ${way}`).toBe(true);
  }
}

/** What an imine's N bears, as a SMILES that ends in the atom on the N. */
const ON_N: Record<string, string> = {
  Boc: "CC(C)(C)OC(=O)", Cbz: "O=C(OCc1ccccc1)", Ts: "Cc1ccc(cc1)S(=O)(=O)", Ms: "CS(=O)(=O)", Ns: "O=[N+]([O-])c1ccc(cc1)S(=O)(=O)", Tf: "FC(F)(F)S(=O)(=O)",
  Bz: "O=C(c1ccccc1)", PMP: "COc1ccc(cc1)", Bn: "c1ccccc1C", CO2Me: "COC(=O)", "P(O)Ph2": "O=P(c1ccccc1)(c1ccccc1)", "S(O)tBu": "CC(C)(C)S(=O)",
};
const ON_C: Record<string, string> = { Ph: "c1ccccc1", Et: "CC", CO2Et: "C(=O)OCC", "2-pyridyl": "c1ccccn1", vinyl: "C=C" };
/** R-N=CH-R', E or Z. */
const aldimine = (r: string, c: string, side: "E" | "Z") => `${ON_N[r]}/N=C${side === "E" ? "/" : "\\"}${ON_C[c]}`;

describe("an imine's E or Z", () => {
  it("is what its SMILES says once placed: twelve groups on the N, five on the C, E and Z", async () => {
    for (const r of Object.keys(ON_N))
      for (const c of Object.keys(ON_C))
        for (const side of ["E", "Z"] as const) expect(sides(await placed(aldimine(r, c, side))), `(${side})-${r}-N=CH-${c}`).toEqual([side === "E" ? "trans" : "cis"]);
  }, measured(9000));

  it("stays through the key, every choice of Labels and Draw flat, the N drawn and its group the label", async () => {
    for (const r of Object.keys(ON_N))
      for (const side of ["E", "Z"] as const) {
        const m = await placed(aldimine(r, "Ph", side));
        for (const [way, options] of WAYS) {
          const after = await cleaned(m, options);
          expect(sides(after), `(${side})-${r}-N=CHPh, ${way}: ${labels(after).join()}`).toEqual([side === "E" ? "trans" : "cis"]);
          expect(after.atoms.filter((a) => a.el === "N" && m.bonds.some((b) => b.order === 2 && (b.a === a.id || b.b === a.id))).length, `${r}, ${way}`).toBeGreaterThan(0);
        }
      }
    // (the label is the group's, on the N)
    for (const [r, label] of [["Boc", "Boc"], ["Cbz", "Cbz"], ["Ts", "Ts"], ["Ms", "Ms"], ["Tf", "Tf"]]) expect(labels(await cleaned(await placed(aldimine(r, "Et", "E")), by("byNameAlkylsDrawn"))), r).toContain(label);
  }, measured(12000));

  it("is the one a MOL block draws, by the key and by name", async () => {
    // N-mesyl benzaldimine, its S trans to the phenyl across the C=N, and cis
    const n = (v: number) => String(v).padStart(3);
    const block = (z: boolean) => {
      const at: [number, number, string][] = [[0, 0, "N"], [1.3, 0, "C"], [-0.65, -1.13, "S"], [1.95, z ? -1.13 : 1.13, "C"], [-2, -1.13, "C"], [-0.65, -2.6, "O"], [0.3, -2.1, "O"]];
      const bonds = [[1, 2, 2], [1, 3, 1], [2, 4, 1], [3, 5, 1], [3, 6, 2], [3, 7, 2]];
      return ["", "  Meno", "", `${n(at.length)}${n(bonds.length)}  0  0  0  0  0  0  0  0999 V2000`, ...at.map(([x, y, el]) => `${x.toFixed(4).padStart(10)}${y.toFixed(4).padStart(10)}${"0.0000".padStart(10)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`), ...bonds.map(([a, b, o]) => `${n(a)}${n(b)}${n(o)}  0`), "M  END"].join("\n");
    };
    for (const z of [false, true]) {
      const m = await drawingOf(block(z), style);
      expect(sides(m)).toEqual([z ? "cis" : "trans"]);
      for (const [way, options] of WAYS) expect(sides(await cleaned(m, options)), way).toEqual([z ? "cis" : "trans"]);
    }
  });

  it("is what a conversation puts down, what a step's made SMILES is drawn as, and what a conversation's clean_up leaves", async () => {
    const ROOMY = { frame: { x0: -500, y0: -500, x1: 500, y1: 500 } } as Parameters<typeof planStructure>[1];
    for (const r of ["Boc", "Ms", "PMP"])
      for (const side of ["E", "Z"] as const) {
        const [smiles, is] = [aldimine(r, "Ph", side), side === "E" ? "trans" : "cis"];
        const put = await planStructure(emptyWorkspaceDocument(), ROOMY, smiles);
        expect(put.ok && sides(put.plan), smiles).toEqual([is]);
        const made = withoutStereoOpen(await smilesMadeDrawn(smiles, style)) as Model;
        expect(sides(made), smiles).toEqual([is]);
        const { doc, store } = pageOf(made);
        const frame = { x0: -40, y0: -40, x1: 40, y1: 40 };
        const id = store.getState().addConversation(frame)!;
        store.getState().updateConversation(id, { frame, rights: { read: true, propose: true } });
        setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "change", args: { command: "clean_up", ids: [`structure:${Math.min(...made.atoms.map((a) => a.id))}`], options: { labels: "byName" } } }] }, { text: "Done." }]));
        await store.getState().sendToConversation(id, "Go.");
        expect(sides(doc.getState().model), smiles).toEqual([is]);
      }
  }, measured(3000));
});

describe("no label takes in what says a configuration", () => {
  const SAID: [string, string][] = [
    ["(E)-azobenzene", "c1ccccc1/N=N/c1ccccc1"],
    ["(Z)-azobenzene", "c1ccccc1/N=N\\c1ccccc1"],
    ["(E)-methylphenyldiazene", "C/N=N/c1ccccc1"],
    ["(E)-TsN=NPh", "Cc1ccc(cc1)S(=O)(=O)/N=N/c1ccccc1"],
    ["(E)-di-tert-butyl azodicarboxylate", "CC(C)(C)OC(=O)/N=N/C(=O)OC(C)(C)C"],
    ["(Z)-di-tert-butyl azodicarboxylate", "CC(C)(C)OC(=O)/N=N\\C(=O)OC(C)(C)C"],
    ["(E)-N-phenyl imine of acetaldehyde", "C/C=N/c1ccccc1"],
    ["(Z)-N-phenyl imine of acetaldehyde", "C/C=N\\c1ccccc1"],
    ["(E)-N-methylbenzaldimine", "C/N=C/c1ccccc1"],
    ["a tosylhydrazone, E", "C/C=N/NS(=O)(=O)c1ccc(C)cc1"],
    ["a tosylhydrazone, Z", "C/C=N\\NS(=O)(=O)c1ccc(C)cc1"],
    ["an oxime benzyl ether, E", "C/C=N/OCc1ccccc1"],
    ["an oxime benzyl ether, Z", "C/C=N\\OCc1ccccc1"],
    ["a nitrone, Z", "C/[N+]([O-])=C/c1ccccc1"],
    ["a nitrone, E", "C/[N+]([O-])=C\\c1ccccc1"],
    ["two N-Boc imines in a chain, E and E", "CC(C)(C)OC(=O)/N=C/CC/C=N/C(=O)OC(C)(C)C"],
    ["two N-Boc imines in a chain, E and Z", "CC(C)(C)OC(=O)/N=C/CC/C=N\\C(=O)OC(C)(C)C"],
    ["two N-Ts imines in a chain, Z and E", "Cc1ccc(cc1)S(=O)(=O)/N=C\\CC/C=N/S(=O)(=O)c1ccc(C)cc1"],
    ["an N-Boc ketimine, E", "CC(C)(C)OC(=O)/N=C(/C)c1ccccc1"],
    ["an N-Boc ketimine, Z", "CC(C)(C)OC(=O)/N=C(\\C)c1ccccc1"],
    ["an N-aryl amidine", "C/C(=N/c1ccccc1)N(C)C"],
    ["an N-aryl amidine, the other", "C/C(=N\\c1ccccc1)N(C)C"],
    ["an N-Boc guanidine", "CC(C)(C)OC(=O)/N=C(/NC)N1CCCC1"],
    ["an N-Boc guanidine, the other", "CC(C)(C)OC(=O)/N=C(\\NC)N1CCCC1"],
    ["a sulfonyl enamide, E", "Cc1ccc(cc1)S(=O)(=O)N(C)/C=C/c1ccccc1"],
    ["a sulfonyl enamide, Z", "Cc1ccc(cc1)S(=O)(=O)N(C)/C=C\\c1ccccc1"],
    ["a Boc enamide, E", "CC(C)(C)OC(=O)N/C=C/CC"],
    ["a Boc enamide, Z", "CC(C)(C)OC(=O)N/C=C\\CC"],
    ["ethyl cinnamate, E", "CCOC(=O)/C=C/c1ccccc1"],
    ["ethyl cinnamate, Z", "CCOC(=O)/C=C\\c1ccccc1"],
    ["(E)-stilbene", "c1ccccc1/C=C/c1ccccc1"],
    ["(E)-1-propenylbenzene", "C/C=C/c1ccccc1"],
    ["a styryl and a cinnamyl group", "OCCc1ccc(cc1)/C=C/c1ccccc1"],
    ["a crotyl ether, Z", "C/C=C\\COCc1ccccc1"],
    ["a sulfinyl imine, one hand", "C[S@@](=O)/N=C/c1ccccc1"],
    ["a sulfinyl imine, the other", "C[S@](=O)/N=C/c1ccccc1"],
    ["a sulfoximine", "C[S@](=O)(=NC(=O)OC(C)(C)C)c1ccccc1"],
    ["the other sulfoximine", "C[S@@](=O)(=NC(=O)OC(C)(C)C)c1ccccc1"],
    ["Boc-L-alanine methyl ester", "COC(=O)[C@H](C)NC(=O)OC(C)(C)C"],
  ];
  it("each of these is itself, placed and cleaned up every way: imines, hydrazones, oxime ethers, a nitrone, azo compounds, amidines, guanidines, enamides, alkenes, sulfur centres", async () => {
    for (const [name, smiles] of SAID) {
      const m = await placed(smiles);
      // (as the text says it, by the side of each double bond it writes)
      const marks = [...smiles.replace(/\[[^\]]*\]/g, "N").matchAll(/[/\\](?:N|C)(?:\([^)]*\))*=(?:N|C)/g)].length;
      expect(sides(m).length, `${name}, placed`).toBeGreaterThanOrEqual(Math.min(marks, 1));
      await heldEveryWay(m, name);
    }
    // (E and Z are two structures: the text compared tells them apart)
    for (const [e, z] of [["C/C=N/OCc1ccccc1", "C/C=N\\OCc1ccccc1"], ["c1ccccc1/N=N/c1ccccc1", "c1ccccc1/N=N\\c1ccccc1"]]) expect(structure(await placed(e))).not.toBe(structure(await placed(z)));
  }, measured(20000));

  it("an allene and a biaryl, an end of whose axis a label would take, keep their axis", async () => {
    const AXES: [string, string][] = [
      ["(an allene) 1-phenylbuta-1,2-diene", "CC=[C@]=Cc1ccccc1"],
      ["its mirror image", "CC=[C@@]=Cc1ccccc1"],
      ["ethyl penta-2,3-dienoate", "CC=[C@]=CC(=O)OCC"],
      ["its mirror image", "CC=[C@@]=CC(=O)OCC"],
    ];
    for (const [name, smiles] of AXES) {
      const m = await placed(smiles);
      expect(stereoOf(m).axes.size, name).toBe(1);
      for (const [way, options] of WAYS) {
        const after = await cleaned(m, options);
        expect(stereoOf(labelsDrawnOut(after)).axes, `${name}, ${way}`).toEqual(stereoOf(m).axes);
      }
    }
    // (6,6'-dichloro-2,2'-dimethylbiphenyl, wedged and hashed; and its far ring in a label put on it)
    for (const [wedge, sense] of [[1, -1], [6, 1]] as const) {
      const m = (await drawingOf(biarylWedged(wedge), style)) as Model;
      const axis = new Map([["1,7", sense]]);
      expect(stereoOf(m).axes).toEqual(axis);
      for (const [way, options] of WAYS) expect(stereoOf(labelsDrawnOut(await cleaned(m, options))).axes, `biaryl ${wedge}, ${way}`).toEqual(axis);
      wrong.labels = [{ atoms: [6, 7, 8, 9, 10, 11, 14, 15], at: 6, label: "Ar" }];
      const after = await cleaned(m);
      expect([labels(after), stereoOf(after).axes], `biaryl ${wedge}, Ar`).toEqual([[], axis]);
      wrong.labels = null;
    }
  }, measured(2000));

  it("open, it stays open: no side drawn of a C=N whose text gives none, marked or straight, and none after any Clean-up", async () => {
    const wavy = (m: Model) => m.bonds.filter((b) => b.order === 2 && b.stereo === "either").length;
    for (const [smiles, marked, label] of [["CC(C)(C)OC(=O)N=Cc1ccccc1", 0, "Boc"], ["C[N+]([O-])=Cc1ccccc1", 1, ""], ["CC(C)(C)OC(=O)N=C(C)c1ccccc1", 1, "Boc"]] as const) {
      const m = await placed(smiles);
      expect([wavy(m), sides(m)], smiles).toEqual([marked, []]);
      for (const [way, options] of WAYS) {
        const after = await cleaned(m, options);
        expect([wavy(after), sides(after)], `${smiles}, ${way}`).toEqual([marked, []]);
        expect(labels(after).filter((l) => l.startsWith("N")), `${smiles}, ${way}`).toEqual([]);
      }
      if (label) expect(labels(await cleaned(m, by("byName"))), smiles).toContain(label);
    }
  }, measured(1500));

  it("where there is no E and no Z, two groups alike on the C, the N is in the label as before", async () => {
    for (const [smiles, label] of [["CC(C)=NS(=O)(=O)C", "NMs"], ["CC(C)(C)OC(=O)N=C(c1ccccc1)c1ccccc1", "NBoc"]]) {
      const after = await cleaned(await placed(smiles), by("byName"));
      expect(labels(after).some((l) => l === label), `${smiles}: ${labels(after).join()}`).toBe(true);
    }
  });
});

describe("a label that would say less than its group", () => {
  // (E)-N-mesyl benzaldimine with a methoxycarbonyl on the ring
  const SMILES = "COC(=O)c1ccc(cc1)/C=N/S(C)(=O)=O";
  const find = (m: Model) => {
    const near = (id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
    const el = (id: number) => m.atoms.find((a) => a.id === id)!.el;
    const s = m.atoms.find((a) => a.el === "S")!.id;
    const n = near(s).find((id) => el(id) === "N")!;
    const c = near(n).find((id) => id !== s)!;
    const ester = m.atoms.find((a) => a.el === "C" && near(a.id).filter((x) => el(x) === "O").length === 2)!.id;
    const os = near(ester).filter((id) => el(id) === "O");
    const me = os.flatMap(near).find((id) => id !== ester)!;
    const at = (id: number) => m.atoms.findIndex((a) => a.id === id);
    return { mesyl: [s, ...near(s).filter((id) => id !== n)].map(at), n: at(n), c: at(c), ester: [ester, ...os, me].map(at) };
  };

  it("is not written, whatever picked it, and its group stays drawn; the other labels are written", async () => {
    const m = await placed(SMILES);
    const at = find(m);
    const ester: Contraction = { atoms: at.ester, at: at.ester[0], label: "CO2Me" };
    const CASES: [string, Contraction, string[]][] = [
      ["the C=N's N in it", { atoms: [at.n, ...at.mesyl], at: at.n, label: "NMs" }, ["CO2Me"]],
      ["another group's name on it", { atoms: at.mesyl, at: at.mesyl[0], label: "Ts" }, ["CO2Me"]],
      ["the right name on it", { atoms: at.mesyl, at: at.mesyl[0], label: "Ms" }, ["CO2Me", "Ms"]],
    ];
    for (const [name, label, written] of CASES) {
      wrong.labels = [ester, label];
      const after = await cleaned(m);
      expect(labels(after), name).toEqual(written);
      expect([sides(after), structure(after)], name).toEqual([["trans"], structure(m)]);
    }
  });
});

describe("the drawing made is compared with the structure before its labels", () => {
  it("one that shows the other isomer is laid out again with no group written, and where that shows it too, refused, the structure as it was", async () => {
    const m = await placed("CC(C)(C)OC(=O)/N=C/CC");
    // (by name, Boc on the N; one wrong layout: the second, with none written, is taken)
    expect(labels(await cleaned(m, by("byName")))).toContain("Boc");
    wrong.layouts = 1;
    const again = await cleaned(m, by("byName"));
    expect([labels(again), sides(again), wrong.layouts]).toEqual([[], ["trans"], 0]);
    wrong.layouts = 100;
    const { doc, store } = pageOf(m);
    await expect(cleanUp(store, null, by("byName"))).rejects.toThrow(NOT_ITS_CONFIGURATION);
    expect(doc.getState().model).toBe(m);
  });
});

describe("a label on a C=N already: nobody has stated a side", () => {
  const atom = (id: number, x: number, y: number, el = "C", more: Partial<Atom> = {}): Atom => ({ id, x, y, r: 0.9, el, ...more });
  const bond = (id: number, a: number, b: number, order: Bond["order"] = 1): Bond => ({ id, a, b, order, stereo: "none" });
  /** An aldimine of propanal with the label `label` at its N's place. */
  const byHand = (label: string): Model => ({ atoms: [atom(1, 0, 0), atom(2, 1.3, 0.75), atom(3, 2.6, 0), atom(4, 3.9, 0.75, label)], bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4, 2)] });

  it("Copy as SMILES writes none: NBoc, NTs, NPh, NMe, NOBn, NNHTs", () => {
    for (const label of ["NBoc", "NTs", "NPh", "NMe", "NOBn", "NNHTs"]) {
      const written = drawnSmiles(byHand(label));
      expect(written, label).toMatch(/=N|N=/);
      expect(written, label).not.toMatch(/[/\\]/);
      expect(sides(byHand(label)), label).toEqual([]);
    }
    // (two groups drawn on one N=C, a label at each end the same)
    expect(drawnSmiles({ atoms: [atom(1, 0, 0, "NBoc"), atom(2, 1.3, 0.75, "CHPh")], bonds: [bond(11, 1, 2, 2)] })).not.toMatch(/[/\\]/);
  });

  it("Expand abbreviation draws the bond open; Clean-up leaves the label, and drawn out by it the bond is open", async () => {
    const m = byHand("NBoc");
    const out = expandAbbreviation({ ...emptyWorkspaceDocument(), model: m, nextId: 100 }, 4).model;
    expect(out.bonds.find((b) => b.id === 13)!.stereo).toBe("either");
    expect(sides(out)).toEqual([]);
    const kept = await cleaned(m);
    expect([labels(kept), kept.bonds.find((b) => b.id === 13)!.stereo]).toEqual([["NBoc"], "none"]);
    const drawnOut = await cleaned(m, by("drawnOut"));
    expect([labels(drawnOut), drawnOut.bonds.find((b) => b.id === 13)!.stereo, sides(drawnOut)]).toEqual([[], "either", []]);
  });

  it("a group its label holds as it was drawn keeps its side, contracted by hand and drawn out by Expand or a Clean-up: then its N is drawn", async () => {
    // (`abbrev`: the mesyl, or the Boc, and the N, by the label NXx, which Meno has no group for)
    for (const r of ["Ms", "Boc"])
      for (const side of ["E", "Z"] as const) {
        const [m, is] = [await placed(aldimine(r, "Et", side)), side === "E" ? "trans" : "cis"];
        const n = m.atoms.findIndex((a) => a.el === "N") + 1;
        const doc = contractToAbbreviation({ ...emptyWorkspaceDocument(), model: m, nextId: 100 }, new Set(m.atoms.slice(0, n).map((a) => a.id)), "NXx");
        expect([labels(doc.model), sides(doc.model)], `(${side}) ${r}`).toEqual([["NXx"], [is]]);
        expect(sides(expandAbbreviation(doc, doc.model.atoms.find((a) => a.el === "NXx")!.id).model), `(${side}) ${r}`).toEqual([is]);
        for (const l of ["auto", "byName", "drawnOut"] as const) {
          const after = await cleaned(doc.model, by(l));
          expect([sides(after), after.atoms.filter((a) => a.el === "N").length], `(${side}) ${r}, ${l}`).toEqual([[is], 1]);
        }
      }
  });
});
