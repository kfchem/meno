/**
 * Every symbol of the table of residues, in each way it is written with a hyphen, put on a cyclohexane: the compound its SMILES is with
 * the ring's carbon written for the "*". Known answers: that text, read by Meno's reader with no drawing between. Each is said as the page
 * says it: the label, that copied as SMILES and in a MOL file, and the group drawn out of it, on a bond from the left or the right.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { identity } from "../../../../lib/chem/identity";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { RESIDUE_TABLE, residueRead } from "../../../../lib/chem/residueTable";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import { emptyWorkspaceDocument, expandAbbreviation } from "../document";
import type { Model } from "../store/types";
import { forFlatReaders } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { drawingOf } from "./fromSmiles";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";

const compound = (smiles: string) => identity(smilesInput(smiles)).text;
const read = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
/** A SMILES with its centres' marks taken off. */
const unmarked = (smiles: string) => smiles.replace(/@/g, "");

/** The label (atom 1) on a cyclohexane, which lies to its left (-1) or its right (1). */
function onRing(el: string, side: 1 | -1): Model {
  const ring = Array.from({ length: 6 }, (_, k) => ({ x: side * 2 * L + L * Math.cos((k * Math.PI) / 3), y: L * Math.sin((k * Math.PI) / 3) }));
  const near = side === 1 ? 3 : 0;
  return {
    atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el }, ...ring.map((p, k) => ({ id: k + 2, ...p, r: 0.9, el: "C" }))],
    bonds: [{ id: 50, a: near + 2, b: 1, order: 1 }, ...ring.map((_, k) => ({ id: 51 + k, a: k + 2, b: ((k + 1) % 6) + 2, order: 1 as const }))],
  };
}

/** Each way a symbol is written with its hyphen, in the hand meant and in the other. */
const FORMS = RESIDUE_TABLE.flatMap((r) => [r.symbol, `D-${r.symbol}`, `L-${r.symbol}`].flatMap((s) => [`-${s}`, `${s}-`])).filter((l) => residueRead(l));

describe("a residue's symbol on a ring", () => {
  it("is tried for every symbol that is a group, by each side it is bonded on", () => {
    expect(RESIDUE_TABLE).toHaveLength(94);
    const none = RESIDUE_TABLE.filter((r) => !residueRead(`-${r.symbol}`) && !residueRead(`${r.symbol}-`));
    // (a nucleotide's phosphate and three sugars name no one place)
    expect(none.filter((r) => r.kind !== "nucleotide").map((r) => r.symbol)).toEqual(["Ara", "Rib", "Fru"]);
    expect(FORMS.length).toBeGreaterThan(300);
  });

  it("is its SMILES joined to the ring as text, every centre as it was", { timeout: measured(20_000) }, async () => {
    const wrong: string[] = [];
    for (const [k, label] of FORMS.entries()) {
      const smiles = residueRead(label)!.smiles;
      const joined = smiles.replace("*", "C%99CCCCC%99");
      const wanted = compound(joined);
      if (/@/.test(joined) && wanted === compound(unmarked(joined))) wrong.push(`${label}: its centres not stated by the text itself`);
      const m = onRing(label, k % 4 < 2 ? 1 : -1);
      const out = expandAbbreviation({ ...emptyWorkspaceDocument(), model: m, nextId: 100 }, 1).model;
      const says = {
        label: read(m),
        copied: compound(smilesToCopy(m).smiles),
        "in a MOL file": read(await drawingOf(writeMolfile(forFlatReaders(m)))),
        "drawn out": read(out),
        "drawn out, copied": compound(smilesToCopy(out).smiles),
      };
      for (const [way, text] of Object.entries(says)) if (text !== wanted) wrong.push(`${label}: ${way}`);
    }
    expect(wrong).toEqual([]);
  });
});
