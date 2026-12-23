import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import type { ClipItem } from "../../../lib/clipboard";
import { NOMINAL_BOND_LENGTH as L } from "../../../lib/chem/acs";
import { connectStoreToDocument, storeOf } from "./store";
import { addMolecule3d, createWorkspaceDocument } from "./document";
import { readRecord } from "./utils/copyPaste";
import { partTaken } from "./utils/partTaken";

// A cut takes off the page only what the clipboard was given (docs/EDITOR-2D.md, *Copy, cut and paste*). The known answer of each case is
// what is on the page and what the clipboard holds: nothing cut is on neither. The hook mounted in a renderer that draws nothing, as the
// page runs it; the pictures of a copy and the writes to the clipboard wait here until the test lets them go on.

const held = vi.hoisted(() => ({ pictures: [] as (() => void)[], holdPictures: false, writes: [] as (() => void)[], holdWrites: false, refuse: (_items: readonly { flavor: string; text?: string }[]): boolean => false, png: false }));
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
  Object.assign(held, { pictures: [], holdPictures: false, writes: [], holdWrites: false, refuse: () => false, png: false });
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
    // (a bond to a whole ring has no SMILES)
    p.doc.edit("ring bond", (d) => ({ ...d, model: { ...d.model, atoms: [...d.model.atoms, { id: 90, el: "Fe", x: 300, y: 300, r: 0.9 }, { id: 91, el: "C", x: 320, y: 300, r: 0.9 }], bonds: [...d.model.bonds, { id: 92, a: 90, b: 91, order: 1 as const, endpoints: [91] }] }, nextId: 100 }) as never);
    held.holdPictures = true;
    structure(p);
    const cut = p.clip.cut();
    p.st().clearSel();
    p.st().setSel({ atoms: new Set([90, 91]), bonds: new Set([92]) });
    await act(() => p.clip.copySmiles());
    await goOn("pictures");
    await act(() => cut);
    expect(p.said).toEqual(["Copy as SMILES: a bond to a whole ring has no SMILES."]);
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

  // (what is known of any order: nothing goes that no cut had taken so, nothing a cut took stays without a word, and a cut is one step)
  it("forty random orders of cutting, copying, editing, deleting and undoing: nothing lost, nothing left unsaid", async () => {
    const wrong: string[] = [];
    let landed = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let n = seed;
      const random = () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
      const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)];
      const p = await page();
      const { st } = p;
      st().addBondedPair({ x: 0, y: 500 }, { x: L, y: 500 });
      st().addCaption("filter", 0, 800);
      st().addArrow(0, 1000, 0, 3 * L);
      /** Each thing on the page, by what it is, as it is. */
      const things = () => new Map(([["atom", st().model.atoms], ["bond", st().model.bonds], ["words", st().captions], ["arrow", st().arrows]] as [string, { id: number }[]][]).flatMap(([kind, xs]) => xs.map((x) => [`${kind} ${x.id}`, JSON.stringify(x)] as [string, string])));
      const select = () => {
        st().clearSel();
        p.store.setState({ hovered: { atomId: null, bondId: null } });
        const { atoms, bonds } = st().model;
        const what = random();
        if (what < 0.3 && atoms.length) p.store.setState({ hovered: { atomId: pick(atoms).id, bondId: null } });
        else if (what < 0.8 && atoms.length > 1) st().setSel({ atoms: new Set([atoms[0].id, atoms[1].id]), bonds: new Set(bonds.filter((b) => b.a === atoms[0].id && b.b === atoms[1].id).map((b) => b.id)) });
        if (random() < 0.5 && st().captions.length) st().selectCaptions([pick(st().captions).id], true);
        if (random() < 0.3 && st().arrows.length) st().selectArrows([st().arrows[0].id], true);
      };
      const trail: string[] = [];
      const cuts: { ids: string[]; as: Map<string, string> }[] = [];
      const running: Promise<unknown>[] = [];
      const cut = () => {
        const taken = partTaken(st());
        const { atoms = [], bonds = [], captions = [], arrows = [] } = taken?.cut ?? taken?.part ?? {};
        const ids = [...atoms.map((x) => `atom ${x.id}`), ...bonds.map((x) => `bond ${x.id}`), ...captions.map((x) => `words ${x.id}`), ...arrows.map((x) => `arrow ${x.id}`)];
        const as = things();
        cuts.push({ ids, as });
        const said = p.said.length;
        running.push(p.clip.cut().then(() => {
          const now = things();
          const left = ids.filter((k) => now.has(k));
          const changed = ids.some((k) => now.get(k) !== as.get(k));
          const told = p.said.slice(said).some((s) => s.includes("left on the page"));
          if (left.length && !told) wrong.push(`${seed}: ${left} left without a word: ${trail}`);
          if (told && !changed) wrong.push(`${seed}: said changed, unchanged: ${trail}`);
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
      const does: Record<string, () => unknown> = {
        select,
        cut,
        copy: () => running.push(p.clip.copy()),
        smiles: () => running.push(p.clip.copySmiles()),
        "delete": () => st().deleteSelection(),
        undo: () => p.doc.undo(),
        redo: () => p.doc.redo(),
        move: () => st().model.atoms.length && st().moveAtom(pick(st().model.atoms).id, random() * 50, random() * 50),
        type: () => st().captions.length && st().updateCaption(pick(st().captions).id, { text: `${random()}` }),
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
