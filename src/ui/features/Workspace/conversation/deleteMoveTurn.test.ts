/**
 * A conversation's `delete`, `move` and `turn` (docs/CONVERSATIONS.md, *To delete, move and turn*): known answers, each through the
 * page's own path - the scripted model calling the command as a model's reply would, nothing sent anywhere. What each takes away,
 * moves or turns; what goes with it by the page's rules, named in the answer; what is deleted kept drawn, faint, till Keep, Discard
 * giving every one of them back by its own name, and Keep then one undo too; what reads otherwise said, and what does not, not.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { cardBlocks } from "../pageGl/conversationCard";
import { changesCounted, withStepsGone } from "./changesSaid";
import { setConnectionMaker } from "./connections";
import { OUTSIDE_TOO } from "./reach";
import { refusalSaid } from "./said";
import { scriptedModel } from "./scripted";
import { callTool } from "./tools";
import { changeTool } from "./table";
import { scopeOf } from "./turn";

const AT = { x: 10, y: 10 };
const c = L * Math.cos(Math.PI / 6);
const at = (x: number, y: number) => ({ x: AT.x + x, y: AT.y + y });
const FRAME = { x0: -10, y0: -10, x1: 90, y1: 40 };

/** Ethanol about (10, 10): its methyl C (1), CH2 (2), O (3); bonds 4 (C-C) and 5 (C-O). */
const ethanol = (): Model => ({
  atoms: [
    { id: 1, el: "C", ...at(0, 0), r: 0.3 },
    { id: 2, el: "C", ...at(c, L / 2), r: 0.3 },
    { id: 3, el: "O", ...at(2 * c, 0), r: 0.3 },
  ],
  bonds: [
    { id: 4, a: 1, b: 2, order: 1 },
    { id: 5, a: 2, b: 3, order: 1 },
  ],
});

/** Cyclohexane about (10, 10), atoms 1 to 6, bond 7 + i from atom i + 1 to the next; its C1's two H's drawn, 13 and 14, on bonds 15 and 16. */
const cyclohexane = (): Model => {
  const ring = [0, 1, 2, 3, 4, 5].map((k) => ({ id: k + 1, el: "C", ...at(L * Math.cos((k * Math.PI) / 3), L * Math.sin((k * Math.PI) / 3)), r: 0.3 }));
  return {
    atoms: [...ring, { id: 13, el: "H", ...at(L + L * Math.cos(Math.PI / 6), L / 2), r: 0.3 }, { id: 14, el: "H", ...at(L + L * Math.cos(Math.PI / 6), -L / 2), r: 0.3 }],
    bonds: [...ring.map((a, i) => ({ id: 7 + i, a: a.id, b: ring[(i + 1) % 6].id, order: 1 as const })), { id: 15, a: 1, b: 13, order: 1 }, { id: 16, a: 1, b: 14, order: 1 }],
  };
};

/**
 * (E)-pent-3-en-2-ol, (R) at C2: C2 (atom 1) with its O (3) above it on a wedge, its methyl (2) lower left and C3 (4) lower right,
 * C3=C4 (bond 10) drawn trans. Its O above, its C3 lower right, its methyl lower left - clockwise, the H away: R.
 */
const pentenol = (): Model => ({
  atoms: [
    { id: 2, el: "C", ...at(-c, -L / 2), r: 0.3 },
    { id: 1, el: "C", ...at(0, 0), r: 0.3 },
    { id: 3, el: "O", ...at(0, L), r: 0.3 },
    { id: 4, el: "C", ...at(c, -L / 2), r: 0.3 },
    { id: 5, el: "C", ...at(2 * c, 0), r: 0.3 },
    { id: 6, el: "C", ...at(3 * c, -L / 2), r: 0.3 },
  ],
  bonds: [
    { id: 7, a: 1, b: 2, order: 1 },
    { id: 8, a: 1, b: 3, order: 1, stereo: "up" },
    { id: 9, a: 1, b: 4, order: 1 },
    { id: 10, a: 4, b: 5, order: 2 },
    { id: 11, a: 5, b: 6, order: 1 },
  ],
});

/**
 * Ethanol's CH2 drawn with both H's (chem/hydrogensSaid.test.ts): C1 (1), its methyl C (2) down left, its O (3) down right, H 4 straight
 * up on a wedge - pro-R - and H 5 up right on a hash. An arrow between atoms from H 4 to the O, laid on its first side.
 */
const prochiral = (): Model => {
  const bond = (id: number, a: number, b: number, stereo?: Bond["stereo"]) => ({ id, a, b, order: 1 as const, ...(stereo ? { stereo } : {}) });
  return {
    atoms: [
      { id: 1, el: "C", ...at(0, 0), r: 0.3 },
      { id: 2, el: "C", ...at(-c, -L / 2), r: 0.3 },
      { id: 3, el: "O", ...at(c, -L / 2), r: 0.3 },
      { id: 4, el: "H", ...at(0, L), r: 0.3 },
      { id: 5, el: "H", ...at(c, L / 2), r: 0.3 },
    ],
    bonds: [bond(11, 1, 2), bond(12, 1, 3), bond(13, 1, 4, "up"), bond(14, 1, 5, "down")],
  };
};

/** A page holding `model` - and more of a page - with a conversation over FRAME that may read and propose. */
function page(model: Model, more: Partial<WorkspaceDocument> = {}) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 100, ...more });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  store.getState().updateConversation(id, { frame: FRAME, rights: { read: true, propose: true } });
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const answers = () => conversation().said.flatMap((s) => (s.by === "tool" ? [{ ok: s.ok, answer: s.answer as never }] : []));
  const read = (name = "structure:1") => (callTool(doc.getState(), scopeOf(conversation()), { tool: "read", args: { id: name } }) as { ok: true; value: Read }).value;
  /** One turn: one reply calling `change` with each of `args`, then words. */
  const turn = async (...args: Record<string, unknown>[]) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls: args.map((a) => ({ tool: "change", args: a })) }, { text: "Done." }]));
    await store.getState().sendToConversation(id, "Go.");
  };
  const talking = () => store.getState().talking[id];
  return { doc, store, id, answers, read, turn, talking };
}

type Read = {
  smiles: string;
  atoms: { ref: string; rs?: string }[];
  bonds: { ref: string; ez?: string }[];
  relations?: { ref: string; kind: string; ends: string[]; which?: Record<string, string> }[];
};

const centres = (r: Read) => r.atoms.flatMap((a) => (a.rs ? [`${a.ref} ${a.rs}`] : []));
const doubles = (r: Read) => r.bonds.flatMap((b) => (b.ez ? [`${b.ref} ${b.ez}`] : []));
/** The page as the person sees it: all but what was said, and the counters of names - never given again (idsNotReused.test.ts). */
const pageOf = (d: WorkspaceDocument) => Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)));

afterEach(() => setConnectionMaker(() => null));

describe("a conversation deletes", () => {
  it("takes ethanol's O away: what is left reads CC, the O drawn faint till Keep, its card counting it; one undo gives it back, by its name", async () => {
    const p = page(ethanol());
    await p.turn({ command: "delete", ids: ["atom:3"] });
    expect(p.answers()).toEqual([{ ok: true, answer: { deleted: ["atom:3"], left: [{ id: "structure:1", smiles: "CC" }] } }]);
    expect(p.doc.getState().model.atoms.map((a) => a.id)).toEqual([1, 2]);
    expect(p.doc.getState().model.bonds.map((b) => b.id)).toEqual([4]);
    // (what went, waiting faint: the O and its bond, as they stood - and the card's words for it)
    expect(p.talking().gone).toMatchObject({ atoms: [3], bonds: [5], arrows: [], pluses: [], captions: [], relations: [] });
    expect(p.talking().gone!.was.model).toEqual(ethanol());
    expect(p.talking().changes).toBe("Removed an atom, as one undo step.");
    const blocks = cardBlocks(p.doc.getState().conversations![0].said, { changed: true, changes: p.talking().changes });
    expect(blocks[blocks.length - 1]).toEqual({ kind: "changes", said: "Removed an atom, as one undo step." });
    // (kept: none of it faint any more; undone by the person, one step: the O back as atom:3)
    p.store.getState().keepConversationChanges(p.id);
    expect(p.talking()).toMatchObject({ gone: undefined, changes: undefined, changed: undefined });
    p.doc.undo();
    expect(p.doc.getState().model).toEqual(ethanol());
    // (the next atom drawn is never given its name again)
    p.store.getState().pasteModel({ atoms: [{ id: 1, el: "N", x: 40, y: 10, r: 0.3 }], bonds: [] });
    expect(Math.min(...p.doc.getState().model.atoms.filter((a) => a.el === "N").map((a) => a.id))).toBeGreaterThanOrEqual(100);
  });

  it("takes an arrow between atoms with the H it ends on, in the same change set - named as removed; Discard gives both back by their names", async () => {
    const p = page(cyclohexane(), { relations: [{ id: 1, kind: "link", ends: [{ atom: 13 }, { atom: 14 }] }], nextRelationId: 2 });
    const before = p.doc.getState();
    const undo = p.doc.history().undoDepth;
    // (read gives it, by its ends)
    expect(p.read().relations).toEqual([{ ref: "relation:1", kind: "arrow between atoms", ends: ["atom:13", "atom:14"] }]);
    await p.turn({ command: "delete", ids: ["atom:13"] });
    expect(p.answers()[0]).toEqual({
      ok: true,
      answer: { deleted: ["atom:13"], removed: [{ id: "relation:1", kind: "arrow between atoms", ends: ["atom:13", "atom:14"] }], left: [{ id: "structure:1", smiles: "C1(CCCCC1)[H]" }] },
    });
    expect(p.doc.getState().relations).toEqual([]);
    expect(p.doc.history().undoDepth).toBe(undo + 1);
    expect(p.talking().gone).toMatchObject({ atoms: [13], bonds: [15], relations: [1] });
    expect(p.talking().changes).toBe("Removed an atom and an arrow between atoms, as one undo step.");
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
    expect(p.doc.getState().relations).toEqual([{ id: 1, kind: "link", ends: [{ atom: 13 }, { atom: 14 }] }]);
    expect(p.talking().gone).toBeUndefined();
  });

  it("takes a reaction arrow alone: its words and both compounds' numbers stand", async () => {
    // (A and B, ethanol and a copy of it to the right, numbered 1 and 2; the arrow between them, its words over it)
    const a = ethanol();
    const b: Model = { atoms: a.atoms.map((x) => ({ ...x, id: x.id + 20, x: x.x + 20 })), bonds: a.bonds.map((x) => ({ ...x, id: x.id + 20, a: x.a + 20, b: x.b + 20 })) };
    const p = page(
      { atoms: [...a.atoms, ...b.atoms], bonds: [...a.bonds, ...b.bonds] },
      {
        arrows: [{ id: 1, x: 22, y: 11, angle: 0, length: 6 }],
        nextArrowId: 2,
        captions: [
          { id: 1, x: 22, y: 12.5, text: "NaBH4", arrow: 1 },
          { id: 2, x: 11.5, y: 6, text: "1", of: { atom: 2 }, number: true },
          { id: 3, x: 31.5, y: 6, text: "2", of: { atom: 22 }, number: true },
        ],
        nextCaptionId: 4,
      },
    );
    const captions = p.doc.getState().captions;
    await p.turn({ command: "delete", ids: ["arrow:1"] });
    expect(p.answers()[0]).toEqual({ ok: true, answer: { deleted: ["arrow:1"] } });
    expect(p.doc.getState().arrows).toEqual([]);
    expect(p.doc.getState().captions!.map((x) => [x.id, x.text])).toEqual(captions!.map((x) => [x.id, x.text]));
    expect(p.talking().changes).toBe("Removed an arrow, as one undo step.");
    expect(p.talking().gone).toMatchObject({ atoms: [], arrows: [1], captions: [] });
  });

  it("names what went with a structure: its number, and a carbon left with no bond", async () => {
    // (propane's middle C taken: each methyl left with no bond goes, as for the person - ethanol's O, the number on it, with it)
    const p = page(
      {
        atoms: [...ethanol().atoms, { id: 21, el: "C", ...at(0, -8), r: 0.3 }, { id: 22, el: "C", ...at(c, -8 + L / 2), r: 0.3 }, { id: 23, el: "C", ...at(2 * c, -8), r: 0.3 }],
        bonds: [...ethanol().bonds, { id: 24, a: 21, b: 22, order: 1 }, { id: 25, a: 22, b: 23, order: 1 }],
      },
      { captions: [{ id: 1, x: 12, y: 4, text: "1", of: { atom: 1 }, number: true }], nextCaptionId: 2 },
    );
    await p.turn({ command: "delete", ids: ["atom:22", "structure:1"] });
    const answer = p.answers()[0].answer as Record<string, unknown>;
    expect(answer.deleted).toEqual(["atom:22", "structure:1"]);
    expect(answer.alsoDeleted).toEqual(["atom:21", "atom:23"]);
    expect(answer.removed).toEqual([{ id: "caption:1", words: "1", number: true, of: "structure:1" }]);
    expect(p.doc.getState().model.atoms).toEqual([]);
    expect(p.talking().changes).toBe("Removed 2 structures and a compound number, as one undo step.");
  });

  it("leaves a compound's number with what is left of its structure, on another of its atoms - said as re-tied", async () => {
    const p = page(ethanol(), { captions: [{ id: 1, x: 16, y: 8, text: "1", of: { atom: 3 }, number: true }], nextCaptionId: 2 });
    await p.turn({ command: "delete", ids: ["atom:3"] });
    const answer = p.answers()[0].answer as Record<string, unknown>;
    const now = p.doc.getState().captions!.find((x) => x.id === 1)!;
    expect(now.of).not.toEqual({ atom: 3 });
    expect(answer.retied).toEqual([{ id: "caption:1", words: "1", of: `atom:${(now.of as { atom: number }).atom}` }]);
    expect(answer.removed).toBeUndefined();
  });

  it("says what went of the slides' steps with it: a step whose only thing it was, and one that shows less - and nothing where none did", async () => {
    // (ethanol, and an arrow beside it: one step on each, and one on both)
    const structure = { structure: 1 } as const;
    const arrow = { thing: "arrow" as const, id: 1 };
    const steps = [[structure], [arrow], [structure, arrow]].map((things, i) => ({ id: i + 1, motion: "in" as const, things, start: "click" as const, seconds: 0.5 }));
    const talk = () => page(ethanol(), { arrows: [{ id: 1, x: 40, y: 10, angle: 0, length: 6 }], nextArrowId: 2, slides: [{ id: 1, x: 40, y: 15, w: 160, h: 90, steps }], nextSlideId: 2 });
    const p = talk();
    const before = p.doc.getState().slides;
    await p.turn({ command: "delete", ids: ["arrow:1"] });
    expect(p.answers()[0]).toEqual({ ok: true, answer: { deleted: ["arrow:1"], slideSteps: "1 step of the talk's slides went with what it showed; 1 step of the talk's slides shows less than before" } });
    expect(p.talking().changes).toBe("Changed a slide's step and removed an arrow and a slide's step, as one undo step.");
    expect(p.doc.getState().slides![0].steps!.map((s) => s.things)).toEqual([[structure], [structure]]);
    p.store.getState().keepConversationChanges(p.id);
    p.doc.undo();
    expect(p.doc.getState().slides).toEqual(before);
    // (called at once, not in a turn: the same is said)
    expect(changeTool(() => p.doc.getState(), p.store.getState(), scopeOf(p.doc.getState().conversations![0]), "change", { command: "delete", ids: ["arrow:1"] })).toMatchObject({ ok: true, value: { slideSteps: "1 step of the talk's slides went with what it showed; 1 step of the talk's slides shows less than before" } });
    // (an atom of the structure alone: each step is on what is left of it, and nothing is said)
    const q = talk();
    await q.turn({ command: "delete", ids: ["atom:1"] });
    expect(q.answers()[0]).toMatchObject({ ok: true, answer: { deleted: ["atom:1"] } });
    expect((q.answers()[0].answer as Record<string, unknown>).slideSteps).toBeUndefined();
    expect(q.doc.getState().slides![0].steps!.map((s) => s.things.length)).toEqual([1, 1, 2]);
  });

  it("says nothing went of a step on two structures that become one: it shows both still", () => {
    const step = (things: { structure: number }[]) => ({ slides: [{ id: 1, x: 40, y: 15, w: 160, h: 90, steps: [{ id: 1, motion: "in" as const, things, start: "click" as const, seconds: 0.5 }] }] });
    const two = { atoms: [...ethanol().atoms, { id: 21, el: "C", ...at(0, -8), r: 0.3 }], bonds: ethanol().bonds };
    const blank = createWorkspaceDocument().getState();
    const was = { ...blank, model: two, ...step([{ structure: 1 }, { structure: 21 }]) };
    const joined = { ...blank, model: { ...two, bonds: [...two.bonds, { id: 30, a: 1, b: 21, order: 1 as const }] }, ...step([{ structure: 1 }]) };
    expect(withStepsGone(was, joined, { added: ["bond:30"] })).toEqual({ added: ["bond:30"] });
    expect(withStepsGone(was, { ...joined, model: ethanol() }, {})).toEqual({ slideSteps: "1 step of the talk's slides shows less than before" });
  });

  it("refuses in plain words what it does not delete, naming nothing on the card - the page untouched", async () => {
    const p = page(ethanol());
    const before = p.doc.getState();
    await p.turn(
      { command: "delete", ids: ["atom:3/h"] },
      { command: "delete", ids: ["gap:1-3"] },
      { command: "delete", ids: ["text:1"] },
      { command: "delete", ids: ["atom:40"] },
      { command: "delete", ids: [] },
    );
    const said = p.answers().map((x) => [x.ok, refusalSaid(String(x.answer))]);
    expect(said).toEqual([
      [false, "The H's written in a label go when the label is written anew"],
      [false, "Only whole things are deleted, and a drawing's atoms and bonds"],
      [false, "Only a drawing's atoms, bonds and structures, its arrows, \"+\" signs and words, and a workflow's steps, sets and wires are deleted from here: ask the person to delete the rest"],
      [false, "There is no such object"],
      [false, expect.stringMatching(/^"ids" is a list/)],
    ]);
    for (const [, s] of said) expect(s).not.toMatch(/[a-z]+:\d|\{/);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });
});

describe("a conversation moves", () => {
  it("moves a structure by how far, lit as it waits - its card says so", async () => {
    const p = page(ethanol());
    await p.turn({ command: "move", ids: ["structure:1"], by: { x: 5, y: -2 } });
    expect(p.answers()[0]).toEqual({ ok: true, answer: { moved: ["structure:1"], by: { x: 5, y: -2 } } });
    expect(p.doc.getState().model.atoms.map((a) => [a.id, a.x, a.y])).toEqual(ethanol().atoms.map((a) => [a.id, a.x + 5, a.y - 2]));
    expect(p.talking().lit).toEqual({ atoms: [1, 2, 3], bonds: [4, 5] });
    expect(p.talking().gone).toBeUndefined();
    expect(p.talking().changes).toBe("Moved a structure, as one undo step.");
  });

  it("moves two atoms of a structure, and the H's drawn at the one that says how they lie, though not named; lit with them", async () => {
    // (the CH2 with its O, by a bond: its H's on a wedge and a hash with it, its methyl left)
    const p = page(prochiral());
    await p.turn({ command: "move", ids: ["bond:12"], by: { x: 5, y: -2 } });
    expect(p.answers()[0]).toMatchObject({ ok: true, answer: { moved: ["bond:12"], by: { x: 5, y: -2 } } });
    expect(p.doc.getState().model.atoms.filter((a, i) => a.x !== prochiral().atoms[i].x).map((a) => a.id)).toEqual([1, 3, 4, 5]);
    expect(p.talking().lit!.atoms).toEqual([1, 3, 4, 5]);
  });

  it("refuses to move an atom's H out of the frame with it, though its own place is inside", async () => {
    // (the frame's top at 40: the CH2 would come to just under it, the H above it a little over)
    const p = page(prochiral());
    const before = p.doc.getState();
    await p.turn({ command: "move", ids: ["bond:12"], by: { x: 0, y: 40 - AT.y - L + 1 } });
    expect(p.answers().map((x) => [x.ok, refusalSaid(String(x.answer))])).toEqual([[false, "It would reach outside the frame, or under its card: nothing was moved"]]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });

  it("moves a structure's number with it", async () => {
    const p = page(ethanol(), { captions: [{ id: 1, x: 12, y: 8, text: "1", of: { atom: 2 }, number: true }], nextCaptionId: 2 });
    await p.turn({ command: "move", ids: ["structure:1"], by: { x: 5, y: -2 } });
    expect(p.doc.getState().captions!.map((x) => [x.id, x.x, x.y])).toEqual([[1, 17, 6]]);
  });

  it("says a centre reads the other way, where a substituent is moved across it", async () => {
    // (the methyl from lower left to upper right of C2: its O above, its methyl upper right, its C3 lower right - anticlockwise: S)
    const p = page(pentenol());
    expect(centres(p.read())).toEqual(["atom:1 R"]);
    await p.turn({ command: "move", places: { "atom:2": at(c, L / 2) } });
    expect(p.answers()[0]).toEqual({ ok: true, answer: { moved: ["atom:2"], centres: { "atom:1": "S" } } });
    expect(centres(p.read())).toEqual(["atom:1 S"]);
    expect(p.talking().changes).toBe("Moved an atom, as one undo step.");
  });

  describe("a set's structure, the set's frame as a drag leaves it", () => {
    /** Ethanol, atoms 1 to 3, alone in set 1 - and, with `two`, its copy 20 to the right, atoms 21 to 23, in the set with it - the set's frame fitted, as it stands on a page. */
    const inSet = (two = false) => {
      const a = ethanol();
      const atoms = two ? [...a.atoms, ...a.atoms.map((x) => ({ ...x, id: x.id + 20, x: x.x + 20 }))] : a.atoms;
      const bonds = two ? [...a.bonds, ...a.bonds.map((x) => ({ ...x, id: x.id + 20, a: x.a + 20, b: x.b + 20 }))] : a.bonds;
      const members = [{ structure: [1, 2, 3] }, ...(two ? [{ structure: [21, 22, 23] }] : [])];
      const p = page({ atoms, bonds }, { sets: [{ id: 1, name: "Set 1", x0: 8, y0: 8, x1: two ? 35 : 15, y1: 13, members }], nextWorkflowId: 2 });
      p.store.getState().settleFrames(p.doc.getState());
      return p;
    };
    type Page = ReturnType<typeof inSet>;
    const set = (p: Page) => p.doc.getState().sets![0];
    const frame = (p: Page) => [set(p).x0, set(p).y0, set(p).x1, set(p).y1];
    /** The structure of atoms `first` to `first` + 2, `out` to the right of ethanol's place. */
    const placedAt = (first = 1, out = 0) => ethanol().atoms.map((x) => ({ id: x.id + first - 1, x: x.x + out, y: x.y }));
    /** A person's drag of it by `by` - what the pointer calls, in five moves of it, then let go. */
    const dragged = (p: Page, by: { x: number; y: number }, of = placedAt()) => {
      const down = p.doc.getState();
      for (let k = 1; k <= 5; k++) p.store.getState().moveAtoms(of.map((x) => ({ id: x.id, x: x.x + (by.x * k) / 5, y: x.y + (by.y * k) / 5 })), "drag");
      p.store.getState().settleMove("drag", of.map((x) => x.id));
      p.store.getState().settleFrames(down);
      return p;
    };
    /** The same by a conversation: the structure by how far, or each of its atoms at its place. */
    const ways = (by: { x: number; y: number }, of = placedAt()) => [
      { command: "move", ids: [`structure:${of[0].id}`], by },
      { command: "move", places: Object.fromEntries(of.map((x) => [`atom:${x.id}`, { x: x.x + by.x, y: x.y + by.y }])) },
    ];
    /** What a structure's first atom and a set's corner were moved by from `was` to `now`, as an answer says it. */
    const far = (was: { x: number; y: number }, now: { x: number; y: number }) => ({ x: Math.round((now.x - was.x) * 100) / 100 + 0, y: Math.round((now.y - was.y) * 100) / 100 + 0 });
    /** A copy of ethanol, atoms 21 to 23, `x` to the right of it and `y` up - in set 2, its frame fitted, where `held`. */
    const withCopy = (x: number, y: number, held: boolean) => {
      const p = inSet();
      const a = ethanol();
      p.doc.edit("draw", (d) => ({
        ...d,
        model: { atoms: [...d.model.atoms, ...a.atoms.map((q) => ({ ...q, id: q.id + 20, x: q.x + x, y: q.y + y }))], bonds: [...d.model.bonds, ...a.bonds.map((b) => ({ ...b, id: b.id + 20, a: b.a + 20, b: b.b + 20 }))] },
        ...(held ? { sets: [...d.sets!, { id: 2, name: "Set 2", x0: 9 + x, y0: 9 + y, x1: 14 + x, y1: 12 + y, members: [{ structure: [21, 22, 23] }] }], nextWorkflowId: 3 } : {}),
      }));
      if (held) p.store.getState().settleFrames(p.doc.getState());
      return p;
    };

    it("goes with the only structure it holds, by as much - one undo step, Discard giving both back", async () => {
      const by = { x: 2, y: -1 };
      for (const args of ways(by)) {
        const p = inSet();
        const before = p.doc.getState();
        const undo = p.doc.history().undoDepth;
        await p.turn(args);
        expect(p.answers()[0].ok).toBe(true);
        frame(p).forEach((v, i) => expect(v).toBeCloseTo([before.sets![0].x0 + 2, before.sets![0].y0 - 1, before.sets![0].x1 + 2, before.sets![0].y1 - 1][i], 6));
        expect(set(p)).toEqual(set(dragged(inSet(), by)));
        expect(p.talking().changes).toBe("Moved a structure and a set, as one undo step.");
        expect(p.doc.history().undoDepth).toBe(undo + 1);
        expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
        expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
      }
    });

    it("grows round one of two moved in it, the other side staying", async () => {
      const by = { x: -1, y: 1.5 };
      for (const args of ways(by)) {
        const p = inSet(true);
        const [x0, y0, x1, y1] = frame(p);
        await p.turn(args);
        frame(p).forEach((v, i) => expect(v).toBeCloseTo([x0 - 1, y0, x1, y1 + 1.5][i], 6));
        expect(set(p)).toEqual(set(dragged(inSet(true), by)));
      }
    });

    it("stays where it is, holding nothing, where its only structure is moved out of it", async () => {
      const by = { x: 30, y: 0 };
      for (const args of ways(by)) {
        const p = inSet();
        const was = frame(p);
        await p.turn(args);
        expect(set(p).members).toEqual([]);
        expect(frame(p)).toEqual(was);
        // (said, as a drag shows it: to the model by name, on the card by count)
        expect(p.answers()[0]).toMatchObject({ ok: true, answer: { leftSet: [{ id: "structure:1", set: "set:1" }], emptied: [{ id: "set:1" }] } });
        expect(p.answers()[0].answer).not.toHaveProperty("joinedSet");
        expect(p.talking().changes).toBe("Moved a structure out of a set and left it empty, as one undo step.");
        expect(set(p)).toEqual(set(dragged(inSet(), by)));
      }
    });

    it("loses one of two moved clear out of it, the other still its row - said so, and no set said to be empty", async () => {
      const by = { x: 0, y: 12 };
      const want = dragged(inSet(true), by).doc.getState();
      for (const args of ways(by)) {
        const p = inSet(true);
        await p.turn(args);
        expect(p.doc.getState().sets).toEqual(want.sets);
        expect(set(p).members!.map((m) => ("structure" in m ? m.structure : null))).toEqual([[21, 22, 23]]);
        expect(p.answers()[0].answer).toMatchObject({ leftSet: [{ id: "structure:1", set: "set:1" }] });
        expect(p.answers()[0].answer).not.toHaveProperty("emptied");
        expect(p.talking().changes).toBe("Moved a structure out of a set, as one undo step.");
      }
      // (one moved within it is no row lost or gained: nothing said of it)
      const p = inSet(true);
      await p.turn(ways({ x: -1, y: 1.5 })[0]);
      expect(Object.keys(p.answers()[0].answer as object)).toEqual(["moved", "by"]);
    });

    it("takes in a structure moved into it, as a drag's release does - said so", async () => {
      const by = { x: -20, y: 1 };
      const copy = placedAt(21, 20);
      const want = dragged(withCopy(20, 0, false), by, copy).doc.getState();
      for (const args of ways(by, copy)) {
        const p = withCopy(20, 0, false);
        await p.turn(args);
        expect(p.doc.getState().sets).toEqual(want.sets);
        expect(set(p).members!.flatMap((m) => ("structure" in m ? [m.structure[0]] : [])).sort((x, y) => x - y)).toEqual([1, 21]);
        expect(p.answers()[0].answer).toMatchObject({ joinedSet: [{ id: "structure:21", set: "set:1" }] });
        expect(p.answers()[0].answer).not.toHaveProperty("leftSet");
        expect(p.talking().changes).toBe("Moved a structure into a set, as one undo step.");
      }
    });

    it("hands a structure over to the set it is moved into, and says which is empty then", async () => {
      const by = { x: 20, y: 1 };
      const want = dragged(withCopy(20, 0, true), by).doc.getState();
      for (const args of ways(by)) {
        const p = withCopy(20, 0, true);
        await p.turn(args);
        expect(p.doc.getState().sets).toEqual(want.sets);
        expect(p.answers()[0].answer).toMatchObject({ leftSet: [{ id: "structure:1", set: "set:1" }], joinedSet: [{ id: "structure:1", set: "set:2" }], emptied: [{ id: "set:1" }] });
        expect(p.talking().changes).toBe("Moved a structure from one set to another and left a set empty, as one undo step.");
      }
    });

    it("is said to be empty too where its only structure is deleted", async () => {
      const p = inSet();
      await p.turn({ command: "delete", ids: ["structure:1"] });
      expect(p.answers()[0].answer).toMatchObject({ deleted: ["structure:1"], emptied: [{ id: "set:1" }] });
      expect(p.talking().changes).toBe("Removed a structure and left a set empty, as one undo step.");
    });

    it("eases what it comes to lie over aside, as the drag's release does - the answer saying what, and by how far", async () => {
      // (an ammonia, its N alone, just right of the frame, which no set holds)
      const beside = () => {
        const p = inSet();
        const x1 = set(p).x1;
        p.doc.edit("draw", (d) => ({ ...d, model: { ...d.model, atoms: [...d.model.atoms, { id: 31, el: "N", x: x1 + 1, y: AT.y, r: 0.3 }] } }));
        return p;
      };
      const by = { x: 2, y: 0 };
      const want = dragged(beside(), by).doc.getState();
      const n = (d: WorkspaceDocument) => d.model.atoms.find((a) => a.id === 31)!;
      expect(n(want).x).toBeGreaterThan(n(beside().doc.getState()).x);
      for (const args of ways(by)) {
        const p = beside();
        await p.turn(args);
        expect(p.doc.getState().model).toEqual(want.model);
        expect(p.doc.getState().sets).toEqual(want.sets);
        expect(p.answers()[0]).toMatchObject({ ok: true, answer: { movedAside: [{ id: "structure:31", by: far(n(beside().doc.getState()), n(want)) }] } });
        // (lit with what was named, as what a command moved is)
        expect([...p.talking().lit!.atoms].sort((x, y) => x - y)).toEqual([1, 2, 3, 31]);
      }
    });

    it("keeps its frame clear of a structure put half over it from outside: that is eased off, and said to be", async () => {
      // (the copy, in no set, brought from 20 to the right so that it lies over the frame's right edge, its middle outside)
      const by = { x: -15, y: 0 };
      const copy = placedAt(21, 20);
      const want = dragged(withCopy(20, 0, false), by, copy).doc.getState();
      const first = (d: WorkspaceDocument) => d.model.atoms.find((x) => x.id === 21)!;
      const eased = far({ x: copy[0].x + by.x, y: copy[0].y }, first(want));
      expect(eased.x).toBeGreaterThan(0);
      for (const args of ways(by, copy)) {
        const p = withCopy(20, 0, false);
        const was = frame(p);
        await p.turn(args);
        expect(p.answers()[0]).toMatchObject({ ok: true, answer: { movedAside: [{ id: "structure:21", by: eased }] } });
        expect(p.doc.getState().model).toEqual(want.model);
        expect(p.doc.getState().sets).toEqual(want.sets);
        expect(frame(p)).toEqual(was);
      }
    });

    it("moves another set it grows over clear of it, as the drag's release does - the answer naming the set, not what it holds", async () => {
      const by = { x: 3, y: 0 };
      const want = dragged(withCopy(8, 0, true), by).doc.getState();
      const second = (d: WorkspaceDocument) => ({ x: d.sets![1].x0, y: d.sets![1].y0 });
      const aside = far(second(withCopy(8, 0, true).doc.getState()), second(want));
      expect(aside.y).toBeLessThan(0);
      for (const args of ways(by)) {
        const p = withCopy(8, 0, true);
        await p.turn(args);
        expect(p.doc.getState().sets).toEqual(want.sets);
        expect(p.doc.getState().model).toEqual(want.model);
        expect((p.answers()[0].answer as { movedAside: unknown }).movedAside).toEqual([{ id: "set:2", by: aside }]);
        expect(p.talking().changes).toBe("Moved 2 structures and 2 sets, as one undo step.");
      }
      // (one that holds nothing yet, likewise)
      const p = withCopy(8, 0, true);
      p.doc.edit("empty", (d) => ({ ...d, model: ethanol(), sets: [d.sets![0], { ...d.sets![1], members: [] }] }));
      await p.turn(ways(by)[0]);
      expect((p.answers()[0].answer as { movedAside: unknown }).movedAside).toEqual([{ id: "set:2", by: aside }]);
    });

    it("is fitted by places as read gives them, to a hundredth", async () => {
      const r = (v: number) => Math.round(v * 100) / 100;
      const p = inSet();
      const places = Object.fromEntries(placedAt().map((x) => [`atom:${x.id}`, { x: r(x.x + 2), y: r(x.y - 1) }]));
      const [x0, y0, x1, y1] = frame(p);
      await p.turn({ command: "move", places });
      expect(p.answers()[0].ok).toBe(true);
      frame(p).forEach((v, i) => expect(Math.abs(v - [x0 + 2, y0 - 1, x1 + 2, y1 - 1][i])).toBeLessThan(0.011));
      // (a structure moved, though each of its atoms is a rounding off - out of the set too, straight or turned by a quarter)
      expect(p.talking().changes).toBe("Moved a structure and a set, as one undo step.");
      const about = placedAt()[1];
      const quarter = placedAt().map((x) => ({ id: x.id, x: r(about.x + 30 - (x.y - about.y)), y: r(about.y + (x.x - about.x)) }));
      for (const [of, said] of [
        [placedAt().map((x) => ({ id: x.id, x: r(x.x + 30), y: r(x.y - 1) })), "Moved a structure out of a set and left it empty, as one undo step."],
        [quarter, "Moved a structure out of a set, left it empty and turned a structure, as one undo step."],
      ] as const) {
        const q = inSet();
        await q.turn({ command: "move", places: Object.fromEntries(of.map((x) => [`atom:${x.id}`, { x: x.x, y: x.y }])) });
        expect(q.answers()[0].answer).toMatchObject({ leftSet: [{ id: "structure:1", set: "set:1" }] });
        expect(q.talking().changes).toBe(said);
      }
      // (one atom put a little aside is an atom moved, not its structure)
      const one = page(ethanol());
      await one.turn({ command: "move", places: { "atom:3": { x: r(placedAt()[2].x + 0.01), y: r(placedAt()[2].y) } } });
      expect(one.talking().changes).toBe("Moved an atom, as one undo step.");
    });

    it("moves two sets named in one call at once: each keeps what it holds, though the one is put where the other stood", async () => {
      for (const ids of [
        ["set:1", "set:2"],
        ["set:2", "set:1"],
      ])
        for (const by of [
          { x: 20, y: 0 },
          { x: 20, y: 1 },
        ]) {
          const p = withCopy(20, 0, true);
          const was = p.doc.getState();
          await p.turn({ command: "move", ids, by });
          expect(p.answers()[0].ok).toBe(true);
          expect(Object.keys(p.answers()[0].answer as object)).toEqual(["moved", "by"]);
          const now = p.doc.getState();
          expect(now.sets!.map((b) => b.members!.flatMap((m) => ("structure" in m ? m.structure : [])))).toEqual([
            [1, 2, 3],
            [21, 22, 23],
          ]);
          for (const a of now.model.atoms) expect(far(was.model.atoms.find((x) => x.id === a.id)!, a)).toEqual(by);
          now.sets!.forEach((b, i) => expect(far({ x: was.sets![i].x0, y: was.sets![i].y0 }, { x: b.x0, y: b.y0 })).toEqual(by));
          expect(p.talking().changes).toBe("Moved 2 structures and 2 sets, as one undo step.");
        }
    });

    it("says which piece of a structure cut in the same reply left the set, the rest its row still", async () => {
      // (ethanol cut between its CH2 and its O in one call, the O moved away in the next)
      const cut = inSet();
      await cut.turn({ command: "delete", ids: ["bond:5"] }, { command: "move", ids: ["structure:3"], by: { x: 0, y: 14 } });
      expect(cut.answers()[1].answer).toMatchObject({ leftSet: [{ id: "structure:3", set: "set:1" }] });
      expect(set(cut).members!.map((m) => ("structure" in m ? m.structure : null))).toEqual([[1, 2]]);
      expect(cut.talking().changes).toBe("Moved a structure out of a set and removed a bond, as one undo step.");
    });

    it("is fitted where only its margin reaches past the conversation's frame, that side going no further out", async () => {
      const by = { x: 0.2, y: 0 };
      for (const args of ways(by)) {
        const p = inSet();
        const was = frame(p);
        // (the ethanol whole in the conversation's frame, the set's left margin cut by it)
        p.store.getState().updateConversation(p.id, { frame: { ...FRAME, x0: (was[0] + AT.x) / 2 } });
        await p.turn(args);
        expect(p.answers()[0].ok).toBe(true);
        frame(p).forEach((v, i) => expect(v).toBeCloseTo([was[0] + 0.2, was[1], was[2] + 0.2, was[3]][i], 6));
      }
    });

    it("is not moved where it lies outside the conversation's frame: the move is refused, the page untouched", async () => {
      // (the conversation's frame drawn over the ethanol, the set's middle left of it)
      for (const args of ways({ x: 2, y: 0 }, placedAt(21, 20))) {
        const p = inSet(true);
        p.store.getState().updateConversation(p.id, { frame: { x0: 28, y0: -10, x1: 90, y1: 40 } });
        const before = p.doc.getState();
        await p.turn(args);
        expect(p.answers()[0]).toEqual({ ok: false, answer: OUTSIDE_TOO });
        expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
      }
    });
  });

  it("refuses to move out of the frame, or under its card, in plain words - the page untouched", async () => {
    const p = page(ethanol());
    const before = p.doc.getState();
    await p.turn({ command: "move", ids: ["structure:1"], by: { x: -40, y: 0 } }, { command: "move", ids: ["structure:1"], by: { x: 0, y: 0 } });
    expect(p.answers().map((x) => [x.ok, refusalSaid(String(x.answer))])).toEqual([
      [false, "It would reach outside the frame, or under its card: nothing was moved"],
      [false, "It would not move: nothing was moved"],
    ]);
    // (the model is told the room there is)
    expect(String(p.answers()[0].answer)).toMatch(/Room in the frame: x from -10 to [\d.]+, y from -10 to 40/);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });
});

describe("a conversation turns", () => {
  it("turns the pentenol by 90 degrees, and over: R and E both times, nothing said to read otherwise", async () => {
    const p = page(pentenol());
    await p.turn({ command: "turn", id: "structure:1", angle: 90 });
    expect(p.answers()[0]).toEqual({ ok: true, answer: { turned: "structure:1", angle: 90 } });
    // (a quarter turn anticlockwise about its middle: C2's O, above it, now to its left)
    const atom = (id: number) => p.doc.getState().model.atoms.find((a) => a.id === id)!;
    expect(atom(3).x - atom(1).x).toBeCloseTo(-L, 6);
    expect(atom(3).y - atom(1).y).toBeCloseTo(0, 6);
    expect([centres(p.read()), doubles(p.read())]).toEqual([["atom:1 R"], ["bond:10 E"]]);
    expect(p.talking().changes).toBe("Turned a structure, as one undo step.");
    expect([[...p.talking().lit!.atoms].sort(), [...p.talking().lit!.bonds].sort()]).toEqual([[1, 2, 3, 4, 5, 6], [10, 11, 7, 8, 9]]);
    p.store.getState().keepConversationChanges(p.id);
    await p.turn({ command: "turn", id: "atom:5", over: "left to right" });
    expect(p.answers()[1]).toEqual({ ok: true, answer: { turned: "structure:1", over: "left to right" } });
    expect([centres(p.read()), doubles(p.read())]).toEqual([["atom:1 R"], ["bond:10 E"]]);
    expect(p.talking().changes).toBe("Turned a structure over, as one undo step.");
  });

  it("turns over an arrow between atoms with its structure: its side mirrored, its H pro-R still", async () => {
    const p = page(prochiral(), { relations: [{ id: 1, kind: "link", ends: [{ atom: 4 }, { atom: 3 }], shape: { side: 1 } }], nextRelationId: 2 });
    expect(p.read().relations).toEqual([{ ref: "relation:1", kind: "arrow between atoms", ends: ["atom:4", "atom:3"], which: { "atom:4": "pro-R" } }]);
    await p.turn({ command: "turn", id: "structure:1", over: "top to bottom" });
    expect(p.answers()[0]).toEqual({ ok: true, answer: { turned: "structure:1", over: "top to bottom" } });
    expect(p.doc.getState().relations![0].shape).toMatchObject({ side: -1 });
    expect(p.read().relations![0].which).toEqual({ "atom:4": "pro-R" });
  });

  it("refuses to turn what is not a structure, or out of the frame - the page untouched", async () => {
    // (ethanol lying along the frame's top edge: stood on end, it would reach past it)
    const p = page({ ...ethanol(), atoms: ethanol().atoms.map((a) => ({ ...a, y: a.y + 29 })) });
    const before = p.doc.getState();
    await p.turn({ command: "turn", id: "bond:4", angle: 90 }, { command: "turn", id: "structure:1", angle: 90 }, { command: "turn", id: "structure:2", angle: 90 }, { command: "turn", id: "structure:1" });
    expect(p.answers().map((x) => [x.ok, refusalSaid(String(x.answer))])).toEqual([
      [false, "Only a structure is turned"],
      [false, "It would reach outside the frame, or under its card: nothing was turned"],
      [false, "There is no such object"],
      [false, 'Turn by an angle, or turn over: one of "angle" and "over"'],
    ]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });
});

describe("the card's words for a turn's changes", () => {
  it("counts what changed by what each thing is, never by name", () => {
    const was = { ...createWorkspaceDocument().getState(), model: ethanol() };
    const turned = { ...was, model: { ...was.model, atoms: was.model.atoms.map((a) => ({ ...a, x: 2 * AT.x - a.x, y: a.y })) } };
    expect(changesCounted(was, turned)).toBe("Turned a structure over, as one undo step.");
    const moved = { ...was, model: { ...was.model, atoms: was.model.atoms.map((a) => ({ ...a, x: a.x + 1 })) } };
    expect(changesCounted(was, moved)).toBe("Moved a structure, as one undo step.");
    const relabelled = { ...was, model: { ...was.model, atoms: was.model.atoms.map((a) => (a.id === 3 ? { ...a, el: "N" } : a)), bonds: was.model.bonds.map((b) => (b.id === 4 ? { ...b, order: 2 as const } : b)) } };
    expect(changesCounted(was, relabelled)).toBe("Changed an atom and a bond, as one undo step.");
    // (two things done: said as two, joined as words are)
    const movedLess = { ...moved, model: { ...moved.model, atoms: moved.model.atoms.filter((a) => a.id !== 3), bonds: moved.model.bonds.filter((b) => b.id !== 5) } };
    expect(changesCounted(was, movedLess)).toBe("Moved a structure and removed an atom, as one undo step.");
    expect(changesCounted(was, was)).toBe("Changed the page, as one undo step.");
  });

  it("counts a set moved where it took something in on its way, its frame grown - and none where one side of its frame stayed", () => {
    const e = ethanol();
    const other = e.atoms.map((a) => ({ ...a, id: a.id + 20, x: a.x + 30 }));
    const bonds = [...e.bonds, ...e.bonds.map((b) => ({ ...b, id: b.id + 20, a: b.a + 20, b: b.b + 20 }))];
    const [box, rows] = [{ x0: 8, x1: 15, y0: 8, y1: 13 }, [{ structure: [1, 2, 3] }]];
    const was = { ...createWorkspaceDocument().getState(), model: { atoms: [...e.atoms, ...other], bonds }, sets: [{ id: 1, ...box, members: rows }] };
    const now = (x0: number) => ({ ...was, model: { ...was.model, atoms: [...e.atoms.map((a) => ({ ...a, x: a.x + 25 })), ...other] }, sets: [{ id: 1, ...box, x0, x1: 45, members: [...rows, { structure: [21, 22, 23] }] }] });
    expect(changesCounted(was, now(33))).toBe("Added a row to a set and moved a structure and a set, as one undo step.");
    expect(changesCounted(was, now(8))).toBe("Added a row to a set and moved a structure, as one undo step.");
    // (a picture let go, on the page still; and gone from it)
    const picture = { id: 4, x: 0, y: 0 } as unknown as NonNullable<WorkspaceDocument["pictures"]>[number];
    const held = { ...was, pictures: [picture], sets: [{ id: 1, ...box, members: [...rows, { picture: 4 }] }] };
    const letGo = { ...held, sets: was.sets };
    expect(changesCounted(held, letGo)).toBe("Took a row out of a set, as one undo step.");
    expect(changesCounted(held, { ...letGo, pictures: [] })).toBe("Changed the page, as one undo step.");
    // (two moved, one of them out of its set; and one out of a set another keeps, one into it)
    const far = (ids: number[], by: number) => ({ ...was.model, atoms: was.model.atoms.map((a) => (ids.includes(a.id) ? { ...a, y: a.y + by } : a)) });
    const loose = { ...was, model: far([1, 2, 3, 21, 22, 23], 20), sets: [{ id: 1, ...box, members: [] }] };
    expect(changesCounted(was, loose)).toBe("Moved a structure, moved another structure out of a set and left it empty, as one undo step.");
    const swapped = { ...loose, sets: [{ id: 1, ...box, members: [{ structure: [21, 22, 23] }] }] };
    expect(changesCounted(was, swapped)).toBe("Moved a structure out of a set and moved another structure into a set, as one undo step.");
  });

  it("counts the rows a set there was gained - never one it held whose atoms changed - as it counts a set added", () => {
    const frame = { x0: 0, x1: 10, y0: 0, y1: 10 };
    const was = { ...createWorkspaceDocument().getState(), model: ethanol(), sets: [{ id: 1, ...frame, members: [{ structure: [1, 2, 3] }, { molecule: 7 }] }, { id: 2, ...frame, members: [] }] };
    // (set 1: ethanol, its atoms renamed in part, held still - and a picture; set 2: a molecule)
    const grown = { ...was, sets: [{ ...was.sets[0], members: [{ structure: [1, 2, 9] }, { molecule: 7 }, { picture: 4 }] }, { ...was.sets[1], members: [{ molecule: 8 }] }] };
    expect(changesCounted(was, grown)).toBe("Added 2 rows to 2 sets, as one undo step.");
    const one = { ...was, sets: [{ ...was.sets[0], members: [...was.sets[0].members, { picture: 4 }] }, was.sets[1]] };
    expect(changesCounted(was, one)).toBe("Added a row to a set, as one undo step.");
    // (a set made with its rows: the set alone)
    // (a structure of the page taken in or let go without being moved itself; two sets emptied, one or both taken by a step)
    const none = { ...was, sets: was.sets.map((b) => ({ ...b, members: [] })) };
    expect(changesCounted(none, was)).toBe("Added 2 rows to a set, as one undo step.");
    expect(changesCounted(was, none)).toBe("Took a row out of a set and left a set empty, as one undo step.");
    const both = { ...was, sets: [{ ...was.sets[0], members: [{ structure: [1, 2, 3] }] }, { ...was.sets[1], members: [{ structure: [1, 2, 3] }] }] };
    const wires = (sets: number[]) => sets.map((set, k) => ({ id: k + 1, from: { set }, to: { step: 9, port: "set" } }));
    const wired = (sets: number[]) => changesCounted({ ...both, wires: wires(sets) }, { ...none, wires: wires(sets) });
    expect(wired([1])).toBe("Took 2 rows out of 2 sets and left 2 sets empty, though a step runs on one of them, as one undo step.");
    expect(wired([1, 2])).toBe("Took 2 rows out of 2 sets and left 2 sets empty, though a step runs on them, as one undo step.");
    const made = { ...was, sets: [...was.sets, { id: 3, ...frame, members: [{ picture: 4 }] }] };
    expect(changesCounted(was, made)).toBe("Added a set, as one undo step.");
  });
});
