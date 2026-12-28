import { describe, expect, it, vi } from "vitest";
import { identity, identityText } from "../../../../lib/chem/identity";
import { donorsShared } from "../../../../lib/chem/perception/donorEnds";
import { pairsMarked } from "../../../../lib/chem/smilesStereo";
import { MENO } from "../../../../lib/chem/style";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { measured } from "../../../../testing/timeouts";
import { readMarks } from "../utils/figures";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { structureFromSmiles } from "./fromSmiles";
import { identityInputOf } from "./identityOf";
import { mixed, numbers } from "./testdata/arrangedIsomers";

// A chelate of two like ends is drawn with one of them on a single bond and the other on a double: which one is no part of what the
// structure is (lib/chem/perception/donorEnds). Each complex here is written with its chelates drawn either way at random and its groups
// in any order, at every arrangement round its centre in turn; how many isomers it has is counted by hand, the two
// mirror images of an octahedron of chelates each one of them (Lambda- and Delta-Co(acac)3).

// (typed SMILES read and drawn by Meno itself: no plugin at hand)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

/** A group on the centre, each way it can be drawn: its first end's bond to the centre written `<`, its second's `>`. */
const GROUPS: Record<string, readonly string[]> = {
  acac: ["CC(=[O+]<)C=C(C)O>", "CC(O<)=CC(C)=[O+]>"],
  hfac: ["FC(F)(F)C(=[O+]<)C=C(C(F)(F)F)O>", "FC(F)(F)C(O<)=CC(C(F)(F)F)=[O+]>"],
  tfac: ["CC(=[O+]<)C=C(C(F)(F)F)O>", "CC(O<)=CC(C(F)(F)F)=[O+]>"],
  dbm: ["C1=CC=CC=C1C(=[O+]<)C=C(C2=CC=CC=C2)O>", "C1=CC=CC=C1C(O<)=CC(C2=CC=CC=C2)=[O+]>"],
  tmhd: ["CC(C)(C)C(=[O+]<)C=C(C(C)(C)C)O>", "CC(C)(C)C(O<)=CC(C(C)(C)C)=[O+]>"],
  dtc: ["CN(C)C(=[S+]<)S>", "CN(C)C(S<)=[S+]>"],
  trop: ["O<C1=CC=CC=CC1=[O+]>", "[O+]<=C1C=CC=CC=C1O>"],
  oac: ["CC(=[O+]<)O>", "CC(O<)=[O+]>"],
  amidinate: ["CC(=[N+]<C)N>C", "CC(N<C)=[N+]>C"],
  sal: ["[O+]<=CC1=CC=CC=C1O>", "O<C=C1C=CC=CC1=[O+]>"],
  acnac: ["CC(=[O+]<)C=C(C)N>C"],
  Cl: ["Cl<"],
};

/** `groups` round `centre`, each drawn as `next` has it: marked @OH or @SP with number `n`, the ends in the order of the groups; `n` null, not marked. */
function complex(centre: string, groups: readonly string[], n: number | null, next: () => number): { smiles: string; ends: number[] } {
  const ends = groups.flatMap((g, i) => (GROUPS[g][0].includes(">") ? [i, i] : [i]));
  let k = 10;
  const pieces = groups.map((g) => {
    const ways = GROUPS[g];
    return ways[Math.floor(next() * ways.length)].replace("<", `%${++k}`).replace(">", () => `%${++k}`);
  });
  const charge = groups.filter((g) => g !== "Cl").length;
  const mark = n === null ? "" : `@${ends.length === 4 ? "SP" : "OH"}${n}`;
  return { smiles: `[${centre}${mark}-${charge}]${ends.map((_, i) => `%${11 + i}`).join("")}.${mixed(pieces, next).join(".")}`, ends };
}

/** The texts of each arrangement a complex can have, a chelate's two ends never across: one set for each number of its mark. */
function arrangements(centre: string, groups: readonly string[], times: number): Set<string>[] {
  const next = numbers(7);
  const { ends } = complex(centre, groups, null, next);
  const places = ends.map((_, i) => i);
  const can = Array.from({ length: ends.length === 4 ? 3 : 30 }, (_, i) => i + 1).filter((n) =>
    pairsMarked(`${ends.length === 4 ? "SP" : "OH"}${n}`, places)!.every(([p, q]) => ends[p] !== ends[q]),
  );
  return can.map((n) => new Set(Array.from({ length: times }, () => identityText(smilesUnplaced(complex(centre, groups, n, next).smiles).input))));
}

describe("a chelate of two like ends is one, whichever end is drawn with the double bond", () => {
  it.each<[string, string, string, number]>([
    ["Co(acac)3", "Co", "acac acac acac", 2],
    ["Cr(acac)3", "Cr", "acac acac acac", 2],
    ["Al(acac)3", "Al", "acac acac acac", 2],
    ["Ga(acac)3", "Ga", "acac acac acac", 2],
    ["Co(hfac)3", "Co", "hfac hfac hfac", 2],
    ["In(hfac)3", "In", "hfac hfac hfac", 2],
    ["Fe(S2CNMe2)3", "Fe", "dtc dtc dtc", 2],
    ["Bi(S2CNMe2)3", "Bi", "dtc dtc dtc", 2],
    ["Fe(tropolonate)3", "Fe", "trop trop trop", 2],
    ["Al(tropolonate)3", "Al", "trop trop trop", 2],
    ["Co(OAc)3", "Co", "oac oac oac", 2],
    ["In(OAc)3", "In", "oac oac oac", 2],
    ["Ti(amidinate)3", "Ti", "amidinate amidinate amidinate", 2],
    ["Al(amidinate)3", "Al", "amidinate amidinate amidinate", 2],
    // (trans, and cis of either hand)
    ["TiCl2(acac)2", "Ti", "acac acac Cl Cl", 3],
    ["SnCl2(acac)2", "Sn", "acac acac Cl Cl", 3],
    ["SnCl2(S2CNMe2)2", "Sn", "dtc dtc Cl Cl", 3],
    // (fac and mer, each of either hand: the two ends of each are not alike)
    ["Co(tfac)3", "Co", "tfac tfac tfac", 4],
    ["Al(tfac)3", "Al", "tfac tfac tfac", 4],
    ["Co(salicylaldehydate)3", "Co", "sal sal sal", 4],
    ["Al(ketoiminate)3", "Al", "acnac acnac acnac", 4],
    // (the chlorides across, like ends across or not; the chlorides beside each other, one pair of like ends across of either kind, or none, each of either hand)
    ["SnCl2(tfac)2", "Sn", "tfac tfac Cl Cl", 8],
    ["Pd(acac)2", "Pd", "acac acac", 1],
    ["Pt(tfac)2", "Pt", "tfac tfac", 2],
    ["PtCl2(acac)", "Pt", "acac Cl Cl", 1],
  ])("%s has as many texts as isomers", { timeout: measured(20000) }, (_, centre, groups, isomers) => {
    const texts = arrangements(centre, groups.split(" "), 4);
    expect(texts.map((t) => t.size)).toEqual(texts.map(() => 1));
    expect(new Set(texts.flatMap((t) => [...t])).size).toBe(isomers);
  });

  it("is found whole, however many like groups it has: so two drawings of it are one", () => {
    // (each more symmetrical once its chelates' ends are alike than a search of one way after another has steps for)
    const whole = (centre: string, groups: string) => {
      const next = numbers(3);
      const found = Array.from({ length: 5 }, () => identity(smilesUnplaced(complex(centre, groups.split(" "), null, next).smiles).input));
      return [found.every((f) => f.complete), new Set(found.map((f) => f.text)).size];
    };
    for (const centre of ["Co", "Al"]) for (const groups of ["hfac hfac hfac", "dbm dbm dbm", "tmhd tmhd tmhd"]) expect([centre, groups, ...whole(centre, groups)]).toEqual([centre, groups, true, 1]);
  });

  it("typed with no arrangement given, it is marked only where it has isomers", { timeout: measured(60000) }, async () => {
    const marked = async (centre: string, groups: string) => readMarks((await structureFromSmiles(complex(centre, groups.split(" "), null, numbers(3)).smiles, MENO))!).atoms.size > 0;
    expect(await marked("Al", "acac acac acac")).toBe(false);
    expect(await marked("Co", "acac acac acac")).toBe(false);
    expect(await marked("Fe", "dtc dtc dtc")).toBe(false);
    expect(await marked("Sn", "acac acac Cl Cl")).toBe(true);
    expect(await marked("Al", "tfac tfac tfac")).toBe(true);
  });

  it("typed with one given, it is drawn as that isomer", { timeout: measured(60000) }, async () => {
    const next = numbers(5);
    for (const [centre, groups] of [["Sn", "acac acac Cl Cl"], ["Co", "tfac tfac tfac"]] as const) {
      const all = groups.split(" ");
      const { ends } = complex(centre, all, null, next);
      const seen = new Map<string, string>();
      for (let n = 1; n <= 30; n++) {
        if (pairsMarked(`OH${n}`, ends.map((_, i) => i))!.some(([p, q]) => ends[p] === ends[q])) continue;
        const { smiles } = complex(centre, all, n, next);
        // (asked of its donors across alone: which of its two hands it is, is chem/shapesLaid.test.ts's)
        const { shaped: _hand, ...across } = smilesUnplaced(smiles).input;
        const text = identityText(across);
        if (seen.has(text)) continue;
        const { shaped: _drawnHand, ...drawnAcross } = identityInputOf((await structureFromSmiles(smiles, MENO))!).input;
        seen.set(text, identityText(drawnAcross));
      }
      expect(seen.size).toBe(2);
      for (const [typed, drawn] of seen) expect(drawn).toBe(typed);
    }
  });
});

/** Whether two SMILES are one structure. */
const same = (a: string, b: string) => identityText(smilesUnplaced(a).input) === identityText(smilesUnplaced(b).input);

describe("the donors of a delocalised ligand", () => {
  // (a methyl on one of its pyrroles, so that the two are no two orders of one graph: the N of rings 1 and 3 single, and those of rings 2 and 4)
  const PORPHYRIN = ["C12=C(C)C=C(N2%11)C=C3C=CC(=N3%12)C=C4C=CC(N4%13)=CC(=N5%14)C=CC5=C1", "C1(=N2%11)C(C)=CC2=CC3=CC=C(N3%12)C=C4C=CC(=N4%13)C=C5C=CC(N5%14)=C1"];

  it("are a porphyrin's four N, at a zinc as at a silicon of six bonds", () => {
    const [a, b] = PORPHYRIN;
    expect(same(`[Zn]%11%12%13%14.${a}`, `[Zn]%11%12%13%14.${b}`)).toBe(true);
    const lent = (ring: string) => ring.replace(/=N/g, "=[N+]");
    expect(same(`Cl[Si-2]%11%12%13%14Cl.${lent(a)}`, `Cl[Si-2]%11%12%13%14Cl.${lent(b)}`)).toBe(true);
  });

  it("are a carboxylate's two oxygens between two metals, alike or not", () => {
    expect(same("CC(=O[Rh](Cl)(Cl)Cl)O[Ir](Cl)(Cl)Cl", "CC(O[Rh](Cl)(Cl)Cl)=O[Ir](Cl)(Cl)Cl")).toBe(true);
    expect(same("CC(=O[Rh](Cl)(Cl)Cl)O[Ir](Cl)(Cl)Cl", "CC(=O[Rh](Cl)(Cl)Cl)O[Rh](Cl)(Cl)Cl")).toBe(false);
  });

  it("are two of one element: an O and an N drawn the other way stay two structures", () => {
    expect(same("CC1=O[Al](Cl)(Cl)(Cl)(Cl)N(C)C(C)=C1", "CC=1O[Al](Cl)(Cl)(Cl)(Cl)N(C)=C(C)C=1")).toBe(false);
    // (nor beside a ligand whose two oxygens do change places)
    const beside = (chelate: string) => `[Al-2]%11%12%13%14(Cl)Cl.CC(=[O+]%11)C=C(C)O%12.${chelate}`;
    expect(same(beside("CC(=[O+]%13)C=C(C)N%14C"), beside("CC(O%13)=CC(C)=[N+]%14C"))).toBe(false);
  });

  it("say how many of them there are, how many were drawn single and what charge they carry", () => {
    // (one charge more is another compound; and the same oxygens may be drawn single two or four at a time, two electrons apart)
    expect(same("CC1=[O+][Zn-](Cl)OC(C)=C1", "CC1=O[Zn-](Cl)OC(C)=C1")).toBe(false);
    const said = (smiles: string) => {
      const g = fromSmiles(smiles);
      return [...new Set(donorsShared(g, g).atoms.flatMap((a) => (a.el.startsWith("O~") ? [a.el] : [])))];
    };
    expect(said("CC1=[O+][Zn-](Cl)OC(C)=C1")).toEqual(["O~d2s1q1"]);
    expect(said("C1(=O[Zn]Cl)C(O[Zn]Cl)=C(O[Zn]Cl)C(O[Zn]Cl)=C1O[Zn]Cl")).toEqual(["O~d5s4q0"]);
  });

  it("are none where the ligand is on no metal: its tautomers are two structures, and with the metal one", () => {
    expect(same("CC(=O)C=C(CC)O", "CC(O)=CC(=O)CC")).toBe(false);
    expect(same("CC1=O[Zn](Cl)(Cl)OC(CC)=C1", "CC=1O[Zn](Cl)(Cl)O=C(CC)C=1")).toBe(true);
    // (nor beside one it is not bonded to: an amidinate as a counterion reads as it does alone, and bonded to it is one)
    const amidinates = ["CC(=NC)[N-]CC", "CC([N-]C)=NCC"];
    expect([same(amidinates[0], amidinates[1]), same(`[Zn+2].${amidinates[0]}`, `[Zn+2].${amidinates[1]}`)]).toEqual([false, false]);
    expect(same("CC1=[N+](C)[Zn-](Cl)(Cl)N1CC", "CC=1N(C)[Zn-](Cl)(Cl)[N+]=1CC")).toBe(true);
    // (nor on a boron of four bonds, no centre whose arrangement is read)
    expect(same("CC1=O[B](F)(F)OC(CC)=C1", "CC=1O[B](F)(F)O=C(CC)C=1")).toBe(false);
  });

  it("are none without a lone pair to give: an ester's OCH3, an amidine's N(CH3)2", () => {
    for (const smiles of ["CC1=[O+][Zn-2](Cl)(Cl)[O+]1C", "CC1=[N+](C)[Zn-2](Cl)(Cl)[N+]1(C)C"]) {
      const g = fromSmiles(smiles);
      expect(donorsShared(g, g), smiles).toBe(g);
    }
    const acetate = fromSmiles("CC1=[O+][Zn-2](Cl)(Cl)O1");
    expect(donorsShared(acetate, acetate).atoms.filter((a) => a.el.startsWith("O~")).length).toBe(2);
  });

  it("are none across a double bond that can be cis or trans, which one kind of bond would not say", () => {
    const run = (side: string) => `CC(=O[Zn]Cl)/C=C${side}CCO[Zn]Cl`;
    expect(same(run("/"), run("\\"))).toBe(false);
    const bridging = (side: string) => `CC(=O[Zn]Cl)/C=C(C)${side}O[Zn]Cl`;
    expect(same(bridging("/"), bridging("\\"))).toBe(false);
  });
});

describe("the oxygens of a main-group atom of six bonds", () => {
  /** An oxyanion marked with each @OH number in turn, `double` of its oxygens drawn =O and the others O-, whichever `next` takes. */
  const texts = (centre: string, oxygens: number, double: number, fluorines: number) => {
    const next = numbers(11);
    return Array.from({ length: 30 }, (_, i) => {
      const one = () => {
        const doubled = new Set(mixed(Array.from({ length: oxygens }, (_, k) => k), next).slice(0, double));
        const pieces = [...Array.from({ length: oxygens }, (_, k) => (doubled.has(k) ? `O=%${11 + k}` : `[O-]%${11 + k}`)), ...Array.from({ length: fluorines }, (_, k) => `F%${11 + oxygens + k}`)];
        return identityText(smilesUnplaced(`[${centre}@OH${i + 1}]%11%12%13%14%15%16.${mixed(pieces, next).join(".")}`).input);
      };
      return new Set(Array.from({ length: 5 }, one));
    });
  };

  it.each<[string, string, number, number, number, number]>([
    ["XeO6 4-", "Xe", 6, 2, 0, 1],
    ["IO6 5-", "I", 6, 1, 0, 1],
    ["IO3F3 2-", "I", 3, 1, 3, 2],
    ["IO2F4 -", "I", 2, 1, 4, 2],
  ])("%s is one structure an isomer, whichever is drawn =O", (_, centre, oxygens, double, fluorines, isomers) => {
    const all = texts(centre, oxygens, double, fluorines);
    expect(all.map((t) => t.size)).toEqual(all.map(() => 1));
    expect(new Set(all.flatMap((t) => [...t])).size).toBe(isomers);
  });
});
