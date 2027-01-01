// Labels of a style set in Medium (docs/EDITOR-2D.md, *Label weight*): what an SVG, the pages of a PDF and another program's picture are told of them.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { emfRecords, layoutEmf } from "../../../lib/chem/emf";
import { createSVG, layoutMolecule } from "../../../lib/chem/layout2d";
import { layoutOptionsFor, SLIDES } from "../../../lib/chem/style";
import { registerEmbeddableFace } from "../../../lib/chem/svgFonts";

const opts = layoutOptionsFor(SLIDES, 1, { minLinePx: 0 });
const laid = layoutMolecule([{ id: 0, x: 0, y: 0, el: "N", weight: "bold" }, { id: 1, x: 40, y: 0, el: "O" }], [{ a1: 0, a2: 1, order: 1 }], opts, 1);
const face = (name: string) => new Uint8Array(readFileSync(new URL(`../../../../src-tauri/resources/fonts/IBMPlexSans-${name}.ttf`, import.meta.url)));

describe("labels set in a weight between regular and bold", () => {
  it("are so in an SVG, which carries the letters of that face, and one to stand out is bold", () => {
    registerEmbeddableFace("IBM Plex Sans", {}, face("Regular"));
    registerEmbeddableFace("IBM Plex Sans", { weight: 500 }, face("Medium"));
    registerEmbeddableFace("IBM Plex Sans", { bold: true }, face("Bold"));
    const svg = createSVG(laid, opts, true);
    expect((svg.match(/<text[^>]* font-weight="(500|bold)"/g) ?? []).map((t) => /font-weight="(\w+)"/.exec(t)![1]).sort()).toEqual(expect.arrayContaining(["500", "bold"]));
    expect((svg.match(/@font-face\{[^}]*font-weight:(\d+)/g) ?? []).map((r) => r.slice(-3)).sort()).toEqual(["500", "700"]);
  });
  it("go to another program by the family of that face, and one to stand out by the plain family and bold", () => {
    const { emf } = layoutEmf(laid, opts);
    const fonts = emfRecords(emf)!.filter((r) => r.type === 82).map(({ body }) => {
      const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
      let name = "";
      for (let i = 0; i < 32 && v.getUint16(32 + 2 * i, true); i++) name += String.fromCharCode(v.getUint16(32 + 2 * i, true));
      return [name, v.getInt32(20, true)];
    });
    expect(fonts).toEqual(expect.arrayContaining([["IBM Plex Sans Medm", 400], ["IBM Plex Sans", 700]]));
  });
});
