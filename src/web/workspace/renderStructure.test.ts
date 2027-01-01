// A structure given as text and drawn for a page is the app's own drawing of it: what the app draws is pinned by its own way in
// (ui/features/Workspace/appPictures.test.ts), and held to here.
import { describe, expect, it } from "vitest";
import sampleRxn from "../../samples/diels-alder.rxn?raw";
import { STYLE_PRESETS } from "../../lib/chem/style";
import { measured } from "../../testing/timeouts";
import { smilesDrawing } from "../../ui/features/Workspace/chem/fromSmiles";
import { emptyWorkspaceDocument } from "../../ui/features/Workspace/emptyDocument";
import { drawingSvg } from "../../ui/features/Workspace/fileActions";
import { PICTURED, PLACED_MOL, PLACED_MOL_PRINT, printOf, SAMPLE_RXN_PRINT } from "../../ui/features/Workspace/testdata/picturedStructures";
import { renderStructure, type StructureOptions } from "./renderStructure";

const shown = async (input: string, options?: StructureOptions): Promise<string> => {
  const r = await renderStructure(input, options);
  if (r.svg === null) throw new Error(r.why);
  return r.svg;
};
const PAPER = /(<svg [^>]*>)<rect [^>]*fill="#ffffff" stroke="none" \/>/;
/** The picture without the paper it is laid on: one sheet, under all of it. */
const offPaper = (svg: string) => {
  expect(svg).toMatch(PAPER);
  return svg.replace(PAPER, "$1");
};
const why = async (input: string, options?: StructureOptions) => ((r) => (r.svg === null ? r.why : "drawn"))(await renderStructure(input, options));

describe("a structure's picture for a page", () => {
  it("lies on nothing where asked, and is the one on paper in all else", async () => {
    for (const { smiles } of PICTURED.slice(0, 4)) {
      const bare = await shown(smiles, { ground: "transparent" });
      expect(bare).toBe(offPaper(await shown(smiles)));
      expect(bare).not.toMatch(/#ffffff|"white"/);
    }
    expect(await shown("CO", { ground: "white" })).toBe(await shown("CO"));
    expect(await shown("CO", { ground: "pink" as "white" })).toBe(await shown("CO"));
  }, measured(4_000));

  it.each(PICTURED)("is the app's of $name", async ({ smiles, print }) => {
    expect(printOf(offPaper(await shown(smiles)))).toBe(print);
  }, measured(2_000));

  it("is the app's of a molfile, each atom where the file has it", async () => {
    expect(printOf(offPaper(await shown(PLACED_MOL)))).toBe(PLACED_MOL_PRINT);
  });

  it("is the app's of a reaction's file, with its arrow and its plus", async () => {
    expect(printOf(offPaper(await shown(sampleRxn)))).toBe(SAMPLE_RXN_PRINT);
  });

  it.each(STYLE_PRESETS)("is the app's in $name", async ({ id, style }) => {
    const smiles = "C[C@H](N)C(=O)Oc1ccccc1";
    expect(offPaper(await shown(smiles, { style: id }))).toBe(drawingSvg(await smilesDrawing(smiles, style), emptyWorkspaceDocument(), style));
  }, measured(500));

  it("is shown larger only where asked: its root alone says so", async () => {
    const [own, twice] = [await shown("CCO"), await shown("CCO", { zoom: 2 })];
    const size = (svg: string) => /width="([^"]+)" height="([^"]+)"/.exec(svg)!.slice(1).map(Number);
    expect(size(twice)).toEqual(size(own).map((x) => 2 * x));
    expect(twice.replace(/ width="[^"]+" height="[^"]+"/, "")).toBe(own.replace(/ width="[^"]+" height="[^"]+"/, ""));
  });

  it("holds its words as text in a typeface named only, and nothing to fetch; no R or S nobody asked for", async () => {
    const svg = await shown("C[C@H](N)C(=O)O");
    expect(svg).toContain("font-family=\"'IBM Plex Sans'");
    expect(svg).not.toMatch(/@font-face|<style|href|url\(/);
    expect([...svg.matchAll(/>([^<>]+)</g)].map((m) => m[1]).join(" ")).not.toMatch(/\b[RS]\b/);
  });
});

describe("a text no structure is read from", () => {
  it("is told in the reader's own words, with where the fault is", async () => {
    expect(await renderStructure("C1CC")).toEqual({ svg: null, why: expect.stringMatching(/^This SMILES could not be read: .+\.$/), at: expect.any(Number), length: expect.any(Number) });
  });

  it("is told as holding no molecules, by its name, where it holds none or is of a kind not drawn here", async () => {
    expect(await why("  \n")).toBe("No molecules found in the text. Supported formats: SMILES, MOL, RXN.");
    expect(await why("1\n\nC 0 0 0\n", { name: "a.xyz" })).toBe("No molecules found in a.xyz. Supported formats: SMILES, MOL, RXN.");
  });

  it("is never shown in part: a molfile cut short, one of several structures, one in 3D", async () => {
    const lines = PLACED_MOL.split("\n");
    expect(await why([...lines.slice(0, 6), "M  END", ""].join("\n"), { name: "a.mol" })).toMatch(/^a\.mol could not be read: /);
    expect(await why(`${PLACED_MOL}\n$$$$\n${PLACED_MOL}\n$$$$\n`, { name: "a.sdf" })).toBe("a.sdf holds more than one structure: only one is shown here.");
    lines[1] = "  Meno              3D";
    expect(await why(lines.join("\n"), { name: "a.mol" })).toBe("a.mol holds a molecule in 3D: only a flat drawing is shown here.");
  });

  it("is a reaction written as a SMILES too, which the app does not read either", async () => {
    expect(await why("CCO>>CC=O")).toMatch(/^This SMILES could not be read: /);
  });

  it("is an option there is none of", async () => {
    expect(await why("CCO", { style: "none" })).toBe('There is no drawing style "none". There are: meno, acs1996, rsc, wiley, nature, slides.');
    expect(await why("CCO", { zoom: 0 })).toBe("The zoom is not a number above 0.");
  });
});
