// A line of text pasted: a molecule the dictionary has, by its name in full, is drawn as Quick Add's field draws it; what else is
// written for one stays words; and a text that is neither is said to be what it was (docs/EDITOR-2D.md, *Copy, cut and paste*).
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { writeClipboard } from "../../../../lib/clipboard";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { namedArriving } from "./namedArriving";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { saveTemplate } from "../utils/templates";
import { structureOnClipboard } from "./fromClipboard";
import { withoutStereoOpen, type Arrived } from "./openSaid";
import { identityOfStructure } from "./identityOf";
import { namesRead } from "./patternOff";
import "../../../../testing/cleaningThere";

// (no plugin at hand: a name is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const style = styleOf(DEFAULT_STYLE_CHOICE);

/** The names' reader there before the first paste, as it is in the app after its first: how long it takes to start on a slow machine is not what is tested. */
beforeAll(async () => void (await namesRead(["ethane"])));

/** What a paste of `text` is: how many atoms are drawn, "words", or what is said. */
async function pasted(text: string): Promise<string> {
  await writeClipboard([{ flavor: "text", text }]);
  return structureOnClipboard(style).then(
    (found) => (found ? `${found.atoms.length} atoms` : "words"),
    (e: Error) => e.message.replace(/:.*|by the name.*/s, "").trim(),
  );
}

const NO_NAME = "Meno has no compound";
const NOT_READ = "This SMILES could not be read";

afterEach(() => useAppSettings.getState().setTemplates([]));
afterEach(() => useAppSettings.getState().setAbbreviations([]));

describe("a line of text pasted", () => {
  it.each([
    // (a name the dictionary has)
    ["toluene", "7 atoms"],
    ["benzene", "6 atoms"],
    ["acetone", "4 atoms"],
    ["pyridine", "6 atoms"],
    ["1,4-dioxane", "6 atoms"],
    ["dioxane", "6 atoms"],
    ["n-hexane", "6 atoms"],
    ["Dess-Martin periodinane", "22 atoms"],
    ["hexanes", "6 atoms"],
    ["ethyl acetate", "6 atoms"],
    ["aspirin", "13 atoms"],
    [" toluene\n", "7 atoms"],
    // (what else is written for a reagent)
    ["THF", "words"],
    ["DMF", "words"],
    ["dmf", "words"],
    ["Et3N", "words"],
    ["K2CO3", "words"],
    ["PdCl2", "words"],
    ["TBAF", "words"],
    ["collidine", "words"],
    // (words)
    ["2 h", "words"],
    ["80 °C", "words"],
    ["THF, rt, 2 h", "words"],
    ["The mixture was stirred.", "words"],
    ["toluene, reflux", "words"],
    ["toluene and hexane", "words"],
    ["toluene\nhexane", "words"],
    // (names the dictionary has not)
    ["ryanodine", NO_NAME],
    ["benzaldehide", NO_NAME],
    // (a word of a scheme's conditions)
    ["overnight", "words"],
    // (a SMILES, and one with a slip in it)
    ["CCO", "3 atoms"],
    // (a compound chemists write so, which is a SMILES too)
    ["CO", "words"],
    ["NO", "words"],
    ["NBS", "words"],
    ["PCC", "words"],
    ["BOP-Cl", "words"],
    ["BrCN", "words"],
    ["ICl", "words"],
    // (not one: aminomethane, dimethylphosphine)
    ["CN", "2 atoms"],
    ["CPC", "3 atoms"],
    ["c1ccccc1", "6 atoms"],
    ["CCQ", NOT_READ],
    ["C1CC(C", NOT_READ],
    ["I->II", "words"],
  ])("%j is %s", async (text, is) => {
    expect(await pasted(text)).toBe(is);
  });

  it("that is a name is drawn as Quick Add's field draws it, and what it leaves open is still to be told", async () => {
    await writeClipboard([{ flavor: "text", text: "toluene" }]);
    const found = (await structureOnClipboard(style)) as Arrived;
    expect(await found.opens!()).toBeFalsy();
    const typed = await namedArriving("toluene", style);
    expect(withoutStereoOpen(found).atoms).toEqual(typed.atoms);
    expect(identityOfStructure(withoutStereoOpen(found)).text).toBe(identityOfStructure(typed).text);
  });

  it("that is a common compound's name and a template's of the chemist's own is their template, in any capitals; another compound's name is that compound", async () => {
    const theirs = { ...drawnFromSmiles("C1CCC1"), captions: [] };
    saveTemplate("Cholesterol", theirs);
    saveTemplate("Toluene", theirs);
    for (const text of ["cholesterol", "Cholesterol", "CHOLESTEROL"]) expect([text, await pasted(text)]).toEqual([text, "4 atoms"]);
    expect(await pasted("menthol")).toBe("11 atoms");
    // (a name the dictionary had before: its own first, as in the field)
    expect(await pasted("toluene")).toBe("7 atoms");
    await writeClipboard([{ flavor: "text", text: "cholesterol" }]);
    const found = (await structureOnClipboard(style))!;
    expect(found.atoms.map((a) => [a.x, a.y])).toEqual(theirs.atoms.map((a) => [a.x, a.y]));
  });

  it("that is an abbreviation of the chemist's own is no common compound", async () => {
    useAppSettings.getState().setAbbreviations([{ label: "Menthol", smiles: "*OC1CC(C)CCC1C(C)C", name: "menthyloxy" }]);
    for (const text of ["menthol", "Menthol"]) expect([text, await pasted(text)]).toEqual([text, NO_NAME]);
    expect(await pasted("camphor")).toBe("11 atoms");
  });
});
