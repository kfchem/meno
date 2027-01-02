/**
 * The app's shell (App) and how a tab, and the window, are left
 * (ui/views/leaving): what the window's own closing, a tab's × and the
 * question itself hand over to that, and what of it is drawn. All the shell
 * draws besides is left out here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import App from "./App";
import type { TabInstance } from "./lib/core";
import type { DocumentStore } from "./lib/doc";
import { beingWritten } from "./lib/doc/beingWritten";
import { IS_MAC } from "./lib/doc/shortcuts";
import type { TabsController } from "./ui/layouts/TopBar";
import { useNotices } from "./ui/notices";
import { usePdfAnalyses } from "./ui/pdfAnalyses";
import { forgetIndex, indexPdf } from "./ui/features/Workspace/utils/compoundIndex";
import type { WorkspaceDocument } from "./ui/features/Workspace/document";
import { storeOf } from "./ui/features/Workspace/store";
import type { LeavingAsked } from "./ui/views/leaving";
import { askToOpenFiles } from "./ui/layouts/commands";
import { setFileTaker } from "./ui/views/files";
import { registerKinds } from "./lib/io/kinds";
import { setInstalled } from "./lib/plugins/inPlace";
import { platform, setPlatform } from "./lib/platform";
import { office } from "./lib/platform/app/office";
import { desktop } from "./lib/platform/app/transport";

await (await import("./test/appsFiles")).appsFiles();
(await import("./test/appsPlugins")).appsPlugins();
setPlatform({ ...platform(), office: office(desktop) });

// (the shell as its parts have it: the tabs' controller, the tabs and their documents, the question drawn; the window's own closing; and how it came out)
const app = vi.hoisted(() => ({
  ctl: null as unknown,
  deck: null as null | { tabs: Record<string, unknown>; getDocument: (tab: unknown) => unknown },
  /** The tabs as each drawing of the window had them, by name and kind. */
  drew: [] as string[],
  drawn: null as unknown,
  /** How many questions came, each of its own. */
  came: 0,
  /** The tab whose workspace's notices the corner is given to show. */
  noticesOf: undefined as string | null | undefined,
  /** What is said at the window's edge. */
  said: null as unknown,
  closeRequested: null as null | ((e: { preventDefault: () => void }) => void),
  left: [] as string[],
  /** The files given to Meno from outside as it starts, and what is on the disk. */
  given: [] as string[],
  disk: {} as Record<string, string>,
  /** The files still being read, each till what it waits for; who hears that more were given; and what the app menu's Undo was last told. */
  reading: {} as Record<string, Promise<unknown>>,
  moreGiven: null as null | (() => void),
  undoOn: undefined as unknown,
  /** Who hears the app menu's items, and how often the window was told to close. */
  menu: new Set<(e: { payload: unknown }) => void>(),
  windowClosed: 0,
  /** The structures Office has asked to have opened, and who hears of Office. */
  pending: [] as { id: number; record: string; name: string }[],
  ole: {} as Record<string, (e: { payload: unknown }) => void>,
}));
// (Meno's back end has nothing to say: no page before this one that stopped, Meno not started from inside another app, no file opened, no plugin set up)
vi.mock("@tauri-apps/api/core", async (real) => ({
  ...(await real<object>()),
  isTauri: () => true,
  invoke: async (what: string, given?: { path?: string; undo?: unknown }) => (what === "edit_menu_state" ? void (app.undoOn = given!.undo) : what === "ole_take_pending" ? app.pending.splice(0) : what === "ole_started_for_office" ? true : what === "true_path_of" ? given!.path : what.startsWith("page_came_back") ? null : what === "kept_apart" ? false : what === "opened_files" ? app.given.splice(0) : what === "page_hold_opens" ? null : []),
}));
vi.mock("@tauri-apps/plugin-fs", async (real) => ({ ...(await real<object>()), readFile: async (path: string) => (await app.reading[path], new TextEncoder().encode(app.disk[path])) }));
vi.mock("./lib/net/network", async (real) => ({ ...(await real<object>()), startNetwork: async () => undefined, applyNetworkSettings: async () => undefined }));
vi.mock("@tauri-apps/api/event", async (real) => ({
  ...(await real<object>()),
  listen: async (name: string, run: (e: { payload: unknown }) => void) => {
    if (name === "edit-menu") app.menu.add(run);
    if (name === "opened-files") app.moreGiven = () => run({ payload: null });
    if (name.startsWith("ole-")) app.ole[name] = run;
    return () => void app.menu.delete(run);
  },
}));
vi.mock("@tauri-apps/api/window", async (real) => ({
  ...(await real<object>()),
  getCurrentWindow: () => ({ onCloseRequested: async (asked: typeof app.closeRequested) => ((app.closeRequested = asked), () => undefined), close: async () => void app.windowClosed++ }),
}));
vi.mock("./lib/update", async (real) => ({ ...(await real<object>()), windowLeft: async (how: string) => void app.left.push(how), startUpdates: () => () => undefined }));
// (nothing eases away here: gone as it is gone)
vi.mock("motion/react", async (real) => {
  const { useEffect } = await import("react");
  type Drawn = { key?: string; props: { children: [{ props: { children: unknown } }] } } | null | false;
  function AnimatePresence({ children }: { children: Drawn | Drawn[] }) {
    const notice = [children].flat().find((c) => c && c.key === "notice");
    const said = notice ? notice.props.children[0].props.children : null;
    useEffect(() => {
      if (!said) return;
      app.said = said;
      return () => void (app.said = null);
    }, [said]);
    return children;
  }
  return { ...(await real<object>()), AnimatePresence };
});
const none = vi.hoisted(() => async () => ({ default: () => null }));
vi.mock("./ui/layouts/TopBar", () => ({ default: ({ ctl }: { ctl: unknown }) => ((app.ctl = ctl), null) }));
vi.mock("./ui/views", async (real) => ({ ...(await real<object>()), Deck: (deck: NonNullable<typeof app.deck>) => (app.drew.push(Object.values(deck.tabs).map((t) => `${(t as TabInstance).meta.label}: ${(t as TabInstance).content.kind}`).join(", ")), (app.deck = deck), null) }));
vi.mock("./ui/layouts/QuestionLayer", () => ({ default: ({ children }: { children: unknown }) => children }));
vi.mock("./ui/layouts/ConfirmDiscard", async () => {
  const { useEffect } = await import("react");
  function Asked(asked: object) {
    useEffect(() => void app.came++, []);
    useEffect(() => {
      app.drawn = asked;
      return () => void (app.drawn = null);
    });
    return null;
  }
  return { default: Asked };
});
vi.mock("./ui/network/NetworkToasts", () => ({ default: (p: { front?: string | null }) => ((app.noticesOf = p.front), null) }));
vi.mock("./ui/network/ConsentDialog", none);
vi.mock("./ui/network/FirstSetUpCard", none);
vi.mock("./ui/network/UpdateNotice", none);
vi.mock("./ui/features/TextEditor/TextMenuHost", none);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// (what the shell itself draws besides: its own boxes, and what it says at the window's edge)
extend({ Div: THREE.Group, Input: THREE.Group, Span: THREE.Group, Button: THREE.Group } as never);

const canvas = () => ({ style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as HTMLCanvasElement;
const nothing = { render: () => {}, setPixelRatio: () => {}, setSize: () => {}, getPixelRatio: () => 1, shadowMap: {}, xr: { addEventListener: () => {}, removeEventListener: () => {}, setAnimationLoop: () => {} } };

/** The engine's collector, asked to run now (Node's own way to it), and a holder that does not keep what it holds. */
setFlagsFromString("--expose_gc");
const collect = runInNewContext("gc") as () => void;
const Weakly = (globalThis as unknown as { WeakRef: new (of: object) => { deref(): object | undefined } }).WeakRef;

/** Meno's window, as the chemist has it. */
async function shell(opened?: string[]) {
  const at = canvas();
  const root = createRoot(at);
  await act(async () => {
    await root.configure({ gl: { ...nothing, domElement: at } as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never" });
    root.render(<App opened={opened} />);
  });
  unmount = () => act(async () => root.unmount());
  const ctl = () => app.ctl as TabsController;
  const docOf = (id: string) => app.deck!.getDocument(app.deck!.tabs[id]) as DocumentStore<Record<string, unknown>>;
  return {
    ctl,
    docOf,
    asked: () => app.drawn as LeavingAsked | null,
    /** The window asked to close, by any way there is: whether it was kept from closing by itself. */
    closes: async () => {
      let kept = false;
      await act(async () => app.closeRequested!({ preventDefault: () => void (kept = true) }));
      return kept;
    },
    changes: (id: string) => act(async () => void docOf(id).edit("draw", (d) => ({ ...d, captions: [{}] }))),
    does: (what: () => unknown) => act(async () => void what()),
    waits: (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms)))),
  };
}

/** A file being written, till told how it ends. */
async function writing(path: string, tab?: string) {
  let end!: (ok: boolean) => void;
  let over: Promise<unknown> = Promise.resolve();
  await act(async () => void (over = beingWritten(path, () => new Promise<boolean>((y, n) => (end = (ok) => (ok ? y(true) : n(new Error("made up: the disk is full"))))), tab).catch(() => false)));
  return (ok = true) => act(async () => (end(ok), void (await over)));
}

let unmount: () => Promise<void>;
beforeEach(() => {
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout, getSelection: () => null }));
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible", body: {}, documentElement: { style: {} } }));
});
afterEach(async () => {
  await unmount();
  app.left.length = 0;
  app.drew.length = 0;
  vi.unstubAllGlobals();
});

describe("the app's shell, left", () => {
  it("has the window's closing asked about, waited for and ended as ui/views/leaving has it, what is asked drawn as it stands", async () => {
    const w = await shell();
    expect([await w.closes(), app.left, w.asked()]).toEqual([true, ["none"], null]);
    const [id] = w.ctl().tabOrder;
    await w.changes(id);
    const ended = await writing("C:/w/Large.meno");
    await w.closes();
    expect(app.left).toEqual(["none"]);
    expect([w.asked()!.title, w.asked()!.message]).toEqual([
      "Close Meno?",
      "Some tabs have changes that have not been saved. Closing the window throws them away. Large.meno is still being saved: Meno closes once it is.",
    ]);
    // (what is being written, as it changes; and, not written, a question of its own)
    const [figure, came] = [await writing("C:/w/figure.png"), app.came];
    expect(w.asked()!.message).toMatch(/2 files are still being saved: Meno closes once they are\.$/);
    expect(app.came).toBe(came);
    await figure(false);
    expect([app.came, w.asked()!.message]).toEqual([came + 1, expect.stringMatching(/^figure\.png was not saved\. Some tabs have changes .* Large\.meno is still being saved: Meno closes once it is\.$/)]);
    await w.does(w.asked()!.onCancel);
    expect([w.asked(), app.left]).toEqual([null, ["none", "cancelled"]]);
    await w.closes();
    await w.does(w.asked()!.onDiscard);
    await w.waits(450);
    expect(w.asked()!.title).toBe("Closing once Large.meno is saved");
    await ended(false);
    await w.waits(20);
    // (not one of a tab's: said at the window's edge)
    expect([w.asked(), app.left, app.said]).toEqual([null, ["none", "cancelled", "unsaved"], expect.stringMatching(/Meno is still open: Large\.meno was not saved\.$/)]);
  });

  it("asks once more about what is changed while Meno waits for a file, and about nothing else", async () => {
    const w = await shell();
    const [id] = w.ctl().tabOrder;
    await w.changes(id);
    let ended = await writing("C:/w/Large.meno");
    await w.closes();
    await w.does(w.asked()!.onDiscard);
    await w.changes(id);
    await ended();
    await w.waits(20);
    expect([w.asked()?.title, app.left]).toEqual(["Close Meno?", []]);
    ended = await writing("C:/w/Large.meno");
    await w.does(w.asked()!.onDiscard);
    await ended();
    await w.waits(20);
    expect([w.asked(), app.left]).toEqual([null, ["discarded"]]);
  });

  it("has a tab's × as ui/views/leaving has it: its changes asked about, and the last tab's the window's where a file is being written", async () => {
    const w = await shell();
    const [first] = w.ctl().tabOrder;
    await w.does(() => w.ctl().add());
    const second = w.ctl().tabOrder.find((id) => id !== first)!;
    await w.changes(second);
    await w.does(() => w.ctl().select(first));
    await w.does(() => w.ctl().close(second));
    expect(w.asked()!.title).toMatch(/^Close "/);
    await w.does(w.asked()!.onCancel);
    expect([w.asked(), w.ctl().tabOrder.length, app.left]).toEqual([null, 2, []]);
    await w.does(() => w.ctl().close(second));
    await w.does(w.asked()!.onDiscard);
    expect([w.asked(), w.ctl().tabOrder]).toEqual([null, [first]]);
    const ended = await writing("C:/w/Large.meno");
    await w.does(() => w.ctl().close(first));
    await w.waits(450);
    expect([w.asked()!.title, w.ctl().tabOrder, app.left]).toEqual(["Closing once Large.meno is saved", [first], []]);
    await ended();
    await w.waits(20);
    expect([w.asked(), app.left]).toEqual([null, ["none"]]);
  });

  it("closes the tab in front by Cmd+W, or Ctrl+W, as its × does, asking what it asks; not under a question, and with one tab the window as before", async () => {
    const w = await shell();
    /** The key pressed: on a Mac, the menu's item chosen by it. Whether the page took it. */
    const pressed = async () => {
      const e = Object.assign(new Event("keydown", { cancelable: true }), { key: "w", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false });
      await w.does(() => (IS_MAC ? app.menu.forEach((run) => run({ payload: "close" })) : window.dispatchEvent(e)));
      return e.defaultPrevented;
    };
    const [first] = w.ctl().tabOrder;
    await w.does(() => w.ctl().add());
    await w.does(() => w.ctl().add());
    const [, second, third] = w.ctl().tabOrder;
    expect([w.ctl().activeId, await pressed()]).toEqual([third, !IS_MAC]);
    expect([w.ctl().tabOrder, w.asked()]).toEqual([[first, second], null]);
    await w.changes(second);
    await w.does(() => w.ctl().select(second));
    await pressed();
    expect(w.asked()!.title).toMatch(/^Close "/);
    // (again, under its question: nothing)
    const came = app.came;
    await pressed();
    expect([w.ctl().tabOrder, app.came]).toEqual([[first, second], came]);
    await w.does(w.asked()!.onDiscard);
    expect([w.ctl().tabOrder, app.windowClosed]).toEqual([[first], 0]);
    expect(await pressed()).toBe(false);
    expect([w.ctl().tabOrder, app.windowClosed, app.left]).toEqual([[first], IS_MAC ? 1 : 0, []]);
  });

  it("has the corner show the notices of the workspace in front, and lets go of a workspace's as it is closed", async () => {
    const w = await shell();
    const [first] = w.ctl().tabOrder;
    expect(app.noticesOf).toBe(first);
    await w.does(() => w.ctl().add());
    const second = w.ctl().tabOrder.find((id) => id !== first)!;
    expect(app.noticesOf).toBe(second);
    for (const of of [first, second]) useNotices.getState().show({ id: `print ${of}`, title: "Not in the print", text: "Said.", stays: true, of });
    await w.does(() => w.ctl().select(first));
    expect(app.noticesOf).toBe(first);
    await w.does(() => w.ctl().close(second));
    expect(useNotices.getState().notices.map((n) => n.of)).toEqual([first]);
    useNotices.setState({ notices: [] });
  });

  it("has a workspace's steps leave what Meno itself was working out for them as its tab is closed, no other's", async () => {
    const w = await shell();
    const [first] = w.ctl().tabOrder;
    await w.does(() => w.ctl().add());
    const second = w.ctl().tabOrder.find((id) => id !== first)!;
    const left: string[] = [];
    for (const id of [first, second]) storeOf(w.docOf(id) as DocumentStore<WorkspaceDocument>).setState({ leaveSteps: () => void left.push(id) });
    await w.does(() => w.ctl().close(second));
    expect(left).toEqual([second]);
  });

  it("has a PDF's analysis end as the last tab that has the PDF is closed, and go on as the PDF is opened again", async () => {
    const w = await shell();
    const sha256 = "a".repeat(64);
    const has = (id: string) => w.does(() => w.docOf(id).edit("PDF", (d) => ({ ...d, pdfs: [{ id: 1, name: "paper.pdf", sha256, pages: [[595, 842]], page: 0, x: 0, y: 0 }] })));
    const said = () => usePdfAnalyses.getState().all.map((a) => a.name);
    const another = async () => {
      const were = w.ctl().tabOrder;
      await w.does(() => w.ctl().add());
      return w.ctl().tabOrder.find((id) => !were.includes(id))!;
    };
    const closes = async (id: string) => {
      await w.does(() => w.ctl().close(id));
      await w.does(w.asked()!.onDiscard);
    };
    const [second, third] = [await another(), await another()];
    for (const id of [second, third]) await has(id);
    // (its pages waiting for the hands to rest, for good)
    void indexPdf(sha256, 3, async () => [], () => {});
    expect(said()).toEqual(["paper.pdf"]);
    await closes(second);
    expect(said()).toEqual(["paper.pdf"]);
    await closes(third);
    expect(said()).toEqual([]);
    await has(await another());
    expect(said()).toEqual(["paper.pdf"]);
    forgetIndex(sha256);
    usePdfAnalyses.setState({ all: [] });
  });

  it("lets go of a page's document once the page is closed, the first one's as any other's: its undo history goes with it", async () => {
    const w = await shell();
    const [first] = w.ctl().tabOrder;
    // (only told whether it is still there: held by nothing here)
    const docs = [new Weakly(w.docOf(first))];
    await w.changes(first);
    await w.does(() => w.ctl().add());
    const second = w.ctl().tabOrder.find((id) => id !== first)!;
    docs.push(new Weakly(w.docOf(second)));
    await w.changes(second);
    await w.does(() => w.ctl().add());
    for (const id of [first, second]) {
      await w.does(() => w.ctl().close(id));
      await w.does(w.asked()!.onDiscard);
    }
    // (drawn again since, so that the drawing before is no longer React's own)
    const [left] = w.ctl().tabOrder;
    for (let i = 0; i < 3; i++) await w.changes(left);
    await w.does(() => w.ctl().add());
    await w.does(() => w.ctl().select(left));
    let gone = 0;
    for (let i = 0; i < 20 && gone < docs.length; i++) {
      await w.waits(10);
      collect();
      gone = docs.filter((d) => d.deref() === undefined).length;
    }
    expect(gone).toBe(2);
    expect(w.docOf(left).getState()).toBeTruthy();
  });

  it("brings in front the tab whose save was not written", async () => {
    const w = await shell();
    const [first] = w.ctl().tabOrder;
    await w.does(() => w.ctl().add());
    expect(w.ctl().activeId).not.toBe(first);
    const ended = await writing("C:/w/Large.meno", first);
    await w.closes();
    await ended(false);
    await w.waits(20);
    expect([w.ctl().activeId, app.left]).toEqual([first, ["unsaved"]]);
  });
});

describe("a structure's file, and one whose reader gives a drawing, handed to Meno as it starts", () => {
  const kind = { id: "doodle-page", name: "Doodle page", extensions: [".doodle"], marks: [{ text: "DOODLE PAGE" }], gives: "drawing" };
  const ofBytes = { id: "doodle-bytes", name: "Doodle bytes", extensions: [".doob"], marks: [{ text: "DOODLE BYTES" }], gives: "drawing", bytes: true };
  const MOL = "\n  made up\n\n  1  0  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 O   0  0\nM  END\n";
  const manifest = JSON.stringify({ id: "doodle", name: "Doodle files", version: "0.1.0", contract: 2, licence: "MIT", environment: "uv", kinds: [kind, ofBytes], reads: ["doodle-page", "doodle-bytes"] });
  afterEach(() => {
    setInstalled([]);
    registerKinds([]);
  });

  it.each([["one.mol", MOL], ["one.doodle", "DOODLE PAGE\n"], ["one.doob", "\u0000DOODLE BYTES\u0000"]])("%s goes onto the canvas in front as a file put on it, the tab's name as it was", async (name, text) => {
    setInstalled([{ id: "doodle", version: "0.1.0", dir: "/data/plugins/doodle/0.1.0", manifest, grammars: {} }]);
    app.given = [`/w/${name}`];
    app.disk = { [`/w/${name}`]: text };
    const w = await shell();
    await w.waits(50);
    const [id, ...others] = w.ctl().tabOrder;
    const tab = app.deck!.tabs[id] as { meta: { label: string }; content: { data?: { payload?: string } } };
    expect([others, tab.meta.label, tab.content.data?.payload]).toEqual([[], "Workspace", undefined]);
    const taken: unknown[] = [];
    setFileTaker(id, (files) => taken.push(...files.map((f) => [f.name, f.path])))();
    expect(taken).toEqual([[name, `/w/${name}`]]);
  });
});

describe("Meno started by a file", () => {
  const WORKSPACE = JSON.stringify({ format: "meno-workspace", version: 1, atoms: [{ id: 1, el: "O", x: 0, y: 0 }], bonds: [], arrows: [], pluses: [], molecules3d: [] });
  /** The tabs in each drawing of the window, each once as they changed, Meno started with the files `disk` has. */
  const drawn = async (disk: Record<string, string>, given = Object.keys(disk)) => {
    app.given = [...given];
    app.disk = disk;
    const w = await shell(given);
    await w.waits(50);
    return app.drew.filter((d, i) => d !== app.drew[i - 1]);
  };

  it("draws that file's tab first, a text's or a workspace's, and what it holds comes into the same tab: no empty workspace before it", async () => {
    // (its letters measured, all as wide)
    Object.assign(document, { createElement: () => ({ getContext: () => ({ measureText: (t: string) => ({ width: 7 * t.length }) }) }) });
    expect(await drawn({ "/w/notes.md": "# Notes\n" })).toEqual(["notes.md: arriving", "notes.md: workspace"]);
    const [tab] = Object.values(app.deck!.tabs) as TabInstance[];
    expect(tab.content.data).toMatchObject({ readFilled: "text", filename: "notes.md" });
    await unmount();
    app.drew.length = 0;
    expect(await drawn({ "/w/a.meno": WORKSPACE, "/w/b.meno": WORKSPACE })).toEqual(expect.arrayContaining(["a.meno: arriving", "a.meno: workspace, b.meno: workspace"]));
    expect(app.drew.some((d) => d.includes("Workspace:"))).toBe(false);
  });

  it("is an empty workspace where the file could not be read, or is a structure's, there from the first", async () => {
    expect(await drawn({ "/w/cut.meno": WORKSPACE.slice(0, 40) })).toEqual(["cut.meno: arriving", "Workspace: workspace"]);
    await unmount();
    app.drew.length = 0;
    expect(await drawn({ "/w/one.mol": "\n  made up\n\n  1  0  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 O   0  0\nM  END\n" })).toEqual(["Workspace: workspace"]);
  });

  const measured = () => Object.assign(document, { createElement: () => ({ getContext: () => ({ measureText: (t: string) => ({ width: 7 * t.length }) }) }) });
  /** Meno started by the files of `disk` in `given`, `slow` of them still being read: the window, and that one read. */
  const reading = async (disk: Record<string, string>, given: string[], slow: string) => {
    let read!: () => void;
    app.reading = { [slow]: new Promise<void>((done) => (readAll = read = done)) };
    app.given = [...given];
    app.disk = disk;
    const w = await shell(given);
    await w.waits(30);
    return { w, now: () => app.drew[app.drew.length - 1], read: async () => (await w.does(read), await w.waits(30)) };
  };
  let readAll = () => {};
  afterEach(async () => {
    await act(async () => readAll());
    app.reading = {};
  });

  it("its tab is for that file alone: what else comes while it is read has a tab of its own", async () => {
    measured();
    const { w, now, read } = await reading({ "/w/slow.md": "# Slow\n", "/w/next.md": "# Next\n" }, ["/w/slow.md"], "/w/slow.md");
    expect(now()).toBe("slow.md: arriving");
    const [first] = w.ctl().tabOrder;
    app.given = ["/w/next.md"];
    await w.does(() => app.moreGiven!());
    await w.waits(30);
    expect(now()).toBe("slow.md: arriving, next.md: workspace");
    await read();
    expect(w.ctl().tabOrder.map((id) => (app.deck!.tabs[id] as TabInstance).meta.label)).toEqual(["slow.md", "next.md"]);
    expect([w.ctl().tabOrder[0], w.ctl().activeId]).toEqual([first, first]);
  });

  it("leaves no tab waiting once all are read: shut where another workspace is there, whatever is in front left in front", async () => {
    measured();
    const { w, now, read } = await reading({ "/w/cut.meno": WORKSPACE.slice(0, 40) }, ["/w/cut.meno"], "/w/cut.meno");
    await w.does(() => w.ctl().add());
    const made = w.ctl().activeId;
    await read();
    expect(now()).toBe("Workspace: workspace");
    expect(w.ctl().activeId).toBe(made);
  });

  it("closed while its file is read, what the file holds comes in a tab of its own", async () => {
    measured();
    const { w, now, read } = await reading({ "/w/slow.md": "# Slow\n" }, ["/w/slow.md"], "/w/slow.md");
    const [first] = w.ctl().tabOrder;
    await w.does(() => w.ctl().openByKind!("settings", { label: "Settings" }));
    await w.does(() => w.ctl().close(first));
    expect(now()).toBe("Settings: settings");
    await read();
    expect(now()).toBe("Settings: settings, slow.md: workspace");
  });

  it.runIf(IS_MAC)("has the app menu's Undo follow what is done in it, as in any tab", async () => {
    measured();
    const { w, read } = await reading({ "/w/slow.md": "# Slow\n" }, ["/w/slow.md"], "/w/slow.md");
    await read();
    expect(app.undoOn).toBe(false);
    await w.changes(w.ctl().tabOrder[0]);
    expect(app.undoOn).toBe(true);
  });

  it("with no file, begins with an empty workspace", async () => {
    expect(await drawn({ "/w/notes.md": "# Notes\n" }, [])).toEqual(["Workspace: workspace"]);
  });
});

describe("a workspace file that is its JSON alone, no zip", () => {
  const ALONE = JSON.stringify({ format: "meno-workspace", version: 1, atoms: [{ id: 1, el: "O", x: 0, y: 0 }], bonds: [], arrows: [], pluses: [], molecules3d: [] });
  const tabs = (w: Awaited<ReturnType<typeof shell>>) => w.ctl().tabOrder.map((id) => {
    const t = app.deck!.tabs[id] as { meta: { label: string }; content: { data: { path?: string; payload?: string } } };
    return [t.meta.label, t.content.data.path, t.content.data.payload];
  });

  it("opens in a tab of its own, to be saved where it lies, given to Meno from outside", async () => {
    app.given = ["/w/early.meno"];
    app.disk = { "/w/early.meno": ALONE };
    const w = await shell();
    await w.waits(50);
    expect(tabs(w)).toEqual([["early.meno", "/w/early.meno", ALONE]]);
  });

  it("opens in a tab of its own, dropped or pasted on a page", async () => {
    const w = await shell();
    await w.does(() => askToOpenFiles([new File([ALONE], "early.meno")]));
    await w.waits(50);
    expect(tabs(w)).toEqual([["early.meno", undefined, ALONE]]);
  });

  it("is said not to read in one line where it does not, and leaves no tab", async () => {
    app.given = ["/w/early.meno"];
    app.disk = { "/w/early.meno": ALONE.slice(0, 40) };
    const w = await shell();
    await w.waits(50);
    expect(tabs(w).map(([name]) => name)).not.toContain("early.meno");
    expect(app.said).toBe("early.meno could not be read: it is not a workspace Meno reads.");
  });
});

describe("structures of an Office document, in a Meno started for it, as the document closes", () => {
  it("one whose file lacks something stays as that file's tab, and Meno with it; the others close, and Meno once none is left", async () => {
    for (const drawn of [true, false]) {
      app.windowClosed = 0;
      app.pending = [7, 8].map((id) => ({ id, record: "{}", name: "Report.docx" }));
      const w = await shell();
      await w.waits(20);
      const labels = () => w.ctl().tabOrder.map((id) => (app.deck!.tabs[id] as { meta: { label: string } }).meta.label);
      expect(labels()).toEqual(["Report.docx - Office", "Report.docx - Office"]);
      const [own, none] = w.ctl().tabOrder;
      await w.does(() => storeOf(w.docOf(own) as unknown as DocumentStore<WorkspaceDocument>).getState().markSavedAs("C:\\w\\scheme.meno"));
      if (drawn) await w.changes(own);
      await w.changes(none);
      await w.does(() => (app.ole["ole-close"]({ payload: 7 }), app.ole["ole-close"]({ payload: 8 }), app.ole["ole-idle"]({ payload: null })));
      await w.waits(20);
      expect([labels(), app.drawn, app.said, app.windowClosed > 0]).toEqual([drawn ? ["scheme.meno"] : [], null, null, !drawn]);
      if (drawn) {
        expect((app.deck!.tabs[own] as TabInstance).content.data).toMatchObject({ officeId: undefined });
        // (its × asks as any tab's, and tells no document)
        await w.does(() => w.ctl().close(own));
        expect(w.asked()!.title).toBe('Close "scheme.meno"?');
        await w.does(() => w.asked()!.onCancel());
      }
      await unmount();
    }
  });
});
