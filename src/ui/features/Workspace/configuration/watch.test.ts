import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { configurationChanges } from "./changes";
import { MENO_MOVES, watchConfiguration } from "./watch";
import { cleanUp } from "../chem/cleanUp";
import { smilesDrawing } from "../chem/fromSmiles";
import { identityOfDrawn } from "../chem/identityOf";
import { cipMarksAsked } from "../chem/cipRun";
import { cipMarksOf } from "../chem/cipMarks";
import { newmanDrawing, spokeAngles } from "../projections/newman";
import { haworthDrawing } from "../projections/haworth";
import { chairDrawing, FIRST_FORM, seenPlaces } from "../projections/chair";
import { fusedOn } from "../projections/fuse";
import { projectionsIn } from "../projections/rings";
import type { Atom, Bond } from "../store/types";

// Foundation part 15, phase 2: a change of what the drawing states, said at its unit once the edit is done (the brief's known answers).

/** (R)-butan-2-ol drawn flat (its OH on a wedge toward the viewer: R; on a hash: S): C2 (id 1) with its methyl (2), its ethyl's CH2 (3) and CH3 (5), and its OH (4) on a wedge. */
function butanol(wedge: "up" | "down" | null = "up"): Model {
  const p = (deg: number, r = L) => ({ x: r * Math.cos((deg * Math.PI) / 180), y: r * Math.sin((deg * Math.PI) / 180) });
  const at = (id: number, q: { x: number; y: number }, el = "C") => ({ id, ...q, r: 0.9, el });
  const c3 = p(330);
  return {
    atoms: [at(1, p(0, 0)), at(2, p(210)), at(3, c3), at(4, p(90), "O"), at(5, { x: c3.x + L * Math.cos(Math.PI / 6), y: c3.y + L * Math.sin(Math.PI / 6) })],
    bonds: [
      { id: 10, a: 1, b: 2, order: 1 },
      { id: 11, a: 1, b: 3, order: 1 },
      { id: 12, a: 1, b: 4, order: 1, ...(wedge ? { stereo: wedge, narrow: 1 } : {}) },
      { id: 13, a: 3, b: 5, order: 1 },
    ],
  };
}

function page(model: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 100 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const stop = watchConfiguration(store, doc);
  const notes = () => store.getState().configurationNotes.map((n) => n.text);
  return { doc, store, stop, notes };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("a change of configuration said where an edit made it (part 15, phase 2)", () => {
  it("says a substituent dragged across its centre's other bond turned it - R, now S - and nothing for the undo that gives it back", async () => {
    const { store, doc, notes, stop } = page(butanol());
    // (the methyl dragged over to the other side of the C2-C3 bond)
    store.getState().moveAtoms([{ id: 2, x: L * 0.9, y: L * 0.5 }], "drag-1");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual(["C2: R, now S"]);
    // (the step named with what it did: the note's words, as an undo would take it back)
    expect(doc.history().undoLabel).toBe("move atoms: C2: R, now S");
    doc.undo();
    await vi.runAllTimersAsync();
    expect(notes()).toEqual(["C2: R, now S"]);
    stop();
  });

  it("says nothing of the chemist's own turn of the wedge through its cycle - drawn, the other way, plain: its label shows it", async () => {
    // (it used to say "C2: R, now S" for the hash and "C2: S, now unspecified" for the plain bond: both done by the chemist's own hand)
    const { store, doc, notes, stop } = page(butanol(null));
    store.getState().setBondStereo(12, "up");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    store.getState().setBondStereo(12, "down");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    // (the step's name in Edit > Undo: the action's own, no configuration words)
    expect(doc.history().undoLabel).toBe("change stereo");
    store.getState().setBondStereo(12, "none");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    expect(doc.history().undoLabel).toBe("change stereo");
    stop();
  });

  it("says nothing of a wedge turned wavy, nor of a stated R set to a hashed wedge from the bond's menu", async () => {
    const { store, doc, notes, stop } = page(butanol());
    store.getState().setBondsKind([12], "hashed-wedge");
    await vi.runAllTimersAsync();
    expect(store.getState().model.bonds.find((b) => b.id === 12)).toMatchObject({ stereo: "down", narrow: 1 });
    expect(notes()).toEqual([]);
    expect(doc.history().undoLabel).toBe("change bonds' kind");
    store.getState().setBondStereo(12, "wavy");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    stop();
  });

  it("says the change where the edit also moved the centre's own atoms, though it turned the wedge too", () => {
    // (one edit: the wedge made plain and the methyl dragged across the C2-C3 bond - more than a turn of the bond: said, now unspecified)
    const t = butanol();
    t.bonds = t.bonds.map((b) => (b.id === 12 ? { ...b, stereo: "none" as const } : b));
    t.atoms = t.atoms.map((a) => (a.id === 2 ? { ...a, x: L * 0.9, y: L * 0.5 } : a));
    expect(configurationChanges(butanol(), t, { byHand: true })).toEqual([{ unit: { kind: "centre", at: 1 }, how: "opened" }]);
  });

  it("says, of one edit that turned the wedge at one centre and dragged a group across at another, the other centre only", () => {
    // (two (R)-butan-2-ol units joined by their ethyls' ends: centres 1 and 21, each R as drawn (the file's first test). The edit makes
    //  centre 1's wedge a hash (R to S, by hand: nothing said) and drags centre 21's methyl, atom 22, across its C-C bond (R to S as in the
    //  first test: said). Without the rule both inverted, every unit of the structure: its mirror image.)
    const two = butanol();
    const pair: Model = { atoms: [...two.atoms, ...two.atoms.map((a) => ({ ...a, id: a.id + 20, y: a.y - 6 * L }))], bonds: [...two.bonds, ...two.bonds.map((b) => ({ ...b, id: b.id + 20, a: b.a + 20, b: b.b + 20, ...(b.narrow ? { narrow: b.narrow + 20 } : {}) }))] };
    const one: Model = { ...pair, bonds: [...pair.bonds, { id: 40, a: 5, b: 25, order: 1 }] };
    const edited: Model = {
      atoms: one.atoms.map((a) => (a.id === 22 ? { ...a, x: L * 0.9, y: L * 0.5 - 6 * L } : a)),
      bonds: one.bonds.map((b) => (b.id === 12 ? { ...b, stereo: "down" as const } : b)),
    };
    expect(configurationChanges(one, edited)).toEqual([{ unit: { kind: "centre", at: 1 }, how: "mirror" }]);
    expect(configurationChanges(one, edited, { byHand: true })).toEqual([{ unit: { kind: "centre", at: 21 }, how: "inverted" }]);
  });

  it("says a wedge one of Meno's moves turned as that move's, though a turn of the chemist's would say nothing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { doc, notes, stop } = page(butanol());
    // (a Clean-up that made the wedge a hash: what it must never do)
    doc.edit("clean up", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((b) => (b.id === 12 ? { ...b, stereo: "down" as const } : b)) } }));
    await vi.runAllTimersAsync();
    expect(notes()).toEqual(["changed by Clean-up: C2: R, now S"]);
    warn.mockRestore();
    stop();
  });

  it("says nothing for a bond added at the wedge's wide end, nor for an atom deleted at the centre", async () => {
    const { store, notes, stop } = page(butanol());
    const o = store.getState().addAtom(0, 2.5 * L, "C");
    store.getState().addBond(4, o, 1);
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    store.getState().deleteAtom(2);
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    stop();
  });

  it("says nothing where a centre lost one of its groups: deleted, it took the configuration with it", async () => {
    // (a fourth group, Cl, where the H was: a centre of four drawn groups; the Cl deleted, an H is back)
    const four = butanol();
    four.atoms.push({ id: 6, x: 0, y: -L, r: 0.9, el: "Cl" });
    four.bonds.push({ id: 14, a: 1, b: 6, order: 1 });
    const { store, notes, stop } = page(four);
    store.getState().deleteAtom(6);
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    stop();
  });

  it("drops what it would say where the drawing changed again before the descriptors came", async () => {
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: butanol(), nextId: 100 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    // (each answer held back until the test lets them go)
    const held: (() => void)[] = [];
    const answer = () => held.splice(0).forEach((go) => go());
    const ask = (m: Model, units?: { atoms: readonly number[]; bonds: readonly number[] }) =>
      new Promise<Awaited<ReturnType<typeof cipMarksAsked>>>((done) => held.push(() => void cipMarksAsked(m, units).then(done)));
    const stop = watchConfiguration(store, doc, ask);
    store.getState().moveAtoms([{ id: 2, x: L * 0.9, y: L * 0.5 }], "drag-5");
    await vi.runAllTimersAsync();
    expect(held).toHaveLength(2);
    // (another edit before the answer: an atom put down apart)
    store.getState().addAtom(20 * L, 0, "N");
    answer();
    await vi.runAllTimersAsync();
    expect(store.getState().configurationNotes).toEqual([]);
    stop();
  });

  it("says a centre no longer read where a drag puts two of its bonds in line, with the reader's words, and read again", async () => {
    const { store, notes, stop } = page(butanol());
    store.getState().moveAtoms([{ id: 2, x: -L, y: 0 }, { id: 3, x: L, y: 0 }, { id: 5, x: 2 * L, y: 0.5 * L }], "drag-2");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual(["C2: R, now unclear: two of its bonds in line or on top of each other"]);
    store.getState().moveAtoms(butanol().atoms.filter((a) => [2, 3, 5].includes(a.id)).map(({ id, x, y }) => ({ id, x, y })), "drag-3");
    await vi.runAllTimersAsync();
    expect(notes()[1]).toBe("C2: now R");
    stop();
  });

  it("says a centre no longer read also where its R or S is asked for: nothing rests there that says its marks cannot be read", async () => {
    const m = butanol();
    const { store, notes, stop } = page({ ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, stereoShown: true } : a)) });
    store.getState().moveAtoms([{ id: 2, x: -L, y: 0 }, { id: 3, x: L, y: 0 }, { id: 5, x: 2 * L, y: 0.5 * L }], "drag-2");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual(["C2: R, now unclear: two of its bonds in line or on top of each other"]);
    // (what rests there asked for: no label, and the pointer's words say no configuration is drawn - not that the marks are unreadable)
    const now = store.getState().model;
    const said = cipMarksOf(now);
    expect([...said.centres]).toEqual([]);
    expect(said.said.get("centre-1")).toBe("No R or S: no configuration is drawn here.");
    // (not asked for: nothing at all)
    expect([...cipMarksOf({ ...now, atoms: now.atoms.map((a) => ({ ...a, stereoShown: undefined })) }).said]).toEqual([]);
    stop();
  });

  it("says a drag once, as it ends: nothing while the atom is still being dragged", async () => {
    const { store, notes, stop } = page(butanol());
    store.setState({ moveDrag: { ...store.getState().moveDrag, active: true, atomId: 2 } });
    store.getState().moveAtoms([{ id: 2, x: L * 0.9, y: L * 0.5 }], "drag-4");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    store.setState({ moveDrag: { ...store.getState().moveDrag, active: false } });
    await vi.runAllTimersAsync();
    expect(notes()).toEqual(["C2: R, now S"]);
    stop();
  });

  it("says a structure whose every unit turned once: its mirror image", () => {
    // (two centres, each turned: the drawing mirrored by the chemist)
    const two = butanol();
    const mirrored = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: -a.x })) });
    const pair: Model = { atoms: [...two.atoms, ...two.atoms.map((a) => ({ ...a, id: a.id + 20, y: a.y - 6 * L }))], bonds: [...two.bonds, ...two.bonds.map((b) => ({ ...b, id: b.id + 20, a: b.a + 20, b: b.b + 20, ...(b.narrow ? { narrow: b.narrow + 20 } : {}) }))] };
    // (joined into one structure: a bond between the two ethyls' ends)
    const one: Model = { ...pair, bonds: [...pair.bonds, { id: 40, a: 5, b: 25, order: 1 }] };
    const changes = configurationChanges(one, mirrored(one));
    expect(changes).toEqual([{ unit: { kind: "centre", at: 1 }, how: "mirror" }]);
  });

  it("says nothing where the document is put in anew - a file opened - though its atoms have the ids of the drawing before", async () => {
    const { doc, notes, stop } = page(butanol());
    // (another drawing, the same ids, its OH on a hash: what an opened file brings, nothing done to it)
    const other = { ...butanol(), bonds: butanol().bonds.map((b) => (b.id === 12 ? { ...b, stereo: "down" as const } : b)) };
    doc.reset({ ...doc.getState(), model: other, nextId: 100 });
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    // (nor where the history is rewritten in place)
    doc.amend((d) => ({ ...d, model: butanol() }));
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    stop();
  });

  it("says each of two steps made in one moment as its own: a chemist's turn named on its step, never on the next one's", async () => {
    const { store, doc, notes, stop } = page(butanol());
    // (the turn, then an atom put down apart, before the page is idle: the turn is the first step's)
    store.getState().moveAtoms([{ id: 2, x: L * 0.9, y: L * 0.5 }], "drag-6");
    store.getState().addAtom(20 * L, 0, "N");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual(["C2: R, now S"]);
    // (the atom's step keeps its own name; the turn's step, no longer the one undo takes back, is not renamed)
    expect(doc.history().undoLabel).toBe("add atom");
    stop();
  });

  it("says a centre drawn wavy now marked unknown, though its bonds would leave its marks unread: the drawing says it is not known", () => {
    const t = butanol();
    t.atoms = t.atoms.map((x) => (x.id === 3 ? { ...x, x: L, y: 0 } : x.id === 2 ? { ...x, x: -L, y: 0 } : x));
    t.bonds = t.bonds.map((b) => (b.id === 12 ? { ...b, stereo: "wavy" as const } : b));
    expect(configurationChanges(butanol(), t)).toEqual([{ unit: { kind: "centre", at: 1 }, how: "unknown" }]);
  });

  it("says nothing of an edit undone before the page was idle, and one note for a drag's frames, one step", async () => {
    const { store, doc, notes, stop } = page(butanol());
    store.getState().moveAtoms([{ id: 2, x: L * 0.9, y: L * 0.5 }], "drag-7");
    doc.undo();
    await vi.runAllTimersAsync();
    expect(notes()).toEqual([]);
    // (two frames of one drag - one step, gone on with: said once)
    store.getState().moveAtoms([{ id: 2, x: L * 0.5, y: L * 0.2 }], "drag-8");
    store.getState().moveAtoms([{ id: 2, x: L * 0.9, y: L * 0.5 }], "drag-8");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual(["C2: R, now S"]);
    stop();
  });

  it("says nothing after Clean-up, which keeps every configuration", async () => {
    const { store, notes, stop } = page(butanol());
    vi.useRealTimers();
    await cleanUp(store);
    await new Promise((r) => setTimeout(r, 20));
    expect(notes()).toEqual([]);
    stop();
  });

  it("says nothing after Clean-up draws the H a wedge on a heavy bond stated: estradiol's three ring-fusion centres, then a turned one is inverted", async () => {
    // (estradiol drawn with its three ring-fusion H's; each H taken out and its centre stated by a wedge on a ring bond instead, the way
    //  the drawing's identity is unchanged: the H carried, Clean-up draws it and moves the wedge onto it)
    vi.useRealTimers();
    const drawn = await smilesDrawing("C[C@]12CC[C@H]3[C@@H](CCc4cc(O)ccc34)[C@@H]1CC[C@@H]2O");
    const want = identityOfDrawn(drawn).text;
    const hs = drawn.atoms.filter((a) => a.el === "H").map((a) => a.id);
    expect(hs).toHaveLength(3);
    let carried: Model = drawn;
    for (const h of hs) {
      const own = carried.bonds.find((b) => b.a === h || b.b === h)!;
      const centre = own.a === h ? own.b : own.a;
      const without: Model = { atoms: carried.atoms.filter((a) => a.id !== h), bonds: carried.bonds.filter((b) => b !== own) };
      const options = without.bonds
        .filter((b) => (b.a === centre || b.b === centre) && !b.stereo && b.order === 1 && !without.atoms.some((a) => a.el === "H" && (a.id === b.a || a.id === b.b)))
        .flatMap((b) => (["up", "down"] as const).map((stereo) => ({ ...(b.a === centre ? b : { ...b, a: b.b, b: b.a }), stereo, narrow: centre })));
      const next = options
        .map((w) => ({ ...without, bonds: without.bonds.map((b) => (b.id === w.id ? (w as typeof b) : b)) }))
        .find((m) => identityOfDrawn(m).text === want);
      expect(next, `a wedge stating the centre ${centre}`).toBeDefined();
      carried = next!;
    }
    expect(carried.atoms.some((a) => a.el === "H")).toBe(false);
    expect(identityOfDrawn(carried).text).toBe(want);
    const { store, notes, stop } = page(carried);
    await cleanUp(store);
    await new Promise((r) => setTimeout(r, 50));
    const after = store.getState().model;
    expect(after.atoms.filter((a) => a.el === "H")).toHaveLength(3);
    expect(identityOfDrawn(after).text).toBe(want);
    expect(notes()).toEqual([]);
    stop();
    // (one drawn H's wedge turned the other way: that centre, and only it, is inverted)
    const turned: Model = {
      ...after,
      bonds: after.bonds.map((b) => (b.id === after.bonds.find((x) => x.stereo && after.atoms.some((a) => a.el === "H" && (a.id === x.a || a.id === x.b)))!.id ? { ...b, stereo: b.stereo === "up" ? ("down" as const) : ("up" as const) } : b)),
    };
    const changes = configurationChanges(carried, turned);
    expect(changes.map((c) => c.how)).toEqual(["inverted"]);
  });

  it("says nothing when Clean-up draws a carried H hashed and the wedge on F is gone: a CHFClBr stated by its F", () => {
    const p = (deg: number) => ({ x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180) });
    const at = (id: number, q: { x: number; y: number }, el: string) => ({ id, ...q, r: 0.9, el });
    const atoms = [at(1, { x: 0, y: 0 }, "C"), at(2, p(90), "F"), at(3, p(210), "Cl"), at(4, p(330), "Br")];
    const was: Model = { atoms, bonds: [{ id: 10, a: 1, b: 2, order: 1, stereo: "up", narrow: 1 }, { id: 11, a: 1, b: 3, order: 1 }, { id: 12, a: 1, b: 4, order: 1 }] };
    // (F toward the viewer and the H carried, so away: the same as F in the plane and the H drawn on a hash)
    const now: Model = {
      atoms: [...atoms, at(5, p(90), "H")].map((a) => (a.id === 5 ? { ...a, x: 0.4 * L, y: 0.2 * L } : a)),
      bonds: [{ id: 10, a: 1, b: 2, order: 1 }, { id: 11, a: 1, b: 3, order: 1 }, { id: 12, a: 1, b: 4, order: 1 }, { id: 13, a: 1, b: 5, order: 1, stereo: "down", narrow: 1 }],
    };
    expect(identityOfDrawn(now).text).toBe(identityOfDrawn(was).text);
    expect(configurationChanges(was, now)).toEqual([]);
  });

  it("says nothing after Turn over, which exchanges solid and hashed wedges as it turns a drawing (Brecher 2008, GR-3)", async () => {
    const { store, notes, stop } = page(butanol());
    store.setState({ sel: { atoms: new Set([1, 2, 3, 4, 5]), bonds: new Set([10, 11, 12, 13]) } });
    store.getState().turnSelectionOver("vertical");
    await vi.runAllTimersAsync();
    expect(store.getState().model.bonds.find((b) => b.id === 12)!.stereo).toBe("down");
    expect(notes()).toEqual([]);
    stop();
  });

  it("says a change one of Meno's moves made as that move's, and logs it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { doc, notes, stop } = page(butanol());
    // (a move that turned the drawing over and kept its wedges as they were: what Turn over must never do)
    doc.edit("turn over", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: -a.x })) } }));
    await vi.runAllTimersAsync();
    expect(notes()).toEqual(["changed by Turn over: C2: R, now S"]);
    // (a move of Meno's keeps its own step's name)
    expect(doc.history().undoLabel).toBe("turn over");
    expect(warn).toHaveBeenCalledWith("Meno: Turn over changed a configuration");
    expect(MENO_MOVES["clean up"]).toBe("Clean-up");
    warn.mockRestore();
    stop();
  });
});

// Turn over keeps every configuration (docs/EDITOR-2D.md, *The configuration kept*): the same compound, seen from its other side. The answers
// are worked by hand from the places, y up, the compound viewed with its lowest group (an H, drawn or not) away: OH > C3 (ethyl) > C1 (methyl).
// Butan-2-ol as above: C2 (id 1) at the origin, the O (4) at 90 degrees, the methyl C1 (2) at 210, the ethyl's C3 (3) at 330.
// Before: the O behind (hashes stating C2): O (top) -> C3 (lower right) -> C1 (lower left) runs clockwise seen from the front, the H in
// front, so counterclockwise from the side away from the H: S. The O in front (a solid wedge stating C2): R.
describe("Turn over keeps every configuration", () => {
  const shown = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, stereoShown: true as const } : a)) });
  async function turned(m: Model, atoms: number[], bonds: number[], axis: "vertical" | "horizontal") {
    const pg = page(shown(m));
    // (an edit first, so that what the drawing states is kept)
    pg.doc.edit("move atoms", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + 0.001 })) } }));
    await vi.runAllTimersAsync();
    const label = (id = 1) => cipMarksOf(pg.doc.getState().model).centres.get(id) ?? null;
    const before = label();
    pg.store.setState({ configurationNotes: [], sel: { atoms: new Set(atoms), bonds: new Set(bonds) } });
    pg.store.getState().turnSelectionOver(axis);
    await vi.runAllTimersAsync();
    const model = pg.doc.getState().model;
    const out = { before, after: label(), notes: pg.notes(), model, bond: (id: number) => model.bonds.find((b) => b.id === id)!, label };
    pg.stop();
    return out;
  }
  const with12 = (w: Partial<Model["bonds"][number]>): Model => ({ ...butanol(null), bonds: butanol(null).bonds.map((b) => (b.id === 12 ? { ...b, ...w } : b)) });
  const whole = [[1, 2, 3, 4, 5], [10, 11, 12, 13]] as const;

  for (const axis of ["vertical", "horizontal"] as const) {
    it(`keeps S where the hashes are narrow at C2, the whole structure turned over (${axis})`, async () => {
      // (turned over, the O is in front and the order of the three is reversed in the page: O -> C3 -> C1 counterclockwise seen from the
      //  front, the H behind: S)
      const r = await turned(with12({ stereo: "down", narrow: 1 }), [...whole[0]], [...whole[1]], axis);
      expect([r.before, r.after, r.notes]).toEqual(["S", "S", []]);
      expect(r.bond(12)).toMatchObject({ stereo: "up", narrow: 1 });
    });

    it(`keeps S where the hashes are narrow at the O, stating C2 at their wide end (${axis})`, async () => {
      // (a hashed wedge narrow at the O, an end group, states C2 with the O behind - S, as the hashes narrow at C2 do. Turned over, the O is
      //  in front: a solid wedge narrow at C2, as in the case before - S. Today it became a solid wedge narrow at the O, which states
      //  nothing: "C2: S, now unspecified")
      const r = await turned(with12({ stereo: "down", narrow: 4 }), [...whole[0]], [...whole[1]], axis);
      expect([r.before, r.after, r.notes]).toEqual(["S", "S", []]);
      expect(r.bond(12)).toMatchObject({ stereo: "up", narrow: 1 });
    });

    it(`states nothing where a solid wedge narrow at the O stated nothing (${axis})`, async () => {
      // (a solid wedge the wrong way round, narrow at the O, states nothing at C2; turned over it must not start to: today it became
      //  hashes narrow at the O, read as stating C2 - R, a configuration that was never drawn)
      const r = await turned(with12({ stereo: "up", narrow: 4 }), [...whole[0]], [...whole[1]], axis);
      expect([r.before, r.after, r.notes]).toEqual([null, null, []]);
      expect(r.bond(12)).toMatchObject({ stereo: "up", narrow: 4 });
    });
  }

  it("keeps S where a line of hashes states C2, made a solid wedge narrow at C2", async () => {
    // (a line of hashes from C2 to the O, an end group, is read as hashes narrow at C2: S. Turned over, the O is in front: a wedge narrow
    //  at C2 - S, as above. Kept a line, it would state the O behind still, in the page's reversed order: R)
    const r = await turned(with12({ display: "hashed" }), [...whole[0]], [...whole[1]], "vertical");
    expect([r.before, r.after, r.notes]).toEqual(["S", "S", []]);
    expect(r.bond(12)).toMatchObject({ stereo: "up", narrow: 1 });
    expect(r.bond(12).display).toBeUndefined();
  });

  // (the structure's middle: x from -0.866 L to 1.732 L, y from -0.5 L (C1, C3) to L (the O) - so 0.25 L; top to bottom, each y goes to
  //  0.5 L - y: C2 to 0.5 L, C1 and C3 to L, the O to -0.5 L, C4 (5) to 0.5 L; each x as it was)
  const placesTurned = (m: Model) => {
    const y = Object.fromEntries(m.atoms.map((a) => [a.id, a.y / L]));
    expect(y[1]).toBeCloseTo(0.5);
    expect(y[2]).toBeCloseTo(1);
    expect(y[3]).toBeCloseTo(1);
    expect(y[4]).toBeCloseTo(-0.5);
    expect(y[5]).toBeCloseTo(0.5);
  };
  for (const [what, atoms, bonds] of [["the wedge's bond alone, with its two atoms (its menu)", [1, 4], [12]], ["one atom alone", [5], []]] as const)
    it(`turns the whole structure over where the selection is ${what}, and keeps S`, async () => {
      // (today a bond alone swapped its two atoms, C2 and the O, and exchanged the hashes: "C2: S, now R"; an atom alone did not move)
      const r = await turned(with12({ stereo: "down", narrow: 1 }), [...atoms], [...bonds], "horizontal");
      placesTurned(r.model);
      expect([r.before, r.after, r.notes]).toEqual(["S", "S", []]);
      expect(r.bond(12)).toMatchObject({ stereo: "up", narrow: 1 });
    });

  // Part of a structure turned over: each centre it touches keeps its configuration (in units of L, the C-H aside; triple products from
  // the centre, (a - d) . ((b - d) x (c - d)) over the groups a > b > c > d: positive is S, as for a, b, c counterclockwise at z = +0.3 in
  // front of d = (0, 0, -1)).
  it("keeps S where C2 is turned over with the O and the methyl but not the ethyl (left to right)", async () => {
    // (the selection's middle x = -0.433: C2 goes to (-0.866, 0), the O to (-0.866, 1), the methyl to (0, -0.5); the ethyl's C3 stays at
    //  (0.866, -0.5). Seen from C2, the O is straight up, C3 at -16 degrees and the methyl at -30: O -> C3 -> C1 still runs clockwise in
    //  the page, as before the move - so the O stays behind, the hashes kept: O behind, the H in front, S. Exchanged, as today, the O
    //  is in front: R)
    const r = await turned(with12({ stereo: "down", narrow: 1 }), [1, 2, 4], [10, 12], "vertical");
    expect([r.before, r.after, r.notes]).toEqual(["S", "S", []]);
    expect(r.bond(12)).toMatchObject({ stereo: "down", narrow: 1 });
  });

  it("keeps S where C2 stays and its methyl is turned over across its bond to C3 (left to right)", async () => {
    // (the methyl turned with a lone carbon (6) at (2.6, -0.5): their middle x = 0.867, the methyl to (2.6, -0.5). Seen from C2, the O
    //  is up, C3 at -30 degrees and the methyl at -11: O -> C3 -> C1 now runs counterclockwise in the page, so the O must come in front
    //  - the hashes made a wedge, though neither of their atoms moved: the H behind, counterclockwise, S. Kept as hashes, as today: R)
    const m = with12({ stereo: "down", narrow: 1 });
    const r = await turned({ ...m, atoms: [...m.atoms, { id: 6, x: 2.6 * L, y: -0.5 * L, r: 0.9, el: "C" }] }, [2, 6], [], "vertical");
    expect([r.before, r.after, r.notes]).toEqual(["S", "S", []]);
    expect(r.bond(12)).toMatchObject({ stereo: "up", narrow: 1 });
  });

  it("keeps S where a centre stated by a wedge and hashes stays and its methyl and ethyl are turned over (left to right)", async () => {
    // (C2 (1) with Cl (4) at 60 degrees on a wedge, Br (6) at 120 on hashes, the methyl (2) at 210, the ethyl's C3 (3) at 330 and C4 (5)
    //  at (1.732, 0); Br > Cl > C3 > C1. Before, h the depth: Br (-0.5, 0.866, -h), Cl (0.5, 0.866, h), C3 (0.866, -0.5, 0), C1
    //  (-0.866, -0.5, 0): the triple product 4.73 h, S. The methyl, C3 and C4 turned about x = 0.433: C1 to (1.732, -0.5), C3 to
    //  (0, -0.5). With both wedges exchanged - Br (-0.5, 0.866, h), Cl (0.5, 0.866, -h) - the triple product is 4.73 h again: S. Kept as
    //  they were, as today: -4.73 h, R)
    const m: Model = {
      atoms: [...butanol(null).atoms.filter((a) => a.id !== 4), { id: 4, x: 0.5 * L, y: 0.866 * L, r: 0.9, el: "Cl" }, { id: 6, x: -0.5 * L, y: 0.866 * L, r: 0.9, el: "Br" }],
      bonds: [...butanol(null).bonds.map((b) => (b.id === 12 ? { ...b, stereo: "up" as const, narrow: 1 } : b)), { id: 14, a: 1, b: 6, order: 1, stereo: "down", narrow: 1 }],
    };
    const r = await turned(m, [2, 3, 5], [13], "vertical");
    expect([r.before, r.after, r.notes]).toEqual(["S", "S", []]);
    expect([r.bond(12).stereo, r.bond(14).stereo]).toEqual(["down", "up"]);
  });
});

/** `m` with a group `el` (`id`, its bond `id + 1000`) on atom `on`, at (x, y). */
const withGroup = (m: Model, on: number, id: number, at: { x: number; y: number }, el = "C"): Model => ({
  atoms: [...m.atoms, { id, el, r: 0.9, x: at.x, y: at.y }],
  bonds: [...m.bonds, { id: id + 1000, a: on, b: id, order: 1 }],
});

/** A spoke of a Newman drawn at the origin, `deg` degrees counter-clockwise from the right, a bond length out. */
const spoke = (deg: number) => ({ x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180) });

/** A Newman pair as the tool draws it: the front carbon 1 (nearer), the back carbon 2, nothing on either. */
const newmanPair = (): Model => {
  const d = newmanDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 100 });
  return { atoms: [...d.atoms], bonds: [...d.bonds] };
};

/** A six-membered Haworth ring as the tool draws it (ring O 1, then C 2 to 6), with a group `el` added at each (ring place, face) given. */
function haworthWith(groups: readonly (readonly [number, 1 | -1, string])[]): { model: Model; steps: Model[] } {
  const d = haworthDrawing({ at: { x: 0, y: 0 }, size: 6, firstId: 1, firstBondId: 100 });
  let model: Model = { atoms: [...d.atoms], bonds: [...d.bonds] };
  const steps = [model];
  groups.forEach(([at, face, el], k) => {
    const free = d.solid.free.find((f) => f.at === at && f.face === face)!;
    const place = seenPlaces(d, at).find((p) => p.free === free)!;
    model = withGroup(model, d.ring[at], 50 + k, place.place, el);
    steps.push(model);
  });
  return { model, steps };
}

/** Each drawing of `steps` after the first made by one edit of the page, the notes after each. */
async function notesThrough(steps: readonly Model[]): Promise<string[][]> {
  const { doc, notes, stop } = page(steps[0]);
  const out: string[][] = [];
  for (const next of steps.slice(1)) {
    doc.edit("add bond", (s) => ({ ...s, model: next }));
    await vi.runAllTimersAsync();
    out.push(notes());
  }
  stop();
  return out;
}

describe("no note where the drawing stated no configuration: a projection's atom that is no stereocentre before or after", () => {
  it("says nothing as a Newman's back and front carbons get their methyls one by one", async () => {
    // (the back carbon's three methyls, then the front's: at every step each carbon holds two or more like groups - CH3 and CH3, or
    //  H and H - so neither is a stereocentre before or after any edit; the depths of a Newman's two carbons state nothing there.
    //  It said "C2: now unspecified" at the back's third methyl and "C3: now unspecified" at the front's)
    let m = newmanPair();
    const steps = [m];
    let id = 10;
    for (const deg of spokeAngles("B", true, false)) steps.push((m = withGroup(m, 2, id++, spoke(deg))));
    for (const deg of spokeAngles("A", false, false)) steps.push((m = withGroup(m, 1, id++, spoke(deg))));
    expect(await notesThrough(steps)).toEqual([[], [], [], [], [], []]);
    expect(configurationChanges(steps[2], steps[3], { byHand: true })).toEqual([]);
    expect(configurationChanges(steps[5], steps[6], { byHand: true })).toEqual([]);
  });

  it("says nothing as a Haworth ring carbon gets a methyl on each face", async () => {
    // (ring C 4 - place 3 - a methyl up: a stereocentre, its two ring branches unlike; then a methyl down: two methyls, none. The same
    //  at ring C 3 - place 2. Each second methyl is the chemist's own edit at that atom, which then sets nothing: no note. It said
    //  "C4: now unspecified" and "C3: S, now unspecified")
    const { steps } = haworthWith([
      [3, 1, "C"],
      [3, -1, "C"],
      [2, 1, "C"],
      [2, -1, "C"],
    ]);
    expect(await notesThrough(steps)).toEqual([[], [], [], []]);
  });

  it("still says a Newman's stated centre lost by an edit elsewhere: its back carbon dragged off the end-on view", async () => {
    // (butan-2-ol as a Newman: the front carbon 1 with OH (10) at 90 degrees and CH3 (11) at 210, its H at 330; the back carbon 2 with
    //  CH3 (12) at 30. Numbered in its own molecule: C1 the methyl 11, C2 the front carbon, C3 the back, C4 its methyl. y up, z toward
    //  the viewer; the front's groups lean toward the viewer (z = t > 0), the back carbon behind it (0, 0, -1). OH > C3 > C1 > H:
    //  OH (0, 1, t), C3 (0, 0, -1), C1 (-0.866, -0.5, t): OH . (C3 x C1) = (0, 1, t) . (-0.5, 0.866, 0) = 0.866 > 0, S (the sign is
    //  < 0 for R: an R drawn flat, its H behind, gives < 0). The back carbon dragged half a bond aside: no longer seen end-on, the depths state
    //  nothing at C2 - an edit at C3, not at C2: "C2: S, now unspecified")
    let m = newmanPair();
    m = withGroup(m, 1, 10, spoke(90), "O");
    m = withGroup(m, 1, 11, spoke(210));
    m = withGroup(m, 2, 12, spoke(30));
    const { store, notes, stop } = page(m);
    store.getState().moveAtoms([{ id: 2, x: 0.5 * L, y: 0 }], "drag-n");
    await vi.runAllTimersAsync();
    expect(notes()).toEqual(["C2: S, now unspecified"]);
    stop();
  });

  it("still says a Haworth's stated centre lost by an edit elsewhere: the ring O no longer drawn at its depth", async () => {
    // (oxane-2,3,4-triol as a Haworth: the ring O 1, C 2 (place 1) with OH up, C 3 (place 2) OH up, C 4 (place 3) OH down; numbered in
    //  its own molecule O1, C2 to C6 as the ring runs. At C2: O1 (C) > OH (H) > C3 > H. As drawn - y up the page, z toward the viewer -
    //  O1 at (-1, 2, -2.1) from C2, the OH (0, 2, 0), C3 (-1, -2, 2.1): O1 . (OH x C3) = (-1, 2, -2.1) . (4.2, 0, 2) = -8.4 < 0, R - as a
    //  beta-D-glucopyranose's C1, OH up beside the ring O, is R. The ring O given no depth - an edit of atom 1, not of C2 - leaves C2's
    //  groups no longer read as above and below the ring: "C2: R, now unspecified", named by the molecule's own numbering)
    const { model } = haworthWith([
      [1, 1, "O"],
      [2, 1, "O"],
      [3, -1, "O"],
    ]);
    const flat = { ...model, atoms: model.atoms.map((a) => (a.id === 1 ? { ...a, z: undefined } : a)) };
    expect(await notesThrough([model, flat])).toEqual([["C2: R, now unspecified"]]);
  });
});

describe("no note where a group takes the carried H of a stated centre and the centre is still stated", () => {
  /** A chair pair as *Fuse a chair* draws it (trans, on the first ring's second bond): ring-fusion atoms 2 and 3, the second ring's atoms 500 on. */
  function transPair(): Model {
    const d = chairDrawing({ at: { x: 0, y: 0 }, form: FIRST_FORM, flip: false, firstId: 1, firstBondId: 100 });
    const m: Model = { atoms: d.atoms, bonds: d.bonds };
    const f = fusedOn(m, new Set(m.atoms.map((a) => a.id)), 101, "trans");
    if (!f || "refused" in f) throw new Error("not fused");
    const ids = f.atoms.map((_, n) => 500 + n);
    const end = (e: { id: number } | { new: number }) => ("id" in e ? e.id : ids[e.new]);
    return {
      atoms: [...m.atoms, ...f.atoms.map((a, n) => ({ ...a, id: ids[n] }))],
      bonds: [...m.bonds, ...f.bonds.map((b, n) => ({ id: 600 + n, a: end(b.a), b: end(b.b), order: 1 as const }))],
    };
  }

  /** `m` with a methyl (atom `id`) on ring atom `on`, at the chair's free place there. */
  function withMethyl(m: Model, on: number, id: number): Model {
    const found = projectionsIn(m).find((p) => p.ring.includes(on))!;
    const k = found.index.get(on)!;
    const here = m.atoms.find((a) => a.id === on)!;
    const place = seenPlaces(found.drawing, k)[0];
    const at = { x: here.x + place.place.x - found.drawing.atoms[k].x, y: here.y + place.place.y - found.drawing.atoms[k].y };
    return { atoms: [...m.atoms, { id, el: "C", r: 0.9, ...at } as Atom], bonds: [...m.bonds, { id: id + 1000, a: on, b: id, order: 1 } as Bond] };
  }

  it("says nothing as a methyl is added at either ring-fusion atom of a trans chair pair", async () => {
    // (each fusion atom has one free place, axial, where its H is; a methyl there takes the H and the atom stays stated. It said
    //  "C4a: now unspecified" while what the atom keeps still held)
    const pair = transPair();
    for (const on of [2, 3]) {
      const { doc, notes, stop } = page({ atoms: [], bonds: [] });
      doc.edit("add", (s) => ({ ...s, model: pair }));
      await vi.runAllTimersAsync();
      const kept = doc.getState().model.atoms.find((a) => a.id === on)!.config;
      doc.edit("add bond", (s) => ({ ...s, model: withMethyl(s.model, on, 900) }));
      await vi.runAllTimersAsync();
      expect(notes()).toEqual([]);
      // (and what the atom keeps still holds, now with the methyl among its neighbours)
      const now = doc.getState().model.atoms.find((a) => a.id === on)!.config as { set: { neighbours: number[]; sense: number } };
      expect(now.set.neighbours).toContain(900);
      expect(now.set.sense).toBe((kept as { set: { sense: number } }).set.sense);
      stop();
    }
  });

  it("still says a stated centre that is really lost: its wedge gone from the drawing by an edit that is no turn of the bond", async () => {
    // ((R)-butan-2-ol with its wedge made plain and its OH moved in one edit - more than a turn of the bond: "C2: R, now unspecified")
    const plain = butanol(null);
    const moved = { ...plain, atoms: plain.atoms.map((a) => (a.id === 4 ? { ...a, x: 0.3 * L, y: 0.95 * L } : a)) };
    expect(await notesThrough([butanol(), moved])).toEqual([["C2: R, now unspecified"]]);
  });
});
