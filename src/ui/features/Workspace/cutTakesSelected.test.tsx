import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import type { ClipItem } from "../../../lib/clipboard";
import { NOMINAL_BOND_LENGTH as L } from "../../../lib/chem/acs";
import { pointFor, pointOf } from "../../../lib/pdf/layout";
import { styleOf } from "../../../lib/chem/style";
import { connectStoreToDocument, storeOf } from "./store";
import type { Drawn, EditorState } from "./store/types";
import { addMolecule3d, createWorkspaceDocument } from "./document";
import { selecting } from "./conversation/oneThing";
import { clipItems, readRecord } from "./utils/copyPaste";
import { partTaken } from "./utils/partTaken";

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
const { NOTHING_TO_CUT, useClipboardActions } = await import("./clipboardActions");
const { PICTURE_NOT_COPIED } = await import("./picture");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  held.refusesPictures = false;
  for (const u of unmounts.splice(0)) await u();
});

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
