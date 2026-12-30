/**
 * A conversation's `clean_up` (docs/CONVERSATIONS.md, *To clean up*): known answers, each through the page's own path - the scripted
 * model calling the command as a model's reply would, nothing sent anywhere. With a record of options, the page after is the page the
 * screen's *Clean up with options* gives with the same picks, atom for atom, for every option of the one table and each of its
 * choices, none given included; by a part, the page the Clean-up key gives with that selection. Every name stays, and what the
 * drawing says - its compound, R and S, E and Z. What the screen does not offer is refused in words. The plugin that reads a SMILES is
 * stood in for as chem/cleanUpWith.test.ts stands in for it (testdata/flatSeed).
 */
import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, CLEAN_UP_ROWS, type CleanUpField } from "../../../../lib/chem/cleanUpOptions";
import { styleOf } from "../../../../lib/chem/style";
import { measured } from "../../../../testing/timeouts";
import { askedOf, type Picks } from "../cleanUpChoices";
import { cleanUp } from "../chem/cleanUp";
import { NotAllAsAsked } from "../chem/cleanUpSaid";
import { newmanDrawing } from "../projections/newman";
import { structureFromSmiles } from "../chem/fromSmiles";
import { withoutStereoOpen } from "../chem/openSaid";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Arrow, Bond, Model } from "../store/types";
import { ringThere } from "../utils/rings";
import { schemeOf } from "../chem/testdata/reactionStep";
import { setConnectionMaker } from "./connections";
import { changesCounted } from "./changesSaid";
import { OUTSIDE_TOO } from "./reach";
import { callLine, refusalSaid } from "./said";
import { scriptedModel } from "./scripted";
import { callTool } from "./tools";
import { scopeOf } from "./turn";

vi.mock("../../../../lib/roles/worker", () => ({
  chemWorker: async () => ({
    request: async (op: string, args: { smiles?: string }) => {
      if (op !== "from_smiles") throw new Error(`not asked here: ${op}`);
      const { flatMolfile } = await import("../chem/testdata/flatSeed");
      return { molblock: flatMolfile(args.smiles!) };
    },
  }),
}));

const FRAME = { x0: -10, y0: -10, x1: 90, y1: 60 };
const style = styleOf(createWorkspaceDocument().getState().style);
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more });

/**
 * `smiles` placed as any structure is (`structureFromSmiles`), moved to about (20, 20) and drawn awry - each atom put off its place by
 * up to a third of a bond, the same each time - so that a Clean-up has something to do.
 */
async function awry(smiles: string): Promise<Model> {
  const m = withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
  const [cx, cy] = [m.atoms.reduce((s, a) => s + a.x, 0) / m.atoms.length, m.atoms.reduce((s, a) => s + a.y, 0) / m.atoms.length];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: 20 - cx + offPlace(a).x, y: 20 - cy + offPlace(a).y })) };
}

/** An atom put off its place by a third of a bond, the same way each time. */
const offPlace = (a: { id: number; x: number; y: number }) => ({ x: a.x + (L / 3) * Math.sin(a.id * 1.7), y: a.y + (L / 3) * Math.cos(a.id * 2.3) });

/** `m` turned a quarter turn about the middle of its atoms, as by hand. */
function quarterTurned(m: Model): Model {
  const [cx, cy] = [m.atoms.reduce((s, a) => s + a.x, 0) / m.atoms.length, m.atoms.reduce((s, a) => s + a.y, 0) / m.atoms.length];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: cx - (a.y - cy), y: cy + (a.x - cx) })) };
}

/** A page holding `model` and `arrows` - its next name past its own - with a conversation over FRAME that may read and propose. */
function page(model: Model, arrows: Arrow[] = []) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, arrows, nextId: Math.max(...model.atoms.map((a) => a.id), ...model.bonds.map((b) => b.id), ...arrows.map((a) => a.id)) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  store.getState().updateConversation(id, { frame: FRAME, rights: { read: true, propose: true } });
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const answers = () => conversation().said.flatMap((s) => (s.by === "tool" ? [{ ok: s.ok, answer: s.answer as never }] : []));
  const read = (name: string) => (callTool(doc.getState(), scopeOf(conversation()), { tool: "read", args: { id: name } }) as { ok: true; value: Read }).value;
  /** One turn: one reply calling `clean_up` with `args`, then words. */
  const cleanUpCalled = async (args: Record<string, unknown>) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "change", args: { command: "clean_up", ...args } }] }, { text: "Done." }]));
    await store.getState().sendToConversation(id, "Go.");
  };
  return { doc, store, id, answers, read, cleanUpCalled, talking: () => store.getState().talking[id] };
}

/** The same drawing on a page of its own, cleaned up as the screen does it: `run` given the editor's store. */
async function screen(model: Model, run: (store: ReturnType<typeof createEditorStore>) => Promise<void>, arrows: Arrow[] = []): Promise<Model> {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, arrows, nextId: Math.max(...model.atoms.map((a) => a.id), ...model.bonds.map((b) => b.id), ...arrows.map((a) => a.id)) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await run(store);
  return doc.getState().model;
}

type Read = { smiles: string; atoms: { ref: string; rs?: string; label?: string; x?: number; y?: number }[]; bonds: { ref: string; ez?: string }[] };

/** The page as the person sees it: all but what was said, and the counters of names. */
const pageOf = (d: WorkspaceDocument) => Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)));

/** A drawing atom for atom: each atom's name, what it is and where; each bond's name, ends, order and marks. */
const atomForAtom = (m: Model) => ({
  atoms: m.atoms.map((a) => [a.id, a.el, a.x, a.y, a.z ?? null, a.charge ?? 0, !!a.stereoCentre]),
  bonds: m.bonds.map((b) => [b.id, b.a, b.b, b.order, b.stereo ?? null, b.narrow ?? null, b.display ?? null]),
});

/**
 * For each option of the one table, a structure it changes something for, drawn awry: 4-(tert-butyldimethylsilyloxy)butanol's OTBS
 * for Labels, ibuprofen for Way round, 3-methylpentan-1-ol for Skeleton, cis-decalin for Hydrogens, camphor for Perspective, a glucopyranose for Chairs, stearic acid for Shape; for Reaction, a step - anisole brominated at its 4-position, the
 * product written with the anisole's atoms first, in its order - drawn as the engine draws each, put awry, its atom map made (`stepFor`). A new
 * option takes a structure here - the sweep below asks for one.
 */
const FOR: Readonly<Record<CleanUpField, string>> = {
  labels: "CC(C)(C)[Si](C)(C)OCCCCO",
  wayRound: "CC(C)Cc1ccc(cc1)C(C)C(=O)O",
  skeleton: "CCC(C)CCO",
  hydrogens: "C1CC[C@H]2CCCC[C@H]2C1",
  perspective: "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2",
  chairs: "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O",
  shape: "CCCCCCCCCCCCCCCCCC(=O)O",
  reaction: "COc1ccccc1>>COc1ccc(cc1)Br",
};

/** A step written `before>>after`, drawn as the engine draws each and put awry, the first eight atoms of each paired by its map, in the frame (testdata/reactionStep). */
function stepFor(text: string, dx = 0): { model: Model; arrows: Arrow[] } {
  const { model, arrows } = schemeOf(text.split(">>"), [8]);
  return { model: { ...model, atoms: model.atoms.map((a) => ({ ...a, x: offPlace(a).x + dx, y: offPlace(a).y + 20 })) }, arrows: arrows.map((a) => ({ ...a, x: a.x + dx, y: a.y + 20 })) };
}

afterEach(() => setConnectionMaker(() => null));

describe("clean_up with options: the screen's run with the same picks, atom for atom", () => {
  it("has a structure for every option of the one table", () => {
    expect(Object.keys(FOR).sort()).toEqual(CLEAN_UP_ROWS.map((r) => r.field).sort());
  });

  for (const row of CLEAN_UP_ROWS) {
    it(`${row.name}: each choice, and none given, draws what Clean up with options draws with that pick`, async () => {
      // (Way round on a drawing turned a quarter turn: As it lies keeps it so, Standard turns it back; Reaction on a step, its map made)
      const { model: m, arrows } = row.field === "reaction" ? stepFor(FOR.reaction) : { model: row.field === "wayRound" ? quarterTurned(await awry(FOR[row.field])) : await awry(FOR[row.field]), arrows: [] };
      const first = Math.min(...m.atoms.map((a) => a.id));
      const drawn: Model[] = [];
      // (none given, an empty record, then each choice - but a bond's: those are named by a bond, asked in cleanUpWith.test.ts: the screen's run picking it, the menu's structure the one under the pointer)
      const asks: { options?: Picks; picks: Picks }[] = [{ picks: {} }, { options: {}, picks: {} }, ...row.choices.filter((c) => c.value !== "level" && c.value !== "upright").map((c) => ({ options: { [row.field]: c.value }, picks: { [row.field]: c.value } }))];
      for (const ask of asks) {
        const p = page(m, arrows);
        await p.cleanUpCalled({ ids: [`structure:${first}`], ...(ask.options ? { options: ask.options } : {}) });
        // (one structure cleaned up - both of the step, drawn alike across its arrow)
        const many = ask.picks.reaction === "alike" ? 2 : 1;
        expect(p.answers(), JSON.stringify(ask)).toEqual([{ ok: true, answer: expect.objectContaining({ cleaned: Array.from({ length: many }, () => expect.stringMatching(/^structure:\d+$/)) }) }]);
        const mine = p.doc.getState().model;
        const theirs = await screen(m, (store) => cleanUp(store, first, askedOf(ask.picks)), arrows);
        expect(atomForAtom(mine), JSON.stringify(ask)).toEqual(atomForAtom(theirs));
        expect(mine).toEqual(theirs);
        drawn.push(mine);
      }
      // (none given is the first choice; and the option changes something here: some choice draws otherwise - on this structure Auto and
      //  Written by name write the one OTBS alike, so not each does)
      expect(atomForAtom(drawn[0])).toEqual(atomForAtom(drawn[2]));
      expect(atomForAtom(drawn[1])).toEqual(atomForAtom(drawn[2]));
      expect(drawn.slice(3).some((d) => JSON.stringify(atomForAtom(d)) !== JSON.stringify(atomForAtom(drawn[2])))).toBe(true);
    }, 120000);
  }

  it("Labels: Auto writes the butanol's OTBS as one atom, the 7 it stood for named deleted; Drawn out keeps all 13 atoms by their names, the compound the same", async () => {
    const m = await awry(FOR.labels);
    const first = Math.min(...m.atoms.map((a) => a.id));
    const auto = page(m);
    const before = auto.read(`structure:${first}`);
    const autoWas = auto.doc.getState();
    await auto.cleanUpCalled({ ids: [`structure:${first}`] });
    const a = auto.answers()[0] as { ok: true; answer: { cleaned: string[]; deleted?: string[]; labels?: Record<string, string> } };
    expect(a.ok).toBe(true);
    expect([m.atoms.length, auto.doc.getState().model.atoms.length]).toEqual([13, 6]);
    expect(auto.doc.getState().model.atoms.map((x) => x.el).filter((el) => el === "OTBS")).toEqual(["OTBS"]);
    expect(a.answer.deleted).toHaveLength(7);
    expect(Object.values(a.answer.labels ?? {})).toEqual(["OTBS"]);
    const out = page(m);
    const was = out.doc.getState();
    await out.cleanUpCalled({ ids: [`structure:${first}`], options: { labels: "drawnOut" } });
    expect(out.answers()[0]).toEqual({ ok: true, answer: { cleaned: [`structure:${first}`] } });
    // (what the card counts of it, waiting under Keep and Discard)
    expect(changesCounted(was, out.doc.getState())).toBe("Moved 13 atoms, as one undo step.");
    expect(changesCounted(autoWas, auto.doc.getState())).toBe("Changed an atom, moved 6 atoms and removed 7 atoms, as one undo step.");
    expect(out.doc.getState().model.atoms.map((x) => x.id)).toEqual(m.atoms.map((x) => x.id));
    expect(out.read(`structure:${first}`).smiles).toBe(before.smiles);
  }, 120000);

  it("Labels: Written by name, alkyls drawn writes anisole's OMe, its ring drawn, where Written by name writes its phenyl - each the screen's drawing with the same pick", async () => {
    const m = await awry("COc1ccccc1");
    const first = Math.min(...m.atoms.map((a) => a.id));
    for (const [labels, want] of [
      ["byName", ["Ph"]],
      ["byNameAlkylsDrawn", ["OMe"]],
    ] as const) {
      const p = page(m);
      await p.cleanUpCalled({ ids: [`structure:${first}`], options: { labels } });
      const a = p.answers()[0] as { ok: true; answer: { labels?: Record<string, string> } };
      expect([a.ok, Object.values(a.answer.labels ?? {})], labels).toEqual([true, want]);
      const theirs = await screen(m, (store) => cleanUp(store, first, askedOf({ labels })));
      expect(atomForAtom(p.doc.getState().model), labels).toEqual(atomForAtom(theirs));
    }
  }, 120000);

  it("Labels: Written by name, alkyls drawn draws vinylcyclohexane, allylbenzene and cyclohexylbenzene whole and writes 4-cyclohexylpiperidine's Cy - each the screen's drawing with the same pick", async () => {
    for (const [smiles, want] of [
      ["C=CC1CCCCC1", []],
      ["C=CCc1ccccc1", []],
      ["C1CCC(CC1)c1ccccc1", []],
      ["C1CC(CCN1)C1CCCCC1", ["Cy"]],
    ] as const) {
      const m = await awry(smiles);
      const first = Math.min(...m.atoms.map((a) => a.id));
      const p = page(m);
      await p.cleanUpCalled({ ids: [`structure:${first}`], options: { labels: "byNameAlkylsDrawn" } });
      const a = p.answers()[0] as { ok: true; answer: { labels?: Record<string, string> } };
      expect([a.ok, Object.values(a.answer.labels ?? {})], smiles).toEqual([true, want]);
      const theirs = await screen(m, (store) => cleanUp(store, first, askedOf({ labels: "byNameAlkylsDrawn" })));
      expect(atomForAtom(p.doc.getState().model), smiles).toEqual(atomForAtom(theirs));
    }
  }, 120000);
});

/**
 * (E)-pent-3-en-2-ol, (R) at C2, drawn awry: C2 (atom 1) with its O (3) on a wedge, its methyl (2), C3 (4) - C3=C4 (bond 10) drawn
 * trans - every atom off its place.
 */
const pentenol = (): Model => {
  const c = L * Math.cos(Math.PI / 6);
  const at = (x: number, y: number, k: number) => ({ x: 20 + x + 0.35 * Math.sin(k), y: 20 + y + 0.35 * Math.cos(k * 1.3) });
  return {
    atoms: [
      { id: 2, el: "C", ...at(-c, -L / 2, 2), r: 0.3 },
      { id: 1, el: "C", ...at(0, 0, 1), r: 0.3 },
      { id: 3, el: "O", ...at(0, L, 3), r: 0.3 },
      { id: 4, el: "C", ...at(c, -L / 2, 4), r: 0.3 },
      { id: 5, el: "C", ...at(2 * c, 0, 5), r: 0.3 },
      { id: 6, el: "C", ...at(3 * c, -L / 2, 6), r: 0.3 },
    ],
    bonds: [bond(7, 1, 2), bond(8, 1, 3, { stereo: "up" }), bond(9, 1, 4), bond(10, 4, 5, { order: 2 }), bond(11, 5, 6)],
  };
};

/** Hexanol drawn awry, a chain of six C (atoms 1-6, bonds 11-15) and its O (7, bond 16), out at (40, 40). */
const hexanol = (): Model => {
  const c = L * Math.cos(Math.PI / 6);
  const atoms = [1, 2, 3, 4, 5, 6, 7].map((id, k) => ({ id, el: id === 7 ? "O" : "C", x: 40 + k * c + 0.4 * Math.sin(id * 2.1), y: 40 + (k % 2 ? L / 2 : 0) + 0.4 * Math.cos(id * 1.9), r: 0.3 }));
  return { atoms, bonds: [1, 2, 3, 4, 5, 6].map((k) => bond(10 + k, k, k + 1)) };
};

describe("clean_up: what it keeps, what it takes by a part, and what it refuses", () => {
  it("keeps every name, the compound, R and S, E and Z: the pentenol, drawn awry, read the same after - lit, waiting under Keep and Discard", async () => {
    const p = page(pentenol());
    const before = p.read("structure:1");
    expect([before.atoms.find((a) => a.ref === "atom:1")?.rs, before.bonds.find((b) => b.ref === "bond:10")?.ez]).toEqual(["R", "E"]);
    await p.cleanUpCalled({ ids: ["structure:1"] });
    expect(p.answers()).toEqual([{ ok: true, answer: { cleaned: ["structure:1"] } }]);
    const after = p.read("structure:1");
    expect(after.smiles).toBe(before.smiles);
    // (each atom by its name, what it is and reads - its place aside)
    const unplaced = (r: Read) => r.atoms.map(({ x: _x, y: _y, ...rest }) => rest);
    expect(unplaced(after)).toEqual(unplaced(before));
    expect(after.bonds.map((b) => [b.ref, b.ez])).toEqual(before.bonds.map((b) => [b.ref, b.ez]));
    expect(p.doc.getState().model.atoms.map((a) => a.id)).toEqual([2, 1, 3, 4, 5, 6]);
    // (it moved: drawn anew, every atom of it lit)
    expect(p.doc.getState().model.atoms.find((a) => a.id === 1)).not.toMatchObject({ x: pentenol().atoms[1].x, y: pentenol().atoms[1].y });
    expect(p.talking().lit?.atoms.sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(p.talking().changed).toMatch(/^conversation:/);
    // (Discard: the page as it was)
    const q = page(pentenol());
    const was = pageOf(q.doc.getState());
    await q.cleanUpCalled({ ids: ["structure:1"] });
    expect(q.store.getState().discardConversationChanges(q.id)).toBe("dropped");
    expect(pageOf(q.doc.getState())).toEqual(was);
  });

  it("names apart what is drawn so already: of two structures one is moved, lit and cleaned, the other unchanged", async () => {
    // (the pentenol as Clean-up draws it, a hexanol drawn awry beside it - its atoms and bonds numbered on)
    const drawn = await screen(pentenol(), (store) => cleanUp(store, 1));
    const h = hexanol();
    const beside: Model = { atoms: [...drawn.atoms, ...h.atoms.map((a) => ({ ...a, id: a.id + 100 }))], bonds: [...drawn.bonds, ...h.bonds.map((b) => ({ ...b, id: b.id + 100, a: b.a + 100, b: b.b + 100 }))] };
    const p = page(beside);
    await p.cleanUpCalled({ ids: ["structure:1", "structure:101"] });
    expect(p.answers()).toEqual([{ ok: true, answer: { cleaned: ["structure:101"], unchanged: ["structure:1"] } }]);
    expect(p.talking().lit?.atoms.sort((a, b) => a - b)).toEqual([101, 102, 103, 104, 105, 106, 107]);
    expect(p.doc.getState().model.atoms.filter((a) => a.id < 100)).toEqual(drawn.atoms);
    // (no atom of it moved, but a mark put by hand put back where the drawing puts it: a change too)
    const marked: Model = { ...beside, atoms: beside.atoms.map((a) => (a.id === 1 ? { ...a, stereoAt: { x: 0.5, y: 0.5 } } : a)) };
    const q = page(marked);
    await q.cleanUpCalled({ ids: ["structure:1", "structure:101"] });
    expect(q.answers()).toEqual([{ ok: true, answer: { cleaned: ["structure:1", "structure:101"] } }]);
    expect(q.doc.getState().model.atoms.filter((a) => a.id < 100)).toEqual(drawn.atoms);
    // (two atoms of a hexanol drawn so already, a part laid out as it lies: unchanged, and no part of it said to be cleaned up)
    const lies = await screen(hexanol(), (store) => cleanUp(store, 1));
    const part = page({ atoms: [...lies.atoms, ...h.atoms.map((a) => ({ ...a, id: a.id + 100, y: a.y - 20 }))], bonds: [...lies.bonds, ...h.bonds.map((b) => ({ ...b, id: b.id + 100, a: b.a + 100, b: b.b + 100 }))] });
    await part.cleanUpCalled({ ids: ["atom:3", "atom:4", "structure:101"] });
    expect(part.answers()).toEqual([{ ok: true, answer: { cleaned: ["structure:101"], unchanged: ["structure:1"] } }]);
  });

  it("by a part: two atoms of hexanol's chain clean up that part alone, as the Clean-up key does with them selected; one atom, all of it", async () => {
    const p = page(hexanol());
    await p.cleanUpCalled({ ids: ["atom:3", "atom:4"] });
    expect(p.answers()).toEqual([{ ok: true, answer: { cleaned: ["structure:1"], parts: ["structure:1"] } }]);
    const theirs = await screen(hexanol(), (store) => cleanUp(store, [3, 4], CLEAN_UP_DEFAULTS, { part: { atoms: [3, 4], bonds: [] } }));
    expect(atomForAtom(p.doc.getState().model)).toEqual(atomForAtom(theirs));
    // (the rest where it was: the part laid out between its fixed neighbours)
    const far = p.doc.getState().model.atoms.find((a) => a.id === 7)!;
    expect([far.x, far.y]).toEqual([hexanol().atoms[6].x, hexanol().atoms[6].y]);
    // (one atom: the structure whole, as the key cleans it up with one atom selected)
    const q = page(hexanol());
    await q.cleanUpCalled({ ids: ["atom:3"] });
    expect(q.answers()).toEqual([{ ok: true, answer: { cleaned: ["structure:1"] } }]);
    const whole = await screen(hexanol(), (store) => cleanUp(store, 3));
    expect(atomForAtom(q.doc.getState().model)).toEqual(atomForAtom(whole));
    // (a bond and an atom: two things, a part - as the key with them selected)
    const r = page(hexanol());
    await r.cleanUpCalled({ ids: ["bond:13", "atom:5"] });
    const both = await screen(hexanol(), (store) => cleanUp(store, [3, 4, 5], CLEAN_UP_DEFAULTS, { part: { atoms: [5], bonds: [13] } }));
    expect(atomForAtom(r.doc.getState().model)).toEqual(atomForAtom(both));
  });

  it("refuses what the screen does not offer, and what is not of the table, in words - the page as it was", async () => {
    const refusals: [Record<string, unknown>, string][] = [
      [{ ids: ["structure:1"], options: { label: "auto" } }, 'Clean-up has no option "label": only "labels", "wayRound", "skeleton", "hydrogens", "perspective", "chairs", "shape", "reaction"'],
      [{ ids: ["structure:1"], options: { labels: "none" } }, '"labels" is one of "auto", "byName", "byNameAlkylsDrawn", "drawnOut", "kept", not "none"'],
      [{ ids: ["structure:1"], options: { shape: { w: 0, h: 1 } } }, '"shape" is one of "asItComes", "square", "wide", "tall", or a width by a height'],
      [{ ids: ["structure:1"], options: "drawnOut" }, '"options" is an object - Options by name'],
      [{ ids: ["structure:1"], options: { chairs: "flat" } }, 'Clean-up\'s "chairs" is for sugar rings: none of these structures holds any'],
      [{ ids: ["structure:1"], options: { hydrogens: "none" } }, 'Clean-up\'s "hydrogens" is for stereocentres that carry an H of their own: none of these structures holds any'],
      [{ ids: ["structure:1"], options: { perspective: "flat" } }, 'Clean-up\'s "perspective" is for bridged ring systems: none of these structures holds any'],
      [{ ids: ["structure:1"], options: { reaction: "alike" } }, `Clean-up's "reaction" is for ${CLEAN_UP_ROWS.find((r) => r.field === "reaction")!.says}: none of these structures holds any`],
      [{ ids: ["atom:3", "atom:4"], options: { labels: "drawnOut" } }, "Options are for whole structures: a part is cleaned up alone, as Clean up this part does"],
      [{ ids: ["structure:1", "arrow:1"] }, "Only structures, or their atoms and bonds, are cleaned up"],
      [{ ids: ["atom:3/h"] }, "Only structures, or their atoms and bonds, are cleaned up"],
      [{ ids: ["structure:2"] }, "There is no such object"],
    ];
    for (const [args, said] of refusals) {
      const p = page(hexanol());
      const before = p.doc.getState();
      await p.cleanUpCalled(args);
      const a = p.answers()[0] as { ok: boolean; answer: string };
      expect([a.ok, refusalSaid(a.answer)], JSON.stringify(args)).toEqual([false, said]);
      // (the line the card and the column say of it: not done, and why - never what it would have done)
      expect(callLine({ tool: "change", args: { command: "clean_up", ...args } }, { by: "tool", tool: "change", ok: false, answer: a.answer, at: 1 }), JSON.stringify(args)).toBe(`Not done: ${said}`);
      expect(p.doc.getState().model, JSON.stringify(args)).toBe(before.model);
    }
    // (a record the screen's options take: Labels for a part's structure named whole, at its first choice for a part)
    const p = page(hexanol());
    await p.cleanUpCalled({ ids: ["atom:3", "atom:4"], options: { labels: "auto" } });
    expect(p.answers()[0]).toMatchObject({ ok: true });
  });

  it("Shape takes any width by a height, a choice of the screen's by its own ratio the same drawing; and leaves benzene asked wide as it is, in Clean-up's words", async () => {
    const m = await awry(FOR.shape);
    const first = Math.min(...m.atoms.map((a) => a.id));
    const drawnAsked = async (shape: unknown) => {
      const p = page(m);
      await p.cleanUpCalled({ ids: [`structure:${first}`], options: { shape } });
      expect(p.answers()[0], JSON.stringify(shape)).toMatchObject({ ok: true });
      return p.doc.getState().model;
    };
    const across = (d: Model) => (Math.max(...d.atoms.map((a) => a.x)) - Math.min(...d.atoms.map((a) => a.x))) / (Math.max(...d.atoms.map((a) => a.y)) - Math.min(...d.atoms.map((a) => a.y)));
    expect(atomForAtom(await drawnAsked({ w: 50, h: 25 }))).toEqual(atomForAtom(await drawnAsked("wide")));
    const [square, four] = [await drawnAsked("square"), await drawnAsked({ w: 4, h: 1 })];
    expect(across(square)).toBeLessThan(1.6);
    expect(across(four)).toBeGreaterThan(2.5);
    const ring = await awry("c1ccccc1");
    const p = page(ring);
    const before = p.doc.getState().model;
    await p.cleanUpCalled({ ids: [`structure:${Math.min(...ring.atoms.map((a) => a.id))}`], options: { shape: "wide" } });
    const a = p.answers()[0] as { ok: boolean; answer: string };
    expect([a.ok, refusalSaid(a.answer)]).toEqual([false, "This structure does not fold to that shape"]);
    expect(p.doc.getState().model).toBe(before);
  }, 120000);

  it("Reaction, Alike across the arrow, asked of a product whose starting material stands past the frame: refused as any change reaching past it is, the page as it was", async () => {
    // (the step drawn across the frame's left edge: its starting material outside, its product inside)
    const base = stepFor(FOR.reaction);
    const { model, arrows } = stepFor(FOR.reaction, FRAME.x0 - 2 - Math.max(...base.model.atoms.filter((a) => a.id < 100).map((a) => a.x)));
    expect(Math.max(...model.atoms.filter((a) => a.id < 100).map((a) => a.x))).toBeLessThan(FRAME.x0);
    expect(Math.min(...model.atoms.filter((a) => a.id > 100).map((a) => a.x))).toBeGreaterThan(FRAME.x0);
    const p = page(model, arrows);
    const before = p.doc.getState();
    await p.cleanUpCalled({ ids: ["structure:101"], options: { reaction: "alike" } });
    const a = p.answers()[0] as { ok: boolean; answer: string };
    expect([a.ok, refusalSaid(a.answer)]).toEqual([false, OUTSIDE_TOO]);
    expect(p.doc.getState().model).toBe(before.model);
    // (each on its own: the product, in the frame, cleaned up)
    const q = page(model, arrows);
    await q.cleanUpCalled({ ids: ["structure:101"], options: { reaction: "own" } });
    expect(q.answers()).toEqual([{ ok: true, answer: expect.objectContaining({ cleaned: ["structure:101"] }) }]);
  });

  it("says a structure drawn so already, and an atom alone, as nothing to do - nothing made", async () => {
    const p = page(hexanol());
    await p.cleanUpCalled({ ids: ["structure:1"] });
    expect(p.answers()[0]).toMatchObject({ ok: true });
    const done = p.doc.getState();
    p.store.getState().keepConversationChanges(p.id);
    const steps = p.doc.steps().back.length;
    await p.cleanUpCalled({ ids: ["structure:1"] });
    expect(p.answers()[1]).toEqual({ ok: false, answer: expect.stringMatching(/^It is drawn so already: nothing was moved/) });
    expect(p.doc.getState().model).toBe(done.model);
    expect(p.doc.steps().back.length).toBe(steps);
    // (named with one that cannot be laid out, a Newman pair: said is what was left, and why, and which are drawn so already)
    const pair = newmanDrawing({ at: { x: 70, y: 40 }, firstId: 101, firstBondId: 201 });
    const two = page({ atoms: [...done.model.atoms, ...pair.atoms], bonds: [...done.model.bonds, ...pair.bonds] });
    const both = two.doc.getState();
    await two.cleanUpCalled({ ids: ["structure:1", "structure:101"] });
    expect(two.answers()[0]).toEqual({ ok: false, answer: expect.stringMatching(/^Clean-up left 1 of 2 structures as drawn - C2H6: it is a Newman projection, drawn as it is .*\. The rest is drawn so already\. That is structure:1: \{/) });
    // (the person reads the same without the names, which are the model's)
    expect(refusalSaid((two.answers()[0] as { answer: string }).answer)).toMatch(/^Clean-up left 1 of 2 structures .*\. The rest is drawn so already$/);
    expect(two.doc.getState().model).toBe(both.model);
    // (two of them drawn so already, the second a copy set beside the first, and the Newman pair)
    const copy: Model = { atoms: done.model.atoms.map((a) => ({ ...a, id: a.id + 50, y: a.y + 12 })), bonds: done.model.bonds.map((b) => ({ ...b, id: b.id + 50, a: b.a + 50, b: b.b + 50 })) };
    const three = page({ atoms: [...done.model.atoms, ...copy.atoms, ...pair.atoms], bonds: [...done.model.bonds, ...copy.bonds, ...pair.bonds] });
    await three.cleanUpCalled({ ids: ["structure:1", "structure:51", "structure:101"] });
    expect(three.answers()[0]).toEqual({ ok: false, answer: expect.stringMatching(/^Clean-up left 1 of 3 structures as drawn - C2H6: it is a Newman projection, .*\. The rest is drawn so already\. That is structure:1 and structure:51: \{/) });
    const lone = page({ atoms: [{ id: 1, el: "N", x: 20, y: 20, r: 0.3 }], bonds: [] });
    await lone.cleanUpCalled({ ids: ["structure:1"] });
    expect(refusalSaid((lone.answers()[0] as { answer: string }).answer)).toBe("There is nothing to clean up: an atom alone is drawn as it is");
  });

  it("keeps an H an arrow points to drawn, the same atom, the arrow on it - the screen's drawing atom for atom (docs/LAYOUT-2D.md, *An H the page refers to*)", async () => {
    // (butan-2-ol in the frame, its centre C2's H drawn as atom 6 and its OH wedged; an electron-pushing arrow from an alkoxide's O, 7, to that H)
    const at = (k: number, up: number) => ({ x: 40 + k * L * Math.cos(Math.PI / 6), y: 30 + up * L });
    const m: Model = {
      atoms: [
        { id: 1, el: "C", ...at(0, 0.5), r: 0.3 },
        { id: 2, el: "C", ...at(1, 0), r: 0.3 },
        { id: 3, el: "C", ...at(2, 0.6), r: 0.3 },
        { id: 4, el: "C", ...at(3, 0), r: 0.3 },
        { id: 5, el: "O", ...at(1, -1), r: 0.3 },
        { id: 6, el: "H", ...at(1, 1.1), r: 0.3 },
        { id: 7, el: "O", ...at(-1.5, 1.5), r: 0.3, charge: -1 },
      ],
      bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4), bond(14, 2, 5, { stereo: "up", narrow: 2 }), bond(15, 2, 6)],
    };
    const relations = [{ id: 1, kind: "electrons" as const, ends: [{ atom: 7 }, { atom: 6 }] }];
    const p = page(m);
    p.doc.reset({ ...p.doc.getState(), relations, nextRelationId: 2 });
    await p.cleanUpCalled({ ids: ["structure:1"] });
    expect(p.answers()).toEqual([{ ok: true, answer: { cleaned: ["structure:1"] } }]);
    const mine = p.doc.getState().model;
    expect(mine.bonds.find((b) => b.id === 15)).toMatchObject({ a: 2, b: 6 });
    expect(p.doc.getState().relations).toEqual(relations);
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: m, relations, nextRelationId: 2, nextId: 20 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    await cleanUp(store, 1);
    expect(atomForAtom(mine)).toEqual(atomForAtom(doc.getState().model));
  });

  it("leaves a group an arrow is drawn to drawn out, the arrow on it, and says so where every group was asked for by name - the screen's drawing atom for atom (docs/LAYOUT-2D.md, *What a group is left drawn for*)", async () => {
    // (4-(tert-butyldimethylsilyloxy)butanol, a fluoride beside it: an arrow from the F to the Si)
    const silyl = await awry(FOR.labels);
    const si = silyl.atoms.find((a) => a.el === "Si")!;
    const m: Model = { atoms: [...silyl.atoms, { id: 90, el: "F", x: si.x + L, y: si.y + 3 * L, r: 0.3, charge: -1 }], bonds: silyl.bonds };
    const relations = [{ id: 1, kind: "electrons" as const, ends: [{ atom: 90 }, { atom: si.id }] }];
    const p = page(m);
    p.doc.reset({ ...p.doc.getState(), relations, nextRelationId: 2 });
    await p.cleanUpCalled({ ids: ["structure:1"], options: { labels: "byName" } });
    const said = "1 group was left drawn out, because of an arrow drawn to it.";
    expect(p.answers()).toEqual([{ ok: true, answer: expect.objectContaining({ left: said }) }]);
    const mine = p.doc.getState();
    // (what is on the Si written by its own name)
    expect(mine.model.atoms.map((a) => a.el).sort()).toEqual(["C", "C", "C", "C", "F", "Me", "Me", "O", "O", "Si", "t-Bu"]);
    expect(mine.relations).toEqual(relations);
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: m, relations, nextRelationId: 2, nextId: 200 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    await expect(cleanUp(store, si.id, askedOf({ labels: "byName" }))).rejects.toThrow(said);
    expect(atomForAtom(mine.model)).toEqual(atomForAtom(doc.getState().model));
    // (no arrow: the group is written, and nothing is said)
    const q = page(m);
    await q.cleanUpCalled({ ids: ["structure:1"], options: { labels: "byName" } });
    expect(q.answers()).toEqual([{ ok: true, answer: expect.not.objectContaining({ left: expect.anything() }) }]);
    expect(q.doc.getState().model.atoms.some((a) => a.el === "OTBS")).toBe(true);
  });

  it("keeps what is tied to a structure and put on it - an arrow, an orbital, a ring's fill, a colour, numbers, its words - asked in every way, on the screen and by a conversation alike, after an Undo and a Redo too", async () => {
    // (a Boc-NH 1 to 8, a benzoate's C=O 12 and 13 and ring 14 to 19, a tosylate's S 23, two of its ring 26 and 27, a silyl ether's O 35, Si 36 and a methyl of its t-Bu 40 - as the SMILES writes them, from 1)
    const m = await awry("CC(C)(C)OC(=O)NCC(OC(=O)c1ccccc1)CC(OS(=O)(=O)c1ccc(C)cc1)CCO[Si](C)(C)C(C)(C)C");
    const on = (id: number) => m.atoms.find((a) => a.id === id)!.el;
    expect([7, 8, 13, 14, 23, 26, 35, 36, 40].map(on)).toEqual(["O", "N", "O", "C", "S", "C", "O", "Si", "C"]);
    const carbonyl = m.bonds.find((b) => b.a + b.b === 13 && Math.min(b.a, b.b) === 6)!;
    expect(carbonyl.order).toBe(2);
    const drawn: Model = { ...m, atoms: m.atoms.map((a) => (a.id === 23 ? { ...a, color: "#cc0000" } : a.id === 26 || a.id === 27 ? { ...a, numberShown: "order" as const } : a)) };
    const put = {
      relations: [{ id: 1, kind: "electrons" as const, ends: [{ bond: carbonyl.id }, { atom: 7 }] }, { id: 2, kind: "orbital" as const, ends: [{ atom: 15 }], shape: { form: "p" as const } }],
      nextRelationId: 3,
      ringFills: { "14-15-16-17-18-19": "#ffee00" },
      captions: [{ id: 900, x: 20, y: 5, text: "4a", of: { atom: 40 } }],
    };
    /** What is tied to the drawing, or put on it, and still seen: its own words, its fill, its numbers by atom. */
    const kept = (d: WorkspaceDocument) => {
      const atoms = new Set(d.model.atoms.map((a) => a.id));
      const bonds = new Set(d.model.bonds.map((b) => b.id));
      const words = d.captions!.map((c) => [c.text, !!c.of && "atom" in c.of && atoms.has(c.of.atom)]);
      return {
        ends: (d.relations ?? []).map((r) => [r.id, r.ends.every((e) => ("bond" in e ? bonds.has(e.bond) : "atom" in e && atoms.has(e.atom)))]),
        filled: Object.keys(d.ringFills ?? {}).filter((key) => ringThere(d.model, key)),
        red: d.model.atoms.filter((a) => a.color).map((a) => a.id),
        numbered: d.model.atoms.filter((a) => a.numberShown).map((a) => a.id),
        words,
      };
    };
    const all = { ends: [[1, true], [2, true]], filled: ["14-15-16-17-18-19"], red: [23], numbered: [26, 27], words: [["4a", true]] };
    const written: Record<string, string[]> = { auto: ["OTBS"], byName: ["OTBS"], kept: [], drawnOut: [] };
    for (const [how, labels] of Object.entries(written)) {
      const p = page(drawn);
      p.doc.reset({ ...p.doc.getState(), ...put });
      const start = p.doc.getState();
      expect([how, kept(start)]).toEqual([how, all]);
      await p.cleanUpCalled({ ids: ["structure:1"], options: { labels: how } });
      const mine = p.doc.getState();
      expect([how, kept(mine)]).toEqual([how, all]);
      // (the silyl ether alone is written: its words name the structure, and are at an atom of it that is left)
      expect([how, mine.model.atoms.map((a) => a.el).filter((el) => ["NHBoc", "OBz", "OTs", "OTBS", "Boc", "Bz", "Ts", "TBS"].includes(el))]).toEqual([how, labels]);
      // (the person's, the key and *Clean up with options*: atom for atom, and its words, the same)
      const doc = createWorkspaceDocument();
      doc.reset({ ...doc.getState(), model: drawn, nextId: start.nextId, ...put });
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      await cleanUp(store, 1, askedOf({ labels: how } as Picks)).catch((e: unknown) => {
        if (!(e instanceof NotAllAsAsked)) throw e;
      });
      const theirs = doc.getState();
      expect([how, atomForAtom(theirs.model), theirs.captions, theirs.relations]).toEqual([how, atomForAtom(mine.model), mine.captions, mine.relations]);
      // (undone, the drawing as it was, with all that was on it; done again, as it was cleaned up)
      doc.undo();
      expect([how, atomForAtom(doc.getState().model), doc.getState().captions, kept(doc.getState())]).toEqual([how, atomForAtom(drawn), put.captions, all]);
      doc.redo();
      expect([how, atomForAtom(doc.getState().model), doc.getState().captions, kept(doc.getState())]).toEqual([how, atomForAtom(theirs.model), theirs.captions, all]);
    }
  }, measured(3_000));

  it.each([
    ["filled with a colour", { ringFills: { "7-8-9-10-12-13": "#ffee00" } }],
    ["given a circle", { aromaticRings: { "7-8-9-10-12-13": true } }],
  ])("leaves a ring %s drawn, its group with it", async (_what, ring) => {
    // (ethyl tosylate: its O 3, S 4, the ring 7 to 10, 12 and 13)
    const m = await awry("CCOS(=O)(=O)c1ccc(C)cc1");
    const none: { ringFills?: Record<string, string>; aromaticRings?: Record<string, boolean> } = {};
    for (const put of [none, { ...none, ...ring }]) {
      const p = page(m);
      p.doc.reset({ ...p.doc.getState(), ...put });
      await p.cleanUpCalled({ ids: ["structure:1"], options: { labels: "byName" } });
      const { model, ringFills, aromaticRings } = p.doc.getState();
      const kept = !!put.ringFills || !!put.aromaticRings;
      expect(model.atoms.some((a) => a.el === "OTs")).toBe(!kept);
      expect(ringThere(model, "7-8-9-10-12-13")).toBe(kept);
      if (kept) expect({ ...ringFills, ...aromaticRings }).toEqual({ ...put.ringFills, ...put.aromaticRings });
    }
  });

  it("lays an arrow with an end on what it moved again, as the screen does: its bend and side let go, what it means kept (docs/REFERENCES.md, *Move, turn, Clean-up*)", async () => {
    // (butan-2-ol drawn awry in the frame and an alkoxide's O, 6, beside it: an arrow from the O's lone pair onto C2 bent by hand, and one between C1 and C3 set on a side by hand, dashed, coloured)
    const at = (k: number, up: number) => ({ x: 40 + k * L * Math.cos(Math.PI / 6), y: 30 + up * L });
    const m: Model = {
      atoms: [
        { id: 1, el: "C", ...at(0, 0.5), r: 0.3 },
        { id: 2, el: "C", ...at(1, 0), r: 0.3 },
        { id: 3, el: "C", ...at(2, 0.6), r: 0.3 },
        { id: 4, el: "C", ...at(3, 0), r: 0.3 },
        { id: 5, el: "O", ...at(1, -1), r: 0.3 },
        { id: 6, el: "O", ...at(-1.5, 1.5), r: 0.3, charge: -1 },
      ],
      bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4), bond(14, 2, 5)],
    };
    const relations = [
      { id: 1, kind: "electrons" as const, ends: [{ atom: 6 }, { atom: 2 }], shape: { fromPair: true as const, bend: { along: 0.4, out: 1.1 } } },
      { id: 2, kind: "link" as const, ends: [{ atom: 1 }, { atom: 3 }], shape: { side: -1 as const, dash: true as const }, color: "#d62728" },
    ];
    const p = page(m);
    p.doc.reset({ ...p.doc.getState(), relations, nextRelationId: 3 });
    await p.cleanUpCalled({ ids: ["structure:1"] });
    expect(p.answers()).toEqual([{ ok: true, answer: { cleaned: ["structure:1"] } }]);
    const mine = p.doc.getState().relations;
    expect(mine).toEqual([
      { id: 1, kind: "electrons", ends: [{ atom: 6 }, { atom: 2 }], shape: { fromPair: true } },
      { id: 2, kind: "link", ends: [{ atom: 1 }, { atom: 3 }], shape: { dash: true }, color: "#d62728" },
    ]);
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: m, relations, nextRelationId: 3, nextId: 20 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    await cleanUp(store, 1);
    expect(doc.getState().relations).toEqual(mine);
    // (Discard: the arrows as they were)
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(p.doc.getState().relations).toEqual(relations);
  });
});
