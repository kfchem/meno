/**
 * The one table of commands (docs/CONVERSATIONS.md, *One table of commands*), swept: every command, the scripted model driving it
 * through a turn as a model's reply would - no real service, nothing sent anywhere. For each: what it takes named in what it does; a
 * name outside the frame answered as what is not there, the page as it was; without its right not offered, and refused; a change in
 * the turn's one change set, Discard giving the page back exactly, Keep then undo too; no atom or bond it did not name moved or
 * renamed; and the page after it the page after the person's own call. Then known answers for what `set` gained here.
 */
import "../parts/all";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const invoked = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@tauri-apps/api/core", async (actual) => ({ ...(await actual<object>()), invoke: invoked }));
// (each structure a PDF's figure was read as, by the PDF, its page and its key: as the column keeps them once read)
const figureReads = vi.hoisted(() => new Map<string, { read: { model: import("../store/types").Model }; box: [number, number, number, number] }>());
vi.mock("../utils/pdfStructures", async (actual) => {
  const real = await actual<typeof import("../utils/pdfStructures")>();
  const mine = (sha: string, page: number) => [...figureReads].filter(([k]) => k.startsWith(`${sha}:${page}:`)).map(([k, s]) => ({ ...s, key: k.split(":").slice(2).join(":") }));
  return {
    ...real,
    pickedStructure: (sha: string, at: { page: number; key: string }) => figureReads.get(`${sha}:${at.page}:${at.key}`) ?? null,
    structuresKept: (sha: string, page: number) => mine(sha, page),
  };
});
// (the faces an SVG carries the letters of: none here - nothing fetched, so that a read is seen to send nothing anywhere)
vi.mock("../../../fonts/embeddableFaces", async (actual) => ({ ...(await actual<object>()), embeddableFacesReady: async () => {} }));

import { askingStep, BUTANOLS } from "./testAsking";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { addMolecules3d, createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState, Model } from "../store/types";
import { planArrow, planPlus, planStep, planStructure, planText } from "./change";
import { planWords } from "./marks";
import { planProcedure } from "./procedure";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { BUNDLED_CUTS, BUNDLED_TYPEFACES } from "../../../fonts/typefaces";
import { planRewrite } from "./rewrite";
import { cleanUp } from "../chem/cleanUp";
import { CLEAN_UP_ROWS } from "../../../../lib/chem/cleanUpOptions";
import { setConnectionMaker } from "./connections";
import { setPrograms } from "./programs";
import { plan3d } from "./made3d";
import { planFigure } from "./figure";
import { planCompounds } from "./compounds";
import { labelsRead } from "../utils/compoundIndex";
import { FIGURE_PICTURE, FIGURE_PICTURE_OUT, figurePictures, testPrograms } from "../../../../testing/conversationPrograms";
import { pageBoxes } from "../utils/freePlace";
import { styleOf } from "../../../../lib/chem/style";
import { scriptedModel } from "./scripted";
import { callTool, NO_SUCH } from "./tools";
import { inScope } from "./scope";
import { search } from "./search";
import { callLine, callSaid, exchangeRows, refusalSaid } from "./said";
import { TABLE, entryArguments, entryNameOf, pageMoved, toolsFor, changeTool, type Args } from "./table";
import { runTurn, scopeOf, TOLD } from "./turn";
import { lookAt } from "./look";
import { writtenAs } from "./written";
import { groupTyped } from "../utils/quickAddSmiles";
import { fieldReadings } from "../quickAddSmiles";
import type { FieldAim } from "../utils/fieldAim";
import type { Said, ToolCall } from "./types";
import { measured } from "../../../../testing/timeouts";

const c = L * Math.cos(Math.PI / 6);

/** Ethanol (atoms 1-3, bonds 4-5), pyridine (atoms 11-16, its N atom 11, bonds 17-22) in the frame; ethanol again (31-35) outside. */
function drawing(): Model {
  const ring = [0, 1, 2, 3, 4, 5].map((k) => ({ id: 11 + k, el: k === 0 ? "N" : "C", x: 8 + L * Math.cos((k * Math.PI) / 3), y: 24 + L * Math.sin((k * Math.PI) / 3), r: 0.3 }));
  return {
    atoms: [
      { id: 1, el: "C", x: 2, y: 6, r: 0.3 },
      { id: 2, el: "C", x: 2 + c, y: 6 + L / 2, r: 0.3 },
      { id: 3, el: "O", x: 2 + 2 * c, y: 6, r: 0.3 },
      ...ring,
      { id: 31, el: "C", x: 200, y: 6, r: 0.3 },
      { id: 32, el: "C", x: 200 + c, y: 6 + L / 2, r: 0.3 },
      { id: 33, el: "O", x: 200 + 2 * c, y: 6, r: 0.3 },
    ],
    bonds: [
      { id: 4, a: 1, b: 2, order: 1 },
      { id: 5, a: 2, b: 3, order: 1 },
      ...ring.map((a, i) => ({ id: 17 + i, a: a.id, b: ring[(i + 1) % 6].id, order: (i % 2 === 0 ? 2 : 1) as 1 | 2 })),
      { id: 34, a: 31, b: 32, order: 1 },
      { id: 35, a: 32, b: 33, order: 1 },
    ],
  };
}

const FRAME = { x0: -5, y0: -5, x1: 70, y1: 45 };

/**
 * A page holding the drawing, a set and a step in the frame and a set and a step outside, and a conversation over the frame that may
 * read and propose - `marked`, with a reaction arrow from the ethanol, words over it, an arrow between atoms from its O to pyridine's N
 * and an electron arrow from its C-O to its O, each drawn by the person.
 */
function page(rights = { read: true, propose: true }, marked = false, figured = false) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: drawing(), nextId: 100, ...(figured ? figurePictures() : {}) });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  store.getState().updateConversation(id, { frame: FRAME, rights });
  const s = store.getState();
  const ids = { setIn: s.addSet({ x0: 40, y0: 30, x1: 50, y1: 40 }), setOut: s.addSet({ x0: 300, y0: 20, x1: 310, y1: 30 }), stepIn: s.addStep("energy-window", "meno", 25, 36), stepOut: s.addStep("energy-window", "meno", 400, 10) };
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const scope = () => scopeOf(conversation());
  const tools = () => conversation().said.filter((x): x is Extract<Said, { by: "tool" }> => x.by === "tool");
  const marks = { arrow: 0, words: 0, link: 0, push: 0 };
  if (marked) {
    marks.arrow = s.addArrow(9, 6 + L / 4, 0, 4);
    marks.words = s.addCaption("NaH, THF", 9, 7.4, marks.arrow);
    marks.link = s.addLink({ atom: 3 }, { atom: 11 });
    marks.push = s.addPush({ bond: 5 }, { atom: 3 }, false);
  }
  return { doc, store, id, ids, marks, conversation, scope, tools };
}
type Page = ReturnType<typeof page>;

/**
 * The page as a person sees it: all of it but what was said in its conversations, and the counters of ids - kept past a Discard or
 * an undo, so that no name is ever used again (idsNotReused.test.ts).
 */
const pageOf = (d: WorkspaceDocument) => Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)));

/** Every atom and bond of `before` where it was, by the same id; a bond's ends the same - but those of the atoms a command names (`except`). */
function keptInPlace(before: Model, after: Model, except: readonly number[] = []) {
  const atoms = new Map(after.atoms.map((a) => [a.id, a]));
  for (const a of before.atoms) if (!except.includes(a.id)) expect([a.id, atoms.get(a.id)?.x, atoms.get(a.id)?.y]).toEqual([a.id, a.x, a.y]);
  const bonds = new Map(after.bonds.map((b) => [b.id, b]));
  for (const b of before.bonds) if (!except.includes(b.a) && !except.includes(b.b)) expect([b.id, bonds.get(b.id)?.a, bonds.get(b.id)?.b]).toEqual([b.id, b.a, b.b]);
}

/**
 * One call of a command, as a case of the sweep: its arguments; the same naming a thing outside the frame; the person's own call to
 * the same end; the atoms it deletes, moves or turns - by name.
 */
type Case = {
  entry: string;
  args: (p: Page) => Args;
  outside?: (p: Page) => Args;
  person?: (s: EditorState, p: Page) => void | Promise<void>;
  touches?: readonly number[];
  /** Made on the page with its marks (`page`'s `marked`). */
  marked?: true;
  /** Its answer to a name outside the frame gives the name back, as a command naming two or more things does. */
  named?: true;
  /** Made on a page with a picture in the frame and one outside (conversation/testPrograms `figurePictures`). */
  figured?: true;
  /** What the person did on the page first: a wire drawn, a procedure saved. */
  setup?: (p: Page) => void;
};

/** A case's page: with its marks where it is made on them, and what the person did on it first. */
const pageFor = (k: Case, rights?: { read: boolean; propose: boolean }) => {
  const p = page(rights, !!k.marked, !!k.figured);
  k.setup?.(p);
  return p;
};

/** The person's wires, each from a set to a step: one in the frame, one outside it. */
const wired = (p: Page) => {
  const s = p.store.getState();
  s.connect({ set: p.ids.setIn }, p.ids.stepIn);
  s.connect({ set: p.ids.setOut }, p.ids.stepOut);
};
/** The person's p orbitals on no atom, one in the frame and one outside it. */
const orbitals = (p: Page) => {
  const s = p.store.getState();
  s.putOrbital("p", { at: { x: 20, y: 14 } });
  s.putOrbital("p", { at: { x: 300, y: 60 } });
};
const orbitalAt = (p: Page, k: 0 | 1) => p.doc.getState().relations!.filter((r) => r.kind === "orbital")[k];
const wireFrom = (p: Page, set: number) => `wire:${p.doc.getState().wires!.find((w) => w.from.set === set)!.id}`;

/** A procedure the person saved: an empty set into Meno's filter, its conditions theirs, its match set to any. */
const SCREEN = {
  sets: [{ id: 1, x0: 0, y0: -4, x1: 4, y1: 0 }],
  steps: [{ id: 2, kind: "filter", x: 6, y: 0, by: "meno", options: { conditions: "energy < 5", match: "any" } }],
  wires: [{ id: 3, from: { set: 1 }, to: { step: 2, port: "in" } }],
};
const saved = () => useAppSettings.setState({ procedures: [{ id: "p-screen", name: "Screen", saved: 0, flow: SCREEN }] });

/** What lies on a page, as the page measures it: what a conversation's 3D structure and figure read keep clear of, as the person's do. */
const boxesOf = (s: EditorState) => () => pageBoxes(s, styleOf(s.docStyle));

const PYRIDINE = [11, 12, 13, 14, 15, 16];

/** A PDF in the frame and one outside it, made up, each with its one figure read: compound 1, ethanol. */
const PDF_IN = "d".repeat(64);
const PDF_OUT = "f".repeat(64);
function pdfs(p: Page) {
  const s = p.store.getState();
  s.addPdfs([{ name: "in.pdf", sha256: PDF_IN, pages: [[595, 842]] }], { x: 25, y: 10 });
  s.addPdfs([{ name: "out.pdf", sha256: PDF_OUT, pages: [[595, 842]] }], { x: 300, y: 100 });
  for (const sha of [PDF_IN, PDF_OUT]) {
    figureReads.set(`${sha}:0:0:0`, { read: { model: { atoms: drawing().atoms.slice(0, 3), bonds: drawing().bonds.slice(0, 2) } }, box: [120, 120, 200, 180] });
    labelsRead(sha, 0, [100, 100, 300, 250], [{ label: "1", key: "0:0", box: [150, 200, 160, 210] }]);
  }
}
const pdfOf = (p: Page, sha: string) => `pdf:${p.doc.getState().pdfs!.find((x) => x.sha256 === sha)!.id}`;

const put = (what: string, more: Args = {}) => ({ what, ...more });
const set = (more: Args) => ({ command: "set", ...more });

/** Molecules in 3D put down by the person: four carbons of its own (molecule:1) and their conformers, three frames (molecule:2), in the frame; the four again outside (molecule:3). */
const molecules = (p: Page) => {
  const atoms = (d: number) => [C3(0, 0, 0), C3(d, 0, 0), C3(d, d, 0), C3(d, d, d)];
  const bonds = [0, 1, 2].map((k) => ({ a1: k, a2: k + 1, order: 1 }));
  const flat = (d: number) => atoms(d).flatMap((a) => [a.x, a.y, a.z]);
  p.doc.edit("add", (d) =>
    addMolecules3d(d, [
      { atoms: atoms(1.5), bonds, at: { x: 30, y: 10 } },
      { atoms: atoms(1.5), bonds, at: { x: 30, y: 20 }, conformerSet: true, frames: [flat(1.6), flat(1.7)] },
      { atoms: atoms(1.5), bonds, at: { x: 200, y: 40 } },
    ]),
  );
};
const C3 = (x: number, y: number, z: number) => ({ el: "C", x, y, z });
/** A quarter turn about the page's upright. */
const QUARTER: [number, number, number, number] = [0, Math.SQRT1_2, 0, Math.SQRT1_2];
const planned = <P,>(r: { ok: true; plan: P } | { ok: false; why: string }): P => {
  if (!r.ok) throw new Error(r.why);
  return r.plan;
};

const CASES: readonly Case[] = [
  { entry: "list", args: () => ({}) },
  { entry: "read", args: () => ({ id: "structure:1" }), outside: () => ({ id: "structure:31" }) },
  // (in a form: a file's text, as Export writes it)
  { entry: "read", args: () => ({ id: "structure:12", as: "molfile" }), outside: () => ({ id: "structure:32", as: "molfile" }) },
  { entry: "read", args: () => ({ id: "structure:1", as: "svg" }), outside: () => ({ id: "structure:31", as: "sdf" }) },
  { entry: "search", args: () => ({ smiles: "CCO", how: "same" }) },
  { entry: "look", args: () => ({ names: true }) },
  // (one thing alone)
  { entry: "look", args: () => ({ id: "structure:11", names: true }), outside: () => ({ id: "structure:33" }) },
  { entry: "ask", args: () => ({ id: "structure:1", question: "Which carbon?" }), outside: () => ({ id: "structure:31", question: "Which carbon?" }) },
  { entry: "put structure", args: () => put("structure", { smiles: "CC(=O)O" }), person: async (s, p) => s.pasteModel(planned(await planStructure(p.doc.getState(), p.scope(), "CC(=O)O"))) },
  {
    entry: "put arrow",
    args: () => put("arrow"),
    person: (s, p) => {
      const a = planned(planArrow(p.doc.getState(), p.scope()));
      s.addArrow(a.x, a.y, 0, a.length);
    },
  },
  {
    entry: "put plus",
    args: () => put("plus"),
    person: (s, p) => {
      const a = planned(planPlus(p.doc.getState(), p.scope()));
      s.addPlus(a.x, a.y);
    },
  },
  {
    entry: "put text",
    args: () => put("text", { name: "Notes", text: "Ethanol, then acetaldehyde" }),
    person: (s, p) => s.addTexts([{ name: "Notes", text: "Ethanol, then acetaldehyde" }], planned(planText(p.doc.getState(), p.scope(), {})).at),
  },
  {
    entry: "put step",
    args: () => put("step", { kind: "Energy window", by: "meno" }),
    person: (s, p) => {
      const at = planned(planStep(p.doc.getState(), p.scope(), { kind: "Energy window", by: "meno" })).at;
      s.addStep("energy-window", "meno", at.x, at.y);
    },
  },
  {
    entry: "put wire",
    args: (p) => put("wire", { from: `set:${p.ids.setIn}`, to: `step:${p.ids.stepIn}` }),
    outside: (p) => put("wire", { from: `set:${p.ids.setOut}`, to: `step:${p.ids.stepIn}` }),
    person: (s, p) => void s.connect({ set: p.ids.setIn }, p.ids.stepIn),
  },
  {
    entry: "put procedure",
    setup: saved,
    args: () => put("procedure", { name: "Screen" }),
    // (Quick Add's, put down where the conversation's goes: its parts as they go down, the person's conditions not among them)
    person: (s, p) => {
      const plan = planned(planProcedure(p.doc.getState(), p.scope(), { name: "Screen" }));
      s.placeProcedure(plan.parts, plan.at.x, plan.at.y);
    },
  },
  {
    entry: "put arrow between atoms",
    args: () => put("arrow between atoms", { from: "atom:3", to: "atom:11" }),
    outside: () => put("arrow between atoms", { from: "atom:3", to: "atom:33" }),
    named: true,
    person: (s) => void s.addLink({ atom: 3 }, { atom: 11 }),
  },
  {
    entry: "put electron arrow",
    args: () => put("electron arrow", { from: "bond:5", to: "atom:3", head: "fishhook" }),
    outside: () => put("electron arrow", { from: "bond:35", to: "atom:33" }),
    named: true,
    person: (s) => void s.addPush({ bond: 5 }, { atom: 3 }, true),
  },
  {
    entry: "put orbital",
    args: () => put("orbital", { orbital: "p", on: "atom:3" }),
    outside: () => put("orbital", { orbital: "p", on: "atom:33" }),
    named: true,
    person: (s) => void s.putOrbital("p", { on: { atom: 3 } }),
  },
  { entry: "put orbital", args: () => put("orbital", { orbital: "pi", at: { x: 20, y: 14 }, swapped: true }), person: (s) => void s.putOrbital("pi", { at: { x: 20, y: 14 }, swapped: true }) },
  {
    entry: "put words",
    args: () => put("words", { text: "attack", at: { x: 12, y: 8 } }),
    outside: () => put("words", { text: "crude", of: "structure:31" }),
    named: true,
    person: (s, p) => {
      const w = planned(planWords(p.doc.getState(), p.scope(), { text: "attack", at: { x: 12, y: 8 } }));
      s.addCaption("attack", w.x, w.y);
    },
  },
  {
    entry: "put 3D structure",
    args: () => put("3D structure", { of: "structure:1" }),
    outside: () => put("3D structure", { of: "structure:31" }),
    // (the person's 3D structure, made by the same programs, put down by the page's own call)
    person: async (s, p) => void s.riseMolecules3d(planned(await plan3d(p.doc.getState(), p.scope(), { of: "structure:1" }, new AbortController().signal, boxesOf(s))).made),
  },
  {
    entry: "put structure from a figure",
    figured: true,
    args: () => put("structure from a figure", { from: `picture:${FIGURE_PICTURE}` }),
    outside: () => put("structure from a figure", { from: `picture:${FIGURE_PICTURE_OUT}` }),
    // (the person's Read as structure, by the same reader, put down by the page's own call)
    person: async (s, p) => {
      const read = planned(await planFigure(p.doc.getState(), p.scope(), { from: `picture:${FIGURE_PICTURE}` }, boxesOf(s)));
      s.putRead(read.model, read.scheme);
    },
  },
  {
    entry: "put compounds as a set",
    setup: pdfs,
    args: (p) => put("compounds as a set", { of: pdfOf(p, PDF_IN), numbers: ["1"] }),
    outside: (p) => put("compounds as a set", { of: pdfOf(p, PDF_OUT), numbers: ["1"] }),
    // (the same compounds, put in a set by the page's own call)
    person: async (s, p) => {
      const plan = planned(await planCompounds(p.doc.getState(), p.scope(), { of: pdfOf(p, PDF_IN), numbers: ["1"] }, boxesOf(s)));
      s.putCompounds(plan.pdf, plan.rows, plan.at);
    },
  },
  { entry: "change set", args: () => set({ id: "bond:4", drawn: "wavy" }), outside: () => set({ id: "bond:34", drawn: "wavy" }), person: (s) => void s.setBondsKind([4], "wavy") },
  { entry: "change set", args: () => set({ id: "bond:5", order: "double" }), outside: () => set({ id: "bond:35", order: "double" }), person: (s) => void s.setBondsKind([5], "double") },
  { entry: "change set", args: () => set({ id: "atom:3", label: "NH2" }), outside: () => set({ id: "atom:33", label: "NH2" }), person: (s) => void s.writeLabel([3], "NH2") },
  { entry: "change set", args: () => set({ id: "atom:11", charge: 1 }), outside: () => set({ id: "atom:33", charge: -1 }), person: (s) => s.stepCharges([11], 1) },
  { entry: "change set", args: () => set({ id: "atom:1", radical: true }), outside: () => set({ id: "atom:31", radical: true }), person: (s) => s.setRadicals([1], true) },
  {
    entry: "change set",
    args: (p) => set({ id: `step:${p.ids.stepIn}`, options: { window: 7 } }),
    outside: (p) => set({ id: `step:${p.ids.stepOut}`, options: { window: 7 } }),
    person: (s, p) => s.updateStep(p.ids.stepIn, { options: { ...p.doc.getState().steps!.find((x) => x.id === p.ids.stepIn)!.options, window: 7 } }),
  },
  // (a mark's: as its colour card, its menu or its words' typing makes it)
  { entry: "change set", args: () => set({ id: "atom:11", colour: "#1f5fbf" }), outside: () => set({ id: "atom:33", colour: "#1f5fbf" }), person: (s) => s.colourTogether({ atoms: [11] }, "#1f5fbf") },
  {
    entry: "change set",
    args: () => set({ id: "structure:11", highlight: "#ffe082" }),
    outside: () => set({ id: "structure:31", highlight: "#ffe082" }),
    person: (s) => s.colourParts({ atoms: PYRIDINE, bonds: [17, 18, 19, 20, 21, 22] }, "highlight", "#ffe082"),
  },
  // (a label bold: as its menu's Label weight makes it)
  { entry: "change set", args: () => set({ id: "atom:3", bold: true }), outside: () => set({ id: "atom:33", bold: true }), person: (s) => s.setLabelWeight([3], "bold") },
  // (a molecule in 3D's: as the selection's handle turns it, its frames chip shows another, and Measure and Set distance... measure it)
  {
    entry: "change set",
    setup: molecules,
    args: () => set({ id: "molecule:1", turn: { y: 90 } }),
    outside: () => set({ id: "molecule:3", turn: { y: 90 } }),
    person: (s) => {
      s.setTurn3d(1, QUARTER);
      s.keepTurns3d({ 1: undefined }, { 1: QUARTER });
    },
  },
  {
    entry: "change set",
    setup: molecules,
    args: () => set({ id: "molecule:2", show: 3 }),
    outside: () => set({ id: "molecule:3", show: 1 }),
    person: (s) => s.setFrame3d(2, 2),
  },
  {
    entry: "change set",
    setup: molecules,
    args: () => set({ id: "molecule:1", measure: [1, 2, 3] }),
    outside: () => set({ id: "molecule:3", measure: [1, 2, 3] }),
    person: (s) => {
      for (const a of [0, 1, 2]) s.chooseAtom3d(1, a);
      s.measureChosen3d();
    },
  },
  {
    entry: "change set",
    setup: molecules,
    args: () => set({ id: "molecule:1", measure: [1, 2], value: 1.54 }),
    outside: () => set({ id: "molecule:3", measure: [1, 2], value: 1.54 }),
    person: (s, p) => {
      for (const a of [0, 1]) s.chooseAtom3d(1, a);
      s.setChosen3d();
      p.store.getState().setMeasure3d(1, p.store.getState().measureEdit3d!.measure, 1.54);
    },
  },
  { entry: "change set", marked: true, args: (p) => set({ id: `arrow:${p.marks.arrow}`, kind: "equilibrium" }), person: (s, p) => s.setArrowForm([p.marks.arrow], { kind: "equilibrium" }) },
  { entry: "change set", marked: true, args: (p) => set({ id: `arrow:${p.marks.arrow}`, line: "thick" }), person: (s, p) => s.setArrowForm([p.marks.arrow], { weight: "thick" }) },
  { entry: "change set", marked: true, args: (p) => set({ id: `relation:${p.marks.link}`, heads: "at the second end" }), person: (s, p) => s.updateLink(p.marks.link, { heads: [false, true] }) },
  { entry: "change set", marked: true, args: (p) => set({ id: `relation:${p.marks.link}`, dash: true }), person: (s, p) => s.updateLink(p.marks.link, { dash: true }) },
  { entry: "change set", marked: true, args: (p) => set({ id: `relation:${p.marks.push}`, head: "fishhook" }), person: (s, p) => s.updatePush(p.marks.push, { half: true }) },
  { entry: "change set", marked: true, args: (p) => set({ id: `caption:${p.marks.words}`, text: "LDA, THF" }), person: (s, p) => s.updateCaption(p.marks.words, { text: "LDA, THF" }) },
  {
    entry: "change delete",
    args: () => ({ command: "delete", ids: ["atom:3"] }),
    outside: () => ({ command: "delete", ids: ["atom:33"] }),
    // (the Delete key, the O alone selected)
    person: (s) => {
      s.setSel({ atoms: new Set([3]), bonds: new Set() });
      s.deleteSelection();
    },
    touches: [3],
  },
  // (a workflow's, as each one's own menu deletes it)
  {
    entry: "change delete",
    args: (p) => ({ command: "delete", ids: [`step:${p.ids.stepIn}`] }),
    outside: (p) => ({ command: "delete", ids: [`step:${p.ids.stepOut}`] }),
    person: (s, p) => s.removeStep(p.ids.stepIn),
  },
  {
    entry: "change delete",
    args: (p) => ({ command: "delete", ids: [`set:${p.ids.setIn}`] }),
    outside: (p) => ({ command: "delete", ids: [`set:${p.ids.setOut}`] }),
    person: (s, p) => s.removeSet(p.ids.setIn),
  },
  {
    entry: "change delete",
    setup: wired,
    args: (p) => ({ command: "delete", ids: [wireFrom(p, p.ids.setIn)] }),
    outside: (p) => ({ command: "delete", ids: [wireFrom(p, p.ids.setOut)] }),
    person: (s, p) => s.removeWire(Number(wireFrom(p, p.ids.setIn).slice(5))),
  },
  // (an orbital on no atom: by its menu; and dragged)
  {
    entry: "change delete",
    setup: orbitals,
    args: (p) => ({ command: "delete", ids: [`relation:${orbitalAt(p, 0).id}`] }),
    outside: (p) => ({ command: "delete", ids: [`relation:${orbitalAt(p, 1).id}`] }),
    person: (s, p) => s.removePush(orbitalAt(p, 0).id),
  },
  {
    entry: "change move",
    setup: orbitals,
    args: (p) => ({ command: "move", ids: [`relation:${orbitalAt(p, 0).id}`], by: { x: 4, y: -2 } }),
    outside: (p) => ({ command: "move", ids: [`relation:${orbitalAt(p, 1).id}`], by: { x: 4, y: -2 } }),
    person: (s, p) => s.moveAtoms([], "drag", { orbitals: [{ id: orbitalAt(p, 0).id, x: 24, y: 12 }] }),
  },
  {
    entry: "change move",
    args: () => ({ command: "move", ids: ["structure:11"], by: { x: 4, y: -2 } }),
    outside: () => ({ command: "move", ids: ["structure:31"], by: { x: 4, y: -2 } }),
    // (dragged, and let go)
    person: (s, p) => {
      const at = p.doc.getState().model.atoms.filter((a) => PYRIDINE.includes(a.id));
      s.moveAtoms(at.map((a) => ({ id: a.id, x: a.x + 4, y: a.y - 2 })), "drag");
      s.settleMove("drag", new Set(PYRIDINE));
    },
    touches: PYRIDINE,
  },
  // (a step's card and a set's tab, dragged and let go: the frames settled as the release settles them)
  {
    entry: "change move",
    setup: wired,
    args: (p) => ({ command: "move", ids: [`step:${p.ids.stepIn}`], by: { x: 4, y: -2 } }),
    outside: (p) => ({ command: "move", ids: [`step:${p.ids.stepOut}`], by: { x: 4, y: -2 } }),
    person: (s, p) => {
      const down = p.doc.getState();
      const t = down.steps!.find((x) => x.id === p.ids.stepIn)!;
      s.moveStep(t.id, t.x + 4, t.y - 2, "drag");
      s.settleFrames(down);
    },
  },
  {
    entry: "change move",
    args: (p) => ({ command: "move", ids: [`set:${p.ids.setIn}`], by: { x: -4, y: -2 } }),
    outside: (p) => ({ command: "move", ids: [`set:${p.ids.setOut}`], by: { x: -4, y: -2 } }),
    person: (s, p) => {
      const down = p.doc.getState();
      s.moveSet(p.ids.setIn, -4, -2, "drag");
      s.settleFrames(down);
    },
  },
  {
    entry: "change turn",
    args: () => ({ command: "turn", id: "structure:11", over: "left to right" }),
    outside: () => ({ command: "turn", id: "structure:31", over: "left to right" }),
    // (the menu's Turn over, the structure selected)
    person: (s) => {
      s.setSel({ atoms: new Set(PYRIDINE), bonds: new Set([17, 18, 19, 20, 21, 22]) });
      s.turnSelectionOver("vertical");
    },
    touches: PYRIDINE,
  },
  {
    entry: "change layer",
    marked: true,
    // (the words' menu's Send to back)
    args: (p) => ({ command: "layer", ids: [`caption:${p.marks.words}`], to: "back" }),
    outside: () => ({ command: "layer", ids: ["structure:31"], to: "back" }),
    named: true,
    person: (s, p) => s.orderThings({ captions: [p.marks.words] }, false),
  },
  {
    entry: "change rewrite",
    args: () => ({ command: "rewrite", id: "structure:1", smiles: "[CH3:1][CH2:2][O:3]C(C)=O" }),
    outside: () => ({ command: "rewrite", id: "structure:31", smiles: "[CH3:31][CH2:32][O:33]C(C)=O" }),
    // (no gesture makes it: the page's own call the rewrite plans, made by the person's hand)
    person: (s, p) => void s.rewriteStructure(planned(planRewrite(p.doc.getState(), p.scope(), { command: "rewrite", id: "structure:1", smiles: "[CH3:1][CH2:2][O:3]C(C)=O" })).edit),
  },
  {
    entry: "change clean_up",
    // (the ethanol's O put off its place first, so that Clean-up has something to do)
    setup: (p) => p.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 3 ? { ...a, x: a.x + 0.6, y: a.y + 0.8 } : a)) } })),
    args: () => ({ command: "clean_up", ids: ["structure:1"] }),
    outside: () => ({ command: "clean_up", ids: ["structure:31"] }),
    // (the Clean-up key, the pointer over the ethanol)
    person: (_s, p) => cleanUp(p.store, 1),
    touches: [1, 2, 3],
  },
  {
    entry: "change number",
    marked: true,
    args: (p) => ({ command: "number", id: `arrow:${p.marks.arrow}` }),
    outside: () => ({ command: "number", id: "arrow:99" }),
    named: true,
    // (the arrow's menu's Number compounds)
    person: (s, p) => s.numberCompounds([p.marks.arrow], 1),
  },
  {
    entry: "change grow",
    args: () => ({ command: "grow", id: "atom:3", group: "Ph" }),
    outside: () => ({ command: "grow", id: "atom:33", group: "Ph" }),
    // (Space twice with the O selected, Ph typed in the field, Enter: the field's own call)
    person: (_, p) => typedInField(p, { atom: 3 }, "Ph"),
  },
  {
    entry: "change answer",
    // (the person's step that asks about the ethanol, handed to the conversation)
    setup: (p) => {
      const { step } = askingStep(p.doc, () => p.store.getState(), { x0: 0, y0: 0, x1: 8, y1: 8 }, 25, 30);
      p.store.getState().handQuestions(step, p.id);
    },
    args: (p) => {
      const step = p.doc.getState().steps!.find((x) => x.handed)!;
      return { command: "answer", id: `step:${step.id}`, answers: [{ question: step.ran!.asked![0].key, choice: BUTANOLS[0], why: "As its name says" }] };
    },
    outside: (p) => ({ command: "answer", id: `step:${p.ids.stepOut}`, answers: [{ question: "1-2", choice: "every" }] }),
  },
];

/** Space pressed twice aimed at `aim`, `text` typed in Quick Add's field, Enter: what the person's field draws (utils/quickAddSmiles `groupTyped`). */
function typedInField(p: Page, aim: FieldAim, text: string) {
  p.store.getState().setQuickAdd({ at: { x: 0, y: 0 }, x: 100, y: 100, within: { width: 800, height: 600 }, typed: true, aim });
  const typed = groupTyped(p.store, p.store.getState().quickAdd!);
  typed.draw(fieldReadings(text, true, typed).group!);
}

const toolOf = (entry: string) => entry.split(" ")[0];

/** A turn through the page's own path, as the person sends one: one reply calling the command, then words. */
async function sent(p: Page, entry: string, args: Args) {
  setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: toolOf(entry), args }] }, { text: "Done." }]));
  await p.store.getState().sendToConversation(p.id, "Go.");
}

/** What the page draws a picture as, here: a PNG's head alone, 1 by 1 pixels - nothing drawn on a page, nothing sent. */
const PNG_HEAD = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1]);

/**
 * A turn of a reading command: the person's pick answered by atom 2, a look by Export's own picture drawn as a PNG's head alone, a
 * read in a form by Export's own writers - nothing drawn on a page, nothing sent.
 */
async function readTurn(p: Page, entry: string, args: Args) {
  const model = scriptedModel([{ text: "", calls: [{ tool: toolOf(entry), args }] }, { text: "Done." }], "scripted-test-model", true);
  await runTurn({
    doc: p.doc,
    calls: { ...p.store.getState(), askPerson: async () => 2 },
    id: p.id,
    words: "Go.",
    connection: model,
    turn: "t",
    look: (scope, asked) => lookAt(p.store.getState(), scope, asked, async () => ({ png: PNG_HEAD })),
    write: (scope, id, as) => writtenAs(p.store.getState(), scope, id, as),
  });
  return model;
}

beforeEach(() => {
  invoked.mockClear();
  vi.stubGlobal("fetch", vi.fn());
  // (the programs a 3D structure is made and a figure read by: a test's, answering at once - nothing started, nothing read)
  setPrograms(testPrograms());
});
afterEach(() => {
  setConnectionMaker(() => null);
  setPrograms(null);
  vi.unstubAllGlobals();
  useAppSettings.setState({ procedures: [] });
});

/** Meno's own typeface files, which the letters of a look's picture are drawn from. */
const OWN_FILES = new Set([...Object.values(BUNDLED_TYPEFACES), ...Object.values(BUNDLED_CUTS)]);
/** What was asked of anywhere but the app itself: every request, but one that does no more than read a file of Meno's own. */
const sentOut = () => vi.mocked(fetch).mock.calls.filter(([url, how]) => how !== undefined || !OWN_FILES.has(String(url)));

describe("the one table of commands, swept", () => {
  it("has a case for every command, and nothing else: seven tools, `put` by what it puts and `change` by how", () => {
    expect([...new Set(CASES.map((k) => k.entry))]).toEqual(TABLE.map(entryNameOf));
    expect([...new Set(TABLE.map((e) => e.tool))]).toEqual(["list", "read", "search", "look", "ask", "put", "change"]);
  });

  it("names every argument a command takes in what it does - and so does each tool a model is given", () => {
    for (const e of TABLE) for (const a of entryArguments(e)) expect(e.does, `${entryNameOf(e)} "${a}"`).toContain(`"${a}"`);
    for (const t of toolsFor({ rights: { read: true, propose: true } }, true)) {
      for (const a of Object.keys(t.takes.properties ?? {})) expect(t.does, `${t.name} "${a}"`).toContain(`"${a}"`);
      expect(t.takes).toMatchObject({ type: "object", additionalProperties: false });
    }
    // (`put` and `change` given as one tool each, what it puts or how it changes one of its commands')
    const given = toolsFor({ rights: { read: true, propose: true } }, true);
    expect(given.map((t) => t.name)).toEqual(["list", "read", "search", "look", "ask", "put", "change"]);
    expect(given.find((t) => t.name === "put")!.takes).toMatchObject({ required: ["what"], properties: { what: { enum: ["structure", "arrow", "plus", "text", "step", "wire", "procedure", "arrow between atoms", "electron arrow", "orbital", "words", "3D structure", "structure from a figure", "compounds as a set"] } } });
    expect(given.find((t) => t.name === "change")!.takes).toMatchObject({ required: ["command"], properties: { command: { enum: ["set", "delete", "move", "turn", "layer", "rewrite", "clean_up", "number", "grow", "answer"] } } });
    // (what Meno tells the model each go: still short, and now that its changes wait, names last, and to read first)
    expect(TOLD.split("\n")).toHaveLength(5);
    expect(TOLD).toContain("keep or discard");
  });

  it("says put's one \"from\" as each command that takes it reads it: a set for a wire, an atom or H for an arrow between atoms, an atom or bond for an electron arrow, a picture or a PDF's region for a figure", () => {
    const from = toolsFor({ rights: { read: true, propose: true } }, true).find((t) => t.name === "put")!.takes.properties!.from;
    expect(from.description).toBe(
      'A name as list and read give it. For "wire", a set: set:3; for "arrow between atoms", an atom or the H\'s written in its label: atom:3, atom:12/h; for "electron arrow", an atom or a bond: atom:3, bond:7; for "structure from a figure", a picture, picture:2, or a region of a PDF\'s page as read gives a compound\'s figure, pdf:<SHA-256>/<page>/<left>,<top>,<right>,<bottom>',
    );
    // (every command that takes it named in it, and each taking it as said - the figure's reading no longer lost behind the wire's)
    const taking = TABLE.filter((e) => e.tool === "put" && e.takes.properties?.from);
    expect(taking.map((e) => e.command)).toEqual(["wire", "arrow between atoms", "electron arrow", "structure from a figure"]);
    for (const e of taking) {
      expect(from.description, e.command).toContain(`"${e.command}"`);
      expect(e.takes.properties!.from).toEqual(from);
    }
    // (a refusal of it: the card says its first sentence, never a name)
    expect(refusalSaid(`"from" is a string - ${from.description}: {"what": "structure from a figure", "from": "picture:2"}`)).toBe('"from" is a string - A name as list and read give it');
  });

  it("says put's one \"to\" as each command that takes it reads it: a step for a wire, an atom or H for an arrow between atoms, an atom, a bond or a gap for an electron arrow", () => {
    const to = toolsFor({ rights: { read: true, propose: true } }, true).find((t) => t.name === "put")!.takes.properties!.to;
    expect(to.description).toBe(
      'A name as list and read give it. For "wire", a step: step:7; for "arrow between atoms", an atom or the H\'s written in its label: atom:11, atom:12/h; for "electron arrow", an atom, a bond, or the gap between two atoms where a bond forms: atom:7, bond:7, gap:3-9',
    );
    // (every command that takes it named in it, and each taking it as said - the electron arrow's gap no longer lost behind the wire's step)
    const taking = TABLE.filter((e) => e.tool === "put" && e.takes.properties?.to);
    expect(taking.map((e) => e.command)).toEqual(["wire", "arrow between atoms", "electron arrow"]);
    for (const e of taking) {
      expect(to.description, e.command).toContain(`"${e.command}"`);
      expect(e.takes.properties!.to).toEqual(to);
    }
    // (each reading it names, read by its command: a gap for an electron arrow's end, an H written in a label for an arrow between atoms)
    expect(to.description).toContain("gap:3-9");
    expect(to.description).toContain("atom:12/h");
    // (a refusal of it: the card says its first sentence, never a name)
    expect(refusalSaid(`"to" is a string - ${to.description}: {"what": "electron arrow", "from": "atom:3", "to": "gap:3-9"}`)).toBe('"to" is a string - A name as list and read give it');
  });

  it("says put's one \"of\" as each command that takes it reads it: a structure for words and a 3D structure, a PDF for its compounds - its names past the card's sentence", () => {
    const of = toolsFor({ rights: { read: true, propose: true } }, true).find((t) => t.name === "put")!.takes.properties!.of;
    expect(of.description).toBe('A name as list and read give it. For "words" and "3D structure", a structure or any of its atoms: structure:12, atom:4; for "compounds as a set", a PDF: pdf:2');
    // (every command that takes it named in it, and each taking it as said)
    const taking = TABLE.filter((e) => e.tool === "put" && e.takes.properties?.of);
    expect(taking.map((e) => e.command)).toEqual(["words", "3D structure", "compounds as a set"]);
    for (const e of taking) {
      expect(of.description, e.command).toContain(`"${e.command}"`);
      expect(e.takes.properties!.of).toEqual(of);
    }
    // (a refusal of it: the card says its first sentence, never a name)
    expect(refusalSaid(`"of" is a string - ${of.description}: {"what": "compounds as a set", "of": "pdf:2", "numbers": ["1"]}`)).toBe('"of" is a string - A name as list and read give it');
  });

  it("says change's one \"options\" as each command that takes it reads it: a step's for set, one Clean-up's for clean_up - its names past the card's sentence", () => {
    const change = toolsFor({ rights: { read: true, propose: true } }, true).find((t) => t.name === "change")!;
    const options = change.takes.properties!.options;
    expect(options.description).toBe('Options by name. For "set", a step\'s, checked as its card checks them; for "clean_up", one Clean-up\'s, "labels", "wayRound", "skeleton", "hydrogens", "perspective", "chairs", "shape", "reaction", each as clean_up says');
    // (every command that takes it named in it, and each taking it as said)
    const taking = TABLE.filter((e) => e.tool === "change" && e.takes.properties?.options);
    expect(taking.map((e) => e.command)).toEqual(["set", "clean_up"]);
    for (const e of taking) {
      expect(options.description, e.command).toContain(`"${e.command}"`);
      expect(e.takes.properties!.options).toEqual(options);
    }
    // (each option of Clean-up's one table and each of its values told in what clean_up does: one added there is told with no change here)
    const does = TABLE.find((e) => entryNameOf(e) === "change clean_up")!.does;
    for (const r of CLEAN_UP_ROWS) {
      expect(options.description).toContain(`"${r.field}"`);
      expect(does).toContain(`"${r.field}" - ${r.name}: ${r.says}.`);
      for (const c of r.choices) expect(does).toContain(`${"bond" in c ? `{"bond": "bond:7", "lies": "${c.value}"}` : `"${c.value}"`} (${c.name}): ${c.says}`);
    }
    // (a refusal of it: the card says its first sentence, never a name)
    expect(refusalSaid(`"options" is an object - ${options.description}: {"command": "clean_up", "ids": ["structure:12"]}`)).toBe('"options" is an object - Options by name');
  });

  it("offers each command only with its right, and refuses it called without - the page untouched", async () => {
    expect(toolsFor({ rights: { read: false, propose: false } }, true)).toEqual([]);
    expect(toolsFor({ rights: { read: true, propose: false } }, true).map((t) => t.name)).toEqual(["list", "read", "search", "look", "ask"]);
    expect(toolsFor({ rights: { read: false, propose: true } }, true).map((t) => t.name)).toEqual(["put", "change"]);
    for (const k of CASES) {
      const reads = TABLE.find((e) => entryNameOf(e) === k.entry)!.right === "read";
      const p = pageFor(k, reads ? { read: false, propose: true } : { read: true, propose: false });
      const before = p.doc.getState();
      await readTurn(p, k.entry, k.args(p));
      expect(p.tools().map((t) => [t.ok, t.answer]), k.entry).toEqual([[false, reads ? "This conversation may not read the page" : "This conversation may not propose changes: \"May propose changes there\" is off. The person turns it on in the column, which a double-click on the conversation's card or tab opens"]]);
      expect(pageMoved(before, p.doc.getState(), p.id), k.entry).toBe(false);
      // (its line, the card's and the column's: not done, and why - never what it would have done, which reads as done)
      const [row] = exchangeRows(p.conversation().said).filter((r) => r.kind === "call");
      if (row.kind !== "call") throw new Error(k.entry);
      expect(callLine(row.call, row.answer), k.entry).toBe(`Not done: ${reads ? "This conversation may not read the page" : '"May propose changes there" is off. Double-click this conversation\'s card or tab to turn it on'}`);
      expect(callLine(row.call, row.answer), k.entry).not.toContain(callSaid(row.call));
    }
  }, measured(600));

  it("answers a name outside the frame as what is not there, always in those words - the page as it was", async () => {
    for (const k of CASES.filter((x) => x.outside)) {
      const p = pageFor(k);
      const before = p.doc.getState();
      const steps = p.doc.steps().back.length;
      await (TABLE.find((e) => entryNameOf(e) === k.entry)!.right === "read" ? readTurn(p, k.entry, k.outside!(p)) : sent(p, k.entry, k.outside!(p)));
      // (a list of names: which of them, given back to the model - on the card, only that it is not there)
      expect(p.tools().map((t) => [t.ok, t.answer]), k.entry).toEqual([[false, Array.isArray(k.outside!(p).ids) || k.named ? expect.stringMatching(new RegExp(`^${NO_SUCH}\\. Not in the frame: `)) : NO_SUCH]]);
      expect(refusalSaid(String(p.tools()[0].answer)), k.entry).toBe(NO_SUCH);
      expect(pageMoved(before, p.doc.getState(), p.id), k.entry).toBe(false);
      expect(p.doc.steps().back.length).toBe(steps);
    }
    // (a search finds only what lies in the frame: the ethanol outside it is not found)
    const p = page();
    await readTurn(p, "search", { smiles: "CCO", how: "same" });
    expect(p.tools()[0]).toMatchObject({ ok: true, answer: { found: ["structure:1"] } });
  }, measured(500));

  it("searches for a pattern by a SMARTS, and says which of the two texts a search takes", async () => {
    const answer = async (args: object) => {
      const p = page();
      await readTurn(p, "search", args);
      const { ok, answer: said } = p.tools()[0];
      return [ok, said];
    };
    expect(await answer({ smarts: "[OX2H][CX4]", how: "matches" })).toEqual([true, { found: ["structure:1"] }]);
    expect(await answer({ smarts: "[NX3]", how: "matches" })).toEqual([true, { found: [] }]);
    expect(await answer({ smarts: "[OX2H", how: "matches" })).toEqual([false, "This SMARTS could not be read: a [ is not closed. (character 1)"]);
    expect(await answer({ smiles: "CCO", how: "matches" })).toEqual([false, 'a search "matches" takes "smarts", a pattern, and no "smiles"']);
    for (const args of [{ smarts: "CCO", how: "holds" }, { smiles: "CCO", smarts: "CCO", how: "holds" }, { how: "holds" }])
      expect(await answer(args)).toEqual([false, 'a search "holds" takes "smiles", and no "smarts": a pattern is asked with "how": "matches"']);
  }, measured(500));

  it("reads without changing anything, and sends nothing anywhere", async () => {
    for (const k of CASES.filter((x) => TABLE.find((e) => entryNameOf(e) === x.entry)!.right === "read")) {
      const p = page();
      const before = p.doc.getState();
      await readTurn(p, k.entry, k.args(p));
      expect(p.tools().map((t) => t.ok), k.entry).toEqual([true]);
      expect(pageMoved(before, p.doc.getState(), p.id), k.entry).toBe(false);
    }
    expect(invoked).not.toHaveBeenCalled();
    expect(sentOut()).toEqual([]);
  });

  it("makes each change in the turn's one change set: Discard gives the page back exactly, Keep then undo too - nothing sent, no atom moved or renamed", async () => {
    for (const k of CASES.filter((x) => x.person)) {
      // (made, and discarded)
      const p = pageFor(k);
      const before = p.doc.getState();
      const steps = p.doc.steps().back.length;
      await sent(p, k.entry, k.args(p));
      expect(p.tools().map((t) => [t.ok, t.answer]), k.entry).toEqual([[true, expect.anything()]]);
      expect(p.doc.steps().back.length, k.entry).toBe(steps + 1);
      expect(p.doc.steps().back[0].by, k.entry).toMatch(/^a conversation/);
      expect(p.store.getState().talking[p.id].changed, k.entry).toMatch(/^conversation:/);
      keptInPlace(before.model, p.doc.getState().model, k.touches);
      expect(p.store.getState().discardConversationChanges(p.id), k.entry).toBe("dropped");
      expect(pageOf(p.doc.getState()), k.entry).toEqual(pageOf(before));
      // (made, kept, and undone by the person: the page as it was)
      const q = pageFor(k);
      const was = q.doc.getState();
      await sent(q, k.entry, k.args(q));
      const made = q.doc.getState();
      q.store.getState().keepConversationChanges(q.id);
      expect(q.store.getState().talking[q.id], k.entry).toMatchObject({ changed: undefined, lit: undefined });
      q.doc.undo();
      expect(pageOf(q.doc.getState()), k.entry).toEqual(pageOf(was));
      // (the person's own call, on the same page: the same page after)
      const r = pageFor(k);
      await k.person!(r.store.getState(), r);
      expect(pageOf(r.doc.getState()), k.entry).toEqual(pageOf(made));
    }
    expect(invoked).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  }, measured(2_700));

  it("refuses a call not of a command's form, saying what is wrong and the form that works - the page untouched", async () => {
    const p = page();
    const before = p.doc.getState();
    const calls: ToolCall[] = [
      { tool: "put", args: { smiles: "CCO" } },
      { tool: "put", args: { what: "molecule" } },
      { tool: "put", args: { what: "structure", smiles: "CCO", at: 3 } },
      { tool: "change", args: { id: "bond:4", order: "double" } },
      { tool: "change", args: { command: "set", id: "atom:11", charge: 16 } },
      { tool: "change", args: { command: "set", id: "atom:11", radical: "yes" } },
      { tool: "read", args: "structure:1" as never },
      { tool: "run", args: { id: `step:${p.ids.stepIn}` } },
      { tool: "toString" },
    ];
    setConnectionMaker(() => scriptedModel([{ text: "", calls }, { text: "." }]));
    await p.store.getState().sendToConversation(p.id, "Go.");
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([
      [false, 'Say what to put: "what" is one of "structure", "arrow", "plus", "text", "step", "wire", "procedure", "arrow between atoms", "electron arrow", "orbital", "words", "3D structure", "structure from a figure", "compounds as a set"'],
      [false, '"what" is one of "structure", "arrow", "plus", "text", "step", "wire", "procedure", "arrow between atoms", "electron arrow", "orbital", "words", "3D structure", "structure from a figure", "compounds as a set": {"what": "structure", "smiles": "CCO"}'],
      [false, 'It takes no "at": only "what", "smiles", as {"what": "structure", "smiles": "CCO"}'],
      [false, 'Say what to change: "command" is one of "set", "delete", "move", "turn", "layer", "rewrite", "clean_up", "number", "grow", "answer"'],
      [false, '"charge" is a whole number from -15 to 15: {"command": "set", "id": "atom:3", "charge": -1}'],
      [false, '"radical" is true or false: {"command": "set", "id": "atom:3", "radical": true}'],
      [false, 'Give its arguments as an object: {"id": "structure:12"}'],
      [false, "Running is the person's click: ask them to run it"],
      [false, 'There is no tool called "toString"'],
    ]);
    expect(pageMoved(before, p.doc.getState(), p.id)).toBe(false);
  });

  it("makes nothing where the page changed while the command was planned: it says so, and the page is the person's", async () => {
    const p = page();
    // (the person draws a bond while a search waits on its worker: a change planned after it is made on the page as it is then)
    const model = scriptedModel([{ text: "", calls: [{ tool: "change", args: set({ id: "bond:5", order: "double" }) }] }, { text: "." }]);
    const plan = TABLE.find((e) => entryNameOf(e) === "change set")!;
    const was = plan.plan;
    try {
      // (its plan waits, as a plan may; the person edits meanwhile)
      (plan as { plan: unknown }).plan = async (ctx: never, args: never) => {
        const r = await (was as (c: never, a: never) => unknown)(ctx, args);
        p.store.getState().stepCharges([11], 1);
        return r;
      };
      await runTurn({ doc: p.doc, calls: p.store.getState(), id: p.id, words: "Go.", connection: model, turn: "t" });
    } finally {
      (plan as { plan: unknown }).plan = was;
    }
    expect(p.tools()[0]).toMatchObject({ ok: false, answer: expect.stringContaining("The page changed while this was planned: nothing was changed") });
    expect(p.doc.getState().model.bonds.find((b) => b.id === 5)?.order).toBe(1);
  });
});

/** A page's structure, as `read` gives it. */
type Read = { smiles: string; atoms: { ref: string; label?: string }[] };
const readOf = (p: Page, id: string) => (callTool(p.doc.getState(), p.scope(), { tool: "read", args: { id } }) as { ok: true; value: Read }).value;
/** The structures in the frame that are the compound a SMILES names, by Meno's own identity (`search`, "same"). */
const sameAs = (p: Page, smiles: string) => (search(p.doc.getState(), inScope(p.doc.getState(), p.scope()), smiles, "same") as { found: string[] }).found;
const setNow = (p: Page, args: Args) => changeTool(() => p.doc.getState(), p.store.getState(), p.scope(), "change", set(args));

describe("set, known answers", () => {
  it("order: ethanol's C-O made double is acetaldehyde, CC=O - its OH now read O, and said so", () => {
    const p = page();
    expect(readOf(p, "structure:1").smiles).toBe("CCO");
    expect(setNow(p, { id: "bond:5", order: "double" })).toEqual({ ok: true, value: { id: "bond:5", order: "double", ez: "none", labels: { "atom:3": "O" } }, lit: { atoms: [2, 3], bonds: [5] } });
    expect(readOf(p, "structure:1").smiles).toBe("CC=O");
    expect(readOf(p, "structure:1").atoms.find((a) => a.ref === "atom:3")?.label).toBe("O");
  });

  it("charge: pyridine's N one up is pyridinium, c1cc[nH+]cc1 - as + typed on it makes it; and back to none", () => {
    const p = page();
    // (read writes the ring as it is drawn, in single and double bonds; Meno's own identity says it is the compound the aromatic SMILES names)
    expect(readOf(p, "structure:11").smiles).toBe("N1=CC=CC=C1");
    expect(sameAs(p, "c1ccncc1")).toEqual(["structure:11"]);
    const made = setNow(p, { id: "atom:11", charge: 1 });
    expect(made).toMatchObject({ ok: true, value: { id: "atom:11", charge: 1 }, lit: { atoms: [11], bonds: [] } });
    expect(readOf(p, "structure:11").smiles).toBe("[NH+]1=CC=CC=C1");
    expect(sameAs(p, "c1cc[nH+]cc1")).toEqual(["structure:11"]);
    expect(sameAs(p, "c1ccncc1")).toEqual([]);
    // (its label reads otherwise now - NH+ - and the answer says what it reads)
    const label = readOf(p, "structure:11").atoms.find((a) => a.ref === "atom:11")?.label;
    expect((made as { value: { labels?: Record<string, string> } }).value.labels).toEqual({ "atom:11": label });
    expect(p.doc.getState().model.atoms.find((a) => a.id === 11)?.charge).toBe(1);
    expect(setNow(p, { id: "atom:11", charge: 0 })).toMatchObject({ ok: true, value: { id: "atom:11", charge: 0 } });
    expect(sameAs(p, "c1ccncc1")).toEqual(["structure:11"]);
  });

  it("charge: two steps at once - ethanol's O made -2 - in a turn, one step of the conversation's, discarded as one", async () => {
    const p = page();
    const before = p.doc.getState();
    const steps = p.doc.steps().back.length;
    await sent(p, "change set", set({ id: "atom:3", charge: -2 }));
    expect(p.tools()[0]).toMatchObject({ ok: true, answer: { id: "atom:3", charge: -2 } });
    expect(p.doc.getState().model.atoms.find((a) => a.id === 3)?.charge).toBe(-2);
    expect(p.doc.steps().back.length).toBe(steps + 1);
    expect(p.store.getState().talking[p.id].lit).toEqual({ atoms: [3], bonds: [] });
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });

  it("radical: ethanol's methyl given an unpaired electron is the 2-hydroxyethyl radical, [CH2]CO; and taken away", () => {
    const p = page();
    expect(setNow(p, { id: "atom:1", radical: true })).toMatchObject({ ok: true, value: { id: "atom:1", radical: true }, lit: { atoms: [1], bonds: [] } });
    expect(readOf(p, "structure:1").smiles).toBe("[CH2]CO");
    expect(setNow(p, { id: "atom:1", radical: false })).toMatchObject({ ok: true, value: { id: "atom:1", radical: false } });
    expect(readOf(p, "structure:1").smiles).toBe("CCO");
  });

  it("refuses what it cannot set so, saying why - the page untouched", () => {
    const p = page();
    const before = p.doc.getState();
    expect(setNow(p, { id: "atom:11", charge: 0 })).toEqual({ ok: false, why: "The N has no charge: nothing was changed" });
    expect(setNow(p, { id: "atom:1", radical: false })).toEqual({ ok: false, why: "The C has no unpaired electron: nothing was changed" });
    expect(setNow(p, { id: "bond:4", charge: 1 })).toEqual({ ok: false, why: '"charge" is set on an atom. Name one as read gives it: {"command": "set", "id": "atom:3", "charge": -1}' });
    expect(setNow(p, { id: "atom:1", options: {} })).toEqual({ ok: false, why: '"options" is set on a step. Name one as list names it: {"command": "set", "id": "step:7", "options": {...}}' });
    expect(setNow(p, { id: "atom:1", charge: 1, radical: true })).toMatchObject({ ok: false, why: expect.stringContaining("Set one thing at a time") });
    expect(setNow(p, { id: "atom:1", charge: 1, narrow: "atom:2" })).toEqual({ ok: false, why: 'Only a wedge or a hashed wedge has a narrow end: leave "narrow" out' });
    expect(pageMoved(before, p.doc.getState(), p.id)).toBe(false);
    // (an atom that stands for a group: its charge and H's written in its label)
    p.store.getState().writeLabel([3], "OMe");
    expect(setNow(p, { id: "atom:3", charge: -1 })).toEqual({ ok: false, why: 'OMe is a group: its H\'s and charge are written in its label. Write the label anew: {"command": "set", "id": "atom:3", "label": "..."}' });
  });
});
