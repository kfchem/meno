/**
 * No atom and no hydrogen more than was drawn: structures of a known formula, drawn by Meno in its styles and in lines thicker, doubles
 * wider and pages turned, each read as the molecule it was drawn from; and small figures drawn here line by line, where a line that
 * cannot be told is said on the structure and never left out in silence.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import { shapesOf, type FigureDrawn, type FigurePath } from "../../../../lib/figure/drawn";
import { BESIDE_READ, BESIDE_UNREAD, DASHED_BOND, DASHED_ROW, ENDS_AT_BOND, figureBond, HASH_OF_ONE, INK_UNREAD, LETTERS_UNREAD } from "../../../../lib/figure/read";
import { figureOfSvg, letterAt } from "../../../../testing/drawnFigure";
import { measured } from "../../../../testing/timeouts";
import { partFormula } from "../chem/formulasWritten";
import { identityOfDrawn } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import type { Model } from "../store/types";
import { figureFrom } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";

const SHA = "a".repeat(64);
const doc = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings } as unknown as Parameters<typeof drawingSvg>[1];
const ofBond = (value: number) => ({ value, unit: "bond" });

/** Ways of drawing beside the styles: how thick a line, how far apart a double bond's lines, how coarse a hash, turned how far. */
const WAYS: Record<string, { preset: string; changes: object; turn: number }> = {
  ...Object.fromEntries(STYLE_PRESETS.map((p) => [p.id, { preset: p.id, changes: {}, turn: 0 }])),
  thick: { preset: "nature", changes: { lineThickness: ofBond(0.09), doubleGap: ofBond(0.2) }, turn: 0 },
  wide: { preset: "acs1996", changes: { doubleGap: ofBond(0.24), innerLineMaxShortening: 0.25, hashInterval: ofBond(0.22) }, turn: 45 },
  turned: { preset: "acs1996", changes: {}, turn: 20 },
};

/** Meno's drawing of a structure, in one of the ways. */
function drawn(smiles: string, way: string | (typeof WAYS)[string]): { model: Model; figure: FigureDrawn } {
  const { preset, changes, turn } = typeof way === "string" ? WAYS[way] : way;
  const plain = drawnFromSmiles(smiles) as Model;
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const model = { ...plain, atoms: plain.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) };
  const style = styleOf({ preset, changes } as unknown as Parameters<typeof styleOf>[0]);
  return { model, figure: figureOfSvg(drawingSvg(model, aromatic, style, false)) };
}

/** What a figure reads as: its model, its formula, and all that is said on its atoms and bonds. */
function readOf(figure: FigureDrawn): { model: Model; formula: string; said: string[]; arrows: number } {
  const r = figureFrom(figure, SHA, 0);
  if ("none" in r) throw new Error(r.none);
  const said = [...r.model.atoms, ...r.model.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []);
  return { model: r.model, formula: partFormula(r.model), said, arrows: r.scheme?.arrows?.length ?? 0 };
}

const GIBBERELLIC_ACID = "C[C@@]12[C@H](C=C[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O";
const GINKGOLIDE_B = "C[C@@H]1C(=O)O[C@@H]2[C@]1([C@@]34C(=O)O[C@H]5[C@]3([C@@H]2O)[C@@]6([C@@H](C5)C(C)(C)C)[C@H](C(=O)O[C@H]6O4)O)O";
const GLUTATHIONE = "C(CC(=O)N[C@@H](CS)C(=O)NCC(=O)O)[C@@H](C(=O)O)N";
const CORTISOL = "C[C@]12CCC(=O)C=C1CC[C@@H]3[C@@H]2[C@H](C[C@]4([C@H]3CC[C@@]4(C(=O)CO)O)C)O";
const KAINIC_ACID = "CC(=C)[C@H]1CN[C@@H]([C@H]1CC(=O)O)C(=O)O";
const PAEONIFLORIN = "C[C@]12C[C@@]3([C@@H]4C[C@]1([C@@]4([C@H](O2)O3)COC(=O)C5=CC=CC=C5)O[C@H]6[C@@H]([C@H]([C@@H]([C@H](O6)CO)O)O)O)O";
const SIROLIMUS =
  "C[C@@H]1CC[C@H]2C[C@@H](/C(=C/C=C/C=C/[C@H](C[C@H](C(=O)[C@@H]([C@@H](/C(=C/[C@H](C(=O)C[C@H](OC(=O)[C@@H]3CCCCN3C(=O)C(=O)[C@@]1(O2)O)[C@H](C)C[C@@H]4CC[C@H]([C@@H](C4)OC)O)C)/C)O)OC)C)C)/C)OC";
const KNOWN: [string, string, string][] = [
  ["gibberellic acid", GIBBERELLIC_ACID, "C19H22O6"],
  ["ginkgolide B", GINKGOLIDE_B, "C20H24O10"],
  ["glutathione", GLUTATHIONE, "C10H17N3O6S"],
  ["cortisol", CORTISOL, "C21H30O5"],
  ["kainic acid", KAINIC_ACID, "C10H15NO4"],
];

describe("a structure of a known formula, read back from its drawing", () => {
  for (const [name, smiles, formula] of KNOWN)
    for (const way of Object.keys(WAYS))
      it(`reads ${name} as ${formula}: ${way}`, { timeout: measured(400) }, () => {
        const { model, figure } = drawn(smiles, way);
        expect(partFormula(model)).toBe(formula);
        const read = readOf(figure);
        expect(read.formula).toBe(formula);
        expect(identityOfDrawn(read.model).text).toBe(identityOfDrawn(model).text);
        expect(read.said).toEqual([]);
      });

  // (a cage's bonds meet at sharp angles, the ones to its N cut short: each looks like an arrow with half a head)
  for (const [name, smiles, formula] of [["1,4-diazabicyclo[2.2.2]octane", "C1CN2CCN1CC2", "C6H12N2"], ["quinuclidine", "C1CN2CCC1CC2", "C7H13N"]])
    for (const { id } of STYLE_PRESETS)
      it(`reads ${name} as ${formula}, however it is turned: ${id}`, { timeout: measured(800) }, () => {
        for (const turn of [0, 10, 50, 70, 140]) {
          const read = readOf(drawn(smiles, { preset: id, changes: {}, turn }).figure);
          expect([read.formula, read.arrows, read.said]).toEqual([formula, 0, []]);
        }
      });

  // (as many programs write a drawing's round joints: a disc over each line's end, once or twice; the first lies by a hash's first line)
  for (const [name, smiles, formula] of [...KNOWN.slice(0, 2), ["catechin", "O[C@H]1Cc2c(O)cc(O)cc2O[C@@H]1c1ccc(O)c(O)c1", "C15H14O6"], ["nicotine", "CN1CCC[C@H]1c1cccnc1", "C10H14N2"]])
    it(`reads ${name} as ${formula} with a disc over each line's end`, { timeout: measured(800) }, () => {
      const { model, figure } = drawn(smiles, "acs1996");
      const discs = figure.paths.flatMap((p) => (p.stroke && !p.fill ? p.d.flatMap((s) => (s[0] === "L" || s[0] === "M" ? [disc([s[1], s[2]], p.width / 2)] : [])) : []));
      for (const more of [discs, [...discs, ...discs]]) {
        const read = readOf({ ...figure, paths: [...figure.paths, ...more] });
        expect([read.formula, read.said]).toEqual([formula, []]);
        expect(identityOfDrawn(read.model).text).toBe(identityOfDrawn(model).text);
      }
    });

  // (its lines so thick that a hash's bar, near a square, stands by a bond's end)
  it("reads ginkgolide B with lines over a tenth of a bond wide, no bar of a hash a head", { timeout: measured(400) }, () => {
    const { figure } = drawn(GINKGOLIDE_B, { preset: "rsc", changes: { lineThickness: ofBond(0.11), doubleGap: ofBond(0.22), boldThickness: ofBond(0.2) }, turn: 30 });
    const read = readOf(figure);
    expect([read.formula, read.arrows]).toEqual(["C20H24O10", 0]);
  });

  // (an amide's C=O, its two lines cut short at the O and further apart than half their length: no hash of two lines)
  it("keeps every C=O of sirolimus with double bonds drawn wide", { timeout: measured(1500) }, () => {
    const read = readOf(drawn(SIROLIMUS, { preset: "acs1996", changes: { doubleGap: ofBond(0.3) }, turn: 0 }).figure);
    expect(read.formula).toContain("NO13");
    if (read.formula !== "C51H79NO13") expect(read.said.length).toBeGreaterThan(0);
  });

  it("reads a hydroxyl whose hash has room for one line, and says so", { timeout: measured(400) }, () => {
    const { model, figure } = drawn(GIBBERELLIC_ACID, { preset: "acs1996", changes: { hashInterval: ofBond(0.3) }, turn: 40 });
    const read = readOf(figure);
    expect(read.formula).toBe("C19H22O6");
    expect(identityOfDrawn(read.model).text).toBe(identityOfDrawn(model).text);
    expect(new Set(read.said)).toEqual(new Set([HASH_OF_ONE]));
  });
});

// Figures drawn here, a bond 14.4 long.
const L = 14.4;
type P = [number, number];
const line = (...pts: P[]): FigurePath => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y] as FigurePath["d"][number]) });
const filled = (...pts: P[]): FigurePath => ({ fill: "#000000ff", stroke: null, width: 0, d: [...pts.map(([x, y], i) => [i ? "L" : "M", x, y] as FigurePath["d"][number]), ["Z"]] });
const disc = ([x, y]: P, r: number): FigurePath => {
  const k = 0.5523 * r;
  const round: P[] = [[r, k], [k, r], [0, r], [-k, r], [-r, k], [-r, 0], [-r, -k], [-k, -r], [0, -r], [k, -r], [r, -k], [r, 0]];
  return { fill: "#000000ff", stroke: null, width: 0, d: [["M", x + r, y], ...round.map(([p, q]): FigurePath["d"][number] => ["C", x + p, y + q]), ["Z"]] };
};
const at = (p: P, degrees: number, bonds = 1): P => [p[0] + bonds * L * Math.cos((degrees * Math.PI) / 180), p[1] - bonds * L * Math.sin((degrees * Math.PI) / 180)];
const between = (p: P, q: P, t: number): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const figure = (paths: FigurePath[], letters: FigureDrawn["letters"] = []): FigureDrawn => ({ paths, letters, pictures: [] });

describe("a six-membered ring with a second line by one of its bonds", () => {
  const corners = Array.from({ length: 6 }, (_, i) => at([200, 200], 90 - 60 * i));
  const ring = corners.map((p, i) => line(p, corners[(i + 1) % 6]));
  /** The ring, and a line by its first bond: from `t0` to `t1` along it, `off` bonds inside it at its start and `more` further at its end. */
  const second = (off: number, t0: number, t1: number, more = 0) => {
    const [a, b] = corners;
    const n: P = [(a[1] - b[1]) / L, (b[0] - a[0]) / L];
    const set = (t: number, d: number): P => [between(a, b, t)[0] + n[0] * d * L, between(a, b, t)[1] + n[1] * d * L];
    return readOf(figure([...ring, line(set(t0, off), set(t1, off + more))]));
  };

  it("reads it as cyclohexene where the line runs along the bond, near it", () => {
    for (const [off, t0, t1] of [[0.08, 0.15, 0.85], [0.15, 0.2, 0.7], [0.18, 0.12, 0.88], [0.25, 0.25, 0.75], [0.35, 0.15, 0.85]]) {
      const read = second(off, t0, t1);
      expect(read.formula).toBe("C6H10");
      expect(read.said).toEqual([]);
    }
  });

  it("says a line too far off or aslant to be told, never two hydrogens more in silence", () => {
    for (const [off, t0, t1, more] of [[0.42, 0.15, 0.85, 0], [0.5, 0.25, 0.75, 0], [0.15, 0.2, 0.7, 0.12], [0.25, 0.15, 0.85, 0.12], [0.35, 0.3, 0.65, 0.12]]) {
      const read = second(off, t0, t1, more);
      expect(read.formula).toBe("C6H12");
      expect(read.said).toEqual([BESIDE_UNREAD]);
    }
  });

  it("says a line beside a double bond, further off than its second: a triple bond's third", () => {
    const n = (p: P, d: number): P => [p[0] + d * L, p[1]];
    const [p, q] = [corners[1], corners[2]];
    const read = readOf(figure([...ring, line(n(between(p, q, 0.15), -0.15), n(between(p, q, 0.85), -0.15)), line(n(between(p, q, 0.15), 0.5), n(between(p, q, 0.85), 0.5))]));
    expect([read.formula, read.said]).toEqual(["C6H10", [BESIDE_UNREAD]]);
  });

  it("says a second line drawn in a few dashes", () => {
    const [p, q] = [corners[1], corners[2]];
    const dash = (t: number) => line([p[0] - 0.2 * L, between(p, q, t)[1]], [q[0] - 0.2 * L, between(p, q, t + 0.13)[1]]);
    const read = readOf(figure([...ring, ...[0.1, 0.4, 0.7].map(dash)]));
    expect([read.formula, read.said]).toEqual(["C6H12", [BESIDE_UNREAD]]);
  });

  it("says a line that starts at the bond's end and runs all but along it: no methyl in silence", () => {
    expect(second(0.05, 0.15, 0.85, 0.12).said).toContain(BESIDE_READ);
  });
});

describe("what stands at a bond's end and is not read", () => {
  const [a, b, c] = [[100, 100] as P, at([100, 100], 30), at(at([100, 100], 30), -30)];

  it("says letters at an open end that no bond runs to: a label not read, the end no methyl in silence", () => {
    // (set over the bond's end, beside the way it runs)
    const [x, y] = [c[0] - 3, c[1] - 4];
    const read = readOf(figure([line(a, b), line(b, c)], [letterAt("X", x, y, 10), letterAt("q", x + 6.7, y, 10), letterAt("z", x + 12.3, y, 10)]));
    expect(read.formula).toBe("C3H8");
    expect(read.said).toEqual([LETTERS_UNREAD]);
  });

  it("says a short mark at an atom, and nothing of a drawing with none", () => {
    expect(readOf(figure([line(a, b), line(b, c)])).said).toEqual([]);
    const read = readOf(figure([line(a, b), line(b, c), line(at(b, 90, 0.12), at(b, 90, 0.27))]));
    expect(read.formula).toBe("C3H8");
    expect(read.said).toEqual([INK_UNREAD]);
  });

  it("says nothing of the pieces that join a drawing's thick lines", () => {
    for (const way of ["thick", "wide"]) {
      const read = readOf(drawn("C1CC2CCC1C2", way).figure);
      expect([read.formula, read.said]).toEqual(["C7H12", []]);
    }
  });

  it("says a line by an atom that is joined to nothing, two lines side by side, a hash, a small filled bar and a small wedge there", () => {
    const n = (p: P, d: number): P => [p[0] + d, p[1]];
    const up = (t: number) => at(b, 90, t);
    for (const mark of [
      line(up(0.25), up(0.95)),
      [0.2, 0.4].map((t) => line(at(up(t), 20, 0.15), at(up(t), 20, 0.59))),
      [0, 0.15, 0.3, 0.45, 0.6].map((x) => line(n(up(0.2), x * L), n(up(0.4), x * L))),
      filled(n(up(0.15), -0.25), n(up(0.15), 0.25), n(up(0.45), 0.25), n(up(0.45), -0.25)),
      filled(n(up(0.15), -0.7), n(up(0.15), 0.7), n(up(0.34), 0.7), n(up(0.34), -0.7)),
      filled(n(up(0.15), -0.4), n(up(0.15), 0.4), n(up(0.35), 0.4), n(up(0.35), -0.4)),
      filled(up(0.15), n(up(0.42), 1), n(up(0.42), -1)),
    ]) {
      const read = readOf(figure([line(a, b), line(b, c), ...[mark].flat()]));
      expect(read.formula).toBe("C3H8");
      expect(read.said).toEqual([INK_UNREAD]);
    }
  });

  it("says a dashed line that comes to an atom as a weak bond's", () => {
    const read = readOf(figure([line(a, b), line(b, c), { ...line(at(b, 90, 0.27), at(b, 90, 1.4)), dash: true }]));
    expect(read.formula).toBe("C3H8");
    expect(read.said).toEqual([DASHED_ROW]);
  });

  it("says a bond drawn as a dashed line, alone or as one of a double bond's two", () => {
    const d = at(b, 90);
    const dashed = (p: P, q: P): FigurePath => ({ ...line(p, q), dash: true });
    const alone = readOf(figure([line(a, b), line(b, c), dashed(b, d)]));
    expect([alone.formula, alone.said]).toEqual(["C4H10", [DASHED_BOND]]);
    const side = (p: P): P => [p[0] + 0.2 * L, p[1]];
    const second = readOf(figure([line(a, b), line(b, c), line(b, d), dashed(at(side(b), 90, 0.12), at(side(b), 90, 0.88))]));
    expect([second.formula, second.said]).toEqual(["C4H8", [DASHED_BOND]]);
  });

  it("says a label that reads a little too far ahead of a bond's end to be its label, and none beside or behind it", () => {
    const word = (x: number, y: number) => [letterAt("O", x, y, 10), letterAt("H", x + 7.8, y, 10)];
    const ahead = at(c, -30, 0.45);
    expect(readOf(figure([line(a, b), line(b, c)], word(ahead[0] - 0.7, ahead[1] + 7.2))).said).toEqual([LETTERS_UNREAD]);
    expect(readOf(figure([line(a, b), line(b, c)], word(c[0] + 5, c[1] - 6.8))).said).toEqual([]);
  });
});

describe("a hash too short to be told by its lines", () => {
  const corners = Array.from({ length: 6 }, (_, i) => at([200, 200], 90 - 60 * i));
  const ring = corners.map((p, i) => line(p, corners[(i + 1) % 6]));
  const top = corners[0];
  const across = (t: number, half: number) => line([top[0] - half, top[1] - t * L], [top[0] + half, top[1] - t * L]);
  const label = (text: string, up = 1) => [...text].map((ch, i) => letterAt(ch, top[0] - 3.9 + 7.8 * i, top[1] - up * L + 3.6, 10));

  it("reads two lines to a label as its bond, behind, and says nothing", () => {
    const read = readOf(figure([...ring, across(0.2, 0.7), across(0.45, 1.2)], label("OH")));
    expect(read.formula).toBe("C6H12O");
    expect(read.said).toEqual([]);
    expect(read.model.bonds.filter((b) => b.stereo).length).toBe(1);
    // (its lines a tenth of a bond off the way to the label's letter)
    const off = (t: number, half: number) => line([top[0] + 0.1 * L - half, top[1] - t * L], [top[0] + 0.1 * L + half, top[1] - t * L]);
    const aside = readOf(figure([...ring, off(0.2, 0.9), off(0.45, 1.3)], label("OH")));
    expect([aside.formula, aside.said]).toEqual(["C6H12O", []]);
  });

  it("reads one line to a label as its bond, and says so", () => {
    const read = readOf(figure([...ring, across(0.4, 1)], label("OH")));
    expect(read.formula).toBe("C6H12O");
    expect(read.said).toEqual([HASH_OF_ONE]);
    // (off to a side of the way, or aslant across it, it is none)
    const [y0, y1] = [top[1] - 0.4 * L, top[1] - 0.32 * L];
    for (const mark of [line([top[0] + 0.7, y0], [top[0] + 2.7, y0]), line([top[0] - 1, y0], [top[0] + 1, y1])]) expect(readOf(figure([...ring, mark], label("OH"))).formula).toBe("C6H12");
  });

  it("says two lines to nothing", () => {
    const read = readOf(figure([...ring, across(0.3, 0.8), across(0.6, 1.4)]));
    expect(read.formula).toBe("C6H12");
    expect(read.said).toEqual([INK_UNREAD]);
  });

  it("makes no bond of an = drawn between an atom and the words under it", () => {
    const low = corners[3];
    const sign = [5, 7].map((d) => line([low[0] - 2, low[1] + d], [low[0] + 2, low[1] + d]));
    const read = readOf(figure([...ring, ...sign], [letterAt("O", low[0] - 2.7, low[1] + 16.5, 7), letterAt("H", low[0] + 2.7, low[1] + 16.5, 7)]));
    expect(read.formula).toBe("C6H12");
  });
});

describe("a line broken where others pass in front", () => {
  // (a chain of two bonds, level, the second broken; the lines in front of the gap upright)
  const p: P = [100, 100];
  const level = (x: number): P => [p[0] + x * L, p[1]];
  const upright = (x: number, from = -0.5, to = 0.5) => line([p[0] + x * L, p[1] + from * L], [p[0] + x * L, p[1] + to * L]);
  const ends = [line(at(p, 120), p), line(level(1.4), at(level(1.4), 60))];

  it("is one bond across a gap of 0.6 of a bond where a double bond's two lines pass, and two ends where one line does", () => {
    const pieces = [line(p, level(0.4)), line(level(1), level(1.4))];
    const two = readOf(figure([...ends, ...pieces, upright(0.62), upright(0.78)]));
    expect(two.model.bonds.filter((b) => b.order === 1).length).toBe(3);
    const one = readOf(figure([...ends, ...pieces, upright(0.7, -0.9, 0.9)]));
    expect(one.model.bonds.filter((b) => b.order === 1).length).toBeGreaterThan(3);
  });

  it("is no bond between two metals with a triple bond between them, each end said", () => {
    const cobalt = (x: number) => [letterAt("C", p[0] + x * L - 6, p[1] + 3.6, 10), letterAt("o", p[0] + x * L + 1.2, p[1] + 3.6, 10)];
    const read = readOf(figure([line(level(0), level(0.7)), line(level(1.3), level(2)), upright(0.83), upright(1), upright(1.17)], [...cobalt(-0.7), ...cobalt(2.7)]));
    expect(read.model.bonds.some((b) => [b.a, b.b].every((id) => read.model.atoms.find((t) => t.id === id)?.el === "Co"))).toBe(false);
    expect(read.said).toEqual([ENDS_AT_BOND, ENDS_AT_BOND]);
  });

  it("is carried on to its atom where it is cut short right at it", () => {
    // (three bonds at one atom, the third stopping short of a fourth that passes just beside the atom)
    const [q, r, s] = [at(p, 60), at(p, -60), at(p, 180, 1)];
    const passing = line([p[0] - 0.16 * L, p[1] - 0.8 * L], [p[0] - 0.16 * L, p[1] + 0.8 * L]);
    const read = readOf(figure([line(p, q), line(p, r), line(s, at(p, 180, 0.32)), line(s, at(s, 120)), passing]));
    expect(read.model.atoms.some((t) => read.model.bonds.filter((b) => b.a === t.id || b.b === t.id).length === 3)).toBe(true);
  });
});

describe("how long a figure's bonds are, most of them cut short at labels", () => {
  it("is never taken from three long lines beside it", () => {
    // (biuret: not one of its bonds is drawn whole)
    const { figure: drawing } = drawn("NC(=O)NC(N)=O", "acs1996");
    const corner = (t: number): P => [60 + 29 * Math.cos(t), 400 + 29 * Math.sin(t)];
    const triangle = [0, 2.1, 4.2].map((t, i, all) => line(corner(t), corner(all[(i + 1) % 3])));
    const read = readOf({ ...drawing, paths: [...drawing.paths, ...triangle] });
    expect(read.formula).toContain("N3O2");
    expect(read.model.bonds.filter((t) => t.order === 2).length).toBe(2);
  });
});

describe("an arrow with half a head, drawn as one stroke", () => {
  it("is an arrow still where two lines meet at its tail, and no bond", () => {
    const [tail, tip] = [[100, 100] as P, [143, 100] as P];
    const read = readOf(figure([line([20, 100], at([20, 100], 30)), line(at([20, 100], 30), at(at([20, 100], 30), -30)), line(tail, tip), line(tip, at(tip, 150, 0.4)), line(tail, at(tail, 130, 1.5)), line(tail, at(tail, 230, 1.5))]));
    expect(read.arrows).toBe(1);
  });
});

describe("the same lines, written another way", () => {
  /** The figure with every path twice, or with a disc over each end of its lines. */
  const written = {
    "every line twice": (f: FigureDrawn): FigureDrawn => ({ ...f, paths: f.paths.flatMap((p) => [p, p]) }),
    "a disc at every joint": (f: FigureDrawn): FigureDrawn => ({
      ...f,
      paths: [
        ...f.paths,
        ...f.paths
          .filter((p) => p.stroke && !p.fill)
          .flatMap((p) => p.d.flatMap((s) => (s[0] === "M" || s[0] === "L" ? [disc(s[1], s[2], p.width / 2, p.stroke!)] : []))),
      ],
    }),
  };
  function disc(x: number, y: number, r: number, fill: string): FigurePath {
    const at = (n: number): [number, number] => [x + r * Math.cos((n * Math.PI) / 8), y + r * Math.sin((n * Math.PI) / 8)];
    return { fill, stroke: null, width: 0, d: [["M", ...at(0)], ...Array.from({ length: 15 }, (_, k): FigurePath["d"][number] => ["L", ...at(k + 1)]), ["Z"]] };
  }
  const SAME: [string, string, string][] = [
    ["the tropylium ion", "[CH+]1C=CC=CC=C1", "C7H7+"],
    ["a radialene", "C=C1C(=C)C(=C)C1=C", "C8H8"],
    ["biphenylene", "c1ccc2c(c1)c1ccccc21", "C12H8"],
    ["threonine", "C[C@@H](O)[C@H](N)C(=O)O", "C4H9NO3"],
  ];
  for (const [how, as] of Object.entries(written))
    for (const [name, smiles, formula] of SAME)
      it(`reads ${name} as ${formula} with ${how}`, { timeout: measured(600) }, () => {
        for (const { id } of STYLE_PRESETS) {
          const read = readOf(as(drawn(smiles, id).figure));
          expect({ id, formula: read.formula }).toEqual({ id, formula });
        }
      });
});

describe("a ring of four, its lines meeting square", () => {
  it("is the ring it is where double bonds leave its corners, in every style and with their lines further apart than any draws them", () => {
    for (const [smiles, formula] of [["C=C1CC(=C)C1", "C6H8"], ["C=C1C(=C)C(=C)C1=C", "C8H8"], ["O=C1C(=O)C(O)=C1O", "C4H2O4"]])
      for (const way of [...STYLE_PRESETS.map((p) => p.id), ...[0.25, 0.3, 0.34].map((gap) => ({ preset: "acs1996", changes: { doubleGap: ofBond(gap) }, turn: 20 }))]) {
        const { model, figure } = drawn(smiles, way);
        const read = readOf(figure);
        expect([way, read.formula, read.said, identityOfDrawn(read.model).text]).toEqual([way, formula, [], identityOfDrawn(model).text]);
      }
  });

  it("has its own sides for the figure's bond, not the longer lines of the double bonds", () => {
    const { figure } = drawn("C=C1CC(=C)C1", "slides");
    const sides = shapesOf(figure).strokes.map((s) => Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y)).sort((a, b) => a - b);
    expect(sides[3]).toBeLessThan(0.95 * sides[4]);
    expect(figureBond(shapesOf(figure), [])).toBeCloseTo(sides[0], 6);
  });

  it("is a frame, no ring, where nothing leaves its corners: alone, with a double line within it, or with ticks in pairs", () => {
    const frame = (bond: number) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y], i, all) => line([100 + bond * x, 100 + bond * y], [100 + bond * all[(i + 1) % 4][0], 100 + bond * all[(i + 1) % 4][1]]));
    const within = [line([110, 112], [121, 123]), line([112, 110], [123, 121])];
    const ticks = [line([100, 103.8], [80, 103.8]), line([100, 111.6], [80, 111.6])];
    for (const [name, more] of [["alone", []], ["a double line within", within], ["ticks in pairs", ticks]] as [string, FigurePath[]][])
      expect([name, figureFrom(figure([...frame(30), ...more]), SHA, 0)]).toEqual([name, { none: "No structure is drawn there." }]);
  });
});

describe("a wedge drawn by heavy lines", () => {
  it("is a wedge with its narrow end a line's width across and its wide end cut slanting, hardly three times as wide", () => {
    // (the wedge at the ring's corner runs to a bond that leaves it the other way, and is cut along that bond)
    for (const turn of [0, 20, 100]) {
      const { model, figure } = drawn(PAEONIFLORIN, { preset: "slides", changes: {}, turn });
      const read = readOf(figure);
      expect([turn, read.formula, identityOfDrawn(read.model).text]).toEqual([turn, "C23H28O11", identityOfDrawn(model).text]);
    }
  });

  it("is no wedge where its narrow end is wider than the figure's lines, or its wide end less than twice as wide as they are", () => {
    const bar = (narrow: number): FigurePath => ({ fill: "#000000ff", stroke: null, width: 0, d: [["M", 100, 100 - narrow / 2], ["L", 114, 98.6], ["L", 114, 101.4], ["L", 100, 100 + narrow / 2], ["Z"]] });
    for (const [narrow, width, wedges] of [[0.6, 0.6, 1], [1.2, 1.2, 1], [1.2, 1.1, 0], [1.2, 0.6, 0], [1.2, 1.4, 0]] as const)
      expect([narrow, width, shapesOf(figure([{ ...line([200, 100], [214, 100]), width }, bar(narrow)])).wedges.length]).toEqual([narrow, width, wedges]);
  });
});

describe("a hash whose lines are drawn thicker than they are long", () => {
  it("is said at its atom where it is not read, and never left out in silence", { timeout: measured(1500) }, () => {
    let not = 0;
    for (const smiles of ["[C@H](F)(Cl)Br", "O[C@H]1CCCC[C@@H]1C", "C[C@H]1CCCC[C@@H](C)C1", "OC(=O)[C@H](O)[C@@H](O)C(=O)O"])
      for (const { id } of STYLE_PRESETS)
        for (const times of [2, 3, 4]) {
          const line = (styleOf({ preset: id, changes: {} } as unknown as Parameters<typeof styleOf>[0]) as unknown as { lineThickness: { value: number; unit: string } }).lineThickness;
          const { model, figure } = drawn(smiles, { preset: id, changes: { lineThickness: { ...line, value: times * line.value } }, turn: 0 });
          const read = readOf(figure);
          if (identityOfDrawn(read.model).text === identityOfDrawn(model).text) continue;
          not++;
          expect({ smiles, id, times, formula: read.formula, said: read.said.length > 0 }).toEqual({ smiles, id, times, formula: read.formula, said: true });
        }
    expect(not).toBeGreaterThan(0);
  });
});

describe("a salt whose bonds are all cut short at their labels", () => {
  const salts = {
    "potassium ferricyanide": ["[K+].[K+].[K+].N#C[Fe-3](C#N)(C#N)(C#N)(C#N)C#N", ["Fe-3", "K1", "K1", "K1"], ["acs1996"]],
    "potassium tetracyanonickelate": ["[K+].[K+].N#C[Ni-2](C#N)(C#N)C#N", ["K1", "K1", "Ni-2"], ["acs1996"]],
    "sodium tetrachloropalladate": ["[Na+].[Na+].Cl[Pd-2](Cl)(Cl)Cl", ["Na1", "Na1", "Pd-2"], ["acs1996", "nature", "rsc"]],
    "potassium oxalate": ["[K+].[K+].[O-]C(=O)C(=O)[O-]", ["K1", "K1", "O-1", "O-1"], ["acs1996", "nature", "rsc"]],
  } as const;
  for (const [name, [smiles, charges, presets]] of Object.entries(salts))
    it(`${name}: every charge on its atom, set over the letters or in a circle, and every ion`, { timeout: measured(1500) }, () => {
      for (const preset of presets)
        for (const thick of [0.03, 0.045, 0.06])
          for (const turn of [0, 45, 105]) {
            const { model, figure } = drawn(smiles, { preset, changes: { lineThickness: ofBond(thick) }, turn });
            const read = readOf(figure);
            expect({ preset, thick, turn, charges: read.model.atoms.flatMap((a) => (a.charge ? [`${a.el}${a.charge}`] : [])).sort() }).toEqual({ preset, thick, turn, charges });
            expect({ preset, thick, turn, text: identityOfDrawn(read.model).text }).toEqual({ preset, thick, turn, text: identityOfDrawn(model).text });
          }
    });

  it("in thick lines, the pieces of a charge's circle as large as a bond's hashes: the sodium of the palladate is still an ion", () => {
    const { model, figure } = drawn("[Na+].[Na+].Cl[Pd-2](Cl)(Cl)Cl", { preset: "nature", changes: { lineThickness: ofBond(0.09) }, turn: 0 });
    expect(identityOfDrawn(readOf(figure).model).text).toBe(identityOfDrawn(model).text);
  });
});

describe("a hash to an H cut where a ring's wedge passes in front of it", () => {
  // (methylcyclopentane as a cage holds it, seen from the side: the H stands across the ring, 1.6 bonds off, and the ring's wedge cuts its hash short)
  const at: [string, number, number][] = [["H", 4.13, 1.3], ["C", 1.71, -0.26], ["C", 3.11, -1.38], ["C", 1.86, 1.48], ["C", 0.09, -0.77], ["C", 1.88, -1.69], ["C", 3.14, -0.07]];
  const bonds: [number, number, string?, number?][] = [[1, 2, "down", 2], [2, 3, "up", 2], [2, 4], [2, 5], [5, 6], [6, 7], [4, 7, "up", 4]];
  const model = {
    atoms: at.map(([el, x, y], i) => ({ id: i + 1, el, x, y, r: 0.9 })),
    bonds: bonds.map(([a, b, stereo, narrow], i) => ({ id: 100 + i, a, b, order: 1, ...(stereo ? { stereo, narrow } : {}), ...(i ? {} : { behind: [106], behindLaid: [106] }) })),
  } as unknown as Model;
  for (const preset of ["acs1996", "wiley", "nature"])
    it(`is one bond, to the H, with no carbon where it is cut: ${preset}`, () => {
      const read = readOf(figureOfSvg(drawingSvg(model, aromatic, styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]), false)));
      expect(read.formula).toBe("C6H12");
      const h = read.model.atoms.filter((a) => a.el === "H");
      expect(h).toHaveLength(1);
      expect(read.model.bonds.filter((b) => b.a === h[0].id || b.b === h[0].id)).toMatchObject([{ stereo: "down" }]);
    });
});
