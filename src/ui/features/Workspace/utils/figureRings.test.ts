/**
 * Rings of seven and eight, whose drawing has more small filled pieces at its corners than bonds: each read from Meno's drawing of it, in every
 * style, turned and mirrored, alone, fused to another ring and beside another structure, as the molecule it was drawn from, nothing said.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import type { FigureDrawn, FigurePath } from "../../../../lib/figure/drawn";
import { figureOfSvg } from "../../../../testing/drawnFigure";
import { measured } from "../../../../testing/timeouts";
import { partFormula } from "../chem/cleanUp";
import { identityOfDrawn } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import type { Model } from "../store/types";
import { figureFrom } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";

const doc = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings } as unknown as Parameters<typeof drawingSvg>[1];

/** Meno's drawing of a structure in a style, turned, and mirrored where `flip`. */
function drawn(smiles: string, preset: string, turn: number, flip: boolean): { model: Model; figure: FigureDrawn } {
  const plain = drawnFromSmiles(smiles) as Model;
  const [c, s, f] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180), flip ? -1 : 1];
  const model = { ...plain, atoms: plain.atoms.map((a) => ({ ...a, x: f * a.x * c - a.y * s, y: f * a.x * s + a.y * c })) };
  const style = styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]);
  return { model, figure: figureOfSvg(drawingSvg(model, aromatic, style, false)) };
}

/** The figure with each of its stroked lines a path of its own. */
const pathEach = (figure: FigureDrawn): FigureDrawn => ({
  ...figure,
  paths: figure.paths.flatMap((p): FigurePath[] => {
    if (!p.stroke || p.fill || p.d.some((s) => s[0] !== "M" && s[0] !== "L")) return [p];
    return p.d.flatMap((s, i): FigurePath[] => (s[0] === "L" ? [{ ...p, d: [["M", ...(p.d[i - 1].slice(1) as [number, number])], s] }] : []));
  }),
});

const RINGS: [string, string, string][] = [
  ["cycloheptane", "C1CCCCCC1", "C7H14"],
  ["cyclooctane", "C1CCCCCCC1", "C8H16"],
  ["cyclooctatetraene", "C1=CC=CC=CC=C1", "C8H8"],
  ["1,5-cyclooctadiene", "C1CC=CCCC=C1", "C8H12"],
  ["the tropylium ion", "[CH+]1C=CC=CC=C1", "C7H7+"],
  ["methylcyclooctane", "CC1CCCCCCC1", "C9H18"],
  ["azulene", "c1ccc2cccc2cc1", "C10H8"],
  ["guaiazulene", "CC(C)c1ccc(C)c2ccc(C)c2c1", "C15H18"],
  ["benzocycloheptene", "C1CCc2ccccc2CC1", "C11H14"],
  ["two rings of seven", "C1CCCCCC1.C1CCCCCC1", "C14H28"],
  ["a ring of eight beside ethanol", "C1CCCCCCC1.CCO", "C10H22O"],
  ["azulene beside benzene", "c1ccc2cccc2cc1.c1ccccc1", "C16H14"],
  ["cyclopentane", "C1CCCC1", "C5H10"],
  ["cyclohexane", "C1CCCCC1", "C6H12"],
  ["cyclononane", "C1CCCCCCCC1", "C9H18"],
];

describe("a ring drawn, its corners' pieces no structure", () => {
  for (const [name, smiles, formula] of RINGS)
    it(`reads ${name} as ${formula} in every style`, { timeout: measured(1500) }, () => {
      for (const { id } of STYLE_PRESETS)
        for (const [turn, flip] of [[0, false], [13, true], [100, false]] as const) {
          const { model, figure } = drawn(smiles, id, turn, flip);
          for (const [how, f] of [["as drawn", figure], ["a path a line", pathEach(figure)]] as const) {
            const r = figureFrom(f, "a".repeat(64), 0);
            if ("none" in r) throw new Error(`${id} ${turn} ${how}: ${r.none}`);
            const said = [...r.model.atoms, ...r.model.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []);
            expect([id, turn, how, partFormula(r.model), said, r.left ?? null]).toEqual([id, turn, how, formula, [], null]);
            expect(identityOfDrawn(r.model).text).toBe(identityOfDrawn(model).text);
          }
        }
    });
});
