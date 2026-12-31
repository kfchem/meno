import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { shuffled } from "../../layout/testdata/shuffled";
import { measured } from "../../../testing/timeouts";
import { hydrogensWritten } from "../testdata/hydrogensWritten";
import { canonicalSearched, symmetryOrbits, type SymmetryInput } from "./symmetry";

const TBU3P = "P(C(C)(C)C)(C(C)(C)C)C(C)(C)C";
const GLUCOSE = "[C@H]3[C@H](O)[C@@H](O)[C@H](O[C@@H]3CO)O";
/** D-Val, L-Lac, L-Val and D-Hiv, three times over in a ring. */
const VALINOMYCIN =
  "CC(C)[C@@H]1NC(=O)[C@H](C)OC(=O)[C@@H](C(C)C)NC(=O)[C@@H](C(C)C)OC(=O)[C@H](C(C)C)NC(=O)[C@H](C)OC(=O)[C@@H](C(C)C)NC(=O)[C@@H](C(C)C)OC(=O)[C@H](C(C)C)NC(=O)[C@H](C)OC(=O)[C@@H](C(C)C)NC(=O)[C@@H](C(C)C)OC1=O";
/**
 * Molecules, and how many kinds of atoms each has, counted by hand from its constitution and its centres: of all atoms with every
 * hydrogen written, and of its carbons.
 */
const KNOWN: [name: string, smiles: string, atoms: number, carbons: number][] = [
  ["ethane", "CC", 2, 1],
  ["neopentane", "CC(C)(C)C", 3, 2],
  ["cyclohexane", "C1CCCCC1", 2, 1],
  ["cyclooctane", "C1CCCCCCC1", 2, 1],
  ["cyclodecane", "C1CCCCCCCCC1", 2, 1],
  // (mirrored end to end: six CH2 or CH3, and their hydrogens)
  ["dodecane", "CCCCCCCCCCCC", 12, 6],
  // (CH and CH2, and their hydrogens)
  ["adamantane", "C1C2CC3CC1CC(C2)C3", 4, 2],
  ["tetramethylsilane", "C[Si](C)(C)C", 3, 1],
  ["tetrakis(trimethylsilyl)silane", "C[Si](C)(C)[Si]([Si](C)(C)C)([Si](C)(C)C)[Si](C)(C)C", 4, 1],
  // (Pd, P, the quaternary carbon, the methyl and its hydrogens)
  ["Pd(PtBu3)2", `[Pd](<-${TBU3P})<-${TBU3P}`, 5, 2],
  ["tri-tert-butylmethanol", "OC(C(C)(C)C)(C(C)(C)C)C(C)(C)C", 6, 3],
  // (one glucose: C1 to C6; O2 to O6 and the one between two rings, O4 and O1 being one; H1 to H5, the two on C6, and three OH)
  ["beta-cyclodextrin", `OC[C@H]1O[C@@H]2O${GLUCOSE.repeat(6)}[C@H]1[C@H](O)[C@H]2O`, 20, 6],
  // (a third of the ring: 15 carbons, each isopropyl's methyls alike; two N, six O; two NH, four alpha H, three isopropyl CH, four kinds of CH3)
  ["valinomycin", VALINOMYCIN, 36, 15],
  ["dodecahedrane", "C12C3C4C5C1C6C7C2C8C3C9C4C1C5C6C2C7C8C9C12", 2, 1],
];
const written = (smiles: string) => hydrogensWritten(smilesInput(smiles));
const kinds = (g: SymmetryInput, of: (el: string) => boolean = () => true) => {
  const { orbit, complete } = symmetryOrbits(g);
  expect(complete).toBe(true);
  return new Set(orbit.filter((_, i) => of(g.atoms[i].el))).size;
};

/** Whether `s` takes `g` onto itself: each atom onto one alike, each bond onto a bond of its order, each centre onto one set the same. */
function keeps(g: SymmetryInput, s: readonly number[]): boolean {
  const bonds = new Set(g.bonds.flatMap((b) => [`${b.a},${b.b},${b.order}`, `${b.b},${b.a},${b.order}`]));
  const odd = (from: readonly number[], to: readonly number[]) => {
    const p = from.map((x) => to.indexOf(x));
    return p.some((x) => x < 0) ? NaN : p.reduce((n, x, i) => n + p.slice(i + 1).filter((y) => y < x).length, 0) % 2 ? -1 : 1;
  };
  return (
    new Set(s).size === g.atoms.length &&
    g.bonds.every((b) => bonds.has(`${s[b.a]},${s[b.b]},${b.order}`)) &&
    g.atoms.every(({ el, charge, tetra }, a) => {
      const to = g.atoms[s[a]];
      if (el !== to.el || (charge ?? 0) !== (to.charge ?? 0) || !tetra !== !to.tetra) return false;
      return !tetra || Math.sign(tetra.volume) * odd(tetra.neighbours.map((m) => (m < 0 ? m : s[m])), to.tetra!.neighbours) === Math.sign(to.tetra!.volume);
    })
  );
}

describe("a molecule's symmetry with every hydrogen written as an atom", () => {
  it.each(KNOWN)("%s: its atoms are of the kinds counted by hand, its search whole", (_name, smiles, atoms, carbons) => {
    const g = written(smiles);
    expect([kinds(g), kinds(g, (el) => el === "C")]).toEqual([atoms, carbons]);
    expect(kinds(smilesInput(smiles), (el) => el === "C")).toBe(carbons);
  });

  it("cyclooctane's eight C-C bonds are one, each the same from both its ends; dodecane's middle bond alone is", () => {
    // (each bond as a way from one end to the other: those the symmetries take onto each other)
    const ways = (smiles: string) => {
      const g = written(smiles);
      const { automorphisms } = symmetryOrbits(g);
      const all = g.bonds.filter((b) => g.atoms[b.a].el === "C" && g.atoms[b.b].el === "C").flatMap(({ a, b }) => [`${a},${b}`, `${b},${a}`]);
      const root = new Map(all.map((w) => [w, w]));
      const find = (w: string): string => (root.get(w) === w ? w : find(root.get(w)!));
      for (const s of automorphisms) for (const w of all) root.set(find(w), find(w.split(",").map((x) => s[+x]).join()));
      const both = all.filter((w, k) => k % 2 === 0 && find(w) === find(all[k + 1])).length;
      return { bonds: all.length / 2, kinds: new Set(all.map(find)).size, both };
    };
    expect(ways("C1CCCCCCC1")).toEqual({ bonds: 8, kinds: 1, both: 8 });
    // (five bonds on each side of the middle one, each two ways: ten kinds, and the middle one's)
    expect(ways("CCCCCCCCCCCC")).toEqual({ bonds: 11, kinds: 11, both: 1 });
  });

  it("is told by symmetries that each take the molecule onto itself, its centres too", { timeout: measured(700) }, () => {
    for (const [name, smiles] of KNOWN) for (const g of [smilesInput(smiles), written(smiles)]) expect([name, symmetryOrbits(g).automorphisms.filter((s) => !keeps(g, s))]).toEqual([name, []]);
  });

  it("is one text, and the same kinds, in ten orders of the atoms", { timeout: measured(700) }, () => {
    for (const [name, smiles, atoms] of KNOWN) {
      const g = written(smiles);
      const found = [g, ...Array.from({ length: 10 }, (_, k) => shuffled(g, (k + 1) * 7919))].map((x) => ({ ...canonicalSearched(x), kinds: kinds(x) }));
      expect([name, new Set(found.map((f) => f.text)).size, new Set(found.map((f) => f.kinds))]).toEqual([name, 1, new Set([atoms])]);
    }
  });

  it("takes few of the steps it has: none of these is near being cut", () => {
    for (const [name, smiles] of KNOWN) {
      const g = written(smiles);
      const { steps, complete } = canonicalSearched(g);
      expect([name, complete, steps < (200 + 20 * g.atoms.length) / 10]).toEqual([name, true, true]);
    }
  });

  it("takes no step for the hydrogens on one atom: as many as with them counted", () => {
    // (but for methyls on one atom, alike by themselves only while their hydrogens are counted)
    for (const name of ["ethane", "cyclohexane", "cyclooctane", "cyclodecane", "dodecane", "adamantane", "beta-cyclodextrin", "dodecahedrane"]) {
      const smiles = KNOWN.find(([n]) => n === name)![1];
      expect([name, canonicalSearched(written(smiles)).steps]).toEqual([name, canonicalSearched(smilesInput(smiles)).steps]);
    }
  });

  it("does not try one after another atoms alike on one atom, where those on another are alike to them", () => {
    // (1,1,2,2-tetrabromoethane: of its four bromines the first is taken, then one of the two across, and the ends are told alike)
    expect(canonicalSearched(smilesInput("BrC(Br)C(Br)Br")).steps).toBe(2);
  });

  it("tells a mirror image from its like: two (S)-alanines are ten kinds of atoms, an (S) and an (R) twenty", () => {
    // (C, CH, CH3; N; O, OH; and hydrogens on N, C, CH3 and O)
    expect(kinds(written("C[C@H](N)C(=O)O"))).toBe(10);
    expect(kinds(written("C[C@H](N)C(=O)O.C[C@H](N)C(=O)O"))).toBe(10);
    expect(kinds(written("C[C@H](N)C(=O)O.C[C@@H](N)C(=O)O"))).toBe(20);
    expect(canonicalSearched(written("C[C@H](N)C(=O)O")).text).not.toBe(canonicalSearched(written("C[C@@H](N)C(=O)O")).text);
  });

  it("keeps an isotope apart: one deuterium leaves cyclooctane five kinds of carbon, ethane two", () => {
    const labelled = (smiles: string) => {
      const g = written(smiles);
      const at = g.atoms.findIndex((a) => a.el === "H");
      return { ...g, atoms: g.atoms.map((a, i) => (i === at ? { ...a, el: "2H" } : a)) };
    };
    // (the CHD and the CH2 across from it, three pairs between; a kind of hydrogen on each, and the deuterium)
    expect([kinds(labelled("C1CCCCCCC1"), (el) => el === "C"), kinds(labelled("C1CCCCCCC1"))]).toEqual([5, 11]);
    expect(kinds(labelled("CC"))).toBe(5);
  });

  it("writes a sense set at an atom of three alike one way, whichever it is given as", () => {
    // (a made-up one, for what the search does with it: a turn about CF3-CCl3's bond, by one F and one Cl. Which is which of the three
    //  is nobody's to say, so both senses are one structure, and the swap of two of them is not known beforehand to keep the sense)
    const text = (sense: 1 | -1) =>
      canonicalSearched({
        atoms: ["C", "C", "F", "F", "F", "Cl", "Cl", "Cl"].map((el) => ({ el, hs: 0 })),
        bonds: [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [1, 6], [1, 7]].map(([a, b]) => ({ a, b, order: 1 })),
        axes: [{ atoms: [0, 1], refs: [3, 6], sense }],
      }).text;
    expect(text(1)).toBe(text(-1));
  });

  it("goes atom by atom, and stops, where it is asked for what an older file says", () => {
    // (the text a search came to that ran out of steps is that file's word for the structure: utils/cutKeysSettled.test.ts opens one)
    const g = written("C1CCCCCCC1");
    expect(canonicalSearched(g).complete).toBe(true);
    expect(canonicalSearched({ ...g, atomByAtom: true }).complete).toBe(false);
  });

  it("keeps apart two hydrogens a configuration names, or two donors of a metal whose places are given", () => {
    const g = written("FCCl");
    expect(kinds(g)).toBe(4);
    const [f, c, cl, h, k] = [0, 1, 2, 3, 4];
    const named: SymmetryInput = { ...g, atoms: g.atoms.map((a, i) => (i === c ? { ...a, tetra: { neighbours: [f, cl, h, k], volume: 1 } } : a)) };
    expect(kinds(named)).toBe(5);
    expect(symmetryOrbits(named).automorphisms).toEqual([]);
    // (a chlorine across from a bromine is not one across from an iodine; nor is a bipyramid's at its apex one round its middle)
    const metal = (els: string[], more: Partial<SymmetryInput>): SymmetryInput => ({ atoms: els.map((el) => ({ el, hs: 0 })), bonds: els.slice(1).map((_, i) => ({ a: 0, b: i + 1, order: 1 })), ...more });
    expect(kinds(metal(["Pt", "Cl", "Cl", "Br", "I"], {}))).toBe(4);
    expect(kinds(metal(["Pt", "Cl", "Cl", "Br", "I"], { arrangements: [{ metal: 0, pairs: [[1, 3], [2, 4]] }] }))).toBe(5);
    expect(kinds(metal(["P", "F", "F", "F", "Cl", "Cl"], {}))).toBe(3);
    expect(kinds(metal(["P", "F", "F", "F", "Cl", "Cl"], { shaped: [{ metal: 0, shape: "TBPY-5", sites: [1, 2, 3, 4, 5] }] }))).toBe(4);
  });
});
