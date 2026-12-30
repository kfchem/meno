/**
 * A molecule in 3D that cannot be drawn - a test has no WebGL, as a machine
 * without it or with its drawing lost has none - goes into no picture:
 * Export to SVG writes no file and says why; Copy puts the structure on the
 * clipboard, its record and text forms, and no picture of any kind, and
 * says why. A page with no molecule in 3D: both as ever.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "./store";
import { addMolecule3d, createWorkspaceDocument } from "./document";
import { SOLIDS_NOT_EXPORTED, useFileActions, type FileActions } from "./fileActions";
import { useClipboardActions } from "./clipboardActions";
import { PICTURE_NOT_COPIED } from "./copyForms";
import { PICTURE_NOT_MADE } from "./copyForms";
import { WRITERS } from "../../../lib/io/writers";
import { readClipboard, writeClipboard, type ClipItem } from "../../../lib/clipboard";
import "../../../testing/slidesThere";
import "../../../testing/exportingThere";

await (await import("../../../test/appsFiles")).appsFiles();

// (the clipboard as it is outside the app, but where a test has it take no picture: as clipboard.rs refuses a copy none of whose pictures it took)
const board = vi.hoisted(() => ({ noPictures: false }));
vi.mock("../../../lib/clipboard", async (real) => {
  const own = await real<typeof import("../../../lib/clipboard")>();
  return {
    ...own,
    writeClipboard: async (items: ClipItem[]) => {
      if (board.noPictures && items.some((i) => i.bytes)) throw new Error("the clipboard would not take the picture");
      return own.writeClipboard(items);
    },
  };
});

// (the dialog and the writing, as Tauri would have them: each file written kept)
const io = vi.hoisted(() => ({ picked: "", written: [] as string[] }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: async () => io.picked }));
vi.mock("@tauri-apps/plugin-fs", () => ({ exists: async () => false }));
vi.mock("../../../lib/io/writeDocument", () => ({
  writeDocument: async (path: string) => (io.written.push(path), null),
  writeDocumentNow: async (path: string) => (io.written.push(path), { kept: null, now: null }),
}));
vi.mock("../../../lib/io/truePath", () => ({ truePath: async (p: string) => p }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const water = {
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
    { el: "H", x: -0.76, y: 0.59, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  at: { x: 6, y: 0 },
};

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  io.written.length = 0;
  board.noPictures = false;
});

/** A canvas - a 2D structure on it and, `solid`, a molecule in 3D beside it - with its file and clipboard actions, and what it says. */
async function canvasWith(solid: boolean) {
  const doc = createWorkspaceDocument();
  if (solid) doc.edit("open", (d) => addMolecule3d(d, water));
  const store = storeOf(doc);
  store.getState().addAtom(0, 0, "C");
  store.getState().addAtom(1.5, 0, "O");
  const said: string[] = [];
  const held: { files?: FileActions; clip?: ReturnType<typeof useClipboardActions> } = {};
  function Probe() {
    held.files = useFileActions(undefined, "t");
    held.clip = useClipboardActions(store, (m) => said.push(m));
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
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Probe />
      </EditorProvider>,
    );
  });
  mounted.push(async () => act(async () => void root.unmount()));
  return { store, said, files: () => held.files!, clip: () => held.clip! };
}

const PICTURES = ["gvml", "emf", "png", "embed", "dib", "object"] as const;

describe("a molecule in 3D that cannot be drawn", () => {
  it("is not exported to SVG, PNG or PDF: no file written, and the line says why", async () => {
    const { files } = await canvasWith(true);
    io.picked = "/Users/me/page.svg";
    await act(async () => void (await files().exportAs(WRITERS.svg, {})));
    expect(io.written).toEqual([]);
    expect(files().error).toBe(`Export failed: ${SOLIDS_NOT_EXPORTED}`);
    // (nor to PNG or PDF)
    for (const kind of ["png", "pdf"] as const) {
      io.picked = `/work/page.${kind}`;
      await act(async () => void (await files().exportAs(WRITERS[kind], { width: "drawn", dpi: "600" })));
      expect(io.written, kind).toEqual([]);
      expect(files().error, kind).toBe(`Export failed: ${SOLIDS_NOT_EXPORTED}`);
    }
  });

  it("is copied with no picture of any kind - its record and text forms only - and the copy says why", async () => {
    const { store, said, clip } = await canvasWith(true);
    await writeClipboard([{ flavor: "png", bytes: new Uint8Array(4) }]);
    store.getState().selectAll();
    await act(async () => void (await clip().copy()));
    expect(said).toEqual([PICTURE_NOT_MADE]);
    for (const f of PICTURES) expect(await readClipboard([f]), f).toBeNull();
    // (the structure all the same: what a paste into Meno reads)
    const record = await readClipboard(["meno"]);
    expect(record?.text).toContain('"molecules3d"');
  });
});

describe("a copy whose pictures the clipboard does not take", () => {
  it("is copied without them - its record and text forms, for a paste into Meno - and says so, where it said nothing before", async () => {
    const { store, said, clip } = await canvasWith(false);
    store.getState().selectAll();
    board.noPictures = true;
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await act(async () => void (await clip().copy()));
    expect(said).toEqual([PICTURE_NOT_COPIED]);
    expect(warned).toHaveBeenCalledWith("the structure is copied without its pictures", expect.any(Error));
    warned.mockRestore();
    for (const f of PICTURES) expect(await readClipboard([f]), f).toBeNull();
    expect(await readClipboard(["meno"])).not.toBeNull();
  });
});

describe("a page with no molecule in 3D", () => {
  it("is exported to SVG and copied with its pictures, nothing said", async () => {
    const { store, said, files, clip } = await canvasWith(false);
    io.picked = "/Users/me/page.svg";
    await act(async () => void (await files().exportAs(WRITERS.svg, {})));
    expect(io.written).toEqual(["/Users/me/page.svg"]);
    expect(files().error).toBeNull();
    store.getState().selectAll();
    await act(async () => void (await clip().copy()));
    expect(said).toEqual([]);
    expect(await readClipboard(["emf"])).not.toBeNull();
    expect(await readClipboard(["meno"])).not.toBeNull();
  });
});
