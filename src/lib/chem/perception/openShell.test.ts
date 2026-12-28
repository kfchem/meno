// An unpaired electron drawn in a pi system is the system's, and so are the system's charges (./openShell): one text for the drawings of one
// compound, whatever order its atoms come in, and another for any other compound.
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { shuffled } from "../../layout/testdata/shuffled";
import { constitutionKey, identity, identityBefore, type IdentityAtom, type IdentityInput } from "../identity";

const VALENCE: Record<string, readonly number[]> = { B: [3], C: [4], N: [3], O: [2], P: [3, 5], S: [2, 4, 6] };
/** A drawing by its SMILES, each atom one or two bonds short of its valence with an unpaired electron or two: a pair is `pair`. */
function drawn(smiles: string, pair: "singlet" | "triplet" = "triplet"): IdentityInput {
  const g = smilesInput(smiles);
  const atoms = g.atoms.map((a, i): IdentityAtom => {
    const q = a.charge ?? 0;
    const used = (a.hs ?? 0) + g.bonds.reduce((n, b) => n + (b.a === i || b.b === i ? b.order : 0), 0) - (a.el === "C" ? -Math.abs(q) : a.el === "B" ? -q : q);
    const short = (VALENCE[a.el]?.find((v) => v >= used) ?? used) - used;
    return short === 1 ? { ...a, radical: "doublet" } : short === 2 ? { ...a, radical: pair } : a;
  });
  return { ...g, atoms };
}
const electrons = (g: IdentityInput) => g.atoms.filter((a) => a.radical).length;
/** The one text of these drawings, each in six numberings; and that the version before had as many texts as `before`. */
function one(drawings: readonly (string | IdentityInput)[], before?: number): string {
  const all = drawings.map((d) => (typeof d === "string" ? drawn(d) : d));
  expect(all.map(electrons)).toEqual(all.map(() => electrons(all[0])));
  const texts = new Set(all.flatMap((g) => [0, 1, 2, 3, 4, 5].map((k) => identity(k ? (shuffled(g, k * 7919) as IdentityInput) : g).text)));
  expect([...texts]).toHaveLength(1);
  if (before != null) expect(new Set(all.map((g) => identityBefore(g).text)).size).toBe(before);
  return [...texts][0];
}
const apart = (...texts: string[]) => expect(new Set(texts).size).toBe(texts.length);

describe("an unpaired electron in a pi system, one compound wherever it is drawn", () => {
  it.each<[string, readonly string[]]>([
    ["the radical cation of N,N-dimethyl-p-phenylenediamine: at NMe2, at NH2, in the ring", ["C[N+](C)C1=CC=C(N)C=C1", "CN(C)C1=CC=C([NH2+])C=C1", "C[N+](C)=C1C=C[C](N)C=C1", "CN(C)[C]1C=CC(=[NH2+])C=C1", "CN(C)C1=C[CH][C+](N)C=C1", "CN(C)[C+]1C=CC(N)=C[CH]1"]],
    ["p-benzosemiquinone's anion: at either oxygen, in the ring", ["[O]C1=CC=C([O-])C=C1", "[O-][C]1C=CC(=O)C=C1", "[O]C1=C[CH-]C(=O)C=C1"]],
    ["o-benzosemiquinone's anion", ["[O]C1=CC=CC=C1[O-]", "[O]C1=C([O-])C=CC=C1", "O=C1C=CC=C[C]1[O-]"]],
    ["benzyl: at CH2, ortho, para", ["[CH2]C1=CC=CC=C1", "C=C1C=CC=C[CH]1", "C=C1C=C[CH]C=C1"]],
    ["phenoxyl: at O, ortho, para", ["[O]C1=CC=CC=C1", "O=C1C=CC=C[CH]1", "O=C1C=C[CH]C=C1"]],
    ["but-2-enyl's two ends", ["CC=C[CH2]", "C[CH]C=C"]],
    ["penta-1,4-dienyl: at an end and in the middle", ["C=CC=C[CH2]", "C=C[CH]C=C"]],
    ["a ketyl, acetophenone's: C(.)-O(-), C(-)-O(.), in the ring", ["C[C]([O-])C1=CC=CC=C1", "C[C-]([O])C1=CC=CC=C1", "CC([O-])=C1C=C[CH]C=C1", "CC([O])=C1C=C[CH-]C=C1"]],
    ["TEMPO: N-O(.) and N(+.)-O(-)", ["CC1(C)CCCC(C)(C)N1[O]", "CC1(C)CCCC(C)(C)[N+]1[O-]"]],
    ["a peroxyl: O-O(.) and O(+.)-O(-)", ["CC(C)(C)O[O]", "CC(C)(C)[O+][O-]"]],
    ["an alpha-amino radical: C(.)-N and C(-)-N(+.)", ["CN(C)[CH2]", "C[N+](C)[CH2-]"]],
    ["a verdazyl: at any of its nitrogens", ["CC1=NN(C)C(=O)N(C)[N]1", "CC1=N[N+](C)C(=O)N(C)[N-]1", "C[C]1N=[N+](C)C(=O)N(C)[N-]1"]],
    ["a nitronyl nitroxide: at either oxygen, at nitrogen, its charges on its carbon", ["CC1(C)N([O])C(C)=[N+]([O-])C1(C)C", "CC1(C)[N+]([O-])=C(C)N([O])C1(C)C", "CC1(C)[N+]([O-])=C(C)[N+]([O-])C1(C)C", "CC1(C)[N+](=O)[C-](C)N([O])C1(C)C"]],
    ["carbazol-9-yl: at N and in a ring", ["[N]1C2=CC=CC=C2C2=CC=CC=C12", "N1=C2C=CC=C[C]2C2=CC=CC=C12", "N1=C2[CH]C=CC=C2C2=CC=CC=C12"]],
    ["methyl viologen's radical cation", ["C[N+]1=CC=C(C=C1)[C]1C=CN(C)C=C1", "C[N+]1C=CC(C=C1)=C1C=CN(C)C=C1", "CN1C=CC(C=C1)=C1C=C[N+](C)C=C1"]],
  ])("%s", (_, drawings) => {
    one(drawings);
    expect(new Set(drawings.map((s) => identityBefore(drawn(s)).text)).size).toBeGreaterThan(1);
  });

  it("a propargyl radical drawn as an allenyl, and the radical beside a nitrile or an azide's end likewise", () => {
    one(["C#C[CH2]", "[CH]=C=C"], 2);
    one(["CC(C)([CH]C#N)C", "CC(C)(C=C=[N])C"], 2);
  });

  it("a hole at a heteroatom with a double bond: pyridine's and acetone's radical cations", () => {
    one(["CC(C)=[O+]", "C[C+](C)[O]"], 2);
    one(["[N+]1=CC=CC=C1", "[CH]1[CH+]C=CC=N1"], 2);
  });

  it("a borane's radical anion, and a phosphorus's and a sulfur's radical cation, each with its rings", () => {
    one(["C[B-](C)C1=CC=CC=C1", "CB(C)[C-]1C=CC=C[CH]1", "C[B-](C)=C1C=C[CH]C=C1"]);
    one(["C[P+](C)C1=CC=CC=C1", "C[P+](C)=C1C=C[CH]C=C1"], 2);
    one(["C[S+]C1=CC=CC=C1", "C[S+]=C1C=C[CH]C=C1"], 2);
  });

  it("a sulfinyl radical, at sulfur or at oxygen; the oxygens of a sulfone beside a system are not of it", () => {
    one(["C[S]=O", "CS[O]"], 2);
    one(["[CH2]C1=CC=C(C=C1)S(C)(=O)=O", "C=C1C=C[C](C=C1)S(C)(=O)=O", "C=C1C=C[C](C=C1)[S+](C)([O-])=O"]);
  });
});

/** Whether `g` is written as the version before wrote it: its electron at the atom it is drawn on. */
const asDrawn = (g: IdentityInput) => identity(g).text === identityBefore(g).text;

describe("what stays another compound beside an unpaired electron in a pi system", () => {
  it("a distonic ion and its conventional isomer; the charge beyond an atom of four single bonds stays there", () => {
    const [methanol, distonic] = [one(["C[OH+]", drawn("C[OH+]")]), one(["[CH2][OH2+]"])];
    apart(methanol, distonic);
    expect([drawn("C[OH+]"), drawn("[CH2][OH2+]")].map(asDrawn)).toEqual([true, true]);
    apart(one(["[NH2+]C1=CC=CC=C1", "[NH2+]=C1C=CC=C[CH]1"]), one(["[NH3+]C1=CC=[C]C=C1"]), one(["[NH3+]C1=C[C]=CC=C1"]));
    // (a benzyl radical with a trimethylammonium group on its ring: the electron the ring's, the charge the nitrogen's)
    const held = one(["[CH2]C1=CC=C([N+](C)(C)C)C=C1", "C=C1C=C[C]([N+](C)(C)C)C=C1"], 2);
    expect(held).toContain("e1q0");
    expect(held).toMatch(/N\|1\|/);
    expect(one(["[O]C1=CC=C([S+](C)C)C=C1", "O=C1C=C[C]([S+](C)C)C=C1"], 2)).toMatch(/e1q0.*S\|1\|/s);
  });

  it("one unpaired electron, two on one atom, singlet or triplet, and two in one system", () => {
    const carbene = "C1=CC=CC=C1[C]C1=CC=CC=C1";
    const doublet = drawn(carbene);
    const once: IdentityInput = { ...doublet, atoms: doublet.atoms.map((a) => (a.radical ? { ...a, radical: "doublet" } : a)) };
    apart(one([carbene]), one([drawn(carbene, "singlet")]), one([once]));
    expect([doublet, drawn(carbene, "singlet"), once].map(asDrawn)).toEqual([true, true, false]);
    // (a nitrene on a ring whose other electron moves: the pair stays the nitrogen's)
    one(["[N]C1=CC=C([O])C=C1", "[N]C1=C[CH]C(=O)C=C1"], 2);
    // (trimethylenemethane, its two electrons its own; a quinone drawn with two, and with none)
    one(["C=C([CH2])[CH2]"]);
    apart(one(["[O]C1=CC=C([O])C=C1"]), one(["O=C1C=CC(=O)C=C1"]));
  });

  it("an electron on a metal and one on its ligand, which is one however it is drawn there", () => {
    const ligand = one(["[Zn]1OC2=CC=CC=C2[O+]1", "[Zn]1OC2=CC=C[CH]C2=[O+]1", "[Zn]1O[C]2C=CC=CC2=[O+]1"], 3);
    const metal = smilesInput("[Zn+]1OC2=CC=CC=C2O1");
    apart(ligand, one([{ ...metal, atoms: metal.atoms.map((a) => (a.el === "Zn" ? { ...a, radical: "doublet" as const } : a)) }]));
    // (a chelate of two like oxygens, either drawn double, and an electron in the ligand's own system: its bonds and donors are of that)
    one(["CC1=O[Zn]OC(C)=C1C1=CC=C([O])C=C1", "CC1=C(C2=CC=C([O])C=C2)C(C)=O[Zn]O1", "CC1=O[Zn]O[C](C)C1=C1C=CC(=O)C=C1"], 2);
  });

  it("an electron on the arm of a ring bound face-on is no electron of the ring", () => {
    const g = smilesInput("[CH2]C1=CC=CC1.[Fe]");
    const ring = [1, 2, 3, 4, 5];
    const atoms: IdentityAtom[] = [...g.atoms.map((a, i) => (i === 0 ? { ...a, radical: "doublet" as const } : i === 5 ? { ...a, hs: 1 } : a)), { el: "*", hs: 0, pi: ring }];
    const text = one([{ ...g, atoms, bonds: [...g.bonds, { a: 6, b: 7, order: 1 }] }]);
    expect(text).toContain("C.doublet|");
    expect(text).not.toContain("~e");
  });

  it("the neutral compound, its cation and its anion", () => {
    apart(one(["CN(C)C1=CC=C(N)C=C1"]), one(["C[N+](C)C1=CC=C(N)C=C1"]));
    apart(one(["[CH2]C1=CC=CC=C1"]), one(["[CH2+]C1=CC=CC=C1"]), one(["[CH2-]C1=CC=CC=C1"]));
    apart(one(["O=C1C=CC(=O)C=C1"]), one(["[O]C1=CC=C([O-])C=C1"]), one(["[O-]C1=CC=C([O-])C=C1"]), one(["[O]C1=CC=C(O)C=C1"]), one(["[OH+]C1=CC=C(O)C=C1"]));
  });

  it("two tautomeric radicals: phenoxyl and the three hydroxyphenyls", () => {
    apart(one(["[O]C1=CC=CC=C1"]), one(["[C]1=CC=CC=C1O"]), one(["OC1=C[C]=CC=C1"]), one(["OC1=CC=[C]C=C1"]));
  });

  it("an electron in the plane of its atom's own double bond stays there: a phenyl's, a vinyl's, an acyl's, an iminyl's, an alkynyl's", () => {
    for (const s of ["[C]1=CC=CC=C1", "C=[CH]", "C[C]=O", "CC(C)=[N]", "C#[C]", "C[C]=C(C)C1=CC=CC=C1"]) expect([s, asDrawn(drawn(s))]).toEqual([s, true]);
    apart(one(["CC1=CC=[C]C=C1"]), one(["CC1=C[C]=CC=C1"]), one(["CC1=[C]C=CC=C1"]), one(["[CH2]C1=CC=CC=C1"]));
    // (and beside another in the ring's pi system each is its own: the phenyl radical of a phenolate, and the phenoxyl with an anion in its ring's plane)
    const phenyl = one(["[O-]C1=CC=[C]C=C1"]);
    const phenoxyl = one(["[O]C1=CC=[C-]C=C1", "O=C1C=C[C-]=C[CH]1"], 2);
    expect(phenoxyl).toContain("e1q0");
    apart(phenyl, phenoxyl, one(["[O]C1=CC=[C]C=C1", "O=C1C=C[C]=C[CH]1"], 2));
  });

  it("a cis or trans stated in the system, and one not stated, whichever atom the electron is drawn on", () => {
    apart(one(["C/C=C/[CH2]"]), one(["C/C=C\\[CH2]"]), one(["CC=C[CH2]", "C[CH]C=C"]));
    const stilbene = (side: string) => one([`[NH2+]C1=CC=C(C=C1)/C=C${side}C1=CC=CC=C1`, `[NH2+]=C1C=C[C](C=C1)/C=C${side}C1=CC=CC=C1`], 2);
    apart(stilbene("/"), stilbene("\\"), one(["[NH2+]C1=CC=C(C=C1)C=CC1=CC=CC=C1", "[NH2+]=C1C=CC(C=C1)=C[CH]C1=CC=CC=C1"], 2));
  });

  it("an allene's hand stated beside an electron, a biaryl's in its system, and a phosphorus's", () => {
    const allene = (at: string) => one([`CC([O])=[C${at}]=CC`]);
    apart(allene("@"), allene("@@"), one(["CC([O])=C=CC"]));
    // (2-hydroxy-2',6-dimethyl-6'-methoxybiphenyl's radical cation, at either oxygen: the axis is the bond between atoms 7 and 8)
    const biaryl = (sense?: 1 | -1) => {
      const drawings = ["CC1=CC=CC([OH+])=C1C1=C(C)C=CC=C1OC", "CC1=CC=CC(O)=C1C1=C(C)C=CC=C1[O+]C"].map((s) => drawn(s));
      return one(drawings.map((g) => (sense ? { ...g, axes: [{ atoms: [7, 8] as const, refs: [1, 9] as const, sense }] } : g)), 2);
    };
    apart(biaryl(1), biaryl(-1), biaryl());
    const phosphine = (at: string) => one([`C[P${at}](CC)C1=CC=C([O])C=C1`, `C[P${at}](CC)[C]1C=CC(=O)C=C1`], 2);
    apart(phosphine("@"), phosphine("@@"), one(["CP(CC)C1=CC=C([O])C=C1"]));
  });

  it("two electrons in two systems that do not touch: each its own, with its own charge", () => {
    const bridged = one(["[O]C1=CC=C(C=C1)CCC1=CC=C([O])C=C1", "[O]C1=CC=C(C=C1)CC[C]1C=CC(=O)C=C1", "O=C1C=C[C](C=C1)CC[C]1C=CC(=O)C=C1"], 3);
    apart(bridged, one(["[O]C1=CC=C(C=C1)C=CC1=CC=C([O])C=C1"]));
    // (a semiquinone's anion joined to a methylated phenoxyl, and the phenoxyl of a methylated one's: the charge is one system's)
    apart(one(["[O-]C1=CC(CCC2=CC=C([O])C(C)=C2)=CC=C1[O]"]), one(["[O]C1=CC(CCC2=CC=C([O-])C(C)=C2)=CC=C1[O]"]));
  });

  it("a radical of one atom alone, and one Meno does not share: as they were", () => {
    for (const s of ["[CH3]", "CC(C)(C)[O]", "C[NH]", "C[Si](C)C"]) expect([s, asDrawn(drawn(s))]).toEqual([s, true]);
    expect(identity(drawn("CC(C)(C)[O]")).text).toContain("O.doublet");
  });

  it("the key of a constitution alone goes by the same form", () => {
    expect(constitutionKey(drawn("[CH2]C1=CC=CC=C1"))).toBe(constitutionKey(drawn("C=C1C=C[CH]C=C1")));
    expect(constitutionKey(drawn("C/C=C/[CH2]"))).toBe(constitutionKey(drawn("C[CH]C=C")));
  });
});
