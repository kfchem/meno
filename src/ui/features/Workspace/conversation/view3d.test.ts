/**
 * A molecule in 3D in a conversation's frame (docs/CONVERSATIONS.md, *A molecule in 3D*), as a person sees it through the page's own
 * path: `set` turns it, shows another of its frames and measures it - or sets a measurement to a value - through the calls the person's
 * own controls end in; `read` gives back what is set. Each change waits in the turn's one change set: Discard, and Keep then undo, put
 * the page and how it shows its molecules back. What lies outside the frame, and what cannot be so, refused in words.
 */
import "../parts/all";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const invoked = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@tauri-apps/api/core", async (actual) => ({ ...(await actual<object>()), invoke: invoked }));

import * as THREE from "three";
import { addMolecules3d, createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { firstTurn } from "../utils/firstTurn";
import { valueOf, placesOf } from "../utils/edit3d";
import { setConnectionMaker } from "./connections";
import { scriptedModel } from "./scripted";
import { callSaid, refusalSaid } from "./said";
import { inScope } from "./scope";
import { NO_SUCH } from "./tools";
import { PAST_THE_FRAME } from "./reach";
import { scopeOf } from "./turn";
import type { Said, ToolCall } from "./types";

type Atoms = Molecule3D["atoms"];
const C = (x: number, y: number, z: number) => ({ el: "C", x, y, z });
/** Four carbons, each bond 1.5 angstroms along x, then y, then z: the angle at 2 a right angle, the torsion 1-2-3-4 too. */
const chain = (d = 1.5): Atoms => [C(0, 0, 0), C(d, 0, 0), C(d, d, 0), C(d, d, d)];
const flat = (a: Atoms) => a.flatMap((x) => [x.x, x.y, x.z]);
const chainBonds = [
  { a1: 0, a2: 1, order: 1 },
  { a1: 1, a2: 2, order: 1 },
  { a1: 2, a2: 3, order: 1 },
];

const FRAME = { x0: -5, y0: -5, x1: 70, y1: 45 };

/**
 * A page with, in the frame: the chain, a molecule of its own (molecule:1); the chain's conformers, three frames (molecule:2); a
 * cyclobutane (molecule:3); a path of four carbons beside the conversation's card whose bonds go frame by frame - a ring at its first,
 * the chain at its second (molecule:4). Outside it, the chain again (molecule:5). And a conversation over the frame that may read and propose.
 */
function page(rights = { read: true, propose: true }) {
  const doc = createWorkspaceDocument();
  const ms: Omit<Molecule3D, "id">[] = [
    { atoms: chain(), bonds: chainBonds, at: { x: 30, y: 10 } },
    { atoms: chain(), bonds: chainBonds, at: { x: 10, y: 30 }, conformerSet: true, frames: [flat(chain(1.6)), flat(chain(1.7))], energies: [-1, -0.999, -0.998] },
    {
      atoms: [C(0, 0, 0), C(1.5, 0, 0), C(1.5, 1.5, 0), C(0, 1.5, 0)],
      bonds: [...chainBonds, { a1: 3, a2: 0, order: 1 }],
      at: { x: 45, y: 10 },
    },
    {
      atoms: [C(0, 0, 0), C(1.5, 0, 0), C(1.5, 1.5, 0), C(0, 1.5, 0)],
      bonds: [...chainBonds, { a1: 3, a2: 0, order: 1 }],
      bondsFrom: "distance",
      path: true,
      frames: [flat(chain())],
      at: { x: 50, y: 30 },
    },
    { atoms: chain(), bonds: chainBonds, at: { x: 200, y: 10 } },
  ];
  doc.reset({ ...addMolecules3d(doc.getState(), ms), nextId: 100 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  store.getState().updateConversation(id, { frame: FRAME, rights });
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const tools = () => conversation().said.filter((x): x is Extract<Said, { by: "tool" }> => x.by === "tool");
  const view = () => ({ turns3d: store.getState().turns3d, frames3d: store.getState().frames3d });
  const molecule = (k: number) => doc.getState().molecules3d!.find((m) => m.id === k)!;
  return { doc, store, id, conversation, tools, view, molecule };
}
type Page = ReturnType<typeof page>;

/** The page as a person sees it: all but what was said, and the counters of ids, which a Discard or an undo keeps. */
const pageOf = (d: WorkspaceDocument) => Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)));

/** A turn as the person sends one: one reply calling `calls`, then words. */
async function sent(p: Page, ...calls: ToolCall[]) {
  setConnectionMaker(() => scriptedModel([{ text: "", calls }, { text: "Done." }]));
  await p.store.getState().sendToConversation(p.id, "Go.");
}
const set = (args: Record<string, unknown>): ToolCall => ({ tool: "change", args: { command: "set", ...args } });
const read = (id: string): ToolCall => ({ tool: "read", args: { id } });
/** Each answer: what was given back, or the refusal in full, as the model reads it. */
const answers = (p: Page) => p.tools().map((t) => t.answer);
/** What the exchange says each call did. */
const callsSaid = (p: Page) => p.conversation().said.flatMap((s) => (s.by === "model" ? (s.calls ?? []).map(callSaid) : []));
/** What `read` gave of a molecule last. */
const lastRead = (p: Page) => p.tools()[p.tools().length - 1].answer as { turn: number[]; frame: number; frames: number; measures?: Record<string, unknown>[] };

/** Where a turn takes the page's x axis, to four places. */
const xTo = (t: readonly number[]) => new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(...t)).toArray().map((v) => Math.round(v * 1e4) / 1e4 + 0);
const S = Math.round(Math.SQRT1_2 * 1e4) / 1e4;

beforeEach(() => {
  invoked.mockClear();
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  setConnectionMaker(() => null);
  vi.unstubAllGlobals();
});

describe("a molecule in 3D, as read gives it", () => {
  it("lies in the frame, but for the one outside it", () => {
    const p = page();
    expect(inScope(p.doc.getState(), scopeOf(p.conversation())).molecule.sort()).toEqual([1, 2, 3, 4]);
  });

  it("gives how it is turned, the frame it shows of how many, and its measurements' values in that frame", async () => {
    const p = page();
    await sent(p, read("molecule:1"), read("molecule:2"));
    expect(p.tools()[0].answer).toMatchObject({ turn: [0, 0, 0, 1], frame: 1, frames: 1 });
    expect(p.tools()[0].answer).not.toHaveProperty("measures");
    expect(p.tools()[1].answer).toMatchObject({ turn: [0, 0, 0, 1], frame: 1, frames: 3 });
  });
});

describe("turned by a conversation", () => {
  it("y 90: a quarter turn about the page's upright - read back as the quaternion [0, 0.7071, 0, 0.7071]; Discard turns it back", async () => {
    const p = page();
    const was = p.doc.getState();
    const steps = p.doc.steps().back.length;
    await sent(p, set({ id: "molecule:1", turn: { y: 90 } }), read("molecule:1"));
    expect(answers(p)[0]).toEqual({ id: "molecule:1", turn: [0, S, 0, S] });
    expect(lastRead(p).turn).toEqual([0, S, 0, S]);
    // (the x axis to the far side: the right-hand turn about y)
    expect(xTo(p.view().turns3d[1]!)).toEqual([0, 0, -1]);
    // (one step, the conversation's - not lit, as only the view is turned - and said on its card)
    expect(p.doc.steps().back.length).toBe(steps + 1);
    expect(p.doc.steps().back[0].by).toMatch(/^a conversation/);
    expect(p.store.getState().talking[p.id]).toMatchObject({ changed: expect.stringMatching(/^conversation:/), changes: "Turned a 3D structure, as one undo step." });
    expect(p.store.getState().talking[p.id].lit?.molecules3d ?? []).toEqual([]);
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(p.view().turns3d[1]).toBeUndefined();
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
  });

  it("x 90 then y 90, each about the page's own axis: [0.5, 0.5, -0.5, 0.5]; kept, undone and redone as one step", async () => {
    const p = page();
    await sent(p, set({ id: "molecule:1", turn: { x: 90, y: 90 } }));
    expect(answers(p)[0]).toEqual({ id: "molecule:1", turn: [0.5, 0.5, -0.5, 0.5] });
    p.store.getState().keepConversationChanges(p.id);
    expect(p.view().turns3d[1]!.map((v) => Math.round(v * 1e4) / 1e4)).toEqual([0.5, 0.5, -0.5, 0.5]);
    p.doc.undo();
    expect(p.view().turns3d[1]).toBeUndefined();
    p.doc.redo();
    expect(p.view().turns3d[1]!.map((v) => Math.round(v * 1e4) / 1e4)).toEqual([0.5, 0.5, -0.5, 0.5]);
  });

  it("two turns in one turn: one step, Discard back to before the first; first: true is as first seen, as Reset turn gives it", async () => {
    const p = page();
    p.store.getState().setTurn3d(1, [0, 0, 1, 0]);
    await sent(p, set({ id: "molecule:1", turn: { z: 90 } }), set({ id: "molecule:1", turn: { first: true } }));
    expect(p.tools().map((t) => t.ok)).toEqual([true, true]);
    const first = firstTurn(p.molecule(1))!;
    expect(p.view().turns3d[1]).toEqual(first);
    expect(p.store.getState().talking[p.id].changes).toBe("Turned a 3D structure, as one undo step.");
    p.store.getState().discardConversationChanges(p.id);
    expect(p.view().turns3d[1]).toEqual([0, 0, 1, 0]);
  });

  it("refuses a turn of nothing, past a full turn, about another axis, one it is turned so already, and a first not true or false", async () => {
    const p = page();
    const was = p.doc.getState();
    await sent(
      p,
      set({ id: "molecule:1", turn: {} }),
      set({ id: "molecule:1", turn: { y: 400 } }),
      set({ id: "molecule:1", turn: { w: 90 } }),
      set({ id: "molecule:1", turn: { y: 360 } }),
      set({ id: "molecule:1", turn: { first: "yes" } }),
    );
    const form = '{"x": 0, "y": 90, "z": 0} - degrees about the page\'s axes - or {"first": true}: {"command": "set", "id": "molecule:3", "turn": {"y": 90}}';
    expect(answers(p)).toEqual([`Say how far to turn it: ${form}`, `"y" is a number of degrees from -360 to 360: ${form}`, `"turn" takes "x", "y", "z" and "first": ${form}`, "The molecule is turned so already: nothing was changed", `"first" is true or false: ${form}`]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
    expect(p.view().turns3d[1]).toBeUndefined();
  });
});

describe("another frame shown by a conversation", () => {
  it("show 2 of 3: as its chip shows it, its measurements read in that frame; Discard shows the first again", async () => {
    const p = page();
    const was = p.doc.getState();
    await sent(p, set({ id: "molecule:2", show: 2 }), set({ id: "molecule:2", measure: [1, 2] }), read("molecule:2"));
    expect(answers(p).slice(0, 2)).toEqual([
      { id: "molecule:2", frame: 2, frames: 3 },
      { id: "molecule:2", measure: [1, 2], distance: 1.6 },
    ]);
    expect(p.view().frames3d[2]).toBe(1);
    expect(lastRead(p)).toMatchObject({ frame: 2, frames: 3, measures: [{ atoms: [1, 2], distance: 1.6 }] });
    expect(p.store.getState().talking[p.id]).toMatchObject({ changes: "Added a measurement and showed another frame of a 3D structure, as one undo step.", lit: { molecules3d: [2] } });
    p.store.getState().discardConversationChanges(p.id);
    expect(p.view().frames3d[2] ?? 0).toBe(0);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
  });

  it("kept, then undone: the frame it showed before", async () => {
    const p = page();
    p.store.getState().setFrame3d(2, 2);
    await sent(p, set({ id: "molecule:2", show: 1 }));
    expect(p.view().frames3d[2]).toBe(0);
    p.store.getState().keepConversationChanges(p.id);
    p.doc.undo();
    expect(p.view().frames3d[2]).toBe(2);
  });

  it("refuses a frame it has not, one of a molecule of one frame, and the one shown", async () => {
    const p = page();
    await sent(p, set({ id: "molecule:2", show: 4 }), set({ id: "molecule:1", show: 2 }), set({ id: "molecule:2", show: 1 }), set({ id: "molecule:2", show: 0 }));
    expect(answers(p)).toEqual([
      'The molecule has 3 frames: give one from 1 to 3, as {"command": "set", "id": "molecule:3", "show": 2}',
      "The molecule has one frame: there is no other to show",
      "The molecule shows frame 1 already: nothing was changed",
      expect.stringMatching(/^"show" is/),
    ]);
  });
});

describe("measured by a conversation", () => {
  it("a forming bond marked on two atoms and let go, its bonds as they were, each answered and said - and refused where it changes nothing", async () => {
    const p = page();
    const bonds = p.molecule(1).bonds;
    await sent(p, set({ id: "molecule:1", forming: [4, 1] }), read("molecule:1"));
    expect(answers(p)[0]).toEqual({ id: "molecule:1", forming: [4, 1], marked: true });
    expect(lastRead(p)).toMatchObject({ forming: [[1, 4]] });
    expect(p.molecule(1).forming).toEqual([[0, 3]]);
    expect(p.molecule(1).bonds).toEqual(bonds);
    expect(p.store.getState().talking[p.id]).toMatchObject({ changes: "Added a forming bond, as one undo step.", lit: { molecules3d: [1] } });
    await sent(p, set({ id: "molecule:1", forming: [1, 4] }), set({ id: "molecule:1", forming: [2, 2] }), set({ id: "molecule:1", forming: [1, 99] }), set({ id: "molecule:1", show: 2, marked: false }));
    for (const [k, why] of [[2, "marked so already"], [3, "Name each atom once"], [4, "Number them from 1 to"], [5, "Only a forming bond is marked or not"]] as const) expect(JSON.stringify(answers(p)[k])).toContain(why);
    await sent(p, set({ id: "molecule:1", forming: [1, 4], marked: false }), read("molecule:1"));
    expect(answers(p)[6]).toEqual({ id: "molecule:1", forming: [1, 4], marked: false });
    expect(lastRead(p)).not.toHaveProperty("forming");
    expect(p.molecule(1)).not.toHaveProperty("forming");
  });

  it("a distance, an angle and a torsion angle - 1.5 angstroms, 90 and 90 degrees - added as the person's Measure adds them, one step", async () => {
    const p = page();
    const steps = p.doc.steps().back.length;
    await sent(p, set({ id: "molecule:1", measure: [1, 2] }), set({ id: "molecule:1", measure: [1, 2, 3] }), set({ id: "molecule:1", measure: [1, 2, 3, 4] }), read("molecule:1"));
    expect(answers(p).slice(0, 3)).toEqual([
      { id: "molecule:1", measure: [1, 2], distance: 1.5 },
      { id: "molecule:1", measure: [1, 2, 3], angle: 90 },
      { id: "molecule:1", measure: [1, 2, 3, 4], torsion: 90 },
    ]);
    expect(p.molecule(1).measures).toEqual([
      { id: 1, atoms: [0, 1] },
      { id: 2, atoms: [0, 1, 2] },
      { id: 3, atoms: [0, 1, 2, 3] },
    ]);
    expect(lastRead(p).measures).toEqual([
      { atoms: [1, 2], distance: 1.5 },
      { atoms: [1, 2, 3], angle: 90 },
      { atoms: [1, 2, 3, 4], torsion: 90 },
    ]);
    expect(p.doc.steps().back.length).toBe(steps + 1);
    expect(p.store.getState().talking[p.id]).toMatchObject({ changes: "Added 3 measurements, as one undo step.", lit: { molecules3d: [1] } });
    expect(callsSaid(p)).toEqual([
      "Measured a distance in a 3D structure",
      "Measured an angle in a 3D structure",
      "Measured a torsion angle in a 3D structure",
      "Read a molecule in the frame",
    ]);
  });

  it("set to a value, in place, on a molecule of its own: the side of the last atom moved - 1.54 angstroms, 120 degrees, 180 degrees", async () => {
    const p = page();
    await sent(p, set({ id: "molecule:1", measure: [1, 2], value: 1.54 }), set({ id: "molecule:1", measure: [1, 2, 3], value: 120 }), set({ id: "molecule:1", measure: [1, 2, 3, 4], value: 180 }));
    expect(answers(p)).toEqual([
      { id: "molecule:1", measure: [1, 2], distance: 1.54 },
      { id: "molecule:1", measure: [1, 2, 3], angle: 120 },
      { id: "molecule:1", measure: [1, 2, 3, 4], torsion: 180 },
    ]);
    const m = p.molecule(1);
    expect(m.atoms[0]).toEqual(C(0, 0, 0));
    expect(valueOf(placesOf(m, 0), [0, 1])).toBeCloseTo(1.54, 9);
    expect(valueOf(placesOf(m, 0), [0, 1, 2])).toBeCloseTo(120, 9);
    expect(valueOf(placesOf(m, 0), [0, 1, 2, 3])).toBeCloseTo(180, 9);
    expect(p.store.getState().talking[p.id].changes).toBe("Changed a 3D structure's shape and added 3 measurements, as one undo step.");
    expect(callsSaid(p)).toEqual(["Set a distance in a 3D structure", "Set an angle in a 3D structure", "Set a torsion angle in a 3D structure"]);
    // (kept and undone: where its atoms were)
    p.store.getState().keepConversationChanges(p.id);
    p.doc.undo();
    expect(p.molecule(1).atoms).toEqual(chain());
    expect(p.molecule(1).measures).toBeUndefined();
  });

  it("set on a result: a copy beside it, of the frame shown, saying what it is a copy of - both lit", async () => {
    const p = page();
    await sent(p, set({ id: "molecule:2", show: 3 }), set({ id: "molecule:2", measure: [1, 2], value: 1.5 }));
    expect(answers(p)[1]).toEqual({ id: "molecule:6", copyOf: "molecule:2", measure: [1, 2], distance: 1.5 });
    const copy = p.molecule(6);
    expect(copy.frames).toBeUndefined();
    // (from the third frame - its bonds 1.7 - the first one set)
    expect(valueOf(placesOf(copy, 0), [1, 2])).toBeCloseTo(1.7, 9);
    expect(copy.at.x).toBeGreaterThan(p.molecule(2).at.x);
    expect(copy.at.x).toBeLessThan(FRAME.x1);
    expect(p.molecule(2).frames).toEqual([flat(chain(1.6)), flat(chain(1.7))]);
    expect(p.store.getState().talking[p.id]).toMatchObject({ lit: { molecules3d: [2, 6] } });
    expect(p.store.getState().talking[p.id].changes).toBe("Put down a 3D structure, added a measurement and showed another frame of a 3D structure, as one undo step.");
  });

  it("tried in the frame shown: a copy that would lie under the card is refused - where the first frame's ring would have let nothing turn", async () => {
    const p = page();
    const was = p.doc.getState();
    await sent(p, set({ id: "molecule:4", show: 2 }), set({ id: "molecule:4", measure: [1, 2, 3, 4], value: 180 }));
    expect(answers(p)).toEqual([{ id: "molecule:4", frame: 2, frames: 2 }, PAST_THE_FRAME]);
    expect(p.doc.getState().molecules3d!.map((m) => m.id)).toEqual([1, 2, 3, 4, 5]);
    p.store.getState().discardConversationChanges(p.id);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
  });

  it("refuses an atom it has not, one named twice, one measured already, a value past its limits, a value in a ring, and one it has", async () => {
    const p = page();
    p.store.getState().measure3d(1, [1, 0]);
    const was = p.doc.getState();
    await sent(
      p,
      set({ id: "molecule:1", measure: [1, 5] }),
      set({ id: "molecule:1", measure: [1, 1] }),
      set({ id: "molecule:1", measure: [1, 2] }),
      set({ id: "molecule:1", measure: [1, 2], value: 25 }),
      set({ id: "molecule:1", measure: [1, 2, 3], value: 0.5 }),
      set({ id: "molecule:3", measure: [1, 2, 3, 4], value: 30 }),
      set({ id: "molecule:1", measure: [1, 2, 4, 3], value: 30 }),
      set({ id: "molecule:1", measure: [2, 1], value: 1.5 }),
      set({ id: "molecule:1", value: 1.5 }),
      set({ id: "molecule:1", measure: [1] }),
    );
    expect(answers(p)).toEqual([
      'The molecule has 4 atoms. Number them from 1 to 4, as read lists them: {"command": "set", "id": "molecule:3", "measure": [1, 2, 3, 4], "value": 180}',
      'Name each atom once: {"command": "set", "id": "molecule:3", "measure": [1, 2, 3, 4], "value": 180}',
      "That distance is measured already: nothing was changed",
      "A distance is set from 0.5 to 20 angstroms",
      "An angle is set from 1 to 179 degrees",
      'That torsion angle cannot be set: the bond it turns about is in a ring. It can be measured: leave "value" out',
      'That torsion angle cannot be set: its middle two atoms are not bonded. It can be measured: leave "value" out',
      "That distance is 1.5 already: nothing was changed",
      'Only a measurement is set to a value: give its atoms with it, {"command": "set", "id": "molecule:3", "measure": [1, 2], "value": 1.5}',
      '"measure" is a list of at most 4, each a whole number - Its atoms by number from 1, in the order read lists them: {"command": "set", "id": "molecule:3", "measure": [1, 2, 3, 4], "value": 180}',
    ]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
  });
});

describe("what is not the conversation's", () => {
  it("a molecule outside the frame is not there: not read, turned, shown or measured - the page as it was", async () => {
    const p = page();
    const was = p.doc.getState();
    await sent(p, read("molecule:5"), set({ id: "molecule:5", turn: { y: 90 } }), set({ id: "molecule:5", measure: [1, 2] }), set({ id: "molecule:5", show: 1 }));
    expect(answers(p)).toEqual([NO_SUCH, NO_SUCH, NO_SUCH, NO_SUCH]);
    expect(answers(p).map((a) => refusalSaid(String(a)))).toEqual(Array(4).fill(NO_SUCH));
    expect(pageOf(p.doc.getState())).toEqual(pageOf(was));
    expect(p.view()).toEqual({ turns3d: {}, frames3d: {} });
  });

  it("without the right to propose changes, nothing is turned, shown or measured", async () => {
    const p = page({ read: true, propose: false });
    await sent(p, set({ id: "molecule:1", turn: { y: 90 } }), set({ id: "molecule:2", show: 2 }), set({ id: "molecule:1", measure: [1, 2] }));
    expect(answers(p)).toEqual(Array(3).fill("This conversation may not propose changes: \"May propose changes there\" is off. The person turns it on in the column, which a double-click on the conversation's card or tab opens"));
    expect(p.view()).toEqual({ turns3d: {}, frames3d: {} });
    expect(p.molecule(1).measures).toBeUndefined();
  });

  it("a turn or a frame is set on a molecule in 3D only", async () => {
    const p = page();
    await sent(p, set({ id: "step:1", turn: { y: 90 } }), set({ id: "atom:1", show: 2 }));
    expect(answers(p)).toEqual(['"turn" is set on a molecule in 3D. Name one as list names it: {"command": "set", "id": "molecule:3", "turn": {"y": 90}}', expect.any(String)]);
  });
});
