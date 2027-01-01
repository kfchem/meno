/**
 * Cages and a cyclic nucleotide Meno draws, read back from the drawing's lines and from a picture of it (lib/figure/read, trace): every
 * atom and bond as drawn, the centres that a cage drawn in perspective gives no mark left open and said, none read another way.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import { readDrawnLabel } from "../../../../lib/figure/structure";
import { readTracedPicture } from "../../../../lib/figure/tracedRead";
import { figureOfSvg } from "../../../../testing/drawnFigure";
import { painted } from "../../../../testing/paintedFigure";
import { measured } from "../../../../testing/timeouts";
import { identityOfDrawn } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import type { Model } from "../store/types";
import { figureFrom, figureLabels, pictureResult } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";

const SHA = "a".repeat(64);
const ACONITINE = "CCN1C[C@@]2([C@@H](C[C@@H]([C@@]34[C@@H]2[C@H]([C@@H]([C@H]31)[C@@]5([C@@H]6[C@H]4C[C@@]([C@@H]6OC(=O)C7=CC=CC=C7)([C@H]([C@@H]5O)OC)O)OC(=O)C)OC)OC)O)COC";
const PAEONIFLORIN = "C[C@]12C[C@@]3([C@@H]4C[C@]1([C@@]4([C@H](O2)O3)COC(=O)C5=CC=CC=C5)O[C@H]6[C@@H]([C@H]([C@@H]([C@H](O6)CO)O)O)O)O";
/** Tetrodotoxin, and two of its stereoisomers, whose cages lie another way on the page. */
const TETRODOTOXIN = "C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O";
const ISOMER_1 = "C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@@]([C@H]4O)(O2)O)O)N)O)O)O";
const ISOMER_2 = "C([C@]1([C@H]2[C@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@@]([C@@H]4O)(O2)O)O)N)O)O)O";
/** Its lactone's bond to the O passes behind a ring's, most of the way to the O. */
const PICROTOXININ = "CC(=C)[C@@H]1[C@@H]2[C@@H]3[C@@]4([C@]([C@H]1C(=O)O2)(C[C@@H]5[C@]4(O5)C(=O)O3)O)C";
const PHOSPHO_CADPR = "C1[C@@H]2[C@H]([C@H]([C@@H](O2)N3C=NC4=C3N=CN(C4=N)[C@H]5[C@@H]([C@@H]([C@H](O5)COP(=O)(OP(=O)(O1)O)O)O)OP(=O)(O)O)O)O";
const IVERMECTIN = "CC[C@H](C)[C@@H]1[C@H](CC[C@@]2(O1)C[C@@H]3C[C@H](O2)C/C=C(/[C@H]([C@H](/C=C/C=C/4\\CO[C@H]5[C@@]4([C@@H](C=C([C@H]5O)C)C(=O)O3)O)C)O[C@H]6C[C@@H]([C@H]([C@@H](O6)C)O[C@H]7C[C@@H]([C@H]([C@@H](O7)C)O)OC)OC)\\C)C";
const document = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: document.aromaticEnabled, aromaticRings: document.aromaticRings };
const bonded = (m: Model) => identityOfDrawn({ ...m, atoms: m.atoms.map((a) => ({ ...a, z: undefined, stereoCentre: undefined })), bonds: m.bonds.map((b) => ({ ...b, stereo: undefined, display: undefined })) } as unknown as Model).text;

const drawn = (smiles: string, preset: string) => {
  const model = drawnFromSmiles(smiles) as Model;
  return { model, figure: figureOfSvg(drawingSvg(model, aromatic, styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]), false)) };
};
const fromLines = (smiles: string, preset: string) => {
  const { model, figure } = drawn(smiles, preset);
  const read = figureFrom(figure, SHA, 0);
  if ("none" in read) throw new Error(read.none);
  return { model, read: read.model };
};
const fromPicture = (smiles: string, preset: string) => {
  const { model, figure } = drawn(smiles, preset);
  const { pixels, at } = painted(figure);
  const read = readTracedPicture(pixels, at, [], (l) => readDrawnLabel(l, figureLabels).read, figure.letters);
  if ("none" in read) throw new Error(read.none);
  const out = pictureResult(read, (x, y) => ({ sha256: SHA, page: 0, x, y, bond: read.bond }), { x: 0, y: 0 });
  if ("none" in out) throw new Error(out.none);
  return { model, read: out.model };
};

describe("a cage's own drawing read back", () => {
  it.each([["aconitine", ACONITINE], ["paeoniflorin", PAEONIFLORIN], ["tetrodotoxin", TETRODOTOXIN], ["its isomer", ISOMER_1], ["another isomer", ISOMER_2]])(
    "has %s's atoms and bonds from its lines, in every style",
    (_, smiles) => {
      for (const { id } of STYLE_PRESETS) {
        const { model, read } = fromLines(smiles, id);
        // (in Slides' heavy lines a bond of this one's goes through an OH's letters, and a hash behind another bond has two lines left: read otherwise, and said)
        if (id === "slides" && smiles === ISOMER_2) expect([...read.atoms, ...read.bonds].flatMap((x) => x.unsure?.said ?? []).length).toBeGreaterThan(0);
        else expect(bonded(read), id).toBe(bonded(model));
      }
    },
    measured(3000),
  );

  it.each([["aconitine", ACONITINE, "nature"], ["paeoniflorin", PAEONIFLORIN, "meno"], ["2'-phospho-cyclic ADP-ribose", PHOSPHO_CADPR, "nature"], ["picrotoxinin", PICROTOXININ, "rsc"]])(
    "has %s's atoms and bonds from a picture",
    (_, smiles, style) => {
      const { model, read } = fromPicture(smiles, style);
      expect(bonded(read)).toBe(bonded(model));
    },
    measured(3000),
  );

  it("has a wedge and the bond that runs on from its wide end as two in a picture, not one drawn bold: ivermectin", () => {
    const { model, read } = fromPicture(IVERMECTIN, "nature");
    expect(bonded(read)).toBe(bonded(model));
    expect([...read.atoms, ...read.bonds].flatMap((x) => x.unsure?.said ?? [])).toEqual([]);
  }, measured(3000));

  // (few of its widths clear of the lines meeting at its corner, and those uneven: measured again a pixel apart - lib/figure/trace `WIDTHS_FEW`)
  it.each([
    ["estradiol", "C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=C3C=CC(=C4)O", "meno"],
    ["estradiol", "C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=C3C=CC(=C4)O", "acs1996"],
    ["thujone", "C[C@@H]1C(=O)C[C@]2([C@@H]1C2)C(C)C", "rsc"],
    ["thujone", "C[C@@H]1C(=O)C[C@]2([C@@H]1C2)C(C)C", "nature"],
    ["8a-methyldecalin-1-one", "C[C@@]12CCCC[C@@H]1CCCC2=O", "nature"],
  ])("h of its rings as a wedge in a picture, not as drawn bold: %s, %s", (_, smiles, style) => {
    const { model, read } = fromPicture(smiles, style);
    expect(bonded(read)).toBe(bonded(model));
    expect([...read.atoms, ...read.bonds].flatMap((x) => x.unsure?.said ?? [])).toEqual([]);
  }, measured(3000));

  // (its wide end meets the bridge's next bond aslant, and at its tip a ring's bond leaves the corner 30 degrees off it: that bond's ink, counted
  // as the wedge's, hid which way it widens, and its wide corner was read as an atom of its own - a CH2 too many)
  it.each([
    ["morphine", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O", "meno"],
    ["morphine", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O", "wiley"],
    ["morphine", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O", "nature"],
    ["codeine", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)OC)O[C@H]3[C@H](C=C4)O", "acs1996"],
    ["bilobalide", "CC(C)(C)[C@@]1(C[C@H]2[C@@]3([C@]14[C@H](C(=O)O[C@H]4OC3=O)O)CC(=O)O2)O", "rsc"],
  ])("h of a bridge as a wedge in a picture, its end no atom of its own: %s, %s", (_, smiles, style) => {
    const { model, read } = fromPicture(smiles, style);
    expect(read.atoms.length).toBe(model.atoms.length);
    expect(identityOfDrawn(read).text).toBe(identityOfDrawn(model).text);
    expect([...read.atoms, ...read.bonds].flatMap((x) => x.unsure?.said ?? [])).toEqual([]);
  }, measured(3000));
});
