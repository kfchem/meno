/**
 * The chip of a structure's properties works the page, as a molecule's frames chip does: it is in no picture of it, nor is its room
 * (docs/WORKSPACE.md, *Properties under a structure*). A page is pictured each way it leaves Meno, without the chip and with it: the same.
 */
import { describe, expect, it } from "vitest";
import { layoutEmf } from "../../../lib/chem/emf";
import { styleOf } from "../../../lib/chem/style";
import "../../../testing/exportingThere";
import "../../../testing/slidesThere";
import { pictureOf } from "../../../web/workspace/picture";
import { createWorkspaceDocument } from "./document";
import { pictureDrawn, seenDrawingSvg, seenDrawingSvgs } from "./exportMade";
import { laidOut } from "./picture";
import { frameContents, slideExport } from "./presenting/printPage";
import { connectStoreToDocument, storeOf } from "./store";
import { propertiesReader } from "./utils/propertiesSaid";

const aromatic = { aromaticEnabled: false, aromaticRings: {} };

/** A page of one structure on a slide. */
function page() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  store.getState().addBondedPair({ x: -1, y: 0 }, { x: 1, y: 0 });
  store.getState().addSlide({ x: 0, y: 0, w: 32, h: 18 });
  return store;
}
type Page = ReturnType<typeof page>;
const styleNow = (p: Page) => styleOf(p.getState().docStyle);

/** Every way a page or a part of it becomes a picture. */
const WAYS: Record<string, (p: Page) => unknown> = {
  "an SVG, which a PNG and a PDF are made of": (p) => seenDrawingSvg(p.getState().model, aromatic, styleNow(p), true),
  "its size and edges, as Export says them": (p) => pictureDrawn(p.getState().model, aromatic, styleNow(p)),
  "a copied picture, as it is laid out": (p) => laidOut(p.getState().model, aromatic, styleNow(p)).layout,
  "a copy for Office": (p) => {
    const { layout, opts } = laidOut(p.getState().model, aromatic, styleNow(p));
    return layoutEmf(layout, opts);
  },
  "a slide's own Export": (p) => seenDrawingSvg(slideExport(p.getState(), p.getState().slides[0], styleNow(p))!.part, aromatic, styleNow(p), true),
  "a print, and the slides as a PDF": (p) => seenDrawingSvgs(frameContents(p.getState(), p.getState().slides[0], styleNow(p)).part!, { ...aromatic, notes: false }, styleNow(p)),
  "the picture an element in a web page shows and copies": (p) => pictureOf(p.getState().model, styleNow(p), 1).svg,
};

describe("the chip of a structure's properties is in no picture", () => {
  for (const [name, pictured] of Object.entries(WAYS))
    it(name, async () => {
      const p = page();
      const without = await pictured(p);
      p.getState().setPropertiesShown([p.getState().model.atoms[0].id], true);
      // (the page shows it, with what it says)
      const [chip] = propertiesReader()(p.getState().model);
      expect(chip.rows.length).toBeGreaterThan(3);
      expect(without).toBeTruthy();
      expect(await pictured(p)).toEqual(without);
    });
});
