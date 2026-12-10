import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond } from "../store/types";
import { setConnectionMaker } from "./connections";
import { scriptedModel } from "./scripted";
import { callTool } from "./tools";
import { scopeOf, toolsFor, type ModelReply } from "./turn";
import { CHANGE_TOOLS, changeTool } from "./change";

const AT = { x: 10, y: 10 };

/**
 * (E)-pent-3-en-2-ol drawn, bonds 1.8 long, y up, about (10, 10): C2 (atom 1) with its O (3) above it, its methyl (2) lower left and
 * C3 (4) lower right, C3=C4 (bond 10) drawn trans - (E). Bond 8, C2 to its O, drawn as `o` (a plain line, unless said): a wedge there,
 * narrow at C2, makes C2 (R); a hashed wedge, (S). On a page with a conversation whose frame holds it, that may propose changes.
 */
function page(replies: readonly ModelReply[], o: Partial<Bond> = {}, frame = { x0: 0, y0: 0, x1: 60, y1: 40 }) {
  const c = L * Math.cos(Math.PI / 6);
  const doc = createWorkspaceDocument();
  const at = (x: number, y: number) => ({ x: AT.x + x, y: AT.y + y });
  doc.reset({
    ...doc.getState(),
    model: {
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
    nextId: 12,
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
  return { doc, store, id, read, answers, change: (args: Record<string, unknown>) => changeTool(() => doc.getState(), store.getState(), scopeOf(conversation()), "change", args) };
}

type Read = { smiles: string; atoms: { ref: string; rs?: string; label?: string }[]; bonds: { ref: string; drawn?: string; narrow?: string }[] };
const centres = (r: Read) => r.atoms.flatMap((a) => (a.rs ? [`${a.ref} ${a.rs}`] : []));
const asked = (args: Record<string, unknown>): ModelReply[] => [{ text: "", calls: [{ tool: "change", args }] }, { text: "Done." }];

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
    expect(answers()).toEqual([{ ok: true, answer: { id: "bond:8", drawn: "wedge", narrow: "atom:1" } }]);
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
    expect(answers()).toEqual([{ ok: true, answer: { id: "bond:8", drawn: "hashed wedge", narrow: "atom:1" } }]);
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
    expect(plain.answers()).toEqual([{ ok: true, answer: { id: "bond:8", drawn: "plain" } }]);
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
    expect(change({ id: "bond:10", drawn: "wedge" })).toEqual({ ok: false, why: "bond:10 is not a plain single bond: only a single bond is drawn wedge here" });
    expect(change({ id: "bond:8", drawn: "wedge", narrow: "atom:4" })).toEqual({ ok: false, why: '"narrow" is an end of bond:8: atom:1 or atom:3' });
    expect(change({ id: "bond:7", drawn: "plain", narrow: "atom:1" })).toEqual({ ok: false, why: 'Only a wedge or a hashed wedge has a narrow end: leave "narrow" out' });
    expect(change({ id: "bond:8", drawn: "wedge" })).toEqual({ ok: false, why: "bond:8 is drawn so already: nothing was changed" });
    expect(change({ id: "bond:8", drawn: "toString" })).toMatchObject({ ok: false, why: expect.stringContaining('"drawn" is one of "plain", "wedge", "hashed wedge"') });
    expect(change({ id: "atom:3/h", label: "OD" })).toEqual({ ok: false, why: `atom:3/h names the H's written in a label: change the atom's label, {"id": "atom:3", "label"}` });
    expect(change({ id: "atom:3", label: "CH2CH2" })).toMatchObject({ ok: false, why: expect.stringContaining('Meno reads "CH2CH2" as neither an element nor a group it knows') });
    expect(change({ id: "atom:3", label: "O" })).toEqual({ ok: false, why: "atom:3 is labelled so already: nothing was changed" });
    expect(change({ id: "structure:1" })).toMatchObject({ ok: false, why: expect.stringContaining("Only a bond or an atom is changed in place") });
    expect(change({ id: "bond 8" })).toMatchObject({ ok: false, why: expect.stringContaining("Not a name:") });
    expect(doc.getState().model).toBe(before);
  });

  it("is offered only where the conversation may propose changes, and refused otherwise", async () => {
    expect(toolsFor({ rights: { read: true, propose: true } }).map((t) => t.name)).toContain("change");
    expect(toolsFor({ rights: { read: true, propose: false } }).map((t) => t.name)).not.toContain("change");
    expect(CHANGE_TOOLS.change).toContain('"label": "OH"');
    const { doc, store, id, answers } = page(asked({ id: "bond:8", drawn: "wedge" }));
    store.getState().updateConversation(id, { rights: { read: true, propose: false } });
    const before = doc.getState().model;
    await store.getState().sendToConversation(id, "Wedge it");
    expect(answers()).toEqual([{ ok: false, answer: "This conversation may not propose changes: the person has not let it" }]);
    expect(doc.getState().model).toBe(before);
  });

  it("makes its changes one step with the turn's others: Discard takes back all of them, Keep lets them be - the light going either way", async () => {
    const both = page([{ text: "", calls: [{ tool: "change", args: { id: "bond:8", drawn: "wedge", narrow: "atom:1" } }, { tool: "change", args: { id: "atom:6", label: "OMe" } }] }, { text: "Done." }]);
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
