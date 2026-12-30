import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import type { ClipItem } from "../../../lib/clipboard";
import { mixedEntry } from "../../../test/mixedEntry";
import { connectStoreToDocument, storeOf } from "./store";
import { addMolecule3d, createWorkspaceDocument } from "./document";
import "../../../testing/exportingThere";

// A cut of a part of a PDB entry while something changes, or another cut is done, before its copy is on the clipboard (docs/EDITOR-2D.md,
// *Copy, cut and paste*). Its atoms are taken by their places in the entry: so only from the entry as it was. The hook mounted in a
// renderer that draws nothing, as the page runs it; the pictures of a copy wait here until the test lets them go on.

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
const { ENTRY_CHANGED, useClipboardActions } = await import("./clipboardActions");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  Object.assign(held, { pictures: [], holdPictures: false, writes: [], holdWrites: false, refuse: () => false, png: false, button: false });
  for (const u of unmounts.splice(0)) await u();
});

/** A page with a PDB entry of 36 atoms; its first three selected. */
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
  const { id: _id, ...entry } = mixedEntry();
  doc.edit("add", (d) => addMolecule3d(d, entry));
  st().chooseAtoms3d(1, [0, 1, 2]);
  return { doc, store, st, said, clip: out.clip! };
}
const turn = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const goOn = async (waiting: "pictures" | "writes") => {
  held[waiting === "pictures" ? "holdPictures" : "holdWrites"] = false;
  for (const go of held[waiting].splice(0)) go();
  await turn();
};

/** What is said, the picture not made here aside. */
const said = (p: Awaited<ReturnType<typeof page>>) => p.said.filter((x) => !x.startsWith("No picture was made"));
const atoms = (p: Awaited<ReturnType<typeof page>>) => p.st().molecules3d.map((m) => m.atoms.length);

describe("a part of an entry cut while its copy is being made", () => {
  it("the entry deleted meanwhile: nothing is left to take, and nothing is said", async () => {
    const p = await page();
    held.holdPictures = true;
    const cut = p.clip.cut();
    p.doc.edit("delete", (d) => ({ ...d, molecules3d: [] }));
    await goOn("pictures");
    await act(() => cut);
    expect(atoms(p)).toEqual([]);
    expect(said(p)).toEqual([]);
  });

  it.each([true, false])("the entry moved meanwhile, a button held: %s - in hand it is left and said to be; let go, its part goes from where it is", async (button) => {
    const p = await page();
    held.holdPictures = true;
    const cut = p.clip.cut();
    p.doc.edit("move", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => ({ ...m, at: { ...m.at, x: m.at.x + 40 } })) }));
    held.button = button;
    await goOn("pictures");
    await act(() => cut);
    expect(atoms(p)).toEqual([button ? 36 : 33]);
    expect(said(p)).toEqual(button ? [ENTRY_CHANGED] : []);
  });

  it("the whole entry cut before the part has gone: what the first took is no change of the second, and the entry goes", async () => {
    const p = await page();
    held.holdPictures = true;
    const part = p.clip.cut();
    p.st().clearSel();
    p.st().selectMolecules3d([1]);
    const whole = p.clip.cut();
    await goOn("pictures");
    await act(() => Promise.all([part, whole]).then(() => undefined));
    expect(atoms(p)).toEqual([]);
    expect(said(p)).toEqual([]);
  });

  it("a part cut before the whole entry has gone: the part's going is no change of the entry, which goes", async () => {
    const p = await page();
    held.holdPictures = true;
    p.st().clearSel();
    p.st().selectMolecules3d([1]);
    const whole = p.clip.cut();
    p.st().clearSel();
    p.st().chooseAtoms3d(1, [0, 1, 2]);
    const part = p.clip.cut();
    await goOn("pictures");
    await act(() => Promise.all([whole, part]).then(() => undefined));
    expect(atoms(p)).toEqual([]);
    expect(said(p)).toEqual([]);
  });

  it("another part of it cut before the first has gone: the one on the clipboard goes; the other, others having its atoms' places, stays and is said to", async () => {
    const p = await page();
    held.holdPictures = true;
    const first = p.clip.cut();
    p.st().clearSel();
    p.st().chooseAtoms3d(1, [10, 11]);
    const second = p.clip.cut();
    await goOn("pictures");
    await act(() => Promise.all([first, second]).then(() => undefined));
    // (36 less the two of the later copy)
    expect(atoms(p)).toEqual([34]);
    expect(said(p)).toEqual([ENTRY_CHANGED]);
  });
});
