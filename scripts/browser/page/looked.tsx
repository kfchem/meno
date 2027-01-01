/**
 * The app's own page given to be looked at (docs/ARCHITECTURE.md, *The parts of the page*), on a document that holds one of every kind
 * of thing, and the check's door to it (../looked.ts): where each thing lies on the screen, whether what was given is still as it was,
 * and what is written on the page.
 */
import "../../../src/ctrlPressFirst";
import "../../../src/releasesFirst";
import "../../../src/ui/fonts/textRenderer";
import "../../../src/App.css";
import "../../../src/window.css";
import "../../../src/test/pluginsInPlace";
import { _roots } from "@react-three/fiber";
import { createRoot } from "react-dom/client";
import { Vector3 } from "three";
import { holdPicture } from "../../../src/lib/picture/held";
import { setPlatform } from "../../../src/lib/platform";
import { page } from "../../../src/lib/platform/page";
import { createWorkspaceDocument, type WorkspaceDocument } from "../../../src/ui/features/Workspace/document";
import { connectStoreToDocument, storeOf } from "../../../src/ui/features/Workspace/store";
import type { Drawn, Molecule3D } from "../../../src/ui/features/Workspace/store/types";
import { addSet, addStep, connect } from "../../../src/ui/features/Workspace/workflow/model";
import "../../../src/ui/features/Workspace/parts/all";
import Workspace from "../../../src/ui/features/Workspace/Workspace";
import { useNotices } from "../../../src/ui/notices";
import { shownFirst } from "./stands";

setPlatform({ ...page(), ...shownFirst });

/** Water, O-H 0.9572 Å and H-O-H 104.52 degrees, in three frames, each a little wider than the last. */
const water = (at: { x: number; y: number }, more: Partial<Molecule3D> = {}) => {
  const places = (d: number) => [0, 0, 0, d * 0.7907, d * 0.6122, 0, -d * 0.7907, d * 0.6122, 0];
  const p = places(0.9572);
  return { at, atoms: ["O", "H", "H"].map((el, i) => ({ el, x: p[3 * i], y: p[3 * i + 1], z: p[3 * i + 2] })), bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }], frames: [places(0.9572), places(1), places(1.05)], energies: [-76.02, -76.01, -76], ...more } as unknown as Omit<Molecule3D, "id">;
};

/** Alanine, a wedge at its one stereocentre, its amine a cation. */
const ALANINE = {
  atoms: [
    { id: 1, el: "C", x: 0, y: 0 },
    { id: 2, el: "C", x: 1.3, y: 0.75 },
    { id: 3, el: "N", x: 0, y: -1.5, charge: 1 },
    { id: 4, el: "C", x: -1.3, y: 0.75 },
    { id: 5, el: "O", x: 1.3, y: 2.25 },
    { id: 6, el: "O", x: 2.6, y: 0, charge: -1 },
  ],
  bonds: [
    { id: 11, a: 1, b: 2, order: 1 },
    { id: 12, a: 1, b: 3, order: 1, stereo: "wedge" },
    { id: 13, a: 1, b: 4, order: 1 },
    { id: 14, a: 2, b: 5, order: 2 },
    { id: 15, a: 2, b: 6, order: 1 },
  ],
} as unknown as Drawn;

/** What is under a molecule with frames, and goes through them: a part of it, no kind of its own. */
const CHIP = "the frames' chip";

/** Where on the page each kind of thing is pressed. */
const AT: Record<string, { x: number; y: number }> = {};

/** A picture of 60 by 40 pixels, made here and held as one opened is. */
const canvas = Object.assign(document.createElement("canvas"), { width: 60, height: 40 });
canvas.getContext("2d")!.fillRect(10, 10, 40, 20);
const png = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), "image/png"));
const picture = (await holdPicture(new Uint8Array(await png.arrayBuffer())))!;

/** The document given: one of every kind of thing, made as the app makes it. */
function given(): WorkspaceDocument {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const unconnect = connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().pasteModel(ALANINE);
  st().clearSel();
  const [a, b] = st().model.atoms;
  const n = st().model.atoms[2];
  AT["an atom"] = { x: n.x, y: n.y };
  AT["a bond"] = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  st().addArrow(8, 0, 0, 5);
  AT["an arrow"] = { x: 9, y: 0 };
  const arrow = st().arrows[0].id;
  st().addCaption("heat", 10.5, 1.2, arrow);
  st().addCaption("free words", 16, 0);
  AT.words = { x: 16, y: 0 };
  st().addPlus(20, 0);
  AT["a plus"] = { x: 20, y: 0 };
  st().addShape({ kind: "ellipse", x0: 24, y0: -2, x1: 29, y1: 2, fill: "#cfe3ff" } as never);
  AT["a shape"] = { x: 26.5, y: 0.5 };
  st().addPictures([{ name: "dot.png", ...picture }], { x: 34, y: 0 });
  AT["a picture"] = { x: 34, y: 0 };
  st().writeStroke({ pen: "pen", width: 2, color: null } as never, { points: [40, 0, 0.5, 41, 1, 0.5, 42, 0, 0.5, 43, 1, 0.5, 44, 0, 0.5] } as never);
  AT.handwriting = { x: 41, y: 1 };
  st().placeTable({ columns: [{ name: "Run", kind: "text" }, { name: "Yield", kind: "number", unit: "none" }], rows: [["one", 71], ["two", 84]], unread: [], left: [] } as never, { x: 0, y: -12 }, "yields");
  // (by its name: a press on its rows is the rows')
  AT["a table"] = { x: -7.3, y: -10.3 };
  st().addConversation({ x0: 8, y0: -20, x1: 20, y1: -8 });
  const talk = st().conversations[0];
  AT["a conversation"] = { x: (talk.x0 + talk.x1) / 2, y: (talk.y0 + talk.y1) / 2 };
  st().addSlide({ x: 32, y: -14, w: 16, h: 9 });
  AT["a slide"] = { x: 40, y: -14 };
  st().addTexts([{ name: "notes.txt", text: "What was done.\nWhat was seen." }], { x: 48, y: -14 });
  AT["a text"] = { x: 48, y: -14 };
  st().addPdfs([{ name: "sheet.pdf", sha256: "b".repeat(64), pages: [[595, 842], [595, 842]] }], { x: 62, y: -14 });
  AT["a PDF"] = { x: 62, y: -14 };
  st().addPush({ atom: st().model.atoms[4].id } as never, { atom: st().model.atoms[1].id } as never, false);
  st().addOrbitals("p", [{ atom: st().model.atoms[3].id } as never]);
  unconnect();
  let d = doc.getState();
  // (a molecule in 3D with frames; and a step, wired from a set, that gave a set of results)
  d = { ...d, molecules3d: [{ ...water({ x: 50, y: 1 }), id: 1 }, { ...water({ x: 4, y: -45 }), id: 2 }], nextMolecule3dId: 5 } as WorkspaceDocument;
  // (its oxygen; and a set by its name)
  AT["a molecule in 3D"] = { x: 50, y: 0.6 };
  AT[CHIP] = { x: 50, y: -0.77 };
  AT["a molecule in 3D, off its atoms"] = { x: 50, y: 1 };
  d = addSet(d, { x0: 0, y0: -49, x1: 8, y1: -41 }, undefined, "input");
  AT["a set"] = { x: 1, y: -41.6 };
  d = addStep(d, "conformers", 16, -45, undefined, "sketchkit");
  AT["a step"] = { x: 20, y: -46.4 };
  const step = d.steps![0].id;
  d = connect(d, { set: d.sets![0].id }, step, "in");
  const out = d.sets!.find((s) => s.made)!;
  const middle = { x: (out.x0 + out.x1) / 2, y: (out.y0 + out.y1) / 2 };
  AT["a result set"] = { x: out.x0 + 1, y: out.y1 - 0.6 };
  AT["a result"] = { x: middle.x, y: middle.y - 0.4 };
  d = {
    ...d,
    molecules3d: [...d.molecules3d!, { ...water(middle), id: 3 } as Molecule3D],
    sets: d.sets!.map((s) => (s.id === out.id ? { ...s, members: [{ molecule: 3 }] } : s)),
    steps: d.steps!.map((s) => ({ ...s, ran: { at: 1, ok: true, said: "3 conformers", input: "k", options: {}, jobs: ["job-1"] } })) as WorkspaceDocument["steps"],
  };
  AT["the empty page"] = { x: 40, y: -32 };
  return d;
}

const doc = createWorkspaceDocument();
doc.reset(given());
const store = storeOf(doc);

/** What was given, without what is a visitor's own: a molecule's measurements and its other look, whether and where a text or a PDF is read in the column, and the counter of ids. */
const unread = (t: object) => ({ ...t, reading: undefined });
const substance = (d: WorkspaceDocument) =>
  Object.fromEntries(
    Object.entries({ ...d, molecules3d: d.molecules3d?.map((m) => ({ ...m, measures: undefined, look: undefined })), pdfs: d.pdfs?.map(unread), texts: d.texts?.map(unread) })
      .filter(([k]) => k !== "nextId")
      .map(([k, v]) => [k, JSON.stringify(v)]),
  );
let first = substance(doc.getState());
let [asked, was, bare]: [unknown, string[], string] = [null, [], ""];

/** The keys heard on the page: which of them it took for its own (`preventDefault`) is asked once all of it has heard them. */
const heard = new Map<string, KeyboardEvent>();
const named = (e: KeyboardEvent) => `${e.metaKey || e.ctrlKey ? "Mod+" : ""}${e.altKey ? "Alt+" : ""}${e.shiftKey ? "Shift+" : ""}${e.code}`;
const taken = new Set<string>();
const keysTaken = () => {
  for (const [name, e] of heard) if (e.defaultPrevented) taken.add(name);
  heard.clear();
  return [...taken];
};
window.addEventListener("keydown", (e) => (keysTaken(), heard.set(named(e), e)), true);

function drawing() {
  for (const canvas of document.querySelectorAll("canvas")) {
    const root = _roots.get(canvas);
    if (root) return { canvas, camera: root.store.getState().camera };
  }
  return null;
}

const door = {
  kinds: () => (drawing() ? Object.keys(AT).filter((k) => k !== CHIP) : null),
  /** Where a kind of thing lies in the window. */
  at(kind: string) {
    const { canvas, camera } = drawing()!;
    camera.updateMatrixWorld();
    const v = new Vector3(AT[kind].x, AT[kind].y, 0).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  },
  /** The names of what of the document given is no longer as it was. */
  changed() {
    const now = substance(doc.getState());
    return [...new Set([...Object.keys(first), ...Object.keys(now)])].filter((k) => now[k] !== first[k]);
  },
  /** How it stands, at one asking: what is changed, the notices, whether more is written on the page than at first, and whether anything is selected. */
  now() {
    if (doc.getState() !== asked) [asked, was] = [doc.getState(), door.changed()];
    return { changed: was, notices: door.notices(), more: (document.body.textContent ?? "") !== bare, selected: door.selected().length };
  },
  /** What is written on the page now is what is always there. */
  bare: () => void (bare = document.body.textContent ?? ""),
  /** What a reader learns of what was given by itself, as the page opens, is of what was given. */
  settled: () => void (first = substance(doc.getState())),
  /** The words seen on the page: what is new among them is a menu, a card or a notice. (What has faded out, as a talk's layer once it has ended, is not seen.) */
  words: () =>
    [...document.body.querySelectorAll("*")]
      .filter((el) => !el.children.length && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .map((el) => el.textContent?.trim() ?? "")
      .filter(Boolean),
  notices: () => useNotices.getState().notices.map((n) => `${n.title}: ${n.text}`),
  menu: () =>
    [...document.querySelectorAll('[role="menu"] [role^="menuitem"], [role="menu"] button')].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "", x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }),
  /** Where the words `said` are written on the page, the first of them seen; null where they are not. */
  written(said: string) {
    const el = [...document.body.querySelectorAll("*")].find((e) => !e.children.length && e.textContent?.trim() === said && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    const r = el?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  },
  read: () => void store.getState().readText(store.getState().texts[0].id),
  frames: () => ({ ...store.getState().frames3d }),
  /** What is selected, by the store's own sets: how many of each. */
  selected() {
    const s = store.getState() as unknown as Record<string, unknown>;
    const held = Object.entries(s).filter(([k, v]) => k.startsWith("sel") && v instanceof Set && v.size).map(([k, v]) => `${k} ${(v as Set<unknown>).size}`);
    const { sel: { atoms, bonds }, chosen3d, selFlow } = store.getState();
    const flow = Object.entries(selFlow ?? {}).filter(([, v]) => v instanceof Set && v.size).map(([k, v]) => `${k} ${(v as Set<unknown>).size}`);
    return [...(chosen3d ? ["atoms in 3D"] : []), ...flow, ...(atoms.size ? [`atoms ${atoms.size}`] : []), ...(bonds.size ? [`bonds ${bonds.size}`] : []), ...held];
  },
  /** Nothing selected, open or measured, and the whole page in view: how each kind is begun with. */
  fresh() {
    const s = store.getState();
    s.endPresenting();
    for (const n of useNotices.getState().notices) useNotices.getState().dismiss(n.id);
    s.clearSel();
    s.setColumnFilled(false);
    s.closeTexts();
    s.requestFit();
  },
  view: () => drawing()!.camera.position.toArray(),
  taken: keysTaken,
  /** A paste or a drop given as the browser gives them, of `text` or of a file that holds it. */
  give(how: "paste" | "drop", text: string, file?: string) {
    const data = new DataTransfer();
    if (file) data.items.add(new File([text], file));
    else data.setData("text/plain", text);
    const { canvas } = drawing()!;
    const more = { bubbles: true, cancelable: true, clientX: 300, clientY: 300 };
    if (how === "paste") canvas.dispatchEvent(new ClipboardEvent("paste", { ...more, clipboardData: data }));
    else for (const type of ["dragenter", "dragover", "drop"]) canvas.dispatchEvent(new DragEvent(type, { ...more, dataTransfer: data }));
  },
};
export type LookedDoor = typeof door;
Object.assign(window, { looked: door });

const root = document.getElementById("root")!;
root.style.cssText = "position:fixed;inset:0";
createRoot(root).render(<Workspace tabId="looked" document={doc} use="looked at" />);
