/**
 * Meno's own SMILES read back by Meno's own reader (./testdata/roundTrip), for the layout bench's structures: each drawn as the page
 * draws it, wedges and all - the one the layout refuses, one atom on another, held unplaced - written, and read back the same.
 */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { measured } from "../../../../testing/timeouts";
import { notReadBack } from "./testdata/roundTrip";

const bench = (path: string) =>
  (JSON.parse(readFileSync(new URL(`../../../../../${path}`, import.meta.url), "utf8")).molecules as { smiles?: string }[]).flatMap((m) => (m.smiles ? [m.smiles] : []));

it("reads back every structure of the layout bench as drawn", { timeout: measured(30_000) }, () => {
  expect(notReadBack([...bench("scripts/layout/molecules.json"), ...bench("scripts/layout/heldout.json")])).toEqual({ differ: [], unplaced: 1 });
});
