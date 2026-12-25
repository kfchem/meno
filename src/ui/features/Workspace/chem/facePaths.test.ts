// Which face of a ring its metal is on, beyond the page's own Clean-up (faceKept.test.ts): in a file saved and opened, in a SMILES copied and
// read, from a molecule in 3D, and by a conversation's own commands.
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildEditorModelFromRXN, moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { writeMolfile, writeRxnfile, writeSdf } from "../../../../lib/chem/molWriter";
import { RING_FIELD, saysFront } from "../../../../lib/chem/frontEdgeSgroup";
import { styleOf } from "../../../../lib/chem/style";
import { setConnectionMaker } from "../conversation/connections";
import { scriptedModel } from "../conversation/scripted";
import { callTool } from "../conversation/tools";
import { scopeOf } from "../conversation/turn";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { forFlatReaders } from "./drawing";
import { drawnWritten, smilesToCopy } from "./drawnSmiles";
import { nextFree } from "./engineLayout";
import { facesDrawn } from "./facesDrawn";
import { structureFromSmiles, withoutStereoOpen } from "./fromSmiles";
import { formulaOf } from "./make3d";
import { CASES, CP, hands, inEachRing, josiphos, mirrored, pair, turned } from "./testdata/planarChiral";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const pageOf = (m: Model) => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
};
const cleaned = async (m: Model) => {
  const { store } = pageOf(m);
  await cleanUp(store);
  return store.getState().model;
};
const without = <T extends object, K extends keyof T>(o: T, ...keys: K[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k as K))) as Omit<T, K>;
const stars = (m: Model) => new Set(m.atoms.filter((a) => a.el === "*").map((a) => a.id));
/** `m` as a hand draws it: a line from the metal to each atom of a ring, no star; its depth kept or not. */
function byLines(m: Model, depth = true): Model {
  let next = nextFree(m);
  const star = stars(m);
  return {
    atoms: m.atoms.filter((a) => !star.has(a.id)).map((a) => (depth ? a : (without(a, "z") as typeof a))),
    bonds: m.bonds.flatMap((b) => (b.endpoints?.length ? b.endpoints.map((e) => ({ id: next++, a: star.has(b.a) ? b.b : b.a, b: e, order: 1 as const })) : [b])),
  };
}
/** `m` with its rings drawn flat: no depth, no edge in front. */
const flat = (m: Model): Model => ({ atoms: m.atoms.map((a) => without(a, "z") as typeof a), bonds: m.bonds.map((b) => (b.display ? (without(b, "display", "narrow") as typeof b) : b)) });
const written = (m: Model) => writeMolfile(forFlatReaders(m), { title: "x" });
const opened = (text: string) => moleculesToEditorModel(readMoleculesFromText(text, "mol")).model as Model;
/** Each hand told by the atoms' numbers from 1 in the order `ids` gives: a drawing's against that of its text read again. */
const handsBy = (m: Model, ids: readonly number[]) => {
  const now = new Map(ids.map((id, i) => [id, i + 1]));
  let next = 10_000;
  const at = (id: number) => now.get(id) ?? now.set(id, next++).get(id)!;
  return hands({
    atoms: m.atoms.map((a) => ({ ...a, id: at(a.id) })),
    bonds: m.bonds.map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.narrow == null ? {} : { narrow: at(b.narrow) }), ...(b.endpoints ? { endpoints: b.endpoints.map(at) } : {}) })),
  });
};

describe("a file keeps the face of a ring its metal is on", () => {
  for (const [name, smiles, unlike] of CASES)
    it(`saved, opened, cleaned up and saved again: ${name}`, async () => {
      const P = await placed(smiles);
      for (const m of [P, mirrored(P), turned(P, 90), turned(mirrored(P), 180)]) {
        const text = written(m);
        expect(text).toContain("V3000");
        const once = opened(text);
        expect(facesDrawn(once)).toHaveLength(unlike);
        const again = await cleaned(once);
        const twice = opened(written(again));
        expect([hands(once), hands(again), hands(twice)]).toEqual([hands(m), hands(m), hands(m)]);
        // (the word is the edge's, not a mark left on the atoms)
        expect(once.atoms.some((a) => a.sgroups)).toBe(false);
      }
    }, 120_000);

  it("both hands of a pair, Josiphos's four, a pair and a meso form, each another", async () => {
    const sets = [
      [pair("Fe", "@", "@@"), pair("Fe", "@@", "@")],
      ([["@", "@"], ["@", "@@"], ["@@", "@"], ["@@", "@@"]] as const).map(([c, p]) => josiphos(c, p)),
      ([["@", "@"], ["@", "@@"], ["@@", "@@"]] as const).map(([p, q]) => inEachRing(p, q)),
    ];
    for (const set of sets) {
      const drawn = await Promise.all(set.map(placed));
      const back = drawn.map((m) => hands(opened(written(m))));
      expect(back).toEqual(drawn.map(hands));
      expect(new Set(back).size).toBe(set.length);
    }
  }, 120_000);

  it("is drawn as it was: the same bonds bold and wedged, the like ring's of the same complex too", async () => {
    const P = await placed(pair("Fe"));
    const edge = (m: Model) => m.bonds.flatMap((b) => (b.display ? [`${[b.a, b.b].sort((p, q) => p - q)} ${b.display} ${b.narrow ?? ""}`] : [])).sort();
    expect(edge(P)).toHaveLength(6);
    expect(edge(opened(written(P)))).toEqual(edge(P));
  }, 60_000);

  it("in V2000, by lines to each atom; in an SD file and an RXN file; and by the depth alone, with no edge drawn", async () => {
    const P = await placed(pair("Fe"));
    for (const m of [P, mirrored(P)]) {
      const v2000 = written(byLines(m));
      expect(v2000).toContain("V2000");
      expect(hands(opened(v2000))).toBe(hands(m));
      expect(hands(moleculesToEditorModel(readMoleculesFromText(writeSdf(forFlatReaders(m)), "sdf")).model as Model)).toBe(hands(m));
      const step = buildEditorModelFromRXN(writeRxnfile({ reactants: [forFlatReaders(m)], products: [forFlatReaders(m)], reagents: [] })).model as Model;
      expect(facesDrawn(step).map((f) => f.sense)).toEqual([facesDrawn(m)[0].sense, facesDrawn(m)[0].sense]);
      const deep: Model = { ...m, bonds: flat(m).bonds };
      expect(hands(deep)).toBe(hands(m));
      expect(hands(opened(written(deep)))).toBe(hands(m));
    }
  }, 60_000);

  it("says nothing of a ring with like groups, nor of one drawn flat", async () => {
    for (const smiles of [`[CH]19[CH]3[CH]4[CH]5[CH]1[Fe]93451678${CP}`, `C[C]12[CH]3[CH]4[CH]5[C]1(C)[Fe]23451678${CP}`]) expect(written(await placed(smiles))).not.toContain(RING_FIELD);
    const m = flat(await placed(pair("Fe")));
    expect(written(m)).not.toContain(RING_FIELD);
    expect(facesDrawn(opened(written(m))).map((f) => f.sense)).toEqual([null]);
  }, 60_000);

  it("a word on atoms of no such ring is data, and goes once the ring's bonds say it", async () => {
    const P = await placed(pair("Fe"));
    // (another program took the iron's bonds away)
    const text = written(P).split("\n").filter((l) => !l.includes("ENDPTS")).join("\n").replace(/(COUNTS \d+) 15 /, "$1 13 ");
    const loose = opened(text);
    expect(loose.bonds.some((b) => b.display)).toBe(false);
    expect(loose.atoms.filter((a) => a.sgroups?.some(saysFront))).toHaveLength(4);
    // (the word on the front atoms of the mirror image's other edge: the ring is drawn, and written, as its bonds are)
    const back = new Set([3, 4]);
    const marked: Model = { ...P, atoms: P.atoms.map((a) => (back.has(a.id) ? { ...a, sgroups: [{ id: 900, type: "DAT", field: { name: RING_FIELD, data: ["front"] } }] } : a)) };
    expect(written(marked)).toBe(written(P));
  }, 60_000);
});

describe("a SMILES copied says the face of a ring its metal is on", () => {
  for (const [name, smiles] of CASES)
    it(`and is read as the same hand: ${name}`, async () => {
      const P = await placed(smiles);
      for (const m of [P, mirrored(P), byLines(mirrored(P))]) {
        const { smiles: text, left, order } = drawnWritten(m);
        expect(left).toBe(false);
        expect(smilesToCopy(m).left).toEqual([]);
        const read = await placed(text);
        expect(handsBy(read, read.atoms.filter((a) => a.el !== "*").map((a) => a.id))).toBe(handsBy(m, order));
        expect(drawnWritten(read).smiles).toBe(text);
      }
    }, 120_000);

  it("the text itself, worked out by hand; and as before for like groups and a ring drawn flat", async () => {
    // (every atom of the ring says the one face: from the CHO's carbon the other ring carbon, the iron and the next CH, against the clock)
    const hand = await placed(pair("Fe", "@", "@@"));
    expect(drawnWritten(hand).smiles).toBe("O=C[C@]12[C@@H]3[C@@H]4[C@@H]5[C@@]1(C)[Fe]23451234C5C1C2C3C54");
    expect(drawnWritten(mirrored(hand)).smiles).toBe("O=C[C@@]12[C@H]3[C@H]4[C@H]5[C@]1(C)[Fe]23451234C5C1C2C3C54");
    expect(drawnWritten(await placed(`[CH]19[CH]3[CH]4[CH]5[CH]1[Fe]93451678${CP}`)).smiles).toBe("[CH]1[CH][CH][CH][CH]1.[Fe](*)*.[CH]1[CH][CH][CH][CH]1");
    expect(drawnWritten(flat(hand))).toMatchObject({ smiles: "O=C[C]1[CH][CH][CH][C]1C.[Fe](*)*.[CH]1[CH][CH][CH][CH]1", left: false });
  }, 60_000);

  it("says so where it cannot: a ring drawn with its charge", async () => {
    const P = await placed(pair("Fe"));
    const ionic: Model = { ...P, atoms: P.atoms.map((a) => (a.id === 5 ? { ...a, charge: -1 } : a)) };
    const { smiles, left } = smilesToCopy(ionic);
    expect(smiles).not.toContain("@");
    expect([...left].sort((p, q) => p - q)).toEqual([3, 4, 5, 6, 7]);
  }, 60_000);

  it("is read with marks at a ring of like groups as before, and refused where they contradict each other", async () => {
    expect(facesDrawn(await placed(`C[C@]12[CH]3[CH]4[CH]5[C@]1(C)[Fe]23451678${CP}`))).toEqual([]);
    await expect(placed(pair("Fe", "@", "@"))).rejects.toThrow("the marks at its 3rd and 7th atoms put Fe on the two faces of one ring");
  }, 60_000);
});

describe("a molecule in 3D is drawn with its metal on the face it is on", () => {
  /** 2-methylferrocenecarbaldehyde in 3D without its hydrogens, its substituted ring over the iron, its atoms from C3 on against the clock seen from above (`way` 1) or with it; turned out of the axes. */
  const inSpace = (way: 1 | -1, lines: boolean) => {
    const at = (r: number, k: number, z: number) => [r * Math.cos((way * 2 * Math.PI * k) / 5), r * Math.sin((way * 2 * Math.PI * k) / 5), z];
    const places = [at(3.3, 0, 1.65), at(2.7, 0, 1.65), ...[0, 1, 2, 3, 4].map((k) => at(1.2, k, 1.65)), at(2.7, 4, 1.65), [0, 0, 0], ...[0, 1, 2, 3, 4].map((k) => at(1.2, k + 0.2, -1.65))];
    const [c, s] = [Math.cos(0.7), Math.sin(0.7)];
    const turn = ([x, y, z]: number[]) => ({ x: x * c - z * s, y: (y * c - (x * s + z * c) * s), z: y * s + (x * s + z * c) * c });
    const el = ["O", "C", "C", "C", "C", "C", "C", "C", "Fe", "C", "C", "C", "C", "C"];
    const rings = [[2, 3, 4, 5, 6], [9, 10, 11, 12, 13]];
    const round = rings.flatMap((r) => r.map((a, k) => ({ a1: a, a2: r[(k + 1) % 5], order: 1 })));
    const bonds = [{ a1: 0, a2: 1, order: 2 }, { a1: 1, a2: 2, order: 1 }, { a1: 6, a2: 7, order: 1 }, ...round, ...(lines ? rings.flat().map((a) => ({ a1: 8, a2: a, order: 1 })) : [])];
    return { id: 1, at: { x: 0, y: 0 }, atoms: places.map((p, i) => ({ el: el[i], charge: 0, ...turn(p) })), bonds, ...(lines ? {} : { centres: rings.map((atoms) => ({ metal: 8, atoms })) }), wholeWithoutH: true as const };
  };
  /** The plugin's answer: the heavy atoms in their order, flat as they are seen, with the bonds it was sent. */
  const plugin = (m: ReturnType<typeof inSpace>) => ({
    request: async () => ({
      molblock: writeMolfile({ atoms: m.atoms.map((a, i) => ({ id: i + 1, x: a.x, y: a.y, el: a.el })), bonds: m.bonds.map((b) => ({ a: b.a1 + 1, b: b.a2 + 1, order: b.order as 1 | 2 })) }),
      perceived: true,
    }),
  });

  for (const lines of [false, true])
    it(`bound to the ring's ${lines ? "atoms, each by a line" : "middle"}`, async () => {
      // (seen from the iron, under the ring, the order against the clock from above runs with it)
      for (const [way, hand] of [[1, "3-"], [-1, "3+"]] as const) {
        const m = inSpace(way, lines);
        const { model } = await formulaOf(plugin(m) as never, m as never, 0, style);
        expect(hands(model)).toBe(hand);
        expect(stars(model).size).toBe(2);
        expect(hands(await cleaned(model))).toBe(hand);
      }
    }, 60_000);
});

describe("a conversation keeps the face of a ring its metal is on", () => {
  afterEach(() => setConnectionMaker(() => null));
  const talk = (m: Model) => {
    const { doc, store } = pageOf(m);
    const frame = { x0: -90, y0: -90, x1: 90, y1: 90 };
    const id = store.getState().addConversation(frame)!;
    store.getState().updateConversation(id, { frame, rights: { read: true, propose: true } });
    const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
    return {
      model: () => doc.getState().model,
      read: () => (callTool(doc.getState(), scopeOf(conversation()), { tool: "read", args: { id: "structure:1" } }) as { ok: true; value: { smiles: string; mappedSmiles: string } }).value,
      call: async (tool: "put" | "change", args: Record<string, unknown>) => {
        setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool, args }] }, { text: "Done." }]));
        await store.getState().sendToConversation(id, "Go.");
        const said = conversation().said.flatMap((x) => (x.by === "tool" ? [x] : []));
        return said[said.length - 1];
      },
    };
  };

  it("cleaned up, turned over and turned by its commands, and read as the hand it is", async () => {
    const P = await placed(pair("Fe", "@", "@@"));
    for (const [m, hand, mark] of [[mirrored(P), "3+", "[C@@:3]"], [byLines(P), "3-", "[C@:3]"], [byLines(mirrored(P)), "3+", "[C@@:3]"]] as const) {
      const c = talk(m);
      expect(c.read().mappedSmiles).toContain(mark);
      for (const args of [{ command: "clean_up", ids: ["structure:1"] }, { command: "turn", id: "structure:1", over: "left to right" }, { command: "turn", id: "structure:1", over: "top to bottom" }, { command: "turn", id: "structure:1", angle: 90 }, { command: "clean_up", ids: ["structure:1"] }]) {
        expect((await c.call("change", args)).ok, JSON.stringify(args)).toBe(true);
        expect(hands(c.model())).toBe(hand);
      }
    }
  }, 60_000);

  it("put as a SMILES says it, refused where its marks contradict each other; and not rewritten in place", async () => {
    const c = talk({ atoms: [], bonds: [] });
    for (const [p, q] of [["@", "@@"], ["@@", "@"]]) expect((await c.call("put", { what: "structure", smiles: pair("Fe", p, q) })).ok).toBe(true);
    expect(hands(c.model()).split(" ").map((h) => h.slice(-1))).toEqual(["-", "+"]);
    const no = await c.call("put", { what: "structure", smiles: pair("Fe", "@", "@") });
    expect([no.ok, JSON.stringify(no.answer)]).toEqual([false, expect.stringContaining("put Fe on the two faces of one ring")]);
    const drawn = talk(byLines(await placed(pair("Fe")), false));
    const rewrite = await drawn.call("change", { command: "rewrite", id: "structure:1", smiles: drawn.read().mappedSmiles.replace("[O:1]=[CH:2]", "[OH:1][CH2:2]") });
    expect([rewrite.ok, JSON.stringify(rewrite.answer)]).toEqual([false, expect.stringContaining("A structure drawn in perspective is not rewritten in place")]);
  }, 60_000);
});
