// Each weight a label can be set in is drawn in the element with the face the app draws it with (ui/fonts/typefaceFiles).
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { DEFAULT_LABEL_FAMILY, weightsOf } from "../../lib/chem/labelFonts";
import { BUNDLED_CUTS, BUNDLED_TYPEFACES, cutName } from "../../ui/fonts/typefaceFiles";
import { faces } from "./faces";

/** A face by its file's name, whichever form of it is kept: "IBMPlexSans-Medium". */
const faceOf = (file: string) => file.replace(/^.*\/|\.\w+(\?.*)?$/g, "");

/** How heavy the letters of a TrueType file are, as it says itself (OpenType, OS/2 usWeightClass). */
function weightIn(name: string): number {
  const file = readFileSync(new URL(`../../../src-tauri/resources/fonts/${name}.ttf`, import.meta.url));
  for (let at = 12; at < 12 + 16 * file.readUInt16BE(4); at += 16) if (file.toString("latin1", at, at + 4) === "OS/2") return file.readUInt16BE(file.readUInt32BE(at + 8) + 4);
  throw new Error(`${name} does not say how heavy it is`);
}

const asked = weightsOf(DEFAULT_LABEL_FAMILY).flatMap((weight) => [false, true].map((italic) => ({ weight, italic })));

it("has the four weights, upright and italic, to hold", () => expect(asked.length).toBe(8));

it.each(asked)("draws $weight, italic: $italic, with the app's own face, and with that alone", ({ weight, italic }) => {
  const app = faceOf(BUNDLED_CUTS[cutName(DEFAULT_LABEL_FAMILY, { weight, italic })] ?? BUNDLED_TYPEFACES[DEFAULT_LABEL_FAMILY]);
  const here = faces().filter(([family, , as]) => {
    const [from, to = from] = as.weight!.split(" ").map(Number);
    return family === DEFAULT_LABEL_FAMILY && from <= weight && weight <= to && (as.style === "italic") === italic;
  });
  expect(here.map(([, file]) => faceOf(file.href))).toEqual([app]);
  expect(weightIn(app)).toBe(weight);
});

it("declares them in one place: what edits asks for those of the picture", () => {
  const editor = readFileSync(new URL("./editor.tsx", import.meta.url), "utf8");
  expect(editor).not.toMatch(/new FontFace\(/);
  expect(editor).toMatch(/facesDeclared\(\)/);
});
