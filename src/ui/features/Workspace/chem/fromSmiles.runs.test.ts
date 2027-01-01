import { describe, expect, it } from "vitest";
import { readSmiles } from "../../../../lib/chem/smiles";
import { readStereo } from "../../../../lib/layout/drawn";
import { MENO } from "../../../../lib/chem/style";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import type { Model } from "../store/types";
import { laidOut } from "./cleanUp";
import { drawingOf } from "./drawing";
import { identityOfDrawn } from "./identityOf";
import { measured } from "../../../../testing/timeouts";

/**
 * A SMILES's allene axis and odd cumulene's cis or trans through a drawing that cannot say them (a MOL block's - the plugin's, where its
 * drawing is taken - or any drawing laid out afresh): laid out with what the SMILES's own reading gives, it says them as the SMILES does -
 * SMILES, drawing, marks.
 */

/** The plugin's drawing of a structure as it cannot say its allene or cumulene: the atoms and bonds as they are, no wedge, the run drawn straight and trans. */
const pluginDrawing = (smiles: string): Model => {
  const m = drawnFromSmiles(smiles.replace(/\[C@+\]/, "C").replace(/\//g, "").replace(/\\/g, ""));
  return { ...m, bonds: m.bonds.map(({ stereo: _s, narrow: _n, display: _d, ...b }) => b) as Model["bonds"] };
};

const own = (smiles: string) => readSmiles(smiles);
const given = (smiles: string) => ({ axes: own(smiles).axes ?? [], cumulated: own(smiles).cumulated ?? [] });

describe("a SMILES's allene axis, through a plugin's drawing", () => {
  it("is drawn with the wedge that says it, and read from the drawing as the SMILES gives it: each handedness its own, the two different", async () => {
    const senses = [];
    for (const smi of ["OC(C)=[C@]=C(Cl)C", "OC(C)=[C@@]=C(Cl)C"]) {
      const g = given(smi);
      expect(g.axes).toHaveLength(1);
      const model = await laidOut(pluginDrawing(smi), MENO, g);
      const d = drawingOf(model);
      const read = readStereo(d.atoms, d.bonds).axes;
      expect(read, smi).toHaveLength(1);
      senses.push(read[0].sense);
      // (and the drawing is the one the engine draws from the SMILES itself)
      const direct = drawingOf(drawnFromSmiles(smi));
      expect(readStereo(direct.atoms, direct.bonds).axes[0].sense).toBe(read[0].sense);
    }
    expect(senses[0]).toBe(-senses[1]);
  });

  it("is lost where nothing is given (the drawing a plugin makes says none)", async () => {
    const model = await laidOut(pluginDrawing("OC(C)=[C@]=C(Cl)C"), MENO);
    const d = drawingOf(model);
    expect(readStereo(d.atoms, d.bonds).axes).toHaveLength(0);
  });
});

describe("a SMILES's butatriene, through a plugin's drawing", () => {
  it("is drawn cis where the SMILES says cis, and trans where it says trans - one cis or trans for the run, none for each of its bonds", async () => {
    for (const [smi, cis] of [["C/C=C=C=C/C", false], ["C/C=C=C=C\\C", true]] as const) {
      const g = given(smi);
      expect(g.cumulated).toHaveLength(1);
      expect(g.cumulated[0].cis).toBe(cis);
      const model = await laidOut(pluginDrawing(smi), MENO, g);
      const d = drawingOf(model);
      const read = readStereo(d.atoms, d.bonds);
      expect(read.cumulated.map((x) => x.cis), smi).toEqual([cis]);
      expect(read.cisTrans.size).toBe(0);
    }
  });
});

describe("a SMILES's allene axis and butatriene, typed: through structureFromSmiles itself", () => {
  it("are drawn as the SMILES gives them, and not said left open", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    for (const [smi, axes, cumulated] of [["OC(C)=[C@]=C(Cl)C", 1, 0], ["OC(C)=[C@@]=C(Cl)C", 1, 0], ["C/C=C=C=C/C", 0, 1], ["C/C=C=C=C\\C", 0, 1]] as const) {
      const drawn = await structureFromSmiles(smi, MENO);
      const d = drawingOf(drawn);
      const read = readStereo(d.atoms, d.bonds);
      expect([smi, read.axes.length, read.cumulated.length, drawn.stereoOpen?.bonds ?? []]).toEqual([smi, axes, cumulated, []]);
    }
  });
});

describe("an aryl allene's axis, through a plugin's drawing: a wedge at its end is the allene's alone", () => {
  // (in one handedness of each, the engine wedges the end's other group, not its bond to the aryl or the carboxyl carbon)
  const typed = [
    "c1ccccc1C(C)=[C@]=C(CC)C(=O)O",
    "CC(c1ccccc1)=[C@]=C(C(=O)O)CC",
    "c1ccccc1C(C)=[C@]=C(C)C(=O)O",
    "c1ccccc1C=[C@]=C(CC)C(=O)O",
    "c1ccc2ccccc2c1C(C)=[C@]=CCO",
    "Cc1ccccc1C(C)=[C@]=C(CC)C(=O)O",
  ];
  const twins = (smi: string) => [smi, smi.replace("[C@]", "[C@@]")];
  const axesOf = (m: Model) => {
    const d = drawingOf(m);
    return readStereo(d.atoms, d.bonds).axes;
  };

  it("is laid out in each handedness, and read with the one axis the SMILES gives: each handedness its own identity", async () => {
    for (const smi of typed) {
      for (const s of twins(smi)) {
        const model = await laidOut(pluginDrawing(s), MENO, given(s));
        const read = axesOf(model);
        expect(read, s).toHaveLength(1);
        expect(identityOfDrawn(model).complete, s).toBe(true);
      }
      expect(identityOfDrawn(await laidOut(pluginDrawing(twins(smi)[0]), MENO, given(twins(smi)[0]))).text).not.toBe(identityOfDrawn(await laidOut(pluginDrawing(twins(smi)[1]), MENO, given(twins(smi)[1]))).text);
    }
  }, measured(700));

  it("drawn by hand with its one wedge or hashes on any bond out of either end, is one of the two handednesses: one axis read, two identities in all", async () => {
    for (const smi of typed) {
      const laid = await Promise.all(twins(smi).map((s) => laidOut(pluginDrawing(s), MENO, given(s))));
      const both = new Set(laid.map((m) => identityOfDrawn(m).text));
      expect(both.size, smi).toBe(2);
      const plain = laid[0].bonds.map((b) => ({ ...b, stereo: undefined, narrow: undefined }));
      const g = own(smi);
      const [e, f] = g.axes![0].atoms.map((i) => laid[0].atoms[i].id);
      for (const end of [e, f])
        for (const b of plain.filter((x) => x.order === 1 && (x.a === end || x.b === end)))
          for (const stereo of ["up", "down"] as const) {
            const hand: Model = { ...laid[0], bonds: plain.map((x) => (x.id === b.id ? { ...x, stereo, narrow: end } : x)) } as Model;
            expect(axesOf(hand), `${smi} ${b.a}-${b.b} ${stereo}`).toHaveLength(1);
            expect(both.has(identityOfDrawn(hand).text), `${smi} ${b.a}-${b.b} ${stereo}`).toBe(true);
          }
    }
  });
});
