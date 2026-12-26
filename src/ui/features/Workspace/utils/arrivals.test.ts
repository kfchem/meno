import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { NOMINAL_BOND_LENGTH as B } from "../../../../lib/chem/acs";
import { MENO } from "../../../../lib/chem/style";
import { inScope } from "../conversation/scope";
import { exitsOf } from "../workflow/kinds";
import { resultOf } from "../workflow/flow";
import { placeAgain, placeFor } from "../workflow/place";
import { besideSlide } from "../presenting/pairs";
import { slideOfView, WIDE } from "../presenting/slides";
import { iconPlace, unpointedPaste } from "./arrivalPlace";
import { compoundSetPlace } from "./compoundRowsNow";
import { conversationRooms, freeOutside, pageBoxes } from "./freePlace";
import { placedBeside } from "./figures";
import { putAnswered, putSeveral, putStructure, readOne } from "./readEach";
import { textsPlace } from "./textsPlace";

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

/** Each way a thing comes onto the page by itself, asked for in the middle of a conversation's frame - or beside it, where what it is made of lies: what it adds, by count of things. */
const WAYS: [string, (p: Page) => unknown][] = [
  ["Open, a drawing's file", async (p) => putStructure(p.st(), (await read("a.mol", MOL)).result, MIDDLE, "opened")],
  ["Open, a molecule's file in 3D", async (p) => putStructure(p.st(), (await read("a.xyz", XYZ)).result, MIDDLE, "opened")],
  ["Open, a text", (p) => p.st().addTexts([{ name: "a.txt", text: "words" }], textsPlace(p.st(), [{ name: "a.txt", text: "words" }], MIDDLE, true))],
  ["Open, a picture or a PDF (their room)", (p) => p.st().pasteModel(drawn(freeOutside(pageBoxes(p.st(), MENO), conversationRooms(p.st()), { x0: -2 * B, y0: -B, x1: 2 * B, y1: B }, MIDDLE, B)))],
  ["a paste, the pointer off the drawing", (p) => p.st().pasteModel(drawn(unpointedPaste(p.st(), MIDDLE, drawn())))],
  ["Quick Add, a plus", (p) => p.st().addPlus(iconPlace(p.st(), "plus", MIDDLE).x, iconPlace(p.st(), "plus", MIDDLE).y)],
  ["Quick Add, an arrow", (p) => p.st().addArrow(iconPlace(p.st(), "arrow", MIDDLE).x, iconPlace(p.st(), "arrow", MIDDLE).y)],
  ["Quick Add, a chair", (p) => p.st().putChair(iconPlace(p.st(), "chair", MIDDLE))],
  ["Quick Add, a Haworth ring", (p) => p.st().putHaworth(iconPlace(p.st(), "haworth", MIDDLE))],
  ["Quick Add, a step and its exits", (p) => p.st().putDownStep("optimise", "meno", 0, 0)],
  ["a table's rows put on the page", (p) => p.st().placeAsSet([water()], MIDDLE, "From a table")],
  ["a PDF's compounds as a set", (p) => p.st().addSet(boxAt(compoundSetPlace([], PDF(p.frame().x0 - 210) as never, conversationRooms(p.st()))))],
  ["a structure read from a PDF", (p) => p.st().putRead(placedBeside({ model: drawn() }, { x0: p.frame().x0 - 10 * B, x1: p.frame().x0 - B, y0: -B, y1: B }, conversationRooms(p.st()), MENO).model)],
];
const water = () => ({ atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }, { el: "H", x: -0.24, y: 0.93, z: 0 }], bonds: [] }) as never;
const boxAt = (p: { x: number; y: number }) => ({ x0: p.x, x1: p.x + 10 * B, y0: p.y - 5 * B, y1: p.y });
const things = (p: Page) => { const s = p.st(); return s.model.atoms.length + s.molecules3d.length + s.texts.length + s.pluses.length + s.arrows.length + s.sets.length + s.steps.length; };

describe("what comes onto the page by itself stays out of a conversation's frame", () => {
  for (const [w, h] of [[24, 14], [90, 70]])
    it.each(WAYS)(`%s (a frame ${w} by ${h})`, async (_name, put) => {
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

  it("near where it was asked for: a bond's length clear of the frame's nearest side, and exactly there where no frame is", () => {
    const p = page(90, 20);
    const at = iconPlace(p.st(), "plus", { x: 0, y: 8 * B });
    expect(at).toEqual({ x: 0, y: p.frame().y1 + 1.5 * B });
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
