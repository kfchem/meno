/**
 * What a conversation is given of the page - a structure's SMILES, its file in each form, a picture of it or of the whole frame - and what
 * a print frame prints is the same whatever the person has selected, of whatever kind and wherever it lies; and the person's selection
 * stays as it was. Until this was tested, an electron arrow selected anywhere on the page put the two atoms it is drawn on in the place of
 * the structure asked for, and atoms selected went along with a molecule in 3D.
 */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { selectionHeld, withNothingSelected, type SelectionKind } from "../store/oneSelection";
import type { EditorState } from "../store/types";
import { frameContents } from "../presenting/printPage";
import { styleOf } from "../../../../lib/chem/style";
import { addConversation } from "./ops";
import { lookSvg } from "./look";
import { callTool, NO_SUCH } from "./tools";
import { scopeOf } from "./turn";
import { writtenAs } from "./written";
import type { FileForm } from "./types";
import { measured } from "../../../../testing/timeouts";

const L = 1.5;
/** A chain's atoms from (x, y), zigzag, numbered from `id`; and the bonds along it, numbered from `bond`. */
const chain = (els: string[], id: number, bond: number, x: number, y: number) => ({
  atoms: els.map((el, k) => ({ id: id + k, el, x: x + k * L * Math.cos(Math.PI / 6), y: y + (k % 2 ? L / 2 : 0), r: 0.3, ...(el === "O" ? { charge: -1 } : {}) })),
  bonds: els.slice(1).map((_, k) => ({ id: bond + k, a: id + k, b: id + k + 1, order: 1 as const })),
});
/** Water in 3D; what is laid by its middle, by its corners, and as a list of points. */
const water = (id: number, x: number, y: number) => ({ id, at: { x, y }, atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0, y: 0.76, z: 0.59 }, { el: "H", x: 0, y: -0.76, z: 0.59 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }] });
const corners = (id: number, x: number, y: number, more: object = {}) => ({ id, x0: x, y0: y, x1: x + 3, y1: y + 3, ...more });
const ref = (atom: number) => ({ atom });

/**
 * A page with one thing of each kind far outside a conversation's frame (x at 400, ids from 400), and one in it (ids from 200): ethanolate,
 * atoms 1-3, and propanolate, atoms 10-13, in the frame; propane, atoms 40-42, outside it; an electron arrow on each of the three, an arrow
 * between atoms from one structure to the other in the frame, and one outside it; an orbital free on the page outside it, and one in it;
 * words of each structure's own. `in3d`: a molecule in 3D
 * in the frame too, which no picture is made of here.
 */
function page(in3d = false) {
  const parts = [chain(["C", "C", "O"], 1, 4, 0, 0), chain(["C", "C", "C", "O"], 10, 16, 0, 12), chain(["C", "C", "C"], 40, 46, 400, 0)];
  const at = (id: number, x: number) => ({
    arrows: [{ id, x, y: 3, angle: 0, length: 5 }],
    pluses: [{ id: id + 1, x, y: 6 }],
    captions: [{ id: id + 2, x, y: 9, text: `words ${id}` }],
    shapes: [corners(id + 3, x, 12, { kind: "rect" })],
    inks: [{ id: id + 4, pen: "pen", width: 1, strokes: [{ points: [x, 18, 0.5, x + 3, 20, 0.5] }] }],
    cycles: [{ id: id + 5, x: x + 12, y: 6, r: 3 }],
    pictures: [{ id: id + 6, name: "p.png", sha256: "b".repeat(64), media: "image/png", px: [64, 48], x: x + 12, y: 14, w: 4, h: 3 }],
    pdfs: [{ id: id + 7, name: "p.pdf", sha256: "c".repeat(64), pages: [[595, 842], [595, 842]], x: x + 12, y: 22 }],
    texts: [{ id: id + 8, name: "run.log", text: "x", at: { x, y: 24 }, point: 0.3 }],
    slides: [{ id: id + 9, x: x + 12, y: 30, w: 4, h: 3 }],
    sets: [corners(id + 10, x, 28)],
    steps: [{ id: id + 11, kind: "filter", x: x + 6, y: 28 }],
    wires: [{ id: id + 12, from: { set: id + 10 }, to: { step: id + 11 } }],
  });
  const far = at(400, 400);
  const near = at(200, 25);
  const doc = createWorkspaceDocument();
  doc.reset({
    ...doc.getState(),
    ...Object.fromEntries((Object.keys(far) as (keyof typeof far)[]).map((k) => [k, [...near[k], ...far[k]]])),
    model: { atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) },
    captions: [...near.captions, ...far.captions, ...[1, 10, 40].map((a) => ({ id: 300 + a, x: a === 40 ? 401 : 1, y: a === 10 ? 10 : -2, text: `of ${a}`, of: { atom: a } }))],
    relations: [
      { id: 101, kind: "electrons", ends: [ref(1), ref(3)] },
      { id: 110, kind: "electrons", ends: [ref(10), ref(12)] },
      { id: 140, kind: "electrons", ends: [ref(40), ref(42)] },
      { id: 150, kind: "link", ends: [ref(2), ref(11)] },
      { id: 160, kind: "link", ends: [ref(40), ref(41)] },
      ...[170, 171].map((id) => ({ id, kind: "orbital" as const, ends: [], at: { x: id === 170 ? 400 : 25, y: 36 }, shape: { form: "p" as const, way: 90 } })),
    ],
    molecules3d: [...(in3d ? [water(230, 10, 25)] : []), water(430, 400, 40)],
    nextId: 900,
  } as never);
  doc.edit("conversation", (d) => addConversation(d, { x0: -5, y0: -5, x1: 60, y1: 40 }));
  doc.edit("another", (d) => addConversation(d, { x0: 380, y0: -5, x1: 440, y1: 40 }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const [here, there] = doc.getState().conversations!;
  const scope = () => scopeOf(doc.getState().conversations![0]);
  const write = (id: string, as: FileForm) => writtenAs(store.getState(), scope(), id, as);
  const look = (id?: string) => lookSvg(store.getState(), scope(), { names: true, ...(id ? { id } : {}) });
  const read = (id: string) => callTool(doc.getState(), scope(), { tool: "read", args: { id } });
  return { store, here: here.id, there: there.id, write, look, read };
}
type Page = ReturnType<typeof page>;

const of = (...ids: number[]) => new Set(ids);
const atoms = (ids: number[], bonds: number[] = []) => ({ sel: { atoms: of(...ids), bonds: of(...bonds) } });
/** Something of each kind selected - outside the frame, in another structure in it, in the structure asked for: every kind there is, or the type check fails. */
const SELECTED: Record<SelectionKind, (p: Page) => Record<string, Partial<EditorState>>> = {
  sel: () => ({
    "a structure outside": atoms([40, 41, 42], [46, 47]),
    "an atom outside": atoms([41]),
    "a bond outside": atoms([], [46]),
    "another structure in the frame": atoms([10, 11, 12, 13], [16, 17, 18]),
    "a bond of another structure in the frame": atoms([], [17]),
    "an atom of the structure": atoms([2]),
    "a bond of the structure": atoms([], [5]),
  }),
  sel3d: () => ({ "a molecule in 3D outside": { sel3d: of(430) }, "a molecule in 3D in the frame, where there is one": { sel3d: of(230) } }),
  chosen3d: () => ({ "an atom of a molecule in 3D": { chosen3d: { id: 430, atoms: [1], bonds: [] } } }),
  selPushes: () => ({
    "an electron arrow outside": { selPushes: of(140) },
    "an electron arrow on another structure in the frame": { selPushes: of(110) },
    "an electron arrow on the structure": { selPushes: of(101) },
    "an arrow between atoms outside": { selPushes: of(160) },
    "an arrow between atoms, from the structure to another": { selPushes: of(150) },
    "each arrow on the atoms": { selPushes: of(101, 110, 140, 150, 160) },
    "an orbital free on the page outside": { selPushes: of(170) },
    "one in the frame": { selPushes: of(171) },
  }),
  selMarks: () => ({ "a mark outside": { selMarks: new Set(["stereo:41"]) }, "another structure's charge": { selMarks: new Set(["charge:13"]) }, "the structure's charge": { selMarks: new Set(["charge:3"]) } }),
  selCaptions: () => ({ "words outside": { selCaptions: of(402, 340) }, "another structure's words, and words in the frame": { selCaptions: of(202, 310) }, "the structure's words": { selCaptions: of(301) } }),
  selArrows: () => ({ "a reaction arrow outside": { selArrows: of(400) }, "one in the frame": { selArrows: of(200) } }),
  selPluses: () => ({ 'a "+" outside': { selPluses: of(401) }, "one in the frame": { selPluses: of(201) } }),
  selShapes: () => ({ "a shape outside": { selShapes: of(403) }, "one in the frame": { selShapes: of(203) } }),
  selInks: () => ({ "writing by hand outside": { selInks: of(404) }, "some in the frame": { selInks: of(204) } }),
  selCycles: () => ({ "a cycle outside": { selCycles: of(405) }, "one in the frame": { selCycles: of(205) } }),
  selPictures: () => ({ "a picture outside": { selPictures: of(406) }, "one in the frame": { selPictures: of(206) } }),
  selPdfs: () => ({ "a PDF outside": { selPdfs: of(407) }, "one in the frame": { selPdfs: of(207) } }),
  selPdfPage: () => ({ "a PDF's page outside": { selPdfPage: { id: 407, page: 1 } }, "one in the frame": { selPdfPage: { id: 207, page: 1 } } }),
  pdfSel: () => ({ "words in a PDF": { pdfSel: { id: 207, page: 0, from: 0, to: 4 } as never } }),
  pdfBox: () => ({ "a box on a PDF": { pdfBox: { id: 207, page: 0, box: [0, 0, 10, 10] } as never } }),
  selTexts: () => ({ "a text outside": { selTexts: of(408) }, "one in the frame": { selTexts: of(208) } }),
  selSlides: () => ({ "a slide outside": { selSlides: of(409) }, "one in the frame": { selSlides: of(209) } }),
  selFlow: () => ({
    "a set, a step and a wire outside": { selFlow: { sets: of(410), steps: of(411), wires: of(412) } },
    "a set in the frame": { selFlow: { sets: of(210), steps: of() } },
    "a step in the frame": { selFlow: { sets: of(), steps: of(211) } },
    "a wire in the frame": { selFlow: { sets: of(), steps: of(), wires: of(212) } },
  }),
  selConversations: (p) => ({ "the conversation itself": { selConversations: of(p.here) }, "another": { selConversations: of(p.there) } }),
};
const KINDS = Object.keys(SELECTED) as SelectionKind[];

/** Each selection of a kind made on the page from none, and what `ask` then answers; the page's selection the same after it, the very one. */
async function withEach<T>(p: Page, kind: SelectionKind, ask: () => Promise<T>, heard: (answer: T, selected: string) => void) {
  for (const [selected, part] of Object.entries(SELECTED[kind](p))) {
    p.store.setState(selectionHeld(withNothingSelected(p.store.getState())));
    p.store.setState(part);
    const before = p.store.getState();
    const held = structuredClone(selectionHeld(before));
    expect(before[kind], selected).toEqual(part[kind]);
    heard(await ask(), selected);
    expect(p.store.getState(), selected).toBe(before);
    expect(selectionHeld(before), selected).toEqual(held);
  }
}

/** All a conversation is given of the structure and of the frame. */
const given = async (p: Page) => ({
  read: p.read("structure:1"),
  molfile: await p.write("structure:1", "molfile"),
  sdf: await p.write("structure:1", "sdf"),
  svg: await p.write("structure:1", "svg"),
  look: await p.look("structure:1"),
  frame: await p.look(),
});

describe("a conversation is given what it asked for, whatever is selected on the page", () => {
  it("with nothing selected: the ethanolate, as SMILES and as a molfile of its three atoms", async () => {
    const got = await given(page());
    expect(got.read).toMatchObject({ ok: true, value: { ref: "structure:1", smiles: "CC[O-]" } });
    expect(got.molfile).toMatchObject({ ok: true, things: ["structure:1", "caption:301"] });
    expect((got.molfile as { answer: { text: string } }).answer.text.split("\n")[3]).toMatch(/^ {2}3 {2}2 /);
    if ("why" in got.look || "why" in got.frame) throw new Error("no picture");
    expect(got.look.shows).toEqual(["structure:1", "caption:301"]);
    expect([...got.frame.shows].sort()).toEqual(["arrow:200", "caption:202", "caption:301", "caption:310", "plus:201", "relation:171", "structure:1", "structure:10"]);
  }, measured(600));

  it.each(KINDS)("the same SMILES, file in each form, picture of it and of the frame: %s", async (kind) => {
    const p = page();
    const plain = await given(p);
    await withEach(p, kind, () => given(p), (answer, selected) => expect(answer, selected).toEqual(plain));
  }, measured(1_300));

  it.each(KINDS)("the same molecule in 3D, as an XYZ and an SD file: %s", async (kind) => {
    const p = page(true);
    const ask = async () => [await p.write("molecule:230", "xyz"), await p.write("molecule:230", "sdf")];
    const plain = await ask();
    // (its own three atoms, and nothing drawn)
    expect(plain[0]).toMatchObject({ ok: true, things: ["molecule:230"] });
    expect((plain[0] as { answer: { text: string } }).answer.text.split("\n")[0]).toBe("3");
    await withEach(p, kind, ask, (answer, selected) => expect(answer, selected).toEqual(plain));
  });

  it.each(KINDS)("nor is the selection changed where nothing is given: a structure outside the frame, and a picture that is not made: %s", async (kind) => {
    const p = page(true);
    await withEach(
      p,
      kind,
      async () => [await p.write("structure:40", "molfile"), await p.look("structure:40"), p.read("structure:40"), await p.look().catch((e: unknown) => String(e))],
      (answer, selected) => expect(answer, selected).toEqual([{ ok: false, why: NO_SUCH }, { why: NO_SUCH }, { ok: false, why: NO_SUCH }, expect.stringContaining("were not drawn")]),
    );
  });
});

describe("a print frame prints what lies in it", () => {
  it.each(KINDS)("whatever is selected on the page: %s", async (kind) => {
    const p = page(true);
    const print = async () => frameContents(p.store.getState(), { x: 25, y: 15, w: 60, h: 45 }, styleOf(p.store.getState().docStyle));
    const plain = await print();
    expect(plain.part!.atoms.map((a) => a.id)).toEqual([1, 2, 3, 10, 11, 12, 13]);
    await withEach(p, kind, print, (answer, selected) => expect(answer, selected).toEqual(plain));
  });
});
