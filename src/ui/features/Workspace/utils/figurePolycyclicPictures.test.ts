/**
 * Read as structure on pictures of polycyclic compounds (lib/figure/tracedRead `readTracedPicture`): Meno's own drawings painted at 300
 * dpi, their letters given as a PDF has them. Each is read as the compound it was drawn from, or what is unsure of it is said: never
 * another compound with nothing said - a wedge's wide end once read as a short bond and a carbon more, a cage's corners with no wedge.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import { readDrawnLabel } from "../../../../lib/figure/structure";
import { readTracedPicture } from "../../../../lib/figure/tracedRead";
import { figureOfSvg } from "../../../../testing/drawnFigure";
import { painted } from "../../../../testing/paintedFigure";
import { measured } from "../../../../testing/timeouts";
import { partFormula } from "../chem/formulasWritten";
import { unsureOf } from "../chem/drawing";
import { identityOfDrawn } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import type { Model } from "../store/types";
import { figureLabels, pictureResult } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";

const doc = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings } as unknown as Parameters<typeof drawingSvg>[1];

/** A compound drawn by Meno in a style, turned, painted and read back: the same compound, and whether anything of it is said to be unsure. */
function readBack(smiles: string, preset: string, turn: number): { same: boolean; formula: string; said: boolean } {
  const plain = drawnFromSmiles(smiles) as Model;
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const model = { ...plain, atoms: plain.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) };
  const f = figureOfSvg(drawingSvg(model, aromatic, styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]), false));
  const { pixels, at } = painted(f);
  const read = readTracedPicture(pixels as Parameters<typeof readTracedPicture>[0], at, [], (l) => readDrawnLabel(l, figureLabels).read, f.letters);
  if ("none" in read) return { same: false, formula: "", said: true };
  const got = pictureResult(read, (x, y) => ({ sha256: "a".repeat(64), page: 0, x, y, bond: read.bond }), { x: 0, y: 0 });
  if ("none" in got) return { same: false, formula: "", said: true };
  const shown = unsureOf(got.model);
  const said = !!got.left || shown.atoms.size > 0 || shown.bonds.size > 0 || [...got.model.atoms, ...got.model.bonds].some((x) => x.unsure);
  return { same: identityOfDrawn(got.model).text === identityOfDrawn(model).text, formula: partFormula(got.model), said };
}

const GIBBERELLIC_ACID = "C=C1C[C@]23C[C@@]1(O)CC[C@H]2[C@@]12C=C[C@H](O)[C@@](C)(C(=O)O1)[C@H]2[C@@H]3C(=O)O";
const LOVASTATIN = "CC[C@H](C)C(=O)O[C@H]1C[C@@H](C)C=C2C=C[C@H](C)[C@H](CC[C@@H]3C[C@@H](O)CC(=O)O3)[C@@H]12";
const CODEINE = "COc1ccc2c3c1O[C@H]1[C@@H](O)C=C[C@H]4[C@@H](C2)N(C)CC[C@@]341";
const CORTISOL = "C[C@]12CCC(=O)C=C1CC[C@@H]3[C@@H]2[C@H](C[C@]4([C@H]3CC[C@@]4(C(=O)CO)O)C)O";
const PAEONIFLORIN = "C[C@@]12C[C@@]3(O)O[C@@H](O1)[C@]1(COC(=O)C4=CC=CC=C4)[C@H]3C[C@@]12O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O";

describe("a picture of a polycyclic compound at 300 dpi", () => {
  for (const [name, smiles] of [["gibberellic acid", GIBBERELLIC_ACID], ["lovastatin", LOVASTATIN], ["codeine", CODEINE], ["cortisol", CORTISOL], ["paeoniflorin", PAEONIFLORIN]])
    it(`is ${name}, or what is unsure is said: every style, upright and turned`, { timeout: measured(4000) }, () => {
      const silent = STYLE_PRESETS.flatMap(({ id }) => [0, 17].filter((turn) => { const r = readBack(smiles, id, turn); return !r.same && !r.said; }).map((turn) => `${id} ${turn}`));
      expect(silent).toEqual([]);
    });

  it("has no carbon more where a wedge's wide end meets a ring's side chain: lovastatin", { timeout: measured(2000) }, () => {
    expect(STYLE_PRESETS.map(({ id }) => readBack(LOVASTATIN, id, 0).formula)).toEqual(STYLE_PRESETS.map(() => "C24H36O5"));
  });

  it("is gibberellic acid with nothing said, where each of its wedges is told", { timeout: measured(1500) }, () => {
    for (const preset of ["meno", "rsc", "wiley"]) expect(readBack(GIBBERELLIC_ACID, preset, 0)).toEqual({ same: true, formula: "C19H22O6", said: false });
  });
});
