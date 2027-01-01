// What the app draws of a structure given as text, by the app's own way in - a SMILES put on the page, a file opened - and exported
// as SVG: the one drawing every other way of showing it is held to (src/web/workspace/renderStructure.test.ts).
import { describe, expect, it } from "vitest";
import sampleRxn from "../../../samples/diels-alder.rxn?raw";
import { MENO } from "../../../lib/chem/style";
import { measured } from "../../../testing/timeouts";
import { smilesDrawing } from "./chem/fromSmiles";
import { drawingSvg } from "./fileActions";
import { emptyWorkspaceDocument, replaceModel, withImportedScheme } from "./document";
import { editorModelOf, openedPlace, processFileContent } from "./utils/io";
import { importedScheme } from "./utils/freePlace";
import { style3dOf } from "./style3dOf";
import { PICTURED, PLACED_MOL, PLACED_MOL_PRINT, printOf, SAMPLE_RXN_PRINT } from "./testdata/picturedStructures";

const page = emptyWorkspaceDocument();

/** A file's text opened on an empty page (hooks/useStructureEvents), and its picture. */
async function opened(name: string, text: string): Promise<string> {
  const result = await processFileContent(name, text);
  const { dx, dy } = openedPlace(true, [], result);
  const model = editorModelOf({ atoms: result.model.atoms.map((a) => ({ ...a, x: a.x + dx, y: a.y + dy })), bonds: result.model.bonds });
  const now = withImportedScheme(replaceModel(page, model), importedScheme(result, dx, dy, style3dOf({})));
  return drawingSvg({ ...now.model, arrows: now.arrows, pluses: now.pluses, relations: now.relations }, page, MENO);
}

describe("the app's picture of a structure given as text", () => {
  it.each(PICTURED)("$name", async ({ smiles, print }) => {
    expect(printOf(drawingSvg(await smilesDrawing(smiles, MENO), page, MENO))).toBe(print);
  }, measured(2_000));

  it("a molfile, as it is placed", async () => {
    expect(printOf(await opened("a.mol", PLACED_MOL))).toBe(PLACED_MOL_PRINT);
  });

  it("a reaction's file, with its arrow and its plus", async () => {
    expect(printOf(await opened("a.rxn", sampleRxn))).toBe(SAMPLE_RXN_PRINT);
  });

  it("takes no reaction written as a SMILES", async () => {
    await expect(smilesDrawing("CCO>>CC=O", MENO)).rejects.toThrow("This SMILES could not be read");
  });
});
