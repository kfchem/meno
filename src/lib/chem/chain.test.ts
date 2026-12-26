import { describe, expect, it } from "vitest";
import { abbreviationOf, abbreviationStructure } from "./abbreviations";

describe("a condensed formula read as a group (./chain)", () => {
  it("is the molecule an H before it makes, without the H: each atom at a valence it has", () => {
    const smiles = (l: string) => abbreviationOf(l)?.smiles;
    expect(smiles("OCH3")).toBe("*[O][CH3]");
    expect(smiles("CH2OH")).toBe("*[CH2][OH]");
    expect(smiles("CH2Ph")).toBe("*[CH2]c1ccccc1");
    // (an O after a carbon that could take no more as a chain: the carbonyl's)
    expect(smiles("COMe")).toBe("*[C](C)=[O]");
    expect(smiles("CO2CH3")).toBe("*[C](=[O])[O][CH3]");
    expect(smiles("OCOMe")).toBe("*[O][C](C)=[O]");
    // (sulfur at six: a sulfonyl)
    expect(smiles("SO2Me")).toBe("*[S](C)(=[O])=[O]");
    expect(smiles("CONHMe")).toBe("*[C](=[O])[NH]C");
    expect(smiles("COCl")).toBe("*[C](=[O])[Cl]");
    expect(smiles("OCHF2")).toBe("*[O][CH]([F])[F]");
    expect(smiles("CH(CH3)2")).toBe("*[CH]([CH3])[CH3]");
    expect(smiles("CH2CN")).toBe("*[CH2]C#N");
    // (nitroso: HNO)
    expect(smiles("NO")).toBe("*[N]=[O]");
  });

  it("reads D as deuterium wherever an H could stand, an atom of its own: CD3, OD, ND2", () => {
    const smiles = (l: string) => abbreviationOf(l)?.smiles;
    expect(smiles("CD3")).toBe("*[C]([2H])([2H])[2H]");
    expect(smiles("OD")).toBe("*[O][2H]");
    expect(smiles("ND2")).toBe("*[N]([2H])[2H]");
    expect(smiles("OCD3")).toBe("*[O][C]([2H])([2H])[2H]");
    expect(smiles("CD2OD")).toBe("*[C]([2H])([2H])[O][2H]");
  });

  it("puts an acid's H written after its O's each on an O of its own, the rest =O: SO3H, PO3H2", () => {
    const smiles = (l: string) => abbreviationOf(l)?.smiles;
    expect(smiles("PO3H2")).toBe("*[P](=[O])([OH])[OH]");
    expect(smiles("OPO3H2")).toBe("*[O][P](=[O])([OH])[OH]");
    expect(smiles("SO2H")).toBe("*[S](=[O])[OH]");
    expect(smiles("SO3D")).toBe("*[S](=[O])(=[O])[O][2H]");
    // (as before)
    expect(smiles("CH2OH")).toBe("*[CH2][OH]");
    expect(smiles("SO2Me")).toBe("*[S](C)(=[O])=[O]");
    expect(smiles("CO2CH3")).toBe("*[C](=[O])[O][CH3]");
  });

  it("puts an H written right after an O on that O, never an =O: SO2H a sulfinic acid, as CO2H is an acid", () => {
    const smiles = (l: string) => abbreviationOf(l)?.smiles;
    expect(smiles("SO2H")).toBe("*[S](=[O])[OH]");
    expect(smiles("CH2SO2H")).toBe("*[CH2][S](=[O])[OH]");
    // (the rest as before: an O no H follows still an =O first)
    expect(smiles("SO2Me")).toBe("*[S](C)(=[O])=[O]");
    expect(smiles("SO2OH")).toBe("*[S](=[O])(=[O])[OH]");
    expect(smiles("CH2OH")).toBe("*[CH2][OH]");
  });

  it("reads none where no H before it makes a whole molecule, nor an element as anything else", () => {
    // (HCO, HCH2, HNH are no closed-shell molecules; a charge is none of this)
    for (const no of ["CO", "CH2", "NH", "CH2+", "OO"]) expect(abbreviationOf(no), no).toBeUndefined();
    // (the near misses of typing: elements and groups as they are, not formulas)
    for (const el of ["Co", "Hf", "Np", "Os", "No", "Cs", "Sn", "Nh", "Cn"]) expect(abbreviationOf(el), el).toBeUndefined();
    expect(abbreviationOf("Bn")?.label).toBe("Bn");
    expect(abbreviationOf("CN")?.label).toBe("CN");
  });

  it("leaves the named compositions their names: OAc is acetoxy, not a formula", () => {
    expect(abbreviationOf("OAc")?.name).not.toBe("OAc");
    expect(abbreviationOf("CO2Me")?.smiles).toBe("*C(=O)OC");
  });

  it("reads an O alone in parentheses as an =O, and a group alone in them as it is unbracketed: C(O)NiPr2, N(iPr)2", () => {
    const smiles = (l: string) => abbreviationOf(l)?.smiles;
    expect(smiles("C(O)NiPr2")).toBe(smiles("CONiPr2"));
    expect(smiles("C(O)N(iPr)2")).toBe(smiles("CONiPr2"));
    expect(smiles("C(O)OMe")).toBe("*[C](=[O])[O]C");
    expect(smiles("C(O)NMe2")).toBe(smiles("CONMe2"));
    expect(smiles("N(iPr)2")).toBe(smiles("NiPr2"));
  });

  it("reads a group whose name has its own hyphen - t-Bu, i-Pr - in parentheses as it is without it: N(t-Bu)2, C(t-Bu)3", () => {
    const smiles = (l: string) => abbreviationOf(l)?.smiles;
    expect(smiles("N(t-Bu)2")).toBeDefined();
    expect(smiles("N(t-Bu)2")).toBe(smiles("N(tBu)2"));
    expect(smiles("N(i-Pr)2")).toBe(smiles("N(iPr)2"));
    expect(smiles("C(t-Bu)3")).toBe(smiles("C(tBu)3"));
    expect(smiles("P(t-Bu)2")).toBe(smiles("P(tBu)2"));
    expect(smiles("Si(t-Bu)Ph2")).toBe(smiles("Si(tBu)Ph2"));
    // (and still no charge, nor a hyphen that is no group's: N-Me, CH2-)
    for (const l of ["SO3-", "CH2-", "N-Me", "NMe3+"]) expect(smiles(l), l).toBeUndefined();
  });
});

describe("an ion written as one (./abbreviations)", () => {
  /** Its atoms, each with its charge where it has one: P-1, F. */
  const atomsOf = (l: string) => abbreviationStructure(l)?.atoms.map((a) => `${a.el}${a.charge ? a.charge : ""}`).sort();
  it("reads an anion written alone, its charge last, as one is read in a salt: PF6-, BF4-, ClO4-", () => {
    expect(atomsOf("PF6-")).toEqual(["F", "F", "F", "F", "F", "F", "P-1"]);
    expect(atomsOf("BF4-")).toEqual(["B-1", "F", "F", "F", "F"]);
    // (an oxoanion as in a salt: its charge on an O)
    expect(atomsOf("ClO4-")).toEqual(["Cl", "O", "O", "O", "O-1"]);
    expect(abbreviationOf("PF6-")?.kind).toBe("reagent");
  });

  it("reads a group bound by an O with its charge there, and ions in parentheses counted: OTf-, (Cl-)2", () => {
    expect(atomsOf("OTf-")).toEqual(["C", "F", "F", "F", "O", "O", "O-1", "S"]);
    expect(atomsOf("(Cl-)2")).toEqual(["Cl-1", "Cl-1"]);
    // (an element's own ion alone is read as an element is, not as a reagent)
    expect(abbreviationOf("Cl-")).toBeUndefined();
  });
});

describe("O to O and S to S are bonded only where the label says so", () => {
  const smiles = (l: string) => abbreviationOf(l)?.smiles;
  it("a count of O or S that begins a label is no group: O2H, O2Et, O3H, S2Me", () => {
    for (const l of ["O2H", "O3H", "O2Me", "O2Et", "O2Ph", "O3Me", "O2NMe2", "O2SiMe3", "S2Me", "S3Me", "S2H"]) expect(smiles(l), l).toBeUndefined();
  });

  it("written out it is the peroxide, and the disulfide: OOH, OOtBu, SSMe, SSSMe", () => {
    // (by hand: -O-OH, -O-O-C(CH3)3, -S-S-CH3; an S=S is written only in brackets, S(S)Me)
    expect(smiles("OOH")).toBe("*[O][OH]");
    expect(smiles("OOtBu")).toBe("*[O][O]C(C)(C)C");
    expect(smiles("OOAc")).toBe("*[O][O]C(C)=O");
    expect(smiles("OOSO2Me")).toBe("*[O][O][S](C)(=[O])=[O]");
    expect(smiles("SSMe")).toBe("*[S][S]C");
    expect(smiles("SSPh")).toBe("*[S][S]c1ccccc1");
    expect(smiles("SSSMe")).toBe("*[S][S][S]C");
    expect(smiles("SeSMe")).toBe("*[Se][S]C");
    expect(smiles("S(S)Me")).toBe("*[S](C)=[S]");
    // (three O in a row, and an O-O on a divalent S or a trivalent P, are nothing anybody writes)
    for (const l of ["OOOH", "OOOMe", "OOSPh", "OOPPh2"]) expect(smiles(l), l).toBeUndefined();
  });

  it("counted behind a carbon that takes no more of them otherwise it is one too: a peracid's CO3H, CH2O2H - behind no other atom", () => {
    expect(smiles("CO3H")).toBe("*[C](=[O])[O][OH]");
    expect(smiles("CO3tBu")).toBe("*[C](=[O])[O][O]C(C)(C)C");
    expect(smiles("CH2O2H")).toBe("*[CH2][O][OH]");
    expect(smiles("CH2S2Me")).toBe("*[CH2][S][S]C");
    expect(smiles("CS2Me")).toBe("*[C](=[S])[S]C");
    expect(smiles("SO2OOH")).toBe("*[S](=[O])(=[O])[O][OH]");
    for (const l of ["SO4Me", "SO4H", "NHO2Me", "SiMe2O2Me"]) expect(smiles(l), l).toBeUndefined();
  });

  it("the O's before their S, P or N are that atom's: O2SPh the sulfone, O3SMe and OO2SMe the mesylate, O2NO the nitrate", () => {
    const same: [string, string][] = [
      ["O2SPh", "SO2Ph"], ["O2SMe", "SO2Me"], ["O2SCl", "SO2Cl"], ["O2SOMe", "SO2OMe"], ["O2SSPh", "SO2SPh"], ["O2SePh", "SeO2Ph"],
      ["O3SMe", "OSO2Me"], ["OO2SMe", "OSO2Me"], ["O3SOH", "OSO2OH"], ["O2NO", "ONO2"], ["O2NS", "SNO2"], ["O2PPh2", "OP(O)Ph2"],
    ];
    for (const [turned, written] of same) {
      expect(smiles(turned), turned).toBeDefined();
      expect(smiles(turned), turned).toBe(smiles(written));
    }
    expect(smiles("SO2Ph")).toBe("*[S](c1ccccc1)(=[O])=[O]");
    expect(smiles("OSO2Me")).toBe("*[O][S](C)(=[O])=[O]");
    expect(smiles("ONO2")).toBe("*O[N+](=O)[O-]");
    // (an H behind them: a sulfinic acid is SO2H, a sulfonic one SO3H; and one O before an S is a sulfenate's, as it says)
    for (const l of ["O2SH", "O3SH", "O2PH2"]) expect(smiles(l), l).toBeUndefined();
    expect(smiles("OSPh")).toBe("*[O][S]c1ccccc1");
  });

  it("an S after an N further on is no =S: ONS is no O-N=S, and typed so it is SNO; NS is N=S", () => {
    expect(smiles("ONS")).toBeUndefined();
    expect(smiles("SNO")).toBe("*[S][N]=[O]");
    expect(smiles("NS")).toBe("*[N]=[S]");
  });

  it("takes no group's name out of an element's symbol or a tBu: CH2POMe2 holds no POM, OBtBu2 no Bt; a thiocyanate at the end is one group, with its count", () => {
    expect(smiles("CH2POMe2")).toBe("*[CH2][P](C)(C)=[O]");
    expect(smiles("OBtBu2")).toBe("*[O][B](C(C)(C)C)C(C)(C)C");
    expect(smiles("PSCN2")).toBe("*[P](SC#N)SC#N");
    expect(smiles("CHSCN2")).toBe("*[CH](SC#N)SC#N");
  });

  it("SiPr and SiBu at a label's end, or a bracket's, are an S with an isopropyl or an isobutyl, as SiPr alone is: COSiPr a thioester, no silicon", () => {
    expect(smiles("COSiPr")).toBe("*[C](=[O])[S]C(C)C");
    expect(smiles("CSSiPr")).toBe("*[C](=[S])[S]C(C)C");
    expect(smiles("CSiPr")).toBe("*[C](C(C)C)=[S]");
    expect(smiles("COSiBu")).toBe("*[C](=[O])[S]CC(C)C");
    expect(smiles("C(O)SiPr")).toBe("*[C](=[O])[S]C(C)C");
    expect(smiles("CH(SiPr)2")).toBe("*[CH]([S]C(C)C)[S]C(C)C");
    // (a silicon with three groups is one, with one or two propyls and nothing else no group)
    expect(smiles("COSiPr3")).toBe("*[C](=[O])[Si](CCC)(CCC)CCC");
    expect(smiles("CH2SiPrMe2")).toBe("*[CH2][Si](CCC)(C)C");
    expect(smiles("OSiPr2")).toBeUndefined();
  });

  it("two O written one after the other on an S are its =O and the next atom, as on a C: SOOMe a sulfinate, SOSMe a thiosulfinate", () => {
    expect(smiles("SOOMe")).toBe("*[S](=[O])[O]C");
    expect(smiles("COOMe")).toBe("*[C](=[O])[O]C");
    expect(smiles("SOOH")).toBe("*[S](=[O])[OH]");
    expect(smiles("SOSMe")).toBe("*[S](=[O])[S]C");
    expect(smiles("SO2SPh")).toBe("*[S](=[O])(=[O])[S]c1ccccc1");
    expect(smiles("SSO2Ph")).toBe("*[S][S](c1ccccc1)(=[O])=[O]");
  });

  it("an =O is written right after its S, before what else is on it, and an S has more than two bonds only by it, or all to halogens", () => {
    expect(smiles("CH2SF5")).toBe("*[CH2][S]([F])([F])([F])([F])[F]");
    expect(smiles("SO2NMe2")).toBe("*[S](N(C)C)(=[O])=[O]");
    for (const l of ["SMeO2", "SPhO", "SMe3", "S(O)Me3", "SMe2Cl"]) expect(smiles(l), l).toBeUndefined();
  });

  it("an =O is read on no Si, Ge, Sn or B: SiOMe, SnOMe and BO are none", () => {
    for (const l of ["SiOMe", "GeOMe", "SnOMe", "BO", "BS"]) expect(smiles(l), l).toBeUndefined();
    expect(smiles("SiMe2OMe")).toBe("*[Si](C)(C)[O]C");
  });

  it("an O or an S right after a P with two bonds more is its =O or =S before an N or an O, PONMe2, and an O before an aryl, POPh; before an alkyl it is the ester's, POMe as POCH3, as in PSPh and AsOPh; in brackets each is itself", () => {
    expect(smiles("POPh2")).toBe("*[P](c1ccccc1)(c1ccccc1)=[O]");
    expect(smiles("PONMe2")).toBe("*P(=O)(N(C)C)");
    expect(smiles("POOMe")).toBe("*P(=O)(OC)");
    expect(smiles("POPh")).toBe("*P(=O)(c1ccccc1)");
    expect(smiles("PSPh")).toBe("*P(Sc1ccccc1)");
    expect(smiles("AsOPh")).toBe("*[As](Oc1ccccc1)");
    for (const l of ["POMe", "POCH3", "P(OMe)", "P(OCH3)"]) expect(smiles(l), l).toBe("*P(OC)");
    for (const l of ["POEt", "POCH2CH3", "POC2H5"]) expect(smiles(l), l).toBe("*P(OCC)");
    for (const l of ["POBn", "POCH2Ph"]) expect(smiles(l), l).toBe("*P(OCc1ccccc1)");
    expect(smiles("POiPr")).toBe("*P(OC(C)C)");
    expect(smiles("POCy")).toBe("*P(OC1CCCCC1)");
    for (const l of ["PSMe", "PSCH3"]) expect(smiles(l), l).toBe("*P(SC)");
    // (a group in brackets is on the P, as in PO(OEt)2)
    for (const l of ["PO(Me)", "PO(CH3)", "P(O)Me", "P(O)CH3"]) expect(smiles(l), l).toBe("*P(=O)(C)");
    expect(smiles("P(O)Ph")).toBe("*P(=O)(c1ccccc1)");
    expect(smiles("P(S)Ph")).toBe("*P(=S)(c1ccccc1)");
    expect(smiles("As(O)Ph")).toBe("*[As](=O)(c1ccccc1)");
    expect(abbreviationOf("P(O)Ph")?.name).toBe("phenyl and oxo on phosphorus");
    expect(smiles("P(OPh)")).toBe("*P(Oc1ccccc1)");
    // (and before a name written with its O, a silyl's or an acyl's: the ester)
    expect(smiles("POTBS")).toBe("*P(O[Si](C)(C)C(C)(C)C)");
    expect(smiles("POAc")).toBe("*P(OC(C)=O)");
  });
});
