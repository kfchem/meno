import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { abbreviationStructure } from "../abbreviations";
import { compoundNamed } from "../compoundNames";
import { identity } from "../identity";
import { moleculeAlone } from "../labelOnBonds";
import { implicitHydrogens } from "../perception/hydrogens";
import { readName } from "./read";
import { SIMPLE } from "./table/simple";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : [r.stopped.said];
};
/** What a label draws as a whole compound, or null. */
const drawn = (label: string) => {
  const g = moleculeAlone(label)?.group ?? abbreviationStructure(label);
  if (!g || g.attach.length) return null;
  const order = (i: number) => g.bonds.reduce((n, b) => n + (b.a1 === i || b.a2 === i ? b.order : 0), 0);
  return identity({
    atoms: g.atoms.map((a, i) => ({ el: a.el, hs: a.hs ?? implicitHydrogens(a.el, order(i), a.charge ?? 0), ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: g.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })),
  } as never).text;
};

describe("simple molecules and reagents by name", () => {
  // (the structures written by hand from the formula and the valences)
  it.each([
    ["water", "O"],
    ["Iodine", "II"],
    ["ozone", "[O-][O+]=O"],
    ["hydrogen cyanide", "C#N"],
    ["sulfur hexafluoride", "F[S](F)(F)(F)(F)F"],
    ["sulphur hexafluoride", "F[S](F)(F)(F)(F)F"],
    ["titanium tetrachloride", "Cl[Ti](Cl)(Cl)Cl"],
    ["molybdenum(V) chloride", "Cl[Mo](Cl)(Cl)(Cl)Cl"],
    ["osmium tetroxide", "O=[Os](=O)(=O)=O"],
    ["chromium(VI) oxide", "O=[Cr](=O)=O"],
    ["iodine monochloride", "ClI"],
    ["cyanogen bromide", "BrC#N"],
    ["dinitrogen tetroxide", "[O-][N+](=O)[N+](=O)[O-]"],
    ["seleninyl chloride", "O=[Se](Cl)Cl"],
    ["sodium dithionite", "[Na+].[Na+].[O-]S(=O)S(=O)[O-]"],
    ["aluminium oxide", "[Al+3].[Al+3].[O-2].[O-2].[O-2]"],
    ["copper sulfate pentahydrate", "[Cu+2].[O-]S(=O)(=O)[O-].O.O.O.O.O"],
    ["stannous chloride dihydrate", "[Sn+2].[Cl-].[Cl-].O.O"],
    ["zinc chloride", "[Zn+2].[Cl-].[Cl-]"],
    ["iron(III) chloride", "[Fe+3].[Cl-].[Cl-].[Cl-]"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it.each([
    ["aluminium chloride", "aluminum chloride", "aluminum trichloride", "aluminium(III) chloride"],
    ["tin(IV) chloride", "tin tetrachloride", "stannic chloride"],
    ["tin(II) chloride", "tin dichloride", "stannous chloride"],
    ["iron(III) chloride", "iron trichloride", "ferric chloride"],
    ["copper(I) iodide", "cuprous iodide", "copper iodide"],
    ["cobalt(II) chloride", "cobaltous chloride", "cobalt chloride"],
    ["mercury(II) chloride", "mercuric chloride"],
    ["phosphorus pentoxide", "diphosphorus pentaoxide", "tetraphosphorus decaoxide"],
  ])("one structure for each name of %s", (name, ...others) => {
    const [first] = read(name);
    expect(first).toMatch(/\|/);
    for (const other of others) expect(read(other), other).toEqual([first]);
  });

  it("keeps the hands an anion's name says", () => {
    const hands = (name: string) => { const r = readName(name); return "readings" in r ? r.readings.map((x) => x.smiles) : [r.stopped.said]; };
    for (const acid of ["(2S)-2-hydroxypropanoate", "L-tartrate"]) for (const [older, name] of [["ferrous", "iron(II)"], ["cobaltous", "cobalt(II)"]]) {
      expect(hands(`${name} ${acid}`)[0]).toMatch(/@/);
      expect(hands(`${older} ${acid}`), `${older} ${acid}`).toEqual(hands(`${name} ${acid}`));
    }
  });

  it.each(["iron chloride", "tin chloride", "copper chloride", "titanium hexachloride", "carbon pentachloride", "periodic acid", "arsenic trioxide"])("chooses nothing for %s, of several compounds or of none", (name) => {
    expect(readName(name)).toHaveProperty("stopped");
  });

  /** Known: salts of these metals are read as ions, where the label is drawn with bonds. */
  const DIFFER = new Set("ZnCl2 ZnBr2 ZnI2 FeCl3 FeBr3 FeCl2 SnCl2 CrCl2 InCl3 InBr3 BiCl3 CeCl3 ScCl3 GaCl3 VCl3 CuCl CuBr CuI CuCl2 CuCN CoCl2 NiCl2 MnCl2 PbCl2 PbI2 AgCl AgF CaH2".split(" "));
  const PAIRS: readonly (readonly [label: string, ...names: string[]])[] = [
    ["AlCl3", "aluminium chloride"], ["AlBr3", "aluminium bromide"], ["TiCl4", "titanium tetrachloride"], ["TiCl3", "titanium(III) chloride"], ["SnCl4", "stannic chloride"], ["ZrCl4", "zirconium tetrachloride"], ["HfCl4", "hafnium(IV) chloride"],
    ["MoCl5", "molybdenum pentachloride"], ["NbCl5", "niobium pentachloride"], ["WCl6", "tungsten hexachloride"], ["PtCl4", "platinum tetrachloride"], ["PdCl2", "palladium chloride"], ["AuCl3", "gold(III) chloride"], ["RuCl3", "ruthenium trichloride"],
    ["HgCl2", "mercuric chloride"], ["SmI2", "samarium diiodide"], ["SiCl4", "silicon tetrachloride"], ["GeCl4", "germanium tetrachloride"], ["SbCl3", "antimony trichloride"], ["PCl5", "phosphorus(V) chloride"], ["NF3", "nitrogen trifluoride"], ["SCl2", "sulfur dichloride"],
    ["ICl", "iodine monochloride", "iodine chloride"], ["IBr", "iodine bromide"], ["BrCl", "bromine monochloride"], ["BrCN", "cyanogen bromide"], ["ClCN", "cyanogen chloride"], ["HCN", "hydrogen cyanide"], ["HN3", "hydrazoic acid"], ["HOCl", "hypochlorous acid"],
    ["OsO4", "osmium tetraoxide"], ["RuO4", "ruthenium(VIII) oxide"], ["CrO3", "chromium trioxide"], ["MnO2", "manganese(IV) oxide"], ["MoO3", "molybdenum trioxide"], ["WO3", "tungsten trioxide"], ["TiO2", "titanium dioxide"], ["PtO2", "platinum dioxide"],
    ["ZnO", "zinc oxide"], ["CuO", "cupric oxide"], ["FeO", "iron(II) oxide"], ["HgO", "mercuric oxide"], ["PbO", "lead(II) oxide"], ["CaO", "calcium oxide"], ["MgO", "magnesium oxide"], ["Li2O", "lithium oxide"], ["Na2S", "sodium sulfide"], ["NaSH", "sodium hydrosulfide"],
    ["ZnCl2", "zinc chloride"], ["ZnBr2", "zinc bromide"], ["ZnI2", "zinc iodide"], ["FeCl3", "iron trichloride"], ["FeBr3", "ferric bromide"], ["FeCl2", "iron dichloride"], ["SnCl2", "stannous chloride"], ["CrCl2", "chromium(II) chloride"], ["InCl3", "indium trichloride"], ["InBr3", "indium tribromide"],
    ["BiCl3", "bismuth trichloride"], ["CeCl3", "cerous chloride"], ["ScCl3", "scandium trichloride"], ["GaCl3", "gallium trichloride"], ["VCl3", "vanadium trichloride"], ["CuCl", "cuprous chloride"], ["CuBr", "copper(I) bromide"], ["CuI", "copper iodide"], ["CuCl2", "cupric chloride"], ["CuCN", "copper cyanide"],
    ["CoCl2", "cobalt chloride"], ["NiCl2", "nickel chloride"], ["MnCl2", "manganese(II) chloride"], ["PbCl2", "lead dichloride"], ["PbI2", "lead iodide"], ["AgCl", "silver chloride"], ["AgF", "silver fluoride"], ["CaH2", "calcium hydride"],
    ["BF3", "boron trifluoride"], ["PBr3", "phosphorus tribromide"], ["NaF", "sodium fluoride"], ["MgCl2", "magnesium chloride"], ["KMnO4", "potassium permanganate"], ["CuSO4", "copper sulfate"],
  ];
  it("gives what the label of the same compound is drawn as, but for the salts known to differ", () => {
    const differ = PAIRS.flatMap(([label, ...names]) => names.filter((n) => read(n)[0] !== drawn(label)).map(() => label));
    expect(new Set(differ)).toEqual(DIFFER);
  });
  it("gives every simple name that a label has too the drawing of that label", () => {
    const both = [...SIMPLE.keys()].flatMap((name) => { const l = compoundNamed(name)?.label; const d = l && drawn(l); return d ? [{ name, d }] : []; });
    expect(both.length).toBeGreaterThan(40);
    expect(both.filter(({ name, d }) => read(name)[0] !== d).map((x) => x.name)).toEqual([]);
  });
});
