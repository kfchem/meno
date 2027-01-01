/**
 * A conversation's `rewrite` (docs/CONVERSATIONS.md, *To rewrite a structure*): known answers, each through the page's own path - the
 * scripted model calling the command as a model's reply would, nothing sent anywhere. Every configuration the form states kept as it
 * states it: an inverted centre reads the other way, its own wedge turned, no other mark touched; a group swapped keeps the arrangement,
 * its R or S following the new priorities. Every atom kept by its name and in its place; what a SMILES does not write kept where
 * untouched; drawn H's kept where their atom still carries them; what went with it by the page's rules named.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { identity } from "../../../../lib/chem/identity";
import { stepsOf } from "../../../../testing/steps";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { degrees, narrowEnd } from "../chem/drawing";
import { identityOfDrawn } from "../chem/identityOf";
import { readingOf } from "../configuration/changes";
import { keptFrom, withKept } from "../configuration/kept";
import { setConnectionMaker } from "./connections";
import { mappedSmiles } from "./mapped";
import { rewritten } from "./rewriteDraft";
import { refusalSaid } from "./said";
import { scriptedModel } from "./scripted";
import { callTool } from "./tools";
import { scopeOf } from "./turn";

const AT = { x: 10, y: 10 };
const c = L * Math.cos(Math.PI / 6);
const at = (x: number, y: number) => ({ x: AT.x + x, y: AT.y + y });
const FRAME = { x0: -10, y0: -10, x1: 90, y1: 40 };
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more });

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
  bonds: [bond(7, 1, 2), bond(8, 1, 3, { stereo: "up" }), bond(9, 1, 4), bond(10, 4, 5, { order: 2 }), bond(11, 5, 6)],
});

/**
 * 1-(methylamino)ethanol drawn as the pentenol is: C1 (atom 1) with its O (3) above it on a wedge, its methyl (2) lower left and its
 * NHMe's N (4) lower right. O, then N, then C: R. Its OH made NH2, the NHMe ranks first, the NH2 second - the same arrangement, S.
 */
const hemiaminal = (): Model => ({
  atoms: [
    { id: 2, el: "C", ...at(-c, -L / 2), r: 0.3 },
    { id: 1, el: "C", ...at(0, 0), r: 0.3 },
    { id: 3, el: "O", ...at(0, L), r: 0.3 },
    { id: 4, el: "N", ...at(c, -L / 2), r: 0.3 },
    { id: 5, el: "C", ...at(2 * c, 0), r: 0.3 },
  ],
  bonds: [bond(6, 1, 2), bond(7, 1, 3, { stereo: "up" }), bond(8, 1, 4), bond(9, 4, 5)],
});

/**
 * Ethanol's CH2 drawn with both H's (chem/hydrogensSaid.test.ts): C1 (1), its methyl C (2) down left, its O (3) down right, H 4 straight
 * up on a wedge - pro-R - and H 5 up right on a hash.
 */
const prochiral = (): Model => ({
  atoms: [
    { id: 1, el: "C", ...at(0, 0), r: 0.3 },
    { id: 2, el: "C", ...at(-c, -L / 2), r: 0.3 },
    { id: 3, el: "O", ...at(c, -L / 2), r: 0.3 },
    { id: 4, el: "H", ...at(0, L), r: 0.3 },
    { id: 5, el: "H", ...at(c, L / 2), r: 0.3 },
  ],
  bonds: [bond(11, 1, 2), bond(12, 1, 3), bond(13, 1, 4, { stereo: "up" }), bond(14, 1, 5, { stereo: "down" })],
});

/** Ethanol about (10, 10): its methyl C (1), CH2 (2), O (3); bonds 4 (C-C) and 5 (C-O). */
const ethanol = (dx = 0, id0 = 0): Model => ({
  atoms: [
    { id: id0 + 1, el: "C", ...at(dx, 0), r: 0.3 },
    { id: id0 + 2, el: "C", ...at(dx + c, L / 2), r: 0.3 },
    { id: id0 + 3, el: "O", ...at(dx + 2 * c, 0), r: 0.3 },
  ],
  bonds: [bond(id0 + 4, id0 + 1, id0 + 2), bond(id0 + 5, id0 + 2, id0 + 3)],
});

type Read = {
  smiles: string;
  mappedSmiles: string;
  atoms: { ref: string; rs?: string; label?: string }[];
  bonds: { ref: string; ez?: string; drawn?: string; narrow?: string }[];
  notInSmiles?: string[];
  relations?: { ref: string; kind: string; ends: string[]; which?: Record<string, string> }[];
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
  const rewrite = (smiles: string, name = "structure:1") => turn({ command: "rewrite", id: name, smiles });
  const talking = () => store.getState().talking[id];
  const model_ = () => doc.getState().model;
  const atom = (n: number) => model_().atoms.find((a) => a.id === n);
  const bondOf = (n: number) => model_().bonds.find((b) => b.id === n);
  return { doc, store, id, answers, read, turn, rewrite, talking, model: model_, atom, bond: bondOf };
}

/** The page as the person sees it: all but what was said, and the counters of names. */
const pageOf = (d: WorkspaceDocument) => Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)));
const centres = (r: Read) => r.atoms.flatMap((a) => (a.rs ? [`${a.ref} ${a.rs}`] : []));
/** Whether the structure holding `atom` on `d` is the compound `smiles` names, by Meno's own identity - what it keeps of its configuration included. */
function isCompound(d: WorkspaceDocument, atoms: readonly number[], smiles: string) {
  const mine = new Set(atoms);
  const part = { atoms: d.model.atoms.filter((a) => mine.has(a.id)), bonds: d.model.bonds.filter((b) => mine.has(b.a) && mine.has(b.b)) };
  return identityOfDrawn(part).text === identity(smilesInput(smiles) as never).text;
}
/** Each kept atom of `before` where it was, by the same id. */
function keptInPlace(before: Model, after: Model, except: readonly number[] = []) {
  const now = new Map(after.atoms.map((a) => [a.id, a]));
  for (const a of before.atoms) if (!except.includes(a.id)) expect([a.id, now.get(a.id)?.x, now.get(a.id)?.y]).toEqual([a.id, a.x, a.y]);
}
/** Bond `id` of `m` as drawn: its ends and its marks - a wedge's narrow end where it is drawn, said or not - nothing kept of its configuration. */
const marks = (m: Model, id: number) => {
  const b = m.bonds.find((x) => x.id === id);
  return b ? { a: b.a, b: b.b, order: b.order, stereo: b.stereo, narrow: b.stereo ? narrowEnd(b, degrees(m.bonds)) : undefined, display: b.display } : b;
};

afterEach(() => setConnectionMaker(() => null));

describe("read gives a structure's mapped SMILES, ready to edit", () => {
  it("maps each atom by its name, a drawn H as its own atom, a label standing for a group as [*:n]", () => {
    expect(page(pentenol()).read().mappedSmiles).toBe("[CH3:2][C@@H:1]([OH:3])/[CH:4]=[CH:5]/[CH3:6]");
    expect(mappedSmiles(prochiral())).toMatch(/\[H:4\]/);
    expect(mappedSmiles(prochiral())).toMatch(/\[H:5\]/);
    const ome = { ...ethanol(), atoms: ethanol().atoms.map((a) => (a.id === 3 ? { ...a, el: "OMe" } : a)) };
    expect(mappedSmiles(ome)).toBe("[CH3:1][CH2:2][*:3]");
  });
});

describe("a conversation rewrites a structure in place", () => {
  it("makes the pentenol's OH a mesylate: every old atom where it was by its name, the wedge as drawn, C2 still R - lit as it waits", async () => {
    const p = page(pentenol());
    const before = p.model();
    const mapped = p.read().mappedSmiles;
    await p.rewrite(mapped.replace("[OH:3]", "[O:3]S(C)(=O)=O"));
    const a = p.answers()[0];
    expect(a.ok).toBe(true);
    expect(a.answer).toMatchObject({ id: "structure:1", added: ["atom:100", "atom:101", "atom:102", "atom:103"] });
    expect((a.answer as Record<string, unknown>).marked).toBeUndefined();
    expect((a.answer as Record<string, unknown>).centres).toBeUndefined();
    keptInPlace(before, p.model());
    for (const b of before.bonds) expect(marks(p.model(), b.id)).toEqual(marks(before, b.id));
    expect(isCompound(p.doc.getState(), p.model().atoms.map((x) => x.id), "C[C@@H](OS(C)(=O)=O)/C=C/C")).toBe(true);
    expect(centres(p.read())).toEqual(["atom:1 R"]);
    // (lit: the O the group hangs on, and the group; the card counts it)
    expect(p.talking().lit).toEqual({ atoms: [3, 100, 101, 102, 103], bonds: [104, 105, 106, 107] });
    expect(p.talking().changes).toBe("Added 4 atoms, as one undo step.");
    // (its mapped SMILES given back, ready for the next)
    expect((a.answer as { mappedSmiles: string }).mappedSmiles).toBe(p.read().mappedSmiles);
  });

  it("inverts the centre: reads S, its own wedge turned the other way and no other mark touched", async () => {
    const p = page(pentenol());
    const before = p.model();
    await p.rewrite(p.read().mappedSmiles.replace("@@", "@"));
    expect(p.answers()[0]).toMatchObject({ ok: true, answer: { id: "structure:1", marked: ["atom:1"], centres: { "atom:1": "S" } } });
    expect(centres(p.read())).toEqual(["atom:1 S"]);
    expect(isCompound(p.doc.getState(), [1, 2, 3, 4, 5, 6], "C[C@H](O)/C=C/C")).toBe(true);
    keptInPlace(before, p.model());
    expect(marks(p.model(), 8)).toEqual({ ...marks(before, 8), stereo: "down" });
    for (const b of before.bonds.filter((x) => x.id !== 8)) expect(marks(p.model(), b.id)).toEqual(marks(before, b.id));
    expect(p.talking().lit).toEqual({ atoms: [1, 3], bonds: [8] });
    expect(p.talking().changes).toBe("Changed a bond, as one undo step.");
    // (what the page keeps of its configuration is what it now states: S, in the same step)
    expect(p.atom(1)!.config).toBeDefined();
    // (discarded: the page as it was; kept and undone by the person: so too)
    const was = pageOf(page(pentenol()).doc.getState());
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(pageOf(p.doc.getState())).toEqual(was);
  });

  it("makes the OH an NH2: the arrangement kept, still R - O and N both rank first", async () => {
    const p = page(pentenol());
    await p.rewrite(p.read().mappedSmiles.replace("[OH:3]", "[NH2:3]"));
    expect(p.answers()[0].ok).toBe(true);
    expect((p.answers()[0].answer as Record<string, unknown>).marked).toBeUndefined();
    expect(isCompound(p.doc.getState(), [1, 2, 3, 4, 5, 6], "C[C@@H](N)/C=C/C")).toBe(true);
    expect(centres(p.read())).toEqual(["atom:1 R"]);
    expect(marks(p.model(), 8)).toEqual(marks(pentenol(), 8));
  });

  it("makes the hemiaminal's OH an NH2: the arrangement kept, its label following the new priorities - R, now S, and said", async () => {
    const p = page(hemiaminal());
    expect(centres(p.read())).toEqual(["atom:1 R"]);
    const mapped = p.read().mappedSmiles;
    const form = mapped.replace("[OH:3]", "[NH2:3]");
    await p.rewrite(form);
    expect(p.answers()[0]).toMatchObject({ ok: true, answer: { centres: { "atom:1": "S" } } });
    expect((p.answers()[0].answer as Record<string, unknown>).marked).toBeUndefined();
    expect(centres(p.read())).toEqual(["atom:1 S"]);
    expect(marks(p.model(), 7)).toEqual(marks(hemiaminal(), 7));
    // (the same arrangement as written: the form's own order of neighbours, the maps taken off)
    expect(isCompound(p.doc.getState(), [1, 2, 3, 4, 5], form.replace(/:\d+\]/g, "]"))).toBe(true);
  });

  it("gives the structure its new name where the atom it was named by goes, and names each atom deleted", async () => {
    const p = page(ethanol());
    await p.rewrite("[CH3:2][OH:3]");
    expect(p.answers()[0]).toMatchObject({ ok: true, answer: { id: "structure:2", was: "structure:1", smiles: "CO", deleted: ["atom:1"] } });
    expect(p.talking().gone).toMatchObject({ atoms: [1], bonds: [4] });
    keptInPlace(ethanol(), p.model(), [1]);
  });

  it("keeps a label standing for a group, given back as [*:n]; adds a ring where it is written", async () => {
    const ome = { ...pentenol(), atoms: pentenol().atoms.map((a) => (a.id === 3 ? { ...a, el: "OMe" } : a)) };
    const p = page(ome);
    const mapped = p.read().mappedSmiles;
    expect(mapped).toContain("[*:3]");
    await p.rewrite(mapped.replace("[CH3:6]", "[CH2:6]C1CC1"));
    expect(p.answers()[0]).toMatchObject({ ok: true, answer: { added: ["atom:100", "atom:101", "atom:102"] } });
    expect(p.atom(3)).toEqual(ome.atoms.find((a) => a.id === 3));
    expect(centres(p.read())).toEqual(centres(page(ome).read()));
    keptInPlace(ome, p.model());
  });
});

describe("what goes with a rewrite, and what stays", () => {
  it("keeps an arrow between atoms whose ends are kept: the same name, the same ends", async () => {
    const p = page(pentenol(), { relations: [{ id: 1, kind: "link", ends: [{ atom: 1 }, { atom: 5 }] }], nextRelationId: 2 });
    await p.rewrite(p.read().mappedSmiles.replace("[OH:3]", "[O:3]S(C)(=O)=O"));
    expect(p.answers()[0].ok).toBe(true);
    expect((p.answers()[0].answer as Record<string, unknown>).removed).toBeUndefined();
    expect(p.doc.getState().relations).toEqual([{ id: 1, kind: "link", ends: [{ atom: 1 }, { atom: 5 }] }]);
  });

  it("takes an arrow whose end is left out - named as removed - and nothing else", async () => {
    const p = page(pentenol(), { relations: [{ id: 1, kind: "link", ends: [{ atom: 6 }, { atom: 3 }] }], nextRelationId: 2 });
    await p.rewrite("[CH3:2][C@@H:1]([OH:3])[CH:4]=[CH2:5]");
    expect(p.answers()[0]).toMatchObject({ ok: true, answer: { deleted: ["atom:6"], removed: [{ id: "relation:1", kind: "arrow between atoms", ends: ["atom:6", "atom:3"] }] } });
    expect(p.doc.getState().relations).toEqual([]);
    expect(p.talking().gone).toMatchObject({ atoms: [6], bonds: [11], relations: [1] });
    keptInPlace(pentenol(), p.model(), [6]);
    expect(centres(p.read())).toEqual(["atom:1 R"]);
  });

  it("keeps the drawn H's where their atom still has them - their names, their places, the arrow on one - the methyl made ethyl", async () => {
    const plain = { ...prochiral(), bonds: prochiral().bonds.map(({ stereo: _s, ...b }) => b) };
    const p = page(plain, { relations: [{ id: 1, kind: "link", ends: [{ atom: 4 }, { atom: 3 }], shape: { side: 1 } }], nextRelationId: 2 });
    expect(p.read().mappedSmiles).toMatch(/\[H:4\].*\[H:5\]|\[H:5\].*\[H:4\]/);
    // (the H's left out, as a model writes the CH2 it means: they stay, being two)
    await p.rewrite("C[CH2:2][CH2:1][OH:3]");
    expect(p.answers()[0]).toMatchObject({ ok: true, answer: { added: ["atom:100"] } });
    keptInPlace(plain, p.model());
    for (const b of plain.bonds) expect(marks(p.model(), b.id)).toEqual(marks(plain, b.id));
    expect(p.doc.getState().relations).toEqual([{ id: 1, kind: "link", ends: [{ atom: 4 }, { atom: 3 }], shape: { side: 1 } }]);
  });

  it("refuses to guess which of two drawn H's an atom put in their place takes - nothing changed", async () => {
    const plain = { ...prochiral(), bonds: prochiral().bonds.map(({ stereo: _s, ...b }) => b) };
    const p = page(plain);
    const before = p.doc.getState();
    await p.rewrite("[CH3:2][CH:1](Cl)[OH:3]");
    expect(p.answers().map((x) => [x.ok, refusalSaid(String(x.answer))])).toEqual([[false, "Say which drawn H stays"]]);
    expect(String(p.answers()[0].answer)).toContain("[H:4]");
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
    // (said which: it stays where it was, and the other goes)
    await p.rewrite("[CH3:2][C:1]([H:4])(Cl)[OH:3]");
    expect(p.answers()[1]).toMatchObject({ ok: true, answer: { deleted: ["atom:5"], added: ["atom:100"] } });
    expect(p.atom(4)).toEqual(plain.atoms[3]);
    keptInPlace(plain, p.model(), [5]);
  });

  it("refuses to change what is beside H's drawn on wedges, whose pro-R and pro-S a SMILES does not write - nothing changed", async () => {
    // (the methyl made F would make the H on the wedge, pro-R, pro-S: said to the model as read's, to change with set)
    const p = page(prochiral(), { relations: [{ id: 1, kind: "link", ends: [{ atom: 4 }, { atom: 3 }], shape: { side: 1 } }], nextRelationId: 2 });
    expect(p.read().relations![0].which).toEqual({ "atom:4": "pro-R" });
    expect(p.read().notInSmiles).toEqual(["atom:1"]);
    const before = p.doc.getState();
    await p.rewrite("[F:2][CH2:1][OH:3]");
    expect(p.answers().map((x) => [x.ok, refusalSaid(String(x.answer))])).toEqual([[false, "It would change stereo a SMILES does not write: nothing was changed"]]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });

  it("keeps a compound's number with the structure, on another of its atoms where its own goes - and the same words", async () => {
    const p = page(pentenol(), { captions: [{ id: 1, x: 22, y: 6, text: "2", of: { atom: 6 }, number: true }], nextCaptionId: 2 });
    await p.rewrite("[CH3:2][C@@H:1]([OH:3])[CH:4]=[CH2:5]");
    const answer = p.answers()[0].answer as Record<string, unknown>;
    expect(p.answers()[0].ok).toBe(true);
    const now = p.doc.getState().captions!.find((x) => x.id === 1)!;
    expect([now.text, now.number]).toEqual(["2", true]);
    expect(now.of).not.toEqual({ atom: 6 });
    expect(answer.retied).toEqual([{ id: "caption:1", words: "2", of: `atom:${(now.of as { atom: number }).atom}` }]);
    expect(answer.removed).toBeUndefined();
  });

  it("keeps a PDF row's sources with its structure", async () => {
    const sources = [{ at: `pdf:${"a".repeat(64)}/1/0.1,0.1,0.3,0.3`, label: "2" }];
    const p = page(pentenol(), { sets: [{ id: 1, x0: 2, y0: 2, x1: 30, y1: 20, members: [{ structure: [1, 2, 3, 4, 5, 6], record: { sources } }] }], nextWorkflowId: 2 });
    await p.rewrite(p.read().mappedSmiles.replace("[OH:3]", "[O:3]C(C)=O"));
    expect(p.answers()[0].ok).toBe(true);
    const member = p.doc.getState().sets![0].members!.find((m) => "structure" in m && m.structure.includes(1)) as { record?: { sources?: unknown } };
    expect(member.record?.sources).toEqual(sources);
  });

  it("keeps what a SMILES does not write where it is untouched - an AND group's centre and its wedge - and refuses to touch it", async () => {
    const and = { ...pentenol(), atoms: pentenol().atoms.map((a): Atom => (a.id === 1 ? { ...a, stereoGroup: { kind: "and", n: 1 } } : a)) };
    const p = page(and);
    expect(p.read().notInSmiles).toEqual(["atom:1"]);
    const mapped = p.read().mappedSmiles;
    const before = p.doc.getState();
    await p.rewrite(mapped.replace("[OH:3]", "[NH2:3]"));
    expect(p.answers().map((x) => [x.ok, refusalSaid(String(x.answer))])).toEqual([[false, "It would change stereo a SMILES does not write: nothing was changed"]]);
    expect(String(p.answers()[0].answer)).toContain("atom:1");
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
    await p.rewrite(mapped.replace("[CH3:6]", "[CH2:6]C"));
    expect(p.answers()[1].ok).toBe(true);
    // (what it states kept on it as any edit keeps it, where the page kept nothing of it yet: configuration/watch)
    const { config, ...drawn } = p.atom(1)!;
    expect([drawn, config]).toEqual([and.atoms[1], keptFrom(and, readingOf(and)).atoms.get(1)]);
    expect(marks(p.model(), 8)).toEqual(marks(and, 8));
    expect(p.read().notInSmiles).toEqual(["atom:1"]);
    // (where the page keeps it already: its atom and its bonds as the page has them)
    const keptAnd = withKept(and, new Set(and.atoms.map((a) => a.id)), keptFrom(and, readingOf(and)));
    const q = page(keptAnd);
    await q.rewrite(mapped.replace("[CH3:6]", "[CH2:6]C"));
    expect(q.answers()[0].ok).toBe(true);
    expect(q.atom(1)).toEqual(keptAnd.atoms[1]);
    for (const id of [7, 8, 9]) expect([marks(q.model(), id), q.bond(id)!.config]).toEqual([marks(keptAnd, id), keptAnd.bonds.find((b) => b.id === id)!.config]);
    expect(q.read().notInSmiles).toEqual(["atom:1"]);
  });
});

describe("a rewrite refused", () => {
  it("refuses in plain words, naming nothing on the card - the page untouched", async () => {
    const two: Model = { atoms: [...pentenol().atoms, ...ethanol(30, 20).atoms, ...ethanol(220, 40).atoms], bonds: [...pentenol().bonds, ...ethanol(30, 20).bonds, ...ethanol(220, 40).bonds] };
    const p = page(two);
    const before = p.doc.getState();
    const mapped = p.read().mappedSmiles;
    await p.turn(
      { command: "rewrite", id: "structure:1", smiles: mapped.replace("/[CH3:6]", "\\[CH3:6]") },
      { command: "rewrite", id: "structure:1", smiles: mapped.replace("[OH:3]", "[O:3][CH2:21]") },
      { command: "rewrite", id: "structure:1", smiles: mapped.replace("[OH:3]", "[O:3][CH2:41]") },
      { command: "rewrite", id: "structure:1", smiles: mapped.replace("[CH3:6]", "[CH3:5]") },
      { command: "rewrite", id: "structure:1", smiles: mapped.replace("[OH:3]", "[O:3]") },
      { command: "rewrite", id: "structure:1", smiles: mapped },
      { command: "rewrite", id: "structure:1", smiles: "C1CC" },
      { command: "rewrite", id: "structure:1", smiles: `${mapped}.CCO` },
      { command: "rewrite", id: "bond:7", smiles: mapped },
      { command: "rewrite", id: "structure:41", smiles: "[CH3:41][CH2:42][OH:43]" },
    );
    const said = p.answers().map((x) => [x.ok, refusalSaid(String(x.answer))]);
    expect(said).toEqual([
      [false, "A double bond could not be drawn cis or trans as written without moving atoms kept: nothing was changed"],
      [false, "A rewrite changes its own structure alone"],
      [false, "There is no such object"],
      [false, "An atom is mapped twice"],
      [false, "An atom is written with more or fewer H's than its bonds leave it"],
      [false, "It is drawn so already: nothing was changed"],
      [false, "Meno does not read that as a SMILES"],
      [false, "New atoms must hang on an atom kept: a structure of their own is put down instead"],
      [false, "Only a structure is rewritten"],
      [false, "There is no such object"],
    ]);
    for (const [, s] of said) expect(s).not.toMatch(/[a-z]+:\d|\{|\[/);
    // (an atom outside the frame named by its map: not there, nothing of it given away)
    expect(String(p.answers()[2].answer)).not.toContain("another structure");
    expect(p.answers()[9].answer).toBe("There is no such object");
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });

  it("refuses to reach outside the frame, or under its card, telling the model the room there is", async () => {
    // (ethanol at the frame's left edge, its methyl at the very edge: a tert-butyl there would reach past it)
    const edge = { ...ethanol(), atoms: ethanol().atoms.map((a) => ({ ...a, x: a.x - 19.5 })) };
    const p = page(edge);
    const before = p.doc.getState();
    await p.rewrite("CC(C)(C)[CH2:1][CH2:2][OH:3]");
    expect(p.answers().map((x) => [x.ok, refusalSaid(String(x.answer))])).toEqual([[false, "It would reach outside the frame, or under its card: nothing was changed"]]);
    expect(String(p.answers()[0].answer)).toMatch(/Room in the frame: x from -10 to [\d.]+, y from -10 to 40/);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });
});

describe("a rewrite with a quadruple bond", () => {
  it("makes the bond it writes $ quadruple, one it writes # triple, and leaves the bond as it is where it writes it so", () => {
    const pair = (quadruple: boolean): Model => ({
      atoms: [
        { id: 1, el: "Re", x: 0, y: 0, r: 0.3 },
        { id: 2, el: "Re", x: L, y: 0, r: 0.3 },
      ],
      bonds: [{ id: 3, a: 1, b: 2, order: 3, stereo: "none", ...(quadruple ? { quadruple: true as const } : {}) }],
    });
    const bondMade = (model: Model, text: string) => {
      const d = rewritten(model, 10, [1, 2], "structure:1", text, { room: null, roomSaid: "", inFrame: [] });
      if (!d.ok) throw new Error(`${d.said} ${d.more}`);
      return d.edit.bonds;
    };
    expect(mappedSmiles(pair(true))).toBe("[Re:1]$[Re:2]");
    expect(bondMade(pair(false), "[Re:1]$[Re:2]")).toEqual([{ id: 3, a: 1, b: 2, order: 3, stereo: "none", quadruple: true }]);
    expect(bondMade(pair(true), "[Re:1]#[Re:2]")).toEqual([{ id: 3, a: 1, b: 2, order: 3, stereo: "none" }]);
    const four = pair(true);
    expect(bondMade(four, "[Re:1]$[Re+:2]")[0]).toBe(four.bonds[0]);
    // (a label written for its H is its element's once its bond is another, as a quadruple one is)
    const alkyne: Model = { ...pair(false), atoms: pair(false).atoms.map((a) => ({ ...a, el: a.id === 1 ? "CH" : "C" })) };
    const label = (text: string) => {
      const d = rewritten(alkyne, 10, [1, 2], "structure:1", text, { room: null, roomSaid: "", inFrame: [] });
      return d.ok ? d.edit.atoms.find((a) => a.id === 1)?.el : `${d.said} ${d.more}`;
    };
    expect(label("[C:1]$[C:2]")).toBe("C");
  });
});

describe("a group a rewrite adds to a chain's end", () => {
  it("goes straight on from a triple bond's end, an allene's middle and a nitrile's N, and round the corner from any other", () => {
    /** The angle at atom 2 between atom 1 and what `text` adds. */
    const corner = (el: string, order: 1 | 2 | 3, text: string) => {
      const model: Model = { atoms: [{ id: 1, el: "C", x: 0, y: 0, r: 0.3 }, { id: 2, el, x: L, y: 0, r: 0.3 }], bonds: [{ id: 3, a: 1, b: 2, order }] };
      const d = rewritten(model, 10, [1, 2], "structure:1", text, { room: null, roomSaid: "", inFrame: [] });
      if (!d.ok) throw new Error(`${d.said} ${d.more}`);
      const added = d.edit.bonds.find((b) => b.id !== 3 && (b.a === 2 || b.b === 2))!;
      const end = d.edit.atoms.find((a) => a.id === (added.a === 2 ? added.b : added.a))!;
      return Math.round(Math.abs((Math.atan2(end.y, end.x - L) * 180) / Math.PI - 180) % 360);
    };
    expect(corner("C", 3, "[CH:1]#[C:2]CC")).toBe(180);
    expect(corner("C", 2, "[CH2:1]=[C:2]=CC")).toBe(180);
    expect(corner("N", 3, "[CH:1]#[N+:2]CC")).toBe(180);
    expect([120, 240]).toContain(corner("C", 2, "[CH2:1]=[CH:2]CC"));
    expect([120, 240]).toContain(corner("C", 1, "[CH3:1][CH2:2]CC"));
  });
});

describe("a large rewrite", () => {
  it("plans a group on a 200-atom chain in work a plan made once can take - counted, not timed", () => {
    // (a zigzag chain of 200 carbons, an OH at its end: made a mesylate)
    const n = 200;
    const atoms = Array.from({ length: n }, (_, i) => ({ id: i + 1, el: "C", x: i * c, y: i % 2 ? L / 2 : 0, r: 0.3 }));
    const bonds = atoms.slice(1).map((a, i) => bond(1000 + i, i + 1, a.id));
    const model: Model = { atoms: [...atoms, { id: n + 1, el: "O", x: n * c, y: n % 2 ? L / 2 : 0, r: 0.3 }], bonds: [...bonds, bond(2000, n, n + 1)] };
    const text = mappedSmiles(model).replace(`[OH:${n + 1}]`, `[O:${n + 1}]S(C)(=O)=O`);
    let ok = false;
    const steps = stepsOf(() => (ok = rewritten(model, 3000, model.atoms.map((a) => a.id), "structure:1", text, { room: null, roomSaid: "", inFrame: [] }).ok));
    expect(ok).toBe(true);
    // (counted, not timed: a busy machine is slow, not wrong. Some 640,000 calls of Math, Map, Set and array methods as written;
    //  the structure's atoms gone over again for each of them takes well past twice that)
    expect(steps).toBeLessThan(1_300_000);
  });
});
