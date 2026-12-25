// A label drawn on its bond's left whose letters split into the units of two compounds (docs/PDF.md, *A label shown one way and read
// another*): read as one of them, the other said. The compounds and their units worked out by hand.
import { describe, expect, it } from "vitest";
import { setCustomAbbreviations } from "../chem/abbreviations";
import { figureLabels } from "../../ui/features/Workspace/utils/figures";
import { labelSplits, otherReadings } from "./labelSplits";
import type { FigureRead } from "./read";
import { structureOf } from "./structure";

/** `text` in a figure with its one bond going to `partnerAt`: 30, to its right; -30, to its left. */
const drawn = (text: string, partnerAt: number): FigureRead => ({ atoms: [{ x: 0, y: 0, label: text }, { x: partnerAt, y: 0 }], bonds: [{ a: 0, b: 1, order: 1 }], bond: 30, left: { letters: [] } });
const readAs = (text: string, partnerAt = 30) => structureOf(drawn(text, partnerAt), figureLabels).atoms[0];
const said = (text: string, partnerAt = 30) => (readAs(text, partnerAt).unsure ?? []).filter((u) => /split either way/.test(u));

describe("the ways a turned label can be split", () => {
  it("MeO2SiPrN two ways: S and iPr, or Si and Pr", () => {
    expect(labelSplits("MeO2SiPrN").map((u) => u.join(" ")).sort()).toEqual(["Me O2 S iPr N", "Me O2 Si Pr N"]);
  });

  it("a count goes with its unit, a bracket is one unit, a hyphen stands alone, and a name may begin with a digit", () => {
    expect(labelSplits("Me3SiO")).toEqual([["Me3", "Si", "O"]]);
    expect(labelSplits("(MeO)2OP")).toEqual([["(MeO)2", "O", "P"]]);
    expect(labelSplits("Ph-O")).toEqual([["Ph", "-", "O"]]);
    expect(labelSplits("2-NaphHN")).toContainEqual(["2-Naph", "H", "N"]);
    // (an azide's N3, and a 2-naphthyl: the digits between them are not one count)
    expect(labelSplits("N32-NaphOC")).toContainEqual(["N3", "2-Naph", "O", "C"]);
  });

  it("none where a letter names nothing, or a bracket is not closed", () => {
    expect(labelSplits("qO")).toEqual([]);
    expect(labelSplits("(MeO")).toEqual([]);
  });

  it("a long word is split in no time: the ways are counted out up to a number", () => {
    expect(labelSplits("SiPr".repeat(30)).length).toBeLessThanOrEqual(200);
    expect(labelSplits(`${"SiPr".repeat(30)}q`)).toEqual([]);
  });
});

describe("a turned label two compounds are written as", () => {
  // (each: the text, what it is read as, and the other compound it is written for)
  it.each([
    // (P(tBu)Cl; and P(Bu) with a 2-chlorotrityl, Clt)
    ["CltBuP", "PtBuCl", "PBuClt"],
    // (C(O)(sBu)Me's letters; and a mesityl, Mes)
    ["MesBuOC", "COBuMes", "COsBuMe"],
  ])("%s: read as %s, and said that it may be %s", (text, as, other) => {
    expect(readAs(text).el).toBe(as);
    expect(said(text)).toEqual([`Read as ${as}, but ${text} written here may be ${other}: its letters can be split either way.`]);
  });

  it("is said too where its bond comes in from its left and it is read turned round", () => {
    expect(readAs("CltBuP", -30).el).toBe("PtBuCl");
    expect(said("CltBuP", -30)).toHaveLength(1);
  });

  // (MeOCO is MeO-C(O)-, never the acetate its units say from the other end; and none of these has a second split)
  it.each(["MeOCO", "MeSO2C", "Ph2PO", "Cl2PO", "Ph2AsO", "PhOS"])("%s, not read from its left, is said to be nothing else: its letters split one way", (text) => {
    expect(readAs(text, -30).el).toBe(text);
    expect(said(text, -30)).toEqual([]);
  });

  // (Me O2 S iPr N is N(iPr)SO2Me; Me O2 Si Pr N, its likelier units, is no group: two O's and a methyl leave a silicon no bond for the N)
  it.each([30, -30])("MeO2SiPrN, not read by its likelier units, says what it is by the other split (its bond's other end at %d)", (at) => {
    expect(readAs("MeO2SiPrN", at).el).toBe("MeO2SiPrN");
    expect(said("MeO2SiPrN", at)).toEqual(["MeO2SiPrN written here may be NiPrSO2Me: its letters can be split either way."]);
  });

  it("is not said where one split alone is a group: Me3SiPrN, no sulfur holding three methyls and an N", () => {
    expect(readAs("Me3SiPrN").el).toBe("NPrSiMe3");
    expect(said("Me3SiPrN")).toEqual([]);
  });

  it("is not said of a label read as it is written: PBuClt right of its bond", () => {
    expect(readAs("PBuClt", -30)).not.toHaveProperty("unsure");
    expect(said("NiPrSO2Me", -30)).toEqual([]);
    // (nor of a thiocyanate, though its letters turned round are an isothiocyanate's)
    expect(said("SCN", -30)).toEqual([]);
    expect(said("NCO", -30)).toEqual([]);
  });
});

describe("a label written one way for one compound", () => {
  it.each(
    ("Me3SiO TBSO TBDPSO TIPSO iPr3SiO tBuMe2SiO tBuPh2SiO F3CO2SHN MeO2SHN MeO2SMeN PhO2S TsO TsHN TfO MsO iPr2N Et2N Me2N iPrHN tBuHN PhHN tBuO iPrO sBuO nBuO MeO EtO BnO PhO AcO BzO iPrS nBuS sBuS tBuS PhS MeS " +
      "MeO2C EtO2C tBuO2C BnO2C HO2C HOOC MeOC PhOC BocHN CbzHN FmocHN AcHN PrN BocN MeN Bu3Sn Me3Sn Me3Si Et3Si iPr3Si Ph3P Ph2P O2N NC NCO OCN NCS SCN NCSe SeCN F3C F3CO Cl3C MeOH2C HOH2C PhH2C pinB PMBO MOMO THPO (MeO)2OP H2NOC H2NO2S HO3S")
      .split(" "),
  )("%s left of its bond: nothing said of its letters", (text) => {
    expect(readAs(text).el).not.toBe(text);
    expect(said(text)).toEqual([]);
  });

  it("two splits that name one compound are one reading: a silyl group's name, and its letters", () => {
    // (TBDPSO splits as TBDPS and O, and as TBD, P, S and O, which names no group)
    expect(labelSplits("TBDPSO").length).toBeGreaterThan(1);
    expect(otherReadings("TBDPSO", "OTBDPS")).toEqual([]);
    try {
      // (PhO given as a phenoxy's name, its bond at the O: PhOH2C is CH2 and PhO, and C, H2, O and Ph - one compound)
      setCustomAbbreviations([{ label: "PhO", smiles: "*Oc1ccccc1", name: "phenoxy" }]);
      expect(labelSplits("PhOH2C").length).toBeGreaterThan(1);
      expect(otherReadings("PhOH2C", "CH2OPh")).toEqual([]);
    } finally {
      setCustomAbbreviations([]);
    }
  });
});

it("a group of the user's own is a unit as soon as it is given, and none once it is taken away", () => {
  try {
    // (iPrN, a made-up name for a cyclopropyl: iPrNO splits as iPrN and O too)
    setCustomAbbreviations([{ label: "iPrN", smiles: "*C1CC1", name: "made up" }]);
    expect(labelSplits("iPrNO")).toContainEqual(["iPrN", "O"]);
  } finally {
    setCustomAbbreviations([]);
  }
  expect(labelSplits("iPrNO")).not.toContainEqual(["iPrN", "O"]);
});
