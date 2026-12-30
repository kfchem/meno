/**
 * Flat cages read back (*Read as structure*) from Meno's own drawing of them, as lines and as a picture of it, in every style: the CMe2 bridge
 * of camphor and its kin laid flat has both its methyls in front of one ring bond, which is drawn in three pieces and is one bond.
 *
 * - The three pieces, a gap at each methyl, are no row of dashes (lib/figure/read `dashedRows`): a bond was lost, though it was said.
 * - Two wedges meeting at the bridge, their wide ends cut slantwise along each other, both come to its carbon (`carryWide`): the bridge's
 *   two methyls were left out, with nothing said.
 * - In a picture, a methyl's end lying on the ring bond behind it is no carbon of the ring (lib/figure/tracedRead `endsOnBonds`), and is said.
 * - In a picture, a tropane's two wedges from its bridgeheads to its N are short, and in the smallest style only three or four widths of one
 *   are clear of the ring bonds at its tip: read as drawn bold, its configuration was lost (lib/figure/trace `WIDTHS_FEW`).
 */
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import { ENDS_AT_BOND } from "../../../../lib/figure/read";
import { readDrawnLabel } from "../../../../lib/figure/structure";
import { readTracedPicture } from "../../../../lib/figure/tracedRead";
import { figureOfSvg } from "../../../../testing/drawnFigure";
import { painted } from "../../../../testing/paintedFigure";
import { measured } from "../../../../testing/timeouts";
import { cleanUp } from "../chem/cleanUp";
import { partFormula } from "../chem/formulasWritten";
import { identityOfDrawn } from "../chem/identityOf";
import { createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { figureFrom, figureLabels, pictureResult } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const SHA = "a".repeat(64);
const empty = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: empty.aromaticEnabled, aromaticRings: empty.aromaticRings } as unknown as Parameters<typeof drawingSvg>[1];

async function flat(smiles: string): Promise<Model> {
  const model = drawnFromSmiles(smiles) as Model;
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 1 + Math.max(...model.atoms.map((a) => a.id), ...model.bonds.map((b) => b.id)) });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, perspective: "flat" });
  return doc.getState().model;
}

/** What a read gives: its formula, whether it is the molecule drawn, and all that is said of its parts. */
function told(read: Model | null, model: Model): [string, boolean, string[]] {
  if (!read) return ["none", false, []];
  const said = [...read.atoms, ...read.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []);
  return [partFormula(read), identityOfDrawn(read).text === identityOfDrawn(model).text, [...new Set(said)]];
}

/** A flat drawing read back in one style: from its lines, and from a picture of it. */
function readBack(model: Model, preset: string): { lines: [string, boolean, string[]]; picture: [string, boolean, string[]] } {
  const figure = figureOfSvg(drawingSvg(model, aromatic, styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]), false));
  const lines = figureFrom(figure, SHA, 0);
  const { pixels, at } = painted(figure);
  const traced = readTracedPicture(pixels, at, [], (l) => readDrawnLabel(l, figureLabels).read, figure.letters);
  const picture = "none" in traced ? null : pictureResult(traced, (x, y) => ({ sha256: SHA, page: 0, x, y, bond: traced.bond }), { x: 0, y: 0 });
  return { lines: told("model" in lines ? (lines.model as Model) : null, model), picture: told(picture && "model" in picture ? (picture.model as Model) : null, model) };
}

describe("a flat cage read back from its lines and from a picture of it, in every style", () => {
  it.each([
    ["camphor", "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2", "C10H16O"],
    ["borneol", "C[C@@]12CC[C@@H](C1(C)C)C[C@@H]2O", "C10H18O"],
    ["camphorquinone", "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2=O", "C10H14O2"],
    ["camphorsulfonic acid", "CC1(C)[C@@H]2CC[C@@]1(CS(=O)(=O)O)C(=O)C2", "C10H16O4S"],
    ["bornyl acetate", "C[C@@]12CC[C@@H](C1(C)C)C[C@@H]2OC(C)=O", "C12H20O2"],
    ["a pyrazole fused to camphor", "CC1(C)[C@@H]2CC[C@@]1(C)c1n[nH]cc12", "C11H16N2"],
    ["cocaine", "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC", "C17H21NO4"],
    ["tropine", "CN1[C@@H]2CC[C@H]1C[C@@H](C2)O", "C8H15NO"],
    ["scopolamine", "CN1[C@@H]2CC(C[C@H]1[C@H]3[C@@H]2O3)OC(=O)[C@H](CO)C4=CC=CC=C4", "C17H21NO4"],
    ["2,3-dimethyltropane", "C[C@@H]1C[C@H]2CC[C@@H]([C@H]1C)N2C", "C10H19N"],
    ["2,3-dimethyltropane, the 2-methyl on the other side", "C[C@@H]1C[C@H]2CC[C@@H]([C@@H]1C)N2C", "C10H19N"],
    ["2,3-dimethyltropane, the 3-methyl on the other side", "C[C@H]1C[C@H]2CC[C@@H]([C@H]1C)N2C", "C10H19N"],
    ["2,3-dimethyltropane, both on the other side", "C[C@H]1C[C@H]2CC[C@@H]([C@@H]1C)N2C", "C10H19N"],
  ])("%s is the molecule drawn", { timeout: measured(6000) }, async (_, smiles, formula) => {
    const model = await flat(smiles);
    expect(partFormula(model)).toBe(formula);
    for (const { id } of STYLE_PRESETS) {
      const { lines, picture } = readBack(model, id);
      expect([id, ...lines.slice(0, 2)]).toEqual([id, formula, true]);
      expect([id, ...picture.slice(0, 2)]).toEqual([id, formula, true]);
    }
  });

  // (both its ends hidden by the lines meeting there; the first aslant the pixels' rows, its widths one by one uneven; morphine as Clean up draws it)
  it.each([
    ["along a ring bond of a tropane, drawn so whatever such a compound would be", "nature", "C[C@@H]1C[C@@H]2CC[C@@H]([C@H]1C)N2C", true],
    ["on a ring bond of morphine", "acs1996", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O", false],
  ])("a wedge between two corners read as a wedge in a picture: %s", { timeout: measured(6000) }, async (_, preset, smiles, laidFlat) => {
    const { picture } = readBack(laidFlat ? await flat(smiles) : (drawnFromSmiles(smiles) as Model), preset);
    expect(picture[1]).toBe(true);
  });

  it("an indole fused to camphor, one methyl's end on the ring bond behind it: the molecule drawn, and in a picture that end is said", { timeout: measured(6000) }, async () => {
    const model = await flat("CC1(C)[C@@H]2CC[C@@]1(C)c1[nH]c3ccccc3c12");
    for (const { id } of STYLE_PRESETS) {
      const { lines, picture } = readBack(model, id);
      expect([id, ...lines.slice(0, 2)]).toEqual([id, "C16H19N", true]);
      expect([id, ...picture]).toEqual([id, "C16H19N", true, [ENDS_AT_BOND]]);
    }
  });
});
