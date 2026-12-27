/**
 * Nothing a formula writes is left out of what it is drawn as (docs/CTFILE.md): the formulas chemists type for catalysts and salts, each
 * with its atoms and charge counted by hand - drawn as all of them, or words. And the ions written in brackets, with the salts of them.
 */
import { describe, expect, it } from "vitest";
import { abbreviationOf, abbreviationStructure } from "./abbreviations";
import { chargedBrackets } from "./formula";
import { atomsHeld, holdsFormula } from "./formulaWhole";
import type { GroupStructure } from "./ligands";

/** What a structure holds, as `C8 Cu F6 H12 N4 P`, elements by their letters, and its charge. */
function held(s: GroupStructure): { atoms: string; charge: number } {
  const all = new Map(atomsHeld(s));
  const charge = all.get("charge") ?? 0;
  all.delete("charge");
  return { atoms: [...all].sort(([p], [q]) => (p < q ? -1 : 1)).map(([el, n]) => `${el}${n > 1 ? n : ""}`).join(" "), charge };
}

// (counted by hand from each formula: MeCN C2H3N, cod C8H12, allyl C3H5, Cp* C10H15, Cp C5H5, ppy C11H8N, dtbbpy C18H24N2, bpy C10H8N2,
//  PCy3 C18H33P, py C5H5N, dba C17H14O, OTf CF3O3S, NTf2 C2F6NO4S2, BArF C32H12BF24, NBu4 C16H36N)
const DRAWN: [string, string][] = [
  ["[Cu(MeCN)4(PF6)]", "C8 Cu F6 H12 N4 P"], ["[Cu(MeCN)4]PF6", "C8 Cu F6 H12 N4 P"], ["[Cu(MeCN)4][PF6]", "C8 Cu F6 H12 N4 P"],
  ["[Cu(MeCN)4(BF4)]", "B C8 Cu F4 H12 N4"], ["Cu(OTf)2", "C2 Cu F6 O6 S2"], ["Cu(ClO4)2", "Cl2 Cu O8"], ["CuBr\u00b7SMe2", "Br C2 Cu H6 S"],
  ["AgOTf", "Ag C F3 O3 S"], ["AgNTf2", "Ag C2 F6 N O4 S2"],
  ["[Pd(MeCN)4](BF4)2", "B2 C8 F8 H12 N4 Pd"], ["[Pd(MeCN)4(BF4)2]", "B2 C8 F8 H12 N4 Pd"], ["[Pd(MeCN)4][BF4]2", "B2 C8 F8 H12 N4 Pd"],
  ["[Pd(allyl)(cod)]BF4", "B C11 F4 H17 Pd"], ["[Rh(cod)2]BF4", "B C16 F4 H24 Rh"], ["[Rh(cod)2(BF4)]", "B C16 F4 H24 Rh"], ["[Rh(cod)2][SbF6]", "C16 F6 H24 Rh Sb"],
  ["[Rh(cod)2]BArF", "B C48 F24 H36 Rh"], ["[Cp*RhCl2]2", "C20 Cl4 H30 Rh2"], ["[Cp*Rh(MeCN)3](SbF6)2", "C16 F12 H24 N3 Rh Sb2"],
  ["[Cp*Rh(MeCN)3][SbF6]2", "C16 F12 H24 N3 Rh Sb2"], ["[Cp*Rh(MeCN)3(SbF6)2]", "C16 F12 H24 N3 Rh Sb2"],
  ["[Ir(ppy)2(dtbbpy)]PF6", "C40 F6 H40 Ir N4 P"], ["[Ir(ppy)2(dtbbpy)(PF6)]", "C40 F6 H40 Ir N4 P"], ["[Ir(cod)(PCy3)(py)]PF6", "C31 F6 H50 Ir N P2"],
  ["[Ir(cod)Cl]2", "C16 Cl2 H24 Ir2"], ["[Ru(bpy)3]Cl2", "C30 Cl2 H24 N6 Ru"], ["[Ru(bpy)3](PF6)2", "C30 F12 H24 N6 P2 Ru"], ["[Ru(bpy)3][PF6]2", "C30 F12 H24 N6 P2 Ru"],
  ["Ru(bpy)3Cl2\u00b76H2O", "C30 Cl2 H36 N6 O6 Ru"], ["[CpRu(MeCN)3]PF6", "C11 F6 H14 N3 P Ru"], ["[CpRu(MeCN)3(PF6)]", "C11 F6 H14 N3 P Ru"],
  ["Ph3PAuNTf2", "Au C20 F6 H15 N O4 P S2"], ["[Fe(C5H5)2]PF6", "C10 F6 Fe H10 P"], ["[Co(NH3)6]Cl3", "Cl3 Co H18 N6"], ["[Co(NH3)5Cl]Cl2", "Cl3 Co H15 N5"],
  ["K4[Fe(CN)6]", "C6 Fe K4 N6"], ["K3[Fe(CN)6]", "C6 Fe K3 N6"], ["K3Fe(CN)6", "C6 Fe K3 N6"], ["K2[PtCl4]", "Cl4 K2 Pt"], ["K2PtCl4", "Cl4 K2 Pt"], ["Na2PdCl4", "Cl4 Na2 Pd"],
  ["Na2PtCl6", "Cl6 Na2 Pt"], ["Li2CuCl4", "Cl4 Cu Li2"], ["H2PtCl6", "Cl6 H2 Pt"], ["NH4PF6", "F6 H4 N P"], ["[NH4][PF6]", "F6 H4 N P"],
  ["[NBu4][PF6]", "C16 F6 H36 N P"], ["NBu4PF6", "C16 F6 H36 N P"], ["[NEt4]BF4", "B C8 F4 H20 N"], ["LiPF6", "F6 Li P"], ["NaBArF", "B C32 F24 H12 Na"],
  ["KMnO4", "K Mn O4"], ["K2Cr2O7", "Cr2 K2 O7"], ["Na3AlF6", "Al F6 Na3"], ["Sc(OTf)3", "C3 F9 O9 S3 Sc"],
  // (with no brackets about their ions)
  ["Cu(MeCN)4PF6", "C8 Cu F6 H12 N4 P"], ["[Cu(MeCN)4]OTf", "C9 Cu F3 H12 N4 O3 S"], ["Pd(MeCN)4(BF4)2", "B2 C8 F8 H12 N4 Pd"], ["Rh(cod)2BF4", "B C16 F4 H24 Rh"],
  ["[Au(PPh3)]NTf2", "Au C20 F6 H15 N O4 P S2"], ["Ph3CBF4", "B C19 F4 H15"], ["Pd(TFA)2", "C4 F6 O4 Pd"], ["[Rh(cod)2]BArF24", "B C48 F24 H36 Rh"],
  // (by hand: two ammoniums, a cerium(IV) and six nitrates; two potassiums and an osmium with two oxo and four hydroxides)
  ["(NH4)2[Ce(NO3)6]", "Ce H8 N8 O18"], ["K2[OsO2(OH)4]", "H4 K2 O6 Os"],
];
const WORDS = ["[Cu(phen)(NO3)2]", "[Cu(py)4(ClO4)2]", "[RuH(BH4)(PPh3)3]", "[Pd(PPh3)2[Cl]2]", "[Rh(cod)(BF4)]2"];

describe("a formula of a catalyst or a salt", () => {
  it.each(DRAWN)("%s is drawn as all of it", (label, atoms) => {
    const s = abbreviationStructure(label);
    expect(s && held(s)).toEqual({ atoms, charge: 0 });
    expect(s!.untold).toBeUndefined();
  });

  it.each(WORDS)("%s stays its words: never drawn with a part of it left out", (label) => {
    const s = abbreviationStructure(label);
    if (s) expect(s.untold).toBe(true);
    else expect(abbreviationOf(label)).toBeUndefined();
  });

  it("is known by its atoms where its words stay for what they do not say", () => {
    // (a perchlorate and a borohydride may be bound to the metal: which, the formula does not say)
    expect(held(abbreviationStructure("[Cu(py)4(ClO4)2]")!)).toEqual({ atoms: "C20 Cl2 Cu H20 N4 O8", charge: 0 });
    expect(held(abbreviationStructure("[RuH(BH4)(PPh3)3]")!)).toEqual({ atoms: "B C54 H50 P3 Ru", charge: 0 });
  });

  it("is asked of whatever it was read as: an atom, a charge or a part short or over is not all of it", () => {
    const none = () => null;
    const ion = (atoms: GroupStructure["atoms"], bonds = atoms.slice(1).map((_, k) => ({ a1: 0, a2: k + 1, order: 1 }))): GroupStructure => ({ atoms, bonds, attach: [] });
    const f = { el: "F", hs: 0 };
    const bf4 = [{ el: "B", hs: 0, charge: -1 }, f, f, f, f];
    const na = { el: "Na", hs: 0, charge: 1 };
    const salt = (atoms: GroupStructure["atoms"]) => ion(atoms, [1, 2, 3, 4].flatMap((a2) => (atoms[a2]?.el === "F" ? [{ a1: 0, a2, order: 1 }] : [])));
    expect(holdsFormula("NaBF4", salt([...bf4, na]), none)).toBe(true);
    expect(holdsFormula("NaBF4", salt(bf4), none)).toBe(false);
    expect(holdsFormula("NaBF4", salt([...bf4, na, na]), none)).toBe(false);
    expect(holdsFormula("NaBF4", salt([...bf4, { el: "Na", hs: 0 }]), none)).toBe(false);
    expect(holdsFormula("[BF4]-", ion(bf4), none)).toBe(true);
    expect(holdsFormula("BF4-", ion(bf4), none)).toBe(true);
    expect(holdsFormula("[BF4]2-", ion(bf4), none)).toBe(false);
    expect(holdsFormula("CaCl2\u00b72H2O", { atoms: [{ el: "Ca", charge: 2 }, { el: "Cl", charge: -1 }, { el: "Cl", charge: -1 }, { el: "O", hs: 2 }], bonds: [], attach: [] }, none)).toBe(false);
  });
});

// (by hand: each atom that has a charge, and what is on the centre)
const IONS: [string, string, string, string][] = [
  ["[BF4]-", "B-1", "B", "F F F F"], ["[PF6]-", "P-1", "P", "F F F F F F"], ["[AlCl4]-", "Al-1", "Al", "Cl Cl Cl Cl"], ["[SiF6]2-", "Si-2", "Si", "F F F F F F"],
  ["[NH4]+", "N1", "N", ""], ["[NBu4]+", "N1", "N", "C C C C"],
  ["[MnO4]-", "O-1", "Mn", "O O=O=O="], ["[RuO4]-", "O-1", "Ru", "O O=O=O="], ["[CrO4]2-", "O-1 O-1", "Cr", "O O O=O="],
  ["[NO3]-", "N1 O-1 O-1", "N", "O O O="], ["[Fe(CN)6]4-", "Fe-4", "Fe", "C C C C C C"],
  ["[NBu4][PF6]", "N1 P-1", "P", "F F F F F F"], ["[Cu(MeCN)4(PF6)]", "Cu1 P-1", "Cu", "N N N N"], ["[Cu(MeCN)4][PF6]", "Cu1 P-1", "Cu", "N N N N"],
  ["[Pd(MeCN)4(BF4)2]", "B-1 B-1 Pd2", "Pd", "N N N N"],
  ["K2[PtCl4]", "K1 K1 Pt-2", "Pt", "Cl Cl Cl Cl"], ["K2PtCl4", "K1 K1 Pt-2", "Pt", "Cl Cl Cl Cl"], ["Na2PdCl4", "Na1 Na1 Pd-2", "Pd", "Cl Cl Cl Cl"],
  ["K4[Fe(CN)6]", "Fe-4 K1 K1 K1 K1", "Fe", "C C C C C C"], ["K3[Fe(CN)6]", "Fe-3 K1 K1 K1", "Fe", "C C C C C C"],
];

describe("an ion in brackets, and a salt of ions", () => {
  it.each(IONS)("%s has its charges where they are, and round its centre what is bound to it", (label, charges, centre, round) => {
    const s = abbreviationStructure(label)!;
    expect(s.atoms.flatMap((a) => (a.charge ? [`${a.el}${a.charge}`] : [])).sort().join(" ")).toBe(charges);
    const at = s.atoms.findIndex((a) => a.el === centre);
    const near = s.bonds.flatMap((b) => (b.a1 === at || b.a2 === at ? [`${s.atoms[b.a1 === at ? b.a2 : b.a1].el}${b.order > 1 ? "=" : " "}`] : []));
    expect(near.sort().join("").trim()).toBe(round);
    expect(held(s).charge).toBe(chargedBrackets(label)?.charge ?? 0);
  });

  it("[Cr2O7]2- is two CrO3 joined by an O, each with one charge on an O", () => {
    const s = abbreviationStructure("[Cr2O7]2-")!;
    expect(held(s)).toEqual({ atoms: "Cr2 O7", charge: -2 });
    const on = (i: number) => s.bonds.filter((b) => b.a1 === i || b.a2 === i);
    const crs = s.atoms.flatMap((a, i) => (a.el === "Cr" ? [i] : []));
    for (const cr of crs) expect(on(cr).map((b) => `${b.order}${s.atoms[b.a2].charge ?? 0}`).sort()).toEqual(["1-1", "10", "20", "20"]);
    const between = s.atoms.findIndex((a, i) => a.el === "O" && on(i).length === 2);
    expect(on(between).map((b) => b.a1).sort()).toEqual(crs);
  });

  it("[Fe(C5H5)2]+ is ferrocenium: two Cp face-on, one charge in all", () => {
    const s = abbreviationStructure("[Fe(C5H5)2]+")!;
    expect(held(s)).toEqual({ atoms: "C10 Fe H10", charge: 1 });
    expect(s.haptic?.map((h) => h.atoms.length)).toEqual([5, 5]);
  });

  it("trans-[Co(en)2Cl2]+ has its two Cl across, and each N across from one of the other ethylenediamine", () => {
    const s = abbreviationStructure("trans-[Co(en)2Cl2]+")!;
    expect(held(s)).toEqual({ atoms: "C4 Cl2 Co H16 N4", charge: 1 });
    const pairs = s.arrangements![0].pairs;
    expect(pairs.map((p) => p.map((i) => s.atoms[i].el).join("")).sort()).toEqual(["ClCl", "NN", "NN"]);
    const carbon = (n: number) => s.bonds.flatMap((b) => (b.a1 === n ? [b.a2] : b.a2 === n ? [b.a1] : [])).find((i) => s.atoms[i].el === "C")!;
    const joined = (p: number, q: number) => s.bonds.some((b) => [b.a1, b.a2].includes(carbon(p)) && [b.a1, b.a2].includes(carbon(q)));
    for (const [p, q] of pairs) if (s.atoms[p].el === "N") expect(joined(p, q)).toBe(false);
  });

  it("says no more than its words do: a cis one of six places, a chelate with two unlike ends, a charge its cations do not leave even", () => {
    for (const label of ["cis-[Co(en)2Cl2]+", "trans-[IrCl2(ppy)2]-", "fac-[Ir(ppy)3]", "trans-PtCl(NH3)3"]) expect(abbreviationStructure(label)?.untold, label).toBe(true);
    for (const label of ["[MnO4]4-", "[VO4]-", "[BF4]2-", "[NH4]2+", "[NH3]+", "[NEt3]+", "K3[PF6]2", "[NBu4]2[PF6]", "[Cr2O7]-"]) expect(abbreviationOf(label), label).toBeUndefined();
  });
});
