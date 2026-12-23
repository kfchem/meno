import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import type { ClipItem } from "../../../lib/clipboard";
import { NOMINAL_BOND_LENGTH as L } from "../../../lib/chem/acs";
import { pointFor, pointOf } from "../../../lib/pdf/layout";
import { styleOf } from "../../../lib/chem/style";
import { connectStoreToDocument, storeOf } from "./store";
import { pointedPartly } from "./store/slices/selectionSlice";
import type { Drawn, EditorState, StepRunKept } from "./store/types";
import { addMolecule3d, createWorkspaceDocument } from "./document";
import { selecting } from "./conversation/oneThing";
import { clipItems, readRecord, recordText } from "./utils/copyPaste";
import { cutLands } from "./utils/cutLands";
import { linkOf } from "./utils/drawnLink";
import { partTaken } from "./utils/partTaken";
import { setMolecules } from "./workflow/entries";
import { withStepRuns } from "./workflow/model";
import { partsOf } from "./workflow/parts";
import { runRows } from "./workflow/runRows";

// Copy and Cut take what is selected - what is under the pointer only where nothing is - and what a cut takes is on the clipboard
// (docs/EDITOR-2D.md, *Copy, cut and paste*). The known answer of each case is what is on the page after it, what the clipboard holds, and
// what is said. The hook mounted in a renderer that draws nothing, as the page runs it; a clipboard that refuses pictures, where asked.

const held = vi.hoisted(() => ({ refusesPictures: false }));
vi.mock("./picture", async (actual) => ({ ...(await actual<typeof import("./picture")>()), pictureItems: async () => (held.refusesPictures ? [{ flavor: "png", bytes: new Uint8Array([1]) }] : []) }));
vi.mock("../../../lib/clipboard", async (actual) => {
  const real = await actual<typeof import("../../../lib/clipboard")>();
  return {
    ...real,
    writeClipboard: async (items: ClipItem[]) => {
      if (held.refusesPictures && items.some((i) => i.flavor === "png")) throw new Error("the clipboard takes no picture");
      return real.writeClipboard(items);
    },
  };
});
const { readClipboard, writeClipboard } = await import("../../../lib/clipboard");
const { NOTHING_TO_CUT, nothingDeleted, useClipboardActions } = await import("./clipboardActions");
const { laidOut, PICTURE_NOT_COPIED } = await import("./picture");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  held.refusesPictures = false;
  for (const u of unmounts.splice(0)) await u();
});

/** Nothing selected in part, and the pointer over nothing; and words selected in PDF 1. */
const NONE = { chosen3d: null, pdfSel: null, pdfBox: null, hovered3d: null, hoveredPdf: null };
const WORDS = { id: 1, anchor: { page: 0, at: 3 }, focus: { page: 0, at: 9 } };
const WATER = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 as const }], at: { x: 0, y: 200 } };

/** A page with ethanol drawn, its number 7 under it, a molecule in 3D, a conversation, and a set wired into a step; nothing selected, *before* on the clipboard. */
async function page(doc = createWorkspaceDocument()) {
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const said: string[] = [];
  const out: { clip?: ReturnType<typeof useClipboardActions> } = {};
  function Probe() {
    out.clip = useClipboardActions(store, (m) => said.push(m));
    return null;
  }
  const canvas = { style: {}, width: 10, height: 10, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const none = () => undefined;
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, addEventListener: none, removeEventListener: none }, xr: { enabled: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : k === "then" ? undefined : none),
  });
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
    root.render(<Probe />);
  });
  unmounts.push(() => act(async () => void root.unmount()));
  const st = () => store.getState();
  const c1 = st().addAtom(0, 0, "C");
  const c2 = st().addAtomBonded(c1, L, 0, "C", 1);
  const o = st().addAtomBonded(c2, 2 * L, 0, "O", 1);
  st().addCaption("7", L, -2 * L, undefined, undefined, undefined, undefined, { of: { atom: c1 } });
  doc.edit("3D", (d) => addMolecule3d(d, WATER));
  const talk = st().addConversation({ x0: 600, y0: 600, x1: 640, y1: 640 })!;
  const set = st().addSet({ x0: -160, y0: -160, x1: -140, y1: -140 });
  const step = st().addStep("conformers", "sketchkit", -100, -150);
  st().connect({ set }, step);
  st().clearSel();
  await writeClipboard([{ flavor: "text", text: "before" }]);
  /** The pointer over the ethanol, on its middle carbon. */
  const over = () => store.setState({ hovered: { atomId: c2, bondId: null } });
  /** The page as it is, but for what the view selects: the document's things by their ids. */
  const things = () => ({ atoms: st().model.atoms.length, words: st().captions.map((c) => c.text), arrows: st().arrows.length, molecules: st().molecules3d.length, conversations: st().conversations.length, steps: st().steps.length, sets: st().sets.length, wires: st().wires.length });
  return { doc, store, st, said, clip: out.clip!, c1, c2, o, talk, set, step, over, things };
}
type Page = Awaited<ReturnType<typeof page>>;
// (its two exits, the step's, are sets too)
const FULL = { atoms: 3, words: ["7"], arrows: 0, molecules: 1, conversations: 1, steps: 1, sets: 3, wires: 1 };
/** What the clipboard holds: Meno's record, or plain text; or nothing. */
const board = async () => {
  const record = (await readClipboard(["meno"]))?.text;
  return record ? readRecord(record)! : (await readClipboard(["text"]))?.text;
};
const selectWater = ({ store, st }: Page) => store.setState({ sel3d: new Set([st().molecules3d[0].id]) });

describe("Copy and Cut with something selected and the pointer over a structure", () => {
  it("take the molecule in 3D selected, and not the structure", async () => {
    const p = await page();
    selectWater(p);
    p.over();
    await act(async () => void (await p.clip.copy()));
    expect(await board()).toMatchObject({ atoms: [], molecules3d: [{ atoms: WATER.atoms }] });
    await act(() => p.clip.cut());
    expect(await board()).toMatchObject({ atoms: [], molecules3d: [{ atoms: WATER.atoms }] });
    expect(p.things()).toEqual({ ...FULL, molecules: 0 });
    expect(p.said).toEqual([]);
  });

  const alone: [string, (p: Page) => void, string][] = [
    ["a conversation", (p) => p.st().selectConversations([p.talk]), "Nothing to cut: a conversation cannot be cut."],
    ["a wire", (p) => p.st().selectWires([p.st().wires[0].id]), "Nothing to cut: a wire is cut with what it joins."],
    ["a mark", (p) => p.st().selectMarks([`stereo:${p.c1}`]), "Nothing to cut: a charge, or an R, S, E or Z, is cut with its structure."],
  ];
  // (one page selection, of another kind: what each of the two says)
  const elsewhere: [string, (p: Page) => Partial<EditorState>, string, string][] = [
    [
      "an atom in a molecule in 3D",
      (p) => ({ chosen3d: { id: p.st().molecules3d[0].id, atoms: [0], bonds: [] } }),
      "Nothing to copy: what is selected in a molecule in 3D is copied with the molecule.",
      "Nothing to cut: what is selected in a molecule in 3D is cut with the molecule.",
    ],
    [
      "words in a PDF",
      () => ({ pdfSel: { id: 1, anchor: { page: 0, at: 3 }, focus: { page: 0, at: 9 } } }),
      "Nothing to copy: words in a PDF are copied from the PDF's own menu.",
      "Nothing to cut: words in a PDF cannot be cut.",
    ],
    [
      "a box on a PDF",
      () => ({ pdfBox: { id: 1, page: 0, box: [0, 0, 10, 10] } }),
      "Nothing to copy: a box on a PDF is copied as a picture, from the PDF's own menu.",
      "Nothing to cut: a box on a PDF cannot be cut.",
    ],
  ];
  it.each(elsewhere)("take nothing where %s is all that is selected, the pointer over a structure, and say why", async (_what, select, copied, cut) => {
    const p = await page();
    p.store.setState(select(p));
    p.over();
    const was = p.doc.getState();
    await act(async () => void (await p.clip.copy()));
    await act(() => p.clip.cut());
    expect(p.doc.getState()).toBe(was);
    expect(await board()).toBe("before");
    expect(p.said).toEqual([copied, cut]);
  });

  it("take the molecule in 3D whose atom is selected, whole, where the pointer is over it, and no other molecule", async () => {
    const p = await page();
    const water = p.st().molecules3d[0].id;
    p.doc.edit("3D", (d) => addMolecule3d(d, { ...WATER, at: { x: 0, y: 400 } }));
    const other = p.st().molecules3d.find((m) => m.id !== water)!.id;
    p.store.setState({ chosen3d: { id: water, atoms: [0], bonds: [] }, hovered3d: { id: other } });
    await act(() => p.clip.cut());
    expect(p.said).toEqual(["Nothing to cut: what is selected in a molecule in 3D is cut with the molecule."]);
    expect(await board()).toBe("before");
    p.store.setState({ hovered3d: { id: water } });
    await act(() => p.clip.cut());
    expect(p.st().molecules3d.map((m) => m.id)).toEqual([other]);
    expect(await board()).toMatchObject({ atoms: [], molecules3d: [{ atoms: WATER.atoms }] });
  });

  // (what the Delete key takes with a part of a thing selected: that thing under the pointer, whole, or nothing, saying why)
  it.each<[string, Parameters<typeof pointedPartly>[0], ReturnType<typeof pointedPartly>, string]>([
    ["atoms, the pointer over their molecule", { ...NONE, chosen3d: { id: 5, atoms: [0], bonds: [] }, hovered3d: { id: 5 } }, { molecule: 5 }, "what is selected in a molecule in 3D is deleted with the molecule"],
    ["atoms, the pointer over another molecule", { ...NONE, chosen3d: { id: 5, atoms: [0], bonds: [] }, hovered3d: { id: 6 } }, null, "what is selected in a molecule in 3D is deleted with the molecule"],
    ["words, the pointer over their PDF", { ...NONE, pdfSel: WORDS, hoveredPdf: 1 }, { pdf: 1 }, "words in a PDF cannot be deleted"],
    ["words, the pointer over another PDF", { ...NONE, pdfSel: WORDS, hoveredPdf: 2 }, null, "words in a PDF cannot be deleted"],
    ["a box, the pointer over its PDF", { ...NONE, pdfBox: { id: 1, page: 0, box: [0, 0, 10, 10] }, hoveredPdf: 1 }, { pdf: 1 }, "a box on a PDF cannot be deleted"],
    ["a box, the pointer over nothing", { ...NONE, pdfBox: { id: 1, page: 0, box: [0, 0, 10, 10] } }, null, "a box on a PDF cannot be deleted"],
  ])("Delete takes the thing itself or nothing: %s", (_what, st, whole, why) => {
    expect(pointedPartly(st)).toEqual(whole);
    expect(nothingDeleted(st)).toBe(`Nothing to delete: ${why}.`);
  });

  it("take the structure under the pointer where a PDF holds the text cursor alone, no word selected", async () => {
    const p = await page();
    p.store.setState({ pdfSel: { id: 1, anchor: { page: 0, at: 3 }, focus: { page: 0, at: 3 } } });
    p.over();
    await act(() => p.clip.cut());
    expect(p.things()).toEqual({ ...FULL, atoms: 0, words: [] });
  });

  it.each(alone)("take nothing where %s is all that is selected, and say why", async (_what, select, why) => {
    const p = await page();
    select(p);
    p.over();
    const was = p.doc.getState();
    await act(async () => void (await p.clip.copy()));
    await act(() => p.clip.cut());
    expect(p.doc.getState()).toBe(was);
    expect(await board()).toBe("before");
    expect(p.said).toEqual([why.replace("to cut", "to copy").replace(/ cut\b/, " copied"), why]);
  });

  it("take the structure with nothing selected, as ever, and with nothing under the pointer say so", async () => {
    const p = await page();
    await act(() => p.clip.cut());
    expect(p.said).toEqual([NOTHING_TO_CUT]);
    p.over();
    await act(() => p.clip.cut());
    expect(p.things()).toEqual({ ...FULL, atoms: 0, words: [] });
  });

  it("take, from a molecule in 3D's own menu, that molecule alone, whatever else is selected", async () => {
    const p = await page();
    p.st().setSel({ atoms: new Set([p.c1, p.c2]), bonds: new Set() });
    p.over();
    await act(() => p.clip.cut(p.st().molecules3d[0].id));
    expect(await board()).toMatchObject({ atoms: [], molecules3d: [{ atoms: WATER.atoms }] });
    expect(p.things()).toEqual({ ...FULL, molecules: 0 });
  });

  it("a conversation is shown one structure alone, though an electron arrow elsewhere is selected", async () => {
    const p = await page();
    const n = p.st().addAtom(0, 300, "N");
    const s = p.st().addAtom(L, 300, "S");
    p.st().selectAlone("push", p.st().addPush({ atom: n }, { atom: s }, false));
    expect(partTaken(selecting(p.st(), {}, p.c1))!.part.atoms.map((a) => a.id)).toEqual([p.c1, p.c2, p.o]);
  });
});

describe("what a cut leaves in place", () => {
  it("is said: a conversation, and a step that is running, selected with what was cut", async () => {
    const p = await page();
    p.doc.edit("running", (d) => ({ ...d, steps: d.steps!.map((s) => ({ ...s, running: { at: 1, input: "", options: {}, jobs: [] } })) }));
    p.st().selectFlow({ sets: [], steps: [p.step] });
    p.st().selectConversations([p.talk], true);
    p.st().setSel({ atoms: new Set([p.c1, p.c2, p.o]), bonds: new Set(p.st().model.bonds.map((b) => b.id)) });
    await act(() => p.clip.cut());
    expect(p.things()).toEqual({ ...FULL, atoms: 0, words: [] });
    expect(p.said).toEqual(["A conversation was left in place: a copy does not carry it. Delete it on its own. A step was left in place: it is running."]);
  });

  const WIRE = "A wire was left in place: it is cut with what it joins.";
  const MARK = "A charge, or an R, S, E or Z, was left in place: it is cut with its structure.";
  const water = (p: Page) => p.st().selectMolecules3d([p.st().molecules3d[0].id], true);
  const apart: [string, (p: Page) => void, Partial<typeof FULL>, string[]][] = [
    ["a wire, with a molecule in 3D", (p) => (p.st().selectWires([p.st().wires[0].id]), water(p)), { molecules: 0 }, [WIRE]],
    ["a mark, with a molecule in 3D", (p) => (p.st().selectMarks([`stereo:${p.c2}`]), water(p)), { molecules: 0 }, [MARK]],
    [
      "two marks and a wire, with a molecule in 3D",
      (p) => (p.st().selectMarks([`stereo:${p.c2}`, `bond:${p.st().model.bonds[0].id}`]), p.st().selectWires([p.st().wires[0].id], true), water(p)),
      { molecules: 0 },
      [`${WIRE} 2 charges or R, S, E or Z were left in place: each is cut with its structure.`],
    ],
    // (each goes with what it is of: nothing is left, and nothing said)
    ["a wire, with the set it comes from", (p) => (p.st().selectWires([p.st().wires[0].id]), p.st().selectFlow({ sets: [p.set], steps: [] }, true)), { sets: 2, wires: 0 }, []],
    ["a wire, with the step it feeds", (p) => (p.st().selectWires([p.st().wires[0].id]), p.st().selectFlow({ sets: [], steps: [p.step] }, true)), { steps: 0, wires: 0, sets: 1 }, []],
    ["a mark, with its structure", (p) => (p.st().selectMarks([`stereo:${p.c2}`]), p.st().setSel({ atoms: new Set([p.c1, p.c2, p.o]), bonds: new Set(p.st().model.bonds.map((b) => b.id)) })), { atoms: 0, words: [] }, []],
  ];
  it("a molecule in 3D cut from its own menu: nothing is said of a wire and a mark selected elsewhere, which it was not asked of", async () => {
    const p = await page();
    p.st().selectWires([p.st().wires[0].id]);
    p.st().selectMarks([`stereo:${p.c2}`], true);
    await act(() => p.clip.cut(p.st().molecules3d[0].id));
    expect(p.things()).toEqual({ ...FULL, molecules: 0 });
    expect(p.said).toEqual([]);
  });

  it.each(apart)("%s: what goes, what stays, and what is said", async (_what, select, left, said) => {
    const p = await page();
    select(p);
    await act(() => p.clip.cut());
    expect(p.things()).toEqual({ ...FULL, ...left });
    expect(p.said).toEqual(said);
  });

  const RUNNING = { at: 1, input: "", options: {}, jobs: [] };
  const run = (p: Page) => p.doc.edit("running", (d) => ({ ...d, steps: d.steps!.map((s) => ({ ...s, running: RUNNING })) }) as never);
  it("nothing goes where a running step is all of it: the clipboard stays as it was, and why is said - a copy of it is made", async () => {
    const p = await page();
    run(p);
    p.st().selectFlow({ sets: [], steps: [p.step] });
    const was = p.doc.getState();
    await act(() => p.clip.cut());
    expect(p.doc.getState()).toBe(was);
    expect(await board()).toBe("before");
    expect(p.said).toEqual(["Nothing to cut: a step that is running cannot be cut."]);
    await act(async () => void (await p.clip.copy()));
    expect(await board()).toMatchObject({ flow: { steps: [{ kind: "conformers" }] } });
  });

  it("nor where a set that holds its molecules itself is all of it, or both are", async () => {
    const p = await page();
    p.doc.edit("held", (d) => ({ ...d, sets: d.sets!.map((b) => (b.id === p.set ? { ...b, collection: [WATER] } : b)) }) as never);
    p.st().selectFlow({ sets: [p.set], steps: [] });
    const HOLDS = "a set that holds its molecules itself cannot be cut, as a copy does not carry them";
    await act(() => p.clip.cut());
    run(p);
    p.st().selectFlow({ sets: [p.set], steps: [p.step] });
    await act(() => p.clip.cut());
    expect(p.things()).toEqual(FULL);
    expect(await board()).toBe("before");
    expect(p.said).toEqual([`Nothing to cut: ${HOLDS}.`, `Nothing to cut: a step that is running cannot be cut, and ${HOLDS}.`]);
  });
});

describe("a cut on a clipboard that takes no picture", () => {
  const alone: [string, (s: EditorState) => void, Partial<Drawn>][] = [
    ["an arrow", (s) => s.selectArrows([s.addArrow(0, 400)]), { arrows: [expect.objectContaining({ x: 0, y: 400 })] as never }],
    ['a "+"', (s) => s.selectPluses([s.addPlus(0, 400)]), { pluses: [expect.objectContaining({ x: 0, y: 400 })] as never }],
  ];
  it.each(alone)("leaves %s on it for Meno: pasted, it is there again", async (_what, add, holds) => {
    const p = await page();
    add(p.st());
    held.refusesPictures = true;
    const count = () => p.st().arrows.length + p.st().pluses.length;
    expect(count()).toBe(1);
    await act(() => p.clip.cut());
    expect(p.said).toEqual([PICTURE_NOT_COPIED]);
    expect(count()).toBe(0);
    expect(await board()).toMatchObject(holds);
    await act(() => p.clip.paste({ x: 50, y: 50 }));
    expect(count()).toBe(1);
  });

  it("each kind of thing, alone, is written for Meno", () => {
    const kinds = ["arrows", "pluses", "captions", "pictures", "pdfs", "sheets", "slides", "shapes", "inks", "cycles"] as const;
    for (const kind of kinds) expect([kind, clipItems({ atoms: [], bonds: [], [kind]: [{ id: 1 }] } as unknown as Drawn).map((i) => i.flavor)]).toEqual([kind, ["meno"]]);
    expect(clipItems({ atoms: [], bonds: [] })).toEqual([]);
  });
});

describe("a cut of an arrow on the atoms, selected alone", () => {
  it("takes an electron arrow, and leaves the structure its number", async () => {
    const p = await page();
    p.st().selectAlone("push", p.st().addPush({ atom: p.o }, { atom: p.c1 }, false));
    // (every atom of ethanol the ends of arrows: the whole of it copied, and its number with it)
    const other = p.st().addPush({ atom: p.c2 }, { atom: p.c1 }, false);
    p.store.setState((s) => ({ selPushes: new Set([...s.selPushes, other]) }));
    await act(() => p.clip.cut());
    expect(p.st().relations).toEqual([]);
    expect(p.things()).toEqual(FULL);
    expect((await board()) as Drawn).toMatchObject({ atoms: [{}, {}, {}], relations: [{}, {}] });
  });

  it("takes an arrow between atoms, and leaves the reaction arrow and the \"+\" that lie between them", async () => {
    const p = await page();
    const far = p.st().addAtom(20 * L, 0, "N");
    const [arrow, plus] = [p.st().addArrow(10 * L, 0), p.st().addPlus(16 * L, 0)];
    p.st().selectAlone("push", p.st().addLink({ atom: p.o }, { atom: far }));
    await act(() => p.clip.cut());
    expect(p.st().relations).toEqual([]);
    expect([p.st().arrows.map((a) => a.id), p.st().pluses.map((x) => x.id)]).toEqual([[arrow], [plus]]);
    expect(p.st().model.atoms).toHaveLength(4);
    // (selected themselves, they go with it)
    p.doc.undo();
    p.st().selectAlone("push", p.st().relations[0].id);
    p.st().selectArrows([arrow], true);
    await act(() => p.clip.cut());
    expect([p.st().relations.length, p.st().arrows.length, p.st().pluses.length]).toEqual([0, 0, 1]);
  });

  it("takes a bond alone, and leaves what lies about it", async () => {
    const p = await page();
    const bond = p.st().model.bonds.find((b) => b.a === p.c2 || b.b === p.c2)!;
    p.st().addPlus(L / 2, 1);
    p.st().setSel({ atoms: new Set(), bonds: new Set([bond.id]) });
    await act(() => p.clip.cut());
    expect(p.st().pluses).toHaveLength(1);
    expect(p.st().captions.map((c) => c.text)).toEqual(["7"]);
  });

  it("the one bond of two carbons takes both, with the number they have - as Delete does - and pasted, all are there again", async () => {
    for (const how of ["cut", "deleted"] as const) {
      const p = await page();
      const a = p.st().addAtom(0, 600, "C");
      p.st().addAtomBonded(a, L, 600, "C", 1);
      p.st().addCaption("8", L / 2, 600 - 2 * L, undefined, undefined, undefined, undefined, { of: { atom: a } });
      p.st().setSel({ atoms: new Set(), bonds: new Set([p.st().model.bonds.find((b) => b.a === a || b.b === a)!.id]) });
      if (how === "cut") await act(() => p.clip.cut());
      else p.st().deleteSelection();
      expect(p.things()).toEqual(FULL);
      expect(p.said).toEqual([]);
      if (how === "deleted") continue;
      expect(await board()).toMatchObject({ atoms: [{}, {}], captions: [{ text: "8" }] });
      await act(() => p.clip.paste({ x: 0, y: 900 }));
      expect(p.things()).toEqual({ ...FULL, atoms: 5, words: ["7", "8"] });
    }
  });
});

describe("a step that has run three times, copied and cut", () => {
  const at = (h: number, m: number) => new Date(2026, 9, 22, h, m).getTime();
  const jobOf = (h: number, m: number) => `conformers-${h}-${m}-0000cafe`;
  /** A run that gave `n` molecules, each named after it and drawn as `of`. */
  const run = (h: number, m: number, n: number, more: Partial<StepRunKept> = {}, of: object = {}): StepRunKept => ({
    at: at(h, m),
    ok: true,
    said: `${n} found`,
    input: "k",
    took: 60,
    kind: "conformers",
    jobs: [jobOf(h, m)],
    results: { molecules: Array.from({ length: n }, (_, k) => ({ atoms: WATER.atoms, bonds: WATER.bonds, name: `${h}:${m} ${k + 1}`, ...of }) as never), rest: [], holds: "molecules" },
    ...more,
  });
  /** The page, its step run at 14:30 (3 molecules, on the page), at 14:02 (2, kept) and at 13:00 (1). */
  async function ranPage() {
    const p = await page();
    const drawn = { drawnFrom: [p.o, null], drawnAs: undefined };
    p.doc.edit("runs", (d) => withStepRuns(d, p.step, [run(14, 30, 3), run(14, 2, 2, { keep: true }, drawn), run(13, 0, 1)]));
    await act(async () => p.st().showRun(p.step, 0));
    const step = (id = p.step) => p.st().steps.find((x) => x.id === id);
    expect([step()!.ran!.at, step()!.runs!.map((r) => r.at), p.st().molecules3d.length]).toEqual([at(14, 30), [at(14, 2), at(13, 0)], 4]);
    return { ...p, step, id: p.step };
  }
  const counted = (runs: readonly StepRunKept[] | undefined) => runs?.map((r) => [new Date(r.at).getHours() * 100 + new Date(r.at).getMinutes(), r.results?.molecules.length, !!r.keep, r.jobs]);
  const ALL = [
    [1430, 3, false, [jobOf(14, 30)]],
    [1402, 2, true, [jobOf(14, 2)]],
    [1300, 1, false, [jobOf(13, 0)]],
  ];

  it("cut alone, takes its runs along with what each gave: pasted, it has not run, lists them all, and shows any again", async () => {
    const p = await ranPage();
    p.st().selectFlow({ sets: [], steps: [p.id] });
    await act(() => p.clip.cut());
    expect(p.said).toEqual([]);
    expect(p.st().steps).toEqual([]);
    const record = (await board()) as Drawn;
    expect(counted(record.flow!.steps[0].runs)).toEqual(ALL);
    await act(() => p.clip.paste({ x: 0, y: 2000 }));
    const pasted = p.st().steps[0];
    expect([p.st().steps.length, pasted.ran, pasted.running, counted(pasted.runs)]).toEqual([1, undefined, undefined, ALL]);
    // (its card's rows: none is shown, each is asked for by its own place)
    expect(runRows(pasted).map((r) => [r.said, r.index, r.keep])).toEqual([["3 found", 0, false], ["2 found", 1, true], ["1 found", 2, false]]);
    await act(async () => p.st().showRun(pasted.id, 1));
    const now = p.st().steps[0];
    expect([now.ran!.at, now.ran!.keep, now.runs!.map((r) => r.at)]).toEqual([at(14, 2), true, [at(14, 30), at(13, 0)]]);
    const out = p.st().sets.find((b) => b.made?.step === now.id && b.made.exit === "out")!;
    expect(setMolecules(p.doc.getState(), out).map((m) => m.name)).toEqual(["14:2 1", "14:2 2"]);
    // (kept by its row's own place)
    p.st().keepRunOf(now.id, 1, true);
    expect(p.st().steps[0].runs!.map((r) => !!r.keep)).toEqual([false, true]);
  });

  it("pasted, its card names each run by when it was, none of them the one shown", async () => {
    const p = await ranPage();
    const rows = (id: number) => runRows(p.step(id)!).map((r) => [r.name, r.index]);
    const names = runRows(p.step()!).map((r) => r.name);
    expect(new Set(names).size).toBe(3);
    expect(rows(p.id)).toEqual(names.map((n, i) => [n, i - 1]));
    p.st().selectFlow({ sets: [], steps: [p.id] });
    p.st().pasteModel(partTaken(p.st())!.part);
    const pasted = p.st().steps.find((x) => x.id !== p.id)!.id;
    expect(rows(pasted)).toEqual(names.map((n, i) => [n, i]));
  });

  it("one undo of the cut brings it back as it was", async () => {
    const p = await ranPage();
    const was = p.doc.getState();
    p.st().selectFlow({ sets: [], steps: [p.id] });
    await act(() => p.clip.cut());
    p.doc.undo();
    expect(p.doc.getState().steps).toEqual(was.steps);
  });

  it("copied, stays as it is; what a run gave is the pasted drawing's where that was copied with it, and no drawing's where it was not", async () => {
    for (const withDrawing of [true, false]) {
      const p = await ranPage();
      const was = p.doc.getState().steps;
      p.st().selectFlow({ sets: [], steps: [p.id] });
      if (withDrawing) p.st().setSel({ atoms: new Set([p.c1, p.c2, p.o]), bonds: new Set(p.st().model.bonds.map((b) => b.id)) });
      const next = p.doc.getState().nextId;
      await act(async () => void (await p.clip.copy()));
      await act(() => p.clip.paste({ x: 0, y: 2000 }));
      expect(p.st().steps.find((x) => x.id === p.id)).toEqual(was![0]);
      const pasted = p.st().steps.find((x) => x.id !== p.id)!;
      const [first] = pasted.runs![1].results!.molecules;
      const o = p.st().model.atoms.find((a) => a.id >= next && a.el === "O");
      if (!withDrawing) expect([o, "drawnFrom" in first]).toEqual([undefined, false]);
      else expect([first.drawnFrom, linkOf(first as never, p.st().model)]).toEqual([[o!.id, null], "live"]);
      expect(counted(pasted.runs)).toEqual(ALL);
    }
  });

  it("that last did nothing - refused before it began - carries its earlier runs alone", async () => {
    const p = await ranPage();
    p.doc.edit("refused", (d) => ({ ...d, steps: d.steps!.map((x) => ({ ...x, ran: { at: at(15, 0), ok: false, said: "Nothing comes into it", input: "" } })) }) as never);
    p.st().selectFlow({ sets: [], steps: [p.id] });
    await act(async () => void (await p.clip.copy()));
    expect(counted(((await board()) as Drawn).flow!.steps[0].runs)).toEqual(ALL.slice(1));
  });

  it("that came to its end while the cut was written stays: that run is not on the clipboard", async () => {
    const p = await ranPage();
    p.st().selectFlow({ sets: [], steps: [p.id] });
    const taken = partTaken(p.st())!;
    const before = p.st();
    p.doc.edit("ran again", (d) => ({ ...d, steps: d.steps!.map((x) => ({ ...x, ran: { ...x.ran!, at: at(15, 0) } })) }) as never);
    expect(cutLands(taken, before, p.st()).stay).toBe(1);
  });

  it("one of whose earlier runs was kept while the cut was written stays: it is not kept on the clipboard", async () => {
    const p = await ranPage();
    p.st().selectFlow({ sets: [], steps: [p.id] });
    const taken = partTaken(p.st())!;
    const before = p.st();
    p.st().keepRunOf(p.id, 1, true);
    expect(p.step()!.runs!.map((r) => !!r.keep)).toEqual([true, true]);
    expect(cutLands(taken, before, p.st()).stay).toBe(1);
  });

  it("goes without its runs into the record a picture carries, and into a step a procedure keeps", async () => {
    const p = await ranPage();
    p.st().selectFlow({ sets: [], steps: [p.id] });
    const { part } = partTaken(p.st())!;
    expect(readRecord(recordText(part))!.flow!.steps[0].runs).toHaveLength(3);
    const { record } = laidOut(part, p.st(), styleOf(p.st().docStyle));
    expect(readRecord(record)!.flow!.steps[0]).toMatchObject({ kind: "conformers" });
    expect(record).not.toContain("0000cafe");
    expect(JSON.stringify(partsOf(p.st(), new Set(), new Set([p.id])))).not.toContain("0000cafe");
  });
});

describe("a text's sheet, copied and pasted", () => {
  const sizes = (s: EditorState) => s.texts.map((t) => pointOf(t) / pointFor(styleOf(s.docStyle).bondLengthPt));

  it("is as large as it was, on its own page and on one of another style", async () => {
    const [a, b] = [await page(), await page()];
    a.st().setDocumentStyle({ preset: "rsc", changes: {} });
    const bonds = [a, b].map((p) => styleOf(p.st().docStyle).bondLengthPt);
    expect(bonds[0]).not.toBe(bonds[1]);
    a.st().addTexts([{ name: "notes.txt", text: "Dry the solvent first.", point: pointFor(bonds[0]) }], { x: 300, y: 300 });
    a.st().selectTexts([a.st().texts[0].id]);
    expect(sizes(a.st())).toEqual([1]);
    await act(async () => void (await a.clip.copy()));
    await act(() => a.clip.paste({ x: 0, y: 900 }));
    expect(sizes(a.st())).toEqual([1, 1]);
    await act(() => b.clip.paste({ x: 0, y: 900 }));
    expect(sizes(b.st())).toEqual([expect.closeTo(1, 9)]);
  });
});
