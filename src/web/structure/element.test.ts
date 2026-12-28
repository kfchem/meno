// The element's module where there is no page - a site built beforehand, a server - and the drawing its own way of loading parts gives.
import { expect, it, vi } from "vitest";
import sampleRxn from "../../samples/diels-alder.rxn?raw";
import { measured } from "../../testing/timeouts";
import { PICTURED, PLACED_MOL } from "../../ui/features/Workspace/testdata/picturedStructures";
import { shownFrom } from "./element";
import { renderStructure } from "./renderStructure";

it("is imported where there is no page, and does nothing there", async () => {
  expect(typeof customElements).toBe("undefined");
  expect((await import("./meno-structure")).STRUCTURE_ELEMENT).toMatch(/^[a-z]+-[a-z]+$/);
});

it("makes itself known once where elements can be", async () => {
  const known = new Map<string, unknown>();
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("customElements", { get: (n: string) => known.get(n), define: vi.fn((n: string, c: unknown) => void known.set(n, c)) });
  const { defineStructureElement, STRUCTURE_ELEMENT } = await import("./element");
  defineStructureElement();
  defineStructureElement();
  expect([...known.keys()]).toEqual([STRUCTURE_ELEMENT]);
  expect(customElements.define).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});

/** (a molfile's atoms all at one point: it gives no places) */
const NO_PLACES = "\n\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n" + ["C", "C", "O"].map((el) => `    0.0000    0.0000    0.0000 ${el}   0  0  0  0  0  0  0  0  0  0  0  0\n`).join("") + "  1  2  1  0\n  2  3  1  0\nM  END\n";

it.each([...PICTURED.slice(0, 6).map((p) => [p.name, p.smiles]), ["a molfile", PLACED_MOL], ["a reaction's file", sampleRxn], ["a molfile with no places", NO_PLACES], ["a SMILES that does not read", "C1CC"]])(
  "draws %s as the function that makes a picture by itself does",
  async (_, text) => {
    for (const options of [{}, { ink: "page" as const, zoom: 2 }]) expect(await shownFrom(text, options)).toMatchObject(await renderStructure(text, options));
  },
  measured(2_000),
);

it("draws a molfile with no places laid out, not in a pile", async () => {
  const shown = await shownFrom(NO_PLACES, {});
  expect(shown.svg).toMatch(/<line [^>]*x1="(?!0")/);
});

it.each([
  ["CC(=O)Oc1ccccc1C(=O)O", "C9H8O4"],
  ["O", "H2O"],
  ["CCO.O", "C2H6O and H2O"],
  ["[Na+].CC(=O)[O-]", "Na+ and C2H3O2-"],
  [PLACED_MOL, "C4H10O"],
  [sampleRxn, "C4H6, C4H2O3 and C8H8O3"],
])("says what a picture shows by its formulas: %j", async (text, named) => {
  expect(await shownFrom(text, {})).toMatchObject({ named });
}, measured(1_000));
