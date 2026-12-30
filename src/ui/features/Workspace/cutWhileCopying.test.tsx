import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import type { ClipItem } from "../../../lib/clipboard";
import { NOMINAL_BOND_LENGTH as L } from "../../../lib/chem/acs";
import { connectStoreToDocument, storeOf } from "./store";
import { addMolecule3d, createWorkspaceDocument, type WorkspaceDocument } from "./document";
import { readRecord } from "./utils/copyPaste";
import { partTaken } from "./utils/partTaken";
import { ringsOf } from "./utils/rings";
import { signatureOf } from "./utils/drawnLink";
import type { ArrowAtomMap } from "./store/types";
import { structuresOf } from "./workflow/entries";
import { selectionMover, selectionMoving } from "./utils/dragSelection";
import "../../../testing/exportingThere";

// A cut takes off the page only what the clipboard was given (docs/EDITOR-2D.md, *Copy, cut and paste*). The known answer of each case is
// what is on the page and what the clipboard holds: nothing cut is on neither. The hook mounted in a renderer that draws nothing, as the
// page runs it; the pictures of a copy and the writes to the clipboard wait here until the test lets them go on.

const held = vi.hoisted(() => ({ pictures: [] as (() => void)[], holdPictures: false, writes: [] as (() => void)[], holdWrites: false, refuse: (_items: readonly { flavor: string; text?: string }[]): boolean => false, png: false, button: false }));
vi.mock("./components/buttonHeld", async (actual) => ({ ...(await actual<typeof import("./components/buttonHeld")>()), buttonHeld: () => held.button }));
vi.mock("./picture", async (actual) => ({
  ...(await actual<typeof import("./picture")>()),
  pictureItems: async () => {
    if (held.holdPictures) await new Promise<void>((go) => held.pictures.push(go));
    return held.png ? [{ flavor: "png", bytes: new Uint8Array([1]) }] : [];
  },
}));
vi.mock("../../../lib/clipboard", async (actual) => {
  const real = await actual<typeof import("../../../lib/clipboard")>();
  return {
    ...real,
    writeClipboard: async (items: ClipItem[]) => {
      if (held.holdWrites) await new Promise<void>((go) => held.writes.push(go));
      if (held.refuse(items as never)) throw new Error("the clipboard is in use");
      return real.writeClipboard(items);
    },
  };
});
const { readClipboard, writeClipboard } = await import("../../../lib/clipboard");
const { changedNotCut, useClipboardActions } = await import("./clipboardActions");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  Object.assign(held, { pictures: [], holdPictures: false, writes: [], holdWrites: false, refuse: () => false, png: false, button: false });
  for (const u of unmounts.splice(0)) await u();
});

/** A page with a structure of two atoms, words and a text's sheet; nothing selected, *before* on the clipboard. */
async function page() {
  const doc = createWorkspaceDocument();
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
  st().addBondedPair({ x: 0, y: 0 }, { x: L, y: 0 });
  st().addCaption("reflux, 2 h", 0, 200);
  st().addTexts([{ name: "notes.txt", text: "Dry the solvent first." }], { x: -400, y: 0 });
  st().clearSel();
  await writeClipboard([{ flavor: "text", text: "before" }]);
  return { doc, store, st, said, clip: out.clip! };
}
type Page = Awaited<ReturnType<typeof page>>;
/** The two atoms, and the bond between them, selected. */
const structure = ({ st }: Page) => {
  const [bond] = st().model.bonds;
  st().setSel({ atoms: new Set([bond.a, bond.b]), bonds: new Set([bond.id]) });
};
/** What the clipboard holds: Meno's record, or plain text. */
const board = async () => {
  const record = (await readClipboard(["meno"]))?.text;
  return record ? readRecord(record)! : (await readClipboard(["text"]))?.text;
};
const turn = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const goOn = async (waiting: "pictures" | "writes") => {
  held[waiting === "pictures" ? "holdPictures" : "holdWrites"] = false;
  for (const go of held[waiting].splice(0)) go();
  await turn();
};

describe("Cut with another copy begun before its own is on the clipboard", () => {
  it("a Copy as SMILES that is refused: the cut is written, and goes", async () => {
    const p = await page();
    // (a bond to the middle of atoms with no star of its own has no SMILES)
    p.doc.edit("ring bond", (d) => ({ ...d, model: { ...d.model, atoms: [...d.model.atoms, { id: 90, el: "Fe", x: 300, y: 300, r: 0.9 }, { id: 91, el: "C", x: 320, y: 300, r: 0.9 }], bonds: [...d.model.bonds, { id: 92, a: 90, b: 91, order: 1 as const, endpoints: [91] }] }, nextId: 100 }) as never);
    held.holdPictures = true;
    structure(p);
    const cut = p.clip.cut();
    p.st().clearSel();
    p.st().setSel({ atoms: new Set([90, 91]), bonds: new Set([92]) });
    await act(() => p.clip.copySmiles());
    await goOn("pictures");
    await act(() => cut);
    expect(p.said).toEqual(["Copy as SMILES: a bond to the middle of several atoms has a SMILES only where a metal is bound to all of them."]);
    expect(await board()).toMatchObject({ atoms: [{ x: 0, y: 0 }, { x: L, y: 0 }], bonds: [{ order: 1 }] });
    expect(p.st().model.atoms.map((a) => a.id)).toEqual([90, 91]);
  });

  it("a copy that took its place on the clipboard: the cut goes, as one written and copied over", async () => {
    const p = await page();
    held.holdPictures = true;
    structure(p);
    const cut = p.clip.cut();
    p.st().clearSel();
    p.st().selectTexts([p.st().texts[0].id]);
    await act(() => p.clip.copy());
    await goOn("pictures");
    await act(() => cut);
    expect(await board()).toMatchObject({ atoms: [], sheets: [{ text: "Dry the solvent first." }] });
    expect([p.st().model.atoms.length, p.st().texts.length]).toEqual([0, 1]);
    expect(p.said).toEqual([]);
  });

  it.each(["a copy", "a Copy as SMILES"])("%s the clipboard refuses: nothing was put there, and the cut leaves everything on the page", async (which) => {
    const p = await page();
    held.holdPictures = true;
    structure(p);
    p.st().selectCaptions([p.st().captions[0].id], true);
    const cut = p.clip.cut();
    held.refuse = () => true;
    p.st().clearSel();
    if (which === "a copy") p.st().selectTexts([p.st().texts[0].id]);
    else structure(p);
    await act(() => (which === "a copy" ? p.clip.copy() : p.clip.copySmiles()).then(() => undefined));
    await goOn("pictures");
    await act(() => cut);
    expect(await board()).toBe("before");
    expect([p.st().captions.length, p.st().texts.length, p.st().model.atoms.length]).toEqual([1, 1, 2]);
    expect(p.said).toEqual([`${which === "a copy" ? "Copy" : "Copy as SMILES"} failed: the clipboard is in use`]);
  });
});

describe("Cut with a copy begun since, its own pictures refused by the clipboard", () => {
  it("writes nothing over that copy: both cuts go, and the clipboard holds the later", async () => {
    const p = await page();
    const [words] = p.st().captions;
    Object.assign(held, { png: true, holdWrites: true, refuse: (items: readonly { flavor: string }[]) => items.some((i) => i.flavor === "png") });
    structure(p);
    const first = p.clip.cut();
    await turn();
    held.png = false;
    p.st().clearSel();
    p.st().selectCaptions([words.id]);
    const second = p.clip.cut();
    await turn();
    // (the first write refused only once the second is on the clipboard)
    held.writes.splice(1, 1)[0]();
    await turn();
    await goOn("writes");
    await act(() => Promise.all([first, second]).then(() => undefined));
    expect(await board()).toMatchObject({ atoms: [], captions: [{ text: "reflux, 2 h" }] });
    expect([p.st().model.atoms.length, p.st().captions.length]).toEqual([0, 0]);
    expect(p.said).toEqual([]);
  });
});

describe("Cut with what it takes changed while its copy is being made", () => {
  it("words typed in: they stay as they are now, and that is said; the rest goes; cut again, they go", async () => {
    const p = await page();
    const [words] = p.st().captions;
    structure(p);
    p.st().selectCaptions([words.id], true);
    held.holdPictures = true;
    const cut = p.clip.cut();
    p.st().updateCaption(words.id, { text: "reflux, 3 h" });
    await goOn("pictures");
    await act(() => cut);
    expect(p.st().captions.map((c) => c.text)).toEqual(["reflux, 3 h"]);
    expect(p.st().model.atoms).toEqual([]);
    expect(await board()).toMatchObject({ atoms: [{ x: 0 }, { x: L }], captions: [{ text: "reflux, 2 h" }] });
    expect(p.said).toEqual([changedNotCut(1)]);
    await act(() => p.clip.cut());
    expect(p.st().captions).toEqual([]);
    expect(await board()).toMatchObject({ captions: [{ text: "reflux, 3 h" }] });
  });

  it.each([
    ["a bond of it made double", (s: ReturnType<Page["st"]>) => s.setBondOrder(s.model.bonds[0].id, 2)],
    ["an atom of it moved", (s: ReturnType<Page["st"]>) => s.moveAtom(s.model.atoms[1].id, 2 * L, L)],
  ])("a structure, %s during the write itself: it stays as it is now", async (_said, change) => {
    const p = await page();
    structure(p);
    held.holdWrites = true;
    const cut = p.clip.cut();
    await turn();
    const was = p.st().model;
    change(p.st());
    const now = p.st().model;
    expect(now).not.toEqual(was);
    await goOn("writes");
    await act(() => cut);
    expect(p.st().model).toEqual(now);
    expect(p.said).toEqual([changedNotCut(1)]);
  });

  it("two structures, a bond drawn from the one to a new atom: it stays whole, the other goes", async () => {
    const p = await page();
    p.st().addBondedPair({ x: 0, y: 500 }, { x: L, y: 500 });
    const [a, , c, d] = p.st().model.atoms.map((x) => x.id);
    p.st().setSel({ atoms: new Set(p.st().model.atoms.map((x) => x.id)), bonds: new Set(p.st().model.bonds.map((b) => b.id)) });
    held.holdPictures = true;
    const cut = p.clip.cut();
    p.doc.edit("bond", (x) => ({ ...x, model: { ...x.model, atoms: [...x.model.atoms, { ...x.model.atoms[0], id: 90, x: -L }], bonds: [...x.model.bonds, { ...x.model.bonds[0], id: 91, a, b: 90 }] }, nextId: 100 }));
    await goOn("pictures");
    await act(() => cut);
    expect(p.st().model.atoms.map((x) => x.id)).not.toEqual(expect.arrayContaining([c]));
    expect(p.st().model.atoms.map((x) => x.id)).not.toEqual(expect.arrayContaining([d]));
    expect([p.st().model.atoms.length, p.st().model.bonds.length]).toEqual([3, 2]);
    expect(p.said).toEqual([changedNotCut(1)]);
  });

  it("a structure pointed at, one atom of it deleted: the other stays, and that is said", async () => {
    const p = await page();
    const [a, b] = p.st().model.atoms.map((x) => x.id);
    // (an oxygen: a carbon left with no bonds goes with the last of them)
    p.doc.edit("oxygen", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((x) => (x.id === b ? { ...x, el: "O" } : x)) } }));
    p.store.setState({ hovered: { atomId: a, bondId: null } });
    held.holdPictures = true;
    const cut = p.clip.cut();
    p.st().deleteNamed({ atoms: [a] });
    await goOn("pictures");
    await act(() => cut);
    expect(p.st().model.atoms.map((x) => x.id)).toEqual([b]);
    expect(p.said).toEqual([changedNotCut(1)]);
  });

  it.each(["words", "a label"])("%s open to be written in: they stay, what is written in them with them, and that is said", async (which) => {
    const p = await page();
    const [words] = p.st().captions;
    const [atom] = p.st().model.atoms;
    structure(p);
    p.st().selectCaptions([words.id], true);
    held.holdWrites = true;
    const cut = p.clip.cut();
    await turn();
    if (which === "words") p.st().setCaptionEdit({ id: words.id, at: { x: words.x, y: words.y } });
    else p.st().beginLabelEdit(atom.id);
    await goOn("writes");
    await act(() => cut);
    expect([p.st().model.atoms.length, p.st().captions.length]).toEqual(which === "words" ? [0, 1] : [2, 0]);
    expect(p.said).toEqual([changedNotCut(1)]);
  });

  it("words cut with the pointer over a structure, the key pressed twice: the words go, the structure stays, nothing said", async () => {
    const p = await page();
    p.st().selectCaptions([p.st().captions[0].id]);
    p.store.setState({ hovered: { atomId: p.st().model.atoms[0].id, bondId: null } });
    held.holdWrites = true;
    const cuts = [p.clip.cut(), p.clip.cut()];
    await turn();
    await goOn("writes");
    await act(() => Promise.all(cuts).then(() => undefined));
    expect([p.st().model.atoms.length, p.st().captions.length]).toEqual([2, 0]);
    expect(p.said).toEqual([]);
  });

  it("something else changed, or something else selected: the cut goes", async () => {
    const p = await page();
    structure(p);
    held.holdWrites = true;
    const cut = p.clip.cut();
    await turn();
    p.st().editText(p.st().texts[0].id, "Dry the solvent twice.");
    p.st().clearSel();
    p.st().selectCaptions([p.st().captions[0].id]);
    await goOn("writes");
    await act(() => cut);
    expect([p.st().model.atoms.length, p.st().texts.length, p.st().captions.length]).toEqual([0, 1, 1]);
    expect(p.said).toEqual([]);
  });

  it("a mark and a wire selected with what they are of, which changed: that it stays is said, and nothing of them", async () => {
    const p = await page();
    const { st } = p;
    const set = st().addSet({ x0: 600, y0: 600, x1: 640, y1: 640 });
    const step = st().addStep("conformers", "sketchkit", 700, 600);
    st().connect({ set }, step);
    const [{ a }] = st().model.bonds;
    held.holdWrites = true;
    structure(p);
    st().selectMarks([`stereo:${a}`], true);
    st().selectFlow({ sets: [set], steps: [] }, true);
    st().selectWires([st().wires[0].id], true);
    const cut = p.clip.cut();
    await turn();
    p.doc.edit("oxygen, and a name", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((x) => (x.id === a ? { ...x, el: "O" } : x)) }, sets: d.sets!.map((b) => (b.id === set ? { ...b, name: "Kept" } : b)) }));
    await goOn("writes");
    await act(() => cut);
    expect([st().model.atoms.length, st().sets.some((b) => b.id === set), st().wires.length]).toEqual([2, true, 1]);
    expect(p.said).toEqual([changedNotCut(2)]);
  });

  it("a mark and a wire selected with other things, deleted meanwhile: nothing is said of them", async () => {
    const p = await page();
    const { st } = p;
    const set = st().addSet({ x0: 600, y0: 600, x1: 640, y1: 640 });
    const step = st().addStep("conformers", "sketchkit", 700, 600);
    st().connect({ set }, step);
    const [{ a }] = st().model.bonds;
    held.holdWrites = true;
    st().selectCaptions([st().captions[0].id]);
    st().selectMarks([`stereo:${a}`], true);
    st().selectWires([st().wires[0].id], true);
    const cut = p.clip.cut();
    await turn();
    p.doc.edit("deleted", (d) => ({ ...d, model: { atoms: [], bonds: [] }, wires: [] }));
    await goOn("writes");
    await act(() => cut);
    expect([st().captions.length, st().wires.length]).toEqual([0, 0]);
    expect(p.said).toEqual([]);
  });

  it("a molecule in 3D: turned meanwhile, it goes; an atom of it changed, it stays", async () => {
    const water = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 as const }], at: { x: 0, y: 500 } };
    for (const change of ["turned", "changed"] as const) {
      const p = await page();
      p.doc.edit("add", (d) => addMolecule3d(d, water));
      const { id } = p.st().molecules3d[0];
      p.st().selectMolecules3d([id]);
      held.holdPictures = true;
      const cut = p.clip.cut();
      if (change === "turned") p.st().setTurn3d(id, [0, 0, 1, 0]);
      else p.doc.edit("element", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => ({ ...m, atoms: [{ ...m.atoms[0], el: "S" }, m.atoms[1]] })) }));
      await goOn("pictures");
      await act(() => cut);
      expect(p.st().molecules3d.map((m) => m.atoms[0].el)).toEqual(change === "turned" ? [] : ["S"]);
      expect(p.said).toEqual(change === "turned" ? [] : [changedNotCut(1)]);
    }
  });

  it("two molecules in 3D: one whose search has found another conformer since stays; one only drawn in another look goes", async () => {
    const water = (y: number) => ({ atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 as const }], at: { x: 0, y } });
    const p = await page();
    p.doc.edit("add", (d) => addMolecule3d(addMolecule3d(d, water(500)), water(900)));
    const [searched, looked] = p.st().molecules3d;
    p.st().selectMolecules3d([searched.id, looked.id]);
    held.holdPictures = true;
    const cut = p.clip.cut();
    p.doc.amend((d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => (m.id === searched.id ? { ...m, frames: [[0, 0, 0, 0.96, 0, 0], [0, 0, 0, 0, 0.96, 0]] } : { ...m, look: "sticks" })) }) as never);
    await goOn("pictures");
    await act(() => cut);
    expect(p.st().molecules3d.map((m) => m.id)).toEqual([searched.id]);
    expect(p.said).toEqual([changedNotCut(1)]);
  });

  // (what is known of any order: nothing goes but what a cut had taken so, wherever it was moved to since; nothing a cut took stays without
  //  a word, nor is anything said to have changed where nothing but cuts and moves was done; and a cut is one step)
  it("forty random orders of cutting, copying, editing, moving, deleting and undoing: nothing lost, nothing left unsaid", async () => {
    const wrong: string[] = [];
    let landed = 0;
    let saidSo = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let n = seed;
      const random = () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
      const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)];
      const p = await page();
      const { st } = p;
      const [one] = st().model.atoms;
      wordsOn(p, "2a", { atom: one.id });
      st().addBondedPair({ x: 0, y: 500 }, { x: L, y: 500 });
      st().addCaption("filter", 0, 800);
      st().addArrow(0, 1000, 0, 3 * L);
      p.doc.edit("add", (d) => addMolecule3d(d, water(1500)));
      const [mol] = st().molecules3d;
      wordsOn(p, "0.0", { molecule: mol.id }, 1480);
      /** Each thing on the page, by what it is, as it is, but for where it is: of an atom, where its neighbours are from it. */
      const things = () => {
        const { atoms, bonds } = st().model;
        const all: [string, { id: number; x?: number; y?: number; at?: object }[]][] = [["atom", atoms], ["bond", bonds], ["words", st().captions], ["arrow", st().arrows], ["3d", st().molecules3d]];
        const at = new Map(atoms.map((x) => [x.id, x]));
        const near = (id: number) => bonds.flatMap((b) => (b.a === id || b.b === id ? [[b.a, b.b, ...[at.get(b.b)!.x - at.get(b.a)!.x, at.get(b.b)!.y - at.get(b.a)!.y].map((d) => Math.round(d * 1e4))]] : []));
        return new Map(all.flatMap(([kind, xs]) => xs.map(({ x: _x, y: _y, at: _at, ...rest }) => [`${kind} ${rest.id}`, JSON.stringify([Object.entries(rest).sort(), kind === "atom" ? near(rest.id) : 0])] as [string, string])));
      };
      const select = () => {
        st().clearSel();
        p.store.setState({ hovered: { atomId: null, bondId: null } });
        const { atoms, bonds } = st().model;
        const what = random();
        if (what < 0.3 && atoms.length) p.store.setState({ hovered: { atomId: pick(atoms).id, bondId: null } });
        else if (what < 0.8 && atoms.length > 1) {
          const { a, b } = bonds.length ? pick(bonds) : { a: atoms[0].id, b: atoms[1].id };
          st().setSel({ atoms: new Set([a, b]), bonds: new Set(bonds.filter((x) => x.a === a && x.b === b).map((x) => x.id)) });
        }
        if (random() < 0.5 && st().captions.length) st().selectCaptions([pick(st().captions).id], true);
        if (random() < 0.3 && st().arrows.length) st().selectArrows([st().arrows[0].id], true);
        if (random() < 0.3 && st().molecules3d.length) p.store.setState({ sel3d: new Set([st().molecules3d[0].id]) });
      };
      const trail: string[] = [];
      let edits = 0;
      const waiting: number[] = [];
      const cuts: { ids: string[]; as: Map<string, string> }[] = [];
      const running: Promise<unknown>[] = [];
      const cut = () => {
        const taken = partTaken(st());
        const { atoms = [], bonds = [], captions = [], arrows = [] } = taken?.cut ?? taken?.part ?? {};
        const ids = [...atoms.map((x) => `atom ${x.id}`), ...bonds.map((x) => `bond ${x.id}`), ...captions.map((x) => `words ${x.id}`), ...arrows.map((x) => `arrow ${x.id}`), ...(taken?.ids3d ?? []).map((id) => `3d ${id}`)];
        cuts.push({ ids, as: things() });
        // (what is said since is this cut's, or one's that waited already: nothing edited since the first of those)
        const [said, edited] = [p.said.length, waiting.length ? waiting[0] : edits];
        waiting.push(edited);
        running.push(p.clip.cut().then(() => {
          const now = things();
          const left = ids.filter((k) => now.has(k));
          waiting.shift();
          const told = p.said.slice(said).some((s) => s.includes("left on the page"));
          if (left.length && !told) wrong.push(`${seed}: ${left} left without a word: ${trail}`);
          if (told) saidSo++;
          if (told && edits === edited) wrong.push(`${seed}: said changed, unchanged: ${trail}`);
        }));
      };
      const real = st().deleteDrawn;
      p.store.setState({ deleteDrawn: (part, molecules) => {
        const before = things();
        const depth = p.doc.history().undoDepth;
        const left = real(part, molecules);
        const after = things();
        landed++;
        for (const [k, v] of before) if (!after.has(k) && !cuts.some((c) => c.ids.includes(k) && c.as.get(k) === v)) wrong.push(`${seed}: ${k} gone, as no cut had taken it: ${trail}`);
        if (p.doc.history().undoDepth !== depth + 1) wrong.push(`${seed}: ${p.doc.history().undoDepth - depth} steps: ${trail}`);
        return left;
      } });
      Object.assign(held, { holdPictures: true, holdWrites: true });
      const editing = (f: () => unknown) => () => (edits++, f());
      const does: Record<string, () => unknown> = {
        select,
        cut,
        copy: () => running.push(p.clip.copy()),
        smiles: () => running.push(p.clip.copySmiles()),
        "delete": editing(() => st().deleteSelection()),
        undo: editing(() => p.doc.undo()),
        redo: editing(() => p.doc.redo()),
        "move an atom": editing(() => st().model.atoms.length && st().moveAtom(pick(st().model.atoms).id, random() * 50, random() * 50)),
        type: editing(() => st().captions.length && st().updateCaption(pick(st().captions).id, { text: `${random()}` })),
        "put words on it": editing(() => st().model.atoms.length && wordsOn(p, "new", { atom: pick(st().model.atoms).id })),
        "put words on the molecule": editing(() => st().molecules3d.length && wordsOn(p, "new", { molecule: mol.id }, 1490)),
        "find a conformer": editing(() => st().molecules3d.length && st().learnMolecule3d(mol.id, (m) => ({ ...m, energies: [-random()] }) as never)),
        "move words": () => st().captions.length && st().updateCaption(pick(st().captions).id, { x: 50 * random(), y: 300 }),
        "move a structure": () => st().model.atoms.length && st().moveDrawn(new Set(pick(structuresOf(st().model))), { x: 40 * random(), y: 40 * random() }),
        "move the selection": () => selectionMover(p.store, `drag ${random()}`).to(random(), 7),
        pictures: () => held.pictures.shift()?.(),
        writes: () => held.writes.shift()?.(),
      };
      select();
      await act(async () => cut());
      for (let i = 0; i < 9; i++) {
        const what = pick([...Object.keys(does), "pictures", "writes"]);
        trail.push(what);
        await act(async () => void does[what]());
        await turn();
      }
      Object.assign(held, { holdPictures: false, holdWrites: false });
      for (let k = 0; k < 4; k++) await goOn("pictures").then(() => goOn("writes"));
      await act(() => Promise.all(running).then(() => undefined));
      for (const u of unmounts.splice(0)) await u();
    }
    expect(wrong).toEqual([]);
    expect(landed).toBeGreaterThan(20);
    expect(saidSo).toBeGreaterThan(5);
  }, 60_000);

  it("the key pressed twice: one cut, one step, nothing said", async () => {
    const p = await page();
    structure(p);
    held.holdWrites = true;
    const depth = p.doc.history().undoDepth;
    const cuts = [p.clip.cut(), p.clip.cut()];
    await turn();
    await goOn("writes");
    await act(() => Promise.all(cuts).then(() => undefined));
    expect(p.st().model.atoms).toEqual([]);
    expect(p.doc.history().undoDepth).toBe(depth + 1);
    expect(p.said).toEqual([]);
  });
});

const water = (y: number) => ({ atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 as const }], at: { x: 0, y } });
/** What is selected cut; `meanwhile` done while its pictures are made - or, of a thing copied without one, and asked so, while it is written. */
const cutting = async (p: Page, meanwhile: () => unknown, waiting: "pictures" | "writes" = "pictures") => {
  Object.assign(held, { holdPictures: waiting === "pictures", holdWrites: true });
  const cut = p.clip.cut();
  await turn();
  expect(held.pictures.length + held.writes.length).toBe(1);
  await act(async () => void meanwhile());
  await goOn("pictures");
  await goOn("writes");
  await act(() => cut);
};
/** Words put on a structure (`of` an atom of it) or on a molecule in 3D. */
const wordsOn = (p: Page, text: string, of: { atom: number } | { molecule: number }, y = -8) => p.st().addCaption(text, L / 2, y, undefined, undefined, undefined, undefined, { of })!;
/** What the page holds of each kind, as it is, but which page a PDF is open at. */
const KINDS = ["captions", "arrows", "pluses", "relations", "pictures", "pdfs", "texts", "slides", "shapes", "inks", "cycles", "molecules3d", "sets", "steps", "wires"] as const;
const holds = (d: WorkspaceDocument) => ({ atoms: d.model.atoms, bonds: d.model.bonds, ...Object.fromEntries(KINDS.map((k) => [k, d[k] ?? []])) }) as unknown as Record<"atoms" | "bonds" | (typeof KINDS)[number], { id: number }[]>;

/**
 * A page with one of every kind of thing on it, each by itself: how each is selected, and changed. The structure at (0, 0) has a number
 * and words, the molecule in 3D its words, the set a structure of its own.
 */
async function pageOfAll() {
  const p = await page();
  const { st, doc } = p;
  const [a, b] = st().model.atoms.map((x) => x.id);
  const number = wordsOn(p, "2a", { atom: a });
  const yieldOf = wordsOn(p, "84%", { atom: a }, -16);
  st().addArrow(0, 40, 0, 3 * L);
  st().addPlus(0, 60);
  st().addBondedPair({ x: 0, y: 500 }, { x: L, y: 500 });
  const [c, d] = st().model.atoms.slice(2).map((x) => x.id);
  st().addPush({ atom: c } as never, { atom: d } as never, false);
  doc.edit("rest", (x) => ({ ...x, pictures: [{ id: 1, name: "gel.png", sha256: "b".repeat(64), media: "image/png", width: 96, height: 96, x: 0, y: 900, w: 20, h: 20 }], nextPictureId: 2 }) as never);
  st().addPdfs([{ name: "paper.pdf", sha256: "a".repeat(64), pages: [[595, 842], [595, 842]] }], { x: 900, y: 0 });
  st().addShape({ kind: "rect", x0: 0, y0: -60, x1: 10, y1: -50 });
  st().writeStroke({ pen: "pen", width: 1 }, { points: [0, -90, 0.5, 1, -89, 0.5, 2, -90, 0.5] });
  st().addCycle({ x: 0, y: -160, r: 4 * L });
  st().addSlide({ x: 0, y: -400, w: 32, h: 18 });
  doc.edit("3d", (x) => addMolecule3d(x, water(1200)));
  const mol = st().molecules3d[0].id;
  const energy = wordsOn(p, "0.0", { molecule: mol }, 1180);
  st().addBondedPair({ x: 0, y: 2000 }, { x: L, y: 2000 });
  const [e] = st().model.atoms.slice(4).map((x) => x.id);
  const set = st().addSet({ x0: -20, y0: 1980, x1: 30, y1: 2020 });
  const step = st().addStep("filter", "Meno", 400, 2000);
  st().clearSel();
  const whole = (...ids: number[]) => st().setSel({ atoms: new Set(ids), bonds: new Set(st().model.bonds.filter((x) => ids.includes(x.a)).map((x) => x.id)) });
  /** The thing `id` of a kind as `with_` has it: an edit of the page. */
  const become = (kind: (typeof KINDS)[number], id: number, with_: object) => doc.edit("change", (x) => ({ ...x, [kind]: (x[kind] as { id: number }[]).map((t) => (t.id === id ? { ...t, ...with_ } : t)) }) as never);
  const atomBecomes = (id: number, with_: object) => doc.edit("change", (x) => ({ ...x, model: { ...x.model, atoms: x.model.atoms.map((t) => (t.id === id ? { ...t, ...with_ } : t)) } }));
  const flow = (sets: number[], steps: number[]) => p.store.setState({ selFlow: { sets: new Set(sets), steps: new Set(steps) } } as never);
  return { ...p, a, b, c, d, e, number, yieldOf, energy, mol, set, step, whole, become, atomBecomes, flow };
}
type All = Awaited<ReturnType<typeof pageOfAll>>;
const theStructure = (p: All) => p.whole(p.a, p.b);
const theSet = (p: All) => p.flow([p.set], []);

// The rule: nothing goes off the page that is not on the clipboard as it is. One line for each kind of thing, and each way it is not.
const CHANGES: [string, (p: All) => void, (p: All) => unknown][] = [
  ["a structure, an atom of it charged", theStructure, (p) => p.st().stepCharges([p.a], 1)],
  ["a structure, its number written anew", theStructure, (p) => p.st().updateCaption(p.number, { text: "2b" })],
  ["a structure, its other words written anew", theStructure, (p) => p.st().updateCaption(p.yieldOf, { text: "91%" })],
  ["a structure, words put on it", theStructure, (p) => wordsOn(p, "mp 84 C", { atom: p.b }, -24)],
  ["a structure, its number open to be written in", theStructure, (p) => p.st().setCaptionEdit({ id: p.number, at: { x: 0, y: 0 } })],
  ["a structure, words begun on it", theStructure, (p) => p.st().setCaptionEdit({ id: null, at: { x: 0, y: -24 }, of: { atom: p.b } })],
  ["a structure, an electron arrow drawn on it", theStructure, (p) => p.st().addPush({ atom: p.a } as never, { atom: p.b } as never, false)],
  ["a structure, an electron arrow drawn from it to another", theStructure, (p) => p.st().addPush({ atom: p.a } as never, { atom: p.c } as never, false)],
  ["the bond of a structure alone, one of its carbons charged", (p) => p.st().setSel({ atoms: new Set(), bonds: new Set([p.st().model.bonds[1].id]) }), (p) => p.st().stepCharges([p.c], 1)],
  ["the bond of a structure alone, an electron arrow drawn from it", (p) => p.st().setSel({ atoms: new Set(), bonds: new Set([p.st().model.bonds[1].id]) }), (p) => p.st().addPush({ bond: p.st().model.bonds[1].id } as never, { atom: p.a } as never, false)],
  ["the bond of a structure alone, a number put on the structure", (p) => p.st().setSel({ atoms: new Set(), bonds: new Set([p.st().model.bonds[1].id]) }), (p) => wordsOn(p, "3", { atom: p.c }, 490)],
  ["words", (p) => p.st().selectCaptions([p.st().captions[0].id]), (p) => p.st().updateCaption(p.st().captions[0].id, { text: "reflux, 3 h" })],
  ["an arrow", (p) => p.st().selectArrows([p.st().arrows[0].id]), (p) => p.become("arrows", p.st().arrows[0].id, { dash: true })],
  ['a "+"', (p) => p.st().selectPluses([p.st().pluses[0].id]), (p) => p.become("pluses", p.st().pluses[0].id, { color: "#ff0000" })],
  ["an electron arrow", (p) => p.store.setState({ selPushes: new Set([p.st().relations![0].id]) } as never), (p) => p.become("relations", p.st().relations![0].id, { color: "#ff0000" })],
  ["a picture", (p) => p.st().selectPictures([1]), (p) => p.st().updatePicture(1, { w: 40, h: 40 })],
  ["a PDF, written on", (p) => p.st().selectPdfs([p.st().pdfs[0].id]), (p) => p.st().writePdfStroke(p.st().pdfs[0].id, 1, { pen: "pen", width: 1 }, { points: [10, 10, 0.5, 20, 20, 0.5] })],
  ["a note", (p) => p.st().selectTexts([p.st().texts[0].id]), (p) => p.st().editText(p.st().texts[0].id, "Dry the solvent twice.")],
  ["a slide", (p) => p.st().selectSlides([p.st().slides[0].id]), (p) => p.st().updateSlide(p.st().slides[0].id, { w: 64, h: 36 })],
  ["a shape", (p) => p.st().selectShapes([p.st().shapes[0].id]), (p) => p.become("shapes", p.st().shapes[0].id, { fill: "#00ff00" })],
  ["writing by hand", (p) => p.st().selectInks([p.st().inks[0].id]), (p) => p.become("inks", p.st().inks[0].id, { strokes: [...p.st().inks[0].strokes, { points: [5, -90, 0.5, 6, -90, 0.5] }] })],
  ["a catalytic cycle", (p) => p.st().selectCycles([p.st().cycles[0].id]), (p) => p.st().updateCycle(p.st().cycles[0].id, { color: "#ff0000" })],
  ["a molecule in 3D, its energy come", (p) => p.st().selectMolecules3d([p.mol]), (p) => p.st().learnMolecule3d(p.mol, (m) => ({ ...m, energies: [-5] }) as never)],
  ["a molecule in 3D, its words written anew", (p) => p.st().selectMolecules3d([p.mol]), (p) => p.st().updateCaption(p.energy, { text: "21.4" })],
  ["a molecule in 3D, words put on it", (p) => p.st().selectMolecules3d([p.mol]), (p) => wordsOn(p, "TS1", { molecule: p.mol }, 1170)],
  ["a set, named", theSet, (p) => p.st().renameSet(p.set, "hits")],
  ["a set, an atom of the structure in it charged", theSet, (p) => p.st().stepCharges([p.e], 1)],
  ["a set, a number put on the structure in it", theSet, (p) => wordsOn(p, "4", { atom: p.e }, 1992)],
  ["a set, a wire drawn from it", theSet, (p) => p.doc.edit("wire", (d) => ({ ...d, wires: [{ id: 90, from: { set: p.set }, to: { step: p.step, port: "in" } }] }) as never)],
  ["a set, another molecule put in it", (p) => (p.st().selectMolecules3d([p.mol]), p.flow([p.set], [])), (p) => p.become("sets", p.set, { members: [...p.st().sets[0].members!, { molecule: p.mol }] })],
  ["a step", (p) => p.flow([], [p.step]), (p) => p.become("steps", p.step, { name: "keep the light ones" })],
];
/** Each kind of thing moved, by an edit of the page, by (30, 10). */
const MOVES: [string, (p: All) => void, (p: All) => unknown, (typeof KINDS)[number] | "atoms"][] = [
  ["a structure with its number and words", theStructure, (p) => p.st().moveDrawn(new Set([p.a, p.b]), { x: 30, y: 10 }), "atoms"],
  ...([
    ["words", (p) => p.st().selectCaptions([p.st().captions[0].id]), "captions"],
    ["an arrow", (p) => p.st().selectArrows([p.st().arrows[0].id]), "arrows"],
    ['a "+"', (p) => p.st().selectPluses([p.st().pluses[0].id]), "pluses"],
    ["a picture", (p) => p.st().selectPictures([1]), "pictures"],
    ["a PDF", (p) => p.st().selectPdfs([p.st().pdfs[0].id]), "pdfs"],
    ["a note", (p) => p.st().selectTexts([p.st().texts[0].id]), "texts"],
    ["a slide", (p) => p.st().selectSlides([p.st().slides[0].id]), "slides"],
    ["a shape", (p) => p.st().selectShapes([p.st().shapes[0].id]), "shapes"],
    ["writing by hand", (p) => p.st().selectInks([p.st().inks[0].id]), "inks"],
    ["a catalytic cycle", (p) => p.st().selectCycles([p.st().cycles[0].id]), "cycles"],
    ["a molecule in 3D with its words", (p) => p.st().selectMolecules3d([p.mol]), "molecules3d"],
    ["a set with what it holds", theSet, "sets"],
    ["a step", (p) => p.flow([], [p.step]), "steps"],
  ] as [string, (p: All) => void, (typeof KINDS)[number]][]).map(([said, select, kind]): (typeof MOVES)[number] => [said, select, (p) => (select(p), selectionMover(p.store, "drag").to(30, 10)), kind]),
];

describe("Cut of every kind of thing: nothing goes that is not on the clipboard as it is", () => {
  it.each(CHANGES)("%s while the cut waits: it stays, all of it, said once; cut again, it goes", async (_said, select, change) => {
    for (const waiting of ["pictures", "writes"] as const) {
      const p = await pageOfAll();
      select(p);
      let then = holds(p.doc.getState());
      await cutting(p, () => { change(p); then = holds(p.doc.getState()); }, waiting);
      expect(holds(p.doc.getState())).toEqual(then);
      expect(p.said).toEqual([changedNotCut(1)]);
      p.st().setCaptionEdit(null);
      p.st().clearSel();
      select(p);
      const depth = p.doc.history().undoDepth;
      await act(() => p.clip.cut());
      expect(p.said).toEqual([changedNotCut(1)]);
      expect(p.doc.history().undoDepth).toBe(depth + 1);
      expect(holds(p.doc.getState())).not.toEqual(then);
    }
  });

  it.each(MOVES)("%s only moved while the cut waits: it goes, and one undo brings it back where it was moved to; held by the pointer still, it stays", async (_said, select, move, kind) => {
    for (const how of ["moved", "held", "dragged"] as const) {
      const p = await pageOfAll();
      select(p);
      const were = holds(p.doc.getState())[kind];
      let then = holds(p.doc.getState());
      await cutting(p, () => {
        held.button = how === "held";
        if (how === "dragged") selectionMoving.active = true;
        move(p);
        then = holds(p.doc.getState());
      });
      held.button = false;
      selectionMoving.active = false;
      expect(then[kind]).not.toEqual(were);
      if (how === "moved") {
        expect(holds(p.doc.getState())[kind].length).toBeLessThan(then[kind].length);
        expect(p.said).toEqual([]);
        p.doc.undo();
      } else expect(p.said).toEqual([changedNotCut(1)]);
      expect(holds(p.doc.getState())).toEqual(then);
    }
  });

  it("everything cut, one thing of each kind changed: each is said once - a structure with its number and words one thing, a set with what it holds one", async () => {
    const p = await pageOfAll();
    p.st().selectAll();
    p.flow([p.set], [p.step]);
    await cutting(p, () => {
      p.st().stepCharges([p.a, p.e], 1);
      p.st().updateCaption(p.number, { text: "2b" });
      p.st().updateCaption(p.energy, { text: "21.4" });
      p.become("arrows", p.st().arrows[0].id, { dash: true });
    });
    const now = holds(p.doc.getState());
    expect(p.said).toEqual([changedNotCut(4)]);
    expect(now.atoms.map((x) => x.id)).toEqual(expect.arrayContaining([p.a, p.b, p.e]));
    expect([now.atoms.length, now.captions.map((x) => x.id), now.molecules3d.length, now.arrows.length, now.sets.length]).toEqual([4, [p.number, p.yieldOf, p.energy], 1, 1, 1]);
    expect([now.pluses, now.pictures, now.pdfs, now.texts, now.slides, now.shapes, now.inks, now.cycles, now.steps].flat()).toEqual([]);
  });
});

describe("Cut of a molecule in 3D whose conformers are being searched for", () => {
  const frame = (x: number) => [0, 0, 0, x, 0, 0];
  const grown = (rounds: number, frames: number[][]) => ({ atoms: water(0).atoms, frames, energies: frames.map((_, i) => i), made: { how: [{ label: "Rounds", text: `${rounds} rounds, ${10 * rounds} tried so far: searching on` }] } }) as never;
  it.each([
    ["a round that finds no new conformer: it goes, nothing said", [frame(0.96)], false],
    ["a round that finds one: it stays, and that is said", [frame(0.96), frame(1.1)], true],
  ])("%s", async (_said, frames, stays) => {
    const p = await pageOfAll();
    p.st().startGrowing3d(p.mol, grown(1, [frame(0.96)]), "search");
    p.st().grow3d(p.mol, grown(1, [frame(0.96)]));
    p.st().selectMolecules3d([p.mol]);
    const were = p.st().molecules3d[0];
    await cutting(p, () => p.st().grow3d(p.mol, grown(2, frames)));
    expect(were).not.toBe(p.st().molecules3d[0]);
    expect(p.st().molecules3d.length).toBe(stays ? 1 : 0);
    expect(p.said).toEqual(stays ? [changedNotCut(1)] : []);
  });
});

describe("Cut while another cut waits: what the first took is no change of what the second takes", () => {
  it("the end of a chain, then the whole of it as the first is being written: all of it goes, nothing said, and the clipboard holds it whole", async () => {
    const p = await page();
    const chain = (n: number) => ({ atoms: Array.from({ length: n }, (_, i) => ({ id: 100 + i, el: i ? "C" : "O", x: i * L, y: 500, r: 0.9 })), bonds: Array.from({ length: n - 1 }, (_, i) => ({ id: 200 + i, a: 100 + i, b: 101 + i, order: 1 as const, stereo: "none" as const })) });
    p.doc.edit("chain", (d) => ({ ...d, model: chain(4) as never, nextId: 300 }));
    p.st().setSel({ atoms: new Set([100, 101]), bonds: new Set([200]) });
    held.holdWrites = true;
    const cuts = [p.clip.cut()];
    await turn();
    p.st().setSel({ atoms: new Set([100, 101, 102, 103]), bonds: new Set([200, 201, 202]) });
    cuts.push(p.clip.cut());
    await turn();
    await goOn("writes");
    await act(() => Promise.all(cuts).then(() => undefined));
    expect(p.st().model.atoms).toEqual([]);
    expect(p.said).toEqual([]);
    expect(await board()).toMatchObject({ atoms: [{ el: "O" }, {}, {}, {}] });
    p.doc.undo();
    p.doc.undo();
    expect(p.st().model.atoms.length).toBe(4);
  });

  it("one molecule in 3D of a stack of two, then the other: both go, nothing said", async () => {
    const p = await page();
    p.doc.edit("stack", (d) => { const two = addMolecule3d(addMolecule3d(d, water(500)), water(500)); return { ...two, molecules3d: two.molecules3d!.map((m) => ({ ...m, stack: { id: 1 } })) } as never; });
    const [one, other] = p.st().molecules3d.map((m) => m.id);
    held.holdWrites = true;
    p.st().selectMolecules3d([one]);
    const cuts = [p.clip.cut()];
    await turn();
    p.st().selectMolecules3d([other]);
    cuts.push(p.clip.cut());
    await turn();
    await goOn("writes");
    await act(() => Promise.all(cuts).then(() => undefined));
    expect(p.st().molecules3d).toEqual([]);
    expect(p.said).toEqual([]);
  });
});

describe("Cut of a part of a structure whose rest goes with it", () => {
  it("the O of a methanol that has a number: the number, not on the clipboard, stays, words of its own - deleted, it goes with the structure", async () => {
    for (const how of ["cut", "deleted"] as const) {
      const p = await page();
      const [c, o] = p.st().model.atoms.map((x) => x.id);
      p.doc.edit("oxygen", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((x) => (x.id === o ? { ...x, el: "O" } : x)) } }));
      wordsOn(p, "2a", { atom: c });
      p.st().setSel({ atoms: new Set([o]), bonds: new Set() });
      if (how === "cut") await act(() => p.clip.cut());
      else p.st().deleteSelection();
      expect(p.st().model.atoms).toEqual([]);
      expect(p.st().captions.map((x) => [x.text, x.of])).toEqual([["reflux, 2 h", undefined], ...(how === "cut" ? [["2a", undefined]] : [])]);
      if (how === "cut") expect(await board()).toMatchObject({ atoms: [{ el: "O" }] });
      p.doc.undo();
      expect(p.st().captions.map((x) => [x.text, x.of])).toEqual([["reflux, 2 h", undefined], ["2a", { atom: c }]]);
    }
  });
});

describe("Cut of what goes, what was changed and what a cut leaves, all at once", () => {
  it("each is said: the structure charged meanwhile stays, the step that was running stays, the arrow goes", async () => {
    const p = await pageOfAll();
    p.become("steps", p.step, { running: { at: 1, input: "", options: {}, jobs: [] } });
    p.whole(p.a, p.b);
    p.st().selectArrows([p.st().arrows[0].id], true);
    p.store.setState({ selFlow: { sets: new Set(), steps: new Set([p.step]) } } as never);
    await cutting(p, () => p.st().stepCharges([p.a], 1));
    expect(p.st().arrows).toEqual([]);
    expect(p.st().model.atoms.filter((x) => [p.a, p.b].includes(x.id))).toHaveLength(2);
    expect(p.st().steps.map((x) => x.id)).toEqual([p.step]);
    expect(p.said).toEqual([`${changedNotCut(1)} A step was left in place: it is running.`]);
  });
});

describe("Cut of an atom with an H between it and another", () => {
  /** A boron with two halogens, and an H on a wedge from it that is on a second boron too; the first boron and its halogens selected. */
  const bridged = async () => {
    const p = await page();
    const atom = (id: number, el: string, x: number, y: number) => ({ id, el, r: 0.9, x, y: 900 + y });
    const [atoms, bonds] = [
      [atom(301, "B", 0, 0), atom(302, "F", -L, L), atom(303, "Cl", -L, -L), atom(304, "H", L, 0), atom(305, "B", 2 * L, 0)],
      [{ id: 311, a: 301, b: 302, order: 1 }, { id: 312, a: 301, b: 303, order: 1 }, { id: 313, a: 301, b: 304, order: 1, stereo: "up", narrow: 301 }, { id: 314, a: 304, b: 305, order: 1 }],
    ];
    p.doc.edit("boranes", (d) => ({ ...d, model: { atoms: [...d.model.atoms, ...atoms], bonds: [...d.model.bonds, ...bonds] } as never, nextId: 400 }));
    p.st().setSel({ atoms: new Set([301, 302, 303]), bonds: new Set() });
    return p;
  };
  const left = (p: Page) => p.st().model.atoms.map((a) => a.id).filter((id) => id > 300);

  it("the H stays on the other, copied and cut", async () => {
    const p = await bridged();
    await cutting(p, () => undefined);
    expect([left(p), p.said]).toEqual([[304, 305], []]);
    expect((await board()) as object).toMatchObject({ atoms: [{ el: "B" }, { el: "F" }, { el: "Cl" }] });
  });

  it("the other bond taken away meanwhile: the H is the first boron's now, which stays with it, and that is said", async () => {
    const p = await bridged();
    await cutting(p, () => p.st().deleteBond(314));
    expect([left(p), p.said]).toEqual([[301, 302, 303, 304, 305], [changedNotCut(1)]]);
  });
});

/** A page with a benzene ring (atoms 101 to 106, bonds 111 to 116), a methyl (107) on its first carbon, and a second ring by itself. */
async function pageOfRings() {
  const p = await page();
  const ring = (first: number, x: number) => ({
    atoms: [0, 1, 2, 3, 4, 5].map((k) => ({ id: first + k, el: "C", r: 0.9, x: x + L * Math.cos((k * Math.PI) / 3), y: 900 + L * Math.sin((k * Math.PI) / 3) })),
    bonds: [0, 1, 2, 3, 4, 5].map((k) => ({ id: first + 10 + k, a: first + k, b: first + ((k + 1) % 6), order: k % 2 ? 1 : 2 })),
  });
  const [one, two] = [ring(101, 0), ring(201, 300)];
  p.doc.edit("rings", (d) => ({ ...d, model: { atoms: [...d.model.atoms, ...one.atoms, { id: 107, el: "C", r: 0.9, x: 2 * L, y: 900 }, ...two.atoms] as never, bonds: [...d.model.bonds, ...one.bonds, { id: 117, a: 101, b: 107, order: 1 }, ...two.bonds] as never }, nextId: 300 }));
  const [first, second] = ringsOf(p.st().model).map((r) => r.key);
  const pick = (atoms: number[], bonds: number[] = []) => p.st().setSel({ atoms: new Set(atoms), bonds: new Set(bonds) });
  /** An atom map from the ring's structure to the pair of atoms at the top of the page, or to the second ring. */
  const map = (of: number[], to: number[], shown = true): ArrowAtomMap => {
    const side = (ids: number[]) => ({ atoms: ids.map((_, x) => ({ el: "C", x, y: 0, z: 0 })), bonds: [], drawnFrom: ids });
    return { drawnAs: signatureOf(p.st().model, [...of, ...to]), reactant: side(of), product: side(to), maps: [of.map((_, k) => k)], complete: true, chosen: 0, shown };
  };
  return { ...p, first, second, pick, map };
}
type Rings = Awaited<ReturnType<typeof pageOfRings>>;
const RING = [101, 102, 103, 104, 105, 106, 107];
const OTHER = [201, 202, 203, 204, 205, 206];

describe("Cut of a ring, or a part of one: what is said of the ring beside its atoms is lost with it, and counts as a change", () => {
  const WHOLE = (p: Rings) => p.pick(RING, [111, 112, 113, 114, 115, 116, 117]);
  const PART = (p: Rings) => p.pick([102, 103]);
  const ONE = (p: Rings) => p.pick([102]);
  const BOND = (p: Rings) => p.pick([], [113]);
  const undone = async (p: Rings, change: () => void) => {
    let then = p.doc.getState();
    await cutting(p, () => { change(); then = p.doc.getState(); });
    return then;
  };

  it.each<[string, string, (p: Rings) => void, (p: Rings) => void]>([
    ["the ring", "its circle switched on", WHOLE, (p) => p.st().setRingEnabled(p.first, true)],
    ["two atoms of it", "its circle switched on", PART, (p) => p.st().setRingEnabled(p.first, true)],
    ["one atom of it", "its circle switched on", ONE, (p) => p.st().setRingEnabled(p.first, true)],
    ["one bond of it", "its circle switched on", BOND, (p) => p.st().setRingEnabled(p.first, true)],
    ["the ring", "it is coloured", WHOLE, (p) => p.st().fillRings([p.first], "#ffd000")],
    ["two atoms of it", "it is coloured", PART, (p) => p.st().fillRings([p.first], "#ffd000")],
    ["one atom of it", "it is coloured", ONE, (p) => p.st().fillRings([p.first], "#ffd000")],
    ["one bond of it", "it is coloured", BOND, (p) => p.st().fillRings([p.first], "#ffd000")],
    ["the ring", "an atom map made from it to the other", WHOLE, (p) => p.st().addStructureMaps([p.map(RING.slice(0, 6), OTHER)])],
    ["two atoms of it", "an atom map made from the other to it", PART, (p) => p.st().addStructureMaps([p.map(OTHER, RING.slice(0, 6))])],
    ["one bond of it", "an atom map made from it to the other", BOND, (p) => p.st().addStructureMaps([p.map(RING.slice(0, 6), OTHER)])],
    // (hidden: no number of it stands on the atoms)
    ["the ring", "a hidden atom map made from it to the other", WHOLE, (p) => p.st().addStructureMaps([p.map(RING.slice(0, 6), OTHER, false)])],
    ["two atoms of it", "a hidden atom map made from the other to it", PART, (p) => p.st().addStructureMaps([p.map(OTHER, RING.slice(0, 6), false)])],
    ["one bond of it", "a hidden atom map made from it to the other", BOND, (p) => p.st().addStructureMaps([p.map(RING.slice(0, 6), OTHER, false)])],
  ])("%s cut, %s meanwhile: it stays as it is, and that is said; cut again, it goes", async (_what, _change, select, change) => {
    const p = await pageOfRings();
    select(p);
    const then = await undone(p, () => change(p));
    expect(p.doc.getState()).toEqual(then);
    expect(p.said).toEqual([changedNotCut(1)]);
    const bonds = p.st().model.bonds.length;
    await act(() => p.clip.cut());
    expect(p.st().model.bonds.length).toBeLessThan(bonds);
    expect(p.said).toEqual([changedNotCut(1)]);
  });

  it.each([true, false])("an arrow's atom map made meanwhile, shown: %s, the arrow left where it is: the ring stays", async (shown) => {
    const p = await pageOfRings();
    p.st().addArrow(120, 900, 180, 900);
    const arrow = p.st().arrows[0].id;
    WHOLE(p);
    const then = await undone(p, () => p.st().setAtomMap(arrow, p.map(RING.slice(0, 6), OTHER, shown)));
    expect(p.doc.getState()).toEqual(then);
    expect(p.said).toEqual([changedNotCut(1)]);
  });

  it.each<[string, (p: Rings) => void, (p: Rings) => void]>([
    ["the other ring coloured and its circle switched on", WHOLE, (p) => (p.st().fillRings([p.second], "#ffd000"), p.st().setRingEnabled(p.second, true))],
    ["an atom map made between two others", WHOLE, (p) => p.st().addStructureMaps([p.map([p.st().model.atoms[0].id], [201])])],
    ["the ring coloured, its methyl alone cut", (p) => p.pick([107]), (p) => p.st().fillRings([p.first], "#ffd000")],
    ["the ring's circle switched on and off again", WHOLE, (p) => (p.st().setRingEnabled(p.first, true), p.st().setRingEnabled(p.first, false))],
  ])("%s: what was cut goes, nothing said", async (_, select, change) => {
    const p = await pageOfRings();
    select(p);
    const going = [...p.st().sel.atoms];
    await undone(p, () => change(p));
    expect(p.st().model.atoms.filter((a) => going.includes(a.id))).toEqual([]);
    expect(p.said).toEqual([]);
  });
});

describe("Cut of an atom without the H on a wedge from it", () => {
  const withH = async (more: object = {}) => {
    const p = await page();
    const [c] = p.st().model.atoms.map((a) => a.id);
    const wedge = (d: WorkspaceDocument) => ({ ...d, model: { atoms: [...d.model.atoms, { id: 90, el: "H", r: 0.9, x: -L, y: 0, ...more }], bonds: [...d.model.bonds, { id: 91, a: c, b: 90, order: 1, stereo: "up" }] }, nextId: 92 }) as never;
    return { p, c, wedge };
  };

  it("the H is on the clipboard, and goes with it", async () => {
    const { p, c, wedge } = await withH();
    p.doc.edit("H", wedge);
    p.st().setSel({ atoms: new Set(p.st().model.atoms.flatMap((a) => (a.el === "H" ? [] : a.id))), bonds: new Set() });
    await act(() => p.clip.cut());
    expect(p.st().model.atoms).toEqual([]);
    const copy = (await board()) as { atoms: { el: string }[]; bonds: { a: number; b: number; stereo?: string }[] };
    expect([copy.atoms.map((a) => a.el).sort(), copy.bonds.filter((b) => b.stereo === "up").length]).toEqual([["C", "C", "H"], 1]);
    expect([p.said, c > 0]).toEqual([[], true]);
  });

  it("drawn there while the cut waits, it is not on the clipboard: the structure stays", async () => {
    const { p, wedge } = await withH();
    structure(p);
    let then = p.doc.getState();
    await cutting(p, () => { p.doc.edit("H", wedge); then = p.doc.getState(); });
    expect(p.doc.getState()).toEqual(then);
    expect(p.said).toEqual([changedNotCut(1)]);
  });
});
