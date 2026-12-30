import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { setConnectionMaker } from "./connections";
import { scriptedModel } from "./scripted";
import { callTool } from "./tools";
import { scopeOf, toolsFor, type ModelReply } from "./turn";
import { changeTool } from "./table";

const AT = { x: 10, y: 10 };
const c = L * Math.cos(Math.PI / 6);
const at = (x: number, y: number) => ({ x: AT.x + x, y: AT.y + y });

/**
 * Propan-1-ol drawn as a zigzag about (10, 10): C3 (atom 1), C2 (2), C1 (3), its O (4) - the O up and right of C1, across C1-C2 from C3,
 * or (`cis`) straight down from C1, on C3's side.
 */
function propanol(cis = false): Model {
  return {
    atoms: [
      { id: 1, el: "C", ...at(0, 0), r: 0.3 },
      { id: 2, el: "C", ...at(c, L / 2), r: 0.3 },
      { id: 3, el: "C", ...at(2 * c, 0), r: 0.3 },
      { id: 4, el: "O", ...(cis ? at(2 * c, -L) : at(3 * c, L / 2)), r: 0.3 },
    ],
    bonds: [
      { id: 5, a: 1, b: 2, order: 1 },
      { id: 6, a: 2, b: 3, order: 1 },
      { id: 7, a: 3, b: 4, order: 1 },
    ],
  };
}

/** 2,2-Dimethylpropan-1-ol: a carbon (atom 1) with four carbons on it - three methyls (2, 3, 4) and C1 (5), with its O (6). */
function neopentanol(): Model {
  return {
    atoms: [
      { id: 1, el: "C", ...at(0, 0), r: 0.3 },
      { id: 2, el: "C", ...at(-L, 0), r: 0.3 },
      { id: 3, el: "C", ...at(0, L), r: 0.3 },
      { id: 4, el: "C", ...at(0, -L), r: 0.3 },
      { id: 5, el: "C", ...at(L, 0), r: 0.3 },
      { id: 6, el: "O", ...at(L + c, L / 2), r: 0.3 },
    ],
    bonds: [
      { id: 7, a: 1, b: 2, order: 1 },
      { id: 8, a: 1, b: 3, order: 1 },
      { id: 9, a: 1, b: 4, order: 1 },
      { id: 10, a: 1, b: 5, order: 1 },
      { id: 11, a: 5, b: 6, order: 1 },
    ],
  };
}

/** Cyclohexane, a regular hexagon about (10, 10): atoms 1 to 6, bond 7 + i from atom i + 1 to the next. */
function cyclohexane(): Model {
  const atoms = [0, 1, 2, 3, 4, 5].map((k) => ({ id: k + 1, el: "C", ...at(L * Math.cos((k * Math.PI) / 3), L * Math.sin((k * Math.PI) / 3)), r: 0.3 }));
  return { atoms, bonds: atoms.map((a, i) => ({ id: 7 + i, a: a.id, b: atoms[(i + 1) % 6].id, order: 1 as const })) };
}

/**
 * (E)-pent-3-en-2-ol drawn, bonds 1.8 long, y up, about (10, 10): C2 (atom 1) with its O (3) above it, its methyl (2) lower left and
 * C3 (4) lower right, C3=C4 (bond 10) drawn trans - (E). Bond 8, C2 to its O, drawn as `o` (a plain line, unless said): a wedge there,
 * narrow at C2, makes C2 (R); a hashed wedge, (S). On a page with a conversation whose frame holds it, that may propose changes.
 */
function page(replies: readonly ModelReply[], o: Partial<Bond> = {}, frame = { x0: 0, y0: 0, x1: 60, y1: 40 }, drawing?: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({
    ...doc.getState(),
    model: drawing ?? {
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
        { id: 8, a: 1, b: 3, order: 1, ...o },
        { id: 9, a: 1, b: 4, order: 1 },
        { id: 10, a: 4, b: 5, order: 2 },
        { id: 11, a: 5, b: 6, order: 1 },
      ],
    },
    nextId: 20,
  });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(frame)!;
  // (its frame where it is said to be: one put down is put clear of what lies on the page)
  store.getState().updateConversation(id, { frame, rights: { read: true, propose: true } });
  setConnectionMaker(() => scriptedModel(replies));
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const read = () => (callTool(doc.getState(), scopeOf(conversation()), { tool: "read", args: { id: "structure:1" } }) as { ok: true; value: Read }).value;
  /** What the conversation's tool answered, in turn. */
  const answers = () => conversation().said.flatMap((s) => (s.by === "tool" ? [{ ok: s.ok, answer: s.answer }] : []));
  return { doc, store, id, read, answers, change: (args: Record<string, unknown>) => changeTool(() => doc.getState(), store.getState(), scopeOf(conversation()), "change", { command: "set", ...args }) };
}

/** A `change set` call. */
const set = (args: Record<string, unknown>) => ({ tool: "change", args: { command: "set", ...args } });

type Read = { smiles: string; atoms: { ref: string; rs?: string; label?: string }[]; bonds: { ref: string; order: number; drawn?: string; narrow?: string; ez?: string }[] };
const doubles = (r: Read) => r.bonds.flatMap((b) => (b.ez ? [`${b.ref} ${b.ez}`] : []));
const placed = (m: Model) => m.atoms.map((a) => [a.id, a.x, a.y]);
const centres = (r: Read) => r.atoms.flatMap((a) => (a.rs ? [`${a.ref} ${a.rs}`] : []));
const asked = (args: Record<string, unknown>): ModelReply[] => [{ text: "", calls: [set(args)] }, { text: "Done." }];

afterEach(() => setConnectionMaker(() => null));

describe("a conversation changes one bond or one atom of a drawing where it is", () => {
  it("draws one bond a wedge, narrow at the end named - C2 then (R) - and moves nothing else: every atom's place and id, every other bond, as they were", async () => {
    const { doc, store, id, read, answers } = page(asked({ id: "bond:8", drawn: "wedge", narrow: "atom:1" }));
    const before = doc.getState().model;
    expect(centres(read())).toEqual([]);
    const steps = doc.steps().back.length;
    await store.getState().sendToConversation(id, "Draw the OH toward me");
    const after = doc.getState().model;
    // (every atom where it was, by the same id - the same objects: none touched)
    expect(after.atoms).toEqual(before.atoms);
    expect(after.atoms.every((a, i) => a === before.atoms[i])).toBe(true);
    expect(after.bonds.filter((b) => b.id !== 8)).toEqual(before.bonds.filter((b) => b.id !== 8));
    expect(after.bonds.find((b) => b.id === 8)).toEqual({ id: 8, a: 1, b: 3, order: 1, stereo: "up", narrow: 1 });
    expect(answers()).toEqual([{ ok: true, answer: { id: "bond:8", drawn: "wedge", narrow: "atom:1", centres: { "atom:1": "R" } } }]);
    // (the known answer: (R,E)-pent-3-en-2-ol)
    expect(centres(read())).toEqual(["atom:1 R"]);
    expect(read().smiles).toBe("C[C@@H](O)/C=C/C");
    expect(read().bonds.find((b) => b.ref === "bond:8")).toMatchObject({ drawn: "wedge", narrow: "atom:1" });
    // (one step, the conversation's, waiting to be kept, the bond lit)
    expect(doc.steps().back.length).toBe(steps + 1);
    expect(doc.steps().back[0].by).toMatch(/^a conversation/);
    expect(store.getState().talking[id]).toMatchObject({ changed: expect.stringMatching(/^conversation:/), lit: { atoms: [1, 3], bonds: [8] } });
  });

  it("draws a hashed wedge there - C2 then (S) - a wedge's narrow end, not named, where a wedge freshly drawn has it", async () => {
    const { store, id, read, answers } = page(asked({ id: "bond:8", drawn: "hashed wedge" }));
    await store.getState().sendToConversation(id, "Draw the OH away from me");
    expect(answers()).toEqual([{ ok: true, answer: { id: "bond:8", drawn: "hashed wedge", narrow: "atom:1", centres: { "atom:1": "S" } } }]);
    expect(centres(read())).toEqual(["atom:1 S"]);
    expect(read().smiles).toBe("C[C@H](O)/C=C/C");
  });

  it("turns a wedge to a hashed wedge narrow where it was, and a wedge back to a plain line - C2 then none", async () => {
    const turned = page(asked({ id: "bond:8", drawn: "hashed wedge" }), { stereo: "up", narrow: 1 });
    await turned.store.getState().sendToConversation(turned.id, "Turn it");
    expect(turned.doc.getState().model.bonds.find((b) => b.id === 8)).toMatchObject({ stereo: "down", narrow: 1 });
    expect(centres(turned.read())).toEqual(["atom:1 S"]);
    const plain = page(asked({ id: "bond:8", drawn: "plain" }), { stereo: "up", narrow: 1 });
    await plain.store.getState().sendToConversation(plain.id, "Undraw it");
    expect(plain.answers()).toEqual([{ ok: true, answer: { id: "bond:8", drawn: "plain", centres: { "atom:1": "none" } } }]);
    expect(plain.doc.getState().model.bonds.find((b) => b.id === 8)?.stereo).toBe("none");
    expect(centres(plain.read())).toEqual([]);
  });

  it("writes one atom's label as the person types one: the OH an NH2, in its place, by its id - C2 still (R)", async () => {
    const { doc, store, id, read, answers } = page(asked({ id: "atom:3", label: "NH2" }), { stereo: "up", narrow: 1 });
    const before = doc.getState().model;
    await store.getState().sendToConversation(id, "Make it the amine");
    const after = doc.getState().model;
    expect(answers()).toEqual([{ ok: true, answer: { id: "atom:3", label: "NH2" } }]);
    expect(after.atoms.map((a) => [a.id, a.x, a.y])).toEqual(before.atoms.map((a) => [a.id, a.x, a.y]));
    expect(after.atoms.find((a) => a.id === 3)?.el).toBe("N");
    expect(after.bonds).toEqual(before.bonds);
    expect(read().atoms.find((a) => a.ref === "atom:3")?.label).toBe("NH2");
    expect(centres(read())).toEqual(["atom:1 R"]);
    expect(read().smiles).toBe("C[C@@H](N)/C=C/C");
    expect(store.getState().talking[id].lit).toEqual({ atoms: [3], bonds: [] });
  });

  it("refuses what lies outside its frame as what is not there - nothing changed, no change set", async () => {
    const { doc, store, id, answers } = page(asked({ id: "bond:8", drawn: "wedge" }), {}, { x0: 30, y0: 0, x1: 90, y1: 40 });
    const before = doc.getState().model;
    await store.getState().sendToConversation(id, "Wedge it");
    expect(answers()).toEqual([{ ok: false, answer: "There is no such object" }]);
    expect(doc.getState().model).toBe(before);
    expect(store.getState().talking[id].changed).toBeUndefined();
    expect(store.getState().talking[id].lit).toBeUndefined();
  });

  it("refuses, saying why, what it cannot draw so - and changes nothing", () => {
    const { doc, change } = page([], { stereo: "up", narrow: 1 });
    const before = doc.getState().model;
    expect(change({ id: "atom:40", label: "OH" })).toEqual({ ok: false, why: "There is no such object" });
    expect(change({ id: "bond:40", drawn: "wedge" })).toEqual({ ok: false, why: "There is no such object" });
    expect(change({ id: "bond:10", drawn: "wedge" })).toMatchObject({ ok: false, why: expect.stringContaining("The C-C bond is double: only a single bond is drawn as a wedge") });
    expect(change({ id: "bond:8", drawn: "wedge", narrow: "atom:4" })).toEqual({ ok: false, why: '"narrow" is an end of the bond. Name one, atom:1 or atom:3: {"command": "set", "id": "bond:8", "drawn": "wedge", "narrow": "atom:1"}' });
    expect(change({ id: "bond:7", drawn: "plain", narrow: "atom:1" })).toEqual({ ok: false, why: 'Only a wedge or a hashed wedge has a narrow end: leave "narrow" out' });
    expect(change({ id: "bond:8", drawn: "wedge" })).toEqual({ ok: false, why: "The C-O bond is drawn so already: nothing was changed" });
    expect(change({ id: "bond:8", drawn: "toString" })).toMatchObject({ ok: false, why: expect.stringContaining('"drawn" is one of "plain", "wedge", "hashed wedge"') });
    expect(change({ id: "atom:3/h", label: "OD" })).toEqual({ ok: false, why: `The H's written in a label are set with their atom. Set it on atom:3: {"command": "set", "id": "atom:3", "label": "..."}` });
    expect(change({ id: "atom:3", label: "CH2C" })).toMatchObject({ ok: false, why: expect.stringContaining('Meno reads "CH2C" as neither an element nor a group it knows') });
    // (nor one that is two compounds: both ways to write it are said)
    expect(change({ id: "atom:3", label: "Ph2PO" })).toMatchObject({ ok: false, why: "Ph2PO may be OPPh2 or P(O)Ph2: write the one meant" });
    expect(change({ id: "atom:3", label: "O" })).toEqual({ ok: false, why: "The O is labelled so already: nothing was changed" });
    expect(change({ id: "atom:3", label: "OH" })).toEqual({ ok: false, why: "The O has the H's its bonds leave it: nothing was changed" });
    expect(change({ id: "structure:1", label: "OH" })).toMatchObject({ ok: false, why: expect.stringContaining('"label" is set on an atom. ') });
    expect(change({ id: "atom:3", order: "double" })).toEqual({ ok: false, why: '"order" is set on a bond. Name one as read gives it: {"command": "set", "id": "bond:7", "order": "double"}' });
    expect(change({ id: "bond:8" })).toMatchObject({ ok: false, why: expect.stringContaining("Set one thing at a time") });
    expect(change({ id: "bond 8" })).toMatchObject({ ok: false, why: expect.stringContaining("That is not a name Meno gives. ") });
    expect(doc.getState().model).toBe(before);
  });

  it("a label its atom's bonds do not leave room for is refused, saying so, and one they do is written", () => {
    // (propan-1-ol: atom 1 at its end, atom 2 between two bonds)
    const { doc, change } = page([], {}, undefined, propanol());
    const before = doc.getState().model;
    expect(change({ id: "atom:1", label: "MeOH" })).toEqual({ ok: false, why: "MeOH is a compound, not a group: the C has bonds, and a label on it is what is bonded there" });
    expect(change({ id: "atom:1", label: "NH3" })).toEqual({ ok: false, why: "NH3 takes this bond only as NH3+: set the label NH3+" });
    expect(change({ id: "atom:1", label: "NMe3" })).toEqual({ ok: false, why: "NMe3 takes this bond only as NMe3+: set the label NMe3+" });
    expect(change({ id: "atom:1", label: "NMe3+" })).toMatchObject({ ok: true });
    doc.undo();
    expect(change({ id: "atom:1", label: "CHOH" })).toEqual({ ok: false, why: "CHOH takes two bonds, and the C has one: add the atom after it first, then set the label" });
    expect(change({ id: "atom:2", label: "NHBoc" })).toEqual({ ok: false, why: 'The C was not labelled NHBoc: it would read "Too many bonds: a valence of 4, where nitrogen takes at most 3."' });
    expect(change({ id: "atom:2", label: "SPh" })).toEqual({ ok: false, why: 'The C was not labelled SPh: it would read "SPh does not fit its bonds: a valence of 3, where sulfur takes 2, 4 or 6."' });
    expect(doc.getState().model).toBe(before);
    expect(change({ id: "atom:1", label: "NHBoc" })).toMatchObject({ ok: true });
    expect(change({ id: "atom:2", label: "CHNH2" })).toMatchObject({ ok: true });
  });

  it("is offered only where the conversation may propose changes, and refused otherwise", async () => {
    expect(toolsFor({ rights: { read: true, propose: true } }).map((t) => t.name)).toContain("change");
    expect(toolsFor({ rights: { read: true, propose: false } }).map((t) => t.name)).not.toContain("change");
    expect(toolsFor({ rights: { read: true, propose: true } }).find((t) => t.name === "change")?.does).toContain('"label"');
    const { doc, store, id, answers } = page(asked({ id: "bond:8", drawn: "wedge" }));
    store.getState().updateConversation(id, { rights: { read: true, propose: false } });
    const before = doc.getState().model;
    await store.getState().sendToConversation(id, "Wedge it");
    expect(answers()).toEqual([{ ok: false, answer: "This conversation may not propose changes: \"May propose changes there\" is off. The person turns it on in the column, which a double-click on the conversation's card or tab opens" }]);
    expect(doc.getState().model).toBe(before);
  });

  it("makes its changes one step with the turn's others: Discard takes back all of them, Keep lets them be - the light going either way", async () => {
    const both = page([{ text: "", calls: [set({ id: "bond:8", drawn: "wedge", narrow: "atom:1" }), set({ id: "atom:6", label: "OMe" })] }, { text: "Done." }]);
    const before = both.doc.getState().model;
    await both.store.getState().sendToConversation(both.id, "Wedge it, and make the end a methoxy");
    expect(both.store.getState().talking[both.id].lit).toEqual({ atoms: [1, 3, 6], bonds: [8] });
    expect(both.doc.getState().model.atoms.find((a) => a.id === 6)?.el).toBe("OMe");
    expect(both.store.getState().discardConversationChanges(both.id)).toBe("dropped");
    expect(both.doc.getState().model).toEqual(before);
    expect(both.store.getState().talking[both.id].lit).toBeUndefined();
    const kept = page(asked({ id: "bond:8", drawn: "wedge" }));
    await kept.store.getState().sendToConversation(kept.id, "Wedge it");
    kept.store.getState().keepConversationChanges(kept.id);
    expect(kept.store.getState().talking[kept.id]).toMatchObject({ changed: undefined, lit: undefined });
    expect(kept.doc.getState().model.bonds.find((b) => b.id === 8)?.stereo).toBe("up");
    // (and undo, the person's, takes it back as it would any step)
    kept.doc.undo();
    expect(kept.doc.getState().model.bonds.find((b) => b.id === 8)?.stereo).toBeUndefined();
  });
});

describe("a conversation changes one bond's order where it is", () => {
  it("makes pent-3-en-2-ol's C=C single, then double again: the same (E), the same ids, no atom moved - one change set, lit", async () => {
    const { doc, store, id, read, answers } = page([{ text: "", calls: [set({ id: "bond:10", order: "single" }), set({ id: "bond:10", order: "double" })] }, { text: "Done." }]);
    const before = doc.getState().model;
    expect(doubles(read())).toEqual(["bond:10 E"]);
    expect(read().smiles).toBe("CC(O)/C=C/C");
    const steps = doc.steps().back.length;
    await store.getState().sendToConversation(id, "Saturate it, and put it back");
    expect(answers()).toEqual([
      { ok: true, answer: { id: "bond:10", order: "single" } },
      { ok: true, answer: { id: "bond:10", order: "double", ez: "E" } },
    ]);
    const after = doc.getState().model;
    expect(after.atoms.every((a, i) => a === before.atoms[i])).toBe(true);
    expect(after.bonds.map((b) => [b.id, b.a, b.b, b.order])).toEqual(before.bonds.map((b) => [b.id, b.a, b.b, b.order]));
    expect(doubles(read())).toEqual(["bond:10 E"]);
    expect(read().smiles).toBe("CC(O)/C=C/C");
    expect(doc.steps().back.length).toBe(steps + 1);
    expect(store.getState().talking[id]).toMatchObject({ changed: expect.stringMatching(/^conversation:/), lit: { atoms: [4, 5], bonds: [10] } });
    // (made single alone: pentan-2-ol, no E or Z, every atom the same)
    const single = page([]);
    const was = single.doc.getState().model.atoms;
    expect(single.change({ id: "bond:10", order: "single" })).toEqual({ ok: true, value: { id: "bond:10", order: "single" }, lit: { atoms: [4, 5], bonds: [10] } });
    expect(single.read().smiles).toBe("CC(O)CCC");
    expect(doubles(single.read())).toEqual([]);
    expect(single.doc.getState().model.atoms).toBe(was);
  });

  it("makes propan-1-ol's C1-C2 double: prop-1-en-1-ol, (E) drawn trans, (Z) drawn cis - its H's following, no atom moved", async () => {
    for (const [cis, ez, smiles] of [
      [false, "E", "C/C=C/O"],
      [true, "Z", "C/C=C\\O"],
    ] as const) {
      const { doc, change, read } = page([], {}, undefined, propanol(cis));
      const before = doc.getState().model;
      expect(read().smiles).toBe("CCCO");
      expect(change({ id: "bond:6", order: "double" })).toEqual({ ok: true, value: { id: "bond:6", order: "double", ez }, lit: { atoms: [2, 3], bonds: [6] } });
      expect(placed(doc.getState().model)).toEqual(placed(before));
      expect(doubles(read())).toEqual([`bond:6 ${ez}`]);
      expect(read().smiles).toBe(smiles);
    }
  });

  it("says a label that shows its H's where it reads otherwise now: propan-1-ol's C-O made double, propanal - the OH an O", () => {
    const { change, read } = page([], {}, undefined, propanol());
    expect(read().atoms.find((a) => a.ref === "atom:4")?.label).toBe("OH");
    expect(change({ id: "bond:7", order: "double" })).toEqual({ ok: true, value: { id: "bond:7", order: "double", ez: "none", labels: { "atom:4": "O" } }, lit: { atoms: [3, 4], bonds: [7] } });
    expect(read().smiles).toBe("CCC=O");
  });

  it("says neither E nor Z for a double bond made in a small ring: cyclohexene", () => {
    const { change, read } = page([], {}, undefined, cyclohexane());
    expect(change({ id: "bond:7", order: "double" })).toEqual({ ok: true, value: { id: "bond:7", order: "double", ez: "none" }, lit: { atoms: [1, 2], bonds: [7] } });
    expect(read().smiles).toBe("C1=CCCCC1");
  });

  it("refuses a double bond at a carbon with four bonds already, and a bond outside the frame - the page untouched", async () => {
    const four = page(asked({ id: "bond:10", order: "double" }), {}, undefined, neopentanol());
    const before = four.doc.getState().model;
    await four.store.getState().sendToConversation(four.id, "Make it an alkene");
    expect(four.answers()).toEqual([{ ok: false, answer: 'The C-C bond was not made double: one of its two C\'s would read "Too many bonds: a valence of 5, where carbon takes at most 4.". That is atom:1, whose bonds read gives: {"id": "structure:1"}' }]);
    expect(four.doc.getState().model).toBe(before);
    expect(four.store.getState().talking[four.id].changed).toBeUndefined();
    const out = page(asked({ id: "bond:10", order: "single" }), {}, { x0: 30, y0: 0, x1: 90, y1: 40 });
    const was = out.doc.getState().model;
    await out.store.getState().sendToConversation(out.id, "Saturate it");
    expect(out.answers()).toEqual([{ ok: false, answer: "There is no such object" }]);
    expect(out.doc.getState().model).toBe(was);
  });

  it("makes a bond between two d-block metals quadruple, and reads it so", () => {
    const { doc, change, read } = page([], {}, undefined, {
      atoms: [
        { id: 1, el: "Re", ...at(0, 0), r: 0.3 },
        { id: 2, el: "Re", ...at(L, 0), r: 0.3 },
      ],
      bonds: [{ id: 7, a: 1, b: 2, order: 3 }],
    });
    expect(change({ id: "bond:7", order: "quadruple" })).toMatchObject({ ok: true, value: { id: "bond:7", order: "quadruple" } });
    expect(doc.getState().model.bonds[0]).toMatchObject({ order: 3, quadruple: true });
    expect(change({ id: "bond:7", order: "quadruple" })).toEqual({ ok: false, why: "The Re-Re bond is quadruple already: nothing was changed" });
    expect(change({ id: "bond:7", drawn: "wedge" })).toMatchObject({ ok: false, why: expect.stringContaining("The Re-Re bond is quadruple: only a single bond is drawn as a wedge") });
    expect(read()).toMatchObject({ smiles: "[Re]$[Re]", bonds: [{ ref: "bond:7", order: 4, drawn: "quadruple bond" }] });
    expect(change({ id: "bond:7", order: "triple" })).toMatchObject({ ok: true, value: { id: "bond:7", order: "triple" } });
    expect(doc.getState().model.bonds[0]).not.toHaveProperty("quadruple", true);
  });

  it("refuses, saying why, an order it cannot set so", () => {
    const { doc, change, store } = page([]);
    const before = doc.getState().model;
    expect(change({ id: "bond:10", order: "double" })).toEqual({ ok: false, why: "The C-C bond is double already: nothing was changed" });
    expect(change({ id: "bond:10", order: "aromatic" })).toEqual({
      ok: false,
      why: '"order" is one of "single", "double", "triple", "quadruple" - Meno draws no aromatic bond of its own: an aromatic ring is drawn in single and double bonds, each made so: {"command": "set", "id": "bond:7", "order": "double"}',
    });
    expect(change({ id: "bond:10", order: "quadruple" })).toEqual({ ok: false, why: "The C-C bond was not made quadruple: Meno draws a quadruple bond only between two d-block metals" });
    expect(change({ id: "bond:10", order: 4 })).toMatchObject({ ok: false, why: expect.stringContaining('"order" is one of') });
    expect(change({ id: "bond:8", order: "double", drawn: "wedge" })).toMatchObject({ ok: false, why: expect.stringContaining("one thing at a time") });
    expect(change({ id: "bond:10", drawn: "wedge" })).toEqual({ ok: false, why: 'The C-C bond is double: only a single bond is drawn as a wedge - make it single first, {"command": "set", "id": "bond:10", "order": "single"}' });
    expect(doc.getState().model).toBe(before);
    // (an atom that stands for a group: its H's written in its label, its bond's order kept)
    store.getState().writeLabel([6], "OMe");
    const labelled = doc.getState().model;
    expect(change({ id: "bond:11", order: "double" })).toEqual({ ok: false, why: 'OMe is a group: its H\'s are written in its label, so a bond to it keeps its order. Write the label anew first: {"command": "set", "id": "atom:6", "label": "..."}' });
    expect(doc.getState().model).toBe(labelled);
  });
});
