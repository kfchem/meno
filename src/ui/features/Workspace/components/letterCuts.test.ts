import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";
import { describe, expect, it, vi } from "vitest";
import { readKerning } from "../../../../lib/chem/kerning";
import { labelFont, letterPlaces, readGlyphs, registerCut, registerGlyphs } from "../../../../lib/chem/labelFonts";
import { ACS_LABEL_SET, placeLabel, type TextItem } from "../../../../lib/chem/layout2d";
import { cutsIn, cutsKnown, drawnLetters } from "./letterCuts";

vi.mock("troika-three-text", () => ({ configureTextBuilder: () => undefined, preloadFont: () => undefined }));

/** Meno's own typeface, its bold read. */
const file = (path: string) => {
  const b = readFileSync(new URL(path, import.meta.url));
  const bytes = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  return readGlyphs(parse(bytes), readKerning(bytes));
};
registerGlyphs("Page Sans", file("../../../../assets/fonts/IBMPlexSans-Regular.ttf"));
registerCut("Page Sans", { bold: true }, file("../../../../../src-tauri/resources/fonts/IBMPlexSans-Bold.ttf"));

const set = { ...ACS_LABEL_SET, fontFamily: "Page Sans", ownCuts: true };
const words = (...runs: NonNullable<TextItem["runs"]>): TextItem => ({ x: 0, y: 0, text: runs.map((r) => r.text).join(""), fontPx: 10, runs, anchorRun: 0 });

describe("the bold and italic letters drawn on the page", () => {
  it("ask for the files of what is set so, each once, a run's own typeface's its own - and for none where nothing is", () => {
    expect(cutsIn([words({ text: "plain" }), { x: 0, y: 0, text: "N", fontPx: 10 }], "Page Sans")).toEqual([]);
    const t = words({ text: "a", bold: true }, { text: "b", bold: true }, { text: "c", italic: true, family: "Other" });
    expect(cutsIn([t, t], "Page Sans")).toEqual([
      { family: "Page Sans", as: { bold: true, italic: false } },
      { family: "Other", as: { bold: false, italic: true } },
    ]);
  });

  it("wait for those files, but not for one there is none of", () => {
    const t = words({ text: "a" }, { text: "b", bold: true });
    expect(cutsKnown(t, "Page Sans", {})).toBe(false);
    expect(cutsKnown(t, "Page Sans", { "Page Sans|bold": null })).toBe(true);
    expect(cutsKnown(t, "Page Sans", { "Page Sans|bold": "bold.ttf" })).toBe(true);
    expect(cutsKnown(words({ text: "a" }), "Page Sans", {})).toBe(true);
  });

  it("are the typeface's own, neither leaned nor thickened; a letter it lacks thickened, at its place", () => {
    const text = "in \u6c34";
    const [run] = placeLabel(words({ text, bold: true }), 10, set);
    const drawn = drawnLetters(run, set, { "Page Sans|bold": "bold.ttf" });
    const at = letterPlaces(labelFont("Page Sans").cut({ bold: true }), text)[3] * run.size;
    expect(drawn).toEqual([
      { text: "in ", x: run.x, font: "bold.ttf", italic: false, bold: false },
      { text: labelFont("Page Sans").shown("\u6c34"), x: run.x + at, italic: false, bold: true },
    ]);
  });

  it("are the upright ones, leaned or thickened, where the typeface has none of its own; an upright run as it was", () => {
    const [plain, leaned] = placeLabel(words({ text: "a" }, { text: "b", italic: true }), 10, set);
    const urls = { "Page Sans|italic": null };
    expect(drawnLetters(plain, set, urls)).toEqual([{ text: "a", x: plain.x, italic: false, bold: false }]);
    expect(drawnLetters(leaned, set, urls, "other.ttf")).toEqual([{ text: "b", x: leaned.x, font: "other.ttf", italic: true, bold: false }]);
  });
});
