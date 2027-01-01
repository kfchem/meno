// Labels with a D or a mass number, read from figures drawn here by hand: a D is hydrogen of mass 2 wherever a label writes one, a mass number is
// never read as a count, and a number no isotope of the atom has is left out and said. Each figure is benzene with one bond to the label.
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import type { FigureDrawn, FigureLetter, FigurePath, PathStep } from "../../../../lib/figure/drawn";
import { D_PAST_BOND, HEAVY_OR_NUMBER, labelText, readFigure, wordsOf } from "../../../../lib/figure/read";
import { heavyLabel, structureOf } from "../../../../lib/figure/structure";
import { figureOfSvg } from "../../../../testing/drawnFigure";
import { measured } from "../../../../testing/timeouts";
import { identityOfDrawn, labelsDrawnOut } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import type { Model } from "../store/types";
import { figureFrom, figureLabels } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";

const doc = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings } as unknown as Parameters<typeof drawingSvg>[1];

type P = [number, number];
const L = 14.4;
const SIZE = 10;
const step = ([x, y]: P, deg: number, n = 1): P => [x + n * L * Math.cos((deg * Math.PI) / 180), y - n * L * Math.sin((deg * Math.PI) / 180)];
const along = (p: P, q: P, t: number): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const stroke = (...pts: P[]): FigurePath => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i): PathStep => [i ? "L" : "M", x, y]) });

/** A label's letters, `_` before one set low and `^` before one set high, its first letter's middle at `at` - or, `toLeft`, its last's. */
function label(text: string, [x, y]: P, toLeft = false): FigureLetter[] {
  const out: FigureLetter[] = [];
  let left = 0;
  for (let i = 0; i < text.length; i++) {
    const set = text[i] === "_" ? 0.2 : text[i] === "^" ? -0.38 : 0;
    const c = set ? text[++i] : text[i];
    const size = set ? 0.7 * SIZE : SIZE;
    const base = y + 0.36 * SIZE + set * SIZE;
    const wide = (/\d/.test(c) ? 0.56 : 0.72) * size;
    out.push({ c, box: [left + 0.04 * size, base - 0.72 * size, left + wide - 0.04 * size, base], at: [left, base], size });
    left += wide;
  }
  const from = toLeft ? out[out.length - 1] : out[0];
  const by = x - (from.box[0] + from.box[2]) / 2;
  return out.map((l) => ({ ...l, box: [l.box[0] + by, l.box[1], l.box[2] + by, l.box[3]], at: [l.at![0] + by, l.at![1]] }));
}

const C: P = [200, 200];
const ring = [90, 30, -30, -90, -150, 150].map((deg) => step(C, deg));
const benzene = [
  ...ring.map((p, i) => stroke(p, ring[(i + 1) % 6])),
  ...[0, 2, 4].map((i) => stroke(along(along(ring[i], ring[i + 1], 0.14), C, 0.2), along(along(ring[i], ring[i + 1], 0.86), C, 0.2))),
];
const right = step(ring[1], 30);
const left = step(ring[5], 150);
const toRight = stroke(ring[1], along(ring[1], right, 0.62));
const toLeft = stroke(ring[5], along(ring[5], left, 0.62));

const figure = (paths: FigurePath[], letters: FigureLetter[]): FigureDrawn => ({ paths: [...benzene, ...paths], letters, pictures: [] });
const read = (f: FigureDrawn) => {
  const r = figureFrom(f, "a".repeat(64), 0);
  if ("none" in r) throw new Error(r.none);
  const m: Model = r.model;
  const said = [...m.atoms, ...m.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []);
  // (the atoms besides the ring's six carbons)
  const rest = m.atoms.map((a) => `${a.isotope ?? ""}${a.el}`).sort();
  for (let k = 0; k < 6; k++) rest.splice(rest.indexOf("C"), 1);
  return { model: m, rest, said, left: r.left };
};
const onRight = (text: string) => read(figure([toRight], label(text, right)));
const onLeft = (text: string) => read(figure([toLeft], label(text, left, true)));

describe("a D in a figure's label is deuterium", () => {
  it("a D alone on a bond, either side of the ring, is hydrogen of mass 2: C6H5D", () => {
    for (const r of [onRight("D"), onLeft("D"), onRight("^2H"), onLeft("^2H")]) {
      expect(r.rest).toEqual(["2H"]);
      expect(r.said).toEqual([]);
    }
  });

  it("the CD2 of a chain is a carbon with two D, atoms of their own: ethylbenzene-d2, drawn CD2 or D2C", () => {
    const end = step(right, -30);
    const r = read(figure([toRight, stroke(along(right, end, 0.62), end)], label("CD_2", right)));
    expect(r.rest).toEqual(["2H", "2H", "C", "C"]);
    expect(r.said).toEqual([]);
    // (both on the one carbon, which has four bonds)
    const heavy = r.model.atoms.filter((a) => a.isotope === 2);
    const bondedTo = (id: number) => r.model.bonds.filter((b) => b.a === id || b.b === id).map((b) => (b.a === id ? b.b : b.a));
    expect(bondedTo(heavy[0].id)).toEqual(bondedTo(heavy[1].id));
    expect(bondedTo(bondedTo(heavy[0].id)[0])).toHaveLength(4);
    const back = step(left, -150);
    const other = read(figure([toLeft, stroke(along(left, back, 0.62), back)], label("D_2C", left, true)));
    expect(other.rest).toEqual(["2H", "2H", "C", "C"]);
    // (each set in the widest room the carbon's bonds leave it: no two of its four closer than 55 degrees)
    for (const { model } of [r, other]) {
      const d = model.atoms.find((a) => a.isotope === 2)!;
      const by = (id: number) => model.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : [])).map((i) => model.atoms.find((a) => a.id === i)!);
      const c = by(d.id)[0];
      const ways = by(c.id).map((a) => (Math.atan2(a.y - c.y, a.x - c.x) * 180) / Math.PI).sort((x, y) => x - y);
      expect(Math.min(...ways.map((w, i) => (ways[i + 1] ?? ways[0] + 360) - w))).toBeGreaterThan(55);
    }
  });

  it("the CD2 of a unit in brackets, three times, has its two D each time: butanol-d6", () => {
    const at = (label: string | null, i: number, repeat = false) => ({ x: i * L, y: 0, ...(label ? { label } : {}), ...(repeat ? { repeat: { group: 0, n: 3 } } : {}) });
    const given = { atoms: [at(null, 0), at("CD2", 1, true), at("OH", 2)], bonds: [0, 1].map((a) => ({ a, b: a + 1, order: 1 as const, repeat: { group: 0 } })), bond: L, left: { letters: [] } };
    const atoms = structureOf(given, figureLabels).atoms;
    expect([atoms.filter((a) => a.isotope === 2).length, atoms.filter((a) => a.el === "C").length]).toEqual([6, 4]);
  });

  it("a CD3 stays the group it is, and 13CD3 is a carbon-13 with three D", () => {
    expect(onRight("CD_3").rest).toEqual(["CD3"]);
    expect(onLeft("D_3C").rest).toEqual(["CD3"]);
    expect(onRight("D_3C").rest).toEqual(["CD3"]);
    for (const r of [onRight("^1^3CD_3"), onLeft("D_3^1^3C")]) {
      expect(r.rest).toEqual(["13C", "2H", "2H", "2H"]);
      expect(r.said).toEqual([]);
    }
  });

  it("a CHD at a chain's end has one hydrogen fewer than its bonds leave it: read, and said", () => {
    const r = onRight("CHD");
    expect(r.rest).toEqual(["2H", "C"]);
    expect(r.said).toEqual(["Drawn as CHD, but its bonds leave it 2 hydrogens."]);
  });

  it("a D with two bonds is not read, and a D past the end of a bond of full length is said", () => {
    const end = step(right, -30);
    const two = read(figure([toRight, stroke(along(right, end, 0.38), end)], label("D", right)));
    expect(two.said).toContain(`"D" was not read as an element or a group.`);
    expect(read(figure([stroke(ring[1], right)], label("D", step(right, 30, 0.35)))).said).toEqual([D_PAST_BOND]);
    // (beside another label too, whose bond is cut short of it)
    expect(read(figure([stroke(ring[1], right), toLeft], [...label("D", step(right, 30, 0.35)), ...label("HO", left, true)])).said).toEqual([D_PAST_BOND]);
    // (two of them name no part of the figure)
    const both = read(figure([stroke(ring[1], right), stroke(ring[5], left)], [...label("D", step(right, 30, 0.35)), ...label("D", step(left, 150, 0.35))]));
    expect(both.rest).toEqual(["2H", "2H"]);
    expect(both.said).toEqual([]);
    // (further off it is a letter of the figure)
    expect(read(figure([stroke(ring[1], right)], label("D", step(right, 30, 0.9)))).rest).toEqual(["C"]);
  });

  it("a small 2 set high before an H inside a label is no count: OD, never the O2H of a hydroperoxide", () => {
    const r = onRight("O^2H");
    expect(r.rest).toEqual(["OD"]);
    expect(r.said).toEqual([HEAVY_OR_NUMBER]);
    // (a 2 set low is the count it was: a hydroperoxide)
    expect(onRight("O_2H").rest).toEqual(["O2H"]);
    // (before the label's first letter it is nothing else, and it is not lost)
    const methyl = onLeft("^2H_3C");
    expect(methyl.rest).toEqual(["CD3"]);
    expect(methyl.said).toEqual([]);
  });
});

describe("a mass number in a figure's label", () => {
  it("is its atom's, written before the symbol or after its hydrogens", () => {
    for (const [text, side, atom] of [["^1^3CH_3", onRight, "13C"], ["H_3^1^3C", onLeft, "13C"], ["^1^5NH_2", onRight, "15N"], ["H_2^1^5N", onLeft, "15N"], ["H^1^8O", onLeft, "18O"], ["^1^8F", onRight, "18F"]] as const) {
      const r = side(text);
      expect(r.rest, text).toEqual([atom]);
      expect(r.said, text).toEqual([]);
    }
  });

  it("whose first digit stands under the O of the HO beside it is the carbon's whole: benzyl alcohol, never an O3H", () => {
    for (const [turn, by] of [[135, 0.85], [141, 0.85], [147, 0.85], [153, 0.85], [141, 0.95], [144, 0.95]]) {
      const o = step(left, turn, by);
      const bond = stroke(along(left, o, 0.36), along(left, o, 0.72));
      const beside = (text: string) => figure([toLeft, bond], [...label("^1^3C", left, true), ...label(text, o, true)]);
      const r = read(beside("HO"));
      expect([turn, r.rest, r.said, r.left]).toEqual([turn, ["13C", "O"], [], undefined]);
      // (every digit of it read once, none left beside it; nor is an HN an N3H)
      expect([turn, readFigure(beside("HO")).left.letters]).toEqual([turn, []]);
      expect([turn, read(beside("HN")).rest]).toEqual([turn, ["13C", "N"]]);
    }
  });

  it("low before an HO, high before the CH2 under it, is the CH2's: never dropped", () => {
    for (const turn of [135, 138]) {
      const o = step(left, turn, 0.85);
      const bond = stroke(along(left, o, 0.36), along(left, o, 0.72));
      const r = read(figure([toLeft, bond], [...label("^1^3CH_2", left, true), ...label("HO", o, true)]));
      expect([turn, r.rest, r.said, r.left]).toEqual([turn, ["13C", "O"], [], undefined]);
    }
  });

  it("leaves the label's hydrogens counted: a 13CH2 with one bond says so", () => {
    const r = onRight("^1^3CH_2");
    expect(r.rest).toEqual(["13C"]);
    expect(r.said).toEqual(["Drawn as 13CH2, but its bonds leave it 3 hydrogens."]);
  });

  it("before a metal is no D, before a bracket no count, before a sign the charge's: ClHg and N(CH3) with a 2 set high in them, Ca2+", () => {
    const typed = (text: string) => wordsOf(label(text, right)).map((w) => labelText(w));
    expect(typed("Cl^2Hg")).toEqual(["Cl\u00b2Hg"]);
    expect(typed("N^2(CH_3)")).toEqual(["N\u00b2(CH3)"]);
    expect(typed("Ca^2^+")).toEqual(["Ca2+"]);
  });

  it("that no isotope has is left out and said, and is never a count: a small 3 high before an N is no azide", () => {
    for (const side of [onRight, onLeft]) {
      const r = side("^3NH_2");
      expect(r.rest).toEqual(["N"]);
      expect(r.said).toEqual(["Nitrogen has no isotope of mass 3: the number by it is left out."]);
    }
    expect(onLeft("^3N").rest).toEqual(["N"]);
    expect(onRight("N_3").rest).toEqual(["N3"]);
  });

  it("few compounds are labelled with is kept and said", () => {
    const r = onRight("^2^0CH_3");
    expect(r.rest).toEqual(["20C"]);
    expect(r.said).toEqual(["Read as carbon-20, a mass few compounds are labelled with: the number may be the atom's own."]);
  });

  it("inside a label no reader knows stays set high in what is said", () => {
    expect(onRight("O^1^3CH_3").said).toEqual([`"O\u00b9\u00b3CH3" was not read as an element or a group.`]);
  });
});

describe("a number set level by a label", () => {
  // (the last digit raised to the letters' line)
  const level = (text: string) => label(text, right).map((l, i, all) => (i === all.length - 1 ? { ...l, box: [l.box[0], l.box[1] - 2, l.box[2], l.box[3] - 2] as FigureLetter["box"], at: [l.at![0], l.at![1] - 2] as P } : l));

  it("an Me and its 2 read as Me2, a whole molecule, says so", () => {
    expect(read(figure([toRight], level("Me_2"))).said).toEqual([`"Me2" is a whole molecule's name, or a group and its number: what is bonded here is not read.`]);
    expect(onRight("NMe_2").said).toEqual([]);
  });

  it("says so of a DMF bonded to a carbon, not of one a metal holds, nor of one that lends its pair by an arrow", () => {
    const said = (to: string | null, dative = false) => {
      const atoms = [{ x: 0, y: 0, label: "DMF" }, { x: L, y: 0, ...(to ? { label: to } : {}) }];
      const given = { atoms, bonds: [{ a: 0, b: 1, order: 1 as const, ...(dative ? { dative: true as const } : {}) }], bond: L, left: { letters: [] } };
      return structureOf(given, figureLabels).atoms[0].unsure?.filter((t) => t.includes("whole molecule's name")).length ?? 0;
    };
    expect([said(null), said("Pd"), said(null, true)]).toEqual([1, 0, 0]);
  });

  it("a CH3 and its 7 is a methyl, not a CH37", () => {
    const r = read(figure([toRight], level("CH_3_7")));
    expect(r.rest).toEqual(["C"]);
    expect(r.said).toEqual([`A small number by it was taken as the atom's number, not a count: read as "CH3".`]);
  });
});

describe("heavyLabel", () => {
  it("reads one atom's hydrogens and D, and nothing else", () => {
    expect(heavyLabel("CHD")).toEqual({ el: "C", hydrogens: 1, deuterium: 1 });
    expect(heavyLabel("ND+")).toEqual({ el: "N", hydrogens: 0, deuterium: 1, charge: 1 });
    expect(heavyLabel("13CD2")).toEqual({ el: "C", hydrogens: 0, deuterium: 2, isotope: 13 });
    // (no D and no mass number inside it: another reader's; Db, Dy and DMF are no D; ten of them no atom holds)
    for (const other of ["CH2", "13CH3", "Db", "Dy", "DMF", "CD10", "H313C", "DU"]) expect(heavyLabel(other), other).toBeNull();
  });
});

/** Meno's own drawing of a structure with some atoms written with their mass, `[place in the SMILES]: mass`, in a style, turned. */
function asDrawn(smiles: string, masses: Record<number, number>, preset: string, turn: number): FigureDrawn {
  const plain = drawnFromSmiles(smiles) as Model;
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const model = { ...plain, atoms: plain.atoms.map((a, i) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c, ...(masses[i] ? { isotope: masses[i] } : {}) })) };
  return figureOfSvg(drawingSvg(model, aromatic, styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]), false));
}
const textOf = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;

describe("a molecule with every bond cut short at a label", () => {
  // (no line of it meets another: the bonds are as long as from letter to letter)
  it.each([["methanol-d4", "[2H]C([2H])([2H])O[2H]"], ["chloroform-d", "[2H]C(Cl)(Cl)Cl"], ["ammonia-d3", "[2H]N([2H])[2H]"]])("%s is read, and nothing is said", (_, smiles) => {
    const want = textOf(drawnFromSmiles(smiles) as Model);
    for (const { id } of STYLE_PRESETS)
      for (const turn of [0, 20, 45, 90]) {
        const r = figureFrom(asDrawn(smiles, {}, id, turn), "a".repeat(64), 0);
        const said = "none" in r ? [r.none] : [...r.model.atoms, ...r.model.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []).concat(r.left ?? []);
        expect([id, turn, said, "none" in r ? "" : textOf(r.model)]).toEqual([id, turn, [], want]);
      }
  });
});

describe("mass numbers of labels set close to one another", () => {
  // (the atoms by their place in the SMILES)
  const labelled = [
    ["a labelled amide, its 13C beside its 15N", "CC(=O)NC", { 1: 13, 3: 15 }, "C[13C](=O)[15NH]C"],
    ["glycine labelled throughout", "NCC(=O)O", { 0: 15, 1: 13, 2: 13 }, "[15NH2][13CH2][13C](=O)O"],
    ["an ester with every atom written", "CC(=O)OC", { 0: 13, 1: 13, 2: 18, 3: 18, 4: 13 }, "[13CH3][13C](=[18O])[18O][13CH3]"],
    ["acetic acid's carboxyl carbon, a 13C beside an OH", "CC(=O)O", { 1: 13 }, "C[13C](=O)O"],
    ["methylurea", "CNC(=O)N", { 0: 13, 1: 15, 2: 13, 4: 15 }, "[13CH3][15NH][13C](=O)[15NH2]"],
  ] as const;
  for (const [name, smiles, masses, truth] of labelled)
    it(`${name}: read as ${truth}, or said`, { timeout: measured(2000) }, () => {
      const want = textOf(drawnFromSmiles(truth) as Model);
      for (const { id } of STYLE_PRESETS)
        for (const turn of [0, 37, 123, 300]) {
          const r = figureFrom(asDrawn(smiles, masses, id, turn), "a".repeat(64), 0);
          if ("none" in r) continue;
          const said = [...r.model.atoms, ...r.model.bonds].some((x) => x.unsure) || !!r.left;
          if (!said) expect([id, turn, textOf(r.model)]).toEqual([id, turn, want]);
          // (as it stands in a figure, unturned, it is read)
          if (!turn) expect([id, said, textOf(r.model)]).toEqual([id, false, want]);
        }
    });
});
