/**
 * A conversation's 3D structure and its structure read from a figure (docs/CONVERSATIONS.md, *3D structures and figures read*), as a
 * person sees them through the page's own path: made by the programs the person's own are made by - a test's here, nothing started -
 * waiting lit in the turn's change set, kept, discarded or undone as one step; what lies outside the frame refused, in words;
 * the card saying what it is doing while it waits; Stop letting the search go. And a step's Run, never a conversation's.
 */
import "../parts/all";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const invoked = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@tauri-apps/api/core", async (actual) => ({ ...(await actual<object>()), invoke: invoked }));

import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import { butanol3d, ETHANOL_3D, FIGURE_PDF, FIGURE_PDF_OUT, FIGURE_PICTURE, FIGURE_PICTURE_OUT, figurePictures, testPrograms } from "../../../../testing/conversationPrograms";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { style3dOf } from "../style3dOf";
import { asSeen, lookOf, poseOf, seenBounds, solidOf } from "../utils/molecule3d";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cardBlocks, cardRect } from "../pageGl/conversationCard";
import { NO_ROOM } from "./change";
import { setConnectionMaker } from "./connections";
import { MAKING_3D } from "./made3d";
import { setPrograms } from "./programs";
import { scriptedModel } from "./scripted";
import { placingFrameOf } from "./scope";
import { NO_SUCH } from "./tools";
import { pdfRoom } from "../../../../lib/pdf/layout";
import { entryOf, pageMoved, toolsFor } from "./table";
import { stoppedBefore } from "./turn";
import type { Said, ToolCall } from "./types";

const c = L * Math.cos(Math.PI / 6);

/** Ethanol (atoms 1-3, bonds 4-5) in the frame; ethanol again (atoms 31-33, bonds 34-35) far outside it. */
function drawing(): Model {
  const ethanol = (first: number, x: number) => [
    { id: first, el: "C", x, y: 6, r: 0.3 },
    { id: first + 1, el: "C", x: x + c, y: 6 + L / 2, r: 0.3 },
    { id: first + 2, el: "O", x: x + 2 * c, y: 6, r: 0.3 },
  ];
  return {
    atoms: [...ethanol(1, 2), ...ethanol(31, 200)],
    bonds: [
      { id: 4, a: 1, b: 2, order: 1 },
      { id: 5, a: 2, b: 3, order: 1 },
      { id: 34, a: 31, b: 32, order: 1 },
      { id: 35, a: 32, b: 33, order: 1 },
    ],
  };
}

const FRAME = { x0: -5, y0: -5, x1: 70, y1: 45 };

/** A page with the drawing, a picture and a PDF in the frame and outside it, and a conversation over the frame that may read and propose. */
function page(frame = FRAME, model = drawing()) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 100, ...figurePictures() });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(frame)!;
  store.getState().updateConversation(id, { frame, rights: { read: true, propose: true } });
  const step = store.getState().addStep("energy-window", "meno", 25, 36);
  const tools = () => doc.getState().conversations!.find((x) => x.id === id)!.said.filter((x): x is Extract<Said, { by: "tool" }> => x.by === "tool");
  return { doc, store, id, step, tools };
}
type Page = ReturnType<typeof page>;

/** The page as a person sees it: all but what was said, and the counters of ids, which a Discard or an undo keeps. */
const pageOf = (d: WorkspaceDocument) => Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)));

/** A turn as the person sends one: one reply calling `calls`, then words. */
async function sent(p: Page, ...calls: ToolCall[]) {
  setConnectionMaker(() => scriptedModel([{ text: "", calls }, { text: "Done." }]));
  await p.store.getState().sendToConversation(p.id, "Go.");
}

const make3d = (of: string, more = {}): ToolCall => ({ tool: "put", args: { what: "3D structure", of, ...more } });
const readFigure = (from: string, more = {}): ToolCall => ({ tool: "put", args: { what: "structure from a figure", from, ...more } });

beforeEach(() => {
  invoked.mockClear();
  vi.stubGlobal("fetch", vi.fn());
  setPrograms(testPrograms());
});
afterEach(() => {
  setConnectionMaker(() => null);
  setPrograms(null);
  vi.unstubAllGlobals();
});

describe("a conversation's 3D structure", () => {
  it("waits lit in the turn's change set; Keep makes it stay, and one undo after takes it away", async () => {
    const p = page();
    const was = p.doc.getState();
    const steps = p.doc.steps().back.length;
    await sent(p, make3d("atom:2"));
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([[true, { of: "structure:1", molecules: [{ id: "molecule:1", conformers: 1 }] }]]);
    const made = p.doc.getState().molecules3d ?? [];
    expect(made.map((m) => [m.id, m.atoms.length])).toEqual([[1, 9]]);
    // (inside the frame, beside the ethanol drawn - to the left of the card, which nothing it puts down lies under)
    expect(made[0].at.x).toBeGreaterThan(2 + 2 * c);
    expect(made[0].at.x).toBeLessThan(FRAME.x1);
    expect(made[0].at.y).toBeGreaterThan(FRAME.y0);
    expect(made[0].at.y).toBeLessThan(FRAME.y1);
    // (one step, the conversation's; lit - the selection's light under it - and counted on its card)
    expect(p.doc.steps().back.length).toBe(steps + 1);
    expect(p.doc.steps().back[0].by).toMatch(/^a conversation/);
    expect(p.store.getState().talking[p.id]).toMatchObject({ changed: expect.stringMatching(/^conversation:/), lit: { molecules3d: [1] }, changes: expect.stringContaining("Put down a 3D structure") });
    // (kept: it stays, no longer lit)
    p.store.getState().keepConversationChanges(p.id);
    expect(p.store.getState().talking[p.id]).toMatchObject({ changed: undefined, lit: undefined });
    expect((p.doc.getState().molecules3d ?? []).map((m) => m.id)).toEqual([1]);
    // (and one undo takes it away: the page as it was)
    p.doc.undo();
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
    expect(invoked).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the isotopes drawn: ethanol of one carbon-13 and an O-D has the two in 3D, and in the file written of it", async () => {
    const plain = drawing();
    const p = page(FRAME, {
      atoms: [...plain.atoms.slice(0, 3).map((a) => (a.id === 1 ? { ...a, isotope: 13 } : a)), { id: 6, el: "H", isotope: 2, x: 2 + 3 * c, y: 6 + L / 2, r: 0.3 }],
      bonds: [...plain.bonds.slice(0, 2), { id: 7, a: 3, b: 6, order: 1 }],
    });
    // (the O's H drawn: fourth in the block and in what the search gives, as the drawing's atoms come first)
    const o = [0, 1, 2, 8, 4, 5, 6, 7, 3];
    setPrograms(testPrograms({ conformers: { ...ETHANOL_3D, bonds: ETHANOL_3D.bonds.map((b) => ({ ...b, a2: o[b.a2] })), frames: ETHANOL_3D.frames.map((f) => o.flatMap((i) => f.slice(3 * i, 3 * i + 3))) } }));
    await sent(p, make3d("atom:2"));
    const [made] = p.doc.getState().molecules3d ?? [];
    expect(made.atoms.map((a) => `${a.isotope ?? ""}${a.el}`)).toEqual(["13C", "C", "O", "2H", "H", "H", "H", "H", "H"]);
    expect(writeMolfile3d(asSeen(made), made.bonds).match(/^M {2}ISO.*$/m)?.[0]).toBe("M  ISO  2   1  13   4   2");
  });

  it("leaves the page as it was when discarded", async () => {
    const p = page();
    const was = p.doc.getState();
    await sent(p, make3d("structure:1"));
    expect(p.doc.getState().molecules3d).toHaveLength(1);
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
  });

  it("asks the programs the person's own asks, with the options chosen in Settings - and says so on the card while it waits", async () => {
    let done!: () => void;
    const programs = testPrograms({ until: new Promise<void>((r) => (done = r)) });
    setPrograms(programs);
    const p = page();
    const turn = sent(p, make3d("structure:1"));
    await vi.waitFor(() => expect(programs.asked.searched).toHaveLength(1));
    // (the waiting line in the table's words, as the person's own 3D structure says it)
    expect(p.store.getState().talking[p.id]).toMatchObject({ running: true, working: MAKING_3D });
    expect(cardBlocks([], { running: true, working: p.store.getState().talking[p.id].working })).toEqual([{ kind: "note", text: "Making the 3D structure…" }]);
    // (the ethanol's block, asked as the page asks it: one stereoisomer, as drawn, the count Settings gives)
    expect(programs.asked.searched[0]).toMatchObject({ molblock: expect.stringMatching(/ C .*\n.* C .*\n.* O /), isomers: [{ centres: [], doubles: [] }] });
    done();
    await turn;
    expect(p.store.getState().talking[p.id].working).toBeUndefined();
    expect(cardBlocks([], { running: false })).toEqual([]);
    expect(p.doc.getState().molecules3d).toHaveLength(1);
  });

  it("lets the search go when the person stops the turn: nothing is made", async () => {
    setPrograms(testPrograms({ until: new Promise<void>(() => {}) }));
    const p = page();
    const was = p.doc.getState();
    const turn = sent(p, make3d("structure:1"));
    await vi.waitFor(() => expect(p.store.getState().talking[p.id]?.working).toBe(MAKING_3D));
    p.store.getState().stopConversation(p.id);
    await turn;
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([[false, stoppedBefore("put")]]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
    expect(p.store.getState().talking[p.id]).toMatchObject({ running: false, changed: undefined });
  });

  it("asks first which stereoisomers to make where the drawing leaves its stereo open, as the person is asked - then makes them", async () => {
    // (butan-2-ol, its stereocentre drawn without a wedge)
    const butanol: Model = {
      atoms: [
        { id: 1, el: "C", x: 2, y: 6, r: 0.3 },
        { id: 2, el: "C", x: 2 + c, y: 6 + L / 2, r: 0.3 },
        { id: 3, el: "C", x: 2 + 2 * c, y: 6, r: 0.3 },
        { id: 4, el: "C", x: 2 + 3 * c, y: 6 + L / 2, r: 0.3 },
        { id: 5, el: "O", x: 2 + c, y: 6 + 1.5 * L, r: 0.3 },
      ],
      bonds: [
        { id: 6, a: 1, b: 2, order: 1 },
        { id: 7, a: 2, b: 3, order: 1 },
        { id: 8, a: 3, b: 4, order: 1 },
        { id: 9, a: 2, b: 5, order: 1 },
      ],
    };
    setPrograms(testPrograms({ conformers: butanol3d }));
    const p = page(FRAME, butanol);
    await sent(p, make3d("structure:1"), make3d("structure:1", { stereoisomers: "all" }));
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([
      [false, '1 stereocentre is drawn without a configuration, so this structure can be either of 2 stereoisomers. Say which to make: "stereoisomers" "one", or "all": {"what": "3D structure", "of": "structure:12", "stereoisomers": "one"}'],
      [true, { of: "structure:1", molecules: [{ id: "molecule:1", conformers: 1 }, { id: "molecule:2", conformers: 1 }] }],
    ]);
    // (each stereoisomer its own molecule, both waiting - the refusal made nothing)
    expect(p.store.getState().talking[p.id]).toMatchObject({ lit: { molecules3d: [1, 2] }, changes: expect.stringContaining("Put down 2 3D structures") });
  });

  it("refuses a structure outside its frame, in words - the page as it was, no plugin asked", async () => {
    const programs = testPrograms();
    setPrograms(programs);
    const p = page();
    const was = p.doc.getState();
    await sent(p, make3d("structure:31"), make3d("atom:33"), make3d("molecule:1"), make3d("bond:4"));
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([
      [false, NO_SUCH],
      [false, NO_SUCH],
      [false, 'Only a structure is made in 3D. molecule:1 is not one: {"what": "3D structure", "of": "structure:12"}'],
      [false, 'Only a structure is made in 3D. bond:4 is not one: {"what": "3D structure", "of": "structure:12"}'],
    ]);
    expect(pageMoved(was, p.doc.getState(), p.id)).toBe(false);
    expect(programs.asked.searched).toEqual([]);
  });

  it("puts nothing down where the frame has no room beside the drawing for it", async () => {
    // (a frame hardly larger than the ethanol drawn, its card beside it: no row of molecules in 3D fits in what is left)
    const probe = cardRect({ x0: 0, y0: 4, x1: 200, y1: 8 })!;
    const p = page({ x0: 0, y0: 4, x1: 6 + 2 * (200 - probe.x1) + (probe.x1 - probe.x0), y1: 8 });
    await sent(p, make3d("structure:1"));
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([[false, NO_ROOM]]);
    expect(p.doc.getState().molecules3d).toEqual([]);
  });

  it("puts what is made of a structure drawn on a PDF beside the PDF, not on it", async () => {
    const p = page();
    // (a PDF of 15 by 10 on the page, the ethanol drawn in its middle: nothing the size of ethanol in 3D fits beside it on the PDF)
    p.doc.reset({ ...p.doc.getState(), pdfs: [...p.doc.getState().pdfs!, { id: 90, name: "made-up.pdf", sha256: "9".repeat(64), pages: [[120, 80]], x: 2 + c, y: 6, page: 0 }] });
    await sent(p, make3d("structure:1"));
    expect(p.tools().map((t) => t.ok)).toEqual([true]);
    const m = p.doc.getState().molecules3d![0];
    const seen = seenBounds(poseOf(m, solidOf(m, style3dOf({ docStyle3d: p.doc.getState().style3d })), lookOf(m)));
    const pdf = pdfRoom(p.doc.getState().pdfs!.find((d) => d.id === 90)!);
    expect(seen.maxX < pdf.x0 || seen.minX > pdf.x1 || seen.maxY < pdf.y0 || seen.minY > pdf.y1).toBe(true);
  });

  it("says why, in the person's words, where the search fails", async () => {
    setPrograms({ ...testPrograms(), asked3d: async () => Promise.reject(new Error("Kernel stopped")) });
    const p = page();
    await sent(p, make3d("structure:1"));
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([[false, "No 3D structure could be made: Kernel stopped"]]);
  });
});

describe("a conversation's structure read from a figure", () => {
  it("reads a picture in the frame into a waiting change set, beside the picture: Keep, Discard and undo as any change", async () => {
    const programs = testPrograms();
    setPrograms(programs);
    const p = page();
    const was = p.doc.getState();
    await sent(p, readFigure(`picture:${FIGURE_PICTURE}`));
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([[true, { structures: ["structure:100"] }]]);
    expect(programs.asked.read).toEqual([{ source: { picture: expect.objectContaining({ id: FIGURE_PICTURE }) } }]);
    // (methanol, put down to the right of the picture - level with its top - inside the frame)
    const read = p.doc.getState().model.atoms.filter((a) => a.id >= 100);
    expect(read.map((a) => a.el)).toEqual(["C", "O"]);
    for (const a of read) expect(a.x).toBeGreaterThan(22 + 3);
    expect(p.store.getState().talking[p.id]).toMatchObject({ lit: { atoms: [100, 101], bonds: [expect.any(Number)] }, changes: expect.stringContaining("Put down a structure") });
    // (not selected: what the person has selected is theirs)
    expect([...p.store.getState().sel.atoms]).toEqual([]);
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
    await sent(p, readFigure(`picture:${FIGURE_PICTURE}`));
    p.store.getState().keepConversationChanges(p.id);
    expect(p.doc.getState().model.atoms.filter((a) => a.id >= 100)).toHaveLength(2);
    p.doc.undo();
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
  });

  it("reads a region of a PDF's page in the frame - its figure as read gives it - beside the PDF", async () => {
    const programs = testPrograms();
    setPrograms(programs);
    const p = page();
    await sent(p, readFigure(`pdf:${FIGURE_PDF}/1/72,310,240,420`));
    expect(p.tools().map((t) => t.ok)).toEqual([true]);
    expect(programs.asked.read).toEqual([{ source: { sha256: FIGURE_PDF, page: 0, box: [72, 310, 240, 420] } }]);
    expect(p.store.getState().talking[p.id].lit?.atoms).toHaveLength(2);
  });

  it("puts it in the clear room nearest the PDF where beside it lies past the frame - never across the frame's edge", async () => {
    const p = page();
    // (the PDF moved to the card's edge: the room to its right lies under the card, outside what is placed in)
    const room = placingFrameOf(FRAME);
    const pdf = p.doc.getState().pdfs!.find((d) => d.sha256 === FIGURE_PDF)!;
    const dx = room.x1 - L / 2 - pdfRoom(pdf).x1;
    p.doc.reset({ ...p.doc.getState(), pdfs: p.doc.getState().pdfs!.map((d) => (d === pdf ? { ...d, x: d.x + dx } : d)) });
    const icon = pdfRoom(p.doc.getState().pdfs!.find((d) => d.sha256 === FIGURE_PDF)!);
    await sent(p, readFigure(`pdf:${FIGURE_PDF}/1/72,310,240,420`));
    expect(p.tools().map((t) => t.ok)).toEqual([true]);
    const read = p.doc.getState().model.atoms.filter((a) => a.id >= 100);
    expect(read).toHaveLength(2);
    // (a bond in from the frame's edge all round, off the PDF, and near it: not at the frame's far corner)
    for (const a of read) {
      expect(a.x).toBeGreaterThan(room.x0 + L);
      expect(a.x).toBeLessThan(room.x1 - L);
      expect(a.y).toBeGreaterThan(room.y0 + L);
      expect(a.y).toBeLessThan(room.y1 - L);
      expect(a.x > icon.x0 - L && a.x < icon.x1 + L && a.y > icon.y0 - L && a.y < icon.y1 + L).toBe(false);
    }
    const mid = { x: (read[0].x + read[1].x) / 2, y: (read[0].y + read[1].y) / 2 };
    expect(Math.hypot(mid.x - (icon.x0 + icon.x1) / 2, mid.y - (icon.y0 + icon.y1) / 2)).toBeLessThan(8 * L);
  });

  it("refuses a picture or a PDF outside its frame, a film, and a page the PDF has not - reading nothing", async () => {
    const programs = testPrograms();
    setPrograms(programs);
    const p = page();
    p.doc.reset({ ...p.doc.getState(), pictures: [...(p.doc.getState().pictures ?? []), { id: 9, name: "film.mp4", sha256: "9".repeat(64), media: "video/mp4", px: [60, 40], x: 30, y: 2, w: 6, h: 4 }] });
    const was = p.doc.getState();
    await sent(p, readFigure(`picture:${FIGURE_PICTURE_OUT}`), readFigure(`pdf:${FIGURE_PDF_OUT}/1/72,310,240,420`), readFigure("picture:9"), readFigure(`pdf:${FIGURE_PDF}/4/72,310,240,420`), readFigure("pdf:1"), readFigure("structure:1"));
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([
      [false, NO_SUCH],
      [false, NO_SUCH],
      [false, "A film is not read as a structure"],
      [false, 'That PDF has one page: {"what": "structure from a figure", "from": "pdf:<SHA-256>/4/72,310,240,420"}'],
      [false, `A structure is read from a region of a PDF's page, not from the whole PDF. Name one as read gives its compounds' figures: {"what": "structure from a figure", "from": "pdf:<SHA-256>/4/72,310,240,420"}`],
      [false, 'Only a picture or a region of a PDF\'s page is read as a structure: {"what": "structure from a figure", "from": "picture:2"}'],
    ]);
    expect(programs.asked.read).toEqual([]);
    expect(pageMoved(was, p.doc.getState(), p.id)).toBe(false);
  });

  it("says why where Meno reads none - and names the plugin that reads pictures, which reads it only when asked", async () => {
    const programs = testPrograms({ read: (by) => (by === "plugin" ? { model: { atoms: [{ id: 1, el: "N", x: 0, y: 0, r: 0.3 }], bonds: [] } } : { none: "No structure was read from the picture.", plugin: "Picture Reader" }) });
    setPrograms(programs);
    const p = page();
    await sent(p, readFigure(`picture:${FIGURE_PICTURE}`));
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([[false, `No structure was read from the picture. The plugin chosen to read pictures, Picture Reader, may read it. Ask for it by that: {"what": "structure from a figure", "from": "picture:${FIGURE_PICTURE}", "by": "plugin"}`]]);
    expect(p.doc.getState().model.atoms.filter((a) => a.id >= 100)).toEqual([]);
    await sent(p, readFigure(`picture:${FIGURE_PICTURE}`, { by: "plugin" }));
    expect(programs.asked.read.map((r) => r.by)).toEqual([undefined, "plugin"]);
    expect(p.doc.getState().model.atoms.filter((a) => a.id >= 100).map((a) => a.el)).toEqual(["N"]);
  });

  it("says why, in the person's words, where the figure cannot be read", async () => {
    setPrograms({ ...testPrograms(), read: async () => Promise.reject(new Error("the PDF could not be opened")) });
    const p = page();
    await sent(p, readFigure(`picture:${FIGURE_PICTURE}`));
    expect(p.tools().map((t) => [t.ok, t.answer])).toEqual([[false, "The figure could not be read: the PDF could not be opened"]]);
  });
});

describe("a step's Run", () => {
  it("is never a conversation's: no tool or command runs one, and asked, it is the person's click - the step not run", async () => {
    const tools = toolsFor({ rights: { read: true, propose: true } }, true);
    expect(tools.map((t) => t.name)).not.toContain("run");
    for (const t of tools) expect(JSON.stringify(t.takes)).not.toMatch(/"run"/);
    expect(entryOf({ tool: "run" })).toEqual({ why: "Running is the person's click: ask them to run it" });
    const p = page();
    const before = p.doc.getState().steps!.find((s) => s.id === p.step)!;
    await sent(p, { tool: "run", args: { id: `step:${p.step}` } }, { tool: "change", args: { command: "run", id: `step:${p.step}` } }, { tool: "put", args: { what: "run", id: `step:${p.step}` } });
    expect(p.tools().map((t) => [t.ok, String(t.answer).split(":")[0]])).toEqual([
      [false, "Running is the person's click"],
      [false, '"command" is one of "set", "delete", "move", "turn", "layer", "rewrite", "clean_up", "number", "grow", "answer"'],
      [false, '"what" is one of "structure", "arrow", "plus", "text", "step", "wire", "procedure", "arrow between atoms", "electron arrow", "orbital", "words", "3D structure", "structure from a figure", "compounds as a set"'],
    ]);
    expect(p.doc.getState().steps!.find((s) => s.id === p.step)).toEqual(before);
    expect(invoked).not.toHaveBeenCalled();
  });
});
