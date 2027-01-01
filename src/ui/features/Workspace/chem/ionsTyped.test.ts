// Held beside lib/chem/ionsWritten.test.ts: an ion typed on the page, in Quick Add's field and as words is one ion - in its formula, its
// SMILES, the files and what its 3D structure is made from -, set alike while it is typed and once it is kept. By hand, from its name.
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { acsWorldOptions, NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { captionRuns } from "../../../../lib/chem/captions";
import { buildTextLabels, labelSetOf, type Atom as LAtom, type TextRun } from "../../../../lib/chem/layout2d";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { ACS_1996 } from "../../../../lib/chem/style";
import { labelTextOf, readLabel } from "../utils/labelTyping";
import { namedArriving } from "./namedArriving";
import { writtenLetters } from "../utils/writtenLetters";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FormulaText } from "../../../abbreviations/FormulaText";
import { readingParts, readingSaid } from "../quickAddSmiles";
import type { Model } from "../store/types";
import { smilesToCopy } from "./drawnSmiles";
import { labelRuns } from "../../../../lib/chem/abbreviations";
import { keptAsWords, wordsSaid } from "./keptAsWords";
import { resolve } from "./resolve";
import { filesOf, formulaOf } from "./testdata/labelPlaces";
import { labelOfWords } from "./wordsAsLabel";

const opts = acsWorldOptions([], [], { units: "world" });
const said = (runs: readonly TextRun[]) =>
  runs
    .map((r) => ({ t: r.text, how: r.mark || r.sup ? "^" : r.sub ? "_" : "" }))
    .reduce<{ t: string; how: string }[]>((out, r) => (out.length && out[out.length - 1].how === r.how ? ((out[out.length - 1].t += r.t), out) : [...out, r]), [])
    .map((r) => r.how + r.t)
    .join("|")
    .replace(/\u2212/g, "-");
/** `text` typed on an atom that stands alone, as the page keeps it. */
function typedAlone(text: string): Model {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addAtom(0, 0, "C");
  store.getState().writeLabel([id], text);
  return store.getState().model;
}
/** A file's charges, all of them together: V2000's lines of them, or V3000's by atom. */
const chargeIn = (molblock: string) =>
  [...[...molblock.matchAll(/^M {2}CHG {1,2}\d+((?: +\d+ +-?\d+)+)/gm)].flatMap((m) => m[1].trim().split(/\s+/).filter((_, k) => k % 2)), ...[...molblock.matchAll(/ CHG=(-?\d+)/g)].map((m) => m[1])].reduce((n, q) => n + Number(q), 0);
const drawnRuns = (m: Model) => said(buildTextLabels(m.atoms as LAtom[], opts, []).flatMap((t) => t.runs ?? []));

/** What is typed; how it is drawn; the formula with its charge; the charge. */
const IONS: [string, string, string, number][] = [
  ["Fe3+", "Fe|^3+", "Fe+3", 3],
  ["Cu2+", "Cu|^2+", "Cu+2", 2],
  ["Mg2+", "Mg|^2+", "Mg+2", 2],
  ["Al3+", "Al|^3+", "Al+3", 3],
  ["Pd2+", "Pd|^2+", "Pd+2", 2],
  ["Fe+++", "Fe|^3+", "Fe+3", 3],
  ["Fe 3+", "Fe|^3+", "Fe+3", 3],
  ["Fe(3+)", "Fe|^3+", "Fe+3", 3],
  ["S2-", "S|^2-", "S-2", -2],
  ["O2-", "O|^2-", "O-2", -2],
  ["NH4+", "NH|_4|^+", "H4N+", 1],
  ["H3O+", "H|_3|O|^+", "H3O+", 1],
  ["Hg22+", "Hg|_2|^2+", "Hg2+2", 2],
  ["I3-", "I|_3|^-", "I3-", -1],
  ["SO42-", "SO|_4|^2-", "O4S-2", -2],
  ["PO43-", "PO|_4|^3-", "O4P-3", -3],
  ["CO32-", "CO|_3|^2-", "CO3-2", -2],
  ["HPO42-", "HPO|_4|^2-", "HO4P-2", -2],
  ["Cr2O72-", "Cr|_2|O|_7|^2-", "Cr2O7-2", -2],
  ["SO4 2-", "SO|_4|^ 2-", "O4S-2", -2],
  ["[Fe(CN)6]3-", "[Fe(CN)|_6|]|^3-", "C6FeN6-3", -3],
  ["[Cu(NH3)4]2+", "[Cu(NH|_3|)|_4|]|^2+", "CuH12N4+2", 2],
  ["Cu(NH3)4 2+", "Cu(NH|_3|)|_4|^ 2+", "CuH12N4+2", 2],
  ["Na+ Cl-", "Na|^+| Cl|^-", "ClNa", 0],
  ["Ca2+ 2Cl-", "Ca|^2+| 2Cl|^-", "CaCl2", 0],
];

describe("an ion typed", () => {
  it.each(IONS)("%s on the page is drawn %s and is %s, in its formula, its SMILES, every file and what 3D is made from", (text, set, formula, charge) => {
    const m = typedAlone(text);
    expect(drawnRuns(m)).toBe(set);
    expect(formulaOf(m)).toBe(formula);
    const smiles = smilesToCopy(m);
    expect(smiles.why).toBeUndefined();
    expect([...smiles.smiles.matchAll(/([+-])(\d*)\]/g)].reduce((n, [, s, k]) => n + (s === "+" ? 1 : -1) * Number(k || 1), 0)).toBe(charge);
    for (const [k, f] of Object.entries(filesOf(m))) expect(chargeIn(f), k).toBe(charge);
  });

  it.each(IONS)("%s is set the same while it is typed, but for what the page has in place of a bracket, a space or more signs than one", (text, set) => {
    const typed = said(writtenLetters(text, 10, labelSetOf(opts)).items[0].runs!);
    expect(typed.replace(/[ ()]/g, "").replace("+++", "3+")).toBe(set.replace(/[ ()]/g, ""));
    // (every letter where it was typed)
    expect(typed.replace(/[_^|]/g, "")).toBe(text);
  });

  it.each(IONS)("%s is read in Quick Add's field, and put down from it as the same ion", async (text, _set, formula, charge) => {
    const [r] = resolve(text, "molecule").readings;
    expect(r?.as, text).toBe("label");
    if (r?.as !== "label") return;
    expect(r.group.atoms.reduce((n, a) => n + (a.charge ?? 0), 0)).toBe(charge);
    const m = await namedArriving(r.label, ACS_1996);
    expect(formulaOf(m)).toBe(formula);
    expect(m.atoms.reduce((n, a) => n + (a.charge ?? 0), 0)).toBe(charge);
  });

  it("is a row of the field by its name, or by its formula set as the page sets it", () => {
    const shown = (text: string) => {
      const parts = readingParts(resolve(text, "molecule").readings[0] as Parameters<typeof readingParts>[0]);
      return [parts.head, parts.headIsFormula];
    };
    expect(shown("Fe3+")).toEqual(["iron(3+)", false]);
    expect(shown("O2-")).toEqual(["oxide", false]);
    expect(shown("Cl-")).toEqual(["chloride", false]);
    for (const l of ["SO42-", "Cr2O72-", "BF4-", "Ca2+ 2Cl-"]) expect(shown(l), l).toEqual([l, true]);
    // (no molecule without its charge, and a count of H the ion has not)
    // (azide's formula, not taken for nitride's: that says its charge apart)
    expect(shown("N3-")).toEqual(["N3-", true]);
    expect(shown("N(3-)")).toEqual(["nitride", false]);
    for (const t of ["Fe", "Na", "NH2+", "OH2-"]) expect(resolve(t, "molecule").readings.filter((x) => x.as === "label"), t).toEqual([]);
  });

  it("is a row whose formula has its charge too, and says it once where the label is that formula", () => {
    const said = (text: string) => readingSaid(resolve(text, "molecule").readings[0] as Parameters<typeof readingSaid>[0]);
    expect(["Cl-", "Fe3+", "O2-", "N(3-)"].map(said)).toEqual(["chloride \u00b7 Cl-", "iron(3+) \u00b7 Fe+3", "oxide \u00b7 O-2", "nitride \u00b7 N-3"]);
    expect(["[NH4+]", "CC(=O)[O-]", "[Na+].[Cl-]"].map(said)).toEqual(["SMILES \u00b7 H4N+", "SMILES \u00b7 C2H3O2-", "SMILES \u00b7 ClNa"]);
    for (const l of ["N3-", "SO42-", "Cr2O72-", "BF4-"]) expect(said(l)).toBe(l);
    // (each formula's charge set high, a figure before its sign)
    const parts = readingParts(resolve("Fe3+", "molecule").readings[0] as Parameters<typeof readingParts>[0]);
    expect(renderToStaticMarkup(createElement(FormulaText, { text: parts.formula!, counts: true })).replace(/<[^>]*>/g, "")).toBe("Fe3+");
  });

  it("C60 has no charge, and C60- is a cage with one, no carbon with sixty", () => {
    expect(readLabel("C60", isElementSymbol)).toEqual({ kind: "text", el: "C60" });
    expect(readLabel("C60-", isElementSymbol)).toEqual({ kind: "text", el: "C60-" });
    expect(drawnRuns(typedAlone("C60-"))).toBe("C|_60|^-");
  });

  it("a figure behind its sign is the charge, whatever the element, and each reads back as it was", () => {
    expect(readLabel("I-3", isElementSymbol)).toEqual({ kind: "element", el: "I", charge: -3 });
    for (const a of [{ el: "I", charge: -3 }, { el: "C", charge: -60 }, { el: "Fe", charge: 3 }, { el: "O", charge: -2 }, { el: "N", charge: 1 }]) expect(readLabel(labelTextOf(a), isElementSymbol), a.el).toMatchObject({ kind: "element", ...a });
  });

  it("an atom on a page keeps the charge it was given, however it is typed now", () => {
    const m = { atoms: [{ id: 1, el: "I", charge: -3, x: 0, y: 0, r: 0.9 }], bonds: [] } as unknown as Model;
    expect(formulaOf(m)).toBe("I-3");
    expect(drawnRuns(m)).toBe("I|^3-");
  });

  it("a phosphate's two charges are read on its bond: OPO32- on a methyl is methyl phosphate's dianion", () => {
    const m = { atoms: [{ id: 1, el: "C", x: 0, y: 0, r: 0.9 }, { id: 2, el: "OPO32-", x: NOMINAL_BOND_LENGTH, y: 0, r: 0.9 }], bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }] } as unknown as Model;
    expect(formulaOf(m)).toBe("CH3O4P-2");
    expect(chargeIn(filesOf(m).V2000)).toBe(-2);
  });

  it("N3- typed in the field is azide, drawn whole as the ions there are, its row's 3 low and its charge raised; on an atom it stays the N of that charge", async () => {
    const m = await namedArriving("N3-", ACS_1996);
    expect(m.atoms.map((a) => [a.el, a.charge ?? 0])).toEqual([["N", -1], ["N", 1], ["N", -1]]);
    expect([formulaOf(m), m.bonds.map((b) => b.order)]).toEqual(["N3-", [2, 2]]);
    expect(said(labelRuns("N3-"))).toBe("N|_3|^-");
    expect(typedAlone("N3-").atoms).toMatchObject([{ el: "N", charge: -3 }]);
    const [salt] = resolve("Na+ N3-", "molecule").readings;
    expect(salt).toMatchObject({ as: "label", formula: "N3Na" });
  });

  it("a cofactor by its three letters is put down whole: haem b with its iron, no His-Glu-Met", async () => {
    const m = await namedArriving("HEM", ACS_1996);
    expect(formulaOf(m)).toBe("C34H32FeN4O4");
  });

  it("a group's ion on an atom by itself is words, and why is said: it takes a bond, and there is none; with its counterion, or whole, it is the ion", () => {
    for (const label of ["NMe3+", "PPh3+", "CO2-", "SO3-"]) {
      const m = typedAlone(label);
      expect([m.atoms[0].el, wordsSaid(label, keptAsWords(m, m.atoms[0].id) as Parameters<typeof wordsSaid>[1])]).toEqual([label, `${label} takes one bond, and this atom has none: it is kept as words until that is drawn.`]);
    }
    for (const label of ["NMe3+ Cl-", "NMe4+", "OMe"]) expect(keptAsWords(typedAlone(label), typedAlone(label).atoms[0].id), label).toBeNull();
    expect(keptAsWords(typedAlone("Xyz+"), typedAlone("Xyz+").atoms[0].id)).toBe("nothing");
  });

  it("an ammonium's chloride written behind it is there on its bond: NMe3+ Cl- on a methyl is tetramethylammonium chloride", () => {
    const m = { atoms: [{ id: 1, el: "C", x: 0, y: 0, r: 0.9 }, { id: 2, el: "NMe3+ Cl-", x: NOMINAL_BOND_LENGTH, y: 0, r: 0.9 }], bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }] } as unknown as Model;
    expect(formulaOf(m)).toBe("C4H12ClN");
    expect([...smilesToCopy(m).smiles.matchAll(/\[[^\]]+\]/g)].map((x) => x[0]).sort()).toEqual(["[Cl-]", "[N+]"]);
  });

  it("words on the page are set so, and made a label they are that ion", () => {
    for (const [text, set] of [["SO4 2-", "SO|_4|^ 2-"], ["Fe 3+", "Fe|^ 3+"], ["Ca2+ 2Cl-", "Ca|^2+| 2Cl|^-"]]) expect(said(captionRuns(text)), text).toBe(set);
    for (const text of ["SO42-", "SO4 2-", "H3O+", "Fe(3+)", "Na+ Cl-", "Hg22+"]) expect(labelOfWords(text), text).toEqual({ label: text });
  });
});
