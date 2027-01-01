/**
 * A file brought in each way there is, as the page's own hook takes it: a structure's file, and one whose reader, a plugin's, gives a
 * drawing (a made-up plugin and drawing). What each leaves to undo, whether the page is unsaved after it, and the name Save goes by are
 * the same for both.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { PointerPage } from "../../../../test/pointerPage";
import { writeClipboard } from "../../../../lib/clipboard";
import { currentForm, RECORD } from "../../../../lib/fileForms";
import { registerKinds } from "../../../../lib/io/kinds";
import { MANIFESTS } from "../../../../lib/plugins/known";
import { setInstalled } from "../../../../lib/plugins/inPlace";
import { useNotices } from "../../../notices";
import { structureOnClipboard } from "../chem/fromClipboard";
import { createWorkspaceDocument } from "../document";
import { bondPtOf } from "../restyle";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { putPointed } from "../utils/arrivalView";
import { useStructureEvents } from "./useStructureEvents";

let answer: unknown;
/** What the made-up reader was given of each file: its text, or its bytes. */
const given: unknown[] = [];
/** What happens while the made-up reader is at work. */
let meanwhile: (store: ReturnType<typeof storeOf>) => void = () => undefined;
let onPage: ReturnType<typeof storeOf>;
vi.mock("../../../../lib/calc/workers", async (actual) => {
  const real = await actual<typeof import("../../../../lib/calc/workers")>();
  return {
    ...real,
    addedReaders: async () => new Set(["meno", "doodle"]),
    readerClient: async (p: Parameters<typeof real.readerClient>[0]) => (p.id === "doodle" ? { version: "1", read: async (_kind: string, _name: string, held: unknown) => (given.push(held), meanwhile(onPage), answer) } : real.readerClient(p)),
  };
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const kinds = [{ id: "doodle-page", name: "Doodle page", extensions: [".doodle"], marks: [{ text: "DOODLE PAGE" }], gives: "drawing" }, { id: "doodle-bytes", name: "Doodle bytes", extensions: [".doob"], marks: [{ text: "DOODLE BYTES" }], gives: "drawing", bytes: true }];
const manifest = JSON.stringify({ id: "doodle", name: "Doodle files", version: "0.1.0", contract: 2, licence: "MIT", environment: "uv", kinds, reads: ["doodle-page", "doodle-bytes"] });
/** A C and an O 1.8 apart, words and an arrow beside them. */
const drawing = {
  format: "meno-structure",
  version: currentForm(RECORD),
  bondPt: 28.8,
  labelPt: 20,
  atoms: [{ id: 1, x: 100, y: 50, el: "C" }, { id: 2, x: 101.8, y: 50, el: "O" }],
  bonds: [{ id: 1, a: 1, b: 2, order: 1 }],
  captions: [{ id: 1, x: 104, y: 52, text: "made up", size: 10 }],
  arrows: [{ id: 1, x: 104, y: 50, angle: 0, length: 6 }],
  relations: [{ id: 1, kind: "electrons", ends: [{ bond: 1 }, { atom: 2 }] }],
};
const MOL = ["", "  made up", "", "  2  1  0  0  0  0  0  0  0  0999 V2000", "    0.0000    0.0000    0.0000 C   0  0", "    1.5000    0.0000    0.0000 O   0  0", "  1  2  1  0", "M  END", ""].join("\n");

const FILES = {
  "a structure's file": { name: "one.mol", text: MOL, kind: "mol" },
  "a drawing's file": { name: "one.doodle", text: "DOODLE PAGE\n", kind: "doodle-page" },
} as const;
type Name = keyof typeof FILES;
const NAMES = Object.keys(FILES) as Name[];

beforeEach(() => {
  answer = { drawing };
  meanwhile = () => undefined;
  setInstalled([{ id: "doodle", version: "0.1.0", dir: "/data/plugins/doodle/0.1.0", manifest, grammars: {} }]);
  registerKinds(MANIFESTS);
  vi.stubGlobal("window", new PointerPage());
  vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => setTimeout(() => f(0), 0));
  useNotices.setState({ notices: [] });
});
afterEach(() => {
  vi.unstubAllGlobals();
  registerKinds([]);
});

/** A canvas as the page runs it - opened with file `f`, or empty -, what is done on it, and what is there after. */
async function canvas(f: { name: string; text: string; kind: string } | null, then: (on: { events: ReturnType<typeof useStructureEvents>; store: ReturnType<typeof storeOf> }) => unknown = () => undefined, draws = false, ofDocument = false) {
  const doc = createWorkspaceDocument();
  const store = (onPage = storeOf(doc));
  connectStoreToDocument(store, doc);
  if (draws) store.getState().pasteModel({ atoms: [{ id: 1, x: 0, y: 0, r: 0.3, el: "N" }], bonds: [] });
  if (draws) doc.markSaved();
  const depth = doc.history().undoDepth;
  let events!: ReturnType<typeof useStructureEvents>;
  const Page = () => ((events = useStructureEvents(f?.text, f?.name, !!f, f?.kind, f ? `/made/up/${f.name}` : undefined, false, ofDocument)), null);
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
  const before = store.getState().model.atoms.length;
  await act(async () => void (await then({ events, store })));
  if (!f) await vi.waitFor(() => expect(store.getState().model.atoms.length).toBeGreaterThan(before));
  const st = () => store.getState();
  const said = events.importError;
  const got = { doc, st, said, atoms: () => st().model.atoms.map((a) => a.el), steps: () => doc.history().undoDepth - depth, unsaved: () => doc.history().dirty };
  await act(async () => void root.unmount());
  return got;
}
const fileOf = (n: Name) => new File([FILES[n].text], FILES[n].name);
const drop = (n: Name) => ({ events }: { events: ReturnType<typeof useStructureEvents> }) => events.dropZone.drop({ x: 0, y: 0, files: [fileOf(n)] } as never);

describe("a drawing's file that is bytes", () => {
  // (0xFF, 0x00 and 0x80: no text in UTF-8)
  const held = Uint8Array.from([0xff, 0x00, 0x80, ...[..."DOODLE BYTES"].map((c) => c.charCodeAt(0)), 0x0d, 0x0a, 0xfe]);
  const one = (name = "one.doob") => new File([held], name);
  type On = { events: ReturnType<typeof useStructureEvents> };
  it.each([
    ["opened with Open, or handed to Meno,", 1, ({ events }: On) => events.openFilesAt([one()], { x: 0, y: 0 }, undefined, { path: "/made/up/one.doob", free: true })],
    ["dropped", 1, ({ events }: On) => events.dropZone.drop({ x: 0, y: 0, files: [one()] } as never)],
    ["several at once", 2, ({ events }: On) => events.openFilesAt([one(), one("two.doob")], { x: 0, y: 0 })],
  ] as const)("%s: its reader is given the bytes as they are, and its drawing goes on the page", async (_, n, bring) => {
    given.length = 0;
    const got = await canvas(null, bring);
    expect(given.map((g) => (g instanceof Uint8Array ? [...g] : g))).toEqual(Array(n).fill([...held]));
    expect(got.atoms()).toEqual(Array(n).fill(["C", "O"]).flat());
    expect(got.steps()).toBe(1);
  });
});

describe.each(NAMES)("%s", (name) => {
  it("a new canvas is opened with: nothing to undo, nothing unsaved, Save going by its name", async () => {
    const got = await canvas(FILES[name]);
    expect(got.said).toBeNull();
    expect(got.atoms()).toEqual(["C", "O"]);
    expect([got.steps(), got.unsaved()]).toEqual([0, false]);
    expect([got.st().openedName, got.st().savedPath]).toEqual([`/made/up/${FILES[name].name}`, null]);
    expect([got.st().sel.atoms.size, got.st().hovered.atomId]).toEqual([0, null]);
    // (the first thing done after it is the first step, and undone, the page is as it was opened)
    got.st().deleteAtom(got.st().model.atoms[0].id);
    expect([got.steps(), got.unsaved()]).toEqual([1, true]);
    got.doc.undo();
    expect([got.atoms(), got.steps(), got.unsaved()]).toEqual([["C", "O"], 0, false]);
  });

  it.each([["an empty page", false], ["a page with something on it", true]] as const)("opened with Open, or handed to Meno, onto %s: one step to undo, and unsaved only where there was something on it", async (_, draws) => {
    const got = await canvas(null, ({ events }) => events.openFilesAt([fileOf(name)], { x: 0, y: 0 }, undefined, { path: `/made/up/${FILES[name].name}`, free: true }), draws);
    expect(got.atoms()).toEqual([...(draws ? ["N"] : []), "C", "O"]);
    expect([got.steps(), got.unsaved()]).toEqual([1, draws]);
    got.doc.undo();
    expect([got.atoms(), got.unsaved()]).toEqual([draws ? ["N"] : [], false]);
    got.doc.redo();
    expect(got.unsaved()).toBe(draws);
  });

  it.each([["an empty page", false], ["a page with something on it", true]] as const)("dropped on %s: one step to undo, and unsaved only where there was something on it", async (_, draws) => {
    const got = await canvas(null, drop(name), draws);
    expect(got.atoms()).toEqual([...(draws ? ["N"] : []), "C", "O"]);
    expect([got.steps(), got.unsaved()]).toEqual([1, draws]);
    got.doc.undo();
    expect([got.atoms(), got.unsaved()]).toEqual([draws ? ["N"] : [], false]);
    got.doc.redo();
    expect(got.unsaved()).toBe(draws);
  });

  it.each([
    ["opened with Open, or handed to Meno,", ({ events }: { events: ReturnType<typeof useStructureEvents> }) => events.openFilesAt([fileOf(name)], { x: 0, y: 0 }, undefined, { free: true })],
    ["dropped", drop(name)],
  ] as const)("%s onto a page with something on it: the view asked once to show it, not fitted anew", async (_, bring) => {
    let was: [number, number] = [-1, -1];
    const now = (st: ReturnType<ReturnType<typeof storeOf>["getState"]>): [number, number] => [st.showRequest?.n ?? 0, st.fitNonce];
    const got = await canvas(null, (on) => ((was = now(on.store.getState())), bring(on)), true);
    expect(now(got.st())).toEqual([was[0] + 1, was[1]]);
    const { box } = got.st().showRequest!;
    for (const a of got.st().model.atoms.slice(1)) expect(a.x >= box.x0 && a.x <= box.x1 && a.y >= box.y0 && a.y <= box.y1).toBe(true);
  });

  it("only opened onto an empty page, it is unsaved from the first change on - and no longer, that change undone", async () => {
    const got = await canvas(null, drop(name));
    got.st().deleteAtom(got.st().model.atoms[0].id);
    expect([got.steps(), got.unsaved()]).toEqual([2, true]);
    got.doc.undo();
    expect(got.unsaved()).toBe(false);
    // (moved by a step that goes on with another, too)
    got.st().pasteModel({ atoms: [{ id: 1, x: 9, y: 9, r: 0.3, el: "N" }], bonds: [] });
    expect(got.unsaved()).toBe(true);
  });

  it("several at once, dropped or opened one after another, are only opened too, and each step of them undone is", async () => {
    const together = await canvas(null, ({ events }) => events.openFilesAt([fileOf(name), fileOf(name)], { x: 0, y: 0 }));
    expect([together.atoms(), together.steps(), together.unsaved()]).toEqual([["C", "O", "C", "O"], 1, false]);
    const inTurn = await canvas(null, async ({ events }) => {
      const opening = events.openingHere();
      for (let k = 0; k < 2; k++) await events.openFilesAt([fileOf(name)], { x: 0, y: 0 }, undefined, { free: true, opening });
    });
    expect([inTurn.atoms(), inTurn.steps(), inTurn.unsaved()]).toEqual([["C", "O", "C", "O"], 2, false]);
    inTurn.doc.undo();
    expect([inTurn.steps(), inTurn.unsaved()]).toEqual([1, false]);
  });

  it("another opened later, onto the page the first is on, is a change to it", async () => {
    const got = await canvas(null, async (on) => (await drop(name)(on), await drop(name)(on)));
    expect([got.steps(), got.unsaved()]).toEqual([2, true]);
    got.doc.undo();
    expect(got.unsaved()).toBe(false);
  });

  it("is a change to a page drawn on and emptied, and to a workspace with a file of its own", async () => {
    const emptied = await canvas(null, async (on) => {
      on.store.getState().pasteModel({ atoms: [{ id: 1, x: 0, y: 0, r: 0.3, el: "N" }], bonds: [] });
      on.store.getState().deleteAtom(on.store.getState().model.atoms[0].id);
      await drop(name)(on);
    });
    expect([emptied.atoms(), emptied.unsaved()]).toEqual([["C", "O"], true]);
    const own = await canvas(null, async (on) => (on.store.getState().markSavedAs("/made/up/empty.meno"), await drop(name)(on)));
    expect([own.atoms(), own.unsaved()]).toEqual([["C", "O"], true]);
    // (and to a structure's canvas of a document, which has to be sent it)
    const sent = await canvas(null, drop(name), false, true);
    expect([sent.atoms(), sent.unsaved()]).toEqual([["C", "O"], true]);
  });

  it("pasted as a file it is a change, on an empty page too: a paste is no opening", async () => {
    const got = await canvas(null, ({ events }) => events.openFilesAt([fileOf(name)], { x: 0, y: 0 }, undefined, { pasted: true }));
    expect([got.atoms(), got.steps(), got.unsaved()]).toEqual([["C", "O"], 1, true]);
  });

  it("saved, it is as its file has it; and gone back past that, the page is not what the file holds", async () => {
    const got = await canvas(null, drop(name));
    const opened = got.doc.getState();
    got.st().deleteAtom(got.st().model.atoms[0].id);
    got.st().markSavedAs("/made/up/kept.meno");
    expect(got.unsaved()).toBe(false);
    got.doc.undo();
    expect([got.doc.getState() === opened, got.unsaved()]).toEqual([true, true]);
  });

  it("its text pasted: one step to undo, the page changed", async () => {
    await writeClipboard([{ flavor: "text", text: FILES[name].text }]);
    const got = await canvas(null, async ({ store }) => putPointed(store, (await structureOnClipboard())!, { x: 0, y: 0 }), true);
    expect(got.atoms()).toEqual(["N", "C", "O"]);
    expect([got.steps(), got.unsaved()]).toEqual([1, true]);
  });
});

describe("a new canvas opened with a drawing its reader gives", () => {
  const opened = () => canvas(FILES["a drawing's file"]);

  it("has all of it as a page it is opened onto has it: in the workspace's style, its middle at the page's, seen whole", async () => {
    const got = await opened();
    const by = await canvas(null, ({ events }) => events.openFilesAt([fileOf("a drawing's file")], { x: 0, y: 0 }, undefined, { free: true }));
    const { model, captions, arrows, relations, fitNonce, openedFit } = got.st();
    const other = by.st();
    const places = (l: readonly { x: number; y: number }[]) => l.flatMap((p) => [p.x, p.y]).map((n) => Number(n.toFixed(6)));
    expect(places(model.atoms)).toEqual(places(other.model.atoms));
    expect(places(captions)).toEqual(places(other.captions));
    expect(places(arrows)).toEqual(places(other.arrows));
    expect(captions[0].size).toBeCloseTo((10 * bondPtOf(got.st().docStyle)) / 28.8, 1);
    expect(captions[0].size).toBe(other.captions[0].size);
    expect(relations[0].ends).toEqual([{ bond: model.bonds[0].id }, { atom: model.atoms[1].id }]);
    // (seen by the rule of every file on an empty page: components/openingFit `openedView`)
    expect(openedFit).toEqual({ n: fitNonce, at: null });
    expect(other.openedFit).toEqual({ n: other.fitNonce, at: null });
  });

  it("says what of the file is not on the page", async () => {
    answer = { drawing, notCarried: [{ what: "spectra", count: 2, how: "left-out" }] };
    const got = await opened();
    expect([got.steps(), got.unsaved()]).toEqual([0, false]);
    expect(useNotices.getState().notices.map((n) => n.text)).toEqual(["Left out: 2 spectra. The rest of one.doodle opened."]);
  });

  it("drawn on while the file was read: beside what was drawn, one step to undo", async () => {
    meanwhile = (store) => store.getState().pasteModel({ atoms: [{ id: 1, x: 0, y: 0, r: 0.3, el: "N" }], bonds: [] });
    const got = await opened();
    expect([got.atoms(), got.steps(), got.unsaved()]).toEqual([["N", "C", "O"], 2, true]);
    got.doc.undo();
    expect(got.atoms()).toEqual(["N"]);
  });

  it("says why where none of it is taken, and stays empty", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    answer = { drawing: { ...drawing, version: 99 } };
    const got = await opened();
    warn.mockRestore();
    expect(got.said?.text).toBe("one.doodle: Doodle files gave a drawing this Meno does not read.");
    expect([got.atoms(), got.steps(), got.unsaved()]).toEqual([[], 0, false]);
  });
});
