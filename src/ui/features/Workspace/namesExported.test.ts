/** What goes out of a page has no name that is empty, or not that of its structure (docs/EDITOR-2D.md, *Text*): each writer's is, byte for byte, what it is of the page without one. */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { unzip } from "../../../lib/binary/zip";
import { layoutEmf } from "../../../lib/chem/emf";
import { ACS_1996 } from "../../../lib/chem/style";
import { registerEmbeddableFace } from "../../../lib/chem/svgFonts";
import "../../../testing/exportingThere";
import { drawingLayout, drawingSvg } from "./fileActions";
import { seenDrawingSvg } from "./exportMade";
import { flatSvg } from "./flatLayout";
import { pictureItems } from "./picture";
import { printPage, type PageDeps } from "./presenting/printPage";
import type { Atom, Bond, Caption, Drawn } from "./store/types";
import { keyOf } from "./utils/nameFollows";

beforeAll(() => registerEmbeddableFace("IBM Plex Sans", {}, new Uint8Array(readFileSync(new URL("../../../../src-tauri/resources/fonts/IBMPlexSans-Regular.ttf", import.meta.url)))));
const look = { aromaticEnabled: false, aromaticRings: {} };
const atoms: Atom[] = [1, 2, 3].map((id) => ({ id, x: id, y: id % 2 ? 0 : 0.5, el: "C", r: 0 }));
const bonds: Bond[] = [1, 2].map((id) => ({ id, a: id, b: id + 1, order: 1, stereo: "none" }));
const page = (c?: Partial<Caption>): Drawn => ({ atoms, bonds, ...(c ? { captions: [{ id: 1, x: 2, y: -1, text: "propane", of: { atom: 1 }, ...c }] } : {}) });
const key = keyOf({ atoms, bonds }, 1);

const frame = { x: 2, y: 0, w: 8, h: 6 };
const deps = { drawing: async (part: Drawn) => [{ level: 0, svg: drawingSvg(part, look, ACS_1996) }], hold: () => "", allowed: async () => "full" } as unknown as PageDeps;
/** The drawing Office is given, without the record of the page Meno reads back from it: that keeps the name, which follows again where it is put. */
const officeDrawing = (items: readonly { flavor: string; bytes?: Uint8Array }[]) => {
  const zip = items.find((i) => i.flavor === "gvml")!.bytes!;
  return [...unzip(zip)!].filter(([name]) => name.endsWith(".xml")).map(([name, data]) => [name, new TextDecoder().decode(data).replace(/meno[^"<]*/gi, "")]);
};
const WRITERS: [string, (part: Drawn) => unknown][] = [
  ["a picture's layout", (p) => drawingLayout(p, look, ACS_1996).layout],
  ["SVG", (p) => drawingSvg(p, look, ACS_1996)],
  ["SVG in a file", (p) => seenDrawingSvg(p, look, ACS_1996)],
  // (without the record of the page in a comment of it, which keeps the name as the Office drawing's does)
  ["EMF", (p) => (({ layout, opts }) => [...layoutEmf(layout, opts).emf])(drawingLayout(p, look, ACS_1996))],
  ["what is copied for Office", async (p) => officeDrawing(await pictureItems(p, look, ACS_1996))],
  ["a page to print", async (p) => (await printPage({ part: p, pictures: [], pdfs: [] }, frame, deps)).svg],
];

describe.each(WRITERS)("%s", (_, write) => {
  it("has the name of its structure, and none that is empty or behind", async () => {
    const without = JSON.stringify(await write(page()));
    expect(JSON.stringify(await write(page({ name: { of: key } })))).not.toBe(without);
    expect(JSON.stringify(await write(page({ name: { of: "another" } })))).toBe(without);
    expect(JSON.stringify(await write(page({ name: { of: key }, text: "" })))).toBe(without);
  });
});

it("a name that is empty takes no room in a file's picture in a web page", () => {
  expect(flatSvg(page({ name: { of: key }, text: "" }), look, ACS_1996)).toBe(flatSvg(page(), look, ACS_1996));
});

// (`embed` is the record of the page)
it("words in no other form of a copy say a name that is behind", async () => {
  const items = await pictureItems(page({ name: { of: "another" } }), look, ACS_1996);
  expect(items.filter((i) => i.flavor !== "embed" && i.text?.includes("propane")).map((i) => i.flavor)).toEqual([]);
});
