// Held beside labelCharges.test.ts and wholeIonLabel.test.ts: an ion typed as chemists write it, its charge behind it - SO42-, Fe 3+,
// Ca2+ 2Cl- -, set and read alike wherever it is typed. Each ion's charge, atoms and drawing are written here by hand.
import { describe, expect, it } from "vitest";
import { labelRead } from "./abbreviationPlace";
import { abbreviationOf, abbreviationStructure, circledRuns, labelRuns, wholeIon } from "./abbreviations";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "./acs";
import { captionLines, captionRuns } from "./captions";
import { chargeWritten, elementHasCharge, ionsBeside } from "./chargeWritten";
import { ionsFromBond, readOnBonds } from "./labelOnBonds";
import { buildTextLabels, type Atom, type Bond, type TextRun } from "./layout2d";
import { structureFormula } from "./ligands";
import { keptLabel } from "./smartLabel";

const opts = (circleCharges = true) => ({ ...acsWorldOptions([], [], { units: "world" as const }), circleCharges });
/** Runs as one line, those set alike joined: counts after "_", raised after "^", a sign in its circle in braces, a minus as typed. */
const said = (runs: readonly TextRun[]) =>
  runs
    .map((r) => ({ t: r.text, how: r.mark ? "{" : r.sup ? "^" : r.sub ? "_" : "" }))
    .reduce<{ t: string; how: string }[]>((out, r) => (out.length && out[out.length - 1].how === r.how && r.how !== "{" ? (out[out.length - 1].t += r.t, out) : [...out, r]), [])
    .map((r) => (r.how === "{" ? `{${r.t}}` : r.how + r.t))
    .join("|")
    .replace(/\u2212/g, "-");
const page = (el: string, deg: number | null = null, circles = true) => {
  const atoms = [{ id: 1, x: 0, y: 0, el }, ...(deg === null ? [] : [{ id: 2, x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180), el: "C" }])] as Atom[];
  const bonds: Bond[] = deg === null ? [] : [{ a1: 0, a2: 1, order: 1 }];
  return said(buildTextLabels(atoms, opts(circles), bonds).filter((t) => t.atom === 0).flatMap((t) => t.runs!));
};
const chargeOf = (label: string) => abbreviationStructure(label)?.atoms.reduce((n, a) => n + (a.charge ?? 0), 0);

/** What is typed, how it is set, and the ion: its formula and its charge. */
const IONS: [string, string, string, number][] = [
  ["SO42-", "SO|_4|^2-", "O4S", -2],
  ["PO43-", "PO|_4|^3-", "O4P", -3],
  ["CO32-", "CO|_3|^2-", "CO3", -2],
  ["HPO42-", "HPO|_4|^2-", "HO4P", -2],
  ["SO32-", "SO|_3|^2-", "O3S", -2],
  ["CrO42-", "CrO|_4|^2-", "CrO4", -2],
  ["Cr2O72-", "Cr|_2|O|_7|^2-", "Cr2O7", -2],
  ["SiF62-", "SiF|_6|^2-", "F6Si", -2],
  ["PtCl42-", "PtCl|_4|^2-", "Cl4Pt", -2],
  ["Hg22+", "Hg|_2|^2+", "Hg2", 2],
  ["[Fe(CN)6]3-", "[Fe(CN)|_6|]|^3-", "C6FeN6", -3],
  ["[Cu(NH3)4]2+", "[Cu(NH|_3|)|_4|]|^2+", "CuH12N4", 2],
  ["Cu(NH3)42+", "Cu(NH|_3|)|_4|^2+", "CuH12N4", 2],
  ["SO4 2-", "SO|_4|^ 2-", "O4S", -2],
  ["Cu(NH3)4 2+", "Cu(NH|_3|)|_4|^ 2+", "CuH12N4", 2],
  ["[SiF6] 2-", "[SiF|_6|]|^ 2-", "F6Si", -2],
  ["SO4(2-)", "SO|_4|^(2-)", "O4S", -2],
  ["SO4--", "SO|_4|^--", "O4S", -2],
];
/** Those of one charge: as in a circle on the page and in a row, plain in words. */
const OF_ONE: [string, string, string, number][] = [
  ["H3O+", "H|_3|O|{+}", "H3O", 1],
  ["NMe4+", "NMe|_4|{+}", "C4H12N", 1],
  ["MnO4-", "MnO|_4|{-}", "MnO4", -1],
  ["NO3-", "NO|_3|{-}", "NO3", -1],
  ["I3-", "I|_3|{-}", "I3", -1],
];

describe("an ion written with its charge behind it", () => {
  it.each(IONS)("%s is set %s on the page, while it is typed, in a row and in words, and is %s of charge %d", (el, set, formula, charge) => {
    expect(page(el)).toBe(set);
    expect(page(el, null, false)).toBe(set);
    expect(said(labelRuns(el))).toBe(set);
    expect(said(circledRuns(el))).toBe(set);
    expect(said(captionRuns(el))).toBe(set);
    expect(structureFormula(abbreviationStructure(el)!)).toBe(formula);
    expect(chargeOf(el)).toBe(charge);
    expect(abbreviationStructure(el)!.attach).toEqual([]);
  });

  it.each(OF_ONE)("%s, of one charge, is set %s, its sign plain in words, and is %s of charge %d", (el, set, formula, charge) => {
    expect(page(el)).toBe(set);
    expect(said(circledRuns(el))).toBe(set);
    const plain = set.replace(/\{(.)\}/, "^$1");
    expect(page(el, null, false)).toBe(plain);
    expect(said(labelRuns(el))).toBe(plain);
    expect(said(captionRuns(el))).toBe(plain);
    expect(structureFormula(abbreviationStructure(el)!)).toBe(formula);
    expect(chargeOf(el)).toBe(charge);
  });

  it("is the very structure the same ion in square brackets is", () => {
    for (const [bare, brackets] of [["SO42-", "[SO4]2-"], ["PO43-", "[PO4]3-"], ["Cr2O72-", "[Cr2O7]2-"], ["PtCl4 2-", "[PtCl4]2-"], ["Cu(NH3)4 2+", "[Cu(NH3)4]2+"], ["Fe(CN)64-", "[Fe(CN)6]4-"], ["H3O+", "[H3O]+"], ["MnO4-", "[MnO4]-"]])
      expect(abbreviationStructure(bare), bare).toEqual(abbreviationStructure(brackets));
  });

  it("is mercury(I)'s of two mercuries, one bond between them, a charge on each", () => {
    const s = abbreviationStructure("Hg22+")!;
    expect(s.atoms.map((a) => [a.el, a.charge])).toEqual([["Hg", 1], ["Hg", 1]]);
    expect(s.bonds).toEqual([{ a1: 0, a2: 1, order: 1 }]);
  });

  it("a metal's figure goes up with its sign, however the charge is written", () => {
    for (const [el, set] of [["Fe3+", "Fe|^3+"], ["Cu2+", "Cu|^2+"], ["Mg2+", "Mg|^2+"], ["Al3+", "Al|^3+"], ["Pd2+", "Pd|^2+"], ["M2+", "M|^2+"], ["Ln3+", "Ln|^3+"], ["Fe 3+", "Fe|^ 3+"], ["Fe(3+)", "Fe|^(3+)"], ["Fe+++", "Fe|^+++"], ["PdL2 2+", "PdL|_2|^ 2+"]]) {
      expect(said(labelRuns(el)), el).toBe(set);
      expect(said(circledRuns(el)), el).toBe(set);
      expect(said(captionRuns(el)), el).toBe(set);
    }
  });

  it("a count stays a count: one figure on a nonmetal or on a formula of several parts, a one before the last, a cage of carbons", () => {
    for (const [el, set] of [["PF6-", "PF|_6|^-"], ["O2-", "O|_2|^-"], ["N3-", "N|_3|^-"], ["VO2+", "VO|_2|^+"], ["C10H15-", "C|_10|H|_15|^-"], ["C60-", "C|_60|^-"], ["C84-", "C|_84|^-"], ["C602-", "C|_60|^2-"], ["B12H122-", "B|_12|H|_12|^2-"]]) {
      expect(said(labelRuns(el)), el).toBe(set);
      expect(said(captionRuns(el)), el).toBe(set);
    }
    // (no charge written: C60 has none)
    expect(said(captionRuns("C60"))).toBe("C|_60");
    expect(chargeWritten("C60")).toBeNull();
  });

  it("is no ion where it is a group's label, a word or a formula no ion has: nothing is guessed", () => {
    for (const el of ["SO3-", "CO2-", "NMe3+", "PO32-", "OPO32-", "PPh3+", "CH2-", "Me-", "NiPr-", "NnBu-", "ortho-", "TS1-", "cat+", "SO43-", "BF42-", "NH42+", "C60-", "Ala-"]) expect(abbreviationOf(el)?.kind, el).toBeUndefined();
    // (words with a figure and a dash after them are words still)
    for (const el of ["C++", "NaOH 3-", "CO2 - the gas", "step 2+", "A 2+"]) expect(said(captionRuns(el)).includes("^"), el).toBe(false);
  });

  it("a phosphate's or a phosphonate's two charges are read on its bond, as they are in parentheses: OPO32-, PO3 2-", () => {
    for (const [a, b] of [["PO32-", "PO3(2-)"], ["PO3 2-", "PO3(2-)"], ["OPO32-", "OPO3(2-)"]]) {
      const read = readOnBonds(a, [{ order: 1, to: { el: "C" } }]);
      expect(read?.takes, a).toBe(1);
      expect(read, a).toEqual(readOnBonds(b, [{ order: 1, to: { el: "C" } }]));
      expect(read!.s.atoms.filter((x) => x.charge).map((x) => [x.el, x.charge])).toEqual([["O", -1], ["O", -1]]);
    }
    expect(page("OPO32-", 180)).toBe("OPO|_3|^2-");
  });

  it("an element has the charges it can have: iodide is of one, and I3- three iodines", () => {
    for (const [el, q] of [["Fe", 3], ["Al", 3], ["O", -2], ["S", -2], ["N", -3], ["Cl", -1], ["H", -1], ["Sn", 4], ["C", -4], ["Fe", -2]] as const) expect(elementHasCharge(el, q), `${el} ${q}`).toBe(true);
    for (const [el, q] of [["I", -3], ["Cl", -2], ["O", -3], ["S", -3], ["H", 2], ["O", 2], ["C", -60], ["Hg", 22]] as const) expect(elementHasCharge(el, q), `${el} ${q}`).toBe(false);
  });
});

describe("ions side by side", () => {
  it("each has its charge raised, one of one in its circle, and a figure before an ion is how many there are", () => {
    for (const [el, set, plain] of [
      ["NMe3+ Cl-", "NMe|_3|{+}| Cl|{-}", "NMe|_3|^+| Cl|^-"],
      ["Na+ Cl-", "Na|{+}| Cl|{-}", "Na|^+| Cl|^-"],
      ["Ca2+ 2Cl-", "Ca|^2+| 2Cl|{-}", "Ca|^2+| 2Cl|^-"],
      ["2Na+ SO42-", "2Na|{+}| SO|_4|^2-", "2Na|^+| SO|_4|^2-"],
    ]) {
      expect(page(el), el).toBe(set);
      expect(said(circledRuns(el)), el).toBe(set);
      expect(page(el, null, false), el).toBe(plain);
      expect(said(labelRuns(el)), el).toBe(plain);
      expect(said(captionRuns(el)), el).toBe(plain);
    }
  });

  it("are read as those ions together", () => {
    for (const [el, formula, charges] of [
      ["Na+ Cl-", "ClNa", [1, -1]],
      ["Ca2+ 2Cl-", "CaCl2", [2, -1, -1]],
      ["2Na+ SO42-", "Na2O4S", [1, 1, -1, -1]],
      ["NH4+ Cl-", "ClH4N", [1, -1]],
      ["Mg2+ SO4 2-", "MgO4S", [2, -1, -1]],
    ] as const) {
      const s = abbreviationStructure(el)!;
      const counts = (f: string) => [...f.matchAll(/([A-Z][a-z]?)(\d*)/g)].map((m) => m[1] + (m[2] || "1")).sort();
      expect(counts(structureFormula(s)), el).toEqual(counts(formula));
      expect(s.atoms.flatMap((a) => a.charge ?? []).sort(), el).toEqual([...charges].sort());
      expect(s.attach).toEqual([]);
    }
    // (an ammonium of three groups wants its fourth: no compound of the dictionary's)
    expect(abbreviationOf("NMe3+ Cl-")).toBeUndefined();
    for (const el of ["Na+ rt", "THF 2+ h", "Na+ and Cl-", "Cl- "]) expect(ionsBeside(el), el).toBeNull();
  });

  it("are one label however they were typed: the group at the bond first, from its atom - read, kept and drawn alike, the bond on either side", () => {
    const on = [{ order: 1 as const, to: { el: "C" } }];
    const reads = (l: string) => (abbreviationOf(l) ? { whole: true } : null);
    for (const [from, ...ways] of [
      ["NMe3+ Cl-", "Cl- Me3N+", "Cl- NMe3+", "Me3N+ Cl-"],
      ["NH3+ Cl-", "Cl- H3N+", "H3N+ Cl-"],
      ["PPh3+ Br-", "Br- Ph3P+"],
      ["CO2- Na+", "Na+ CO2-"],
      ["PO32- 2Na+", "2Na+ PO32-"],
      ["NMe3+ PF6-", "PF6- Me3N+"],
    ])
      for (const el of [from, ...ways]) {
        expect(ionsFromBond(el, 1), el).toBe(from);
        expect(keptLabel(el, reads), el).toBe(from);
        expect(readOnBonds(el, on)!.s.atoms.map((a) => a.el + (a.charge ?? "")).sort(), el).toEqual(readOnBonds(from, on)!.s.atoms.map((a) => a.el + (a.charge ?? "")).sort());
        // (and where it is not kept so, a file's: drawn so all the same)
        for (const deg of [180, 210, 90, 270, 0, 30]) for (const circles of [true, false]) expect(page(el, deg, circles), `${el} at ${deg}`).toBe(page(from, deg, circles));
      }
    // (each sign with its own, the bond at the group whichever side it is on)
    expect([page("Cl- Me3N+", 180), page("Cl- Me3N+", 0)]).toEqual(["NMe|_3|{+}| Cl|{-}", "Cl|{-}| Me|_3|N"]);
    // (whole ions side by side, and what no bond has, stay as typed; and at a bond each has its own sign too)
    for (const el of ["Na+ Cl-", "Na+ PF6-", "2Na+ SO42-", "NH4+ Cl-", "K+ OH-", "NMe3+ rt"]) {
      expect(ionsFromBond(el, 1), el).toBeNull();
      expect(keptLabel(el, reads), el).toBe(el);
    }
    expect(page("Na+ Cl-", 0)).toBe("Na|{+}| Cl");
  });

  it("alone, the group has an H where its bond would be, as any group has: NMe3+ Cl- is trimethylammonium chloride - and an O- or an S- by itself is no ion", () => {
    const alone = (el: string) => labelRead(el, [])?.atoms.map((a) => a.el + (a.hs ? `H${a.hs}` : "") + (a.charge ? (a.charge > 0 ? "+" : "-") : ""));
    for (const el of ["NMe3+ Cl-", "Cl- Me3N+"]) expect(alone(el), el).toEqual(["NH1+", "C", "C", "C", "Cl-"]);
    expect(alone("NH3+ Cl-")).toEqual(["NH4+", "Cl-"]);
    expect(alone("CO2- Na+")).toEqual(["CH1", "O", "O-", "Na+"]);
    expect(alone("O- Na+")).toEqual(["OH1-", "Na+"]);
    for (const el of ["O-", "S-", "N-", "Cl+"]) expect(wholeIon(el), el).toBeNull();
    for (const el of ["O(2-)", "S(2-)", "Cl-", "H+", "Na+", "Fe3+"]) expect(wholeIon(el)?.atoms, el).toHaveLength(1);
    // (one ion of a group by itself is no salt: words, as before)
    expect(alone("NMe3+")).toBeUndefined();
  });

  it("the first of them on a bond is the group there, the rest beside it: NMe3+ Cl-, CO2- Na+", () => {
    const on = [{ order: 1 as const, to: { el: "C" } }];
    const ammonium = readOnBonds("NMe3+ Cl-", on)!;
    expect(ammonium.takes).toBe(1);
    expect(ammonium.s.atoms.map((a) => a.el + (a.charge ?? ""))).toEqual(["N1", "C", "C", "C", "Cl-1"]);
    expect(ammonium.s.bonds.map((b) => [b.a1, b.a2, b.order])).toEqual([[0, 1, 1], [0, 2, 1], [0, 3, 1]]);
    expect(readOnBonds("CO2- Na+", on)!.s.atoms.filter((a) => a.charge).map((a) => a.el + a.charge).sort()).toEqual(["Na1", "O-1"]);
    // (no more is made of it than it says)
    expect(readOnBonds("Na+ Cl-", on)).toBeNull();
    expect(readOnBonds("NMe3+ Cl-", [...on, ...on])).toBeNull();
  });

  it("at a left end the group is read outward from its bond, its ion before it, and no sign is on the bond's line", () => {
    expect(page("NMe3+ Cl-", 180)).toBe("NMe|_3|{+}| Cl|{-}");
    // (the bond runs from the N straight to the right, where the sign would stand: it stands beside the N)
    expect(page("NMe3+ Cl-", 0)).toBe("Cl|{-}| Me|_3|N");
    // (the minus at the acid's O, before it, not beside its C)
    expect(page("CO2- Na+", 0)).toBe("Na|{+}| |{-}|O|_2|C");
  });
});

describe("a charge in words", () => {
  it("stays on the line of its formula where a line is broken", () => {
    const lines = captionLines("with SO4 2- in it", 1, undefined, 6);
    expect(lines.some((l) => l.includes("SO4 2-"))).toBe(true);
    expect(captionLines("aaa bbb", 1, undefined, 2).length).toBe(2);
  });

  it("keeps each letter where it was typed", () => {
    for (const t of ["SO4 2-, Fe(3+); Fe+++ and Ca2+ 2Cl-", "[SiF6] 2-", "x 2- y"]) expect(captionRuns(t).map((r) => r.text).join("").replace(/\u2212/g, "-")).toBe(t);
  });
});
