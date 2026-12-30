// One compound, one identity, for a ligand bound to a metal face-on: by hand with a line to each atom, with one bond to its middle, by its
// label or typed whole, a drawing says the same compound; and what is another compound stays another.
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import type { Bond, Model } from "../store/types";
import { styleOf } from "../../../../lib/chem/style";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { identity } from "../../../../lib/chem/identity";
import { complexesKept, unpacked } from "./complexesKept";
import { byMiddles, linedFaceOn } from "./faceOnDrawn";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { drawingOf } from "./drawing";
import { labelsDrawnOut, structureInputOf } from "./identityOf";
import { FaceOnHand as Hand, CP, metallocene, ONES, typed, type How } from "./testdata/faceOnHand";
import { CASES, inEachRing, mirrored, pair, turned } from "./testdata/planarChiral";
import { measured } from "../../../../testing/timeouts";

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const textOf = (m: Model) => identity(structureInputOf(m).input).text;
/** `m` with its atoms and bonds in another order. */
const numbered = (m: Model, by: number): Model => {
  let seed = by * 7919 + 1;
  const mixed = <T,>(list: readonly T[]): T[] => list.map((x) => [(seed = (seed * 48271) % 2147483647), x] as const).sort((p, q) => p[0] - q[0]).map(([, x]) => x);
  return by ? { atoms: mixed(m.atoms), bonds: mixed(m.bonds) } : m;
};
/** The one text of these drawings, each in `times` orders of its atoms. */
const one = (drawings: Record<string, Model>, times = 3): string => {
  const by = Object.entries(drawings).flatMap(([name, m]) => Array.from({ length: times }, (_, k) => [`${name}, order ${k}`, textOf(numbered(m, k))] as const));
  const first = by[0][1];
  expect(by.filter(([, t]) => t !== first).map(([name]) => name)).toEqual([]);
  return first;
};
const apart = (texts: Record<string, string>) => expect(new Set(Object.values(texts)).size).toBe(Object.keys(texts).length);
const HOWS: How[] = ["lines", "middle"];
/** `m` with a line from each metal to every atom of a ligand bound by its middle: an alkene's two arrows, as plain ones are a metallacyclopropene's. */
const byLines = (m: Model): Model => {
  const star = new Set(m.bonds.flatMap((b) => (b.endpoints?.length ? [b.a, b.b].filter((id) => m.atoms.find((a) => a.id === id)!.el === "*") : [])));
  let next = 1 + Math.max(...m.atoms.map((a) => a.id), ...m.bonds.map((b) => b.id));
  const lined = m.bonds.flatMap((b): Bond[] => (b.endpoints?.length && (star.has(b.a) || star.has(b.b)) ? b.endpoints.map((e) => ({ id: next++, a: star.has(b.a) ? b.b : b.a, b: e, order: 1, ...(b.endpoints!.length === 2 ? { dative: true } : {}) })) : [b]));
  return { atoms: m.atoms.filter((a) => !star.has(a.id)), bonds: lined };
};

describe("a ligand bound face-on, one compound however it is drawn", () => {
  it("ferrocene in eight drawings; decamethylferrocene by its label; a label that names no ligand is a compound of its own, as in 3D", () => {
    const own = one({
      "ten lines": metallocene("Fe", "lines"),
      "the other set of double bonds": metallocene("Fe", "lines", { orders: [1, 2, 1, 2, 1] }),
      "rings of single bonds": metallocene("Fe", "lines", { orders: ONES }),
      "ten arrows": metallocene("Fe", "arrows"),
      "two bonds to the middles": metallocene("Fe", "middle"),
      "Cp typed twice": typed("Fe", ["Cp", "Cp"]),
      "C5H5 typed twice": typed("Fe", ["C5H5", "C5H5"]),
      "Cp2Fe typed": typed("Cp2Fe", []),
    });
    const methyls = (how: How) => metallocene("Fe", how, { methyls: [[0, 1, 2, 3, 4], [0, 1, 2, 3, 4]] });
    apart({ own, "C5H4, no ligand's name": textOf(typed("Fe", ["C5H4", "C5H4"])), decamethyl: one({ lines: methyls("lines"), middles: methyls("middle"), typed: typed("Fe", ["Cp*", "Cp*"]) }) });
  });

  it("methylferrocene from each carbon, by lines and by middles", () => {
    one(Object.fromEntries(HOWS.flatMap((how) => [0, 1, 2, 3, 4].map((k) => [`${how} ${k}`, metallocene("Fe", how, { methyls: [[k], []] })]))));
  });

  it("an allyl, a crotyl and cycloocta-1,5-diene, by their labels too", () => {
    const allyl = (how: How | "end and C=C", orders: Bond["order"][], methyl?: number) => {
      const h = new Hand();
      const pd = h.at("Pd", 0, 0);
      h.bond(pd, h.at("Cl", -1.5, -1)).bond(pd, h.at("Br", 1.5, -1));
      const c = h.chain(pd, orders, 2.4);
      if (how === "end and C=C") h.bond(pd, c[orders[0] === 1 ? 0 : 2]).bound(pd, orders[0] === 1 ? [c[1], c[2]] : [c[0], c[1]], "middle");
      else h.bound(pd, c, how);
      if (methyl != null) h.bond(c[methyl], h.at("C", (methyl - 1) * 3, 3.5));
      return h.model;
    };
    const five = (methyl?: number, other = methyl) => ({ "lines, C1=C2": allyl("lines", [2, 1], methyl), "lines, C2=C3": allyl("lines", [1, 2], methyl), "middle, C1=C2": allyl("middle", [2, 1], methyl), "middle, C2=C3": allyl("middle", [1, 2], methyl), "from the other end": allyl("lines", [2, 1], other) });
    const label = (() => {
      const h = new Hand();
      const pd = h.at("Pd", 0, 0);
      h.bond(pd, h.at("Cl", -1.5, -1)).bond(pd, h.at("Br", 1.5, -1)).bond(pd, h.at("C", 0, 1.5));
      return h.labelled({ 4: "allyl" });
    })();
    const sigma = (() => {
      const h = new Hand();
      const pd = h.at("Pd", 0, 0);
      h.bond(pd, h.at("Cl", -1.5, -1)).bond(pd, h.at("Br", 1.5, -1)).bond(pd, h.chain(pd, [1, 2], 2.4)[0]);
      return h.model;
    })();
    apart({ allyl: one({ ...five(), "an end's bond and its C=C": allyl("end and C=C", [1, 2]), typed: label }), crotyl: one(five(0, 2)), "by one carbon": textOf(sigma) });
    const cod = (how: How) => {
      const h = new Hand();
      const rh = h.at("Rh", 0, 0);
      const ring = h.ring(rh, [2, 1, 1, 1, 2, 1, 1, 1], 0.4);
      return h.bound(rh, [ring[0], ring[1]], how).bound(rh, [ring[4], ring[5]], how).bond(rh, h.at("Cl", 3, -2)).model;
    };
    one({ lines: cod("lines"), middles: cod("middle"), typed: typed("Rh", ["cod", "Cl"]) });
  });

  it("an alkene bound by its middle and by two arrows; a metallacyclopropene's two lines are another", () => {
    const with2 = (how: How, group = "C") => {
      const h = new Hand();
      const pt = h.at("Pt", 0, 0);
      for (const x of [-2, 2]) h.bond(pt, h.at("P", x, -1));
      const [p, q] = h.chain(pt, [2], 2);
      h.bond(p, h.at(group, -2, 3)).bond(q, h.at(group, 2, 3));
      return h.bound(pt, [p, q], how).model;
    };
    apart({ alkene: one({ middle: with2("middle"), arrows: with2("arrows") }), metallacycle: textOf(with2("lines")) });
    apart({ "ethyne's, its hydrogens drawn": textOf(with2("lines", "H")), "by the middle": textOf(with2("middle", "H")) });
  });

  it("which donors lie across is read of a ligand as one donor: Zeise's anion and its like with a second ligand cis or trans", () => {
    const zeise = (how: How, donors: [string, string, string]) => {
      const h = new Hand();
      const pt = h.at("Pt", 0, 0, { charge: -1 });
      // (as the X: the alkene up on the right, across from the second)
      h.bond(pt, h.at(donors[0], -1.3, 1.3)).bond(pt, h.at(donors[1], -1.3, -1.3)).bond(pt, h.at(donors[2], 1.3, -1.3));
      const [p, q] = [h.at("C", 0.8, 1.8), h.at("C", 1.8, 0.8)];
      return h.bond(p, q, 2).bound(pt, [p, q], how).model;
    };
    const of = (donors: [string, string, string]) => one({ lines: zeise("lines", donors), middle: zeise("middle", donors) });
    apart({ zeise: of(["Cl", "Cl", "Cl"]), across: of(["Cl", "Br", "Cl"]), beside: of(["Br", "Cl", "Cl"]) });
  });

  it("the two hands of a ring on a metal, and none given: by lines and by middles one, three in all", async () => {
    const flat = (m: Model) => ({ atoms: m.atoms.map(({ z: _z, ...a }) => a), bonds: m.bonds.map(({ display: _d, narrow: _n, ...b }) => b) }) as Model;
    const [p, q] = [pair("Fe", "@", "@@"), pair("Fe", "@@", "@")];
    const m = await placed(p);
    const hand = one({ middle: m, turned: turned(m, 90), lines: byLines(m), "its SMILES, atom by atom": drawnFromSmiles(p) });
    const other = one({ middle: mirrored(m), lines: byLines(mirrored(m)), "its SMILES, atom by atom": drawnFromSmiles(q) });
    apart({ hand, other, open: one({ middle: flat(m), lines: byLines(flat(m)), "its SMILES": drawnFromSmiles(pair("Fe")) }) });
    // (a hand of each ring: the two chiral ones and the meso one)
    const [rr, ss, meso] = [inEachRing("@", "@"), inEachRing("@@", "@@"), inEachRing("@", "@@")];
    apart({ rr: one({ smiles: drawnFromSmiles(rr), middle: await placed(rr) }), ss: one({ smiles: drawnFromSmiles(ss), middle: await placed(ss) }), meso: one({ smiles: drawnFromSmiles(meso), middle: await placed(meso) }) });
    for (const [name, smiles] of CASES) {
      const drawn = await placed(smiles);
      expect([name, textOf(byLines(drawn)) === textOf(drawn)]).toEqual([name, true]);
    }
  }, measured(3_500));
});

describe("what stays apart, where a ligand is bound face-on", () => {
  const each = (of: (how: How) => Model) => one(Object.fromEntries(HOWS.map((how) => [how, of(how)])));

  it("by one, three and five of its atoms; a cyclopentadiene by four; a ring on the metal and one beside it", () => {
    const beside = (() => {
      const h = new Hand();
      const fe = h.at("Fe", 0, 0);
      h.ring(fe, CP, 6);
      return h.bound(fe, h.ring(fe, CP, -2), "middle").model;
    })();
    apart({
      five: each((how) => metallocene("Fe", how)),
      three: each((how) => metallocene("Fe", how, { on: [0, 1, 2] })),
      one: textOf(metallocene("Fe", "lines", { on: [4] })),
      // (its C1 to C4 bound, C5 a CH2; and its hydrogens apart from the ring's)
      four: each((how) => metallocene("Fe", how, { on: [0, 1, 2, 3] })),
      beside: textOf(beside),
    });
  });

  it("1,2-, 1,3- and 1,1'-dimethylferrocene", () => {
    const two = (methyls: [number[], number[]][]) => one(Object.fromEntries(HOWS.flatMap((how) => methyls.map((at) => [`${how} ${JSON.stringify(at)}`, metallocene("Fe", how, { methyls: at })]))));
    apart({ "1,2": two([[[0, 1], []], [[3, 4], []], [[], [4, 0]]]), "1,3": two([[[0, 2], []], [[1, 4], []]]), "1,1'": two([[[0], [0]], [[2], [4]]]) });
  });

  it("ferrocene, ferrocenium, cobaltocene and cobaltocenium; an electron on the metal, on a ring, two and paired", () => {
    const of = (el: string, more = {}) => each((how) => metallocene(el, how, { metal: more }));
    apart({ ferrocene: of("Fe"), ferrocenium: of("Fe", { charge: 1 }), cobaltocene: of("Co"), cobaltocenium: of("Co", { charge: 1 }), doublet: of("Co", { radical: "doublet" }), triplet: of("Co", { radical: "triplet" }), singlet: of("Co", { radical: "singlet" }), ring: each((how) => metallocene("Co", how, { ring: { radical: "doublet" } })) });
  });

  it("a carbonyl beside the ring drawn with its charges and one drawn with none", () => {
    const carbonyl = (how: How, charged: boolean) => {
      const h = new Hand();
      const mn = h.at("Mn", 0, 0);
      h.bound(mn, h.ring(mn, CP, 2), how);
      const c = h.at("C", 0, -1.5, charged ? { charge: -1 } : {});
      return h.bond(c, h.at("O", 0, -3, charged ? { charge: 1 } : {}), charged ? 3 : 2).bond(mn, c, charged ? 1 : 2).model;
    };
    apart({ charged: each((how) => carbonyl(how, true)), plain: each((how) => carbonyl(how, false)) });
  });

  it("syn and anti at an allyl's end, by lines and by its middle", () => {
    const crotyl = (how: How, x: number, y: number) => {
      const h = new Hand();
      const pd = h.at("Pd", 0, 0);
      h.bond(pd, h.at("Cl", -1.5, -1)).bond(pd, h.at("Br", 1.5, -1));
      const c = h.chain(pd, [2, 1], 2.4);
      return h.bond(c[0], h.at("C", x, y)).bound(pd, c, how).model;
    };
    apart({ syn: each((how) => crotyl(how, -2.8, 3)), anti: each((how) => crotyl(how, -1.4, 0.9)) });
  });
});

describe("the kept drawings of complexes", () => {
  it("are one structure by lines and by middles, each in six orders of its atoms", { timeout: 120_000 }, async () => {
    const bound = [...(await complexesKept()).values()].map((k) => ({ name: k.name, m: unpacked(k) })).filter(({ m }) => m.bonds.some((b) => b.endpoints?.length));
    expect(bound.length).toBe(8);
    for (const { name, m } of bound) one({ [`${name}, as kept`]: m, [`${name}, by lines`]: byLines(m), [`${name}, by middles again`]: byMiddles(byLines(m), linedFaceOn(byLines(m))) }, 6);
  });
});

describe("Cp* typed on a metal of the main group", () => {
  it.each(["Li", "Na", "Mg", "Sn"])("%s: bound by its ring's five carbons, as one drawn to its middle is, C10H15 each", (el) => {
    const twice = typed(el, ["Cp*", "Cp*"]);
    one({ typed: twice, drawn: metallocene(el, "middle", { methyls: [[0, 1, 2, 3, 4], [0, 1, 2, 3, 4]] }) });
    const whole = labelsDrawnOut(twice);
    expect(whole.bonds.filter((b) => b.endpoints).map((b) => b.endpoints!.length)).toEqual([5, 5]);
    expect(drawingOf(whole).atoms.reduce((h, a) => h + (a.hs ?? 0), 0)).toBe(30);
  });
});
