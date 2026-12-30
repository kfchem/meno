import { describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { NOMINAL_BOND_LENGTH as B } from "../../../../lib/chem/acs";
import { MENO } from "../../../../lib/chem/style";
import { arrowFrom } from "../components/arrowFrom";
import { inScope } from "../conversation/scope";
import { exitsOf } from "../workflow/kinds";
import { resultOf } from "../workflow/flow";
import { cardFrameOf, clearOf, frameAt, placeAgain, placeFor } from "../workflow/place";
import { CARD_TALL, CARD_W, PORT_DOWN } from "../workflow/look";
import { besideSlide } from "../presenting/pairs";
import { slideOfView, WIDE } from "../presenting/slides";
import { ICON_ROOMS, iconPlace, unpointedPaste } from "./arrivalPlace";
import { arrivedRoom, putAndShown, putPointed } from "./arrivalView";
import { cardRect } from "../pageGl/conversationCard";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { putDownFound, putDownGroup, putDownSmiles, putDownTemplate } from "./quickAddSmiles";
import { groupRead } from "./grow";
import { pdfRoom } from "../../../../lib/pdf/layout";
import { putIcon } from "./quickAddPut";
import { viewToShow } from "./viewShow";
import type { QuickAddChoice } from "../QuickAdd";
import { compoundSetPlace } from "./compoundRowsNow";
import { conversationRooms, freeOutside, pageBoxes, roomInFrame } from "./freePlace";
import { placedBeside } from "./figurePlaces";
import { putAnswered, putSeveral, putStructure, readOne } from "./readEach";
import { textsPlace } from "./textsPlace";
import { putPdfs, putPictures, putSheets, putWords } from "./putRows";

/** A page with a conversation's frame about its middle, `w` by `h` bonds, and nothing else. */
function page(w = 24, h = 14) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation({ x0: (-w / 2) * B, y0: (-h / 2) * B, x1: (w / 2) * B, y1: (h / 2) * B })!;
  const frame = () => store.getState().conversations.find((c) => c.id === id)!;
  /** What the conversation sees, by name. */
  const seen = () => {
    const s = inScope(doc.getState(), { frame: frame() });
    return (["structure", "molecule", "picture", "text", "pdf", "arrow", "plus", "caption", "set", "step"] as const).flatMap((k) => s[k].map((n) => `${k}:${n}`));
  };
  return { doc, store, st: () => store.getState(), seen, frame };
}
type Page = ReturnType<typeof page>;

const XYZ = "3\nwater, made up\nO 0 0 0\nH 0.96 0 0\nH -0.24 0.93 0\n";
const MOL = "ethanol\n\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0  0\n    0.8660    0.5000    0.0000 C   0  0\n    1.7320    0.0000    0.0000 O   0  0\n  1  2  1  0\n  2  3  1  0\nM  END\n";
const read = async (name: string, text: string) => {
  const r = await readOne(new File([text], name));
  if (r.kind !== "structure") throw new Error(r.kind);
  return r;
};
const drawn = (at = { x: 0, y: 0 }) => ({ atoms: [0, 1, 2].map((k) => ({ id: k + 1, el: "C", x: at.x + (k - 1) * B, y: at.y, r: 0.9 })), bonds: [{ id: 4, a: 1, b: 2, order: 1 as const, stereo: "none" as const }, { id: 5, a: 2, b: 3, order: 1 as const, stereo: "none" as const }] });
const MIDDLE = { x: 0, y: 0 };
const to = { texts: () => {}, failed: () => {}, ask: async () => null };
const PDF = (x: number) => ({ name: "a.pdf", sha256: "0".repeat(64), pages: [[200, 200]], x, y: 0 });

/** Quick Add as a double-click opens it at `at`. */
const opened = (p: Page, at = MIDDLE) => {
  p.st().setQuickAdd({ at, x: 100, y: 100, within: { width: 800, height: 600 } });
  return p.st().quickAdd!;
};
/** Quick Add as Space pressed twice opens it: its field at the view's middle, the pointer elsewhere. */
const spaced = (p: Page) => {
  p.st().setQuickAdd({ at: MIDDLE, x: 100, y: 100, within: { width: 800, height: 600 }, typed: true, aim: { at: { x: p.frame().x0 - 5 * B, y: 0 } } });
  return p.st().quickAdd!;
};

/** Each way a thing goes that comes by itself, or without a place of the person's own, asked for in the middle of a conversation's frame - or beside it, where what it is made of lies: outside it, every one. */
const OUTSIDE: [string, (p: Page) => unknown][] = [
  ["Open, a drawing's file", async (p) => putStructure(p.st(), (await read("a.mol", MOL)).result, MIDDLE, "opened")],
  ["Open, a molecule's file in 3D", async (p) => putStructure(p.st(), (await read("a.xyz", XYZ)).result, MIDDLE, "opened")],
  ["Open, a text", (p) => p.st().addTexts([{ name: "a.txt", text: "words" }], textsPlace(p.st(), [{ name: "a.txt", text: "words" }], MIDDLE, true))],
  ["Open, a picture or a PDF (their room)", (p) => p.st().pasteModel(drawn(freeOutside(pageBoxes(p.st(), MENO), conversationRooms(p.st()), { x0: -2 * B, y0: -B, x1: 2 * B, y1: B }, MIDDLE, B)))],
  ["a paste, the pointer off the drawing", (p) => p.st().pasteModel(drawn(unpointedPaste(p.st(), MIDDLE, drawn())))],
  ["a table's rows put on the page", (p) => p.st().placeAsSet([water()], MIDDLE, "From a table")],
  ["a list of SMILES pasted, as a set", (p) => p.st().placeDrawnAsSet([drawn(), drawn()], MIDDLE, "Pasted structures")],
  ["a PDF's compounds as a set", (p) => p.st().addSet(boxAt(compoundSetPlace([], PDF(p.frame().x0 - 210) as never, conversationRooms(p.st()))))],
  ["a slide's copy, a slide and a print's frame made in it", (p) => (["slide", "print", "column"] as const).forEach((k) => putIcon(p.store, k, MIDDLE, SEEN))],
  ["a structure typed, the pointer not in the frame", (p) => putDownSmiles(p.store, spaced(p), drawn())],
  ["a compound found once its Quick Add has gone", (p) => {
    const asked = opened(p);
    p.st().setQuickAdd(null);
    putDownFound(p.store, asked, drawn(), "add ethanol", () => false);
  }],
  ["a structure read from a PDF", (p) => p.st().putRead(placedBeside({ model: drawn() }, { x0: p.frame().x0 - 10 * B, x1: p.frame().x0 - B, y0: -B, y1: B }, conversationRooms(p.st()), MENO).model)],
];
/** Each way the person puts a thing at a place of their own in the frame, about its middle: in it, every one. */
const INSIDE: [string, (p: Page) => unknown][] = [
  ["one of several files dropped", async (p) => putStructure(p.st(), (await read("a.xyz", XYZ)).result, { x: -4 * B, y: 0 }, "dropped")],
  ["a file dropped by the frame's side", async (p) => putStructure(p.st(), (await read("a.mol", MOL)).result, { x: p.frame().x0 + 0.2 * B, y: 0 }, false)],
  ["a structure pasted by the frame's side", (p) => putPointed(p.store, drawn(), { x: p.frame().x0 + 0.2 * B, y: 0 })],
  ["a molecule in 3D pasted by the frame's side", (p) => putPointed(p.store, { atoms: [], bonds: [], molecules3d: [{ atoms: [-4, 4].map((k) => ({ el: "C", x: k * B, y: 0, z: 0 })), bonds: [], at: MIDDLE }] } as never, { x: p.frame().x0 + 2 * B, y: 0 })],
  ["a record dropped with other files", (p) => putSeveral(p.st, [{ kind: "record", name: "a.json", drawn: drawn() }, { kind: "failed", name: "b", error: "b" }], { x: -4 * B, y: 0 }, to)],
  ["a structure typed", (p) => putDownSmiles(p.store, opened(p), drawn())],
  ["a group typed", (p) => putDownGroup(p.store, opened(p), groupRead("Ph", "point", false, () => false) as never)],
  ["a template by its name", (p) => {
    useAppSettings.setState({ templates: [{ id: "t", name: "mine", saved: 0, drawing: { format: "meno-structure", version: 1, ...drawn() } }] as never });
    putDownTemplate(p.store, opened(p), { typed: "mine", as: "template", id: "t", name: "mine", formula: "C3H8" });
  }],
  ...(["bond", "arrow", "plus", "cycle", "chair", "haworth", "newman"] as const).map((k): [string, (p: Page) => unknown] => [`Quick Add's icon: ${k}`, (p) => putIcon(p.store, k, MIDDLE, SEEN)]),
];
const water = () => ({ atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }, { el: "H", x: -0.24, y: 0.93, z: 0 }], bonds: [] }) as never;
const boxAt = (p: { x: number; y: number }) => ({ x0: p.x, x1: p.x + 10 * B, y0: p.y - 5 * B, y1: p.y });
const things = (p: Page) => { const s = p.st(); return s.model.atoms.length + s.molecules3d.length + s.texts.length + s.pluses.length + s.arrows.length + s.sets.length + s.steps.length + s.slides.length + s.cycles.length; };
type Room = { x0: number; x1: number; y0: number; y1: number };
const off = (a: Room, b: Room) => a.x1 <= b.x0 + 1e-9 || a.x0 >= b.x1 - 1e-9 || a.y1 <= b.y0 + 1e-9 || a.y0 >= b.y1 - 1e-9;
/** Whether a room lies whole in the frame, off its card. */
const inFrame = (p: Page, r: Room) => r.x0 >= p.frame().x0 - 1e-9 && r.x1 <= p.frame().x1 + 1e-9 && r.y0 >= p.frame().y0 - 1e-9 && r.y1 <= p.frame().y1 + 1e-9 && off(r, cardRect(p.frame())!);

describe("what comes onto the page by itself stays out of a conversation's frame", () => {
  for (const [w, h] of [[24, 14], [90, 70]])
    it.each(OUTSIDE)(`%s (a frame ${w} by ${h})`, async (_name, put) => {
      const p = page(w, h);
      expect(things(p)).toBe(0);
      await put(p);
      expect(things(p)).toBeGreaterThan(0);
      expect(p.seen()).toEqual([]);
      // (taken back and brought again: where it was)
      p.doc.undo();
      expect(p.seen()).toEqual([]);
      p.doc.redo();
      expect(things(p)).toBeGreaterThan(0);
      expect(p.seen()).toEqual([]);
    });

  it("asked for just beside the frame, and reaching into it: a bond's length clear of its nearest side; exactly there where no frame is", () => {
    const p = page(90, 20);
    expect(iconPlace(p.st(), "plus", { x: 0, y: p.frame().y1 + 0.2 * B })).toEqual({ x: 0, y: p.frame().y1 + 1.5 * B });
    expect(iconPlace(p.st(), "plus", { x: 0, y: 40 * B })).toEqual({ x: 0, y: 40 * B });
    expect(iconPlace(p.st(), "slide", MIDDLE)).toEqual(MIDDLE);
  });

  it("beside a frame wider than the search reaches: by its nearest side, not past all there is on the page", () => {
    const p = page(90, 70);
    p.st().pasteModel(drawn({ x: 200 * B, y: 0 }));
    const foot = { x0: -B, y0: -B, x1: B, y1: B };
    const at = freeOutside(pageBoxes(p.st(), MENO), conversationRooms(p.st()), foot, MIDDLE, B);
    expect(Math.hypot(at.x, at.y)).toBeLessThan(40 * B);
  });

  it("a PDF's compounds: their set whole beside the PDF, clear of a frame there", () => {
    const p = page();
    const at = compoundSetPlace([], PDF(-300) as never);
    const f = { x0: at.x - B, x1: at.x + 30 * B, y0: at.y - 30 * B, y1: at.y + B };
    const to = compoundSetPlace([], PDF(-300) as never, [f]);
    expect(to).not.toEqual(at);
    expect(to.x >= f.x1 || to.x + 1 <= f.x0 || to.y <= f.y0 || to.y > f.y1).toBe(true);
    expect(p.seen()).toEqual([]);
  });

  it("a step's results: never in a frame beside it, nor by growing into one; a set put in one by hand stays there", () => {
    const p = page();
    const f = p.frame();
    const clear = (r: { x0: number; x1: number; y0: number; y1: number }) => r.x1 <= f.x0 || r.x0 >= f.x1 || r.y1 <= f.y0 || r.y0 >= f.y1;
    const id = p.st().putDownStep("optimise", "meno", f.x0 - 12 * B, 0)!;
    const step = p.st().steps.find((s) => s.id === id)!;
    const exit = exitsOf("optimise")[0].id;
    const set = resultOf(p.doc.getState(), id, exit)!;
    expect(clear(set)).toBe(true);
    expect(clear(placeFor(p.doc.getState(), step, exit, 12 * B, 8 * B))).toBe(true);
    // (it stands above the frame, and grows down over it: lower then, past it)
    const above = { ...p.doc.getState(), sets: p.doc.getState().sets!.map((b) => (b.id === set.id ? { ...b, x0: 0, x1: 4 * B, y0: f.y1 + B, y1: f.y1 + 5 * B } : b)) };
    expect(clear(placeAgain(above, step, above.sets.find((b) => b.id === set.id)!, 6 * B, 12 * B))).toBe(true);
    // (dragged into the frame by the person: run again, it stays where they put it)
    const within = { ...above, sets: above.sets.map((b) => (b.id === set.id ? { ...b, x0: -8 * B, x1: -4 * B, y0: -2 * B, y1: 2 * B } : b)) };
    expect(placeAgain(within, step, within.sets.find((b) => b.id === set.id)!, 5 * B, 5 * B)).toMatchObject({ x0: -8 * B, y1: 2 * B });
  });

  it("a slide's copy goes past the frame beside it", () => {
    const p = page();
    p.st().addSlide(slideOfView({ x0: p.frame().x0 - 12 * B, x1: p.frame().x0 - B, y0: -3 * B, y1: 3 * B } as never, WIDE));
    const s = p.st().slides[0];
    expect(besideSlide(p.st(), s).x - s.w / 2).toBeGreaterThan(p.frame().x1);
  });
});

describe("where the person points, a thing goes in", () => {
  for (const [w, h] of [[24, 14], [90, 70]])
    it.each(INSIDE)(`%s: whole in the frame, off its card, the frame as it was (a frame ${w} by ${h})`, async (_name, put) => {
      const p = page(w, h);
      const [was, frame] = [p.st(), p.frame()];
      await put(p);
      const room = arrivedRoom(was, p.st())!;
      expect(inFrame(p, room)).toBe(true);
      expect(p.frame()).toEqual(frame);
      // (a cycle is told by what stands on it: nothing yet)
      const cycle = p.st().cycles.length;
      expect(p.seen()).toHaveLength(cycle ? 0 : 1);
      p.doc.undo();
      expect(things(p)).toBe(0);
      p.doc.redo();
      expect(arrivedRoom(was, p.st())).toEqual(room);
    });

  it("a step's card in the frame, whole and off its card, its exits' sets outside every frame", () => {
    for (const [w, h] of [[24, 14], [90, 70]]) {
      const p = page(w, h);
      // (pressed at the card's edge: the card moved off it)
      const x = cardRect(p.frame())!.x0 - B;
      const id = p.st().putDownStep("optimise", "meno", x, 0);
      expect(p.seen()).toEqual([`step:${id}`]);
      expect(inFrame(p, cardFrameOf(p.st().steps[0]))).toBe(true);
      expect(p.st().sets).toHaveLength(exitsOf("optimise").length);
      for (const b of p.st().sets) expect(off(b, p.frame())).toBe(true);
      // (another at the same place: beside it, in the frame, clear of it)
      p.st().putDownStep("optimise", "meno", x, 0);
      const [one, two] = p.st().steps.map(cardFrameOf);
      expect([inFrame(p, two), off(one, two)]).toEqual([true, true]);
    }
  });
  it("a step's card pressed for by the frame's top comes down into it; over a wire that crosses the frame, it goes clear of the wire", () => {
    const p = page(40, 24);
    const f = p.frame();
    p.st().putDownStep("optimise", "meno", -10 * B, f.y1 - 0.2 * B + PORT_DOWN);
    expect(inFrame(p, cardFrameOf(p.st().steps[0]))).toBe(true);
    const wired = page(40, 24);
    const set = wired.st().addSet({ x0: f.x0 - 20 * B, x1: f.x0 - 10 * B, y0: -3 * B, y1: 3 * B })!;
    wired.st().putDownStep("duplicates", "meno", f.x1 + 10 * B, 0, { set });
    const before = wired.doc.getState();
    const at = { x: -10 * B, y: PORT_DOWN };
    expect(clearOf(before, frameAt(at.x, at.y, CARD_W, CARD_TALL), { within: MIDDLE })).toBe(false);
    const id = wired.st().putDownStep("optimise", "meno", at.x, at.y);
    const s = wired.st().steps.find((k) => k.id === id)!;
    expect(inFrame(wired, cardFrameOf(s))).toBe(true);
    expect(clearOf(before, frameAt(s.x, s.y, CARD_W, CARD_TALL), { within: MIDDLE })).toBe(true);
  });
  it("a Repeat, larger than the frame has room for: outside, with its frame", () => {
    const p = page();
    p.st().putDownStep("repeat", "meno", -8 * B, 0);
    const s = p.st().steps[0];
    expect(off({ x0: s.x, x1: s.x + s.frame!.w, y0: s.y - s.frame!.h, y1: s.y }, p.frame())).toBe(true);
  });

  it("moved the least: up to the frame's side, or its card's; a bond's length clear of a thing there; not at all where it touches none", () => {
    const p = page();
    const { x0, y1 } = p.frame();
    const card = cardRect(p.frame())!;
    const at = (x: number, y: number) => iconPlace(p.st(), "plus", { x, y });
    const is = (q: { x: number; y: number }, x: number, y: number) => expect([q.x, q.y].map((v) => +v.toFixed(6))).toEqual([x, y].map((v) => +v.toFixed(6)));
    is(at(x0 + 0.1 * B, 2 * B), x0 + 0.5 * B, 2 * B);
    is(at(x0 + 0.1 * B, y1 - 0.2 * B), x0 + 0.5 * B, y1 - 0.5 * B);
    is(at(card.x0 - 0.2 * B, 2 * B), card.x0 - 0.5 * B, 2 * B);
    is(at(-6 * B, 2 * B), -6 * B, 2 * B);
    p.st().addTexts([{ name: "a.txt", text: "words" }], { x: -6 * B, y: 0 });
    const text = pageBoxes(p.st(), MENO).reduce((u, b) => ({ x0: Math.min(u.x0, b.x0), y0: Math.min(u.y0, b.y0), x1: Math.max(u.x1, b.x1), y1: Math.max(u.y1, b.y1) }));
    const q = at((text.x0 + text.x1) / 2, text.y1 - 0.1);
    expect(q).not.toEqual({ x: (text.x0 + text.x1) / 2, y: text.y1 - 0.1 });
    // (a "+" half a bond about its middle, and a bond's length between)
    expect(Math.max(q.x - text.x1, text.x0 - q.x, q.y - text.y1, text.y0 - q.y)).toBeCloseTo(1.5 * B, 6);
    // (as near as it may be, by trying every place in the frame a tenth of a bond apart)
    const from = { x: (text.x0 + text.x1) / 2, y: text.y1 - 0.1 };
    let least = Infinity;
    for (let x = x0 + 0.5 * B; x <= card.x0 - 0.5 * B; x += B / 10)
      for (let y = p.frame().y0 + 0.5 * B; y <= y1 - 0.5 * B; y += B / 10)
        if (Math.max(x - text.x1, text.x0 - x, y - text.y1, text.y0 - y) >= 1.5 * B) least = Math.min(least, Math.hypot(x - from.x, y - from.y));
    expect(Math.hypot(q.x - from.x, q.y - from.y)).toBeLessThanOrEqual(least + 1e-9);
  });
  it("a \"+\" stands on a catalytic cycle's line as asked; another cycle stands clear of the first", () => {
    const p = page(90, 70);
    putIcon(p.store, "cycle", MIDDLE, SEEN);
    const r = p.st().cycles[0].r;
    putIcon(p.store, "plus", { x: r + 0.2 * B, y: 0 }, SEEN);
    expect(p.st().pluses[0]).toMatchObject({ x: r + 0.2 * B, y: 0 });
    p.doc.undo();
    putIcon(p.store, "cycle", { x: 1.5 * r, y: 0 }, SEEN);
    expect(p.st().cycles[1].x).toBeGreaterThan(2 * r);
    expect(inFrame(p, { x0: p.st().cycles[1].x - r, x1: p.st().cycles[1].x + r, y0: -r, y1: r })).toBe(true);
  });
  it("of places as near, to the right, then below", () => {
    const one = { conversations: [{ x0: -30 * B, y0: -20 * B, x1: 30 * B, y1: 20 * B }] } as never;
    const foot = { x0: -B, x1: B, y0: -B, y1: B };
    const from = (x: number, y: number) => roomInFrame(one, foot, MIDDLE, [MIDDLE], () => [{ x0: -x * B, x1: x * B, y0: -y * B, y1: y * B }])!;
    expect([from(2, 2), from(5, 2)].map((q) => [q.x / B, q.y / B].map((v) => +v.toFixed(6) + 0))).toEqual([[4, 0], [0, -4]]);
  });
  it("no room in the frame: outside, and seen; in two frames laid over each other, in both", () => {
    const p = page(12, 5);
    putIcon(p.store, "cycle", { x: -4 * B, y: 0 }, SEEN);
    const box = p.st().showRequest!.box;
    expect(off(box, p.frame())).toBe(true);
    const two = { conversations: [{ x0: 0, y0: 0, x1: 40 * B, y1: 20 * B }, { x0: 10 * B, y0: 0, x1: 60 * B, y1: 20 * B }, { x0: 0, y0: 0, x1: 0, y1: 0, wholePage: true }] } as never;
    const foot = { x0: -B, x1: B, y0: -B, y1: B };
    expect(roomInFrame(two, foot, { x: 10.2 * B, y: 10 * B }, [{ x: 10.2 * B, y: 10 * B }], () => [])!.x).toBeCloseTo(11 * B, 6);
    expect(roomInFrame(two, foot, { x: 9.5 * B, y: 10 * B }, [{ x: 9.5 * B, y: 10 * B }], () => [])!.x).toBeCloseTo(8 * B, 6);
    expect(roomInFrame(two, foot, { x: -B, y: 10 * B }, [{ x: -B, y: 10 * B }], () => [])).toBeNull();
  });

  it("a file, or several, dropped with the pointer in the frame: in it", async () => {
    const one = page();
    putStructure(one.st(), (await read("a.xyz", XYZ)).result, MIDDLE, false);
    expect(one.seen()).toEqual(["molecule:1"]);
    const two = page();
    await putSeveral(two.st, [await read("a.mol", MOL), { kind: "failed", name: "b", error: "b" }], { x: -4 * B, y: 0 }, to);
    expect(two.seen()).toHaveLength(1);
    const frames = page(60, 40);
    putAnswered(frames.st(), [[await read("a.xyz", XYZ)], [await read("b.xyz", XYZ)]] as never, "each", { x: -10 * B, y: 0 });
    expect(frames.seen()).toHaveLength(2);
  });
  it("a structure too large for the frame, pasted, dropped, or drawn from words there: outside it, whole, and seen; where the frame has room for it, in it", async () => {
    const long = { atoms: Array.from({ length: 40 }, (_, k) => ({ id: k + 1, el: "C", x: (k - 19.5) * B, y: 0, r: 0.9 })), bonds: Array.from({ length: 39 }, (_, k) => ({ id: 50 + k, a: k + 1, b: k + 2, order: 1 as const, stereo: "none" as const })) };
    const result = { model: long, centroid: MIDDLE } as never;
    const at = { x: -4 * B, y: B };
    const WAYS: Record<string, (p: Page) => unknown> = {
      pasted: (p) => putPointed(p.store, long, at),
      "a file dropped": (p) => putStructure(p.st(), result, at, false),
      "one of several files dropped": (p) => putStructure(p.st(), result, at, "dropped"),
      "a record dropped with others": (p) => putSeveral(p.st, [{ kind: "record", name: "a.json", drawn: long }, { kind: "failed", name: "b", error: "b" }], at, to),
    };
    for (const [name, put] of Object.entries(WAYS))
      for (const w of [24, 90]) {
        const p = page(w, 20);
        p.st().addCaption("what stands there", at.x, at.y - 3 * B);
        const was = p.st();
        await put(p);
        const room = arrivedRoom(was, p.st())!;
        expect([w === 24 ? off(room, p.frame()) : inFrame(p, room), p.st().model.atoms.length], `${name}, ${w}`).toEqual([true, 40]);
        if (w === 24) expect(p.st().showRequest!.n, name).toBeGreaterThan(was.showRequest!.n);
        p.doc.undo();
        expect(p.st().model.atoms, name).toEqual([]);
      }
    const p = page();
    p.st().setQuickAdd({ at, x: 100, y: 100, within: { width: 800, height: 600 }, typed: true, given: "words", wordsAt: at, aim: { at } });
    putDownSmiles(p.store, p.st().quickAdd!, long);
    expect(off(arrivedRoom(page().st(), p.st())!, p.frame())).toBe(true);
    expect(p.st().showRequest!.n).toBeGreaterThan(page().st().showRequest!.n);
  });

  it("pasted where it lies whole in the frame, it is just there, over what is there too, and the view stays; and so beside the frame", () => {
    const p = page();
    const shown = p.st().showRequest;
    for (const at of [{ x: -4 * B, y: B }, { x: -3.5 * B, y: B }, { x: p.frame().x0 - B, y: 20 * B }]) {
      putPointed(p.store, drawn(), at);
      const [, middle] = p.st().model.atoms.slice(-3);
      expect([middle.x, middle.y]).toEqual([expect.closeTo(at.x, 9), expect.closeTo(at.y, 9)]);
    }
    expect(p.st().showRequest).toBe(shown);
  });

  it("a structure pasted or dropped beside the frame, reaching into it: clear of the frame, whole, and the view goes to it; one that reaches no frame is just there", async () => {
    for (const put of [
      (p: Page, at: typeof MIDDLE) => putPointed(p.store, drawn(), at),
      async (p: Page, at: typeof MIDDLE) => putStructure(p.st(), (await read("a.mol", MOL)).result, at, false),
    ]) {
      const p = page();
      p.st().addCaption("elsewhere", 0, 40 * B);
      const was = p.st();
      await put(p, { x: p.frame().x0 - 0.5 * B, y: 0 });
      const room = arrivedRoom(was, p.st())!;
      expect([off(room, p.frame()), p.seen(), p.st().model.atoms.length]).toEqual([true, [], 3]);
      expect(p.st().showRequest!.n).toBeGreaterThan(was.showRequest!.n);
      p.doc.undo();
      expect(p.st().model.atoms).toEqual([]);
      const by = { x: p.frame().x0 - 3 * B, y: 0 };
      await put(p, by);
      expect(p.st().model.atoms[1].x).toBeCloseTo(by.x, 1);
    }
  });

  it("a picture, words, a table and PDFs pasted or dropped: whole in the frame, or outside where it is too small for them; beside it, clear of it", async () => {
    const picture = (w: number, h: number) => ({ name: "a.png", sha256: "0".repeat(64), media: "image/png" as const, width: w, height: h, dpi: 96 });
    const pdfs = ["a", "b", "c", "d"].map((name) => ({ name: `${name}.pdf`, sha256: "0".repeat(64), pages: [[200, 200]] as [number, number][] }));
    const WAYS: Record<string, [(p: Page, at: typeof MIDDLE) => unknown, number]> = {
      "a picture": [(p, at) => putPictures(p.store, [picture(700, 200)], at), 90],
      words: [(p, at) => putWords(p.store, { text: "a line of words as long as they come, longer than the frame is wide by far, on one line" }, at), 120],
      "a table": [(p, at) => putWords(p.store, { text: "one\ttwo\tthree\tfour\tfive\tsix\tseven\teight\tnine\tten\televen\ttwelve\tthirteen\tfourteen", grid: {} }, at), 120],
      PDFs: [(p, at) => putPdfs(p.store, pdfs, at), 90],
      texts: [(p, at) => putSheets(p.store, pdfs.map((f) => ({ name: f.name.replace("pdf", "txt"), text: "words" })), at), 90],
    };
    for (const [name, [put, wide]] of Object.entries(WAYS)) {
      for (const w of [16, wide]) {
        const p = page(w, 20);
        const was = p.st();
        await put(p, { x: p.frame().x0 + 3 * B, y: 3 * B });
        const room = arrivedRoom(was, p.st())!;
        expect(w === 16 ? off(room, p.frame()) : inFrame(p, room), `${name}, ${w}`).toBe(true);
        expect(p.st().showRequest!.n, name).toBeGreaterThan(was.showRequest!.n);
        p.doc.undo();
        expect([p.st().pictures.length, p.st().captions.length, p.st().pdfs.length, p.st().texts.length], name).toEqual([0, 0, 0, 0]);
      }
      const p = page(16, 20);
      const was = p.st();
      await put(p, { x: p.frame().x0 - 2 * B, y: 3 * B });
      expect(off(arrivedRoom(was, p.st())!, p.frame()), `${name}, beside`).toBe(true);
    }
  });

  it("a small picture dropped on another in the frame: moved off it, and in the frame still", () => {
    const p = page(24, 14);
    const at = { x: cardRect(p.frame())!.x0 - 3 * B, y: 0 };
    const small = { name: "a.png", sha256: "0".repeat(64), media: "image/png" as const, width: 100, height: 60, dpi: 96 };
    putPictures(p.store, [small], at);
    expect(p.st().pictures[0]).toMatchObject(at);
    const shown = p.st().showRequest;
    putPictures(p.store, [small], at);
    const [a, b] = p.st().pictures.map((q) => ({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, y0: q.y - q.h / 2, y1: q.y + q.h / 2 }));
    expect([off(a, b), inFrame(p, b)]).toEqual([true, true]);
    expect(p.st().showRequest!.n).toBeGreaterThan(shown!.n);
  });

  it("several dropped beside the frame: none in it", async () => {
    const p = page();
    const at = { x: p.frame().x0 - 2 * B, y: 0 };
    await putSeveral(p.st, [await read("a.mol", MOL), await read("b.mol", MOL)], at, to);
    expect(p.st().model.atoms).toHaveLength(6);
    expect(p.seen()).toEqual([]);
  });
  it("a conversation's own step goes in its frame, its exits with it", () => {
    const p = page(60, 40);
    p.st().addStep("optimise", "meno", -20 * B, 10 * B);
    expect(p.seen()).toContain(`step:${p.st().steps[0].id}`);
    expect(p.seen().filter((s) => s.startsWith("set:")).length).toBeGreaterThan(0);
  });
});

/** The view over the frame's middle, 24 by 16 bonds: what the person sees as they press. */
const SEEN = { x0: -12 * B, x1: 12 * B, y0: -8 * B, y1: 8 * B };
const VIEW = { x: 0, y: 0, zoom: 30 / B };
const SCREEN = { w: 900, h: 640, cover: 200 };
const inView = (v: { x: number; y: number; zoom: number }, b: Room) => b.x0 >= v.x - SCREEN.w / 2 / v.zoom && b.x1 <= v.x + (SCREEN.w / 2 - SCREEN.cover) / v.zoom && b.y0 >= v.y - SCREEN.h / 2 / v.zoom && b.y1 <= v.y + SCREEN.h / 2 / v.zoom;
const clearOfFrame = (p: Page, b: Room) => b.x1 <= p.frame().x0 || b.x0 >= p.frame().x1 || b.y1 <= p.frame().y0 || b.y0 >= p.frame().y1;

/** Where each of Quick Add's icons, pressed with it opened in a conversation's frame, puts its thing: in that frame, outside it, at a place of its own - or nothing is put down by the press. */
const GOES: Record<QuickAddChoice, "in" | "outside" | "own" | "nothing"> = {
  bond: "in", text: "in", arrow: "in", plus: "in", cycle: "in", chair: "in", haworth: "in", newman: "in",
  slide: "outside", print: "outside", column: "outside", conversation: "own", push: "nothing", link: "nothing", pen: "nothing",
};

describe("Quick Add's icons, opened in a conversation's frame", () => {
  // (every one the code has: the record is by its type the whole of the choices)
  const icons = Object.keys(GOES) as QuickAddChoice[];
  const pointer = icons.filter((k) => ICON_ROOMS[k] === "pointer");
  it("those that put nothing down by the press: an arrow between atoms, an electron-pushing one, the pen", () => {
    expect([...pointer].sort()).toEqual(["link", "pen", "push"]);
    for (const k of pointer) {
      const p = page();
      const undo = p.doc.history().undoDepth;
      putIcon(p.store, k, MIDDLE, SEEN);
      expect(p.doc.history().undoDepth).toBe(undo);
    }
  });
  it.each(icons.filter((k) => GOES[k] === "in" && k !== "text"))("%s: just where it was opened, and the view stays; moved off the card, the view eases to it", (k) => {
    const p = page(90, 70);
    const [was, n] = [p.st(), p.st().showRequest?.n];
    putIcon(p.store, k, MIDDLE, SEEN);
    const room = arrivedRoom(was, p.st())!;
    expect([(room.x0 + room.x1) / 2, (room.y0 + room.y1) / 2].map((v) => Math.abs(v) < 1.5 * B)).toEqual([true, true]);
    expect(inFrame(p, room)).toBe(true);
    expect(p.st().showRequest?.n).toBe(n);
    const by = page(90, 70);
    const first = by.st();
    putIcon(by.store, k, { x: cardRect(by.frame())!.x0 - 0.1 * B, y: 0 }, SEEN);
    const shown = by.st().showRequest!.box;
    expect(inFrame(by, arrivedRoom(first, by.st())!)).toBe(true);
    expect(inView(viewToShow(VIEW, SCREEN, shown) ?? VIEW, shown)).toBe(true);
  });
  it.each(icons.filter((k) => GOES[k] === "outside" || GOES[k] === "own"))("%s: whole outside the frame, and the view eases to the whole of it, clear of the column", (k) => {
    const p = page(90, 70);
    putIcon(p.store, k, MIDDLE, SEEN);
    const room = p.st().showRequest!.box;
    expect(clearOfFrame(p, room)).toBe(true);
    expect(p.seen()).toEqual([]);
    const to = viewToShow(VIEW, SCREEN, room)!;
    expect(inView(to, room)).toBe(true);
    // (the zoom as it was, where the whole of it can be seen at that)
    const fits = room.x1 - room.x0 <= (SCREEN.w - SCREEN.cover - 96) / VIEW.zoom && room.y1 - room.y0 <= (SCREEN.h - 96) / VIEW.zoom;
    if (fits) expect(to.zoom).toBe(VIEW.zoom);
  });
  it("the arrow's own press: a click puts it where Quick Add was opened; led by a drag it is drawn where the pointer goes", () => {
    const at = new EventTarget();
    vi.stubGlobal("window", Object.assign(at, { setTimeout, clearTimeout }));
    const ev = (type: string, x: number) => at.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: 0, pointerId: 1 }));
    const press = { pointerId: 1, clientX: 0, clientY: 0 };
    const p = page();
    arrowFrom(p.store, press, MIDDLE, (x, y) => ({ x, y }));
    ev("pointerup", 0);
    expect(p.st().arrows).toHaveLength(1);
    expect(p.seen()).toEqual([`arrow:${p.st().arrows[0].id}`]);
    const led = page();
    arrowFrom(led.store, press, MIDDLE, (x, y) => ({ x: (x * B) / 20, y }));
    ev("pointermove", 80);
    ev("pointerup", 80);
    expect(led.seen()).toEqual([`arrow:${led.st().arrows[0].id}`]);
    vi.unstubAllGlobals();
  });
  it("words: the caret where Quick Add was opened, or moved off the card, three bonds of room each way", () => {
    const p = page();
    putIcon(p.store, "text", { x: -5 * B, y: 0 }, SEEN);
    expect(p.st().captionEdit!.at).toEqual({ x: -5 * B, y: 0 });
    putIcon(p.store, "text", MIDDLE, SEEN);
    expect(p.st().captionEdit!.at.x).toBeCloseTo(cardRect(p.frame())!.x0 - 3 * B, 6);
  });
  it("where no frame is in the way: just where it was asked for, and the view stays", () => {
    const p = page();
    const n = p.st().showRequest?.n;
    putIcon(p.store, "arrow", { x: 40 * B, y: 0 }, SEEN);
    putIcon(p.store, "plus", { x: 50 * B, y: 0 }, SEEN);
    expect(p.st().arrows[0]).toMatchObject({ x: 40 * B, y: 0 });
    expect(p.st().pluses[0]).toMatchObject({ x: 50 * B, y: 0 });
    // (a slide of what is seen, the frame at its side: it stays what is seen)
    putIcon(p.store, "slide", MIDDLE, { x0: 0, x1: 48 * B, y0: -10 * B, y1: 10 * B });
    expect(p.st().slides[0].x).toBeCloseTo(24 * B, 6);
    expect(p.st().showRequest?.n).toBe(n);
  });
});

describe("what was put where nobody asked for it is seen", () => {
  it("a PDF opened, a paste with the pointer off the drawing: the view asked to show the whole of each", () => {
    const p = page();
    putAndShown(p.store, () => p.st().addPdfs([PDF(0)] as never, { x: 0, y: -40 * B }));
    const pdf = p.st().showRequest!.box;
    const lies = pdfRoom(p.st().pdfs[0]);
    expect(pdf.x0 <= lies.x0 && pdf.x1 >= lies.x1 && pdf.y0 <= lies.y0 && pdf.y1 >= lies.y1).toBe(true);
    putAndShown(p.store, () => p.st().pasteModel(drawn(unpointedPaste(p.st(), MIDDLE, drawn()))));
    const box = p.st().showRequest!.box;
    for (const a of p.st().model.atoms) expect(a.x >= box.x0 && a.x <= box.x1 && a.y >= box.y0 && a.y <= box.y1).toBe(true);
    expect(box.y1 - box.y0).toBeLessThan(6 * B);
  });
  it("an orbital that stood on the page before is not in the view asked for; one that came is", () => {
    const orbital = (x: number) => ({ atoms: [], bonds: [], relations: [{ id: 1, kind: "orbital", ends: [], shape: { form: "p", way: 90 }, at: { x, y: 0 } }] }) as never;
    const p = page();
    p.st().pasteModel(orbital(80 * B));
    putAndShown(p.store, () => p.st().pasteModel(drawn({ x: 0, y: -30 * B })));
    const box = p.st().showRequest!.box;
    expect([box.x0, box.x1].every((x) => Math.abs(x) < 3 * B)).toBe(true);
    putAndShown(p.store, () => p.st().pasteModel(orbital(-80 * B)));
    const next = p.st().showRequest!.box;
    expect([next.x0 < -80 * B, next.x1 > -80 * B, next.x1 < -70 * B]).toEqual([true, true, true]);
    expect(p.st().relations).toHaveLength(2);
  });
  it("nothing put down: the view is not asked for anything", () => {
    const p = page();
    const n = p.st().showRequest?.n;
    putAndShown(p.store, () => {});
    expect(p.st().showRequest?.n).toBe(n);
  });
});

describe("a step's card let go in a frame with a wire", () => {
  it.each([[24, 14], [90, 70]])("the card where it was let go, its exits' sets outside every frame (a frame %i by %i)", (w, h) => {
    const p = page(w, h);
    const f = p.frame();
    const set = p.st().addSet({ x0: f.x0 - 20 * B, x1: f.x0 - 10 * B, y0: -3 * B, y1: 3 * B })!;
    const id = p.st().putDownStep("duplicates", "meno", 0, 0, { set })!;
    const step = p.st().steps.find((s) => s.id === id)!;
    expect(step.x).toBeCloseTo(0, 6);
    expect(p.seen()).toEqual([`step:${id}`]);
    const sets = p.st().sets.filter((b) => b.made?.step === id);
    expect(sets.length).toBe(exitsOf("duplicates").length);
    for (const b of sets) expect(clearOfFrame(p, b)).toBe(true);
    // (its results as it runs: there still)
    for (const b of sets) expect(clearOfFrame(p, placeAgain(p.doc.getState(), step, b, 12 * B, 10 * B))).toBe(true);
    p.doc.undo();
    expect(p.st().sets.filter((b) => b.made)).toEqual([]);
  });
});
