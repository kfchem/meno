/**
 * Save after Save As (useFileActions): a workspace opened with no path of
 * its own - through the page's file input - and saved once with Save As is
 * saved in place by Save from then on, the dialog not asked again; and what
 * Save says of a structure it left out of the file, as it lies nowhere on
 * the page.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "./store";
import { createWorkspaceDocument } from "./document";
import { useFileActions, type FileActions } from "./fileActions";
import { setOfficeSend } from "./officeSend";
import { allWritten, namesBeingWritten, saveUnderWay, tabsBeingWritten } from "../../../lib/doc/beingWritten";

await (await import("../../../test/appsFiles")).appsFiles();

// (the dialog, the writing and the file system, as Tauri would have them: each asked counted)
const io = vi.hoisted(() => ({ asked: [] as string[], picked: "", written: [] as string[], as: () => {}, fails: false }));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: async (o: { defaultPath?: string }) => (io.as(), io.asked.push(o.defaultPath ?? ""), io.picked),
}));
vi.mock("@tauri-apps/plugin-fs", () => ({ exists: async () => false }));
vi.mock("../../../lib/io/writeDocument", () => ({
  writeDocument: async (path: string) => (io.written.push(path), null),
  writeDocumentNow: async (path: string) => {
    io.as();
    if (io.fails) throw new Error("the disk is full");
    return io.written.push(path), { kept: null, now: null };
  },
}));
vi.mock("../../../lib/io/truePath", () => ({ truePath: async (p: string) => p }));
vi.mock("../../../lib/jobs", async (real) => ({ ...(await real<object>()), fileNow: async () => (io.as(), null) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing. */
function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const own = { render: none, getPixelRatio: () => 1, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  io.asked.length = 0;
  io.written.length = 0;
  io.as = () => {};
  io.fails = false;
});

/** The tab's file actions, as the tab has them, for `doc`; and the tab's names, as each save gives it. */
async function tabOf(doc: ReturnType<typeof createWorkspaceDocument>): Promise<{ files: () => FileActions; named: string[] }> {
  const held: { files?: FileActions } = {};
  const named: string[] = [];
  function Probe() {
    held.files = useFileActions((label) => named.push(label), "t");
    return null;
  }
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never" });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Probe />
      </EditorProvider>,
    );
  });
  mounted.push(async () => act(async () => root.unmount()));
  return { files: () => held.files!, named };
}

describe("a workspace's save, as Meno's closing knows of it", () => {
  it("is being written, its tab's, from before it is packed until it is over - not while the chemist says where", async () => {
    const doc = createWorkspaceDocument();
    storeOf(doc).getState().addAtom(0, 0, "C");
    const tab = await tabOf(doc);
    io.picked = "C:\\w\\run.meno";
    const seen: string[] = [];
    io.as = () => void seen.push(`${namesBeingWritten().join()}|${[...tabsBeingWritten()].join()}`);
    await act(async () => void (await tab.files().saveAs()));
    // (asked where; the file looked at as the page has packed the workspace; written)
    expect(seen).toEqual(["|", "run.meno|t", "run.meno|t"]);
    expect(namesBeingWritten()).toEqual([]);
    seen.length = 0;
    await act(async () => void (await tab.files().save()));
    expect(seen).toEqual(["run.meno|t", "run.meno|t"]);
    expect([namesBeingWritten(), tabsBeingWritten().size]).toEqual([[], 0]);
  });

  it("says which state of the workspace it writes: what is changed after that is known to be in no file", async () => {
    const doc = createWorkspaceDocument();
    storeOf(doc).getState().addAtom(0, 0, "C");
    const tab = await tabOf(doc);
    io.picked = "C:\\w\\run.meno";
    const before = doc.getState();
    const seen: ReturnType<typeof saveUnderWay>[] = [];
    // (another atom drawn as the page has packed the workspace, before Meno writes it)
    io.as = () => {
      if (!namesBeingWritten().length) return;
      if (!seen.length) storeOf(doc).getState().addAtom(1.5, 0, "C");
      seen.push(saveUnderWay("t"));
    };
    await act(async () => void (await tab.files().saveAs()));
    expect(seen.map((s) => [s?.name, s?.writes?.state === before])).toEqual([
      ["run.meno", true],
      ["run.meno", true],
    ]);
    expect([doc.getState() === before, doc.history().dirty, saveUnderWay("t")]).toEqual([false, true, undefined]);
  });

  it("is lost, by its name and its tab, where it fails - the save saying why as ever", async () => {
    const doc = createWorkspaceDocument();
    storeOf(doc).getState().addAtom(0, 0, "C");
    const tab = await tabOf(doc);
    io.picked = "C:\\w\\run.meno";
    io.fails = true;
    let ended: ReturnType<typeof allWritten> | undefined;
    io.as = () => void (namesBeingWritten().length && (ended ??= allWritten()));
    await act(async () => void (await tab.files().saveAs()));
    expect(await ended).toEqual({ how: "lost", name: "run.meno", tab: "t" });
    expect(tab.files().error).toBe("Save failed: the disk is full");
  });
});

describe("Save after Save As", () => {
  it("writes in place, the dialog not asked again, for a workspace opened through the file input", async () => {
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    const tab = await tabOf(doc);
    // (opened through the page's file input: its name, and no path)
    store.getState().markOpenedOver("run.meno");
    store.getState().addAtom(0, 0, "C");
    io.picked = "C:\\Users\\me\\Documents\\run.meno";
    await act(async () => void (await tab.files().saveAs()));
    expect(io.asked).toEqual(["run.meno"]);
    expect(io.written).toEqual([io.picked]);
    expect(store.getState().savedPath).toBe(io.picked);
    expect(tab.named).toEqual(["run.meno"]);
    // (changed, and saved: where Save As saved it, nothing asked)
    store.getState().addAtom(1.5, 0, "C");
    await act(async () => void (await tab.files().save()));
    expect(io.asked).toHaveLength(1);
    expect(io.written).toEqual([io.picked, io.picked]);
  });

  it("writes in place where the name was given without its extension", async () => {
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    const tab = await tabOf(doc);
    store.getState().markOpenedOver("scan.meno");
    store.getState().addAtom(0, 0, "C");
    io.picked = "C:\\Users\\me\\Documents\\run";
    await act(async () => void (await tab.files().saveAs()));
    await act(async () => void (await tab.files().save()));
    expect(io.asked).toHaveLength(1);
    expect(io.written).toEqual(["C:\\Users\\me\\Documents\\run.meno", "C:\\Users\\me\\Documents\\run.meno"]);
  });
});

describe("Save with a structure that lies nowhere on the page", () => {
  it("writes the file without it and says so each time; and nothing once it is gone", async () => {
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    const tab = await tabOf(doc);
    store.getState().addAtom(0, 0, "C");
    const lost = store.getState().addAtom(8, 0, "N");
    io.picked = "D:\\runs\\run.meno";
    const was = store.getState().model;
    const model = { ...was, atoms: was.atoms.map((a) => (a.id === lost ? { ...a, x: NaN } : a)) };
    for (const way of ["saveAs", "save"] as const) {
      store.setState({ model, fullModel: model });
      await act(async () => void (await tab.files()[way]()));
      expect(tab.files().error, way).toBe("Saved, but 1 structure is not in the file: it has no place on the page, where nothing of it is seen.");
    }
    expect(io.written).toHaveLength(2);
    store.setState({ model: was, fullModel: was });
    await act(async () => void (await tab.files().save()));
    expect(io.written).toHaveLength(3);
    expect(tab.files().error).toBeNull();
  });
});

describe("Save in a canvas opened from an Office document", () => {
  it("sends it to the document and asks for no name, after a Save As too, which makes a workspace of it; what the document does not take is said", async () => {
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    store.getState().addAtom(0, 0, "C");
    let sent = 0;
    let refuses = false;
    const off = setOfficeSend(store, async () => {
      if (refuses) throw new Error("made up: the document is closed");
      return ++sent > 0;
    });
    const tab = await tabOf(doc);
    io.picked = "C:\\w\\run.meno";
    await act(async () => expect(await tab.files().save()).toBe(true));
    expect([sent, io.asked.length, io.written]).toEqual([1, 0, []]);
    await act(async () => expect(await tab.files().saveAs()).toBe(true));
    expect([sent, io.asked.length, io.written]).toEqual([1, 1, ["C:\\w\\run.meno"]]);
    await act(async () => expect(await tab.files().save()).toBe(true));
    expect([sent, io.asked.length, io.written.length]).toEqual([2, 1, 1]);
    refuses = true;
    await act(async () => expect(await tab.files().save()).toBe(false));
    expect(tab.files().error).toBe("Save failed: made up: the document is closed");
    off();
  });
});
