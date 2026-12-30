// Which face of a ring its metal is on, beyond the page's own Clean-up (faceKept.test.ts): in a file saved and opened, in a SMILES copied and
// read, from a molecule in 3D, and by a conversation's own commands.
import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildEditorModelFromRXN, moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { writeMolfile, writeRxnfile, writeSdf } from "../../../../lib/chem/molWriter";
import { RING_FIELD, saysFront } from "../../../../lib/chem/frontEdgeSgroup";
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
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
import { nextFree } from "./pieces";
import { facesDrawn } from "./facesDrawn";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { formulaOf } from "./make3d";
import { GROUPS, inSpace, plugin, type Ring } from "./testdata/complexIn3d";
import { CASES, CP, hands, inEachRing, josiphos, mirrored, pair, turned } from "./testdata/planarChiral";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

// (where a test says so: Meno's own drawing of a molecule in 3D refused, the formula then the plugin's answer laid out; or that drawing made
//  without the faces it is given)
const own = vi.hoisted(() => ({ refused: false, faceless: false }));
vi.mock("./fromSmiles", async (actual) => {
  const all = await actual<typeof import("./fromSmiles")>();
  return { ...all, unplacedLaidOut: ({ faces, ...of }: Parameters<typeof all.unplacedLaidOut>[0], ...given: [DrawingStyle?]) => (own.refused ? Promise.reject(new Error("refused")) : all.unplacedLaidOut({ ...of, ...(own.faceless ? {} : { faces }) }, ...given)) };
});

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
/** A V3000 text with each entry on one line, however long. */
const inOneLine = (text: string) => text.replace(/-\nM {2}V30 /g, "");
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

  describe("and the edge of a ring fused to it", () => {
    const edge = (m: Model) => m.bonds.flatMap((b) => (b.display ? [`${[b.a, b.b].sort((p, q) => p - q)} ${b.order} ${b.display} ${b.narrow ?? ""}`] : [])).sort();
    const over = (m: Model, axis: "vertical" | "horizontal" = "vertical") => {
      const { store } = pageOf(m);
      store.getState().turnOver(new Set(m.atoms.map((a) => a.id)), axis);
      return store.getState().model;
    };
    const indenyl = (six: string) => `C[C]12[CH]3[CH]4[C]5(${six}9)[C]19[Fe]23451678${CP}`;
    const naphthalene = `[C]%11%12(C)[CH]%13[CH]%14[CH]%15[C]%16(C=CC=C9)[C]%11%179.[Cr]%12%13%14%15%16%17([C-]#[O+])([C-]#[O+])[C-]#[O+]`;
    const sgroups = (text: string) => inOneLine(text).split("\n").filter((l) => l.includes(RING_FIELD));
    const besides = (text: string) => inOneLine(text).split("\n").filter((l) => l.includes("front beside")).length;

    it("comes back as drawn, in V3000 and V2000, an SD and an RXN file: an indenyl, its saturated kin, a naphthalene", async () => {
      // (the five-membered ring's edge by hand: the methyl's carbon 2 behind, the ring's fusion atoms 5 and 10 in front once turned over, and the four carbons 6 to 9 with them)
      const six = ["5,10 1 bold ", "5,6 1 bold ", "6,7 2 bold ", "7,8 1 bold ", "8,9 2 bold ", "9,10 1 bold "];
      const P = over(await placed(indenyl("C=CC=C")));
      expect(edge(P)).toEqual(expect.arrayContaining(six));
      for (const m of [P, mirrored(P), over(await placed(indenyl("CCCC")), "horizontal"), over(await placed(naphthalene))]) {
        expect(edge(m).filter((e) => e.includes("bold")).length).toBeGreaterThanOrEqual(6);
        const text = written(m);
        expect(besides(text)).toBe(1);
        for (const back of [opened(text), moleculesToEditorModel(readMoleculesFromText(writeSdf(forFlatReaders(m)), "sdf")).model as Model]) {
          expect(edge(back)).toEqual(edge(m));
          expect(hands(back)).toBe(hands(m));
          expect(back.atoms.some((a) => a.sgroups)).toBe(false);
          expect(sgroups(written(back))).toEqual(sgroups(text));
        }
        const step = buildEditorModelFromRXN(writeRxnfile({ reactants: [forFlatReaders(m)], products: [forFlatReaders(m)], reagents: [] })).model as Model;
        expect(edge(step)).toHaveLength(2 * edge(m).length);
        const lined = byLines(m);
        const v2000 = written(lined);
        expect(v2000).toContain("V2000");
        expect(edge(opened(v2000))).toHaveLength(edge(lined).length);
        expect(hands(opened(v2000))).toBe(hands(m));
      }
    }, 120_000);

    it("is written only where one is drawn, and an older file, with none said, reads as before", async () => {
      const P = await placed(indenyl("C=CC=C"));
      expect(besides(written(P))).toBe(0);
      const m = over(P);
      const older = inOneLine(written(m)).split("\n").filter((l) => !l.includes("front beside")).join("\n").replace(/(COUNTS \d+ \d+) 3 /, "$1 2 ");
      expect(edge(opened(older))).toEqual(edge(m).filter((e) => !/\b[6-9]\b.*(bold|wedge)/.test(e)));
      expect(hands(opened(older))).toBe(hands(m));
    }, 60_000);

    it("goes with the ring's own where another program put the drawing's mirror image in its place, and is data on atoms of no such ring", async () => {
      const text = inOneLine(written(over(await placed(indenyl("C=CC=C")))));
      // (each x turned to its other sign: the front no longer shows the face written)
      const flipped = text.replace(/^(M {2}V30 \d+ (?:C|Fe|\*) )(-?)([\d.]+)/gm, (_, head: string, sign: string, x: string) => `${head}${sign ? "" : "-"}${x}`);
      const back = opened(flipped);
      expect(edge(back).filter((e) => /\b[5-9]\b|\b10\b/.test(e))).toEqual([]);
      expect(back.atoms.some((a) => a.sgroups)).toBe(false);
      const off = opened(text.replace(/ATOMS=\(6 [\d ]+\)( FIELDNAME=MENO_RING FIELDDATA="front beside")/, "ATOMS=(2 1 2)$1"));
      expect(off.atoms.filter((a) => a.sgroups).map((a) => a.id)).toEqual([1, 2]);
      expect(edge(off).filter((e) => /\b[6-9]\b.*(bold|wedge)/.test(e))).toEqual([]);
      // (the word kept on atoms whose ring is on a metal now: the bonds, plain, say what is drawn)
      const P = await placed(indenyl("C=CC=C"));
      const marked: Model = { ...P, atoms: P.atoms.map((a) => ([6, 7].includes(a.id) ? { ...a, sgroups: [{ id: 900, type: "DAT", field: { name: RING_FIELD, data: ["front beside"] } }] } : a)) };
      expect(written(marked)).toBe(written(P));
    }, 60_000);

    it("a wedge on the fused ring that states a centre stays, beside the edge", async () => {
      const m = over(await placed(`C[C@H]9CCC[C]12[CH]3[CH]4[CH]5[C]19[Fe]23451678${CP}`));
      const [centre, next] = [m.atoms[1].id, m.atoms[2].id];
      // (put on the ring's own bond by hand, in the place of the bold line)
      const wedged: Model = { ...m, bonds: m.bonds.map((b) => ([b.a, b.b].every((i) => i === centre || i === next) ? { ...(without(b, "display", "narrow") as typeof b), stereo: "up", narrow: centre } : b)) };
      expect(edge(wedged)).toHaveLength(edge(m).length - 1);
      for (const x of [m, wedged]) {
        const back = opened(written(x));
        expect(edge(back)).toEqual(edge(x));
        expect(hands(back)).toBe(hands(x));
      }
    }, 60_000);
  });

  it("a ring under a contracted label keeps its edge, the metal under the label with it or bound from outside", async () => {
    const P = await placed(pair("Fe"));
    const shown = (bonds: readonly { display?: string }[]) => bonds.filter((b) => b.display).map((b) => b.display).sort();
    const text = written(P);
    const count = text.match(/COUNTS (\d+) \d+ (\d+) /)!;
    const n = Number(count[1]);
    const star = P.atoms.findIndex((a) => a.el === "*") + 1;
    const all = Array.from({ length: n }, (_, i) => i + 1);
    // (atoms 1 and 2 are the CHO's: the ferrocenyl under one label; or the ring with its CHO, methyl and centre under one, the iron outside)
    const fe = P.atoms.findIndex((a) => a.el === "Fe") + 1;
    const ofRing = P.bonds.find((b) => b.endpoints?.length && [b.a, b.b].includes(P.atoms[star - 1].id))!.endpoints!.map((id) => P.atoms.findIndex((a) => a.id === id) + 1);
    const methyl = P.bonds.flatMap((b) => (ofRing.includes(b.a) !== ofRing.includes(b.b) && !b.endpoints ? [ofRing.includes(b.a) ? b.b : b.a] : [])).filter((i) => i > 2);
    for (const [atoms, edges] of [[all.slice(2), 6], [[1, 2, ...ofRing, ...methyl, star], 3]] as const) {
      const under = text
        .replace(count[0], `COUNTS ${n} ${P.bonds.length} ${Number(count[2]) + 1} `)
        .replace("M  V30 END SGROUP", `M  V30 9 SUP 0 ATOMS=(${atoms.length} ${atoms.join(" ")}) LABEL=Lig\nM  V30 END SGROUP`);
      const m = opened(under);
      const label = m.atoms.find((a) => a.abbrev)!;
      expect(label.el).toBe("Lig");
      expect(atoms.includes(fe)).toBe(edges === 6);
      expect(shown(label.abbrev!.bonds)).toHaveLength(edges);
      // (saved again, and opened with nothing contracted: the same hand)
      const again = opened(inOneLine(written(m)).split("\n").filter((l) => !l.includes(" SUP ")).join("\n").replace(/(COUNTS \d+ \d+) 3 /, "$1 2 "));
      expect(shown(again.bonds)).toEqual(shown(P.bonds));
      expect(facesDrawn(again).filter((f) => f.sense != null)).toHaveLength(facesDrawn(P).filter((f) => f.sense != null).length);
    }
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

  it("the text itself, worked out by hand; and the same with no mark for like groups and a ring drawn flat", async () => {
    // (every atom of the ring says the one face: from the CHO's carbon the other ring carbon, the iron and the next CH, against the clock)
    const hand = await placed(pair("Fe", "@", "@@"));
    expect(drawnWritten(hand).smiles).toBe("O=C[C@]12[C@@H]3[C@@H]4[C@@H]5[C@@]1(C)[Fe]23451234C5C1C2C3C54");
    expect(drawnWritten(mirrored(hand)).smiles).toBe("O=C[C@@]12[C@H]3[C@H]4[C@H]5[C@]1(C)[Fe]23451234C5C1C2C3C54");
    expect(drawnWritten(await placed(`[CH]19[CH]3[CH]4[CH]5[CH]1[Fe]93451678${CP}`)).smiles).toBe("C12C3C4C5C1[Fe]23451234C5C1C2C3C54");
    expect(drawnWritten(flat(hand))).toMatchObject({ smiles: "O=CC12C3C4C5C1(C)[Fe]23451234C5C1C2C3C54", left: false });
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
  afterEach(() => void Object.assign(own, { refused: false, faceless: false }));
  /** The hands `hands` tells of the molecule's rings: from under a ring its order against the clock from above runs with it, from over it against it. Its ring's first atom by its place among the heavy ones. */
  const expected = (m: ReturnType<typeof inSpace>, rings: Ring[]) => {
    const places = m.atoms.map((_, i) => m.atoms.slice(0, i + 1).filter((a) => a.el !== "H").length);
    let start = 0;
    return rings.flatMap(({ n, up, way, groups }) => {
      const first = places[start];
      start += Array.from({ length: n }, (_, k) => 1 + GROUPS[groups[k] ?? "H"].length).reduce((p, q) => p + q, 0);
      return Object.keys(groups).length ? [`${first}${up * way > 0 ? "-" : "+"}`] : [];
    }).sort().join(" ");
  };
  const both = [1, -1] as const;
  const plain = (up: 1 | -1): Ring => ({ n: 5, up, way: 1, groups: {} });
  const cp = (up: 1 | -1, way: 1 | -1, last = "CH3"): Ring => ({ n: 5, up, way, groups: { 0: last === "CH3" ? "CHO" : last, 4: last } });
  const COMPLEXES: [string, string, Ring[][], boolean][] = [
    ["2-methylferrocenecarbaldehyde", "Fe", both.map((way) => [cp(1, way), plain(-1)]), false],
    ["a hand in each ring on one iron, alike and meso", "Fe", both.flatMap((p) => both.map((q) => [cp(1, p), cp(-1, q)])), false],
    ["(o-methylanisole)Cr(CO)3", "Cr", both.map((way) => [{ n: 6, up: 1, way, groups: { 0: "OCH3", 5: "CH3" } }]), true],
  ];

  for (const [name, metal, forms, carbonyls] of COMPLEXES)
    for (const lines of [false, true])
      it(`${name}, bound to the ${lines ? "atoms of its rings, each by a line" : "middles of its rings"}: read by Meno, and by the plugin where Meno's is refused`, async () => {
        for (const rings of forms) {
          const m = inSpace(metal, rings, lines, carbonyls);
          const hand = expected(m, rings);
          for (const refused of [false, true]) {
            own.refused = refused;
            const { model, unsaid } = await formulaOf(async () => (refused ? plugin(m) : null) as never, m as never, 0, style);
            expect([hands(model), stars(model).size, unsaid], `${refused}`).toEqual([hand, rings.length, []]);
            expect(hands(await cleaned(model))).toBe(hand);
          }
        }
      }, 60_000);

  it("is never drawn with its metal on the other face: refused, or left to the plugin", async () => {
    const forms = both.map((way) => inSpace("Fe", [cp(1, way), plain(-1)], true));
    own.faceless = true;
    const drawn = await Promise.allSettled(forms.map((m) => formulaOf(async () => null, m as never, 0, style)));
    // (the layout alone gives both one hand: right for one of them)
    expect(drawn.map((d) => d.status).sort()).toEqual(["fulfilled", "rejected"]);
    for (const [k, hand] of ["1-", "1+"].entries()) expect(hands((await formulaOf(async () => plugin(forms[k]) as never, forms[k] as never, 0, style)).model)).toBe(hand);
  }, 60_000);

  it("says nothing of a ring with like groups, and says what the formula does not: the face of a chain", async () => {
    for (const lines of [false, true]) {
      const { model, unsaid } = await formulaOf(async () => null, inSpace("Fe", [cp(1, 1, "H"), plain(-1)], lines) as never, 0, style);
      expect([hands(model), stars(model).size, unsaid]).toEqual(["", 2, []]);
    }
    // (an allyl with a methyl at one end, over its palladium)
    const places: [string, number, number, number][] = [["Pd", 0, 0, 0], ["C", -1.2, 0, 1.75], ["C", 0, 0.65, 1.95], ["C", 1.2, 0, 1.75], ["Cl", 1.65, 0, -1.6], ["Cl", -1.65, 0, -1.6], ["C", -2.5, 0.75, 1.8], ["H", 0, 1.7, 2.1], ["H", -1.25, -1.05, 1.6], ["H", 2.1, 0.55, 1.8], ["H", 1.25, -1.05, 1.6], ["H", -3.3, 0.02, 1.75], ["H", -2.6, 1.35, 2.7], ["H", -2.6, 1.4, 0.92]];
    const pairs = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [2, 3], [1, 6], [2, 7], [1, 8], [3, 9], [3, 10], [6, 11], [6, 12], [6, 13]];
    const allyl = { id: 1, at: { x: 0, y: 0 }, atoms: places.map(([el, x, y, z]) => ({ el, x, y, z })), bonds: pairs.map(([a1, a2]) => ({ a1, a2, order: 1 })) };
    expect((await formulaOf(async () => null, allyl as never, 0, style)).unsaid).toContain("The formula does not say on which face of its ring or chain Pd is.");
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
