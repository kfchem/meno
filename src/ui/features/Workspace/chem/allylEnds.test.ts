/** Which side of an allyl on a metal a group on its end is, as drawn, and the compounds that makes: answers worked out by hand. */
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { allylEndsWavy, allylsBound, sideAt } from "../../../../lib/chem/perception/allylEnds";
import { drawnWritten, smilesToCopy } from "./drawnSmiles";
import { identityInputOf, identityOfDrawn } from "./identityOf";
import { allyl, type Drawn, mirrored, renumbered, turned, waved } from "./allylEnds.fixture";

const text = (m: Model) => identityOfDrawn(m).text;
const same = (p: Drawn, q: Drawn) => text(allyl(p)) === text(allyl(q));
/** The sides of its groups as read, one after another along the chain, "-" for one not given. */
const read = (o: Drawn, change: (m: Model) => Model = (m) => m) => {
  const m = change(allyl(o));
  const { input, bondAt } = identityInputOf(m);
  return m.bonds.flatMap((b, k) => ((o.groups ?? []).some((_, n) => b.id === 500 + n) ? [input.bonds[bondAt[k]].allyl ?? "-"] : []));
};
const syn = [0, "syn", "C"] as const;
const anti = [0, "anti", "C"] as const;

describe("a group on an allyl's end is read from the drawing", () => {
  it("syn across from the other end, anti on its side, on the line neither", () => {
    expect(read({ groups: [syn] })).toEqual(["syn"]);
    expect(read({ groups: [anti] })).toEqual(["anti"]);
    expect(read({ groups: [[0, "line", "C"]] })).toEqual(["-"]);
    expect(read({ groups: [syn, [2, "anti", "C"]] })).toEqual(["syn", "anti"]);
    expect(read({ groups: [[1, "syn", "C"]] })).toEqual(["-"]);
  });
  it("the same turned round, mirrored, turned over in depth, renumbered, and in each way of drawing it", () => {
    for (const form of ["star", "lines", "half"] as const)
      for (const orders of [[2, 1], [1, 2], [1, 1]] as const) {
        const o: Drawn = { groups: [syn, [2, "anti", "C"]], form, orders };
        for (const change of [(m: Model) => turned(m, 37), (m: Model) => mirrored(turned(m, 90)), renumbered]) expect(read(o, change).sort(), `${form} ${orders}`).toEqual(["anti", "syn"]);
      }
    // (seen from the side: only the depth tells)
    const side = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, y: 0.2 * a.y, z: a.y })) });
    expect(read({ groups: [syn] }, side)).toEqual(["syn"]);
    expect(read({ groups: [anti] }, side)).toEqual(["anti"]);
  });
  it("told by the hydrogen drawn beside it, and by neither where both are on one side", () => {
    expect(read({ groups: [[0, "line", "C"], [0, "anti", "H"]] })).toEqual(["syn", "anti"]);
    expect(read({ groups: [[0, "syn", "C"], [0, "syn", "H"]] })).toEqual(["-", "-"]);
  });
  it("and by neither where its bond is wavy, wherever the group is and whichever end the wavy line starts at", () => {
    for (const side of [syn, anti])
      for (const form of ["star", "lines", "half"] as const)
        for (const orders of [[2, 1], [1, 2], [1, 1]] as const)
          for (const from of ["end", "group"] as const) expect(read({ groups: [side], form, orders }, (m) => waved(m, [500], from)), `${side[1]} ${form} ${orders} ${from}`).toEqual(["-"]);
    // (the other end keeps its own; a wavy bond to one of two groups, or to the hydrogen, says it of both)
    expect(read({ groups: [syn, [2, "anti", "C"]] }, waved)).toEqual(["-", "anti"]);
    expect(read({ groups: [[0, "syn", "Et"], [0, "anti", "C"]] }, (m) => waved(m, [501]))).toEqual(["-", "-"]);
    expect(read({ groups: [syn, [0, "anti", "H"]] }, (m) => waved(m, [501]))).toEqual(["-", "-"]);
    // (and one on the middle carbon's group says nothing of the ends)
    expect(read({ groups: [syn, [1, "syn", "C"]] }, (m) => waved(m, [501]))).toEqual(["syn", "-"]);
  });
  it("nor where the double bond drawn at its end is of either configuration", () => {
    const either = (order: number) => (m: Model): Model => ({ ...m, bonds: m.bonds.map((b) => (b.order === order && b.a <= 3 && b.b <= 3 ? { ...b, stereo: "either" } : b)) });
    expect(read({ groups: [syn, [2, "syn", "C"]] }, either(2))).toEqual(["-", "syn"]);
    expect(read({ groups: [syn, [2, "syn", "C"]], orders: [1, 2] }, either(2))).toEqual(["syn", "-"]);
  });
  it("only where the three carbons are on one metal and nothing beside them", () => {
    expect(read({ groups: [syn], form: "none" })).toEqual(["-"]);
    expect(read({ groups: [syn], metal: "Mg" })).toEqual(["-"]);
    // (five carbons on the metal, one of them between two others: no allyl)
    const run = [[1, 2], [1, 3], [1, 4], [4, 5]].map(([a, b]) => ({ a, b, order: 1 }));
    const atoms = ["Fe", "C", "C", "C", "C", "C"].map((el) => ({ el }));
    expect(allylsBound({ atoms: [...atoms, { el: "*", pi: [1, 2, 3, 4, 5] }], bonds: [...run, { a: 0, b: 6, order: 1 }] })).toEqual([]);
  });
  it("not where the group stands square to the three carbons", () => {
    const [end, middle, other] = [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1.5, y: 0.87, z: 0 }];
    expect(sideAt(end, middle, other, { x: -0.5, y: 0.1, z: 0.86 })).toBeNull();
    expect(sideAt(end, middle, other, { x: -0.5, y: 0.6, z: 0.6 })).toBe("anti");
    expect(sideAt(end, middle, other, { x: -0.5, y: -0.8, z: 0.3 })).toBe("syn");
  });
  it("and not of an allyl drawn straight", () => expect(read({ groups: [syn], bend: 180 })).toEqual(["-"]));
});

describe("syn and anti are two compounds", () => {
  it.each(["Pd", "Ni", "Ir", "Mo"])("the 1-methylallyl, the 1-phenylallyl on %s", (metal) => {
    for (const el of ["C", "Ph"]) {
      expect(same({ metal, groups: [[0, "syn", el]] }, { metal, groups: [[0, "anti", el]] })).toBe(false);
      expect(same({ metal, groups: [[0, "syn", el]] }, { metal, groups: [[2, "syn", el]] })).toBe(true);
      expect(same({ metal, groups: [[0, "anti", el]] }, { metal, groups: [[2, "anti", el]] })).toBe(true);
    }
  });
  it("not given is a third, neither of the two", () => {
    expect(same({ groups: [[0, "line", "C"]] }, { groups: [syn] })).toBe(false);
    expect(same({ groups: [[0, "line", "C"]] }, { groups: [anti] })).toBe(false);
    expect(same({ groups: [[0, "line", "C"]] }, { groups: [[2, "line", "C"]] })).toBe(true);
  });
  it("the 1,3-diphenylallyl: three, the syn,anti one alike from either end", () => {
    const of = (p: "syn" | "anti", q: "syn" | "anti") => text(allyl({ groups: [[0, p, "Ph"], [2, q, "Ph"]] }));
    expect(new Set([of("syn", "syn"), of("syn", "anti"), of("anti", "syn"), of("anti", "anti")]).size).toBe(3);
    expect(of("syn", "anti")).toBe(of("anti", "syn"));
  });
  it("however its bonds are drawn, mirrored, turned or renumbered", () => {
    for (const s of ["syn", "anti"] as const) {
      const texts = (["star", "lines", "half"] as const).flatMap((form) => ([[2, 1], [1, 2], [1, 1]] as const).map((orders) => text(allyl({ groups: [[0, s, "C"]], form, orders }))));
      const m = allyl({ groups: [[0, s, "C"]] });
      expect(new Set([...texts, text(mirrored(m)), text(turned(m, 71)), text(renumbered(m))]).size, s).toBe(1);
    }
  });
  it("with the charge drawn on either end; one drawn with a wedge at its carbons as it was", () => {
    const charged = (at: 0 | 2) => {
      const m = allyl({ groups: [syn], orders: at ? [2, 1] : [1, 2] });
      return text({ ...m, atoms: m.atoms.map((a) => (a.id === at + 1 ? { ...a, charge: -1 } : a.el === "Pd" ? { ...a, charge: 1 } : a)) });
    };
    expect(charged(0)).toBe(charged(2));
    const m = allyl({ groups: [syn], form: "lines", orders: [1, 1] });
    const wedged = (stereo: "up" | "down") => text({ ...m, bonds: m.bonds.map((b) => (b.id === 500 ? { ...b, stereo, narrow: 1 } : b)) });
    expect(wedged("up")).not.toBe(wedged("down"));
    expect(wedged("up")).not.toMatch(/\*/);
  });
  it("the dimers: both syn, both anti, one of each", () => {
    const of = (p: "syn" | "anti", q: "syn" | "anti") => text(allyl({ groups: [[0, p, "C"]], dimer: [[0, q, "C"]] }));
    expect(new Set([of("syn", "syn"), of("syn", "anti"), of("anti", "syn"), of("anti", "anti")]).size).toBe(3);
  });
});

describe("one compound where the side sets nothing", () => {
  it("the 3-methylbut-2-enyl, its two methyls alike; not with an ethyl for one of them", () => {
    expect(same({ groups: [syn, anti] }, { groups: [[2, "line", "C"], [2, "line", "C"]] })).toBe(true);
    expect(same({ groups: [syn, [0, "anti", "Et"]] }, { groups: [anti, [0, "syn", "Et"]] })).toBe(false);
  });
  it("the allyl itself and the 2-methylallyl, in each way of drawing them", () => {
    for (const groups of [[], [[1, "syn", "C"]]] as const) {
      const texts = (["star", "lines", "half"] as const).flatMap((form) => ([[2, 1], [1, 2], [1, 1]] as const).map((orders) => text(allyl({ groups: [...groups], form, orders }))));
      expect(new Set(texts).size).toBe(1);
      expect(texts[0]).not.toMatch(/syn|anti/);
    }
  });
  it("the cyclohexenyl, held by its ring; the cyclooctenyl is not", () => {
    expect(text(allyl({ ring: 6 }))).not.toMatch(/syn|anti/);
    expect(text(allyl({ ring: 8 }))).toMatch(/anti/);
  });
  it("a methyl on the cyclohexenyl's end: one, whichever side it is drawn on", () => {
    expect(text(allyl({ ring: 6, groups: [syn] }))).toBe(text(allyl({ ring: 6, groups: [[0, "line", "C"]] })));
  });
});

it("the bond to draw wavy where no side is given: to the end's group, but where that would unsay a configuration given", () => {
  // (a palladium 0; its allyl 1, 2, 3 on a star 4; a methyl 5 on 1)
  const g = { atoms: ["Pd", "C", "C", "C", "*", "C"].map((el, i) => ({ el, hs: 0, ...(i === 4 ? { pi: [1, 2, 3] } : {}) })), bonds: [[0, 4], [1, 2], [2, 3], [5, 1]].map(([a, b]) => ({ a, b, order: 1 })) };
  const wavy = (centres: number[], doubles: number[], syn = false) => [...allylEndsWavy(g, new Map(syn ? [[3, "syn"]] : []), new Set(centres), new Set(doubles))];
  expect(wavy([], [])).toEqual([[3, 1]]);
  expect(wavy([], [], true)).toEqual([]);
  for (const [centres, doubles] of [[[5], []], [[], [5]], [[1], []], [[3], []]]) expect(wavy(centres, doubles), `${centres} ${doubles}`).toEqual([]);
  // (the allyl's own double bond, its other end's cis or trans given, is none of these)
  expect(wavy([], [2, 3])).toEqual([[3, 1]]);
});

describe("a side not given is one compound, wavy or straight on", () => {
  it("the 1-methylallyl, in each way of drawing it", () => {
    const line = text(allyl({ groups: [[0, "line", "C"]] }));
    for (const side of [syn, anti])
      for (const form of ["star", "lines", "half"] as const)
        for (const from of ["end", "group"] as const)
          for (const change of [(m: Model) => m, mirrored, renumbered]) expect(text(change(waved(allyl({ groups: [side], form }), [500], from))), `${side[1]} ${form} ${from}`).toBe(line);
    expect(line).not.toBe(text(allyl({ groups: [syn] })));
    expect(line).not.toBe(text(allyl({ groups: [anti] })));
  });
  it("the 1,3-diphenylallyl with one side given", () => {
    const [one, both] = [allyl({ groups: [[0, "syn", "Ph"], [2, "line", "Ph"]] }), allyl({ groups: [[0, "line", "Ph"], [2, "line", "Ph"]] })];
    expect(text(waved(allyl({ groups: [[0, "syn", "Ph"], [2, "anti", "Ph"]] }), [501]))).toBe(text(one));
    expect(text(waved(allyl({ groups: [[0, "syn", "Ph"], [2, "anti", "Ph"]] }), [500, 501]))).toBe(text(both));
    expect(text(one)).not.toBe(text(both));
  });
  it("and where a side sets nothing a wavy bond changes nothing", () => {
    expect(text(waved(allyl({ groups: [syn, anti] })))).toBe(text(allyl({ groups: [syn, anti] })));
    expect(text(waved(allyl({ groups: [syn], ring: 6 })))).toBe(text(allyl({ groups: [syn], ring: 6 })));
  });
});

describe("a wavy bond at a stereocentre on an allyl's end says the centre is not known", () => {
  // (1-(1-chloroethyl)allyl: the centre's carbon is atom 4, its methyl 5, its chlorine 6 by a wedge)
  const withCentre = (o: Drawn): Model => {
    const m = allyl(o);
    const [c, me] = [m.atoms.find((a) => a.id === 4)!, m.atoms.find((a) => a.id === 5)!];
    const [x, y] = [me.x - c.x, me.y - c.y];
    const turned = (s: 1 | -1) => ({ x: c.x + 0.5 * x - s * 0.87 * y, y: c.y + s * 0.87 * x + 0.5 * y });
    return { atoms: [...m.atoms.map((a) => (a === me ? { ...a, ...turned(1) } : a)), { ...me, id: 300, el: "Cl", ...turned(-1) }], bonds: [...m.bonds, { id: 700, a: 4, b: 300, order: 1, stereo: "up", narrow: 4 }] };
  };
  const at = (m: Model) => {
    const { input } = identityInputOf(m);
    return [input.atoms.filter((a) => a.tetra).length, input.bonds.flatMap((b) => (b.allyl ? [b.allyl] : [])).join()];
  };
  const methyl = (m: Model) => m.bonds.find((b) => b.a === 4 && b.b === 5)!.id;
  it("and of the end's side only where it is the bond between the two", () => {
    const m = withCentre({ groups: [[0, "syn", "Et"]] });
    expect(at(m)).toEqual([1, "syn"]);
    expect(at(waved(m, [methyl(m)]))).toEqual([0, "syn"]);
    for (const from of ["end", "group"] as const) expect(at(waved(m, [500], from))).toEqual([0, ""]);
  });
});

it("Copy as SMILES says the end whose side it leaves out, and none where a side sets nothing", () => {
  // (the double bond is between atoms 1 and 2: by its marks end 1 says its side; at end 3 the text has nothing to say it with)
  expect(smilesToCopy(allyl({ groups: [syn] })).left).toEqual([]);
  expect(smilesToCopy(allyl({ groups: [anti] })).left).toEqual([]);
  expect(smilesToCopy(allyl({ groups: [syn] })).smiles).not.toBe(smilesToCopy(allyl({ groups: [anti] })).smiles);
  expect(smilesToCopy(allyl({ groups: [[2, "syn", "C"]] })).left).toEqual([3]);
  expect([drawnWritten(allyl({ groups: [[2, "syn", "C"]] })).left, drawnWritten(allyl()).left]).toEqual([true, false]);
  expect(smilesToCopy(allyl({ groups: [syn, [2, "anti", "C"]] })).left).toEqual([3]);
  for (const o of [{}, { groups: [syn, anti] }, { ring: 6 }, { groups: [[0, "line", "C"]] }] as Drawn[]) expect(smilesToCopy(allyl(o)).left).toEqual([]);
  expect(smilesToCopy(waved(allyl({ groups: [syn] })))).toEqual(smilesToCopy(allyl({ groups: [[0, "line", "C"]] })));
});

describe("other ligands are as they were", () => {
  it.each(["cyclopentadienyl", "benzene", "butadiene"] as const)("%s", (ligand) => {
    const { input } = identityInputOf(allyl({ ligand }));
    expect(input.bonds.some((b) => b.allyl)).toBe(false);
    // (a ring's bonds are one kind; a diene has one way to be drawn: lib/chem/perception/faceOnForm)
    expect(text(allyl({ ligand }))).not.toMatch(ligand === "butadiene" ? /:4|syn|anti/ : /syn|anti/);
  });
});
