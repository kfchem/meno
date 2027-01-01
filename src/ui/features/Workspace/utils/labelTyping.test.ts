import { describe, expect, it } from "vitest";
import { labelKey, labelReading, labelTextOf, mayWrite, readLabel, wordsKey } from "./labelTyping";
import { keptLabel, liveLabel } from "../../../../lib/chem/smartLabel";
import { ELEMENTS } from "../../../../lib/chem/elements";
import { symbolsAsGroups } from "../../../../lib/chem/labelVariables";

describe("labelKey", () => {
  it("starts a label with the letter typed", () => {
    expect(labelKey({ key: "a", code: "KeyA", keyCode: 65 })).toBe("a");
    expect(labelKey({ key: "N", code: "KeyN", keyCode: 78 })).toBe("N");
  });

  it("takes the key pressed, not the input method's, with Japanese input on", () => {
    // WebKit gives an input method's key as "Process" (or the kana) and 229
    expect(labelKey({ key: "Process", code: "KeyA", keyCode: 229 })).toBe("a");
    expect(labelKey({ key: "あ", code: "KeyA", keyCode: 229, isComposing: true })).toBe("a");
  });

  it("starts a label with a (, by what the key gives, wherever a keyboard has it", () => {
    for (const code of ["Digit9", "Digit8", "Digit5"]) expect(labelKey({ key: "(", code, keyCode: 57 })).toBe("(");
    for (const key of ["(", "\uff08"]) expect(labelKey({ key, code: "Digit8", keyCode: 229 })).toBe("(");
    // (a command's is none: what is held is told by `mayWrite`)
    expect([mayWrite({ key: "(", ctrlKey: true }), mayWrite({ key: "(", metaKey: true })]).toEqual([false, false]);
  });

  it("starts nothing for other keys", () => {
    for (const key of [")", "[", "{", "9", "+", "-", " "]) expect(labelKey({ key, code: "Digit9", keyCode: 57 })).toBeNull();
    expect(labelKey({ key: "1", code: "Digit1", keyCode: 49 })).toBeNull();
    expect(labelKey({ key: "Enter", code: "Enter", keyCode: 13 })).toBeNull();
    expect(labelKey({ key: "Process", code: "Digit1", keyCode: 229 })).toBeNull();
  });
});

describe("wordsKey", () => {
  it("starts words with a letter, a digit or a sign, as typed - with no space and no key that writes nothing", () => {
    for (const key of ["r", "K", "8", "1", "(", "-", "+", "\u03b1", "\u00b0", "\u00e9", "\u5BA4"]) expect(wordsKey({ key, keyCode: 65 })).toBe(key);
    for (const key of [" ", "\u3000", "", "Enter", "Delete", "Dead", "F5", "Process"]) expect(wordsKey({ key, keyCode: 65 })).toBeNull();
  });

  it("takes the key pressed with an input method on: a letter, a capital with Shift, a digit, a sign with a key of its own", () => {
    const ime = (code: string, key = "Process", shiftKey = false) => wordsKey({ key, code, shiftKey, keyCode: 229 });
    expect([ime("KeyR"), ime("KeyK", "Process", true), ime("KeyA", "\u3042")]).toEqual(["r", "K", "a"]);
    expect([ime("Digit8"), ime("Numpad0"), ime("Digit1", "\u306c")]).toEqual(["8", "0", "1"]);
    expect([ime("Minus", "\u30fc"), ime("Comma"), ime("NumpadSubtract")]).toEqual(["-", ",", "-"]);
    // (with Shift, by what it gives: where a bracket is differs from keyboard to keyboard)
    expect([ime("Digit8", "\uff08", true), ime("Digit9", "(", true), ime("Digit8", "Process", true)]).toEqual(["(", "(", null]);
    expect([ime("Space", "\u3000"), ime("Enter"), ime("ArrowLeft")]).toEqual([null, null, null]);
    expect(wordsKey({ key: "Process", code: "Digit8", isComposing: true })).toBe("8");
  });

  it("with Option or AltGr held takes the sign the key gives, never the letter on the key; a label takes a letter it gives alone", () => {
    const AltGraph = (k: string) => k === "AltGraph";
    // (Option and 8, K and D on a Mac; AltGr and 7 or Q, as a browser may say it: Ctrl and Alt held)
    for (const e of [{ key: "\u2022", code: "Digit8", altKey: true }, { key: "\u02da", code: "KeyK", altKey: true }, { key: "\u2206", code: "KeyD", altKey: true, keyCode: 229 }, { key: "{", code: "Digit7", ctrlKey: true, altKey: true, getModifierState: AltGraph }, { key: "@", code: "KeyQ", getModifierState: AltGraph }]) {
      expect([mayWrite(e, true), wordsKey(e), labelKey(e)]).toEqual([true, e.key, null]);
    }
    for (const key of ["Dead", "Process", "\u00a0", "ArrowLeft"]) expect(wordsKey({ key, code: "KeyE", altKey: true, keyCode: 229 })).toBeNull();
    // (a command's: with \u2318 or Ctrl, and with Alt where it is no Mac's Option)
    const held = [{ key: "c", metaKey: true }, { key: "c", ctrlKey: true }, { key: "\u00e7", altKey: true, metaKey: true }, { key: "c", altKey: true, ctrlKey: true }];
    for (const e of held) expect([mayWrite(e, true), mayWrite(e, false)]).toEqual([false, false]);
    expect([mayWrite({ key: "f", altKey: true }, false), mayWrite({ key: "f" }, false)]).toEqual([false, true]);
  });
});

describe("a label read as it is meant (lib/chem/smartLabel)", () => {
  const kept = (t: string) => keptLabel(t, labelReading);
  const live = (t: string) => liveLabel(t, labelReading);

  it("reads letters typed small as capitals where that makes a label - the fewest letters changed", () => {
    // (the maintainer's examples)
    expect(kept("nh2")).toBe("NH2");
    expect(kept("obz")).toBe("OBz");
    expect(kept("hnfmoc")).toBe("NHFmoc");
    for (const [typed, label] of [
      ["otbs", "OTBS"], ["co2me", "CO2Me"], ["cf3", "CF3"], ["no2", "NO2"], ["nme2", "NMe2"], ["pph3", "PPh3"],
      ["sime3", "SiMe3"], ["ph", "Ph"], ["bn", "Bn"], ["ipr", "iPr"], ["oh", "OH"], ["sh", "SH"], ["tbs", "TBS"],
      ["nh3+", "NH3+"], ["13c", "13C"], ["r1", "R1"], ["2,6-dimebz", "2,6-diMeBz"], ["4-meoc6h4", "4-MeOC6H4"],
    ]) expect(kept(typed)).toBe(label);
    // (capitals typed stay: Co is cobalt, CO is not read)
    expect(kept("Co")).toBe("Co");
    // (what reads as it was typed stays: lowercase names)
    for (const name of ["dppf", "cod", "py"]) expect(kept(name)).toBe(name);
  });

  it("reads part of a structure before a whole molecule: an element or a group, not a complex or a reagent", () => {
    // (Co2Me reads as a complex of cobalt; CO2Me, the ester, is a group; HF is a reagent, Hf an element)
    expect(kept("co2me")).toBe("CO2Me");
    expect(kept("come")).toBe("COMe");
    expect(kept("hf")).toBe("Hf");
    expect(kept("co")).toBe("Co");
    for (const el of ["Cs", "Sn", "Os", "Pb"]) expect(kept(el.toLowerCase())).toBe(el);
  });

  it("reads deuterium only as typed: a D, never a d typed small", () => {
    expect(kept("CDCl3")).toBe("CDCl3");
    expect(kept("CD3")).toBe("CD3");
    expect(kept("pdcl2")).toBe("PdCl2");
    // (a group's name a D is part of, typed small, as ever)
    expect(kept("otbdps")).toBe("OTBDPS");
    // (typed as on a bond's left it is turned as H is: D3C, D3CO - and so typed small it is words)
    for (const [typed, k] of [["D3C", "CD3"], ["D3CO", "OCD3"], ["D3CS", "SCD3"], ["DO", "OD"], ["D2N", "ND2"], ["DNH", "NHD"], ["d3co", "d3co"], ["do", "do"]]) expect(kept(typed), typed).toBe(k);
  });

  it("reads no element after uranium from letters typed small", () => {
    expect(kept("nh")).toBe("NH");
    expect(kept("cn")).toBe("CN");
    expect(kept("no")).toBe("NO");
    expect(kept("lr")).toBe("LR");
    // (a group named as such an element is the group)
    expect(kept("ts")).toBe("Ts");
    expect(kept("fm")).toBe("Fm");
    // (nothing else to read: as typed)
    expect(kept("np")).toBe("np");
    // (typed as the symbol is written: the element)
    expect(kept("No")).toBe("No");
  });

  it("keeps a label typed as it is drawn on a bond's left as it reads from the bond - as it is shown, the letters as typed", () => {
    for (const [typed, shown, label] of [
      ["aco", "AcO", "OAc"], ["meo", "MeO", "OMe"], ["bochn", "BocHN", "NHBoc"], ["ho2c", "HO2C", "CO2H"],
      ["h2n", "H2N", "NH2"], ["f3c", "F3C", "CF3"], ["hnfmoc", "HNFmoc", "NHFmoc"],
    ]) {
      expect(live(typed)).toBe(shown);
      expect(kept(typed)).toBe(label);
    }
  });

  it("keeps a label the same however it is typed - small, as it is written, or as it is drawn on a bond's left (the maintainer, 2026-10-11)", () => {
    // (the label, as it is drawn on a bond's left, then typed small and otherwise)
    for (const [label, drawn, ...typings] of [
      ["OH", "HO", "oh", "ho", "hO", "oH"],
      ["OAc", "AcO", "oac", "aco"],
      ["OMe", "MeO", "ome", "meo"],
      ["OBn", "BnO", "obn", "bno"],
      ["OTs", "TsO", "ots", "tso"],
      ["NHAc", "AcHN", "HNAc", "nhac", "achn", "hnac"],
      ["CO2Me", "MeO2C", "co2me", "meo2c"],
      ["CN", "NC", "cn", "nc"],
      ["NH2", "H2N", "nh2", "h2n"],
      ["SH", "HS", "sh", "hs"],
      ["NHBoc", "BocHN", "HNBoc", "nhboc", "bochn", "hnboc"],
      ["CO2H", "HO2C", "co2h", "ho2c"],
      ["NO2", "O2N", "no2", "o2n"],
      ["OTBS", "TBSO", "otbs", "tbso"],
    ]) {
      for (const typed of [label, drawn, ...typings]) {
        expect(kept(typed), typed).toBe(label);
        // (as it is typed: the same letters in the same places)
        expect(live(typed).toLowerCase(), typed).toBe(typed.toLowerCase());
      }
      // (typed as it is written, or as it is drawn: shown as typed)
      for (const typed of [label, drawn]) expect(live(typed), typed).toBe(typed);
    }
    // (with its italic prefix hyphenated after the atom, however it was typed - rule 4 - turned round or not)
    for (const typed of ["OtBu", "otbu", "tBuO", "tbuo", "Ot-Bu", "t-BuO"]) expect(kept(typed), typed).toBe("Ot-Bu");
  });

  it("reads letters typed small as a heteroatom with its H or a group, as drawn on a bond's left, before any other reading (the maintainer, 2026-10-12)", () => {
    // (ho: the hydroxy group, not holmium - which is typed Ho)
    expect(live("ho")).toBe("HO");
    expect(kept("ho")).toBe("OH");
    expect(kept("Ho")).toBe("Ho");
    // (mes: MeS, the methylthio group - not mesityl, which is typed Mes)
    expect(live("mes")).toBe("MeS");
    expect(kept("mes")).toBe("SMe");
    for (const typed of ["MeS", "SMe", "sme"]) expect(kept(typed), typed).toBe("SMe");
    expect(kept("Mes")).toBe("Mes");
    // (typed in capitals, M and E are no word: nothing to read, nor to turn round - MES is no SEM)
    expect(live("MES")).toBe("MES");
    expect(kept("MES")).toBe("MES");
    // (what the letters spell drawn the other way round on no heteroatom, or of two elements, does not come first)
    for (const [typed, label] of [["fmoc", "Fmoc"], ["alloc", "Alloc"], ["troc", "Troc"], ["sn", "Sn"], ["sb", "Sb"], ["co", "Co"]])
      expect(kept(typed), typed).toBe(label);
  });

  it("keeps HN typed before a group as NH and the group, whatever its name starts with (rule 3), its prefix hyphenated however typed (rule 4)", () => {
    for (const [typed, label] of [
      ["HNtBu", "NHt-Bu"], ["hntbu", "NHt-Bu"], ["nhtbu", "NHt-Bu"], ["HNt-Bu", "NHt-Bu"], ["HNnBu", "NHn-Bu"], ["HNn-Pr", "NHn-Pr"],
      ["HNs-Bu", "NHs-Bu"], ["HNsec-Bu", "NHsec-Bu"], ["HNp-Ts", "NHp-Ts"], ["HNp-Tol", "NHp-Tol"], ["HNallyl", "NHallyl"],
      ["HNvinyl", "NHvinyl"], ["HN2-Naph", "NH2-Naph"], ["HN2-ClTrt", "NH2-ClTrt"], ["hn2-naph", "NH2-Naph"], ["hn1-naph", "NH1-Naph"],
      // (sBu, the letters typed: not S and Bu, nor hassium)
      ["HNsBu", "NHs-Bu"], ["hnsbu", "NHs-Bu"], ["nhsbu", "NHs-Bu"],
      // (and the prefixes of letters, and the groups that need the hyphen to read)
      ["hnsecbu", "NHsec-Bu"], ["HNsecBu", "NHsec-Bu"], ["nhsecbu", "NHsec-Bu"], ["hnpts", "NHp-Ts"], ["hnptol", "NHp-Tol"],
      // (N and iPr, not a complex of nickel: a label stands for part of a structure)
      ["HNiPr", "NHiPr"], ["hnipr", "NHiPr"],
    ]) {
      expect(kept(typed), typed).toBe(label);
      expect(live(typed).toLowerCase(), typed).toBe(typed.toLowerCase());
    }
    expect(live("hntbu")).toBe("HNtBu");
  });

  it("keeps HN typed before a group however its letters are read into names: HNMOM, though NMO is a reagent", () => {
    for (const typed of ["HNMOM", "hnmom", "nhmom", "MOMHN"]) expect(kept(typed), typed).toBe("NHMOM");
    for (const typed of ["HNMPM", "hnmpm"]) expect(kept(typed), typed).toBe("NHMPM");
    expect(live("hnmom")).toBe("HNMOM");
  });

  it("reads a heteroatom with a condensed group, as drawn on a bond's left, before an element: h3cs is SCH3, not caesium", () => {
    for (const typed of ["h3cs", "H3CS", "SCH3"]) expect(kept(typed), typed).toBe("SCH3");
    expect(live("h3cs")).toBe("H3CS");
    // (caesium, typed as its symbol is written)
    expect(kept("CsH3")).toBe("CsH3");
  });

  it("keeps a molecule as it is written where only a reading with no group turns it round: hsiet3 is HSiEt3", () => {
    for (const [typed, label] of [
      ["hsiet3", "HSiEt3"], ["HSiEt3", "HSiEt3"], ["hsime3", "HSiMe3"], ["hsicl3", "HSiCl3"], ["hsiph3", "HSiPh3"],
    ]) {
      expect(kept(typed), typed).toBe(label);
      expect(live(typed), typed).toBe(label);
    }
  });

  it("reads a group's name of one letter from letters typed small - z is Z, for Cbz - but only as part of a structure", () => {
    for (const [typed, label] of [
      ["z", "Z"], ["Z", "Z"], ["oz", "OZ"], ["zo", "OZ"], ["ZO", "OZ"], ["co2z", "CO2Z"], ["nhz", "NHZ"], ["hnz", "NHZ"],
    ]) expect(kept(typed), typed).toBe(label);
    expect(live("oz")).toBe("OZ");
    // (zinc and zirconium, and the groups whose names have a z, as ever)
    for (const [typed, label] of [["zn", "Zn"], ["zr", "Zr"], ["cbz", "Cbz"], ["bz", "Bz"], ["obz", "OBz"], ["moz", "Moz"]])
      expect(kept(typed), typed).toBe(label);
    // (their formulas too - zinc iodide, Schwartz's reagent - not Z and a nickel or rhodium complex)
    for (const [typed, label] of [
      ["zni2", "ZnI2"], ["zni", "ZnI"], ["cp2zrhcl", "Cp2ZrHCl"], ["zrhcl", "ZrHCl"], ["cp2zrh2", "Cp2ZrH2"], ["zrhbu", "ZrHBu"],
      ["znbu", "ZnBu"], ["cp2znbu", "Cp2ZnBu"], ["nhcbzpmb", "NHCbzPMB"],
    ]) {
      expect(kept(typed), typed).toBe(label);
      expect(live(typed), typed).toBe(label);
    }
    // (and Z in no complex of a metal: what reads as nothing else stays as typed - rule 5)
    for (const typed of ["hoz", "zpro", "zna"]) expect(kept(typed), typed).toBe(typed);
    // (nbz an N carrying a Bz - an atom and the group on it, by rule - not niobium and a Z)
    expect(kept("nbz")).toBe("NBz");
    // (but a reagent's or a ligand's name the letters spell comes before an atom carrying a group: nbs is NBS, tfp TFP - the
    // maintainer's ruling, 2026-10-13 - each written so as typed in capitals; an N carrying a group read where no name is spelt)
    for (const [typed, label] of [["nbs", "NBS"], ["tfp", "TFP"], ["nmp", "NMP"], ["nmo", "NMO"], ["NBs", "NBs"], ["PTf", "PTf"], ["nboc", "NBoc"], ["nts", "NTs"]])
      expect(kept(typed), typed).toBe(label);
  });

  it("reads a reagent's or a ligand's name before a metal's formula, from letters typed small (rule 6; the maintainer, 2026-10-13)", () => {
    // (reagents by name, and formulas read by rule - HOAc and TMSCl among them, no list needed)
    for (const name of ["TBME", "CDI", "CPME", "LAH"]) expect(labelReading(name), name).toEqual({ whole: true, named: true });
    for (const formula of ["HOAc", "HOBt", "HOAt", "HOSu", "TMSCl", "HoAc", "H2Zn", "PdCl2", "CpMe"]) expect(labelReading(formula), formula).toEqual({ whole: true });
    for (const [typed, label] of [
      // (no metal's symbol across a group's, a reagent's or a ligand's name the letters spell)
      ["tbme", "TBME"], ["cdi", "CDI"], ["tmscl", "TMSCl"], ["tbscl", "TBSCl"], ["tbsotf", "TBSOTf"], ["tmsotf", "TMSOTf"],
      ["tmscn", "TMSCN"], ["tipscl", "TIPSCl"], ["tmsoh", "TMSOH"], ["lah", "LAH"],
      // (nor holmium's from ho before a group: ho is HO - rule 3)
      ["hoac", "HOAc"], ["hobt", "HOBt"], ["hosu", "HOSu"], ["hoat", "HOAt"], ["hotf", "HOTf"], ["hots", "HOTs"], ["homs", "HOMs"],
      ["hocl", "HOCl"],
      // (a reagent's name before a formula)
      ["cpme", "CPME"],
      // (nor a group's name of two letters read as two elements' symbols: Ph is no P and H)
      ["phi", "PhI"], ["phio", "PhIO"], ["phi(oac)2", "PhI(OAc)2"], ["phi(ococf3)2", "PhI(OCOCF3)2"], ["phboc", "PhBoc"], ["phts", "PhTs"],
    ]) {
      expect(kept(typed), typed).toBe(label);
      expect(live(typed), typed).toBe(label);
    }
    // (a metal's formula typed as it is written is that, and one whose letters spell no name is read as ever)
    for (const typed of ["HoAc", "HoCl3", "TbCl3", "TbMe", "CdI"]) expect(kept(typed), typed).toBe(typed);
    for (const [typed, label] of [
      ["pdcl2", "PdCl2"], ["hocl3", "HoCl3"], ["tbcl3", "TbCl3"], ["cocl2", "CoCl2"], ["nicl2", "NiCl2"], ["pd(oac)2", "Pd(OAc)2"],
      ["co(oac)2", "Co(OAc)2"],
    ])
      expect(kept(typed), typed).toBe(label);
    // (of two formulas read by rule, the fewest letters made capitals, as ever: zinc hydride, not H2N and Z)
    expect(kept("h2zn")).toBe("H2Zn");
  });

  it("reads H typed before an element's symbol only: hTf is triflic acid, not T, H and F", () => {
    expect(kept("hTf")).toBe("HTf");
    expect(live("hTf")).toBe("HTf");
  });

  it("keeps a charge typed last where it was, turned round or not", () => {
    for (const typed of ["ho-", "HO-", "oh-", "OH-"]) {
      expect(kept(typed), typed).toBe("OH-");
      expect(live(typed).toLowerCase(), typed).toBe(typed.toLowerCase());
    }
    expect(live("ho-")).toBe("HO-");
    for (const typed of ["h3n+", "H3N+", "nh3+", "NH3+"]) expect(kept(typed), typed).toBe("NH3+");
    for (const typed of ["hs-", "HS-", "sh-"]) expect(kept(typed), typed).toBe("SH-");
    // (holmium, typed as its symbol is written)
    expect(kept("Ho-")).toBe("Ho-");
  });

  it("leaves what reads as it is written as it is: CO, Co, NH and every element's symbol", () => {
    expect(kept("CO")).toBe("CO");
    expect(kept("Co")).toBe("Co");
    expect(kept("co")).toBe("Co");
    // (as it is typed too: the label alone decides, wherever the atom is - on a metal or not)
    expect(["CO", "Co", "co"].map(live)).toEqual(["CO", "Co", "Co"]);
    expect(kept("NH")).toBe("NH");
    expect(kept("nh")).toBe("NH");
    expect(kept("OC")).toBe("OC");
    for (const e of ELEMENTS) {
      expect(kept(e.symbol), e.symbol).toBe(e.symbol);
      // (typed small: the element, up to uranium - but ho, above)
      if (e.number < 93 && e.symbol !== "Ho") expect(kept(e.symbol.toLowerCase()), e.symbol).toBe(e.symbol);
    }
  });

  it("keeps a molecule typed small as the molecule it reads as, not turned round - as typed in capitals", () => {
    for (const [typed, label] of [
      ["hcl", "HCl"], ["HCl", "HCl"], ["hbr", "HBr"], ["h2o", "H2O"], ["H2O", "H2O"], ["hac", "HAc"],
    ]) expect(kept(typed), typed).toBe(label);
    // (part of a structure before a whole molecule, still: hafnium, HF typed so)
    expect(kept("hf")).toBe("Hf");
    expect(kept("HF")).toBe("HF");
  });

  it("hyphenates an italic prefix, and leaves iPr as it is", () => {
    expect(kept("tbu")).toBe("t-Bu");
    expect(kept("sbu")).toBe("s-Bu");
    expect(kept("nbu")).toBe("n-Bu");
    expect(kept("co2tbu")).toBe("CO2t-Bu");
    expect(kept("ipr")).toBe("iPr");
  });

  it("hyphenates every italic prefix Meno knows, and finds the readings that need the hyphen (rule 4)", () => {
    for (const [typed, label] of [
      ["npent", "n-Pent"], ["nPent", "n-Pent"], ["nhex", "n-Hex"], ["nhept", "n-Hept"], ["noct", "n-Oct"],
      ["secbu", "sec-Bu"], ["secBu", "sec-Bu"], ["tertbu", "tert-Bu"], ["tertBu", "tert-Bu"],
      ["pTol", "p-Tol"], ["pNs", "p-Ns"], ["pns", "p-Ns"], ["pTs", "p-Ts"], ["pts", "p-Ts"],
      // (after an atom, in parentheses, and before a reagent's name)
      ["kotbu", "KOt-Bu"], ["KOtBu", "KOt-Bu"], ["co2tbu", "CO2t-Bu"], ["p(otol)3", "P(o-Tol)3"], ["mcpba", "m-CPBA"], ["mCPBA", "m-CPBA"],
    ]) expect(kept(typed), typed).toBe(label);
    // (not inside an element's symbol, nor a group's or a ligand's name as it is written)
    for (const typed of ["SnBu3", "CsF", "OsO4", "Me4tBuXPhos", "FmBoc", "TsCl"]) expect(kept(typed), typed).toBe(typed);
    // (as it is typed, only its letters' case changes)
    expect(live("npent")).toBe("nPent");
    expect(live("pts")).toBe("pTs");
    expect(live("secbu")).toBe("secBu");
  });

  it("leaves what reads as nothing as typed - no capital made", () => {
    expect(kept("x")).toBe("x");
    expect(kept("qj")).toBe("qj");
    expect(kept("")).toBe("");
  });

  it("reads a symbol for a kind of group as the name it is, as TBS - typed small, or as drawn on a bond's left", () => {
    // (the maintainer, 2026-10-13: PG, LG, EWG, EDG, Nu, E, Hal and Het are names; hal was AlH, het HEt)
    for (const [typed, label] of [
      ["pg", "PG"], ["lg", "LG"], ["ewg", "EWG"], ["edg", "EDG"], ["nu", "Nu"], ["e", "E"], ["hal", "Hal"], ["het", "Het"],
      ["opg", "OPG"], ["nhpg", "NHPG"], ["ch2hal", "CH2Hal"],
      // (typed as drawn on a bond's left: kept as it reads from the bond)
      ["PGO", "OPG"], ["pgo", "OPG"], ["pghn", "NHPG"], ["NuO", "ONu"],
    ]) expect(kept(typed), typed).toBe(label);
    // (an element still, where that changes fewer letters - and none after uranium from letters typed small)
    expect(kept("eu")).toBe("Eu");
    expect(kept("ne")).toBe("Ne");
    expect(live("nhpg")).toBe("NHPG");
  });

  it("reads condensed formulas as groups, by the H that makes a molecule of each", () => {
    for (const [typed, label] of [
      ["och3", "OCH3"], ["ch2oh", "CH2OH"], ["so2me", "SO2Me"], ["ocome", "OCOMe"], ["co2ch3", "CO2CH3"],
      ["conhme", "CONHMe"], ["cocl", "COCl"], ["ch2ph", "CH2Ph"], ["ochf2", "OCHF2"],
    ]) expect(kept(typed)).toBe(label);
  });

  it("reads a group named as an element is as the group (the maintainer, 2026-10-10)", () => {
    for (const g of ["Ac", "Pr", "Ts", "Fm", "At"]) expect(labelReading(g)).toEqual({ whole: false });
    expect(labelReading("Co")).toEqual({ whole: false, element: "Co" });
    expect(labelReading("HF")).toEqual({ whole: true });
    expect(labelReading("nh2")).toBeNull();
  });
});

describe("an element's symbol typed in any case (the maintainer, 2026-10-18)", () => {
  const kept = (t: string) => keptLabel(t, labelReading);
  const live = (t: string) => liveLabel(t, labelReading);
  const two = ELEMENTS.filter((e) => e.symbol.length === 2);

  it("keeps every two-letter symbol typed in its own case whole - and small, as ever, or as rule 3 turns it round", () => {
    for (const e of two) {
      expect(kept(e.symbol), e.symbol).toBe(e.symbol);
      expect(readLabel(kept(e.symbol), (x) => ELEMENTS.some((y) => y.symbol === x)).kind, e.symbol).not.toBe("text");
    }
    expect(kept("si")).toBe("Si");
    expect(kept("cl")).toBe("Cl");
    expect(kept("ho")).toBe("OH");
    expect(kept("co")).toBe("Co");
  });

  it("reads one typed in capitals as the element - not one element and another: SI is Si", () => {
    expect(live("SI")).toBe("Si");
    expect(kept("SI")).toBe("Si");
    // (a small letter first: as the rules read it, oH as OH)
    expect(kept("oH")).toBe("OH");
    for (const t of ["CL", "BR", "NA", "SE", "FE", "ZN", "PD", "PT", "MG", "AL"]) expect(kept(t), t).toBe(t[0] + t[1].toLowerCase());
    // (a charge after it stays after it)
    expect(kept("FE+")).toBe("Fe+");
    // (the element, not turned round as drawn on a bond's left: that only to a heteroatom first)
    expect(kept("SB")).toBe("Sb");
    expect(kept("EU")).toBe("Eu");
  });

  it("leaves those the letters as typed read otherwise: a ligand's name, a whole molecule, rule 3, none after uranium", () => {
    // (carbon monoxide; hydrogen fluoride; as drawn on a bond's left)
    expect(kept("CO")).toBe("CO");
    expect(kept("HF")).toBe("HF");
    expect(kept("HO")).toBe("OH");
    expect(kept("HS")).toBe("SH");
    expect(kept("SN")).toBe("NS");
    // (cyano, nitroso, an NH - no copernicium, nobelium or nihonium)
    expect(kept("CN")).toBe("CN");
    expect(kept("NO")).toBe("NO");
    expect(kept("NH")).toBe("NH");
    expect(kept("FM")).toBe("FM");
    // (PO is P and O - Po, so typed, polonium: the maintainer, 2026-10-18)
    expect(kept("PO")).toBe("PO");
    expect(readLabel(kept("Po"), (x) => ELEMENTS.some((y) => y.symbol === x))).toMatchObject({ kind: "element", el: "Po" });
  });

  const element = (t: string) => {
    const read = readLabel(kept(t), (x) => ELEMENTS.some((y) => y.symbol === x));
    return read.kind === "element" ? read : null;
  };

  it("SR and RN are a sulfur and a nitrogen with an R, as they are typed; Sr and Rn are strontium and radon, and so are sr and rn", () => {
    for (const t of ["SR", "RN"]) {
      expect([live(t), kept(t)], t).toEqual([t, t]);
      expect(element(t), t).toBeNull();
    }
    // (drawn as OR and NR are: the S, and the N, at the bond, the R behind it)
    expect(symbolsAsGroups(kept("SR"), 1)?.outward).toBe("SMe");
    expect(symbolsAsGroups(kept("RN"), 2)?.outward).toBe("NMe");
    for (const [t, el] of [["Sr", "Sr"], ["sr", "Sr"], ["Rn", "Rn"], ["rn", "Rn"]]) expect(element(t), t).toEqual({ kind: "element", el, charge: 0 });
  });

  it("with one plus they are a sulfonium's and an ammonium's; with any other charge no S or N with an R has it, and they are the element", () => {
    for (const t of ["SR+", "RN+"]) expect([live(t), kept(t)], t).toEqual([t, t]);
    expect(element("SR++")).toEqual({ kind: "element", el: "Sr", charge: 2 });
    expect(element("Sr2+")).toEqual({ kind: "element", el: "Sr", charge: 2 });
    expect(kept("SR-")).toBe("Sr-");
  });

  it("reads each two-letter symbol of the table, typed in capitals, as is said here: the elements, and what the rest are", () => {
    const elements = "HE LI BE NE NA MG AL SI CL AR CA SC TI CR MN FE NI CU ZN GA GE AS SE BR KR RB ZR NB MO TC RU RH PD AG SB TE XE BA LA CE PM SM EU GD TB DY ER TM YB LU TA RE IR PT AU HG TL PB BI FR RA TH PA".split(" ");
    const others: Record<string, string> = {
      SR: "SR", RN: "RN", PO: "PO", CS: "CS", CD: "CD", ND: "ND", CO: "CO", HF: "HF", PR: "PR", AT: "AT", AC: "AC",
      // (turned round, as drawn on a bond's left)
      HO: "OH", HS: "SH", SN: "NS", IN: "NI", OS: "SO", ES: "SE", DB: "BD", DS: "SD",
    };
    for (const e of two) {
      const t = e.symbol.toUpperCase();
      expect(kept(t), t).toBe(elements.includes(t) ? e.symbol : (others[t] ?? t));
      // (none left out of the two lists but those after uranium)
      if (e.number <= 92) expect(elements.includes(t) || t in others, t).toBe(true);
    }
  });
});

describe("a label turned round by its groups, and letters that are a metal's or a structure's (lib/chem/smartLabel, rules 1, 3 and 6)", () => {
  const kept = (t: string) => keptLabel(t, labelReading);

  it("is kept as the same group read from the bond, in either case of letters", () => {
    for (const [typed, label] of [
      ["PhSO2", "SO2Ph"], ["phso2", "SO2Ph"], ["MeSO3", "OSO2Me"], ["meso3", "OSO2Me"], ["PhSO", "SOPh"], ["phso", "SOPh"],
      ["O2NO", "ONO2"], ["o2no", "ONO2"], ["MeSS", "SSMe"], ["mess", "SSMe"], ["meso", "SOMe"], ["SStBu", "SSt-Bu"], ["sstbu", "SSt-Bu"],
      ["tsnh", "NHTs"], ["me2nss", "SSNMe2"], ["ONS", "SNO"],
      // (what it was, as before)
      ["PhO2S", "SO2Ph"], ["TsO", "OTs"], ["O2N", "NO2"], ["MeS", "SMe"], ["MeO2C", "CO2Me"], ["SO2Ph", "SO2Ph"],
    ]) expect(kept(typed), typed).toBe(label);
  });

  it("a metal typed last, with what is on it and one bond to come, is kept with the metal first, at the bond", () => {
    for (const [typed, label] of [
      ["ClZn", "ZnCl"], ["clzn", "ZnCl"], ["BrZn", "ZnBr"], ["IZn", "ZnI"], ["BrMg", "MgBr"], ["PhHg", "HgPh"], ["AcOHg", "HgOAc"],
      ["Cl2Al", "AlCl2"], ["Et2Al", "AlEt2"], ["ZnCl", "ZnCl"], ["MgBr", "MgBr"],
      // (no bond left for a carbon, or more than one: as typed)
      ["Me2Zn", "Me2Zn"], ["Cl2Zn", "Cl2Zn"], ["MeAl", "MeAl"], ["NaCl", "NaCl"],
    ]) expect(kept(typed), typed).toBe(label);
  });

  it("what is another compound turned, or two, stays words as typed", () => {
    for (const l of ["PhCO", "PhCO2", "MeCO2", "HSO3", "Ph2PO"]) {
      expect(kept(l), l).toBe(l);
      expect(labelReading(l), l).toBeNull();
    }
  });

  it("an alkyl after a P and an O or an S is the ester's, named or written out: pome is POMe, poch3 POCH3, no POM; an aryl is on the P", () => {
    for (const [typed, label] of [["pome", "POMe"], ["poch3", "POCH3"], ["poet", "POEt"], ["pobn", "POBn"], ["psme", "PSMe"], ["poph", "POPh"], ["ponme2", "PONMe2"]]) {
      expect(kept(typed), typed).toBe(label);
      expect(labelReading(label), label).not.toBeNull();
    }
  });

  it("CS, CD and ND are C and S, and deuterium's, no caesium, cadmium or neodymium; Cs, Cd and Nd are", () => {
    for (const l of ["CS", "CD", "ND", "Cs", "Cd", "Nd"]) expect(kept(l), l).toBe(l);
    for (const l of ["CS", "CD", "ND"]) expect(labelReading(l)?.element, l).toBeUndefined();
  });

  it("letters each in a word as they are typed stay so: SiMe2, CHiPr", () => {
    for (const l of ["SiMe2", "SiPh2", "CHiPr", "SiEt2O"]) expect(kept(l), l).toBe(l);
  });

  it("a metal whose symbol a structure's letters spell is read from small letters in a formula of its own only", () => {
    for (const [typed, label] of [["cocl2", "CoCl2"], ["cs2co3", "Cs2CO3"], ["oso4", "OsO4"], ["cp2co", "Cp2Co"], ["co(oac)2", "Co(OAc)2"], ["uo2", "UO2"]]) expect(kept(typed), typed).toBe(label);
    for (const [typed, not] of [["phco", /Co/], ["hoco", /Co|Ho/], ["hocome", /Co|Ho/], ["honhme", /Ho/], ["hoso2ph", /Ho|Os/], ["tsoco2", /Co/], ["cnos", /Os/], ["mscu", /U/], ["h2po", /Po/], ["phsco", /Sc|Co/], ["tbuco2co", /Tb|U|Co/]] as const) expect(kept(typed), typed).not.toMatch(not);
  });
});

describe("a symbol for a kind of group typed as it is written", () => {
  it("is that symbol, none of its letters made a metal's or an atom's", () => {
    // (AlkO was kept AlKO, an aluminium, a potassium and an oxygen)
    for (const l of ["AlkO", "AlkOH", "AlkS", "AlkNH", "ArylO", "CO2Alk"]) expect(keptLabel(l, labelReading), l).toBe(l);
    expect(keptLabel("KAlO2", labelReading)).toBe("KAlO2");
    expect(keptLabel("kalo2", labelReading)).toBe("KAlO2");
  });
});

describe("readLabel", () => {
  const isElement = (s: string) => ["C", "N", "O", "Fe", "Na", "Cl", "S"].includes(s);
  it("reads an element with its charge, H and mass number", () => {
    expect(readLabel("N+", isElement)).toEqual({ kind: "element", el: "N", charge: 1 });
    expect(readLabel("O-", isElement)).toEqual({ kind: "element", el: "O", charge: -1 });
    expect(readLabel("NH3+", isElement)).toEqual({ kind: "element", el: "N", charge: 1 });
    expect(readLabel("Fe2+", isElement)).toEqual({ kind: "element", el: "Fe", charge: 2 });
    expect(readLabel("Fe+2", isElement)).toEqual({ kind: "element", el: "Fe", charge: 2 });
    expect(readLabel("N++", isElement)).toEqual({ kind: "element", el: "N", charge: 2 });
    expect(readLabel("O−", isElement)).toEqual({ kind: "element", el: "O", charge: -1 });
    expect(readLabel("13C", isElement)).toEqual({ kind: "element", el: "C", charge: 0, isotope: 13 });
    expect(readLabel("OH", isElement)).toEqual({ kind: "element", el: "O", charge: 0 });
  });

  it("keeps the H typed on a metal or on tin, which is given none by the drawing: CuH, SnH3 and NaH are labels, Cu and SiH3 the element", () => {
    const el = (s: string) => ELEMENTS.some((e) => e.symbol === s);
    for (const l of ["CuH", "ZnH", "PdH2", "AlH2", "SnH3", "NaH"]) expect(readLabel(l, el), l).toEqual({ kind: "text", el: l });
    for (const [l, e] of [["Cu", "Cu"], ["Hg", "Hg"], ["Ho", "Ho"], ["SiH3", "Si"], ["BH2", "B"], ["PH2", "P"]]) expect(readLabel(l, el), l).toEqual({ kind: "element", el: e, charge: 0 });
    // (typed small, chosen as before: a nickel hydride, no N and I)
    for (const [typed, k] of [["nih", "NiH"], ["cuh", "CuH"], ["HZn", "ZnH"], ["H3Sn", "SnH3"]]) expect(keptLabel(typed, labelReading), typed).toBe(k);
  });

  it("reads a charge alone as one for the atom as it is", () => {
    expect(readLabel("+", isElement)).toEqual({ kind: "charge", charge: 1 });
    expect(readLabel("2-", isElement)).toEqual({ kind: "charge", charge: -2 });
  });

  it("keeps anything else as a label, as typed", () => {
    expect(readLabel("OMe", isElement)).toEqual({ kind: "text", el: "OMe" });
    expect(readLabel("CO2H", isElement)).toEqual({ kind: "text", el: "CO2H" });
    expect(readLabel("Me", isElement)).toEqual({ kind: "text", el: "Me" });
  });
});

describe("labelTextOf", () => {
  it("types an atom's label back as readLabel reads it", () => {
    expect(labelTextOf({ el: "N", charge: 1 })).toBe("N+");
    expect(labelTextOf({ el: "Fe", charge: 2 })).toBe("Fe2+");
    expect(labelTextOf({ el: "O", charge: -1 })).toBe("O-");
    expect(labelTextOf({ el: "C", isotope: 13 })).toBe("13C");
    expect(labelTextOf({ el: "C", charge: 1 })).toBe("C+");
    expect(labelTextOf({ el: "C" })).toBe("");
    expect(labelTextOf({ el: "O" })).toBe("O");
  });
});

describe("a long text typed", () => {
  it("is asked for as it is typed, and in no other writing: a SMILES of several molecules is no label however it is written", () => {
    const asked: string[] = [];
    const reads = (label: string) => (asked.push(label), null);
    const long = Array(8).fill("CC(=O)Oc1ccccc1C(=O)O").join(".");
    expect(keptLabel(long, reads)).toBe(long);
    expect(liveLabel(long, reads)).toBe(long);
    expect(new Set(asked)).toEqual(new Set([long]));
    // (a short one is tried in its other writings, as ever)
    asked.length = 0;
    keptLabel("npent", reads);
    expect(asked.length).toBeGreaterThan(3);
  });
});
