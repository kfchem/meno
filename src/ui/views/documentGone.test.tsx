/**
 * A tab opened from an Office document, as that document goes (ui/views/leaving
 * `documentGone`): with a `.meno` of its own that lacks something it stays, that
 * file's from then on; any other closes with the document. The tabs here have
 * the hooks a workspace's tab has - its link to the document (useOfficeLink) and
 * its saves (useFileActions) - and the shell does as the App does.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useEffect } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { createInitialState, reducer, type Action, type State, type TabInstance } from "../../lib/core";
import { savedPaths, setDocumentSend, setSaver } from "../../lib/doc/savers";
import { createWorkspaceDocument } from "../features/Workspace/document";
import { useFileActions, type FileActions } from "../features/Workspace/fileActions";
import { useOfficeLink } from "../features/Workspace/hooks/useOfficeLink";
import { officeSendOf } from "../features/Workspace/officeSend";
import { EditorProvider, storeOf } from "../features/Workspace/store";
import { leavingOf, officeIdOf, type Leave } from "./leaving";
import "../../testing/exportingThere";

await (await import("../../test/appsFiles")).appsFiles();

// (the dialog, the disk and the documents: `picks` and `writes`, where given, are waited for)
const io = vi.hoisted(() => ({
  picked: "" as string | null,
  picks: undefined as Promise<void> | undefined,
  writes: undefined as Promise<void> | undefined,
  fails: false,
  written: [] as string[],
  sent: [] as number[],
  sends: undefined as Promise<void> | undefined,
  refuses: false,
  left: [] as string[],
}));
vi.mock("../../lib/update", async (real) => ({ ...(await real<object>()), windowLeft: async (how: string) => void io.left.push(how) }));
vi.mock("../../lib/ole", async (real) => ({
  ...(await real<object>()),
  sendToOffice: async (id: number) => {
    io.sent.push(id);
    await io.sends;
    if (io.refuses) throw new Error("made up: the document is closed");
  },
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: async () => (await io.picks, io.picked) }));
vi.mock("@tauri-apps/plugin-fs", () => ({ exists: async () => false }));
vi.mock("../../lib/io/writeDocument", () => ({
  writeDocument: async (path: string) => (io.written.push(path), null),
  writeDocumentNow: async (path: string) => {
    await io.writes;
    if (io.fails) throw new Error("the disk is full");
    return io.written.push(path), { kept: null, now: null };
  },
}));
vi.mock("../../lib/io/truePath", () => ({ truePath: async (p: string) => p }));
vi.mock("../../lib/jobs", async (real) => ({ ...(await real<object>()), fileNow: async () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const canvas = () => ({ style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as HTMLCanvasElement;
const nothing = { render: () => {}, setPixelRatio: () => {}, setSize: () => {}, getPixelRatio: () => 1, shadowMap: {}, xr: { addEventListener: () => {}, removeEventListener: () => {}, setAnimationLoop: () => {} } };

let unmount: (() => Promise<void>) | undefined;
afterEach(async () => {
  await unmount?.();
  unmount = undefined;
  Object.assign(io, { picked: "", picks: undefined, writes: undefined, fails: false, sends: undefined, refuses: false });
  io.written.length = io.sent.length = io.left.length = 0;
});

/** What is waited for, till it is let go on. */
const held = () => {
  let go!: () => void;
  return { till: new Promise<void>((done) => (go = done)), go: () => go() };
};
const passes = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

/** Meno's window with a tab for each of the document's `names`, each a carbon opened from it, its link settled. */
async function windowOf(...names: string[]) {
  let state: State = { ...createInitialState(), tabOrder: [], mountOrder: [], tabsById: {}, activeId: null };
  const docs = new Map<string, ReturnType<typeof createWorkspaceDocument>>();
  const files: Record<string, FileActions> = {};
  const seen = { shown: null as Leave | null, asked: 0, said: [] as string[], closed: [] as string[] };
  const at = canvas();
  const root = createRoot(at);
  const drawn = () =>
    root.render(
      <>
        {state.mountOrder.map((id) => (
          <EditorProvider key={id} tabId={id} document={docs.get(id)!}>
            <Tab id={id} officeId={officeIdOf(state.tabsById[id])} />
          </EditorProvider>
        ))}
      </>,
    );
  const dispatch = (action: Action) => {
    state = reducer(state, action);
    drawn();
  };
  function Tab({ id, officeId }: { id: string; officeId?: number }) {
    const own = useFileActions(officeId == null ? (label) => dispatch({ type: "RENAME_TAB", id, label }) : undefined, id);
    files[id] = own;
    const { save, documentSend } = own;
    useEffect(() => setSaver(id, save), [id, save]);
    useEffect(() => setDocumentSend(id, documentSend), [id, documentSend]);
    useOfficeLink(officeId);
    return null;
  }
  const leaving = leavingOf({
    tabs: () => state,
    documentOf: (id) => (docs.has(id) ? { kind: "workspace", doc: docs.get(id)! } : undefined),
    select: (id) => dispatch({ type: "SELECT_TAB", id }),
    close: (id) => (seen.closed.push(id), dispatch({ type: "CLOSE_TAB", id })),
    unlink: (id, label) => {
      dispatch({ type: "PATCH_DATA", id, patch: { officeId: undefined } });
      if (label) dispatch({ type: "RENAME_TAB", id, label });
    },
    closeWithDocument: (id) => (seen.closed.push(`${id}, with its document`), dispatch({ type: "CLOSE_TAB", id })),
    show: (what) => void ((seen.shown = what), what && seen.asked++),
    say: (notice) => void seen.said.push(notice),
  });
  await act(async () => {
    await root.configure({ gl: { ...nothing, domElement: at } as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never" });
    names.forEach((id, i) => {
      const doc = createWorkspaceDocument();
      storeOf(doc).getState().addAtom(0, 0, "C");
      doc.markSaved();
      docs.set(id, doc);
      doc.subscribe(() => state.tabsById[id] && dispatch({ type: "SET_DIRTY", id, dirty: doc.history().dirty }));
      dispatch({ type: "ADD_TAB", tab: { meta: { id, label: `${id} - Office` }, content: { kind: "workspace", data: { payload: "{}", kind: "meno-record", officeId: i + 1 } } } as TabInstance });
    });
  });
  unmount = () => act(async () => root.unmount());
  // (the opening settled on, and the view fitted once)
  await passes(400);
  const of = (id: string) => ({
    doc: docs.get(id)!,
    store: storeOf(docs.get(id)!),
    files: () => files[id],
    tab: () => state.tabsById[id],
    draws: () => act(async () => void storeOf(docs.get(id)!).getState().addAtom(1.5 * (docs.get(id)!.getState().model.atoms.length + 1), 0, "N")),
    /** Saved as `<id>.meno`. */
    savedAs: async () => {
      io.picked = `C:\\w\\${id}.meno`;
      await act(async () => void (await files[id].saveAs()));
    },
  });
  return { leaving, seen, of, there: () => state.tabOrder, gone: (...ids: string[]) => act(async () => void (await Promise.all(ids.map((id) => leaving.documentGone(id))))) };
}

describe("an Office document that goes", () => {
  it("leaves the tab whose file lacks something: that file's tab, marked, saved to it alone, undone and asked about as any", async () => {
    const w = await windowOf("a");
    const a = w.of("a");
    await a.savedAs();
    await a.draws();
    await passes(400);
    // (the document has it all by itself; the file has not)
    expect([io.sent, a.doc.history().dirty, a.doc.history().behind]).toEqual([[1], true, undefined]);
    await w.gone("a");
    expect([w.there(), w.seen.closed, w.seen.shown, w.seen.asked, w.seen.said]).toEqual([["a"], [], null, 0, []]);
    expect([a.tab().meta.label, a.tab().meta.dirty, officeIdOf(a.tab()), officeSendOf(a.store)]).toEqual(["a.meno", true, undefined, undefined]);
    expect(savedPaths([{ id: "a", label: "", openedFrom: a.store.getState().savedPath ?? undefined }])).toEqual(["C:\\w\\a.meno"]);
    // (nothing more is sent, by itself or by a save)
    await a.draws();
    await passes(400);
    expect(io.sent).toEqual([1]);
    w.leaving.closeTab("a");
    expect([w.seen.shown, w.there(), io.sent]).toEqual([{ kind: "tab", id: "a" }, ["a"], [1]]);
    w.leaving.question(w.seen.shown!, []).onCancel();
    await act(async () => expect(await a.files().save()).toBe(true));
    expect([io.written, io.sent, a.doc.history().dirty, a.files().error]).toEqual([["C:\\w\\a.meno", "C:\\w\\a.meno"], [1], false, null]);
    expect(a.doc.getState().model.atoms).toHaveLength(3);
    await act(async () => void a.doc.undo());
    expect([a.doc.getState().model.atoms.length, a.doc.history().dirty]).toEqual([2, true]);
    // (saved as another, it is named after that)
    io.picked = "C:\\w\\b.meno";
    await act(async () => expect(await a.files().saveAs()).toBe(true));
    expect(a.tab().meta.label).toBe("b.meno");
  });

  it("takes with it a tab with no file, and one whose file has everything though the document has not: nothing asked, a question that stood gone", async () => {
    const w = await windowOf("none", "whole");
    const [none, whole] = [w.of("none"), w.of("whole")];
    await whole.savedAs();
    io.refuses = true;
    await none.draws();
    await whole.draws();
    await act(async () => expect(await whole.files().save()).toBe(false));
    expect([none.doc.history().dirty, whole.doc.history().behind]).toEqual([true, true]);
    await act(async () => w.leaving.closeTab("whole"));
    await passes(50);
    expect(w.seen.shown).toEqual({ kind: "tab", id: "whole", after: "failed" });
    await w.gone("none", "whole");
    expect([w.there(), w.seen.closed.sort(), w.seen.shown]).toEqual([[], ["none, with its document", "whole, with its document"], null]);
  });

  it("the window's question, about that tab alone, goes with it, and Meno goes on to close; about another tab too, it stays", async () => {
    for (const others of [false, true]) {
      const w = await windowOf("a", "b");
      io.refuses = true;
      await w.of("a").draws();
      if (others) await w.of("b").draws();
      await act(async () => w.leaving.closing.asked());
      expect(w.seen.shown?.kind).toBe("window");
      await w.gone("a");
      await passes(20);
      expect([w.there(), w.seen.shown?.kind, io.left]).toEqual([["b"], others ? "window" : undefined, others ? [] : ["none"]]);
      if (others) await act(async () => w.leaving.closing.cancel());
      await unmount!();
      unmount = undefined;
      io.left.length = 0;
    }
  });

  it("another tab's question, called off before and its change sent since: that tab stays", async () => {
    const w = await windowOf("a", "b");
    io.refuses = true;
    await w.of("b").draws();
    await act(async () => w.leaving.closeTab("b"));
    await passes(20);
    const asked = w.seen.shown!;
    expect(asked).toMatchObject({ kind: "tab", id: "b" });
    await act(async () => w.leaving.question(asked, []).onCancel());
    io.refuses = false;
    await act(async () => w.of("b").doc.markSaved());
    await w.gone("a");
    expect([w.there(), w.seen.shown]).toEqual([["b"], null]);
  });

  it("with several objects in it, does with each tab as is right for that one", async () => {
    const w = await windowOf("a", "b", "c");
    await w.of("a").savedAs();
    await w.of("b").savedAs();
    await w.of("a").draws();
    await w.of("c").draws();
    await w.gone("a", "b", "c");
    expect([w.there(), w.of("a").tab().meta.label]).toEqual([["a"], "a.meno"]);
  });

  it("while a save is on its way to it: the file is written, and what the document did not take is not said, before or after it is known to be gone", async () => {
    const w = await windowOf("a");
    const a = w.of("a");
    await a.savedAs();
    await a.draws();
    // (the document already closing refuses it, which is said; then it is gone, and so is what was said)
    io.refuses = true;
    io.fails = true;
    await act(async () => expect(await a.files().save()).toBe(false));
    expect(a.files().error).toBe("Save failed: the disk is full. Save failed: made up: the document is closed");
    await w.gone("a");
    expect([w.there(), a.files().error]).toEqual([["a"], "Save failed: the disk is full"]);
  });

  it("while a save is on its way to it and to the file, waits for the file, and says nothing of the document: closes with all in it, stays where more is drawn", async () => {
    for (const more of [false, true]) {
      const w = await windowOf("a");
      const a = w.of("a");
      await a.savedAs();
      await a.draws();
      const [sending, writing] = [held(), held()];
      Object.assign(io, { sends: sending.till, writes: writing.till, refuses: true });
      let saved: boolean | undefined;
      let decided = false;
      await act(async () => void a.files().save().then((yes) => (saved = yes)));
      await act(async () => void w.leaving.documentGone("a").then(() => (decided = true)));
      sending.go();
      await passes(20);
      if (more) await a.draws();
      expect([w.there(), decided, officeIdOf(a.tab())]).toEqual([["a"], false, undefined]);
      writing.go();
      await passes(20);
      expect([saved, decided, w.there(), w.seen.asked, a.files().error, io.sent.length]).toEqual([true, true, more ? ["a"] : [], 0, null, 1]);
      if (more) expect([a.tab().meta.label, a.tab().meta.dirty]).toEqual(["a.meno", true]);
      await unmount!();
      unmount = undefined;
      Object.assign(io, { sends: undefined, writes: undefined, refuses: false });
      io.sent.length = 0;
    }
  });

  it("while a first Save As asks where, or writes, waits for it: no file, closed; written whole, closed; more drawn meanwhile, that file's tab", async () => {
    for (const how of ["cancelled", "fails", "whole", "more"] as const) {
      const w = await windowOf("a");
      const a = w.of("a");
      await a.draws();
      const asking = held();
      Object.assign(io, { picks: asking.till, picked: how === "cancelled" ? null : "C:\\w\\a.meno", fails: how === "fails" });
      await act(async () => void a.files().saveAs());
      await act(async () => void w.leaving.documentGone("a"));
      await passes(20);
      expect([w.there(), officeIdOf(a.tab())], how).toEqual([["a"], undefined]);
      const writing = held();
      io.writes = writing.till;
      asking.go();
      await passes(20);
      if (how === "more") await a.draws();
      writing.go();
      await passes(20);
      expect([w.there(), w.seen.asked], how).toEqual([how === "more" ? ["a"] : [], 0]);
      if (how === "more") expect([a.tab().meta.label, a.doc.history().dirty]).toEqual(["a.meno", true]);
      await unmount!();
      unmount = undefined;
      Object.assign(io, { picks: undefined, writes: undefined, fails: false });
    }
  });

  it("in the very moment a first Save As is written, names the tab after that file all the same", async () => {
    const w = await windowOf("a");
    const a = w.of("a");
    const writing = held();
    Object.assign(io, { picked: "C:\\w\\a.meno", writes: writing.till });
    await act(async () => void a.files().saveAs());
    await a.draws();
    await act(async () => {
      void w.leaving.documentGone("a");
      writing.go();
      await new Promise((r) => setTimeout(r, 20));
    });
    expect([w.there(), a.tab().meta.label]).toEqual([["a"], "a.meno"]);
  });

  it("in the middle of a stroke, leaves the page as it is - the stroke, what is selected, the view; with all else in the file, waits for the stroke's end", async () => {
    const w = await windowOf("a", "drawn", "dropped");
    const a = w.of("a");
    await a.savedAs();
    await a.draws();
    const [first] = a.store.getState().model.atoms;
    const begin = (t: ReturnType<typeof w.of>) => act(async () => void t.store.setState({ extend: { ...t.store.getState().extend, active: true } }));
    await act(async () => a.store.setState({ sel: { ...a.store.getState().sel, atoms: new Set([first.id]) } }));
    await begin(a);
    const was = a.store.getState();
    await w.gone("a");
    await passes(400);
    const now = a.store.getState();
    expect(a.tab().meta.label).toBe("a.meno");
    for (const k of ["extend", "model", "sel", "fitNonce"] as const) expect((now as never)[k], k).toBe((was as never)[k]);
    for (const how of ["drawn", "dropped"]) {
      const t = w.of(how);
      await t.savedAs();
      await begin(t);
      await act(async () => void w.leaving.documentGone(how));
      await passes(20);
      expect(w.there(), how).toContain(how);
      await act(async () => {
        if (how === "drawn") t.store.getState().addAtom(1.5, 0, "O");
        t.store.setState({ extend: { ...t.store.getState().extend, active: false } });
      });
      await passes(20);
      expect(w.there().includes(how), how).toBe(how === "drawn");
    }
  });

  it("as its tab is being closed: asks about the file as of any tab, and says nothing of the document", async () => {
    const w = await windowOf("a");
    const a = w.of("a");
    await a.savedAs();
    await a.draws();
    const sending = held();
    Object.assign(io, { sends: sending.till, refuses: true });
    await act(async () => w.leaving.closeTab("a"));
    await w.gone("a");
    sending.go();
    await passes(20);
    expect([w.there(), w.seen.shown, a.files().error]).toEqual([["a"], { kind: "tab", id: "a", after: undefined }, null]);
    expect(w.leaving.question(w.seen.shown!, []).title).toBe('Close "a.meno"?');
    w.leaving.question(w.seen.shown!, []).onSave!();
    await passes(50);
    expect([w.there(), w.seen.closed]).toEqual([[], ["a"]]);
  });
});
