import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { connectStoreToDocument, storeOf } from "./store";
import { addMolecule3d, createWorkspaceDocument } from "./document";
import { ENTRY_CHANGED, NOTHING_TO_COPY, NOTHING_TO_CUT, useClipboardActions } from "./clipboardActions";
import { mixedEntry } from "../../../test/mixedEntry";
import "../../../testing/exportingThere";

// A copy or a cut with nothing to take says so, rather than leaving the clipboard as it was without a word (docs/EDITOR-2D.md,
// copy and paste). The hook mounted in a renderer that draws nothing, so that it runs as the page runs it.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const u of unmounts.splice(0)) await u();
});

async function mounted(doc = createWorkspaceDocument()) {
  const store = storeOf(doc);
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
  return { store, said, clip: out.clip! };
}

describe("a copy or a cut with nothing to take", () => {
  it("says so: nothing selected and nothing under the pointer", async () => {
    const { said, clip } = await mounted();
    await act(async () => void (await clip.copy()));
    expect(said).toEqual([NOTHING_TO_COPY]);
    await act(async () => void (await clip.cut()));
    expect(said).toEqual([NOTHING_TO_COPY, NOTHING_TO_CUT]);
  });
});

describe("a copy or a cut with atoms of a molecule in 3D selected, and nothing else", () => {
  it("takes what it takes with nothing selected: the molecule under the pointer, whole, or nothing", async () => {
    const doc = createWorkspaceDocument();
    const atoms = [
      { el: "O", x: 0, y: 0, z: 0 },
      { el: "H", x: 0.96, y: 0, z: 0 },
    ];
    doc.edit("add", (d) => addMolecule3d(d, { atoms, bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 0, y: 0 } }));
    const { store, clip } = await mounted(doc);
    const id = store.getState().molecules3d[0].id;
    store.getState().chooseAtom3d(id, 0);
    expect(clip.part()).toBeNull();
    store.getState().setHovered3d({ id });
    expect(clip.part()?.ids3d).toEqual([id]);
    expect(clip.part()?.part.molecules3d?.[0].atoms).toHaveLength(2);
  });
});

describe("a cut with atoms of a PDB entry selected", () => {
  const page = async () => {
    const doc = createWorkspaceDocument();
    const { id: _id, ...entry } = mixedEntry();
    doc.edit("add", (d) => addMolecule3d(d, entry));
    const { store, clip, said: all } = await mounted(doc);
    connectStoreToDocument(store, doc);
    store.getState().chooseAtoms3d(1, [0, 1, 2]);
    // (what is said of the picture left out: nothing draws one here)
    const said = () => all.filter((x) => !x.startsWith("No picture was made"));
    return { doc, clip, said, atoms: () => store.getState().molecules3d[0].atoms.length };
  };

  it("takes those atoms from it, in one step", async () => {
    const { doc, clip, said, atoms } = await page();
    await act(async () => void (await clip.cut()));
    expect(said()).toEqual([]);
    expect(atoms()).toBe(33);
    act(() => void doc.undo());
    expect(atoms()).toBe(36);
  });

  it("changed while they are being copied, leaves it and says so: other atoms have their places", async () => {
    const { doc, clip, said, atoms } = await page();
    await act(async () => {
      const done = clip.cut();
      doc.edit("delete atoms", (d) => {
        const [m] = d.molecules3d!;
        return { ...d, molecules3d: [{ ...m, atoms: m.atoms.slice(3), bonds: [], biopolymer: { ...m.biopolymer!, names: m.biopolymer!.names.slice(3), residueOf: m.biopolymer!.residueOf.slice(3) } }] };
      });
      await done;
    });
    expect(atoms()).toBe(33);
    expect(said()).toEqual([ENTRY_CHANGED]);
  });
});
