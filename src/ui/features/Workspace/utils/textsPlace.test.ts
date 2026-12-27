import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { styleOf } from "../../../../lib/chem/style";
import { cardRect } from "../pageGl/conversationCard";
import { freePlace, pageBoxes } from "./freePlace";
import { sheetRoom } from "./textSheets";
import { textsPlace } from "./textsPlace";

// A text opened or dropped lies over nothing that is on the page (docs/PDF.md, *Texts' sheets on the page*).

/** A page with a set in its middle, two structures drawn in it, and `more`. */
function page(more: (st: ReturnType<ReturnType<typeof createEditorStore>["getState"]>) => void = () => undefined) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().addBondedPair({ x: -3, y: 0 }, { x: -1.7, y: 0.75 });
  st().addBondedPair({ x: 2, y: 0 }, { x: 3.3, y: 0.75 });
  st().addSet({ x0: -5, y0: -3, x1: 5, y1: 3 });
  more(st());
  return st;
}
const NOTES = [{ name: "notes.txt", text: "Checked by hand\nTwo of them kept" }];
/** The room `texts` take once they are put on the page, and what of what was there before they lie over. */
function put(st: ReturnType<typeof page>, at: { x: number; y: number }, opened: boolean, texts = NOTES) {
  const before = pageBoxes(st(), styleOf(st().docStyle));
  const had = new Set(st().texts.map((t) => t.id));
  // (each its own: one the page has already is not put down again)
  const own = texts.map((t) => ({ ...t, text: `${t.text}\n${had.size}` }));
  st().addTexts(own, textsPlace(st(), own, at, opened));
  const rooms = st().texts.filter((t) => !had.has(t.id)).map((t) => sheetRoom(t)!);
  expect(rooms).toHaveLength(texts.length);
  return { rooms, over: before.filter((b) => rooms.some((r) => b.x0 < r.x1 && r.x0 < b.x1 && b.y0 < r.y1 && r.y0 < b.y1)) };
}
const middle = (r: { x0: number; x1: number }) => (r.x0 + r.x1) / 2;

describe("where a text goes on the page", () => {
  it.each([["opened", true], ["dropped", false]])("%s where a set stands, it lies clear of the set and all in it, near it", (_what, opened) => {
    const st = page();
    const { rooms, over } = put(st, { x: 0, y: 0 }, opened);
    expect(over).toEqual([]);
    expect(Math.hypot(middle(rooms[0]), (rooms[0].y0 + rooms[0].y1) / 2)).toBeLessThan(12);
    // (and a second one clear of the first, several clear of all together)
    expect(put(st, { x: 0, y: 0 }, opened).over).toEqual([]);
    expect(put(st, { x: 0, y: 0 }, opened, [...NOTES, { name: "b.txt", text: "b" }, { name: "c.txt", text: "c" }]).over).toEqual([]);
  });

  it("dropped where there is nothing, it lies exactly there, however near the rest - and in a conversation's frame, or on a slide, it was dropped in", () => {
    const st = page((s) => s.addSlide({ x: 40, y: 0, w: 30, h: 20 }));
    for (const x of [40, 80]) expect(middle(put(st, { x, y: 0 }, false).rooms[0])).toBeCloseTo(x, 6);
    // (opened, a slide is one of the things there)
    const other = page((s) => s.addSlide({ x: 40, y: 0, w: 30, h: 20 }));
    expect(put(other, { x: 40, y: 0 }, true).over).toEqual([]);
    const framed = { ...page()(), conversations: [{ id: 9, x0: 70, y0: -30, x1: 130, y1: 30 }] } as never;
    expect(textsPlace(framed, NOTES, { x: 100, y: 0 }, false)).toEqual({ x: 100, y: 0 });
    // (never into one it was dropped beside)
    const beside = textsPlace(framed, NOTES, { x: 69.9, y: 0 }, false);
    expect(beside.x).not.toBe(69.9);
  });

  it("dropped in a conversation's frame, it lies whole in it and off its card, or where that leaves no room, whole outside", () => {
    const st = page();
    st().addTexts(NOTES, { x: 0, y: 40 });
    const own = sheetRoom(st().texts[0])!;
    /** Its room, dropped in the middle of a frame reaching `half` each way, and whether it lies in the frame, over it at all, over its card. */
    const dropped = (half: number) => {
      const c = { id: 9, x0: 100 - half, y0: -half, x1: 100 + half, y1: half };
      const at = textsPlace({ ...page()(), conversations: [c] } as never, NOTES, { x: 100, y: 0 }, false);
      const r = { x0: at.x + own.x0, x1: at.x + own.x1, y0: at.y + own.y0 - 40, y1: at.y + own.y1 - 40 };
      const card = cardRect(c as never)!;
      const meets = (b: typeof r) => b.x0 < r.x1 && r.x0 < b.x1 && b.y0 < r.y1 && r.y0 < b.y1;
      return { moved: at.x !== 100 || at.y !== 0, whole: r.x0 >= c.x0 && r.x1 <= c.x1 && r.y0 >= c.y0 && r.y1 <= c.y1, meets: meets(c), card: meets(card) };
    };
    expect(dropped(30)).toEqual({ moved: false, whole: true, meets: true, card: false });
    expect(dropped(20)).toEqual({ moved: true, whole: true, meets: true, card: false });
    expect(dropped(10)).toEqual({ moved: true, whole: false, meets: false, card: false });
  });

  it("is about the point the page's own search gives, nothing of the page moving it on twice", () => {
    // (a text about the page's origin, where the room of the next is measured)
    const near = page((s) => s.addBondedPair({ x: 60, y: 0 }, { x: 61.3, y: 0.75 }));
    near().addTexts([{ name: "a.txt", text: "a" }], { x: 0, y: 0 });
    expect(put(near, { x: 60, y: 0 }, true).over).toEqual([]);
    const st = page();
    const at = textsPlace(st(), NOTES, { x: 0, y: 0 }, true);
    st().addTexts(NOTES, at);
    const r = sheetRoom(st().texts[0])!;
    expect(middle(r)).toBeCloseTo(at.x, 6);
    expect(freePlace([], r, at, 1)).toEqual(at);
  });
});
