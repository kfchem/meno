/**
 * A structure drawn apart from a reaction's arrow, neither at its ends nor over it, is no part of the reaction (chem/reactionFile
 * `notInReaction`): the RXN file Export writes and Copy as SMILES are of the reaction without it, and each says so as it is written.
 */
import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "./store";
import { createWorkspaceDocument } from "./document";
import { useFileActions, type FileActions } from "./fileActions";
import { useClipboardActions } from "./clipboardActions";
import { WRITERS } from "../../../lib/io/writers";
import { readRxnfile } from "../../../lib/chem/ctfile";
import { readClipboard } from "../../../lib/clipboard";
import { useNotices } from "../../notices";
import "../../../testing/exportingThere";

await (await import("../../../test/appsFiles")).appsFiles();

// (the dialog and the writing, as Tauri would have them: each file written kept)
const io = vi.hoisted(() => ({ written: [] as string[] }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: async () => "/work/page.rxn" }));
vi.mock("@tauri-apps/plugin-fs", () => ({ exists: async () => false }));
vi.mock("../../../lib/io/writeDocument", () => ({
  writeDocument: async (_: string, text: string) => (io.written.push(text), null),
  writeDocumentNow: async (_: string, text: string) => (io.written.push(text), { kept: null, now: null }),
}));
vi.mock("../../../lib/io/truePath", () => ({ truePath: async (p: string) => p }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  io.written.length = 0;
  useNotices.setState({ notices: [] });
});

/** Methanol, an arrow and chloromethane, and methylamine `far` past that; with the page's file and clipboard actions, and what it says. */
async function page(far: number) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const pair = (id: number, x: number, el: string) => [{ id, x, y: 0, r: 0.9, el: "C" }, { id: id + 1, x: x + 1.8, y: 0, r: 0.9, el }];
  const atoms = [...pair(1, 0, "O"), ...pair(3, 12, "Cl"), ...pair(5, 13.8 + far, "N")];
  const bonds = [1, 3, 5].map((a, i) => ({ id: 100 + i, a, b: a + 1, order: 1 }));
  store.getState().putRead({ atoms, bonds } as never, { arrows: [{ x: 6.9, y: 0, angle: 0, length: 7 }], pluses: [], captions: [] });
  const said: string[] = [];
  const about: (readonly number[])[] = [];
  const held: { files?: FileActions; clip?: ReturnType<typeof useClipboardActions> } = {};
  function Probe() {
    held.files = useFileActions(undefined, "t");
    held.clip = useClipboardActions(store, (m, at) => (said.push(m), at && about.push(at)));
    return null;
  }
  const canvas = { style: {}, width: 10, height: 10, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const none = () => undefined;
  const xr = { enabled: false, addEventListener: none, removeEventListener: none };
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, addEventListener: none, removeEventListener: none }, xr }, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : k === "then" ? undefined : none),
  });
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Probe />
      </EditorProvider>,
    );
  });
  mounted.push(async () => act(async () => void root.unmount()));
  await act(async () => void (await held.files!.exportAs(WRITERS.rxn, {})));
  await act(async () => store.getState().selectAll());
  await act(async () => void (await held.clip!.copySmiles()));
  const { reactants, products } = readRxnfile(io.written[0]);
  const last = store.getState().model.atoms.slice(-2).map((a) => a.id);
  return { sides: [reactants.length, products.length], notices: useNotices.getState().notices.map((n) => `${n.title}: ${n.text}`), smiles: (await readClipboard(["text"]))?.text, said, about: about.map((ids) => ids.every((id) => last.includes(id)) && ids.length === 2) };
}

const SAID = "CH5N stands apart from the arrow and what is beside it, so it was not written. To take it in, draw a plus sign between it and the structure beside it, or move it nearer.";

it("is left out of the RXN file and the reaction SMILES, and said by each", async () => {
  expect(await page(20)).toEqual({ sides: [1, 1], notices: [`Not in the RXN file: ${SAID}`], smiles: "CO>>CCl", said: [`Copy as SMILES: ${SAID}`], about: [true] });
});

it("is a product of it where it stands near, and nothing is said", async () => {
  expect(await page(5)).toEqual({ sides: [1, 2], notices: [], smiles: "CO>>CCl.CN", said: [], about: [] });
});
