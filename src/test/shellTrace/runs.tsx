/**
 * The runs the trace is taken of (./README.md): what a person does, done
 * through the functions the interface calls, never by a command of the
 * shell's own name - so that a run stays as it is when the call behind it
 * moves. Each has every module fresh. A run is changed only on its own,
 * never together with a move.
 */
import type { ReactElement } from "react";
import { vi } from "vitest";
import type { Doors } from "../../ui/features/Workspace/parts/registry";
import type { Answers, StandIn } from "./shell";

export type Run = { answers?: Answers; go: (shell: StandIn) => Promise<void> };

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** What writes the slides' PDF and Export's, there from the start in the app (Workspace/parts/all): of its part, what a run asks (the rest is drawn, and wants a window). */
const paperThere = async () => {
  const [{ partPdf }, { pdfDeps, writeSlides }, { give }] = await Promise.all([import("../../ui/features/Workspace/presenting/partPdf"), import("../../ui/features/Workspace/presenting/writeSlides"), import("../../ui/features/Workspace/parts/registry")]);
  give("presenting", { partPdf, pdfDeps, writeSlides } as Doors["presenting"]);
};
/** Longer than Settings wait before they are written (appSettings `SAVE_DELAY_MS`). */
const SAVED = 600;
const SHA = "a".repeat(64);
/** What a render made, by its file's ending: the first box of a film and of one with transparency, and a picture of one pixel. */
const MADE: Record<string, Uint8Array> = {
  mp4: new Uint8Array([0, 0, 0, 16, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 1]),
  mov: new Uint8Array([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20, 0, 0, 2, 0, 0x71, 0x74, 0x20, 0x20]),
  png: Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0)),
};
/** What is held of a PDF of one sheet. */
const HELD = { sha256: SHA, size: 12, pages: [[595, 842]] };
/** A part of a page as the reader draws it: one pixel, packed, its picture four bytes. */
function drawnPart(): ArrayBuffer {
  const out = new DataView(new ArrayBuffer(20));
  [1, 1, 0, 1, 0x474e5089].forEach((v, i) => out.setUint32(i * 4, v, true));
  return out.buffer;
}
/** A chain of bonds across a page, as wide as its words. */
const CHAIN = Array.from({ length: 40 }, (_, i) => [60 + i * 12.47, 260 + (i % 2 ? 7.2 : 0)]);
const FIGURE = { paths: [{ fill: null, stroke: "#000000ff", width: 0.6, d: CHAIN.map(([x, y], i) => [i ? "L" : "M", x, y]) }], letters: [], pictures: [] };
const PICTURE = { paths: [], letters: [], pictures: [[10, 20, 110, 70]] };
/** What that page is made of, 20 bytes a thing: three lines of words, and the chain. */
function pageThings(): ArrayBuffer {
  const things = [...[50, 62, 74].map((y) => [1, 60, y, 530, y + 9]), [2, 60, 260, 60 + 39 * 12.47, 267.2]];
  const out = new DataView(new ArrayBuffer(things.length * 20));
  things.forEach(([kind, ...box], i) => (out.setUint32(i * 20, kind, true), box.forEach((v, k) => out.setFloat32(i * 20 + 4 + k * 4, v, true))));
  return out.buffer;
}

/** What is in Meno's local data folder as a plugin is set up, by its path there; what the shell does as it is asked for a step of it, given by the run. */
const plugged = { there: new Map<string, string>(), fetching: () => {}, spawned: 0, tell: (() => {}) as StandIn["tell"], halts: "none", stopped: () => {} };
type EnvAsked = { payload: { venvHome: string; venvPythonRel: string } };
/** Two of the tests' made-up plugins (src/test/plugins), each found by what it does: one that only reads files, of the most kinds, as its folder holds it; and the program, installed separately, of the one that has the most steps for its own. */
type Declared = { id: string; version: string; name: string; reads?: unknown[]; steps?: unknown[]; installed?: { name: string; label: string; files: Record<string, string> }[] };
const DECLARED = Object.values(import.meta.glob<string>("/src/test/plugins/*/manifest.json", { eager: true, query: "?raw", import: "default" })).map((text) => ({ text, is: JSON.parse(text) as Declared }));
const most = (of: (p: Declared) => number) => DECLARED.reduce((a, b) => (of(b.is) > of(a.is) ? b : a));
const READS = most((p) => (p.steps?.length ? 0 : (p.reads?.length ?? 0)));
const RUNS_ONE = most((p) => (p.installed?.length ? (p.steps?.length ?? 0) : 0)).is;
const PROGRAM = RUNS_ONE.installed![0];

/** `what` done, each question the network is asked for by it answered `yes`. */
async function answered<T>(lines: string[], yes: boolean, what: () => Promise<T>): Promise<T> {
  const { useNetwork } = await import("../../lib/net/network");
  const stop = useNetwork.subscribe((s) => {
    if (!s.asking) return;
    lines.push(`# ${s.asking.title} ${yes ? "Yes" : "No"}`);
    s.asking.answer(yes);
  });
  return what().finally(stop);
}

async function started(): Promise<void> {
  const { installLog } = await import("../../lib/log");
  installLog();
  const { refreshPlugins } = await import("../../lib/plugins/inPlace");
  const { beforeFirstDraw } = await import("../../startUp");
  await beforeFirstDraw(() => refreshPlugins());
}

/** A workspace with ethane drawn on it, and its Save and Export as its page has them. */
async function workspace() {
  const { act } = await import("react");
  const { createRoot } = await import("@react-three/fiber");
  const { createWorkspaceDocument } = await import("../../ui/features/Workspace/document");
  const { EditorProvider, storeOf } = await import("../../ui/features/Workspace/store");
  const { useFileActions } = await import("../../ui/features/Workspace/fileActions");
  // (what makes an exported file, there from the start in the app: Workspace/parts/all)
  await import("../../testing/exportingThere");
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const doc = createWorkspaceDocument();
  storeOf(doc).getState().addBondedPair({ x: -1, y: 0 }, { x: 1, y: 0 });
  const held: { files?: ReturnType<typeof useFileActions> } = {};
  function Probe() {
    held.files = useFileActions(undefined, "t");
    return null;
  }
  const none = () => undefined;
  const events = { addEventListener: none, removeEventListener: none };
  const canvas = { style: {}, width: 10, height: 10, ...events } as unknown as HTMLCanvasElement;
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, ...events }, xr: { enabled: false, ...events } } as Record<string | symbol, unknown>, {
    get: (t, k) => (k in t ? t[k] : k === "then" ? undefined : none),
  });
  const root = createRoot(canvas);
  await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
  await act(async () => root.render(<EditorProvider tabId="t" document={doc}><Probe /></EditorProvider>));
  return {
    done: async (what: (files: ReturnType<typeof useFileActions>) => Promise<unknown>) => {
      await act(async () => void (await what(held.files!)));
      if (held.files!.error) throw new Error(held.files!.error);
    },
    /** The workspace's store. */
    store: storeOf(doc),
    gone: () => act(async () => root.unmount()),
  };
}

/**
 * A part of the interface made, with no document to draw it in: what each of its elements was last given is kept as it is
 * made, and `press` calls the `onClick` of the one that says `name`. `wrap`: what it stands in (a workspace's store).
 * Called before anything of it is loaded.
 */
async function partOfPage(load: () => Promise<ReactElement>) {
  type Given = { "aria-label"?: string; onClick?: () => void; children?: unknown };
  const made: Given[] = [];
  vi.doMock("react/jsx-dev-runtime", async () => {
    const real = await vi.importActual<typeof import("react/jsx-dev-runtime")>("react/jsx-dev-runtime");
    const parts = (c: unknown): unknown => (Array.isArray(c) ? c.map(parts) : c && typeof c === "object" ? c : null);
    // (an element of the page's own: its props kept, and only the parts in it made)
    const jsxDEV = (type: unknown, props: Given, key: string | undefined, ...rest: [boolean, never, unknown]) =>
      typeof type === "string" ? (made.push(props), real.jsxDEV(real.Fragment, { children: parts(props.children) } as never, key, ...rest)) : real.jsxDEV(type as never, props as never, key, ...rest);
    return { ...real, jsxDEV };
  });
  const { act } = await import("react");
  const { createRoot, extend } = await import("@react-three/fiber");
  const { Group } = await import("three");
  // (what is made by another package - an icon, a part that eases - stands as a part with nothing to be seen)
  extend({ Svg: Group, Path: Group, G: Group, Div: Group, Span: Group, Button: Group } as never);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const none = () => undefined;
  const events = { addEventListener: none, removeEventListener: none };
  const canvas = { style: {}, width: 10, height: 10, ...events } as unknown as HTMLCanvasElement;
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, ...events }, xr: { enabled: false, ...events } } as Record<string | symbol, unknown>, {
    get: (t, k) => (k in t ? t[k] : k === "then" ? undefined : none),
  });
  const root = createRoot(canvas);
  await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
  const element = await load();
  await act(async () => root.render(element));
  return {
    press: async (name: string) => {
      const one = [...made].reverse().find((g) => g.onClick && (g["aria-label"] === name || [g.children].flat().includes(name)));
      if (!one) throw new Error(`Nothing to press says ${name}: ${made.flatMap((g) => (g.onClick ? [g["aria-label"] ?? String(g.children)] : [])).join(", ")}`);
      await act(async () => {
        one.onClick!();
        await pause(20);
      });
    },
    gone: async () => {
      await act(async () => root.unmount());
      vi.doUnmock("react/jsx-dev-runtime");
    },
  };
}

/** A part of the page that takes drops of anything (lib/drop), what is dropped on it read at once, and the page's own drag events told to it by name; `off` is a place beside it. */
async function dropZone(lines: string[]) {
  const { act } = await import("react");
  const { createRoot } = await import("@react-three/fiber");
  const { useDropZone } = await import("../../lib/drop");
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const off = { parentElement: null };
  const zone = { parentElement: null, getBoundingClientRect: () => ({ x: 10, y: 20, width: 300, height: 200 }) } as unknown as Element;
  const heard: [string, (e: unknown) => void][] = [];
  vi.stubGlobal("document", {
    addEventListener: (name: string, l: (e: unknown) => void) => void heard.push([name, l]),
    removeEventListener: () => undefined,
    // (the zone is all that is right of 10)
    elementFromPoint: (x: number) => (x >= 10 ? zone : off),
  });
  const ref = { current: zone };
  const said = (what: string) => void lines.push(`# the zone: ${what}`);
  function Zone() {
    useDropZone(ref, {
      takes: () => true,
      enter: () => said("a drag over it"),
      leave: () => said("gone off it"),
      drop: (d) => {
        said(`dropped at ${d.x}, ${d.y}, ${d.files.length} files`);
        void d.read(["meno", "png"]);
      },
    });
    return null;
  }
  const none = () => undefined;
  const events = { addEventListener: none, removeEventListener: none };
  const canvas = { style: {}, width: 10, height: 10, ...events } as unknown as HTMLCanvasElement;
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, ...events }, xr: { enabled: false, ...events } } as Record<string | symbol, unknown>, {
    get: (t, k) => (k in t ? t[k] : k === "then" ? undefined : none),
  });
  const root = createRoot(canvas);
  await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
  await act(async () => root.render(<Zone />));
  return {
    /** The page's own event `name`, of a drag that carries `types`. */
    event: async (name: string, types: string[]) => {
      const e = { target: zone, relatedTarget: null, clientX: 30, clientY: 40, defaultPrevented: false, preventDefault: none, dataTransfer: { types, files: types.includes("Files") ? [new File(["CCO"], "a.smi")] : [], dropEffect: "none" } };
      for (const [n, l] of heard) if (n === name) l(e);
      await pause(0);
    },
    gone: () => act(async () => root.unmount()),
  };
}

export const RUNS: Record<string, Run> = {
  "start and settings": {
    answers: { "plugin:fs|exists": true, "plugin:fs|read_text_file": () => new TextEncoder().encode('{ "format": 1, "drawingStyle": { "preset": "rsc", "changes": {} } }').buffer, plugins_installed: [], net_state: { offline: false, granted: [], tasks: [], connections: [] } },
    go: async ({ step }) => {
      step("Meno starts");
      await started();
      const { useAppSettings } = await import("../../lib/settings/appSettings");
      const { startNetwork, applyNetworkSettings } = await import("../../lib/net/network");
      const s = useAppSettings.getState();
      if (s.error || s.drawingStyle.preset !== "rsc") throw new Error(`Settings not read: ${s.error}`);
      step("the network brought into line with Settings");
      // (after its listeners it looks for the page's document, which there is none of here)
      await startNetwork().catch(() => undefined);
      await applyNetworkSettings(s.network);
      step("two settings changed one after the other: written once");
      s.setPictures({ dpi: 1200 });
      s.setCanvas({ resolution: 2 });
      await pause(SAVED);
      step("a setting put back");
      s.setCanvas({ resolution: "display" });
      await pause(SAVED);
    },
  },
  "a first start, without a settings file": {
    answers: { "plugin:fs|exists": false, plugins_installed: [] },
    go: async ({ step }) => {
      await started();
      const { useAppSettings } = await import("../../lib/settings/appSettings");
      if (!useAppSettings.getState().loaded || useAppSettings.getState().error) throw new Error("Settings not read");
      step("a setting changed");
      useAppSettings.getState().setPictures({ dpi: 1200 });
      await pause(SAVED);
    },
  },
  typefaces: {
    answers: { font_families: ["Arial", "Georgia"], font_file: new ArrayBuffer(4) },
    go: async ({ step }) => {
      const { cutRead, requestCut, requestTypeface, systemTypefaces, typefaceRead, useLabelFonts } = await import("../../ui/fonts/typefaces");
      step("the computer's typefaces listed, twice");
      await systemTypefaces();
      await systemTypefaces();
      step("one asked for, and its bold");
      requestTypeface("Georgia");
      await typefaceRead("Georgia");
      // (its file here is no font: taken as one that was read, as a cut is asked for only then)
      useLabelFonts.setState((s) => ({ state: { ...s.state, Georgia: "ready" } }));
      requestCut("Georgia", { bold: true });
      await cutRead("Georgia", { bold: true });
    },
  },
  "typefaces, those the computer has not": {
    answers: {
      font_families: () => Promise.reject(new Error("not listed")),
      font_file: (of: { family: string; weight?: number }) => (of.family === "Liberation Sans" && of.weight === undefined ? new ArrayBuffer(4) : Promise.reject(new Error("no such face"))),
    },
    go: async ({ step, lines }) => {
      const { cutRead, systemTypefaces, typefaceRead, useLabelFonts } = await import("../../ui/fonts/typefaces");
      const how = (name: string) => void lines.push(`# ${name}: ${useLabelFonts.getState().state[name]}`);
      step("a list that is refused");
      lines.push(`# listed: ${(await systemTypefaces()).length}`);
      step("one there is nothing like");
      await typefaceRead("Some Sans");
      how("Some Sans");
      step("one with others drawn to its widths, and its bold and italic, asked for by the name it was found under");
      await typefaceRead("Arial");
      // (its file here is no font: taken as one that was read, as a cut is asked for only then)
      useLabelFonts.setState((s) => ({ state: { ...s.state, Arial: "ready" } }));
      await cutRead("Arial", { bold: true, italic: true });
      how("Arial|bolditalic");
    },
  },
  clipboard: {
    answers: { clipboard_takes: ["meno", "text", "png"], clipboard_read: { flavor: "text", text: "CCO" }, clipboard_file_names: ["a.mol", "b.png"], clipboard_file: new ArrayBuffer(3), open_workspaces_from: 1, drag_read: null },
    go: async ({ step }) => {
      const c = await import("../../lib/clipboard");
      step("a copy: a text and a picture");
      await c.clipboardTakes();
      await c.writeClipboard([{ flavor: "text", text: "CCO" }, { flavor: "png", bytes: new Uint8Array([137, 80, 78, 71]) }]);
      step("a paste");
      await c.readClipboard(["meno", "text"]);
      await c.clipboardFiles();
      await c.openWorkspacesFrom("clipboard");
      step("a drop");
      await c.openWorkspacesFrom("drag");
      await c.readDrop(["meno", "png"]);
    },
  },
  "a drag caught by the shell": {
    answers: { drop_catch: true, drag_read: null },
    go: async ({ step, tell, lines }) => {
      const page = await dropZone(lines);
      step("files come over the page and are dropped: the page's own");
      await page.event("dragenter", ["Files"]);
      await page.event("dragover", ["Files"]);
      await page.event("drop", ["Files"]);
      step("a drag the page cannot read comes over: caught, once");
      await page.event("dragenter", []);
      await page.event("dragover", []);
      await page.event("dragover", []);
      step("the shell tells where it goes: over the zone, off it, over it again, and dropped");
      for (const [phase, x] of [["enter", 30], ["over", 31], ["over", 5], ["over", 6], ["over", 32], ["drop", 33]] as const) {
        tell("native-drag", { phase, x, y: 40 });
        await pause(0);
      }
      step("another, that leaves");
      await page.event("dragenter", []);
      tell("native-drag", { phase: "enter", x: 30, y: 40 });
      tell("native-drag", { phase: "leave", x: 0, y: 0 });
      await pause(0);
      step("another, dropped on the page itself all the same: let go");
      await page.event("dragenter", []);
      await page.event("drop", []);
      await page.gone();
    },
  },
  "a drag the shell does not catch": {
    answers: { drop_catch: false, drag_read: null },
    go: async ({ step, lines }) => {
      const page = await dropZone(lines);
      step("a drag comes over: asked once, and dropped on the page");
      await page.event("dragenter", []);
      await page.event("dragover", []);
      await page.event("drop", []);
      step("the next: not asked again");
      await page.event("dragenter", []);
      await page.event("drop", []);
      await page.gone();
    },
  },
  office: {
    answers: { ole_started_for_office: true, ole_in_use: true, ole_take_pending: [] },
    go: async ({ step, tell, lines }) => {
      const o = await import("../../lib/ole");
      await o.startedForOffice();
      await o.officeInUse();
      const stop = o.watchOffice(
        () => void lines.push("# asked to open one"),
        (id) => void lines.push(`# done with ${id}`),
        () => void lines.push("# none held any more"),
      );
      await pause(0);
      tell("ole-open", null);
      await o.takeOfficeStructures();
      step("a structure sent back, and let go");
      await o.sendToOffice(7, "record", new Uint8Array([1, 0, 0, 0]));
      await o.letOfficeGo(7);
      tell("ole-close", 7);
      tell("ole-idle", null);
      stop();
      await pause(0);
    },
  },
  pdf: {
    answers: { pdf_hold_path: HELD, pdf_hold_bytes: HELD, pdf_unlock: HELD, pdf_make: HELD, pdf_bytes: new ArrayBuffer(4), pdf_links: [], pdf_printing: "full" },
    go: async ({ step }) => {
      const reader = await import("../../lib/pdf/reader");
      const { makePdf } = await import("../../lib/pdf/make");
      const print = await import("../../lib/pdf/print");
      const { textOf } = await import("../../lib/pdf/text");
      const { figuresOn } = await import("../../lib/pdf/figures");
      step("opened by its path, by its bytes, and one with a password");
      await reader.holdPdfPath("/papers/a.pdf");
      await reader.holdPdfBytes(new Uint8Array([37, 80, 68, 70]));
      await reader.unlockPdf(SHA, "open");
      await reader.pdfBytes(SHA);
      step("a page's links, its text and its figures");
      await new Promise<void>((came) => void (reader.linksOf(SHA, 0, came) && came()));
      await textOf(SHA, 0).catch(() => undefined);
      await figuresOn(SHA, 0).catch(() => undefined);
      step("made of its pages, and printed");
      await makePdf({ pages: [{ sha: SHA, page: 0, turn: 90 }], numbers: { prefix: "S", start: 1, at: "centre" } });
      await print.printingOf(SHA);
      await print.askWindowToPrint();
      await print.askWindowToPrint([595, 842]);
    },
  },
  "the pages of a PDF drawn": {
    answers: { pdf_hold_bytes: HELD, pdf_bytes: new ArrayBuffer(4), pdf_render: () => drawnPart() },
    go: async ({ step }) => {
      vi.stubGlobal("createImageBitmap", async () => ({ close: () => undefined }));
      const { boxPicture, drawPart, holdPdfsOf } = await import("../../lib/pdf/reader");
      step("a workspace's own PDFs held as it opens, one of them not whole in its file");
      const [whole, not] = ["b".repeat(64), "c".repeat(64)];
      const refused: string[] = [];
      holdPdfsOf({ files: [{ sha256: whole, media: "application/pdf" }, { sha256: not, media: "application/pdf", name: "b.pdf" }], data: (sha) => (sha === whole ? new Uint8Array([37, 80, 68, 70]) : null) }, (name) => refused.push(name));
      step("a page of it, and a part of a page");
      await drawPart({ sha256: whole, page: 0, scale: 0.5 });
      await drawPart({ sha256: whole, page: 1, scale: 2, x: 10.4, y: 20.6, w: 300.5, h: 200 });
      step("a box of a page as a picture; one lowered to the most pixels");
      const shot = await boxPicture(SHA, 0, [10, 20, 110, 70], 300);
      if (shot.png.length !== 4 || shot.width !== 1) throw new Error("The picture was not read");
      await boxPicture(SHA, 0, [0, 0, 5950, 8420], 600);
      if (refused.join() !== "b.pdf") throw new Error(`Refused: ${refused}`);
    },
  },
  "the figures of a PDF read": {
    answers: { pdf_render: () => drawnPart(), pdf_text: new ArrayBuffer(0), pdf_objects: () => pageThings(), pdf_figure: FIGURE, pdf_figure_raw: (a: { page: number }) => new TextEncoder().encode(JSON.stringify(a.page === 2 ? PICTURE : FIGURE)).buffer },
    go: async ({ step }) => {
      // (there from the start in the app: Workspace/parts/all)
      const { pictureReading } = await import("../../ui/features/Workspace/parts/pictureReading");
      (await import("../../ui/features/Workspace/parts/registry")).give("pictureReading", pictureReading);
      const { readBox } = pictureReading;
      const { figuresOn } = await import("../../lib/pdf/figures");
      const { figureStructuresHad, figureStructuresOn, pdfPageLabels } = await import("../../ui/features/Workspace/utils/pdfStructures");
      step("a box read as a structure");
      await readBox(SHA, 0, [10, 20, 110, 70]);
      step("a figure the pointer comes to");
      await figuresOn(SHA, 0);
      await new Promise<void>((came) => void figureStructuresHad(SHA, 0, [[10, 20, 110, 70]], 0, came));
      step("a page read for its compounds' numbers, a drawing as wide as the page on it");
      await pdfPageLabels(SHA)(1);
      step("a figure that is a picture: drawn, and read again with it");
      await figuresOn(SHA, 2);
      await figureStructuresOn(SHA, 2, [[10, 20, 110, 70]], 0);
    },
  },
  "links opened and a PDF saved": {
    answers: { "plugin:dialog|save": "/work/copy", pdf_bytes: new ArrayBuffer(4), true_path_of: (a: { path: string }) => a.path, write_document: { kept: null, now: { size: 4, mtime: 1 } } },
    go: async ({ step }) => {
      const { createWorkspaceDocument } = await import("../../ui/features/Workspace/document");
      const { storeOf } = await import("../../ui/features/Workspace/store");
      const { followLink } = await import("../../ui/features/Workspace/components/pdfColumnReader");
      const { followMarkdownLink } = await import("../../ui/features/TextEditor/markdownLinks");
      const { savePdfFile } = await import("../../ui/features/Workspace/pdfMake");
      const store = storeOf(createWorkspaceDocument());
      step("a PDF's link to a web page, and one of no kind that is opened");
      followLink(store, { id: 1, page: 0 }, { rect: [0, 0, 1, 1], uri: " https://example.com/a " });
      followLink(store, { id: 1, page: 0 }, { rect: [0, 0, 1, 1], uri: "file:///etc/passwd" });
      step("a text's link to a mail");
      followMarkdownLink("mailto:someone@example.com", { goToHeading: () => false });
      await pause(0);
      step("a PDF written to a file");
      await savePdfFile({ name: "a.pdf", sha256: SHA });
    },
  },
  "the window": {
    answers: { present_window: { made: true, top: 0, presenter: false }, present_swap: { made: true, top: 0, presenter: true }, window_seen: true },
    go: async ({ step, tell }) => {
      const { hearWindowSeen } = await import("../../ui/features/Workspace/pageGl/windowSeen");
      const p = await import("../../ui/presenting");
      step("whether it is seen, asked twice and told once");
      await hearWindowSeen();
      await hearWindowSeen();
      tell("window:seen", false);
      step("a talk given, its screens changed over, and ended");
      await p.windowFullScreen(true);
      await p.screensSwapped();
      await p.windowFullScreen(false);
    },
  },
  "a talk with a view for the presenter on another screen": {
    answers: { present_window: { made: true, top: 32, presenter: true }, present_swap: { made: true, top: 0, presenter: true } },
    go: async ({ step, tell, lines }) => {
      const p = await import("../../ui/presenting");
      const { toPresenter } = await import("../../ui/presenter/link");
      const say = (what: string, now: unknown) => void lines.push(`# ${what} ${JSON.stringify(now)}`);
      step("begun, as the talk begins it (Workspace/presenting/Presenter): the title bar out of the way, the window over the screen, the other window heard");
      p.setPresentingWindow(true);
      say("given", await p.windowFullScreen(true));
      const link = toPresenter((a) => say("asked", a));
      await link.ready;
      step("told where the talk is, and asked to go on");
      link.send({ is: "image", talk: "t", name: "held:1", url: "data:," });
      tell("talk:asked", { is: "here" });
      tell("talk:asked", { is: "act", talk: "t", n: 1, act: { go: "next" } });
      step("the screens changed over");
      say("given", await p.screensSwapped());
      step("ended: nothing said or heard after");
      link.close();
      link.send({ is: "image", talk: "t", name: "held:2", url: "data:," });
      tell("talk:asked", { is: "here" });
      p.setPresentingWindow(false);
      await p.windowFullScreen(false);
      await pause(0);
    },
  },
  "the view for the presenter, in its own window": {
    go: async ({ step, tell, lines }) => {
      const { toTalk } = await import("../../ui/presenter/link");
      const link = toTalk((t) => void lines.push(`# told ${JSON.stringify(t)}`));
      await link.ready;
      link.send({ is: "here" });
      tell("talk:told", { is: "image", talk: "t", name: "held:1", url: "data:," });
      step("closed");
      link.close();
      await pause(0);
    },
  },
  "the window, where nothing is to be had of it": {
    answers: {
      present_window: () => Promise.reject(new Error("no screen")),
      present_swap: () => Promise.reject(new Error("no two")),
      window_seen: () => Promise.reject(new Error("not known")),
    },
    go: async ({ step, lines }) => {
      const { hearWindowSeen } = await import("../../ui/features/Workspace/pageGl/windowSeen");
      const p = await import("../../ui/presenting");
      vi.spyOn(console, "warn").mockImplementation((what: string) => void lines.push(`# said: ${what}`));
      await hearWindowSeen();
      step("a talk given in the window as it is");
      lines.push(`# ${JSON.stringify([await p.windowFullScreen(true), await p.screensSwapped()])}`);
    },
  },
  "a workspace saved and exported": {
    answers: {
      "plugin:dialog|save": (a: { options: { defaultPath: string } }) => (a.options.defaultPath.endsWith(".svg") ? "/work/ethane.svg" : "/work/ethane.meno"),
      true_path_of: (a: { path: string }) => a.path,
      write_document: { kept: null, now: { size: 1, mtime: 1 } },
      "plugin:fs|exists": false,
    },
    go: async ({ step }) => {
      const { WRITERS } = await import("../../lib/io/writers");
      const page = await workspace();
      step("Save, where it has no file yet");
      await page.done((f) => f.save());
      step("Save again");
      await page.done((f) => f.save());
      step("Export as SVG");
      await page.done((f) => f.exportAs(WRITERS.svg, {}));
      await page.gone();
    },
  },
  "a workspace saved over another file, and one refused": {
    answers: {
      "plugin:dialog|save": (() => {
        // (a name with no ending; then nothing chosen; then a file there, reached by a link)
        const said = ["/work/ethane", null, "/link/Old.MENO"];
        return () => said.shift() ?? null;
      })(),
      true_path_of: (a: { path: string }) => (a.path === "/link/Old.MENO" ? "/work/Old.MENO" : a.path),
      file_now: (a: { path: string }) => (a.path.includes("Old") ? { size: 9, mtime: 3 } : null),
      page_saving: 41,
      write_document: (_: unknown, o: { headers: { path: string } }) => (o.headers.path.includes("refused") ? Promise.reject(new Error("no room")) : { kept: null, now: { size: 1, mtime: 1 } }),
    },
    go: async ({ step, lines }) => {
      const page = await workspace();
      const now = () => void lines.push(`# saved at ${page.store.getState().savedPath}`);
      step("Save As, under a name with no ending");
      await page.done((f) => f.saveAs());
      now();
      step("Save As, and nowhere chosen");
      await page.done((f) => f.saveAs());
      now();
      step("Save As, over a file there");
      await page.done((f) => f.saveAs());
      now();
      step("Save, and Save where the write is refused");
      await page.done((f) => f.save());
      page.store.setState({ savedPath: "/work/refused.meno" });
      lines.push(`# ${await page.done((f) => f.save()).then(() => "written", (e: Error) => e.message)}`);
      await page.gone();
    },
  },
  "each kind of file exported": {
    answers: {
      "plugin:dialog|save": (a: { options: { defaultPath: string } }) => a.options.defaultPath.replace(/\.[a-z]+$/, "").replace("/work/", "/out/"),
      "plugin:fs|exists": (a: { path: string }) => /-[23]\.mol$/.test(a.path),
      write_document: { kept: null, now: null },
    },
    go: async ({ step }) => {
      const { WRITERS } = await import("../../lib/io/writers");
      // (a PDF packed by Meno's own code: packed by the machine's, its bytes would differ from one machine to another)
      vi.stubGlobal("CompressionStream", undefined);
      const page = await workspace();
      await paperThere();
      page.store.setState({ openedName: "/work/ethane.mol" });
      for (const kind of ["mol", "sdf", "rxn", "svg", "pdf"] as const) {
        step(`Export as ${WRITERS[kind].name}, of what was opened from a file, under a name with no ending`);
        await page.done((f) => f.exportAs(WRITERS[kind], {})).catch((e: Error) => step(`refused: ${e.message}`));
      }
      await page.gone();
    },
  },
  "the slides, a picture, a style and a procedure written to files": {
    answers: { "plugin:dialog|save": (a: { options: { defaultPath: string } }) => `/out/${a.options.defaultPath.replace(/\.[a-z]+$/, "")}`, write_document: { kept: null, now: null } },
    go: async ({ step }) => {
      step("a procedure, from Settings");
      const settings = await partOfPage(async () => {
        const { saveProcedure } = await import("../../ui/features/Workspace/workflow/procedures");
        saveProcedure("A window", {
          sets: [
            { id: 1, x0: 0, y0: -4, x1: 4, y1: 0 },
            { id: 2, x0: 10, y0: -2, x1: 14, y1: 0, made: { step: 4, exit: "out" } },
            { id: 3, x0: 10, y0: -4, x1: 14, y1: -3, made: { step: 4, exit: "rest" } },
          ],
          steps: [{ id: 4, kind: "energy-window", x: 6, y: 0, by: "meno", options: { window: 3 } }],
          wires: [{ id: 5, from: { set: 1 }, to: { step: 4, port: "in" } }],
        });
        // (the procedure itself, kept in Settings: written before its file is asked for, however long the page takes to be drawn)
        await pause(SAVED);
        const { default: ProcedureSettings } = await import("../../ui/features/SettingsPanel/ProcedureSettings");
        return <ProcedureSettings />;
      });
      await settings.press("Save as file…");
      await settings.gone();
      step("a style");
      const { exportStyles } = await import("../../ui/features/StyleEditor/exportStyle");
      const { styleOf } = await import("../../lib/chem/style");
      await exportStyles({ drawing: [{ name: "Lab: wide", style: styleOf({ preset: "rsc", changes: {} }) }], molecules3d: [] });
      step("the slides, beside the file the page was opened from");
      const held: { make?: () => Promise<void> } = {};
      const slides = await partOfPage(async () => {
        const { createWorkspaceDocument } = await import("../../ui/features/Workspace/document");
        const { storeOf } = await import("../../ui/features/Workspace/store");
        await paperThere();
        const { useSlidesPdf } = await import("../../ui/features/Workspace/presenting/usePrints");
        const store = storeOf(createWorkspaceDocument());
        store.getState().addBondedPair({ x: -1, y: 0 }, { x: 1, y: 0 });
        store.setState({ openedName: "talk.pdf" });
        function Slides() {
          held.make = useSlidesPdf(store, (words) => step(`said: ${words}`), () => undefined);
          return null;
        }
        return <Slides />;
      });
      await held.make!();
      await slides.gone();
      step("a film");
      const { holdFilm } = await import("../../lib/picture/held");
      const film = await holdFilm(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50]));
      const { savePictureFile } = await import("../../ui/features/Workspace/render/savePicture");
      await savePictureFile({ name: "ethane.png", media: "video/mp4", sha256: film!.sha256 });
    },
  },
  "a text of the column written to a file": {
    answers: { "plugin:dialog|save": "/out/notes", "plugin:fs|exists": (a: { path: string }) => a.path.endsWith("-2.txt"), write_document: { kept: null, now: null } },
    go: async ({ step, lines }) => {
      // (the letters of its text measured: each as wide as the next)
      vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({ measureText: (t: string) => ({ width: t.length * 7 }) }) }) });
      vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
      // (the text itself not drawn: a field of the page's own)
      vi.doMock("../../ui/features/TextEditor/TextBody", async (real) => ({ ...(await real<object>()), default: () => null }));
      const column = await partOfPage(async () => {
        const { createWorkspaceDocument } = await import("../../ui/features/Workspace/document");
        const { EditorProvider, storeOf } = await import("../../ui/features/Workspace/store");
        const { default: TextColumn } = await import("../../ui/features/Workspace/TextColumn");
        const doc = createWorkspaceDocument();
        storeOf(doc).getState().addTexts([{ name: "notes.txt", text: "Dried over MgSO4.", path: "/work/notes.txt" }] as never);
        return <EditorProvider tabId="t" document={doc}><TextColumn /></EditorProvider>;
      });
      step("Export, beside the file it was opened from");
      await column.press("Export…");
      // (written before the column goes, however busy the computer is)
      for (let n = 0; n < 200 && !lines.some((l) => l.startsWith("write_document")); n++) await pause(20);
      await column.gone();
      vi.doUnmock("../../ui/features/TextEditor/TextBody");
    },
  },
  "a reaction exported in 3D": {
    answers: { "plugin:dialog|save": (a: { options: { defaultPath: string } }) => a.options.defaultPath.replace(".sdf", ""), write_document: { kept: null, now: null } },
    go: async ({ step }) => {
      const map = { reactant: { atoms: [], bonds: [] }, product: { atoms: [], bonds: [] } };
      vi.doMock("../../ui/features/Workspace/chem/atomMap", async (real) => ({ ...(await real<object>()), exportOf: () => ({ map }), mappedPairSdf: (_: unknown, name: string) => `${name}\n$$$$\n` }));
      const page = await workspace();
      step("of a page with no file");
      await page.done((f) => f.exportReaction3d({ arrow: 1 }));
      step("of a page saved");
      page.store.setState({ savedPath: "/work/route.meno" });
      await page.done((f) => f.exportReaction3d({ arrow: 1 }));
      await page.gone();
      vi.doUnmock("../../ui/features/Workspace/chem/atomMap");
    },
  },
  "a folder shown": {
    answers: { log_spot: "/logs/meno.log", job_folder: "/jobs/j" },
    go: async ({ step }) => {
      const settings = await partOfPage(async () => {
        const { default: LogSettings } = await import("../../ui/features/SettingsPanel/LogSettings");
        return <LogSettings />;
      });
      step("the log's");
      await settings.press("Open log folder");
      await settings.gone();
      step("a step's");
      // (there from the start in the app: Workspace/parts/all)
      const { calculations } = await import("../../ui/features/Workspace/parts/calculations");
      (await import("../../ui/features/Workspace/parts/registry")).give("calculations", calculations);
      const { createWorkspaceDocument } = await import("../../ui/features/Workspace/document");
      const { storeOf } = await import("../../ui/features/Workspace/store");
      const doc = createWorkspaceDocument();
      doc.edit("add step", (d) => ({ ...d, steps: [{ id: 1, does: "", ran: { jobs: ["j"] } }] }) as never);
      await storeOf(doc).getState().showStepFiles(1);
    },
  },
  "the page told of its files": {
    answers: {
      true_path_of: (a: { path: string }) => (a.path === "/link" ? "/work/a.meno" : Promise.reject(new Error("not there"))),
      file_now: { size: 4, mtime: 7 },
      page_hold_opens: ["/work/a.meno"],
      page_came_back: { words: "Back.", files: ["/work/a.meno"], opened: "Open again." },
      page_came_back_later: (() => {
        const later = [null, { words: "Saved.", files: [], opened: null }];
        return () => later.shift() ?? null;
      })(),
      page_saving: 41,
    },
    go: async ({ step, lines, tell }) => {
      const p = await import("../../lib/pageBack");
      const { truePath } = await import("../../lib/io/truePath");
      const { fileNow } = await import("../../lib/jobs");
      step("it comes up after a stop");
      const stop = p.sayCameBack((words) => void lines.push(`# said: ${words}`));
      await pause(5);
      step("two files opened, one of them held back; the list told once");
      await p.openUnlessHeld(["/work/a.meno", "/work/b.meno"], async (now) => new Set(now));
      p.tellOpenFiles();
      await pause(5);
      step("a save, then what came of an older one");
      await p.whileSaving("/work/a.meno", async () => void lines.push(`# its token: ${p.saveTokenFor("/work/a.meno")}`));
      tell("page-came-back", null);
      await pause(5);
      stop();
      step("a file's one true path, one that has none, and a file as it is now");
      lines.push(`# ${await truePath("/link")} ${await truePath("/gone")} ${JSON.stringify(await fileNow("/work/a.meno"))}`);
    },
  },
  "a session outside joined to a conversation": {
    answers: {
      entrance_command: { bridge: "/data/entrance/p/bridge.py", root: "/tmp/meno-entrance" },
      entrance_code: () => ({ code: "K7Q2-M9XD", until: Date.now() + 300_000 }),
    },
    go: async ({ step, lines, tell }) => {
      // (one tool of the table's, as it is not: what each says is no part of this; a picture of one pixel for one drawn)
      vi.doMock("../../ui/features/Workspace/conversation/table", async (real) => ({ ...(await real<object>()), toolsFor: () => [{ name: "list", does: "Lists.", takes: { type: "object", properties: {}, required: [] } }] }));
      vi.doMock("../../ui/features/Workspace/conversation/look", async (real) => ({ ...(await real<object>()), lookAt: async () => ({ ok: true, answer: "A picture.", picture: { type: "image/png", data: "iVBORw==", width: 1, height: 1 }, things: [] }) }));
      vi.doMock("../../lib/roles/worker", async (real) => ({ ...(await real<object>()), rolePlugin: () => ({ id: "p" }) }));
      const o = await import("../../ui/features/Workspace/conversation/outside");
      const { createWorkspaceDocument } = await import("../../ui/features/Workspace/document");
      const { storeOf } = await import("../../ui/features/Workspace/store");
      const doc = createWorkspaceDocument();
      const store = storeOf(doc);
      const id = store.getState().addConversation({ x0: 0, y0: 0, x1: 100, y1: 50 })!;
      store.getState().updateConversation(id, { rights: { read: true, propose: true } });
      const now = () => void lines.push(`# now: ${JSON.stringify(o.stateOf("t", id))}`);
      const joined = (pair: number) => tell("entrance:joined", { pair, workspace: "t", conversation: id, scope: "frame", client: "a program", folder: "/work", code: "K7Q2-M9XD", at: Date.now() });
      step("a workspace shown");
      const close = o.registerOutside("t", store, doc);
      // (until its four events are listened for, however long the modules take)
      for (let k = 0; k < 500 && lines.filter((l) => l.startsWith("plugin:event|listen")).length < 4; k++) await pause(5);
      await pause(5);
      step("a code asked for, and taken away");
      await o.joinSession(store, id);
      now();
      o.cancelSession(store, id);
      now();
      step("another, not used in time");
      await o.joinSession(store, id);
      vi.setSystemTime(Date.now() + 300_000);
      tell("entrance:code_ended", { workspace: "t", conversation: id, why: "timed out" });
      now();
      step("a session none asked for");
      joined(1);
      now();
      step("one joined, and what it reaches changed, and changed back");
      await o.joinSession(store, id);
      joined(2);
      now();
      store.getState().updateConversation(id, { wholePage: true });
      store.getState().updateConversation(id, { wholePage: false });
      step("two calls of it answered, one with a picture");
      tell("entrance:call", { pair: 2, workspace: "t", conversation: id, n: 1, tool: "joined", args: {} });
      await o.outsideIdle();
      tell("entrance:call", { pair: 2, workspace: "t", conversation: id, n: 2, tool: "look", args: {} });
      await o.outsideIdle();
      step("it left");
      tell("entrance:ended", { pair: 2, workspace: "t", conversation: id, why: "left" });
      now();
      step("another, ended by the person");
      await o.joinSession(store, id);
      joined(3);
      o.endSession(store, id);
      now();
      step("another, its workspace closed");
      await o.joinSession(store, id);
      joined(4);
      close();
      step("one waited for, its workspace closed");
      const again = o.registerOutside("t", store, doc);
      await o.joinSession(store, id);
      again();
      step("the command for a program's settings");
      lines.push(`# ${JSON.stringify(await o.entranceCommand())}`);
      step("no longer listened for");
      await o.setOutsideBackend(null);
      vi.doUnmock("../../ui/features/Workspace/conversation/table");
      vi.doUnmock("../../ui/features/Workspace/conversation/look");
      vi.doUnmock("../../lib/roles/worker");
    },
  },
  "what a render made read, and a step of renders": {
    answers: {
      "plugin:path|join": (a: { paths: string[] }) => a.paths.join("/"),
      "plugin:fs|read_file": (a: { path: string }) => MADE[a.path.split(".").pop()!].slice().buffer,
      job_folder: (a: { id: string }) => `/jobs/${a.id}`,
      job_state: (a: { id: string }) => ({ id: a.id, plugin: "p", program: "p", state: "done", created: Date.now(), started: Date.now(), ended: Date.now() }),
      job_log: { text: "", next: 0 },
      job_files: [],
      jobs_list: [],
    },
    go: async ({ step, lines }) => {
      // (each job begun is a name alone: the scene handed it is no part of this; the plugin's worker says what it made)
      let begun = 0;
      let made: object[] = [];
      vi.doMock("../../lib/jobs", async (real) => ({ ...(await real<object>()), startJob: async () => `job-${++begun}` }));
      vi.doMock("../../lib/plugins/installed", async (real) => ({ ...(await real<object>()), lookFor: async () => "/opt/p" }));
      vi.doMock("../../lib/calc/workers", async (real) => ({
        ...(await real<object>()),
        pluginClient: async () => ({ version: "1", prepare: async () => ({ jobs: [{ entries: [0], program: "p", args: [], files: [], reads: [] }] }), collect: async () => ({ made }) }),
      }));
      await import("../pluginsInPlace");
      const { PLUGINS } = await import("../../lib/calc/catalog");
      const { useReaders } = await import("../../lib/calc/workers");
      useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} });
      const { addMolecule3d, createWorkspaceDocument } = await import("../../ui/features/Workspace/document");
      const { connectStoreToDocument, storeOf } = await import("../../ui/features/Workspace/store");
      // (there from the start in the app: Workspace/parts/all)
      // (what a step asks of it alone: its card and its frames want a browser as they load)
      const { startRender } = await import("../../ui/features/Workspace/render/renders");
      const { renderScene } = await import("../../ui/features/Workspace/render/renderScene");
      (await import("../../ui/features/Workspace/parts/registry")).give("renders", { startRender, renderScene } as Doors["renders"]);
      const { calculations } = await import("../../ui/features/Workspace/parts/calculations");
      (await import("../../ui/features/Workspace/parts/registry")).give("calculations", calculations);
      const doc = createWorkspaceDocument();
      doc.edit("make 3D structure", (d) => addMolecule3d(d, { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0, y: 0.76, z: 0.59 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 0, y: 0 } }));
      const store = storeOf(doc);
      connectStoreToDocument(store, doc);
      const on = () => void lines.push(`# on the page: ${store.getState().pictures.map((p) => `${p.name} ${p.media}${p.forSlides ? ", another for slides" : ""}`).join("; ")}`);
      step("a film on a transparent background, and its film with transparency");
      made = [{ entry: 0, file: "film.mp4", media: "video/mp4", matte: "below" }, { entry: 0, file: "clear-film.mov", media: "video/quicktime" }];
      await startRender(store, [store.getState().molecules3d[0].id], { kind: "film", width: 320, shape: "16:9", motion: "turn", seconds: 3, fps: 8 }, {});
      on();
      step("a step's picture");
      made = [{ entry: 0, file: "picture.png", media: "image/png" }];
      const set = store.getState().addSet({ x0: -60, y0: -30, x1: 60, y1: 30 });
      const at = store.getState().addStep("render", PLUGINS.find((p) => p.steps.some((s) => s.kind === "render"))!.id, 150, 0);
      store.getState().connect({ set }, at);
      await store.getState().runStep(at);
      lines.push(`# done: ${store.getState().steps[0].ran?.ok} ${store.getState().steps[0].ran?.said}`);
      on();
      for (const m of ["../../lib/jobs", "../../lib/plugins/installed", "../../lib/calc/workers"]) vi.doUnmock(m);
    },
  },
  "the network asked for, allowed, refused and worked without": {
    answers: {
      net_state: {
        offline: false,
        granted: ["app-update"],
        tasks: [{ id: "t1", purpose: "app-update", label: "Meno", started: 1 }],
        connections: [{ id: 1, taskId: "t1", host: "example.org", port: 443, started: 1, sent: 0, received: 0, outcome: "open" }],
      },
      ccd_components: (a: { ids: string[]; fetch: boolean }) => (a.fetch ? { found: { ATP: "no component" }, absent: ["ZZZ"], missing: [] } : { found: { HOH: "no component" }, absent: [], missing: a.ids.filter((id) => id !== "HOH") }),
    },
    go: async ({ step, lines, tell }) => {
      const heard: ((e: unknown) => void)[] = [];
      vi.stubGlobal("document", { addEventListener: (_: string, l: (e: unknown) => void) => void heard.push(l), removeEventListener: () => undefined });
      const { allowAnswered, applyNetworkSettings, askToConnect, askToConnectAll, revoke, setOffline, startNetwork, useNetwork } = await import("../../lib/net/network");
      const { componentsNamed } = await import("../../lib/net/components");
      const now = () => {
        const s = useNetwork.getState();
        lines.push(`# offline ${s.offline}; allowed: ${s.granted.join(", ")}; tasks: ${Object.values(s.tasks).map((t) => `${t.id} ${t.outcome ?? "under way"}`).join(", ")}; connections: ${s.connections.map((c) => `${c.host} ${c.outcome}`).join(", ")}`);
      };
      /** `what` done, each question it asks answered `yes`. */
      const answering = async <T,>(yes: boolean, what: () => Promise<T>): Promise<T> => {
        const stop = useNetwork.subscribe((s) => {
          if (!s.asking) return;
          lines.push(`# ${s.asking.title} ${yes ? "Yes" : "No"}`);
          s.asking.answer(yes);
        });
        return what().finally(stop);
      };
      const looked = async (names: string[]) => {
        const got = await componentsNamed(names);
        lines.push(`# ${got ? `${got.components.size} read, absent: ${got.absent.join(", ")}` : "not looked up"}`);
      };
      step("the record read, twice asked for, and kept up with");
      await startNetwork();
      await startNetwork();
      now();
      tell("net:task", { id: "t1", purpose: "app-update", label: "Meno", started: 1, ended: 2, outcome: "done" });
      tell("net:connection", { id: 1, taskId: "t1", host: "example.org", port: 443, started: 1, ended: 2, sent: 1, received: 1, outcome: "done" });
      tell("net:connection", { id: 2, host: "example.net", port: 443, started: 3, sent: 0, received: 0, outcome: "blocked" });
      now();
      step("the window kept from an address, and from no address");
      for (const l of heard) for (const blockedURI of ["https://example.com/a", "inline"]) l({ blockedURI });
      await pause(5);
      step("Settings: two purposes allowed");
      await applyNetworkSettings({ offline: false, granted: ["app-update", "plugin-catalogue"] });
      now();
      step("components Meno keeps, asking nothing");
      await looked(["HOH", "HOH", "no name"]);
      step("components to be fetched: no");
      await answering(false, () => looked(["HOH", "ATP", "ZZZ"]));
      now();
      step("components to be fetched: yes, and not asked again");
      await answering(true, () => looked(["HOH", "ATP", "ZZZ"]));
      await answering(true, () => looked(["ATP"]));
      now();
      step("allowed no more, then offline: fetched none, and asked nothing");
      await revoke("ccd");
      await setOffline(true);
      await answering(true, () => looked(["ATP"]));
      lines.push(`# allowed on a card: ${await allowAnswered(["ccd"])}`);
      now();
      step("back, one question for two purposes, and a yes given on a card");
      await setOffline(false);
      const two = ["python-env:a", "python-env:b"].map((purpose) => ({ name: purpose, request: { purpose, title: purpose, detail: "", sources: [], hosts: ["example.org"] } }));
      await answering(true, () => askToConnectAll("Set up two?", "", two));
      await answering(true, () => askToConnect(two[0].request));
      lines.push(`# allowed on a card: ${await allowAnswered(["plugin-catalogue"])}`);
      now();
    },
  },
  "jobs begun, followed, read, stopped and taken away": {
    answers: {
      job_start: (a: { payload: { program: string } }) => `job-${a.payload.program}`,
      job_state: (a: { id: string }) => ({ id: a.id, plugin: "p", program: "p", state: "done", created: 1, ended: 2, code: 0 }),
      // (a log in two pieces, then no more)
      job_log: (a: { from: number }) => ({ text: ["one\n", "two\n"][a.from / 4] ?? "", next: Math.min(a.from + 4, 8) }),
      job_files: ["work/out.txt"],
      job_read: "what it wrote",
      job_digest: "d".repeat(64),
      job_folder: (a: { id: string }) => `/jobs/${a.id}`,
      jobs_stop: (a: { ids: string[] }) => (a.ids.includes("job-gone") ? { "job-gone": "no job gone" } : {}),
      jobs_list: [{ id: "job-a", plugin: "p", program: "a", state: "running", created: 1 }, { id: "job-b", plugin: "p", program: "b", state: "done", created: 1, ended: 2 }],
      jobs_clear_finished: 2,
      job_trim: 1024,
      jobs_finished_bytes: 4096,
      jobs_folder: { path: "/jobs", own: true, missing: false },
      computer_resources: { cores: 8, physical: 4, memory: 16384 },
      program_stamp: "/opt/p 12 3",
    },
    go: async ({ step, lines }) => {
      const jobs = await import("../../lib/jobs");
      const now = (what: unknown) => void lines.push(`# ${JSON.stringify(what)}`);
      step("what this computer has, and what jobs may use of it");
      now(await jobs.computerResources());
      await jobs.writeJobLimits({ cores: 6, memory: 12288, awake: true });
      now(await jobs.jobsFolder());
      step("two begun: one asked for barely, one with all a job may be given");
      now(await jobs.programStamp("/opt/p"));
      now(await jobs.startJob({ plugin: "p", program: "a" }));
      now(
        await jobs.startJob({
          plugin: "p", program: "b", args: ["-x", "1"], files: [{ name: "in.txt", text: "H 0 0 0\n" }], stdin: "in.txt", cores: 2, memory: 512, path: "/opt/p",
          then: [{ program: "after", args: ["out.txt"] }], key: "k", label: "water Optimise", reads: ["out.txt"], needs: ["q"], presets: ["r"],
        }),
      );
      step("one followed to its end, its log in pieces");
      const followed = jobs.followJob("job-b", { log: (text) => now(text), state: (job) => now(job.state) }, 1);
      now((await followed.done).state);
      step("what it gave, and where it is");
      now([await jobs.jobFiles("job-b"), await jobs.readJobFile("job-b", "work/out.txt"), await jobs.jobDigest("job-b"), await jobs.jobFolder("job-b")]);
      step("a plugin's jobs that wait or run");
      now((await jobs.liveJobsOf("p")).map((j) => j.id));
      step("three stopped in one turn, one of them not there; then one, and one alone");
      now((await Promise.allSettled(["job-a", "job-gone", "job-b"].map((id) => jobs.stopJob(id)))).map((s) => (s.status === "rejected" ? s.reason : "stopped")));
      await jobs.stopJobsAndWait(["job-a"]);
      await jobs.stopJobAlone("job-c");
      step("room made: one trimmed, one taken away, and every finished one");
      now([await jobs.trimJob("job-b"), await jobs.finishedJobsBytes()]);
      await jobs.removeJob("job-b");
      now(await jobs.clearFinishedJobs());
    },
  },
  "the files of jobs kept with a workspace and written back": {
    answers: {
      job_kept: { files: [{ name: "log.txt", size: 4, sha256: SHA, deflated: 6, role: "log" }], unread: [] },
      job_files_where: (a: { asked: unknown[] }) => a.asked.map((_, i) => (i ? null : { from: "/work/page.meno", via: "/work/page (old).meno" })),
      kept_files_where: (a: { asked: unknown[] }) => ({ found: a.asked.map(() => null), holds: false }),
      opened_kept: "/held/copy.meno",
      job_write_back: (_: unknown, o: { headers: { job: string } }) => ({ work: `/jobs/${o.headers.job}/work`, differs: false }),
      "plugin:fs|read_text_file": () => new TextEncoder().encode("what it said\n").buffer,
      job_clear_saved: { gone: ["job-a"], left: [], at: { size: 10, mtime: 1 } },
      file_now: { size: 10, mtime: 1 },
    },
    go: async ({ step, lines }) => {
      const jobs = await import("../../lib/jobs");
      const { keptLogOf } = await import("../../ui/features/Workspace/workflow/keptJobs");
      const now = (what: unknown) => void lines.push(`# ${JSON.stringify(what)}`);
      const bytes = new TextEncoder().encode("what it wrote\n");
      step("what a job's folder gives, and where files asked for are");
      now([await jobs.jobKept("job-a"), await jobs.jobKept("job-a", ["work/more.txt"])]);
      const from = ["/work/page.meno"];
      now(await jobs.jobFilesWhere("/work/page.meno", [{ sha256: SHA, job: "job-a", name: "log.txt", size: 4, from }, { sha256: "b".repeat(64), job: "job-a", name: "work/out.txt", size: 14, from }], true));
      now(await jobs.keptFilesWhere("/work/new.meno", "/work/page.meno", from, [{ sha256: SHA, size: 4, at: "/data/x.out" }, { sha256: SHA, pdf: true }], false, ["b".repeat(64)]));
      now(await jobs.keptFilesWhere("/work/new.meno", null, [], [{ sha256: "", of: "job-a" }], true));
      step("one set down for a save, and taken away again");
      await jobs.stageJobFile("save-1", SHA, bytes);
      await jobs.unstageJobFiles("save-1");
      step("a copy of the file opened");
      now([await jobs.fileNow("/work/page.meno"), await jobs.openedKept("/work/page.meno", 10, 1, [{ sha256: SHA, size: 4 }]), await jobs.openedKept("/work/page.meno", 10, null, [])]);
      step("written back out: from a file, a name that is not plain among them, from a copy beside it, from its bytes, and as it is there");
      for (const source of [{ from: "/work/p\u00e4ge 1.meno" }, { from: "/work/page.meno", via: "/work/page (old).meno" }, { bytes }, { there: true as const }]) now(await jobs.writeJobBack("job-a", "work/out.txt", SHA, source));
      step("a job's log read from the workspace's file");
      now(await keptLogOf("job-a", { job: "job-a", files: [{ name: "log.txt", size: 4, sha256: SHA, role: "log" }] }, "/work/page.meno"));
      step("the folders of what was saved cleared");
      now(await jobs.clearSavedFolders("/work/page.meno", [{ job: "job-a", files: [{ name: "log.txt", sha256: SHA, size: 4 }] }]));
    },
  },
  "the jobs in Settings, and an output looked for again": {
    answers: {
      computer_resources: { cores: 8, physical: 4, memory: 16384 },
      jobs_folder: { path: "/jobs", own: true, missing: false },
      jobs_list: [{ id: "job-b", plugin: "p", program: "b", state: "done", created: 1, ended: 2 }],
      jobs_finished_bytes: 4096,
      jobs_clear_finished: 1,
      jobs_folder_choose: (a: { path: string | null }) => ({ path: a.path ?? "/jobs", own: a.path == null, missing: false }),
      "plugin:dialog|open": (a: { options: { directory?: boolean } }) => (a.options.directory ? "/other" : "/data/moved.out"),
      "plugin:fs|read_file": (a: { path: string }) => {
        if (a.path !== "/data/moved.out") throw new Error("no such file");
        return new TextEncoder().encode("an output\n").buffer;
      },
    },
    go: async ({ step, lines }) => {
      step("where jobs run, chosen and put back, and finished jobs cleared");
      const settings = await partOfPage(async () => {
        const { default: JobSettings } = await import("../../ui/features/SettingsPanel/JobSettings");
        return <JobSettings />;
      });
      await pause(20);
      await settings.press("Choose…");
      await settings.press("Meno's own");
      await settings.press("Clear");
      await settings.gone();
      step("an output no longer where it was, found by the chemist");
      const { findOutput, outputOf, sha256Of } = await import("../../lib/calc/asks");
      const source = { name: "x.out", path: "/data/x.out", sha256: await sha256Of("an output\n") };
      lines.push(`# there: ${(await outputOf(source)) !== undefined}`);
      lines.push(`# found: ${await findOutput(source)}; held: ${(await outputOf(source))?.name}`);
      const other = await findOutput({ name: "y.out", sha256: SHA }).catch((e: Error) => e.message);
      lines.push(`# ${other}`);
    },
  },
  "the plugins online listed, one got and taken away, a program located and a key kept": {
    answers: {
      catalogue_get: async (a: { fetch: boolean }) => {
        const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(READS.text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
        const { id, version, name } = READS.is;
        const entry = { id, version, name, licence: "MIT", contract: 1, systems: [], roles: [], kinds: [], reads: [], source: { url: `https://github.com/example/plugins/releases/download/${id}-v${version}/${id}-${version}.tar.gz`, sha256: SHA, bytes: 10 }, manifestSha256: digest };
        return { catalogue: { schema: 1, issued: "2020-01-01T00:00:00Z", plugins: [entry] }, fetchedAt: "2020-01-01T00:00:00Z", ...(a.fetch ? {} : { kept: "the one from before" }) };
      },
      plugin_stage: (a: { version: string }) => ({ stage: `/stage/${a.version}`, manifest: a.version === "9.9.9" ? "{}" : READS.text }),
      plugin_commit: () => void plugged.there.set(READS.is.id, ""),
      plugin_files_remove: () => void plugged.there.delete(READS.is.id),
      plugins_installed: () => (plugged.there.has(READS.is.id) ? [{ id: READS.is.id, version: READS.is.version, dir: `/data/plugins/${READS.is.id}`, manifest: READS.text, grammars: {} }] : []),
      plugins_set_up_before: [],
      program_where: (a: { name: string; located: string | null }) => (a.name === "gone" ? null : { path: a.located ?? `/opt/${a.name}`, version: "2.1" }),
      "plugin:dialog|open": () => `/other/${PROGRAM.name}`,
      model_key_held: (a: { plugin: string }) => {
        if (a.plugin === "nowhere") throw new Error("no safe place for a key");
        return true;
      },
    },
    go: async ({ step, lines }) => {
      plugged.there.clear();
      const online = await import("../../lib/plugins/online");
      const known = await import("../../lib/plugins/known");
      const now = (what: unknown) => void lines.push(`# ${JSON.stringify(what)}`);
      const listed = () => {
        const { state, catalogue, kept, problem } = online.useOnline.getState();
        now({ state, plugins: catalogue?.plugins.map((p) => p.id), kept, problem });
      };
      step("the list kept from before read, nothing asked");
      await online.keptOnline();
      listed();
      step("listed as Settings opens, never allowed; then asked for: no, and yes");
      await online.listOnline();
      await answered(lines, false, () => online.listOnline(true));
      listed();
      await answered(lines, true, () => online.listOnline(true));
      listed();
      step("one got; and one whose files are not those listed");
      const entry = online.useOnline.getState().catalogue!.plugins[0];
      await online.getPlugin(entry);
      now(known.MANIFESTS.map((m) => m.id));
      now(await online.getPlugin({ ...entry, version: "9.9.9" }).catch((e: Error) => e.message));
      step("its files taken away");
      await online.removeFiles(entry.id);
      now(known.MANIFESTS.map((m) => m.id));
      step("plugins set up here before: none, as Meno starts");
      const { getUsedBefore } = await import("../../lib/plugins/usedBefore");
      await getUsedBefore((title, text) => now([title, text]));
      await pause(SAVED);
      const { DEPS } = await import("../../lib/plugins/firstSetUp");
      now(await DEPS.setUpBefore());
      step("programs installed separately looked for, and one located by the person");
      const { locate, lookFor, lookForAll } = await import("../../lib/plugins/installed");
      const [of, name] = [RUNS_ONE.id, PROGRAM.name];
      now([await lookFor(of, name), await lookFor(of, "gone")]);
      await lookForAll([{ id: of, installed: [PROGRAM, { name: "elsewhere", label: "Elsewhere", files: { windows: "e.exe" } }] as never }]);
      now(await locate(of, PROGRAM as never));
      await pause(SAVED);
      now(await lookFor(of, name));
      step("a model's key kept, asked after and forgotten; and nowhere to keep one");
      const { forgetKey, keepKey, keyHeld } = await import("../../lib/roles/modelKey");
      now([await keepKey("talker", " made up "), await keyHeld("talker"), await forgetKey("talker"), await keyHeld("nowhere")]);
    },
  },
  "the environment of a plugin set up, its worker asked, and both taken away": {
    answers: {
      "plugin:fs|exists": (a: { path: string }) => plugged.there.has(a.path),
      "plugin:fs|mkdir": (a: { path: string }) => void plugged.there.set(a.path, ""),
      "plugin:fs|read_text_file": (a: { path: string }) => {
        if (!plugged.there.has(a.path)) throw new Error("no such file");
        return new TextEncoder().encode(plugged.there.get(a.path)).buffer;
      },
      write_app_file: (b: Uint8Array, o: { headers: { rel: string } }) => void plugged.there.set(decodeURIComponent(o.headers.rel), new TextDecoder().decode(b)),
      py_env_python_path_uv: (a: EnvAsked) => `/data/${a.payload.venvHome}/${a.payload.venvPythonRel}`,
      py_env_setup_uv: async (a: EnvAsked) => {
        if (a.payload.venvHome.includes(plugged.halts)) {
          await new Promise<void>((done) => (plugged.stopped = done));
          throw new Error("stopped");
        }
        plugged.there.set(`${a.payload.venvHome}/${a.payload.venvPythonRel}`, "");
      },
      py_env_setup_uv_here: (a: EnvAsked) => (plugged.there.set(`${a.payload.venvHome}/${a.payload.venvPythonRel}`, ""), true),
      py_env_setup_pixi: (a: EnvAsked) => void plugged.there.set(`${a.payload.venvHome}/activation.json`, ""),
      py_env_setup_stop: () => plugged.stopped(),
      plugin_files: (a: { plugin: string; fetch: boolean }) => {
        if (a.fetch) {
          plugged.fetching();
          plugged.there.set(`files of ${a.plugin}`, "");
        }
        return { folder: `/data/files/${a.plugin}`, missing: plugged.there.has(`files of ${a.plugin}`) ? [] : ["a file"], bytes: 1 };
      },
      "plugin:path|resolve_directory": "/data",
      "plugin:path|join": (a: { paths: string[] }) => a.paths.join("/"),
      // (each worker says it is ready, once its listeners have its id)
      ext_spawn_sidecar: () => {
        const id = `w${++plugged.spawned}`;
        setTimeout(() => plugged.tell("ext:stdout", JSON.stringify({ id, line: '{"event":"ready","version":"1.2"}' })), 5);
        return id;
      },
      ext_stdin: (a: { id: string; data: string }) => void setTimeout(() => plugged.tell("ext:stdout", JSON.stringify({ id: a.id, line: JSON.stringify({ id: (JSON.parse(a.data) as { id: number }).id, ok: true, result: { jobs: [] } }) })), 5),
      ext_converse: (a: { id: string; request: string }) => void setTimeout(() => plugged.tell("ext:stdout", JSON.stringify({ id: a.id, line: JSON.stringify({ id: (JSON.parse(a.request) as { id: number }).id, ok: true, result: { text: "hello" } }) })), 5),
      jobs_list: [],
    },
    go: async ({ step, lines, tell }) => {
      Object.assign(plugged, { there: new Map<string, string>(), spawned: 0, tell });
      await import("../pluginsInPlace");
      const { PLUGINS } = await import("../../lib/calc/catalog");
      const env = await import("../../lib/pyEnv");
      const now = (what: unknown) => void lines.push(`# ${JSON.stringify(what)}`);
      const why = (e: Error) => e.message;
      const lock = "made-up==1.0 \\\n    --hash=sha256:00\n";
      // (by what each has: more roles than one; files besides its packages; the other maker's; files read alone; a program of its own name, installed separately)
      const [uv, files, pixi, alone, halted] = [
        PLUGINS.find((p) => p.roles.length > 1),
        PLUGINS.find((p) => p.downloads.length > 1),
        PLUGINS.find((p) => p.env === "pixi" && p.reads.length > 1),
        PLUGINS.find((p) => p.id === READS.is.id),
        PLUGINS.find((p) => p.installed[0]?.name === p.id && !p.reads.length && !(DECLARED.find((d) => d.is.id === p.id)!.is as { depends?: unknown }).depends),
      ].map((p) => p!);
      plugged.halts = halted.id;
      step("not set up, its lock not there; then there");
      now(await env.pyEnvReady(uv.profile));
      for (const p of [uv, files, pixi, alone, halted]) plugged.there.set(p.lock, p === pixi ? "environments:\n\npackages:\n" : lock);
      now(await env.pyEnvReady(uv.profile));
      step("set up: no, and yes; and there");
      now(await answered(lines, false, () => env.ensurePyEnv(uv.profile).catch(why)));
      now(await answered(lines, true, () => env.ensurePyEnv(uv.profile)));
      now([await env.pyEnvReady(uv.profile), await env.ensurePyEnv(uv.profile)]);
      step("one with files besides, its questions gathered; then set up, how far its files have come told");
      now((await env.setUpQuestions(files.profile)).map((q) => q.purpose));
      plugged.fetching = () => {
        tell("plugin-files:progress", { plugin: files.id, done: 1, total: 4 });
        lines.push(`# come: ${env.useDownloads.getState()[files.id]}`);
      };
      now(await answered(lines, true, () => env.ensurePyEnv(files.profile)));
      now([await env.pluginFilesFolder(files), await env.pyEnvReady(files.profile)]);
      step("one of the other maker's, its record kept in the old place; and one made of what is here");
      now(await answered(lines, true, () => env.ensurePyEnv(pixi.profile)));
      const [record] = [...plugged.there.keys()].filter((k) => k === `env-stamps/pixi/${pixi.profile}.json`);
      plugged.there.set(`pixi/stamps/${pixi.profile}.json`, plugged.there.get(record)!);
      plugged.there.delete(record);
      now(await env.pyEnvReady(pixi.profile));
      now(await env.ensurePyEnv(alone.profile, { fromHere: true }));
      step("one stopped as it is set up");
      const going = answered(lines, true, () => env.ensurePyEnv(halted.profile).catch(why));
      await pause(30);
      await env.stopSetUp(halted.profile);
      now(await going);
      step("a worker started and asked, one conversed with, one gone of itself, and stopped");
      const { stopWorker, workerOf } = await import("../../lib/plugins/process");
      const worker = await workerOf(uv);
      now([worker.id, worker.version]);
      now(await worker.reader.prepare("s", [], {}));
      now(await worker.chem.request("converse", {} as never));
      tell("ext:stderr", JSON.stringify({ id: worker.id, line: "no more" }));
      tell("ext:exit", JSON.stringify({ id: worker.id, code: 1 }));
      now((await workerOf(files)).id);
      now((await workerOf(uv)).id);
      for (const p of [uv, files]) await stopWorker(p.id);
      step("the computer kept awake for a long question, and let go");
      const { awake } = await import("../../lib/plugins/awake");
      const real = setTimeout;
      vi.stubGlobal("setTimeout", (f: () => void, ms: number) => real(f, ms >= 1000 ? 1 : ms));
      const watch = awake.watch();
      watch.sent(1);
      await pause(20);
      watch.settled(1);
      await pause(20);
      vi.stubGlobal("setTimeout", real);
      step("an environment taken away");
      await env.removePyEnv(uv.profile);
    },
  },
};
