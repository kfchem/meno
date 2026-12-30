import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { connectStoreToDocument, storeOf } from "./store";
import type { Model } from "./store/types";
import { createWorkspaceDocument } from "./document";
import { useClipboardActions } from "./clipboardActions";
import { cipAnswersOf, cipJobsOf, cipMarksFrom } from "./chem/cipMarks";
import { cleanUp } from "./chem/cleanUp";
import { drawnSmiles } from "./chem/drawnSmiles";
import { structureFromSmiles } from "./chem/fromSmiles";
import { withoutStereoOpen } from "./chem/openSaid";
import { dragSelection } from "./utils/dragSelection";
import { readClipboard, writeClipboard } from "../../../lib/clipboard";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../lib/chem/cleanUpOptions";
import { styleOf } from "../../../lib/chem/style";
import bench from "../../../../scripts/layout/molecules.json";
import heldout from "../../../../scripts/layout/heldout.json";
import { measured } from "../../../testing/timeouts";
import "../../../testing/exportingThere";

// Select all, Clean-up, then Copy, Cut, Copy as SMILES or a drag: every stereocentre drawn on the page is in what is taken and stays
// with what is moved (docs/EDITOR-2D.md, *Clean-up*). Each structure is drawn first without H's, its centres told by wedges in its
// skeleton; Clean-up then draws an H at some of them, and that H's bond carries the centre's only wedge. The hook as the page runs
// it, and the clipboard Meno holds outside the app.

vi.mock("../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const u of unmounts.splice(0)) await u();
});

async function mounted() {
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
  return { doc, store, said, clip: out.clip!, model: () => store.getState().model };
}

type Drawn = Pick<Model, "atoms" | "bonds">;
const hydrogens = (m: Drawn) => m.atoms.filter((a) => a.el === "H").length;
const box = (m: Drawn) => ({ x: Math.max(...m.atoms.map((a) => a.x)), y: Math.max(...m.atoms.map((a) => a.y)) });

/** The R's and S's a drawing states, in the order of its atoms. */
function centres(m: Drawn): string {
  const jobs = cipJobsOf(m as Model, { atoms: m.atoms.map((a) => a.id), bonds: [] });
  const said = cipMarksFrom(jobs, jobs.map(cipAnswersOf)).centres;
  return m.atoms.flatMap((a) => said.get(a.id) ?? []).join("");
}

/** How many centres a SMILES states. */
const stated = (smiles: string) => smiles.match(/\[[^\]]*@[^\]]*\]/g)?.length ?? 0;
const inOrder = (letters: string) => [...letters].sort().join("");

/** The selection dragged by (dx, dy), as a pointer drags it. */
function dragged(store: Parameters<typeof dragSelection>[0], dx: number, dy: number) {
  const w = new EventTarget() as EventTarget & { requestAnimationFrame: (f: () => void) => number; cancelAnimationFrame: (n: number) => void };
  const frames = new Map<number, () => void>();
  let n = 0;
  w.requestAnimationFrame = (f) => (frames.set(++n, f), n);
  w.cancelAnimationFrame = (k) => void frames.delete(k);
  (globalThis as { window?: unknown }).window = w;
  const fire = (type: string, x: number, y: number) => {
    w.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: y, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, button: 0 }));
    for (const [k, f] of [...frames]) {
      frames.delete(k);
      f();
    }
  };
  try {
    dragSelection(store, (x, y) => ({ x, y }), { x: 0, y: 0 }, () => undefined);
    fire("pointermove", dx / 2, dy / 2);
    fire("pointermove", dx, dy);
    fire("pointerup", dx, dy);
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
}

/** Structures Clean-up draws an H in, and how many. */
const STRUCTURES: [string, number, string?][] = [
  ["trans-decalin-2-ol", 2, "O[C@H]1CCC[C@@H]2CCCC[C@H]12"],
  ["Benzylpenicillin", 2],
  ["Cholesterol", 4],
  ["Testosterone", 3],
  ["Estradiol", 3],
  ["L-Proline", 1],
  ["Galantamine", 1],
  ["Ibogaine", 1],
  ["Huperzine A", 1],
  ["Sparteine", 4],
  ["Lysergic acid", 2],
  ["Abietic acid", 2],
  ["Aflatoxin B1", 2],
  ["Saxitoxin", 1],
  ["Kainic acid", 1],
  ["Cortisol", 3],
  ["Morphine", 3],
  ["Strychnine", 5],
  ["Romidepsin", 2],
  ["Phorbol", 3],
];
const smilesOf = (name: string) => bench.molecules.concat(heldout.molecules).find((m) => m.name === name)!.smiles!;

/** The same, its atoms picked one by one, no bond with them. */
const BY_ATOMS = STRUCTURES.filter(([name]) => ["Cholesterol", "Estradiol", "Morphine", "Strychnine", "Romidepsin"].includes(name));

describe.each([
  ["Select all", STRUCTURES, true],
  ["Every atom picked, no bond,", BY_ATOMS, false],
] as const)("%s and Clean-up, then what was selected is taken or moved with all its stereocentres", (_, structures, withBonds) => {
  it.each(structures)("%s, %i H's drawn: Copy, Cut, Copy as SMILES, a drag and Delete", async (name, drawn, smiles = smilesOf(name)) => {
    const { doc, store, said, clip, model } = await mounted();
    const st = store.getState;
    const selectAll = () => st().setSel({ atoms: new Set(model().atoms.map((a) => a.id)), bonds: new Set(model().bonds.map((b) => b.id)) });
    const clean = (options: Partial<CleanUpOptions> = {}) => cleanUp(store, [...st().sel.atoms], { ...CLEAN_UP_DEFAULTS, ...options }, { part: st().sel });
    const read = async (text: string) => withoutStereoOpen(await structureFromSmiles(text, styleOf(doc.getState().style)));
    st().pasteModel(await read(smiles));
    selectAll();
    await clean({ hydrogens: "none" });
    const before = centres(model());
    // (none drawn, but one here and there that no wedge in the skeleton can stand for)
    expect(hydrogens(model())).toBeLessThan(drawn);
    expect(before).toHaveLength(stated(smiles));

    selectAll();
    if (!withBonds) {
      const each = [...st().sel.atoms];
      st().clearSel();
      for (const id of each) st().toggleAtomSel(id);
    }
    expect(st().sel.bonds.size).toBe(withBonds ? model().bonds.length : 0);
    await clean();
    expect(hydrogens(model())).toBe(drawn);
    const page = model();
    expect([st().sel.atoms.size, st().sel.bonds.size]).toEqual([page.atoms.length, withBonds ? page.bonds.length : 0]);
    expect(centres(page)).toBe(before);

    // (Copy, and a paste of it on an empty page)
    await act(async () => void (await clip.copy()));
    const pasted = async () => {
      const other = await mounted();
      await act(async () => void (await other.clip.paste({ x: 0, y: 0 })));
      expect(other.said).toEqual([]);
      return other.model();
    };
    const copy = await pasted();
    expect([copy.atoms.length, centres(copy)]).toEqual([page.atoms.length, before]);

    // (the SMILES of the whole drawing, every centre stated; and read again, the same R's and S's)
    await act(async () => void (await clip.copySmiles()));
    const text = (await readClipboard(["text"]))!.text!;
    expect([text, stated(text)]).toEqual([drawnSmiles(page), before.length]);
    expect(inOrder(centres(await read(text)))).toBe(inOrder(before));

    // (a drag: every atom by the same way, so that each wedge is where it was in the structure)
    const [was, at] = [model(), box(model())];
    dragged(store, 5, -3);
    const by = { x: box(model()).x - at.x, y: box(model()).y - at.y };
    expect(Math.hypot(by.x - 5, by.y + 3)).toBeLessThan(0.5);
    for (const a of model().atoms) {
      const from = was.atoms.find((b) => b.id === a.id)!;
      expect(Math.hypot(a.x - from.x - by.x, a.y - from.y - by.y)).toBeLessThan(1e-9);
    }
    expect(centres(model())).toBe(before);

    // (Delete: nothing of it left, and one undo brings it back, to be selected again)
    const { sel } = st();
    st().deleteSelection();
    expect([model().atoms, model().bonds]).toEqual([[], []]);
    doc.undo();
    st().setSel(sel);

    // (Cut: nothing of it left on the page, and all of it on the clipboard)
    await writeClipboard([{ flavor: "text", text: "" }]);
    await act(async () => void (await clip.cut()));
    expect(model().atoms).toEqual([]);
    const taken = await pasted();
    expect([taken.atoms.length, centres(taken)]).toEqual([page.atoms.length, before]);
    expect(said).toEqual([]);
  }, measured(2_600));
});
