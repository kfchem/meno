import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "./document";
import { pdfBounds, POINT, topSheet } from "../../../lib/pdf/layout";
import { pdfsInRow, textsInRow } from "./document";
import { connectStoreToDocument, createEditorStore } from "./store";
import { createWorkspaceDocument } from "./document";
import { drawnSheetBox } from "./utils/textSheets";
import { readWorkspace, workspaceText } from "./utils/workspace";
import { bondPtOf, pointOfStyle, restyled, restyledDocument, stillPoint } from "./restyle";
import { zoomedAbout } from "./utils/viewRoom";

const ACS = { preset: "acs1996", changes: {} };
const RSC = { preset: "rsc", changes: {} };

/** A page with one of everything a change of style converts. */
function page(): WorkspaceDocument {
  const L = NOMINAL_BOND_LENGTH;
  return {
    ...emptyWorkspaceDocument(),
    style: ACS,
    model: {
      atoms: [
        // (ethane at 10, 0; a lone atom at -20, 5; a stack of two records at 40, 40)
        { id: 1, el: "C", x: 10 - L / 2, y: 0 },
        { id: 2, el: "C", x: 10 + L / 2, y: 0 },
        { id: 3, el: "O", x: -20, y: 5 },
        { id: 4, el: "C", x: 39, y: 40, stack: { id: 1, record: 1 } },
        { id: 5, el: "N", x: 41, y: 40, stack: { id: 1, record: 1 } },
        { id: 6, el: "C", x: 38, y: 41, stack: { id: 1, record: 2 } },
        { id: 7, el: "S", x: 42, y: 41, stack: { id: 1, record: 2 } },
      ],
      bonds: [
        { id: 1, a: 1, b: 2, order: 1 },
        { id: 2, a: 4, b: 5, order: 1 },
        { id: 3, a: 6, b: 7, order: 1 },
      ],
    } as WorkspaceDocument["model"],
    arrows: [{ id: 1, x: 30, y: 10, angle: 0.3, length: 12, corners: [{ along: 0.5, across: 2 }] }],
    pluses: [{ id: 1, x: 20, y: -3 }],
    captions: [{ id: 1, x: 5, y: 8, text: "heat", width: 24, size: 12 }],
    texts: [{ id: 1, name: "run.log", text: "", at: { x: -40, y: -40 }, point: POINT }],
    pdfs: [{ id: 1, name: "a.pdf", sha256: "a".repeat(64), pages: [[612, 792]], x: 60, y: 0, page: 0, placed: [{ page: 0, x: 70, y: 5 }], point: POINT }],
    pictures: [{ id: 1, name: "p.png", sha256: "b".repeat(64), media: "image/png", px: [64, 48], x: -10, y: 30, w: 16, h: 12, turn: 0.2 }],
    slides: [{ id: 1, x: 0, y: 0, w: 160, h: 90 }],
    shapes: [{ id: 1, kind: "rect", x0: -5, y0: -5, x1: 5, y1: 5, radius: 4, width: 2 }],
    inks: [{ id: 1, pen: "pen", width: 1, strokes: [{ points: [1, 2, 0.4, 3, 4, 0.6] }] }],
    steps: [{ id: 1, kind: "tightbind-opt", x: 100, y: 0 } as unknown as NonNullable<WorkspaceDocument["steps"]>[number]],
    // (a set round the ethane, with room about it)
    sets: [{ id: 2, x0: 5, y0: -4, x1: 15, y1: 4 }],
  } as WorkspaceDocument;
}

/** Every number in `a` within 1e-9 of `b`'s, the rest equal. */
function near(a: unknown, b: unknown): void {
  if (typeof a === "number" && typeof b === "number") {
    expect(Math.abs(a - b)).toBeLessThan(1e-9);
    return;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
    for (const key of Object.keys(a)) near((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]);
    return;
  }
  expect(a).toEqual(b);
}

describe("a change of drawing style", () => {
  const k = bondPtOf(ACS) / bondPtOf(RSC);

  it("leaves a page with a scheme on it as it stands in units, so that all of it prints by one ratio: what is held in points by that ratio, a print frame as its paper", () => {
    const was = { ...page(), slides: [...page().slides!, { id: 2, x: 10, y: 20, w: 100, h: 140, paper: { size: "a4" } }] } as WorkspaceDocument;
    const k = 0.75;
    const now = restyled(was, k);
    // (everything but the print frame and the rectangle's corners: the very same)
    const { slides, shapes, ...rest } = now;
    const { slides: wasSlides, shapes: wasShapes, ...wasRest } = was;
    expect(rest).toEqual(wasRest);
    expect(slides![0]).toBe(wasSlides![0]);
    // (its paper as large in print - k times as many units - under the same middle of its top edge)
    expect(slides![1]).toEqual({ ...wasSlides![1], x: 10, y: 20 + 70 - 52.5, w: 75, h: 105 });
    // (its corners as round as it is large; its line as wide in print as was chosen)
    expect(shapes![0]).toEqual({ ...wasShapes![0], radius: 4 / k });
  });

  it("keeps the printed size and place of a page with nothing drawn on it: PDFs, pictures, texts, slides, handwriting, a conversation's frame", () => {
    const { pdfs, pictures, texts, slides, inks } = page();
    const was = { ...emptyWorkspaceDocument(), style: ACS, pdfs, pictures, texts, slides, inks, conversations: [{ id: 1, x0: 0, y0: 0, x1: 10, y1: 20, rights: "see", said: [], sent: [] }] } as unknown as WorkspaceDocument;
    const k = 0.8;
    const now = restyled(was, k);
    expect(now.pdfs![0]).toMatchObject({ x: 60 * k, y: 0, point: POINT * k, placed: [{ page: 0, x: 70 * k, y: 5 * k }] });
    expect(now.pictures![0]).toMatchObject({ x: -10 * k, y: 30 * k, w: 16 * k, h: 12 * k, turn: 0.2 });
    expect(now.texts![0]).toMatchObject({ at: { x: -40 * k, y: -40 * k }, point: POINT * k });
    expect(now.slides![0]).toMatchObject({ x: 0, y: 0, w: 160 * k, h: 90 * k });
    expect(now.inks![0].strokes[0].points).toEqual([1 * k, 2 * k, 0.4, 3 * k, 4 * k, 0.6]);
    expect(now.conversations![0]).toMatchObject({ x0: 0, y0: 0, x1: 10 * k, y1: 20 * k });
    near(restyled(now, 1 / k), was);
  });

  it("holds the middle of the view still where a scheme is on the page, and all of it where nothing is drawn; back again on going back", () => {
    const view = { x: 12, y: -7, zoom: 9 };
    const onScreen = (v: typeof view, p: { x: number; y: number }) => ({ x: (p.x - v.x) * v.zoom, y: (p.y - v.y) * v.zoom });
    const drawn = zoomedAbout(view, k, stillPoint(page(), view));
    expect(drawn).toEqual({ x: 12, y: -7, zoom: 9 / k });
    // (a slide's middle, 12 to the left of it: further from it by the ratio)
    expect(onScreen(drawn, { x: 0, y: -7 }).x).toBeCloseTo(onScreen(view, { x: 0, y: -7 }).x / k, 9);
    near(zoomedAbout(drawn, 1 / k, stillPoint(page(), drawn)), view);
    // (pictures alone: each where it was on the screen, as large)
    const { pictures } = page();
    const seen = zoomedAbout(view, k, stillPoint({ pictures }, view));
    near(onScreen(seen, restyled({ pictures }, k).pictures![0]), onScreen(view, pictures![0]));
  });

  it("goes back as it was, changed back", () => {
    const was = page();
    near(restyled(restyled(was, k), 1 / k), was);
  });

  it("leaves the page as it is where the bond prints as long", () => {
    const was = page();
    expect(restyled(was, 1)).toBe(was);
    expect(restyledDocument(was, { preset: "acs1996", changes: { lineWidthPt: 1 } as never }).model).toBe(was.model);
  });

  it("is one document: the style set, the page converted by the old bond over the new", () => {
    const was = page();
    const now = restyledDocument(was, RSC);
    expect(now.style).toEqual(RSC);
    expect(now.captions![0].size).toBeCloseTo(12 / k, 9);
    // (a document with no style yet is given one, its page as it was)
    // (none can be had now - the style is always set - but a document read some other way is kept whole)
    const bare = { ...was, style: undefined } as unknown as typeof was;
    expect(restyledDocument(bare, RSC).captions).toBe(was.captions);
  });

  it("lays a PDF put on the page at the workspace's point, and one kept from before at ACS 1996's", () => {
    const [p] = pdfsInRow([{ name: "a.pdf", sha256: "c".repeat(64), pages: [[612, 792]] }], { x: 0, y: 0 }, pointOfStyle(RSC));
    expect(p.point).toBeCloseTo(NOMINAL_BOND_LENGTH / bondPtOf(RSC), 12);
    expect(topSheet(p).w).toBeCloseTo((612 * NOMINAL_BOND_LENGTH) / bondPtOf(RSC), 9);
    const [q] = pdfsInRow([{ name: "a.pdf", sha256: "c".repeat(64), pages: [[612, 792]] }], { x: 0, y: 0 });
    expect(q.point).toBeUndefined();
    expect(topSheet(q).w).toBeCloseTo(612 * POINT, 12);
    // (an icon at any point is the same share of its pages: its room scales with them)
    const icon = pdfBounds({ ...p, x: 0, y: 0 });
    const iconAcs = pdfBounds({ ...q, x: 0, y: 0 });
    expect(icon.x1 - icon.x0).toBeCloseTo(((iconAcs.x1 - iconAcs.x0) * bondPtOf(ACS)) / bondPtOf(RSC), 9);
  });

  it("lays a text's sheet at the workspace's point, and keeps it printed as large through a change", () => {
    const [t] = textsInRow([{ name: "run.log", text: "SCF Done\nE = -1.0" }], { x: 0, y: 0 }, {}, pointOfStyle(RSC));
    expect(t.point).toBeCloseTo(NOMINAL_BOND_LENGTH / bondPtOf(RSC), 12);
    const sheet = { ...t, icon: undefined };
    const was = drawnSheetBox(sheet)!;
    const now = drawnSheetBox(restyled({ texts: [{ id: 1, ...sheet }] }, 1 / k).texts![0])!;
    // (in ACS 1996's style again, as wide in pt as in RSC's)
    const pt = (units: number, style: typeof ACS) => (units * bondPtOf(style)) / NOMINAL_BOND_LENGTH;
    expect(pt(now.x1 - now.x0, ACS)).toBeCloseTo(pt(was.x1 - was.x0, RSC), 9);
  });

  it("keeps the point a PDF and a text were laid at in the workspace's file", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    doc.edit("page", (d) => ({
      ...d,
      pdfs: [{ id: 1, name: "a.pdf", sha256: "a".repeat(64), pages: [[612, 792]], x: 0, y: 0, page: 0, point: 0.2 }],
      texts: [{ id: 1, name: "run.log", text: "x", at: { x: 1, y: 2 }, point: 0.3 }],
    }));
    const ws = readWorkspace(workspaceText(store.getState(), new Set(), ["c".repeat(64)]))!;
    expect(ws.pdfs[0].point).toBe(0.2);
    expect(ws.texts[0].point).toBe(0.3);
  });

  it("keeps a text's point through a save and an open, and an opened file is a page of its own", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    doc.edit("page", (d) => ({ ...d, style: RSC }));
    store.getState().addTexts([{ name: "run.log", text: "E = -1.0" }], { x: 0, y: 0 });
    const laid = doc.getState().texts![0].point;
    expect(laid).toBeCloseTo(pointOfStyle(RSC), 12);
    const ws = readWorkspace(workspaceText(store.getState(), new Set(), ["c".repeat(64)]))!;
    const again = createWorkspaceDocument();
    const reopened = createEditorStore(again);
    connectStoreToDocument(reopened, again);
    const before = reopened.getState().pageId;
    reopened.getState().openWorkspace({ ...ws, texts: ws.texts.map((t) => ({ ...t, text: "E = -1.0" })) });
    expect(again.getState().texts![0].point).toBe(laid);
    expect(again.getState().style).toEqual(RSC);
    const first = reopened.getState().pageId;
    expect(first).not.toBe(before);
    reopened.getState().openWorkspace({ ...ws, texts: [] });
    expect(reopened.getState().pageId).not.toBe(first);
  });

  it("changes words' sizes by the ratio of the bonds: one given by hand, and one given none from the labels' it was at", () => {
    const meno = { preset: "meno", changes: {} };
    const was = { ...page(), style: meno, captions: [{ id: 1, x: 5, y: 8, text: "heat" }, { id: 2, x: 0, y: 0, text: "Title", size: 14 }] } as WorkspaceDocument;
    // (Meno's bonds are 14.4 pt and its labels 10, Nature's 10.8 and 6: three quarters)
    const now = restyledDocument(was, { preset: "nature", changes: {} });
    expect(now.captions![0].size).toBeCloseTo(7.5, 6);
    expect(now.captions![1].size).toBeCloseTo(10.5, 6);
    // (and changed back, given none again: no size of their own left behind)
    const back = restyledDocument(now, meno);
    expect(back.captions![0].size).toBeUndefined();
    expect(back.captions![1].size).toBeCloseTo(14, 9);
    // (a style whose bonds and labels are as large leaves them following the labels)
    expect(restyledDocument(was, ACS).captions![0].size).toBeUndefined();
    // (one by hand that comes to the new labels' size is as large again on going back)
    const eight = restyledDocument({ ...was, captions: [{ id: 1, x: 0, y: 0, text: "a", size: 8 }] } as WorkspaceDocument, { preset: "nature", changes: {} });
    expect(eight.captions![0].size).toBeUndefined();
    expect(restyledDocument(eight, meno).captions![0].size).toBeCloseTo(8, 6);
  });

  it("keeps in the workspace's file a size the ratio made smaller than any that is given by hand", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    // (4 pt, the least that is typed, in ACS 1996: 3 pt in Nature)
    doc.edit("page", (d) => ({ ...d, style: ACS, captions: [{ id: 1, x: 0, y: 0, text: "a", size: 4 }] }));
    store.getState().setDocumentStyle({ preset: "nature", changes: {} });
    const again = createWorkspaceDocument();
    const reopened = createEditorStore(again);
    connectStoreToDocument(reopened, again);
    reopened.getState().openWorkspace({ ...readWorkspace(workspaceText(store.getState()))!, texts: [] });
    expect(reopened.getState().captions[0].size).toBeCloseTo(3, 6);
  });

  it("keeps a copy's pictures printed as large about its middle, copied alone; with a "+" of the scheme, they go with it", () => {
    const about = { x: 100, y: 50 };
    const pictures = [{ ...page().pictures![0], x: 110, y: 50 }];
    expect(restyled({ pictures }, 2, about).pictures![0]).toMatchObject({ x: 120, y: 50, w: 32, h: 24 });
    expect(restyled({ pictures, pluses: [{ id: 1, x: 0, y: 0 }] }, 2, about).pictures).toBe(pictures);
  });
});

describe("a style chosen that the workspace has", () => {
  it("is no change: the document as it was, and no step to undo", () => {
    const doc = { ...page(), style: { preset: "rsc", changes: {} } } as WorkspaceDocument;
    expect(restyledDocument(doc, { preset: "rsc", changes: {} })).toBe(doc);
    expect(restyledDocument(doc, doc.style)).toBe(doc);
    // (another, or the same preset changed: a change)
    expect(restyledDocument(doc, { preset: "acs1996", changes: {} })).not.toBe(doc);
    expect(restyledDocument(doc, { preset: "rsc", changes: { bondLengthPt: 20 } })).not.toBe(doc);
  });
});
