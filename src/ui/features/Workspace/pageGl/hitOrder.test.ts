import { describe, expect, it } from "vitest";
import { acsWorldOptions } from "../../../../lib/chem/acs";
import { drawingUnder } from "../components/drawingUnder";
import { NOTES_HIT_PX } from "../utils/molecule3d";
import { NAME_DOWN, TAB_INSET } from "../workflow/look";
import { frameTabParts, type FrameTab } from "./frameParts";
import { PageRegions, type Beneath } from "./PageHits";

// A set's frame, its tab's band along its top (2 * NAME_DOWN high) - and a member in it whose top atom lies in the band, under the
// tab's words, with the selection's turn handle on the frame's top edge, as a member's handle lies (0.75 of a bond over its top).
const box = { x0: 0, y0: -8, x1: 12, y1: 0 };
const band = 2 * NAME_DOWN;
const set: FrameTab = { key: "set:1", box, tone: "rest", tab: { icon: "copies", name: "Input", status: "1 structure" }, nameOnly: true, edges: true };
const top = { id: 1, x: TAB_INSET + 0.4, y: -band + 0.2 };
const atoms = [top, { id: 2, x: top.x + 1.56, y: top.y - 0.15 }];
const bonds = [{ a: 1, b: 2 }];
const handle = { x: 4, y: 0, reach: 12 / 20 };
const zoom = 20;

/** The page's regions with the frame's laid as FrameTabs lays them - giving way to the drawing - and, where given, where the drawing takes a press. */
function regions(beneath?: Beneath): PageRegions {
  const all = new PageRegions();
  all.add({ regions: frameTabParts([set]).regions, on: {}, yields: true });
  if (beneath) all.under({ current: beneath });
  return all;
}

const page = regions((x, y) => drawingUnder(atoms, bonds, handle, { x, y }));
/** Which part takes a press at (x, y): the frame's (its key and part) or the drawing's - the canvas, `null`. */
const takes = (all: PageRegions, x: number, y: number) => {
  const hit = all.at(x, y, zoom);
  return hit ? `${hit.key} ${hit.part}` : null;
};

describe("which takes a press where a member lies over its set's tab or edge", () => {
  it("the selection's turn handle, lying on the frame's top edge, before the frame's tab and edge", () => {
    expect(takes(regions(), handle.x, handle.y)).toMatch(/^set:1 /);
    expect(takes(page, handle.x, handle.y)).toBeNull();
    expect(takes(page, handle.x + 0.3, handle.y - 0.2)).toBeNull();
  });

  it("an atom or a bond lying under the tab's words before the tab: a press and a double-click are the drawing's", () => {
    expect(takes(regions(), top.x, top.y)).toBe("set:1 tab");
    expect(takes(page, top.x, top.y)).toBeNull();
    // (on the bond, in the band, between its atoms' reach)
    const onBond = { x: top.x + 0.4 * 1.56, y: top.y - 0.4 * 0.15 };
    expect(onBond.y).toBeGreaterThan(-band);
    expect(drawingUnder(atoms, [], null, onBond)).toBe(false);
    expect(takes(page, onBond.x, onBond.y)).toBeNull();
  });

  it("a quadruple bond over the outermost of its four lines, where a triple bond takes none", () => {
    const pair = [{ id: 1, x: 0, y: 0 }, { id: 2, x: 4, y: 0 }];
    const outermost = { x: 2, y: 1.5 * acsWorldOptions([], []).tripleOffsetPx };
    const on = (b: { order: number; quadruple?: boolean }, p = outermost) => drawingUnder(pair, [{ a: 1, b: 2, ...b }], null, p);
    expect([on({ order: 3, quadruple: true }), on({ order: 3 }), on({ order: 1, quadruple: true })]).toEqual([true, false, false]);
    expect(on({ order: 3, quadruple: true }, { x: 2, y: 1.2 * outermost.y })).toBe(false);
  });

  it("the tab still takes a press - and drags the set - wherever nothing of a member lies on it", () => {
    expect(takes(page, 9, -band / 2)).toBe("set:1 tab");
    expect(takes(page, top.x, -0.1)).toBe("set:1 tab");
    expect(drawingUnder(atoms, bonds, handle, { x: 9, y: -band / 2 })).toBe(false);
    // (an edge away from the member is the frame's, to size it)
    expect(takes(page, box.x1, -4)).toMatch(/^set:1 edge:/);
  });
});

describe("which takes the pointer where a notice's mark lies by its set's port and edge", () => {
  // (a structure's mark beside its top right corner, near the set's right edge and its port there: the mark's round, 16 page pixels
  //  about its middle (utils/molecule3d `NOTES_HIT_PX`), laid as it is - read where it stands as the pointer asks, as it rides with a molecule)
  const mark = { x: box.x1 - 0.3, y: -3 };
  const port = { x: box.x1, y: -3.2 };
  const at = { ...mark };
  function laid(): PageRegions {
    const all = regions();
    all.add({ regions: [{ key: "port", part: "give", circle: { x: port.x, y: port.y, diameterPx: 14 }, z: 5 }], on: {} });
    all.add({ regions: () => [{ key: "notes", part: "notes", circle: { x: at.x, y: at.y, diameterPx: 0, size: { leastScreenPx: 0, onPagePx: 2 * NOTES_HIT_PX } }, z: 2 }], on: {}, yields: true });
    return all;
  }

  it("the port first, where the two meet: the set's own port is pressed, never the mark", () => {
    expect(takes(laid(), port.x, port.y)).toBe("port give");
    expect(takes(laid(), port.x - 0.2, port.y + 0.1)).toBe("port give");
  });

  it("the mark before the frame's edge under it, and where nothing else lies", () => {
    expect(takes(laid(), mark.x, mark.y)).toBe("notes notes");
    // (on the edge, within the mark's round, away from the port)
    expect(takes(laid(), box.x1, mark.y + 0.3)).toBe("notes notes");
    expect(takes(regions(), box.x1, mark.y + 0.3)).toMatch(/^set:1 edge:/);
  });

  it("where the mark stands as the pointer asks: moved since it was laid, it is taken there, not where it was", () => {
    const all = laid();
    at.x = mark.x - 3;
    expect(takes(all, mark.x - 3, mark.y)).toBe("notes notes");
    expect(takes(all, mark.x, mark.y)).not.toBe("notes notes");
    at.x = mark.x;
  });
});
