/**
 * A conversation's `grow` (docs/CONVERSATIONS.md, *To grow a group or a ring*): known answers, each through the page's own path - the
 * scripted model calling the command as a model's reply would, nothing sent anywhere. What grows is what the Space-twice field grows
 * there typed the same (utils/grow): a methyl and a phenyl on an atom, a ring fused on a bond - on the side the field takes with no
 * pointer - lit, one change set with the turn's others; refused where the field refuses, in its words, and where it would reach past
 * the frame.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { identityOfDrawn } from "../chem/identityOf";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { grow, putGrown } from "../utils/grow";
import { setConnectionMaker } from "./connections";
import { PAST_THE_FRAME } from "./reach";
import { refusalSaid } from "./said";
import { scriptedModel } from "./scripted";
import { NO_SUCH } from "./tools";

const c = L * Math.cos(Math.PI / 6);
const FRAME = { x0: -10, y0: -10, x1: 60, y1: 40 };

/** Ethanol about (10, 10): its methyl C (1), CH2 (2), O (3); bonds 4 (C-C) and 5 (C-O). Ethanol again (11-15) outside the frame. */
const drawing = (): Model => ({
  atoms: [
    { id: 1, el: "C", x: 10, y: 10, r: 0.3 },
    { id: 2, el: "C", x: 10 + c, y: 10 + L / 2, r: 0.3 },
    { id: 3, el: "O", x: 10 + 2 * c, y: 10, r: 0.3 },
    { id: 11, el: "C", x: 200, y: 10, r: 0.3 },
    { id: 12, el: "C", x: 200 + c, y: 10 + L / 2, r: 0.3 },
    { id: 13, el: "O", x: 200 + 2 * c, y: 10, r: 0.3 },
  ],
  bonds: [
    { id: 4, a: 1, b: 2, order: 1 },
    { id: 5, a: 2, b: 3, order: 1 },
    { id: 14, a: 11, b: 12, order: 1 },
    { id: 15, a: 12, b: 13, order: 1 },
  ],
});

/** A page holding `model`, with a conversation over FRAME that may read and propose. */
function page(model: Model = drawing()) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 100 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  store.getState().updateConversation(id, { frame: FRAME, rights: { read: true, propose: true } });
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const answers = () => conversation().said.flatMap((s) => (s.by === "tool" ? [{ ok: s.ok, answer: s.answer as never }] : []));
  /** One turn: one reply calling `grow` with each of `args`, then words. */
  const turn = async (...args: { id: string; group: string }[]) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls: args.map((a) => ({ tool: "change", args: { command: "grow", ...a } })) }, { text: "Done." }]));
    await store.getState().sendToConversation(id, "Go.");
  };
  return { doc, store, id, answers, turn, talking: () => store.getState().talking[id], model: () => doc.getState().model };
}

/** The page as the person sees it: all but what was said, and the counters of names. */
const pageOf = (d: WorkspaceDocument) => Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)));

/** The atoms of `model` holding `atom`, and their bonds: one structure, as drawn. */
function structureOf(model: Model, atom: number): Model {
  const ids = new Set([atom]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const b of model.bonds)
      if (ids.has(b.a) !== ids.has(b.b)) {
        ids.add(ids.has(b.a) ? b.b : b.a);
        grew = true;
      }
  }
  return { atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => ids.has(b.a)) };
}
/** Whether the structure holding `atom` is the compound `smiles` names - a known answer written by hand - by Meno's identity of each. */
const isCompound = (model: Model, atom: number, smiles: string) => identityOfDrawn(structureOf(model, atom)).text === identityOfDrawn(drawnFromSmiles(smiles)).text;

/** The same text grown at the same place by the field's own call on a page of its own: its model after (utils/grow `grow`, `putGrown`). */
function fieldsOwn(on: { atom: number } | { bond: number }, text: string): Model {
  const p = page();
  const grown = grow(p.model(), on, text);
  if (grown.ok) putGrown(p.store.getState(), grown.edit);
  return p.model();
}

afterEach(() => setConnectionMaker(() => null));

describe("a conversation grows a group or a ring at one place, as the Space-twice field does", () => {
  it("a methyl on ethanol's CH3 carbon: propan-1-ol - the new atom named, lit with the atom it hangs on, the page the field's", async () => {
    const p = page();
    const before = p.model();
    await p.turn({ id: "atom:1", group: "C" });
    expect(p.answers()).toEqual([{ ok: true, answer: { id: "structure:1", smiles: "C(CO)C", mappedSmiles: "[CH2:1]([CH2:2][OH:3])[CH3:100]", added: ["atom:100"] } }]);
    expect(isCompound(p.model(), 1, "CCCO")).toBe(true);
    expect(p.talking().lit).toEqual({ atoms: [1, 100], bonds: [101] });
    expect(p.model()).toEqual(fieldsOwn({ atom: 1 }, "C"));
    // (no atom it did not grow moved or renamed)
    for (const a of before.atoms) expect(p.model().atoms.find((x) => x.id === a.id)).toEqual(a);
  });

  it("a phenyl on the same carbon, as Ph and as a SMILES with its \"*\": 3-phenylpropan-1-ol, six new carbons, drawn out", async () => {
    for (const group of ["Ph", "*c1ccccc1"]) {
      const p = page();
      await p.turn({ id: "atom:1", group });
      const a = p.answers()[0];
      expect(a.ok).toBe(true);
      expect((a.answer as { added: string[] }).added).toHaveLength(6);
      expect(isCompound(p.model(), 1, "OCCc1ccccc1")).toBe(true);
      expect(p.model()).toEqual(fieldsOwn({ atom: 1 }, group));
    }
  });

  it("a six on ethanol's C-C: cyclohexanol, the bond kept as a side - on the side the field takes with no pointer", async () => {
    const p = page();
    const before = p.model();
    await p.turn({ id: "bond:4", group: "6" });
    expect(p.answers()[0]).toMatchObject({ ok: true, answer: { id: "structure:1", added: ["atom:100", "atom:101", "atom:102", "atom:103"] } });
    expect(isCompound(p.model(), 1, "OC1CCCCC1")).toBe(true);
    expect(p.model().bonds.find((b) => b.id === 4)).toEqual(before.bonds.find((b) => b.id === 4));
    expect(p.model()).toEqual(fieldsOwn({ bond: 4 }, "6"));
    // (the ring on the side of the bond away from the O: the side the bonds at its ends crowd less, as the field takes it with no pointer)
    const [a, b, o] = [1, 2, 3].map((id) => p.model().atoms.find((x) => x.id === id)!);
    const side = (q: { x: number; y: number }) => Math.sign((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x));
    for (const id of [100, 101, 102, 103]) expect(side(p.model().atoms.find((x) => x.id === id)!)).toBe(-side(o));
  });

  it("a five with ethanol's CH2 in it, as \"spiro 5\": 1-methylcyclopentan-1-ol - four new carbons, both ends on the one atom, as the field draws it", async () => {
    const p = page();
    await p.turn({ id: "atom:2", group: "spiro 5" });
    expect(p.answers()[0]).toMatchObject({ ok: true, answer: { id: "structure:1", added: ["atom:100", "atom:101", "atom:102", "atom:103"] } });
    expect(isCompound(p.model(), 1, "CC1(O)CCCC1")).toBe(true);
    expect(p.model()).toEqual(fieldsOwn({ atom: 2 }, "spiro 5"));
  });

  it("two in one turn, one change set: Discard gives the page back; Keep, then the person's undo, too", async () => {
    const p = page();
    const was = pageOf(p.doc.getState());
    await p.turn({ id: "atom:1", group: "C" }, { id: "atom:3", group: "Ph" });
    expect(p.answers().map((a) => a.ok)).toEqual([true, true]);
    expect(isCompound(p.model(), 1, "CCCOc1ccccc1")).toBe(true);
    expect(p.talking().changes).toBe("Added 7 atoms, as one undo step.");
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(pageOf(p.doc.getState())).toEqual(was);
    const q = page();
    await q.turn({ id: "atom:1", group: "C" }, { id: "atom:3", group: "Ph" });
    q.store.getState().keepConversationChanges(q.id);
    expect(q.talking()).toMatchObject({ changed: undefined, lit: undefined });
    q.doc.undo();
    expect(pageOf(q.doc.getState())).toEqual(was);
  });
});

describe("grow refused: nothing changed, said why", () => {
  it.each([
    [{ id: "bond:4", group: "Ph" }, 'Only a ring is fused on a bond, as "6"', 'Only a ring is fused on a bond, as "6". To join "Ph" by a bond of its own, name one of the bond\'s atoms: {"command": "grow", "id": "atom:1", "group": "Ph"}'],
    [{ id: "atom:1", group: "xyz" }, '"xyz" is not a group, an element or a SMILES with "*"', null],
    [{ id: "atom:1", group: "21" }, "A ring's size is a whole number from 3 to 20, not 21", null],
    [{ id: "atom:1", group: "**C" }, 'Mark where it is attached with one "*"', null],
    [{ id: "atom:3", group: "spiro 5" }, "O has no room for two more bonds: nothing was changed", null],
    [{ id: "atom:1/h", group: "C" }, "A group grows on an atom, a ring on an atom or a bond", null],
    [{ id: "atom:11", group: "C" }, NO_SUCH, NO_SUCH],
    [{ id: "bond:14", group: "6" }, NO_SUCH, NO_SUCH],
  ])("%o: %s", async (args, said, whole) => {
    const p = page();
    const before = p.doc.getState();
    await p.turn(args);
    const [a] = p.answers();
    expect(a.ok).toBe(false);
    expect(refusalSaid(String(a.answer))).toBe(said);
    if (whole) expect(a.answer).toBe(whole);
    expect(p.doc.getState().model).toBe(before.model);
  });

  it("an atom with no room for another bond: the field's words - a carbon of four bonds, for a group and for a ring fused at it", async () => {
    const q: Model = {
      atoms: [{ id: 1, el: "C", x: 10, y: 10, r: 0.3 }, ...[0, 1, 2, 3].map((k) => ({ id: 2 + k, el: "C", x: 10 + L * Math.cos((k * Math.PI) / 2), y: 10 + L * Math.sin((k * Math.PI) / 2), r: 0.3 }))],
      bonds: [0, 1, 2, 3].map((k) => ({ id: 6 + k, a: 1, b: 2 + k, order: 1 as const })),
    };
    for (const args of [
      { id: "atom:1", group: "OMe" },
      { id: "bond:6", group: "6" },
    ]) {
      const p = page(q);
      await p.turn(args);
      expect(p.answers()).toEqual([{ ok: false, answer: "C has no room for another bond: nothing was changed" }]);
      expect(p.model()).toEqual(q);
    }
  });

  it("a ring by an atom of another structure, one that runs out of the frame: never joined to it - refused on the bond, turned clear on the atom", async () => {
    // (where a six fused on ethanol's C-C puts a corner, on the bond's one side with room - the O is on the other - an atom of a chain)
    const grown = grow(drawing(), { bond: 4 }, "6");
    if (!grown.ok || !("ring" in grown.edit)) throw new Error("not grown");
    const corner = grown.edit.ring.atoms[1];
    const reaching: Model = {
      atoms: [...drawing().atoms, { id: 21, el: "C", x: corner.x, y: corner.y, r: 0.3 }, { id: 22, el: "C", x: corner.x, y: 80, r: 0.3 }],
      bonds: [...drawing().bonds, { id: 23, a: 21, b: 22, order: 1 }],
    };
    const p = page(reaching);
    await p.turn({ id: "bond:4", group: "6" });
    expect(p.answers()).toEqual([{ ok: false, answer: "there is no free place for it here: nothing was changed" }]);
    expect(p.model()).toEqual(reaching);
    const q = page(reaching);
    await q.turn({ id: "atom:1", group: "6" });
    expect(q.answers()[0].ok).toBe(true);
    expect(isCompound(q.model(), 1, "OCCC1CCCCC1")).toBe(true);
    expect(structureOf(q.model(), 21).atoms.map((a) => a.id)).toEqual([21, 22]);
  });

  it("what would grow past the frame: refused, and nothing changed", async () => {
    // (ethanol at the frame's left edge, its CH3 carbon's bond out pointing out of it)
    const edge: Model = {
      atoms: [
        { id: 1, el: "C", x: -9, y: 10, r: 0.3 },
        { id: 2, el: "C", x: -9 + c, y: 10 + L / 2, r: 0.3 },
        { id: 3, el: "O", x: -9 + 2 * c, y: 10, r: 0.3 },
      ],
      bonds: [
        { id: 4, a: 1, b: 2, order: 1 },
        { id: 5, a: 2, b: 3, order: 1 },
      ],
    };
    const p = page(edge);
    await p.turn({ id: "atom:1", group: "Ph" });
    expect(p.answers()).toEqual([{ ok: false, answer: PAST_THE_FRAME }]);
    expect(p.model()).toEqual(edge);
  });
});
