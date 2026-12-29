/**
 * Every kind of thing a page holds, on every way out of the page - *Print…*, Export's SVG, PNG and PDF, the pictures a copy puts on the
 * clipboard (the EMF, the PNG) - is written, or is said not to be, in one line by kind and count (presenting/notDrawn). Walked through
 * the actions themselves: one thing of each kind beside a bond, all of it selected.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { styleOf } from "../../../lib/chem/style";
import { pictureSvg } from "../../../lib/chem/levelledPicture";
import { WRITERS } from "../../../lib/io/writers";
import { holdPicture } from "../../../lib/picture/held";
import { readFont } from "../../fonts/typefaces";
import { useNotices } from "../../notices";
import { createWorkspaceDocument, type WorkspaceDocument } from "./document";
import { useFileActions, type FileActions } from "./fileActions";
import { laidOut } from "./picture";
import { EditorProvider, storeOf } from "./store";
import { withNothingSelected } from "./store/oneSelection";
import { ONE, set, TABLE } from "./presenting/testdata/oneOfEach";
import { WAYS_OUT, type PageKind, type WayOut } from "./presenting/notDrawn";
import { slideExport } from "./presenting/printPage";
import { usePrintFrame } from "./presenting/usePrintFrame";
import "./parts/all";

await (await import("../../../test/appsFiles")).appsFiles();

const out = vi.hoisted(() => ({ files: new Map<string, string | Uint8Array>(), printed: [] as string[], copied: [] as { flavor: string; text?: string }[] }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: async () => "/pages/page" }));
vi.mock("@tauri-apps/plugin-fs", () => ({ exists: async () => false }));
vi.mock("../../../lib/io/writeDocument", () => ({ writeDocument: async (path: string, text: string) => (out.files.set(path, text), null) }));
vi.mock("../../fonts/embeddableFaces", () => ({ embeddableFacesReady: async () => {} }));
vi.mock("../../../lib/pdf/print", async (actual) => ({ ...(await actual<typeof import("../../../lib/pdf/print")>()), learnPrinting: async () => "full", showPageToPrinter: async (svg: string) => void out.printed.push(svg) }));
vi.mock("../../../lib/pdf/reader", async (actual) => ({ ...(await actual<typeof import("../../../lib/pdf/reader")>()), boxPicture: async () => ({ png: PNG }) }));
// (an image's pixels, which the window makes, and the letters' file, which it fetches)
vi.mock("./presenting/useSlidesPdf", async (actual) => {
  const real = await actual<typeof import("./presenting/useSlidesPdf")>();
  return { ...real, pdfDeps: (...of: Parameters<typeof real.pdfDeps>) => ({ ...real.pdfDeps(...of), image: async () => ({ width: 1, height: 1, rgba: new Uint8ClampedArray([9, 9, 9, 255]) }), font: async () => PLEX() }) };
});
vi.mock("../../../lib/clipboard", async (actual) => ({ ...(await actual<typeof import("../../../lib/clipboard")>()), writeClipboard: async (items: { flavor: string; text?: string }[]) => void (out.copied = items) }));
const { useClipboardActions } = await import("./clipboardActions");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A PNG 4 pixels by 2, of no pixels. */
const PNG = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 4, 0, 0, 0, 2, 8, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 73, 69, 78, 68, 0, 0, 0, 0]);

/** The letters' file, as the window reads it. */
const PLEX = () => {
  const b = readFileSync(new URL("../../../assets/fonts/IBMPlexSans-Regular.ttf", import.meta.url));
  const buffer = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  return { bytes: new Uint8Array(buffer), read: async () => (await readFont(buffer)) as never };
};

const unmounts: (() => Promise<void>)[] = [];
const drawnOn: string[] = [];
beforeEach(() => {
  drawnOn.length = 0;
  vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1, close: () => undefined }));
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({ drawImage: () => undefined }), toBlob: (done: (b: Blob) => void) => done(new Blob([PNG])) }) });
  vi.stubGlobal("Image", class { src = ""; decode = async () => undefined; });
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => (void (b as Blob).text().then((t) => drawnOn.push(t)), "blob:one"));
});
afterEach(async () => {
  for (const u of unmounts.splice(0)) await u();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  out.files.clear();
  out.printed.length = 0;
  useNotices.setState({ notices: [] });
});

const titled: Record<Exclude<WayOut, "slides">, string> = { print: "Not in the print", svg: "Not in the SVG", png: "Not in the PNG", pdf: "Not in the PDF", copy: "Not in the copied picture" };
type Way = keyof typeof titled;

/** A page with a bond and `has` on it, all of it selected: each way out of it taken - what was drawn there, what was said of it, and why there is nothing, where there is not. */
async function page(has: (d: WorkspaceDocument) => WorkspaceDocument) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  store.getState().addBondedPair({ x: 30, y: 30 }, { x: 32, y: 30 });
  doc.edit("page", has);
  const failed: string[] = [];
  const held: { files?: FileActions; clip?: ReturnType<typeof useClipboardActions>; print?: (id: number) => Promise<void> } = {};
  function Probe() {
    held.files = useFileActions();
    held.clip = useClipboardActions(store, (m) => failed.push(m));
    held.print = usePrintFrame(store, "tab", (m) => failed.push(m));
    return null;
  }
  const none = () => undefined;
  const events = { addEventListener: none, removeEventListener: none };
  const root = createRoot({ style: {}, width: 10, height: 10, ...events } as unknown as HTMLCanvasElement);
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, ...events }, xr: { enabled: false, ...events } } as Record<string | symbol, unknown>, {
    get: (t, k) => (k in t ? t[k] : k === "then" ? undefined : none),
  });
  await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
  await act(async () => void root.render(<EditorProvider tabId="t" document={doc}><Probe /></EditorProvider>));
  unmounts.push(async () => act(async () => root.unmount()));
  const st = () => store.getState();
  st().selectAll();
  /** One way out of the page: what it drew, and the notice it gave - `after` others, what was said of them not cleared. */
  const by = async (way: Way, after = false): Promise<{ drawn: string; said: string | null; failed: string | null }> => {
    if (!after) useNotices.setState({ notices: [] });
    failed.length = 0;
    drawnOn.length = 0;
    out.files.clear();
    let drawn = "";
    await act(async () => {
      if (way === "print") {
        st().addSlide({ x: 0, y: 0, w: 100, h: 100, paper: { size: "a4" } });
        await held.print!(st().slides.find((s) => s.paper)!.id);
        drawn = out.printed.pop() ?? "";
      } else if (way === "copy") {
        await held.clip!.copy();
        expect(JSON.stringify(out.copied)).not.toContain("undrawn");
        const { layout, opts } = laidOut(held.clip!.part()!.part, st(), styleOf(st().docStyle));
        drawn = failed.length ? "" : pictureSvg(layout, opts);
      } else await held.files!.exportAs(WRITERS[way], { width: "drawn", dpi: "600" }, [], held.clip!.part()!.part);
    });
    // (the file, without Meno's own record of the part, which holds the whole of it whatever is drawn)
    if (way === "svg") drawn = String(out.files.get("/pages/page.svg") ?? "").replace(/<metadata[\s\S]*?<\/metadata>/g, "");
    if (way === "png") drawn = drawnOn.join("").replace(/<metadata[\s\S]*?<\/metadata>/g, "");
    if (way === "pdf") drawn = out.files.has("/pages/page.pdf") ? new TextDecoder("latin1").decode(out.files.get("/pages/page.pdf") as Uint8Array) : "";
    const notices = useNotices.getState().notices.filter((n) => n.of !== "tab 2");
    expect(notices.length).toBeLessThan(2);
    expect(notices.map((n) => n.title)).toEqual(notices.map(() => titled[way]));
    return { drawn, said: notices[0]?.text ?? null, failed: failed[0] ?? held.files!.error };
  };
  return { store, st, by };
}

/** One thing of each kind, a slide too, and what a way that has no drawing of it says. */
const OF: Partial<Record<PageKind, (d: WorkspaceDocument) => WorkspaceDocument>> = { ...ONE, slides: (d) => ({ ...d, slides: [{ id: 800, x: 0, y: 0, w: 48, h: 27 }] }) as never };
const NAMES: Partial<Record<PageKind, string>> = { texts: "text", conversations: "conversation", sets: "table", steps: "workflow", pdfs: "PDF", pictures: "picture" };
/** Kinds that are no thing on the page by themselves - a slide's frame is about things -, and the wire, which goes with a workflow's step here. */
const APART: PageKind[] = ["slides", "structureMaps", "textsLost", "expanded", "wires"];

describe("what lies on the page, on each way out of it", () => {
  it.each(Object.keys(titled) as Way[])("is written, or said not to be, by its kind: %s", async (way) => {
    await holdPicture(PNG);
    const sha256 = (await holdPicture(PNG))!.sha256;
    const bare = (await (await page((d) => d)).by(way)).drawn;
    expect(bare).not.toBe("");
    const walked: string[] = [];
    for (const [kind, one] of Object.entries(OF) as [PageKind, (d: WorkspaceDocument) => WorkspaceDocument][]) {
      if (APART.includes(kind)) continue;
      const p = await page((d) => { const n = one(kind === "model" ? { ...d } : d); return kind === "model" ? { ...d, model: { ...d.model, atoms: [...d.model.atoms, ...n.model.atoms.map((a) => ({ ...a, id: 9000 }))] } } : { ...n, ...(n.pictures ? { pictures: n.pictures.map((x) => ({ ...x, sha256 })) } : {}) }; });
      const { drawn, said, failed } = await p.by(way);
      const lacks = ["texts", "conversations", "sets", "steps"].includes(kind) || (WAYS_OUT[way] as readonly string[]).includes(kind);
      walked.push(kind);
      // (there is no window here to draw a molecule in 3D: nothing is written then, and that is said)
      if (kind === "molecules3d") {
        expect([kind, failed]).toEqual([kind, expect.stringContaining("3D")]);
        continue;
      }
      if (lacks) {
        expect([kind, said, failed]).toEqual([kind, `A ${NAMES[kind]} on the page.`, null]);
      } else {
        expect([kind, said, failed]).toEqual([kind, null, null]);
        expect([kind, drawn !== bare && drawn !== ""]).toEqual([kind, true]);
      }
    }
    expect(walked.length).toBe(Object.keys(ONE).length - APART.length);
  }, 60_000);

  it("is said of the way out last taken alone: the next one's in its place, and gone where that leaves nothing out", async () => {
    const p = await page((d) => ONE.texts(d));
    // (the workspace in front, whose tab the print's is; what another's page left out stays said beside it)
    useNotices.setState({ front: "tab", notices: [{ id: "not-in tab 2", title: "Not in the print", text: "A text on the page.", stays: true, of: "tab 2" }] });
    const said = () => useNotices.getState().notices.filter((n) => n.of !== "tab 2").map((n) => n.title);
    for (const way of ["print", "png", "pdf", "copy", "svg"] as const) {
      await p.by(way, true);
      expect(said()).toEqual([titled[way]]);
    }
    p.store.setState({ ...withNothingSelected(p.st()), sel: { atoms: new Set(p.st().model.atoms.map((a) => a.id)), bonds: new Set() } });
    await p.by("copy", true);
    expect(said()).toEqual([]);
    expect(useNotices.getState().notices.map((n) => n.of)).toEqual(["tab 2"]);
    useNotices.setState({ front: null });
  }, 30_000);

  it("is said in one line, each kind by its count: of what is selected, and of a print what lies in its frame", async () => {
    const p = await page((d) => ONE.steps(OF.slides!(ONE.pdfs({ ...ONE.texts(d), sets: [set({ id: 90, table: TABLE }), set({ id: 91, table: TABLE })] }))));
    expect((await p.by("svg")).said).toBe("A PDF, a text, 2 tables and a workflow on the page.");
    expect((await p.by("copy")).said).toBe("A PDF, a text, 2 tables and a workflow on the page.");
    expect((await p.by("print")).said).toBe("A text, 2 tables and a workflow on the page.");
    // (one of the two chosen beside the bond: the rest of the page is not asked for)
    p.store.setState({ ...withNothingSelected(p.st()), sel: { atoms: new Set(p.st().model.atoms.map((a) => a.id)), bonds: new Set() }, selFlow: { sets: new Set([91]), steps: new Set() } });
    expect((await p.by("copy")).said).toBe("A table on the page.");
    p.store.setState({ selFlow: { sets: new Set(), steps: new Set() } });
    expect((await p.by("copy")).said).toBeNull();
  });

  it("names a wire selected without what it joins", async () => {
    const p = await page(ONE.wires);
    p.store.setState({ selFlow: { sets: new Set(), steps: new Set(), wires: new Set(p.st().wires.map((w) => w.id)) } });
    expect(p.st().wires).toHaveLength(1);
    expect((await p.by("copy")).said).toBe("A wire on the page.");
  });

  it("says no slide's frame and no print frame, on any way out", async () => {
    const p = await page((d) => ONE.texts(OF.slides!(ONE.model(d))));
    const [slide] = p.st().slides;
    expect(slideExport(p.st(), slide, styleOf(p.st().docStyle))!.part.undrawn).toEqual(["a text"]);
    p.store.setState({ slides: [slide, { ...slide, id: 801, x: 20 }, { ...slide, id: 802, paper: { size: "a4" } }] });
    expect(slideExport(p.st(), slide, styleOf(p.st().docStyle))!.part.undrawn).toEqual(["a text"]);
    expect((await p.by("copy")).said).toBe("A text on the page.");
    expect((await p.by("print")).said).toBe("A text on the page.");
  });
});
