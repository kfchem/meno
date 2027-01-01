import { describe, expect, it } from "vitest";
import { heavyOrbits } from "../../../ui/features/Workspace/chem/atomMap";
import { identityInputOf } from "../../../ui/features/Workspace/chem/identityOf";
import { drawnFromSmiles } from "../../../ui/features/Workspace/utils/smilesDrawn";
import { classNumbers, handsDrawn, handsInSpace, moleculeLocants, threeFirst } from "./classLocants";
import { CLASS_SKELETONS } from "./classSkeletons";
import { locants, type Locant } from "./locants";

/**
 * The numbers of natural products by their class (docs/ATOM-MAPPING.md, *A natural product's own numbers*). Each compound is written with
 * the number the literature gives each atom as its map number, set down before the program was asked: 101 is 1', and an atom written with
 * none shows none.
 */
const KNOWN: readonly (readonly [string, string])[] = [
  ["quinine", "CO[C:106]1=[CH:105][C:110]2=[C:104]([CH:103]=[CH:102][N:101]=[C:109]2[CH:108]=[CH:107]1)[C@H:9]([C@@H:8]3[CH2:7][C@@H:4]4[CH2:5][CH2:6][N:1]3[CH2:2][C@@H:3]4[CH:10]=[CH2:11])O"],
  ["taxol", "[CH3:18][C:12]1=[C:11]2[C@H:10]([C:9](=O)[C@@:8]3([C@H:7]([CH2:6][C@@H:5]4[C@:4]([C@H:3]3[C@@H:2]([C@@:1]([C:15]2(C)C)([CH2:14][C@@H:13]1OC(=O)[C@@H]([C@H](C5=CC=CC=C5)NC(=O)C6=CC=CC=C6)O)O)OC(=O)C7=CC=CC=C7)([CH2:20]O4)OC(=O)C)O)[CH3:19])OC(=O)C"],
  ["morphine", "C[N:17]1[CH2:16][CH2:15][C@:13]23[C@@H:14]4[C@H:9]1[CH2:10][C:11]5=[C:12]2[C:4](=[C:3]([CH:2]=[CH:1]5)O)O[C@H:5]3[C@H:6]([CH:7]=[CH:8]4)O"],
  ["cholesterol", "[CH3:21][C@H:20]([CH2:22][CH2:23][CH2:24][CH:25](C)C)[C@H:17]1[CH2:16][CH2:15][C@@H:14]2[C@@:13]1([CH2:12][CH2:11][C@H:9]3[C@H:8]2[CH2:7][CH:6]=[C:5]4[C@@:10]3([CH2:1][CH2:2][C@@H:3]([CH2:4]4)O)[CH3:19])[CH3:18]"],
  ["cholesterol, drawn flat", "[CH3:21][CH:20]([CH2:22][CH2:23][CH2:24][CH:25](C)C)[CH:17]1[CH2:16][CH2:15][CH:14]2[C:13]1([CH2:12][CH2:11][CH:9]3[CH:8]2[CH2:7][CH:6]=[C:5]4[C:10]3([CH2:1][CH2:2][CH:3]([CH2:4]4)O)[CH3:19])[CH3:18]"],
  ["testosterone", "[CH3:18][C@:13]12[CH2:12][CH2:11][C@H:9]3[C@H:8]([C@@H:14]1[CH2:15][CH2:16][C@@H:17]2O)[CH2:7][CH2:6][C:5]4=[CH:4][C:3](=O)[CH2:2][CH2:1][C@:10]34[CH3:19]"],
  ["testosterone's mirror image", "[CH3:18][C@@:13]12[CH2:12][CH2:11][C@@H:9]3[C@@H:8]([C@H:14]1[CH2:15][CH2:16][C@H:17]2O)[CH2:7][CH2:6][C:5]4=[CH:4][C:3](=O)[CH2:2][CH2:1][C@@:10]34[CH3:19]"],
  ["estradiol", "[CH3:18][C@:13]12[CH2:12][CH2:11][C@H:9]3[C@H:8]([C@@H:14]1[CH2:15][CH2:16][C@@H:17]2O)[CH2:7][CH2:6][C:5]4=[C:10]3[CH:1]=[CH:2][C:3](=[CH:4]4)O"],
  ["progesterone", "[CH3:21][C:20](=O)[C@H:17]1[CH2:16][CH2:15][C@@H:14]2[C@@:13]1([CH2:12][CH2:11][C@H:9]3[C@H:8]2[CH2:7][CH2:6][C:5]4=[CH:4][C:3](=O)[CH2:2][CH2:1][C@:10]34[CH3:19])[CH3:18]"],
  ["cortisol", "[CH3:19][C@:10]12[CH2:1][CH2:2][C:3](=O)[CH:4]=[C:5]1[CH2:6][CH2:7][C@@H:8]3[C@@H:9]2[C@H:11]([CH2:12][C@:13]4([C@H:14]3[CH2:15][CH2:16][C@@:17]4([C:20](=O)[CH2:21]O)O)[CH3:18])O"],
  ["strychnine", "[CH2:17]1[CH2:18][N:19]2[CH2:20][C:21]3=[CH:22][CH2:23][O:24][C@H:12]4[CH2:11][C:10](=O)[N:9]5[C@H:8]6[C@H:13]4[C@H:14]3[CH2:15][C@H:16]2[C@@:7]61[C:6]7=[CH:1][CH:2]=[CH:3][CH:4]=[C:5]75"],
  ["yohimbine", "COC(=O)[C@H:16]1[C@H:17]([CH2:18][CH2:19][C@@H:20]2[C@@H:15]1[CH2:14][C@H:3]3[C:2]4=[C:7]([CH2:6][CH2:5][N:4]3[CH2:21]2)[C:8]5=[CH:9][CH:10]=[CH:11][CH:12]=[C:13]5[NH:1]4)O"],
  ["cocaine", "[CH3:9][N:8]1[C@H:5]2[CH2:6][CH2:7][C@@H:1]1[C@H:2]([C@H:3]([CH2:4]2)OC(=O)C3=CC=CC=C3)C(=O)OC"],
  ["LSD", "CCN(CC)C(=O)[C@H:8]1[CH2:7][N:6]([C@@H:5]2[CH2:4][C:3]3=[CH:2][NH:1][C:15]4=[CH:14][CH:13]=[CH:12][C:11](=[C:16]34)[C:10]2=[CH:9]1)C"],
  ["betulin", "[CH3:30][C:20](=[CH2:29])[C@@H:19]1[CH2:21][CH2:22][C@:17]2([C@H:18]1[C@H:13]3[CH2:12][CH2:11][C@@H:9]4[C@:10]5([CH2:1][CH2:2][C@@H:3]([C:4]([C@@H:5]5[CH2:6][CH2:7][C@:8]4([C@@:14]3([CH2:15][CH2:16]2)[CH3:27])[CH3:26])(C)C)O)[CH3:25])[CH2:28]O"],
  ["ursolic acid", "[CH3:30][C@@H:20]1[CH2:21][CH2:22][C@@:17]2([CH2:16][CH2:15][C@@:14]3([C:13](=[CH:12][CH2:11][C@H:9]4[C@:8]3([CH2:7][CH2:6][C@@H:5]5[C@@:10]4([CH2:1][CH2:2][C@@H:3]([C:4]5(C)C)O)[CH3:25])[CH3:26])[C@@H:18]2[C@H:19]1[CH3:29])[CH3:27])[C:28](=O)O"],
  ["lanosterol", "[CH3:21][C@H:20]([CH2:22][CH2:23][CH:24]=[C:25](C)C)[C@H:17]1[CH2:16][CH2:15][C@@:14]2([C@@:13]1([CH2:12][CH2:11][C:9]3=[C:8]2[CH2:7][CH2:6][C@@H:5]4[C@@:10]3([CH2:1][CH2:2][C@@H:3]([C:4]4(C)C)O)[CH3:19])[CH3:18])[CH3:30]"],
  ["camphor", "C[C:7]1(C)[CH:4]2[CH2:5][CH2:6][C:1]1([CH3:10])[C:2](=O)[CH2:3]2"],
];

const said = (l: Locant | null | undefined) => (!l ? 0 : l.base.endsWith("'") ? 100 + parseInt(l.base, 10) : Number(l.sup ? `${l.base}.${l.sup}` : l.base));

/** A structure drawn from a SMILES, as the page hands it to the numbering, with the numbers written on its atoms. */
function drawn(smiles: string) {
  const model = drawnFromSmiles(smiles);
  // (the drawing keeps no map number: they are read from the text, whose atoms it has in their order, then any hydrogen it draws)
  const written = [...smiles.matchAll(/\[[^\]]*\]|Cl|Br|[BCNOPSFIbcnops]/g)].map(([w]) => Number(/:(\d+)\]/.exec(w)?.[1] ?? 0));
  const maps = model.atoms.map((_, i) => written[i] ?? 0);
  const { input } = identityInputOf(model);
  const atoms = input.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), hs: a.hs }));
  const bonds = input.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order }));
  return { maps, input: { atoms, bonds, orbits: heavyOrbits({ atoms, bonds }) }, hands: handsDrawn(input) };
}

/** The numbers written on a SMILES's atoms, and those found. */
function both(smiles: string) {
  const d = drawn(smiles);
  return { known: d.maps, found: moleculeLocants(d.input, d.hands).locant.map(said) };
}

describe("a natural product's numbers", () => {
  it.each(KNOWN)("%s has its class's", (_name, smiles) => {
    const { known, found } = both(smiles);
    expect(found).toEqual(known);
  });

  it("are as many skeletons as are read, each numbering itself", () => {
    expect(CLASS_SKELETONS.length).toBe(60);
    for (const [name, , atoms, bonds] of CLASS_SKELETONS) {
      const words = atoms.split(" ").map((w) => w.split(":"));
      const at = new Map(words.map(([n], i) => [n, i]));
      const input = {
        atoms: words.map(([, el]) => ({ el: el ?? "C" })),
        bonds: bonds.split(" ").map((w) => ({ a: at.get(w.split(/[-=]/)[0])!, b: at.get(w.split(/[-=]/)[1])!, order: w.includes("=") ? 2 : 1 })),
      };
      expect(classNumbers(input)?.size, name).toBe(words.length);
    }
  });

  it("tell a ring's two methyls apart by the hand drawn there, in either mirror image: hederagenin's CH2OH on C4, an R centre, is C23", () => {
    const right = "C[C@]12CC[C@@H]([C@@]([C@@H]1CC[C@@]3([C@@H]2CC=C4[C@]3(CC[C@@]5([C@H]4CC(CC5)(C)C)C(=O)O)C)C)(C)CO)O";
    for (const s of [right, right.replace(/@@?/g, (x) => (x === "@" ? "@@" : "@"))]) {
      // (the last four atoms written: the methyl on C4, the CH2OH and its O, the O on C3)
      expect(both(s).found.slice(30, 34)).toEqual([24, 23, 0, 0]);
    }
    expect(both(right.replace(/@/g, "")).found.slice(30, 34)).toEqual([0, 0, 0, 0]);
  });

  it("lead the order Renumber atoms numbers by: quinine's 1 to 11, then 1' to 10', then the two O and the CH3", () => {
    const d = drawn(KNOWN[0][1]);
    const r = moleculeLocants(d.input, d.hands);
    expect(r.order.map((a) => said(r.locant[a]))).toEqual([...Array.from({ length: 11 }, (_, i) => i + 1), ...Array.from({ length: 10 }, (_, i) => i + 101), 0, 0, 0]);
    expect(r.own).toEqual([]);
  });

  it("say the same as its atoms stand in 3D: the volume at each centre, whichever way the axes are", () => {
    const places = [[0, 0, 0], [1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(([x, y, z]) => ({ x, y, z }));
    const t = handsInSpace(places, [1, 2, 3, 4].map((b) => ({ a: 0, b }))).get(0)!;
    expect(threeFirst(t, [1, 2, 3])).toBe(t.volume);
    expect(threeFirst(t, [2, 1, 3])).toBe(-t.volume);
    expect(threeFirst(t, [1, 2, 4])).toBe(-t.volume);
    expect(threeFirst(t, [1, 2, 9])).toBeNull();
  });

  it.each([
    ["a bridge of two carbons across it (gonane, ring A)", "C1CC2CCC3C(C2C4C1CCC4)CCC56CCC(CC5)C36"],
    ["it lying in less than two thirds of a larger system (carane in phorbol)", "CC1=CC2C(C1=O)(CC(=CC3C2(C(C(C4(C3C4(C)C)O)O)C)O)CO)O"],
    ["a bond of two of its atoms that closes a ring of four (bornane's 8 and 10)", "CC12C3CCC1(CC3)CC2"],
    ["it there twice: two steroids in one ester, one with an OH more", "CC12CCC3C(CCC4=CC(=O)CCC34C)C1CCC2OC(=O)CCC(=O)OC1CCC2C3CCC4=CC(=O)CCC4(C)C3C(O)CC12C"],
    ["it on two sets of atoms of one system, from either end", "C1CCC2C1CCC1C2CCC2C1CCC1CCCC21"],
  ])("are not given with %s", (_why, s) => {
    expect(classNumbers(drawn(s).input)).toBeNull();
  });

  it("are given with a ring of three closed between two atoms of it: cycloartenol's 9,19-cyclo", () => {
    const d = drawn("CC(CCC=C(C)C)C1CCC2(C1(CCC34C2CCC5C3(C4)CCC(C5(C)C)O)C)C");
    expect([...classNumbers(d.input)!].filter(([, l]) => ["3", "9", "19"].includes(l?.base ?? "")).length).toBe(3);
  });

  it("are given one way round where the molecule is the same either way: tropine's, all but the O", () => {
    expect(both("CN1C2CCC1CC(O)C2").found.filter((n) => n).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("are the lowest for a heteroatom, then for a double bond, where a ring may go either way round: 6-methylborneol, 5-methylborn-2-ene", () => {
    expect(both("CC1(C)C2CC(O)C1(C)C(C)C2").found).toEqual([0, 7, 0, 4, 3, 2, 0, 1, 10, 6, 0, 5]);
    expect(both("CC1(C)C2CC(C)C1(C)C(O)C2").found).toEqual([0, 7, 0, 4, 5, 6, 0, 1, 10, 2, 0, 3]);
    expect(both("CC1(C)C2C=CC1(C)CC2C").found).toEqual([0, 7, 0, 4, 3, 2, 1, 10, 6, 5, 0]);
  });

  it("are not asked of a drug with no such skeleton: its numbers are its systematic parent's", () => {
    for (const s of [
      "CC(=O)Oc1ccccc1C(=O)O", "CC(C)Cc1ccc(cc1)C(C)C(=O)O", "Cn1cnc2c1c(=O)n(C)c(=O)n2C", "CN1C(=O)CN=C(c2ccccc2)c2cc(Cl)ccc12", "CC1(C)SC2C(NC(=O)Cc3ccccc3)C(=O)N2C1C(=O)O",
      "CCN(CC)CCCC(C)Nc1ccnc2cc(Cl)ccc12", "CC(=O)CC(c1ccccc1)C1=C(O)c2ccccc2OC1=O", "COc1ccc2[nH]c(nc2c1)S(=O)Cc1ncc(C)c(OC)c1C", "CN1CCC(CC1)=C1c2ccccc2CCc2cccnc12", "NC12CC3CC(CC(C3)C1)C2", "CC1(C)C2CCC(C)(C2)C1=O",
    ]) {
      const d = drawn(s);
      expect(classNumbers(d.input, d.hands), s).toBeNull();
      expect(moleculeLocants(d.input, d.hands), s).toEqual(locants(d.input, 2));
    }
  });
});
