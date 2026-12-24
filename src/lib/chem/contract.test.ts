import { describe, expect, it } from "vitest";
import { picturedStructure } from "./abbreviationPlace";
import { GROUPS, abbreviationOf, abbreviationStructure, labelUnits, reversedLabel } from "./abbreviations";
import { ELEMENTS } from "./elements";
import { implicitHydrogens } from "./molecule";
import { isMetal } from "../layout/perceive";
import { counterIonStructure, ligandPicture, namedLigand } from "./ligands";
import { atomWithGroups, contractGraph, contractionTrials, contractions, labelTrials, namedContractions, shapeOf, shapeOfStructure, wholeIon, type ContractGraph } from "./contract";
import { kekuleOrders } from "./kekulize";
import { hydrogenCounts } from "./perception/hydrogens";
import { readSmiles } from "./smiles";
import { smilesStructure } from "./reagents";
import { measured } from "../../testing/timeouts";

const fromSmiles = (smiles: string): ContractGraph => {
  const r = readSmiles(smiles);
  const orders = kekuleOrders(r.atoms, r.bonds);
  return contractGraph(r.atoms, r.bonds.map((b, i) => ({ ...b, order: orders[i] })));
};
const fromLabel = (label: string): ContractGraph => {
  const s = abbreviationStructure(label)!;
  return contractGraph(s.atoms, s.bonds);
};
/** The labels written, sorted. */
const written = (g: ContractGraph, keep?: Set<number>) => contractions(g, keep).map((c) => c.label).sort();

const TAXOL =
  "CC1=C2[C@H](C(=O)[C@@]3([C@H](C[C@@H]4[C@]([C@H]3[C@@H]([C@@](C2(C)C)(C[C@@H]1OC(=O)[C@@H]([C@H](C5=CC=CC=C5)NC(=O)C6=CC=CC=C6)O)O)OC(=O)C7=CC=CC=C7)(CO4)OC(=O)C)O)C)OC(=O)C";

describe("contractions", () => {
  it("writes a protecting group by name wherever it hangs, with the atom it hangs by", () => {
    expect(written(fromSmiles("CCO[Si](C)(C)C(C)(C)C"))).toEqual(["OTBS"]);
    expect(written(fromSmiles("CC(C)(C)OC(=O)NCC(=O)O"))).toEqual(["NHBoc"]);
    expect(written(fromSmiles("c1ccccc1B1OC(C)(C)C(C)(C)O1"))).toEqual(["Bpin"]);
    expect(written(fromSmiles("C#C[Si](C)(C)C"))).toEqual(["TMS"]);
    // on a carbon by a carbon, something else: a tert-butyl ester, a methoxymethyl
    expect(written(fromSmiles("c1ccccc1CCC(=O)OC(C)(C)C"))).toEqual([]);
    expect(written(fromSmiles("c1ccccc1CCCOC"))).toEqual([]);
  });

  it("draws the group's own reagent, the rest of it one atom or none", () => {
    for (const smiles of [
      "O[Si](C)(C)C(C)(C)C", // TBSOH
      "Cc1ccc(cc1)S(=O)(=O)Cl", // TsCl
      "CC(C)(C)OC(=O)OC(=O)OC(C)(C)C", // Boc2O
      "CC1(C)OB(OC1(C)C)B1OC(C)(C)C(C)(C)O1", // B2pin2
    ]) {
      expect(written(fromSmiles(smiles)), smiles).toEqual([]);
    }
  });

  it("writes other named groups on a heteroatom by name only where they are a small part of the molecule", () => {
    // aspirin's acetyl is a quarter of it; taxol's are not a tenth
    expect(written(fromSmiles("CC(=O)Oc1ccccc1C(=O)O"))).toEqual([]);
    expect(written(fromSmiles("CC(=O)Nc1ccc(O)cc1"))).toEqual([]);
    expect(written(fromSmiles(TAXOL))).toEqual(["NHBz", "OAc", "OAc", "OBz"]);
    // methyl and ethyl, drawn always
    expect(written(fromSmiles("CCN(CC)CC"))).toEqual([]);
    expect(written(fromSmiles("C1CCC(CC1)N=C=NC1CCCCC1"))).toEqual([]);
  });

  it("writes a complex's phosphines as chemists write them, a pi system bound to its metal not a group", () => {
    expect(written(fromLabel("Pd(PPh3)4"))).toEqual(["PPh3", "PPh3", "PPh3", "PPh3"]);
    expect(written(fromLabel("Grubbs I"))).toEqual(["PCy3", "PCy3"]);
    expect(written(fromLabel("(R)-BINAP"))).toEqual(["PPh2", "PPh2"]);
    expect(written(fromLabel("dppf"))).toEqual([]);
  });

  it("leaves drawn what it is told to keep, and a kept atom out of its group's label", () => {
    const g = fromSmiles("CCO[Si](C)(C)C(C)(C)C");
    expect(written(g, new Set([3]))).toEqual([]);
    expect(written(g, new Set([2]))).toEqual(["TBS"]);
  });
});

describe("groups written as their formulas", () => {
  it("writes an atom with halogens on it, and a nitro group, by formula wherever it hangs", () => {
    // fluoxetine's CF3 on its ring
    expect(written(fromSmiles("CNCCC(Oc1ccc(cc1)C(F)(F)F)c1ccccc1"))).toEqual(["CF3"]);
    // chloramphenicol's nitro group, and its dichloromethyl
    expect(written(fromSmiles("OC[C@@H](NC(=O)C(Cl)Cl)[C@H](O)c1ccc(cc1)[N+](=O)[O-]"))).toEqual(["CHCl2", "NO2"]);
    // difluoromethyl, pentafluorosulfanyl
    expect(written(fromSmiles("FC(F)c1ccccc1"))).toEqual(["CHF2"]);
    expect(written(fromSmiles("FS(F)(F)(F)(F)c1ccccc1"))).toEqual(["SF5"]);
    // on an O, with it: OCF3
    expect(written(fromSmiles("FC(F)(F)Oc1ccccc1"))).toEqual(["OCF3"]);
  });

  it("counts an H drawn on the atom once: CHCl2 and CHF2 with their H drawn are written as with it not drawn (the chemistry check's ruling)", () => {
    expect(written(fromSmiles("ClC(Cl)c1ccccc1"))).toEqual(["CHCl2"]);
    expect(written(fromSmiles("[H]C(Cl)(Cl)c1ccccc1"))).toEqual(["CHCl2"]);
    expect(written(fromSmiles("[H]C(F)(F)c1ccccc1"))).toEqual(["CHF2"]);
    // (a CH2Cl, one halogen: no group of halogens, its H drawn or not)
    for (const smiles of ["ClCc1ccccc1", "[H]C(Cl)c1ccccc1", "[H]C([H])(Cl)c1ccccc1"]) expect(written(fromSmiles(smiles)), smiles).toEqual(written(fromSmiles("ClCc1ccccc1")));
  });

  it("draws acids, amides, nitriles and sulfonyl groups, and the group's own small molecule", () => {
    // trifluoroacetic acid: its CF3 by formula, its CO2H drawn
    expect(written(fromSmiles("OC(=O)C(F)(F)F"))).toEqual(["CF3"]);
    for (const smiles of [
      "N#Cc1ccccc1", // benzonitrile
      "ClS(=O)(=O)c1ccccc1", // benzenesulfonyl chloride
      "OS(=O)(=O)c1ccccc1", // benzenesulfonic acid
      "OP(O)(=O)c1ccccc1", // phenylphosphonic acid
      "FC(F)(F)I", // CF3I: its rest one atom
      "C[N+](=O)[O-]", // nitromethane
    ]) {
      expect(written(fromSmiles(smiles)), smiles).toEqual([]);
    }
    // the Ruppert-Prakash reagent: its TMS by name, its CF3 then all that is left besides, drawn
    expect(written(fromSmiles("C[Si](C)(C)C(F)(F)F"))).toEqual(["TMS"]);
  });
});

describe("contractionTrials", () => {
  it("tries more groups by name, the largest first, only while each try hides less", () => {
    // a phenyl and two benzyls on carbon: nothing by the rules
    const g = fromSmiles("C(c1ccccc1)(Cc1ccccc1)Cc1ccccc1");
    const trials = contractionTrials(g);
    expect(trials.next().value).toEqual([]);
    const more = trials.next(3);
    expect((more.value as { label: string }[]).map((c) => c.label)).toEqual(["Bn", "Bn"]);
    // hiding no less: no more tries
    expect(trials.next(3).done).toBe(true);
  });

  it("tries nothing more where nothing is hidden", () => {
    const trials = contractionTrials(fromSmiles("CCO[Si](C)(C)C(C)(C)C"));
    trials.next();
    expect(trials.next(0).done).toBe(true);
  });
});

describe("a whole ion", () => {
  it("is written as its formula where it is one centre, four or more atoms of one element on it, and a charge of one", () => {
    const ion = (smiles: string) => wholeIon(fromSmiles(smiles))?.label ?? null;
    expect(ion("F[P-](F)(F)(F)(F)F")).toBe("PF6-");
    expect(ion("F[B-](F)(F)F")).toBe("BF4-");
    expect(ion("[O-]Cl(=O)(=O)=O")).toBe("ClO4-");
    expect(ion("F[Sb-](F)(F)(F)(F)F")).toBe("SbF6-");
    expect(ion("Cl[Al-](Cl)(Cl)Cl")).toBe("AlCl4-");
    // (where the label is at its centre, standing for every atom)
    const pf6 = wholeIon(fromSmiles("F[P-](F)(F)(F)(F)F"))!;
    expect([pf6.at, pf6.atoms.length]).toEqual([1, 7]);
  });

  it("is drawn where it is not one: no charge, a charge of two, something else on it, three atoms round, a formula Meno does not read", () => {
    // (and one whose formula Meno reads as other bonds: four O double-bonded to a Cl-, not perchlorate)
    for (const smiles of ["FS(F)(F)(F)(F)F", "F[Si-2](F)(F)(F)(F)F", "CC(=O)[O-]", "F[B-](F)(F)C", "F[C-](F)F", "[NH4+]", "C[N+](C)(C)C", "O=[Cl-](=O)(=O)=O"]) {
      expect(wholeIon(fromSmiles(smiles)), smiles).toBeNull();
    }
  });

  it("is left drawn where it was just drawn out (`keep`)", () => {
    expect(wholeIon(fromSmiles("F[B-](F)(F)F"), new Set([0]))).toBeNull();
  });
});

describe("every group written by its name", () => {
  const named = (smiles: string) => namedContractions(fromSmiles(smiles)).map((c) => c.label).sort();
  it("writes paclitaxel's NHBz, OBz, two OAc, the side chain's phenyl and its four methyls: nine labels, counted by hand from the rule", () => {
    expect(named(TAXOL)).toEqual(["Me", "Me", "Me", "Me", "NHBz", "OAc", "OAc", "OBz", "Ph"]);
  });

  it("leaves two atoms drawn: toluene's methyl written, its phenyl not; ethane drawn; tert-butyl methyl ether's O drawn beside t-Bu", () => {
    expect(named("Cc1ccccc1")).toEqual(["Me"]);
    expect(named("CC")).toEqual([]);
    expect(named("COC(C)(C)C")).toEqual(["t-Bu"]);
    expect(named("CCO[Si](C)(C)C(C)(C)C")).toEqual(["OTBS"]);
    // (a formula too, where it is the largest)
    expect(named("FC(F)(F)CCCl")).toEqual(["CF3"]);
  });

  it("of two groups alike in size, writes the one written already", () => {
    // (phenylcyclohexane: one of the two, the other drawn - two atoms stay drawn)
    const g = fromSmiles("C1CCCCC1c1ccccc1");
    expect(namedContractions(g)).toHaveLength(1);
    expect(namedContractions(g, new Set(), new Set([0, 1, 2, 3, 4, 5])).map((c) => c.label)).toEqual(["Cy"]);
    expect(namedContractions(g, new Set(), new Set([6, 7, 8, 9, 10, 11])).map((c) => c.label)).toEqual(["Ph"]);
  });
});

describe("every group written by its name, alkyls drawn", () => {
  const named = (smiles: string, alkylsDrawn: boolean) => namedContractions(fromSmiles(smiles), new Set(), new Set(), alkylsDrawn).map((c) => c.label).sort();
  const both = (smiles: string) => [named(smiles, false), named(smiles, true)];

  it("writes paclitaxel's NHBz, OBz, two OAc and the side chain's phenyl, its four methyls drawn: five labels, counted by hand from the rule", () => {
    expect(named(TAXOL, true)).toEqual(["NHBz", "OAc", "OAc", "OBz", "Ph"]);
  });

  it("draws an alkyl, a vinyl or an allyl on a carbon - toluene's methyl, tert-butylbenzene's tert-butyl, butylbenzene's butyl, vinylcyclohexane's vinyl - and writes one on another atom: OMe, NMe2, OEt", () => {
    // (Written by name first, then the alkyls drawn)
    expect(both("Cc1ccccc1")).toEqual([["Me"], []]);
    expect(both("CC(C)(C)c1ccccc1")).toEqual([["Me", "Me", "Ph"], []]);
    expect(both("CCCCc1ccccc1")).toEqual([["Bn", "Me"], []]);
    expect(both("CN(C)c1ccccc1")).toEqual([["Me", "Ph"], ["NMe2"]]);
    expect(both("CCOC(=O)c1ccccc1")).toEqual([["OBz"], ["OEt"]]);
    // (a chain of carbons alone, in no ring, by single bonds or not: a vinyl and an allyl drawn too; a methoxymethyl written)
    expect(both("C=CC1CCCCC1")).toEqual([["Cy"], []]);
    expect(both("C=CCc1ccccc1")).toEqual([["Bn"], []]);
    expect(named("C=Cc1ccccc1", true)).toEqual([]);
    expect(named("COCC1CCC(CC1)c1ccccc1", true)).toEqual(["MOM", "Ph"]);
  });

  it("draws the ring a structure is built on - one in no group that has a name: anisole's OMe, trifluorotoluene's CF3 and methyl benzoate's OMe written, the phenyl drawn", () => {
    expect(both("COc1ccccc1")).toEqual([["Ph"], ["OMe"]]);
    expect(both("FC(F)(F)c1ccccc1")).toEqual([["Ph"], ["CF3"]]);
    expect(both("COC(=O)c1ccccc1")).toEqual([["Bz"], ["OMe"]]);
    // (but a protecting group doing its work, whatever it holds: ethyl tosylate's OTs, Cbz-glycine's NHCbz, as Auto writes them)
    expect(named("CCOS(=O)(=O)c1ccc(C)cc1", true)).toEqual(["OTs"]);
    expect(named("OC(=O)CNC(=O)OCc1ccccc1", true)).toEqual(["NHCbz"]);
    expect(named("CCO[Si](C)(C)C(C)(C)C", true)).toEqual(["OTBS"]);
  });

  it("writes a cyclohexyl as a phenyl: only where the structure is built on a ring besides - 4-cyclohexylpiperidine's and 4-cyclohexylphenol's Cy; cyclohexylbenzene drawn", () => {
    // (each ring a group of the other's: the structure built on neither, both drawn - as with two phenyls, or a cyclohexyl and a phenyl on one carbon)
    expect(both("C1CCC(CC1)c1ccccc1")).toEqual([["Ph"], []]);
    expect(both("c1ccccc1-c1ccccc1")).toEqual([["Ph"], []]);
    expect(named("OC(C1CCCCC1)c1ccccc1", true)).toEqual([]);
    expect(both("COc1ccc(cc1)-c1ccccc1")).toEqual([["PMP"], ["OMe"]]);
    // (built on a piperidine, a phenol: the cyclohexyl on a carbon of it written)
    expect(both("C1CC(CCN1)C1CCCCC1")).toEqual([["Cy"], ["Cy"]]);
    expect(named("Oc1ccc(cc1)C1CCCCC1", true)).toEqual(["Cy"]);
  });
});

describe("labelTrials", () => {
  it("tries as each choice of Labels asks: nothing kept as written, every group by name once, the rules' trials for Auto and Drawn out", () => {
    const g = fromSmiles(TAXOL);
    const first = (labels: Parameters<typeof labelTrials>[2]) => (labelTrials(g, new Set(), labels).next().value ?? []).map((c) => c.label).sort();
    expect(first("kept")).toEqual([]);
    expect(first("byName")).toHaveLength(9);
    expect(first("byNameAlkylsDrawn")).toEqual(["NHBz", "OAc", "OAc", "OBz", "Ph"]);
    expect(first("auto")).toEqual(["NHBz", "OAc", "OAc", "OBz"]);
    expect(first("drawnOut")).toEqual(first("auto"));
    const byName = labelTrials(g, new Set(), "byName");
    byName.next();
    expect(byName.next(5).done).toBe(true);
    const alkylsDrawn = labelTrials(g, new Set(), "byNameAlkylsDrawn");
    alkylsDrawn.next();
    expect(alkylsDrawn.next(5).done).toBe(true);
    // (a whole ion, under every choice but Kept as written)
    expect((labelTrials(fromSmiles("F[B-](F)(F)F"), new Set(), "auto").next().value ?? []).map((c) => c.label)).toEqual(["BF4-"]);
    expect(labelTrials(fromSmiles("F[B-](F)(F)F"), new Set(), "kept").next().value).toEqual([]);
  });
});

describe("a label of an atom and its groups", () => {
  it("reads PPh2 and PCy2 as phosphorus with the groups that fill its valence", () => {
    const heavy = (label: string) => abbreviationStructure(label)?.atoms.filter((a) => a.el !== "H" && a.el !== "*").length;
    expect(heavy("PPh2")).toBe(13);
    expect(heavy("PCy2")).toBe(13);
    expect(heavy("NBn2")).toBe(15);
    // three on P is the ligand, bound by its lone pair
    expect(abbreviationStructure("PPh3")?.attach).toEqual([0]);
  });

  it("reads an atom and the halogens on it as a group, where they leave it one bond out", () => {
    for (const [label, name] of [
      ["CBr3", "tribromomethyl"],
      ["CHF2", "difluoromethyl"],
      ["CF2Cl", "chlorodifluoromethyl"],
      ["SF5", "pentafluoro-λ6-sulfanyl"],
      ["SiCl3", "trichlorosilyl"],
    ]) {
      expect(abbreviationOf(label)?.name, label).toBe(name);
      expect(abbreviationStructure(label)?.attach, label).toEqual([0]);
    }
    // (molecules, their valence full)
    for (const label of ["PCl3", "SiCl4", "BF3", "CHCl3"]) expect(abbreviationStructure(label)?.attach, label).toEqual([]);
  });
});

describe("an atom and its groups in one label, read as they are", () => {
  // (a long chain to hang them on, so that each group is small beside the molecule)
  const chain = "C".repeat(40);
  const labels = (smiles: string) => {
    const g = fromSmiles(smiles);
    return contractions(g).map((c) => {
      // what Meno reads the label as is the atoms it stands for
      expect(shapeOfStructure(abbreviationStructure(c.label)!), c.label).toBe(shapeOf(g, c.atoms));
      return c.label;
    });
  };

  it("sets a group in parentheses where the atom's symbol and the group's name run together would read as another element (IUPAC GR-2.2, GR-2.3.5)", () => {
    const tBu = "C(C)(C)C";
    // tri-tert-butylphosphine on palladium: P and t-Bu, not Pt
    expect(labels(`P(${tBu})(${tBu})(${tBu})[Pd]P(${tBu})(${tBu})${tBu}`)).toEqual(["P(t-Bu)3", "P(t-Bu)3"]);
    // N and iPr, not Ni; O and s-Bu, not Os; Se and s-Bu, not the Ses group
    expect(labels(`CC(C)N(C(C)C)c1ccc(${chain})cc1`)).toEqual(["N(iPr)2"]);
    expect(labels(`CCC(C)Oc1ccc(${chain})cc1`)).toEqual(["O(s-Bu)"]);
    expect(labels(`CCC(C)[Se]c1ccc(${chain})cc1`)).toEqual(["Se(s-Bu)"]);
    // drawn at a left end, the units turned round, the group still whole
    expect(reversedLabel("P(t-Bu)3")).toBe("(t-Bu)3P");
    expect(reversedLabel("N(iPr)2")).toBe("(iPr)2N");
  });

  it("leaves a label that reads as it is run together", () => {
    const iPr = "C(C)C";
    expect(labels(`P(${iPr})(${iPr})(${iPr})[Pd]P(${iPr})(${iPr})${iPr}`)).toEqual(["PiPr3", "PiPr3"]);
    expect(labels(`${chain}P(C1CCCCC1)C1CCCCC1`)).toEqual(["PCy2"]);
    expect(labels(`CC(C)(C)[Si](C)(C)Oc1ccc(${chain})cc1`)).toEqual(["OTBS"]);
  });

  it("writes every group on every atom the rules allow so that Meno reads it back as the same atoms, the atom first", () => {
    // (each atom that is no carbon, no H and no metal, with each of the
    //  dictionary's groups - as many as its valence leaves beside the bond
    //  to the rest - on a rest heavy enough that each group is small)
    const starts = ELEMENTS.map((e) => e.symbol).filter((el) => el !== "C" && el !== "H" && !isMetal(el) && implicitHydrogens(el, 1) >= 1);
    let merged = 0;
    for (const el of starts) {
      for (const group of GROUPS) {
        if (!group.smiles.startsWith("*")) continue;
        for (let n = 1; n <= implicitHydrogens(el, 1); n++) {
          const g = fromSmiles(`${chain}${chain}[${el}]${`(${group.smiles.slice(1)})`.repeat(n)}`);
          for (const c of contractions(g)) {
            const read = abbreviationStructure(c.label);
            expect(read && shapeOfStructure(read), `${el} ${group.label} x${n}: ${c.label}`).toBe(shapeOf(g, c.atoms));
            // (the atom itself, after the chain, with its groups - not a group of the dictionary's it makes, Si and three Me a TMS)
            if (c.at !== 2 * chain.length || GROUPS.some((x) => x.label === c.label)) continue;
            merged++;
            // the atom's symbol a unit of its own, first - and last, at a left end
            expect(labelUnits(c.label)[0], c.label).toBe(el);
            const turned = labelUnits(reversedLabel(c.label));
            expect(turned[turned.length - 1], c.label).toBe(el);
          }
        }
      }
    }
    expect(merged).toBeGreaterThan(500);
  }, measured(11_000));

  it("writes a label only where it is read as the atoms it stands for", () => {
    // (Ses is a group's name: Se and s-Bu run together are read as it)
    const shape = shapeOfStructure(abbreviationStructure("Se(s-Bu)")!);
    expect(atomWithGroups("Se", 0, "s-Bu", 1, shape)).toBe("Se(s-Bu)");
    expect(atomWithGroups("P", 0, "Ph", 3, shapeOfStructure(abbreviationStructure("PPh3")!))).toBe("PPh3");
    expect(atomWithGroups("P", 0, "Ph", 3, shape)).toBeNull();
  });
});

describe("the H a label takes away are the H it says", () => {
  type A = { el: string; charge?: number; hs?: number };
  type B = { a1: number; a2: number; order: number };
  /** A SMILES's atoms and bonds, each `[H]` in it an H drawn. */
  const drawn = (smiles: string): { atoms: A[]; bonds: B[] } => {
    const r = readSmiles(smiles.replace(/\[H\]/g, "[2H]"));
    const orders = kekuleOrders(r.atoms, r.bonds);
    return { atoms: r.atoms.map((a) => ({ el: a.el, charge: a.charge, hs: a.hs })), bonds: r.bonds.map((b, i) => ({ a1: b.a1, a2: b.a2, order: orders[i] })) };
  };
  const formula = (atoms: readonly A[], bonds: readonly B[]) => {
    const hs = hydrogenCounts(atoms, bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })));
    const n = new Map<string, number>();
    atoms.forEach((a, i) => {
      n.set(a.el, (n.get(a.el) ?? 0) + 1);
      n.set("H", (n.get("H") ?? 0) + hs[i]);
    });
    return [...n]
      .filter(([, k]) => k)
      .sort(([p], [q]) => (p < q ? -1 : 1))
      .map(([el, k]) => `${el}${k}`)
      .join(" ");
  };
  /** The formula with each label of `cs` drawn out again on its bond, by the atom it is attached by, or its first. */
  const drawnOut = (atoms: readonly A[], bonds: readonly B[], cs: ReturnType<typeof contractions>) => {
    let all: (A | null)[] = [...atoms];
    let on = [...bonds];
    for (const c of cs) {
      const read = abbreviationStructure(c.label)!;
      const gone = new Set(c.atoms);
      const from = all.length;
      const end = (i: number) => (gone.has(i) ? from + (read.attach[0] ?? 0) : i);
      all = [...all.map((a, i) => (gone.has(i) ? null : a)), ...read.atoms.map((a) => ({ el: a.el, charge: a.charge, hs: a.hs }))];
      on = [...on.filter((b) => !(gone.has(b.a1) && gone.has(b.a2))).map((b) => ({ ...b, a1: end(b.a1), a2: end(b.a2) })), ...read.bonds.map((b) => ({ a1: b.a1 + from, a2: b.a2 + from, order: b.order }))];
    }
    const at = new Map(all.flatMap((a, i) => (a ? [i] : [])).map((i, k) => [i, k]));
    return formula(all.flatMap((a) => a ?? []), on.map((b) => ({ ...b, a1: at.get(b.a1)!, a2: at.get(b.a2)! })));
  };

  it("on every element, with one group or two and one H drawn or two: the formula is the same with the labels drawn out again", () => {
    const chain = "C".repeat(12);
    let labels = 0;
    let withH = 0;
    for (const el of ["Al", "Ga", "In", "Tl", "Be", "Mg", "Zn", "B", "Si", "Ge", "Sn", "Pb", "N", "P", "As"])
      for (const name of ["Me", "Et", "iBu", "t-Bu", "Ph", "Cy", "Boc", "Ts", "TBS"])
        for (const n of [1, 2])
          for (const h of [1, 2]) {
            const { atoms, bonds } = drawn(`${chain}[${el}]${`(${GROUPS.find((g) => g.label === name)!.smiles.slice(1)})`.repeat(n)}`);
            const all = [...atoms.map((a, i) => (i === chain.length ? { el: a.el } : a)), ...Array.from({ length: h }, () => ({ el: "H", hs: 0 }))];
            const on = [...bonds, ...Array.from({ length: h }, (_, k) => ({ a1: chain.length, a2: atoms.length + k, order: 1 }))];
            const g = contractGraph(all, on);
            for (const cs of [contractions(g), namedContractions(g), namedContractions(g, new Set(), new Set(), true)]) {
              labels += cs.length;
              withH += cs.filter((c) => c.at === chain.length && c.label.includes("H")).length;
              expect(drawnOut(all, on, cs), `${el} ${name} x${n} H${h}: ${cs.map((c) => c.label).join(" ")}`).toBe(formula(all, on));
            }
          }
    expect(labels).toBeGreaterThan(1500);
    // (and the H's written in the label with the atom, where it reads as the same atoms)
    expect(withH).toBeGreaterThan(300);
  }, 60_000);

  /** The labels, every group written by name, an alkyl on a carbon drawn. */
  const byName = (smiles: string) => {
    const { atoms, bonds } = drawn(smiles);
    return namedContractions(contractGraph(atoms, bonds), new Set(), new Set(), true)
      .map((c) => c.label)
      .sort();
  };

  it("an aluminium's H is written as a silicon's is: diisobutylaluminium hydride AlHiBu, triethylsilane SiHEt2, on the group left drawn", () => {
    expect(byName("CC(C)C[Al]([H])CC(C)C")).toEqual(["AlHiBu"]);
    expect(byName("CC[Si]([H])(CC)CC")).toEqual(["SiHEt2"]);
  });

  it("no label takes an H `keep` holds: the atom that carries it stays drawn, and a group that holds it", () => {
    // N-butyl tert-butyl carbamate with an H drawn on its N and one on a methyl
    const { atoms, bonds } = drawn("CC(C)(C[H])OC(=O)N([H])CCCC");
    const g = contractGraph(atoms, bonds);
    const [onC, onN] = atoms.flatMap((a, i) => (a.el === "H" ? [i] : []));
    expect(written(g)).toEqual(["NHBoc"]);
    expect(written(g, new Set([onN]))).toEqual(["Boc"]);
    expect(written(g, new Set([onC]))).toEqual([]);
  });

  it("an H between two metals, and a hydride's charged centre, stay drawn", () => {
    // tetraethyldialane, its two H's each on both aluminiums; a dialkoxyaluminium hydride's anion
    expect(byName("CC[Al]1(CC)[H][Al](CC)(CC)[H]1").filter((l) => l.includes("Al"))).toEqual([]);
    expect(byName("COCCO[Al-]([H])([H])OCCOC").filter((l) => l.includes("Al"))).toEqual([]);
  });

  it("a formula is read back by its H too: a nitro group is NO2, two OH's on an N are not", () => {
    expect(written(fromSmiles("c1ccccc1[N+](=O)[O-]"))).toEqual(["NO2"]);
    expect(written(fromSmiles("c1ccccc1N(O)O"))).toEqual([]);
  });
});

describe("the dictionary's pictures", () => {
  const labelsIn = (label: string) =>
    picturedStructure(abbreviationStructure(label)!, 1)
      .atoms.map((a) => a.el)
      .filter((el) => !/^[A-Z][a-z]?$/.test(el) && el !== "*")
      .sort();

  it("write a complex's groups by name, as Clean-up does", () => {
    expect(labelsIn("Pd(PPh3)4")).toEqual(["PPh3", "PPh3", "PPh3", "PPh3"]);
    expect(labelsIn("Grubbs I")).toEqual(["PCy3", "PCy3"]);
  });

  it("draw a group's own reagent, and a ligand - its own picture - out", () => {
    expect(labelsIn("TsCl")).toEqual([]);
    expect(labelsIn("PPh3")).toEqual([]);
    expect(labelsIn("(R)-BINAP")).toEqual([]);
    const binap = namedLigand("(R)-BINAP")!;
    expect(
      picturedStructure(ligandPicture(binap.ligand), 1)
        .atoms.map((a) => a.el)
        .filter((el) => el === "Ph" || el === "PPh2"),
    ).toEqual([]);
    // (BINAP's picture is laid out here, 0.7 to 1.8 s alone: a busy machine passes the default 5 s)
  }, measured(1_900));

  it("keep a double bond's E or Z with a group by it written by name: an (E)- and a (Z)-propenyl TBS ether, its TBS written so", () => {
    // (the O and the far methyl across the C=C: on its two sides for E, one side for Z - the TBS a label either way)
    const sides = (smiles: string) => {
      const p = picturedStructure(smilesStructure(smiles), 1);
      expect(p.atoms.map((a) => a.el)).toContain("TBS");
      const d = p.bonds.find((b) => b.order === 2)!;
      const [a, z] = [p.atoms[d.a1], p.atoms[d.a2]];
      const other = (x: number, not: number) => p.bonds.flatMap((b) => (b.a1 === x && b.a2 !== not ? [b.a2] : b.a2 === x && b.a1 !== not ? [b.a1] : []))[0];
      const side = (k: number) => Math.sign((z.x - a.x) * (p.atoms[k].y - a.y) - (z.y - a.y) * (p.atoms[k].x - a.x));
      return side(other(d.a1, d.a2)) * side(other(d.a2, d.a1));
    };
    expect(sides("CC(C)(C)[Si](C)(C)O/C=C/C")).toBe(-1);
    expect(sides("CC(C)(C)[Si](C)(C)O/C=C\\C")).toBe(1);
  });

  it("write a counter-anion's CF3 by formula, as everywhere", () => {
    const placed = picturedStructure(counterIonStructure("BArF")!, 1);
    expect(placed.atoms.filter((a) => a.el === "CF3")).toHaveLength(8);
    expect(placed.atoms.find((a) => a.el === "B")?.charge).toBe(-1);
    expect(placed.atoms.some((a) => a.el === "F")).toBe(false);
  });
});
