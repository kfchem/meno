import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { storeOf } from "./store";
import { createWorkspaceDocument } from "./document";
import { useClipboardActions } from "./clipboardActions";
import { readClipboard, writeClipboard } from "../../../lib/clipboard";
import { useNotices } from "../../notices";
import { drawnFromSmiles } from "./utils/smilesDrawn";

// Copy as SMILES on a drawing with a metal whose ligands are not stated (docs/EDITOR-2D.md, *Ligands not stated*) says why and
// writes nothing: the clipboard holds what it held. The hook mounted in a renderer that draws nothing, so that it runs as the page runs it.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const u of unmounts.splice(0)) await u();
});

async function mounted() {
  const store = storeOf(createWorkspaceDocument());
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

describe("Copy as SMILES on a metal whose ligands are not stated", () => {
  it("says why, naming the label as typed, and leaves the clipboard as it was", async () => {
    const { store, said, clip } = await mounted();
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    const model = {
      atoms: [
        { id: 1, x: 0, y: 0, el: "C" },
        { id: 2, x: 1.5, y: 0, el: "LnPd" },
      ],
      bonds: [{ id: 1, a: 1, b: 2, order: 1 }],
    };
    store.setState({ model, fullModel: model, sel: { atoms: new Set([1, 2]), bonds: new Set([1]) } } as never);
    await act(async () => void (await clip.copySmiles()));
    expect(said).toEqual(["Copy as SMILES: LnPd: its ligands are not stated."]);
    expect((await readClipboard(["text"]))?.text).toBe("CCO");
  });
});

describe("Copy as SMILES", () => {
  it("writes the text Meno writes of the drawing, the structures table's - Kekule, no plugin asked", async () => {
    const { store, said, clip } = await mounted();
    // (toluene: a ring of six carbons, alternating double bonds, and a methyl - written from the methyl, Kekule as drawn)
    const ring = Array.from({ length: 6 }, (_, k) => ({ id: k + 1, x: 1.5 * Math.cos((k * Math.PI) / 3), y: 1.5 * Math.sin((k * Math.PI) / 3), el: "C" }));
    const model = {
      atoms: [{ id: 7, x: 3, y: 0, el: "C" }, ...ring],
      bonds: [{ id: 10, a: 7, b: 1, order: 1 }, ...ring.map((a, k) => ({ id: 11 + k, a: a.id, b: ring[(k + 1) % 6].id, order: k % 2 ? 1 : 2 }))],
    };
    store.setState({ model, fullModel: model, sel: { atoms: new Set(model.atoms.map((a) => a.id)), bonds: new Set(model.bonds.map((b) => b.id)) } } as never);
    await act(async () => void (await clip.copySmiles()));
    expect(said).toEqual([]);
    expect((await readClipboard(["text"]))?.text).toBe("CC1=CC=CC=C1");
  });

  it("says that a bond to a whole ring has no SMILES, and leaves the clipboard as it was", async () => {
    const { store, said, clip } = await mounted();
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    // (an iron bonded to the middle of a five-membered ring of carbons, as a ferrocene's half is drawn)
    const ring = Array.from({ length: 5 }, (_, k) => ({ id: 10 + k, x: Math.cos((k * 2 * Math.PI) / 5), y: 2 + Math.sin((k * 2 * Math.PI) / 5), el: "C" }));
    const model = {
      atoms: [{ id: 1, x: 0, y: 0, el: "Fe" }, { id: 2, x: 0, y: 2, el: "*" }, ...ring],
      bonds: [{ id: 30, a: 1, b: 2, order: 1, coordination: true, endpoints: ring.map((a) => a.id), attach: "all" }, ...ring.map((a, k) => ({ id: 20 + k, a: a.id, b: ring[(k + 1) % 5].id, order: 1 }))],
    };
    store.setState({ model, fullModel: model, sel: { atoms: new Set(model.atoms.map((a) => a.id)), bonds: new Set(model.bonds.map((b) => b.id)) } } as never);
    await act(async () => void (await clip.copySmiles()));
    expect(said).toEqual(["Copy as SMILES: a bond to a whole ring has no SMILES."]);
    expect((await readClipboard(["text"]))?.text).toBe("CCO");
  });
});

describe("Copy of a quadruple bond", () => {
  it("says that another program may show a triple one, as a file saved does; nothing of a triple bond, nor of a copy as SMILES", async () => {
    const { store, clip } = await mounted();
    const saidOf = async (smiles: string, how: "copy" | "copySmiles") => {
      useNotices.setState({ notices: [] });
      const model = drawnFromSmiles(smiles);
      store.setState({ model, fullModel: model, sel: { atoms: new Set(model.atoms.map((a) => a.id)), bonds: new Set(model.bonds.map((b) => b.id)) } } as never);
      await act(async () => void (await clip[how]()));
      return useNotices.getState().notices.map((n) => `${n.title}: ${n.text}`);
    };
    expect(await saidOf("Cl[Mo]$[Mo]Cl", "copy")).toEqual(["Quadruple bond in the copy: Pasted in Meno, the bond is quadruple as here. Another program may show a triple bond."]);
    expect(await saidOf("Cl[Mo]#[Mo]Cl", "copy")).toEqual([]);
    expect(await saidOf("Cl[Mo]$[Mo]Cl", "copySmiles")).toEqual([]);
  });
});
