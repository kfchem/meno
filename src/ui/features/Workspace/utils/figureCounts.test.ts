/**
 * No atom and no hydrogen more than was drawn: structures of a known formula, drawn by Meno in its styles and in lines thicker, doubles
 * wider and pages turned, each read as the molecule it was drawn from; and small figures drawn here line by line, where a line that
 * cannot be told is said on the structure and never left out in silence.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import type { FigureDrawn, FigurePath } from "../../../../lib/figure/drawn";
import { BESIDE_READ, BESIDE_UNREAD, INK_UNREAD, LETTERS_UNREAD } from "../../../../lib/figure/read";
import { figureOfSvg, letterAt } from "../../../../testing/drawnFigure";
import { measured } from "../../../../testing/timeouts";
import { partFormula } from "../chem/cleanUp";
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
function drawn(smiles: string, way: string): { model: Model; figure: FigureDrawn } {
  const { preset, changes, turn } = WAYS[way];
  const plain = drawnFromSmiles(smiles) as Model;
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const model = { ...plain, atoms: plain.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) };
  const style = styleOf({ preset, changes } as unknown as Parameters<typeof styleOf>[0]);
  return { model, figure: figureOfSvg(drawingSvg(model, aromatic, style, false)) };
}

/** What a figure reads as: its model, its formula, and all that is said on its atoms and bonds. */
function readOf(figure: FigureDrawn): { model: Model; formula: string; said: string[] } {
  const r = figureFrom(figure, SHA, 0);
  if ("none" in r) throw new Error(r.none);
  const said = [...r.model.atoms, ...r.model.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []);
  return { model: r.model, formula: partFormula(r.model), said };
}

const GIBBERELLIC_ACID = "C[C@@]12[C@H](C=C[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O";
const GINKGOLIDE_B = "C[C@@H]1C(=O)O[C@@H]2[C@]1([C@@]34C(=O)O[C@H]5[C@]3([C@@H]2O)[C@@]6([C@@H](C5)C(C)(C)C)[C@H](C(=O)O[C@H]6O4)O)O";
const GLUTATHIONE = "C(CC(=O)N[C@@H](CS)C(=O)NCC(=O)O)[C@@H](C(=O)O)N";
const CORTISOL = "C[C@]12CCC(=O)C=C1CC[C@@H]3[C@@H]2[C@H](C[C@]4([C@H]3CC[C@@]4(C(=O)CO)O)C)O";
const KAINIC_ACID = "CC(=C)[C@H]1CN[C@@H]([C@H]1CC(=O)O)C(=O)O";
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
        expect(read.said).not.toContain(INK_UNREAD);
        expect(read.said).not.toContain(BESIDE_UNREAD);
      });
});

// Figures drawn here, a bond 14.4 long.
const L = 14.4;
type P = [number, number];
const line = (...pts: P[]): FigurePath => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y] as FigurePath["d"][number]) });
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
});
