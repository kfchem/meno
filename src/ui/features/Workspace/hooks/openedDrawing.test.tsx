/** A new canvas opened with a file whose reader, a plugin's, gives a drawing: the hook as the page runs it, a made-up plugin and drawing. */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { PointerPage } from "../../../../test/pointerPage";
import { currentForm, RECORD } from "../../../../lib/fileForms";
import { registerKinds } from "../../../../lib/io/kinds";
import { MANIFESTS, setInstalled } from "../../../../lib/plugins/known";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { useStructureEvents } from "./useStructureEvents";

let answer: unknown;
vi.mock("../../../../lib/calc/workers", async (actual) => ({
  ...(await actual<object>()),
  addedReaders: async () => new Set(["meno", "doodle"]),
  readerClient: async () => ({ version: "1", read: async () => answer }),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const kinds = [{ id: "doodle-page", name: "Doodle page", extensions: [".doodle"], marks: [{ text: "DOODLE PAGE" }], gives: "drawing" }];
const manifest = JSON.stringify({ id: "doodle", name: "Doodle files", version: "0.1.0", contract: 2, licence: "MIT", environment: "uv", kinds, reads: ["doodle-page"] });
const drawing = { format: "meno-structure", version: currentForm(RECORD), bondPt: 20, atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: 1.8, y: 0, el: "O" }], bonds: [{ id: 1, a: 1, b: 2, order: 1 }] };

afterEach(() => {
  vi.unstubAllGlobals();
  registerKinds([]);
});

/** A canvas opened with the file: its document, and what it says went wrong. */
async function opened() {
  setInstalled([{ id: "doodle", version: "0.1.0", dir: "/data/plugins/doodle/0.1.0", manifest, grammars: {} }]);
  registerKinds(MANIFESTS);
  vi.stubGlobal("window", new PointerPage());
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const depth = doc.history().undoDepth;
  let events!: ReturnType<typeof useStructureEvents>;
  const Page = () => ((events = useStructureEvents("DOODLE PAGE\n", "one.doodle", true, "doodle-page", "/made/up/one.doodle")), null);
  const none = () => undefined;
  const gl: object = new Proxy({ render: none, getPixelRatio: () => 1, domElement: {}, xr: { addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, { get: (o, k) => (k === "then" || typeof k === "symbol" ? undefined : k in o ? (o as Record<string, unknown>)[k as string] : new Proxy(none, { get: () => none, apply: none })) });
  const root = createRoot({ style: {}, width: 800, height: 600, addEventListener: none, removeEventListener: none } as never);
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Page />
      </EditorProvider>,
    );
  });
  await vi.waitFor(() => expect(events.opened).toBe(true));
  const said = events.importError;
  const steps = () => doc.history().undoDepth - depth;
  const atoms = () => store.getState().model.atoms.map((a) => a.el);
  await act(async () => void root.unmount());
  return { doc, atoms, steps, said };
}

describe("a new canvas opened with a drawing its reader gives", () => {
  it("has the drawing on it, one step to undo", async () => {
    answer = { drawing };
    const got = await opened();
    expect(got.said).toBeNull();
    expect(got.atoms()).toEqual(["C", "O"]);
    expect(got.steps()).toBe(1);
    got.doc.undo();
    expect(got.atoms()).toEqual([]);
  });

  it("says why where none of it is taken, and stays empty", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    answer = { drawing: { ...drawing, version: 99 } };
    const got = await opened();
    warn.mockRestore();
    expect(got.said?.text).toBe("one.doodle: Doodle files gave a drawing this Meno does not read.");
    expect([got.atoms(), got.steps()]).toEqual([[], 0]);
  });
});
