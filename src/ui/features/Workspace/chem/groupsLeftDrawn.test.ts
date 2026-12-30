/**
 * What a group is left drawn for (docs/LAYOUT-2D.md): Clean-up writes no group by name that would take away what is tied to its atoms or
 * put on them - an electron-pushing arrow or an arrow between atoms, an orbital, an atom map that stands, a colour, a number or a mark on
 * part of it, a ring filled with a colour or given a circle.
 * That group alone stays drawn out; the others are written as before. Asked for every group by its name, how many stayed, and why, is
 * said, on the screen and by a conversation. Known answers by hand: atoms are numbered as their SMILES writes them, from 1.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { abbreviationStructure } from "../../../../lib/chem/abbreviations";
import { elementOf } from "../../../../lib/chem/elements";
import type { Ref } from "../../../../lib/chem/reference";
import type { Relation } from "../../../../lib/chem/relation";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { measured } from "../../../../testing/timeouts";
import { createWorkspaceDocument, expandAbbreviation, setFigureChecked, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { joinedStructures } from "../utils/joinedParts";
import { atomAs } from "../utils/atomAs";
import { onAnotherMark, unwedgedMark } from "../utils/layoutMarks";
import { bondAs, readMarks } from "../utils/readMarks";
import { ringThere } from "../utils/rings";
import { drawnStructureBox } from "../utils/tiedCaptions";
import { tiedTo } from "../utils/tiedSaying";
import { mapStanding } from "./atomMap";
import { cleanUp } from "./cleanUp";
import { fragmentsHolding, nextFree } from "./pieces";
import { DRAWN_FLAT, type NotAllAsAsked } from "./cleanUpSaid";
import { drawnAt, heldMap, schemeOf } from "./testdata/reactionStep";
import { staySaid, type Stayed } from "./tiedTo";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

type Labels = CleanUpOptions["labels"];
const HARD = "This was hard to read.";
/** `m` with the atom `id` marked as hard to read, as it is drawn now: the mark stands. */
const unsureAtom = (m: Model, id: number): Model => ({ ...m, atoms: m.atoms.map((a) => (a.id === id ? { ...a, unsure: { said: [HARD], as: atomAs(a, m.bonds) } } : a)) });
const unsureBond = (m: Model, id: number): Model => ({ ...m, bonds: m.bonds.map((b) => (b.id === id ? { ...b, unsure: { said: [HARD], as: bondAs(b) } } : b)) });
const drawn = (smiles: string): Model => drawnAt(fromSmiles(smiles), 1, 0, 0);
const bondOf = (m: Model, a: number, b: number): number => m.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))!.id;
const electrons = (from: Ref, to: Ref, id = 1): Relation => ({ id, kind: "electrons", ends: [from, to] });
const link = (a: number, b: number, id = 1): Relation => ({ id, kind: "link", ends: [{ atom: a }, { atom: b }] });
const orbital = (on: Ref, form: "p" | "pi", id = 1): Relation => ({ id, kind: "orbital", ends: [on], shape: { form } });
/** The labels on a drawing, by the atom each stands at: Ts too, a group's label that is an element's symbol. */
const labels = (m: Model) => Object.fromEntries(m.atoms.filter((a) => !elementOf(a.el) || a.abbrev).map((a) => [a.id, a.el]));

/** A page holding `model` and `more`, to be cleaned up. */
function pageOf(model: Model, more: Partial<WorkspaceDocument> = {}) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: Math.max(nextFree(model), 9100) + 10, nextRelationId: (more.relations?.length ?? 0) + 1, ...more });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return {
    doc,
    model: () => store.getState().model,
    relations: () => doc.getState().relations ?? [],
    arrows: () => store.getState().arrows,
    maps: () => store.getState().structureMaps,
    /** Cleaned up whole, every structure: what was said, or null. */
    clean: async (labels: Labels = "auto", options: CleanUpOptions = CLEAN_UP_DEFAULTS) => cleanUp(store, null, { ...options, labels }).then(() => null, (e: unknown) => (e as Error).message),
  };
}

afterEach(() => vi.restoreAllMocks());

// (Boc-NH-(CH2)4-OTBS: the Boc's C=O is 6 and 7, its N 8, the chain 9 to 12, the silyl ether's O 13)
const BOC_OTBS = "CC(C)(C)OC(=O)NCCCCO[Si](C)(C)C(C)(C)C";

describe("an arrow drawn to a group's atoms", () => {
  it("with no arrow, both groups are written", async () => {
    const p = pageOf(drawn(BOC_OTBS));
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual({ 8: "NHBoc", 13: "OTBS" });
  });

  it.each<[string, (m: Model) => Relation, Record<number, string>]>([
    ["an electron-pushing arrow from the C=O to its O: the Boc drawn, the OTBS written", (m) => electrons({ bond: bondOf(m, 6, 7) }, { atom: 7 }), { 13: "OTBS" }],
    // (the silyl ether's O, drawn for the arrow that starts at it, has its TBS written on it)
    ["one from the OTBS oxygen to the C=O carbon", () => electrons({ atom: 13 }, { atom: 6 }), { 14: "TBS" }],
    ["one from the N's lone pair to the N-C bond: the N and the C=O drawn", (m) => electrons({ atom: 8 }, { bond: bondOf(m, 8, 6) }), { 6: "Boc", 13: "OTBS" }],
    ["one at the bond from the chain to the N, which a label leaves there", (m) => electrons({ bond: bondOf(m, 8, 9) }, { atom: 9 }), { 8: "NHBoc", 13: "OTBS" }],
    ["one from the C=O bond alone to a carbon of the chain", (m) => electrons({ bond: bondOf(m, 6, 7) }, { atom: 10 }), { 13: "OTBS" }],
    ["one to a gap at the C=O oxygen", () => electrons({ atom: 10 }, { gap: [7, 10] }), { 13: "OTBS" }],
    ["an arrow between a methyl of the Boc and the chain", () => link(1, 10), { 13: "OTBS" }],
  ])("%s", async (_what, arrow, left) => {
    const m = drawn(BOC_OTBS);
    const p = pageOf(m, { relations: [arrow(m)] });
    // (the Clean-up key says nothing of it)
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual(left);
    expect(p.relations()).toEqual([arrow(m)]);
    // (one step, taken back by one Undo)
    p.doc.undo();
    expect(p.model()).toEqual(m);
  });

  it("what is said is shown, though a smaller group inside the one that stays is written: a fluoride's arrow to the Si of a silyl ether, t-Bu and Me on it", async () => {
    // (benzyl tert-butyldimethylsilyl ether: Si 5; the fluoride 201)
    const ether = drawn("CC(C)(C)[Si](C)(C)OCc1ccccc1");
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: { ...ether, atoms: [...ether.atoms, { id: 201, el: "F", charge: -1, x: 12, y: 0, r: 0.9 }] }, relations: [electrons({ atom: 201 }, { atom: 5 })], nextId: 9100, nextRelationId: 2 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const said = await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, labels: "byName" }).then(() => null, (e: unknown) => e as NotAllAsAsked);
    const { model } = store.getState();
    expect(labels(model)).toMatchObject({ 2: "t-Bu", 6: "Me" });
    expect(said?.message).toBe("1 group was left drawn out, because of an arrow drawn to it.");
    // (about atoms that are all there: a line about one that is gone is out of sight)
    expect(said?.atoms).toContain(5);
    expect(tiedTo(said!.message, said!.atoms, model)?.hidden).toBe(false);
  });

  it("a group written but for one atom is not said to be left: Boc beside its N, an arrow on the N", async () => {
    const m = drawn(BOC_OTBS);
    const p = pageOf(m, { relations: [electrons({ atom: 8 }, { atom: 10 })] });
    expect(await p.clean("byName")).toBeNull();
    expect(labels(p.model())).toMatchObject({ 6: "Boc" });
    expect(p.model().atoms.find((a) => a.id === 8)?.el).toBe("N");
  });

  it("asked for by name, the group stays drawn and that is said; asked to be drawn out, nothing is", async () => {
    // (N-(4-methoxybutyl)tosylamide: S 8, its O's 9 and 10, N 11, OMe 16)
    const m = drawn("Cc1ccc(cc1)S(=O)(=O)NCCCCOC");
    const arrow = electrons({ bond: bondOf(m, 8, 9) }, { atom: 9 });
    const byName = pageOf(m, { relations: [arrow, link(3, 13, 2)] });
    expect(await byName.clean("byName")).toBe("1 group was left drawn out, because of an arrow drawn to it.");
    // (its methyl and the chain's CH2OCH3 written)
    expect(labels(byName.model())).toEqual({ 1: "Me", 15: "MOM" });
    expect(byName.relations()).toHaveLength(2);
    const out = pageOf(m, { relations: [arrow] });
    expect(await out.clean("drawnOut")).toBeNull();
    expect(labels(out.model())).toEqual({});
    expect(out.relations()).toEqual([arrow]);
  });

  it("an arrow to a label on the page stays at it: the label written again as it was, and in no larger one", async () => {
    // (ethyl tosylate, its OTs a label: C1, C2, OTs 3, the label's atom)
    const ots = drawn("CCO");
    const m: Model = { ...ots, atoms: ots.atoms.map((a) => (a.id === 3 ? { ...a, el: "OTs" } : a)) };
    const arrow = electrons({ bond: bondOf(m, 2, 3) }, { atom: 3 });
    for (const how of ["auto", "byName", "kept"] as const) {
      const p = pageOf(m, { relations: [arrow] });
      expect(await p.clean(how)).toBeNull();
      expect(labels(p.model())).toMatchObject({ 3: "OTs" });
      expect(p.relations()).toEqual([arrow]);
    }
    // (a Boc written on an N: with it in one label where nothing is tied to it, beside it where an arrow is)
    const boc = drawn("CNCCCCCCCC");
    const n: Model = { ...boc, atoms: boc.atoms.map((a) => (a.id === 1 ? { ...a, el: "Boc" } : a)) };
    const free = pageOf(n);
    expect(await free.clean()).toBeNull();
    expect(labels(free.model())).toEqual({ 2: "NHBoc" });
    const tied = pageOf(n, { relations: [electrons({ atom: 2 }, { atom: 1 })] });
    expect(await tied.clean()).toBeNull();
    expect(labels(tied.model())).toEqual({ 1: "Boc" });
    expect(tied.relations()).toHaveLength(1);
  });

  it("on a bond from a metal to a ring drawn bond by bond, it is on the ring's one bond after, and holds no other group", async () => {
    // (ferrocene, its iron 100 bonded to each of the ten CH's; and on the page beside it an anisole with an OTBS)
    const cp = (first: number, y: number): Model => {
      const at = (k: number) => ({ x: 1.2 * Math.cos((2 * Math.PI * k) / 5), y: y + 0.4 * Math.sin((2 * Math.PI * k) / 5) });
      return {
        atoms: Array.from({ length: 5 }, (_, k) => ({ id: first + k, el: "C", r: 0.9, ...at(k) })),
        bonds: [0, 1, 2, 3, 4].flatMap((k) => [
          { id: first + 10 + k, a: first + k, b: first + ((k + 1) % 5), order: 1 as const },
          { id: first + 20 + k, a: 100, b: first + k, order: 1 as const },
        ]),
      };
    };
    const [top, bottom] = [cp(1, 2), cp(41, -2)];
    const ether = drawn("CCCCO[Si](C)(C)C(C)(C)C");
    // (hung on the upper ring by its first carbon)
    const chain: Model = { atoms: ether.atoms.map((a) => ({ ...a, id: a.id + 200, x: a.x + 3, y: a.y + 3 })), bonds: ether.bonds.map((b) => ({ ...b, id: b.id + 200, a: b.a + 200, b: b.b + 200 })) };
    const m: Model = { atoms: [{ id: 100, el: "Fe", r: 0.9, x: 0, y: 0 }, ...top.atoms, ...bottom.atoms, ...chain.atoms], bonds: [...top.bonds, ...bottom.bonds, ...chain.bonds, { id: 400, a: 1, b: 201, order: 1 }] };
    const on: Relation[] = [electrons({ bond: 21 }, { atom: 100 }), electrons({ bond: 63 }, { atom: 100 }, 2)];
    const p = pageOf(m, { relations: on });
    expect(await p.clean()).toBeNull();
    const { atoms, bonds } = p.model();
    const [upper, lower] = [1, 41].map((c) => bonds.find((b) => b.endpoints?.includes(c))!.id);
    expect(bonds.filter((b) => atoms.find((a) => a.id === b.a)?.el === "Fe")).toHaveLength(2);
    expect(p.relations()).toEqual([electrons({ bond: upper }, { atom: 100 }), electrons({ bond: lower }, { atom: 100 }, 2)]);
    expect(labels(p.model())).toMatchObject({ 205: "OTBS" });
    p.doc.undo();
    expect(p.relations()).toEqual(on);
    p.doc.redo();
    expect(p.relations()).toHaveLength(2);
  });

  it("between two bonds from a metal to one ring, it is from the ring's one bond after to where the other was", async () => {
    // (a cyclopentadienyl drawn bond by bond on an Fe(CO)2Cl: an arrow from one of its five to the next, and one to the third)
    const m: Model = {
      atoms: [
        { id: 100, el: "Fe", r: 0.9, x: 0, y: 0 },
        ...Array.from({ length: 5 }, (_, k) => ({ id: 1 + k, el: "C", r: 0.9, x: 1.2 * Math.cos((2 * Math.PI * k) / 5), y: 2 + 0.4 * Math.sin((2 * Math.PI * k) / 5) })),
        { id: 101, el: "Cl", r: 0.9, x: 0, y: -1.5 },
      ],
      bonds: [
        ...[0, 1, 2, 3, 4].flatMap((k) => [
          { id: 11 + k, a: 1 + k, b: 1 + ((k + 1) % 5), order: 1 as const },
          { id: 21 + k, a: 100, b: 1 + k, order: 1 as const },
        ]),
        { id: 31, a: 100, b: 101, order: 1 },
      ],
    };
    const on: Relation[] = [electrons({ bond: 21 }, { bond: 22 }), electrons({ bond: 23 }, { bond: 21 }, 2)];
    const p = pageOf(m, { relations: on });
    expect(await p.clean()).toBeNull();
    const ring = p.model().bonds.find((b) => b.endpoints?.includes(1))!.id;
    expect(p.relations()).toEqual([electrons({ bond: ring }, { gap: [100, 2] }), electrons({ bond: ring }, { gap: [100, 1] }, 2)]);
    // (and again: as they are)
    expect(await p.clean()).toBeNull();
    expect(p.relations()).toHaveLength(2);
    p.doc.undo();
    expect(p.relations()).toEqual(on);
  });

  it("Draw flat keeps it too", async () => {
    const m = drawn(BOC_OTBS);
    const arrow = electrons({ bond: bondOf(m, 6, 7) }, { atom: 7 });
    const p = pageOf(m, { relations: [arrow] });
    expect(await p.clean("auto", DRAWN_FLAT)).toBeNull();
    expect(p.relations()).toEqual([arrow]);
  });
});

describe("an orbital on a group's atoms", () => {
  // (N-(4-methoxybutyl)tosylamide: the ring 2 to 7, S 8, its O's 9 and 10, N 11, OMe 16)
  const TOSYLAMIDE = "Cc1ccc(cc1)S(=O)(=O)NCCCCOC";

  it.each<[string, (m: Model) => Relation]>([
    ["a p orbital on a carbon of the ring", () => orbital({ atom: 3 }, "p")],
    ["a pi orbital on a bond of the ring", (m) => orbital({ bond: bondOf(m, 3, 4) }, "pi")],
  ])("%s keeps the tosyl drawn, and that is said where every group is asked for by its name", async (_what, on) => {
    const m = drawn(TOSYLAMIDE);
    const free = pageOf(m);
    expect(await free.clean()).toBeNull();
    expect(labels(free.model())).toEqual({ 11: "NHTs" });
    const p = pageOf(m, { relations: [on(m)] });
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual({});
    expect(p.relations()).toMatchObject([{ kind: "orbital", ends: on(m).ends }]);
    const byName = pageOf(m, { relations: [on(m)] });
    expect(await byName.clean("byName")).toBe("1 group was left drawn out, because of an orbital drawn on it.");
    expect(byName.relations()).toHaveLength(1);
  });

  it("one on the N alone leaves the tosyl to be written; one free on the page holds nothing", async () => {
    const m = drawn(TOSYLAMIDE);
    const p = pageOf(m, { relations: [orbital({ atom: 11 }, "p")] });
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual({ 8: "Ts" });
    expect(p.relations()).toHaveLength(1);
    const beside = pageOf(m, { relations: [{ id: 1, kind: "orbital", ends: [], at: { x: 30, y: 30 }, shape: { form: "p" } }] });
    expect(await beside.clean()).toBeNull();
    expect(labels(beside.model())).toEqual({ 11: "NHTs" });
    expect(beside.relations()).toHaveLength(1);
  });
});

describe("an atom map that stands", () => {
  // (a silyl ether's ketone reduced: both structures' atoms all paired)
  const KETONE = "O=C(C)CCO[Si](C)(C)C(C)(C)C";
  const ALCOHOL = "OC(C)CCO[Si](C)(C)C(C)(C)C";
  const step = () => schemeOf([KETONE, ALCOHOL], [13]);

  it("keeps every group of its structures drawn, on its arrow or between two structures with none", async () => {
    const { model, arrows, ids } = step();
    const onArrow = pageOf(model, { arrows });
    expect(mapStanding(onArrow.arrows()[0], onArrow.model())).toBe("ready");
    expect(await onArrow.clean()).toBeNull();
    expect(labels(onArrow.model())).toEqual({});
    expect(mapStanding(onArrow.arrows()[0], onArrow.model())).toBe("ready");
    const map = heldMap(model, ids[0], ids[1], new Map(ids[1].map((id, i) => [id, ids[0][i]])));
    const between = pageOf(model, { structureMaps: [{ id: 1, map }], nextStructureMapId: 2 });
    expect(await between.clean()).toBeNull();
    expect(labels(between.model())).toEqual({});
    expect(mapStanding({ atomMap: between.maps()[0].map }, between.model())).toBe("ready");
  });

  it("asked for by name, says how many and why", async () => {
    const { model, arrows } = step();
    const p = pageOf(model, { arrows });
    // (each structure's CH3 and OTBS)
    expect(await p.clean("byName")).toBe("4 groups were left drawn out, because of the atom map.");
    expect(mapStanding(p.arrows()[0], p.model())).toBe("ready");
  });

  it("no longer standing, or of an arrow crossed out, holds nothing back", async () => {
    const { model, arrows } = step();
    // (the ketone's O given a charge since)
    const changed: Model = { ...model, atoms: model.atoms.map((a) => (a.id === 101 ? { ...a, charge: -1 } : a)) };
    const p = pageOf(changed, { arrows });
    expect(mapStanding(p.arrows()[0], p.model())).toBe("changed");
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual({ 6: "OTBS", 106: "OTBS" });
    // (its map with it still: the reaction said not to go)
    const crossed = pageOf(model, { arrows: [{ ...arrows[0], kind: "noReaction" }] });
    expect(crossed.arrows()[0].atomMap).toBeDefined();
    expect(await crossed.clean()).toBeNull();
    expect(labels(crossed.model())).toEqual({ 6: "OTBS", 106: "OTBS" });
  });

  it("a structure of no map beside them has its groups written", async () => {
    const { model, arrows } = step();
    const beside = drawnAt(fromSmiles(BOC_OTBS), 501, 0, -12);
    const p = pageOf({ atoms: [...model.atoms, ...beside.atoms], bonds: [...model.bonds, ...beside.bonds] }, { arrows });
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual({ 508: "NHBoc", 513: "OTBS" });
    expect(mapStanding(p.arrows()[0], p.model())).toBe("ready");
  });

  it("a label it was made of stays written, and that is said where every one is asked to be drawn out", async () => {
    // (O 1, C 2, CH3 3, CH2 4 and 5, and OTBS 6, a label; the alcohol's from 101)
    const { model, arrows, ids } = schemeOf(["O=C(C)CCO", "OC(C)CCO"], [6]);
    const m: Model = { ...model, atoms: model.atoms.map((a) => (a.id === 6 || a.id === 106 ? { ...a, el: "OTBS" } : a)) };
    const map = heldMap(m, ids[0], ids[1], new Map(ids[1].map((id, i) => [id, ids[0][i]])));
    for (const [how, said] of [["auto", null], ["drawnOut", "2 labels were left written, because of the atom map."]] as const) {
      const p = pageOf(m, { arrows: [{ ...arrows[0], atomMap: map }] });
      expect(mapStanding(p.arrows()[0], p.model())).toBe("ready");
      expect(await p.clean(how)).toBe(said);
      expect(labels(p.model())).toEqual({ 6: "OTBS", 106: "OTBS" });
      expect(mapStanding(p.arrows()[0], p.model())).toBe("ready");
    }
  });

  it("an H drawn on a centre it was made of is drawn again", async () => {
    // (butan-2-ol, its H drawn: atom 5; the ketone after, unmapped)
    const { model, arrows, ids } = schemeOf(["CC[C@H](O)C", "CCC(=O)C"], [5]);
    const h = nextFree(model);
    const c = model.atoms.find((a) => a.id === ids[0][2])!;
    const m: Model = { atoms: [...model.atoms, { id: h, x: c.x + 0.2, y: c.y + 1.4, r: 0.9, el: "H" }], bonds: [...model.bonds, { id: h + 1, a: c.id, b: h, order: 1 }] };
    const map = heldMap(m, [...ids[0], h], ids[1], new Map(ids[1].map((id, i) => [id, ids[0][i]])));
    const p = pageOf(m, { arrows: [{ ...arrows[0], atomMap: map }] });
    expect(mapStanding(p.arrows()[0], p.model())).toBe("incomplete");
    expect(await p.clean()).toBeNull();
    expect(p.model().atoms.some((a) => a.id === h)).toBe(true);
    expect(mapStanding(p.arrows()[0], p.model())).toBe("incomplete");
  });
});

describe("what is put on part of a group", () => {
  const paint = (m: Model, atoms: readonly number[], look: { color?: string; highlight?: string }): Model => ({
    atoms: m.atoms.map((a) => (atoms.includes(a.id) ? { ...a, ...look } : a)),
    bonds: m.bonds.map((b) => (atoms.includes(b.a) && atoms.includes(b.b) ? { ...b, ...look } : b)),
  });
  const RED = "#cc0000";
  const YELLOW = "#ffee00";

  it("a colour or a highlight on part of it keeps it drawn; on all of it, its label takes it", async () => {
    const m = drawn(BOC_OTBS);
    // (the Boc's C=O alone in red)
    const part = pageOf(paint(m, [6, 7], { color: RED }));
    expect(await part.clean()).toBeNull();
    expect(labels(part.model())).toEqual({ 13: "OTBS" });
    expect(part.model().atoms.filter((a) => a.color).map((a) => a.id)).toEqual([6, 7]);
    // (the whole Boc-NH in red, the OTBS highlighted)
    const all = pageOf(paint(paint(m, [1, 2, 3, 4, 5, 6, 7, 8], { color: RED }), [13, 14, 15, 16, 17, 18, 19, 20], { highlight: YELLOW }));
    expect(await all.clean()).toBeNull();
    expect(labels(all.model())).toEqual({ 8: "NHBoc", 13: "OTBS" });
    expect(all.model().atoms.find((a) => a.id === 8)).toMatchObject({ el: "NHBoc", color: RED });
    expect(all.model().atoms.find((a) => a.id === 13)).toMatchObject({ el: "OTBS", highlight: YELLOW });
    // (the whole structure in one colour: written as with none)
    const whole = pageOf(paint(m, m.atoms.map((a) => a.id), { color: RED }));
    expect(await whole.clean()).toBeNull();
    expect(labels(whole.model())).toEqual({ 8: "NHBoc", 13: "OTBS" });
    expect(whole.model().atoms.every((a) => a.color === RED)).toBe(true);
  });

  it("a number shown on one of its atoms, or what is unsure in it, keeps it drawn; asked for by name, that is said", async () => {
    const m = drawn("Cc1ccc(cc1)S(=O)(=O)NCCCCOC");
    const numbered: Model = { ...m, atoms: m.atoms.map((a) => (a.id === 3 ? { ...a, numberShown: "order" as const } : a)) };
    for (const put of [numbered, unsureAtom(m, 3)]) {
      const p = pageOf(put);
      expect(await p.clean("byName")).toBe("1 group was left drawn out, because of a colour, a number or a mark on part of it.");
      const { numberShown, unsure } = put.atoms.find((a) => a.id === 3)!;
      expect(p.model().atoms.find((a) => a.id === 3)).toMatchObject({ ...(numberShown ? { numberShown } : {}), ...(unsure ? { unsure } : {}) });
      expect([...readMarks(p.model()).atoms.keys()]).toEqual(unsure ? [3] : []);
    }
    // (a structure numbered whole is written as with no numbers)
    const all = pageOf({ ...m, atoms: m.atoms.map((a) => ({ ...a, numberShown: "order" as const })) });
    expect(await all.clean()).toBeNull();
    expect(labels(all.model())).toEqual({ 11: "NHTs" });
    expect(all.model().atoms.every((a) => a.numberShown === "order")).toBe(true);
    // (nothing asked for by name: nothing said)
    const key = pageOf(unsureBond(m, bondOf(m, 8, 9)));
    expect(await key.clean()).toBeNull();
    expect(labels(key.model())).toEqual({});
    expect([...readMarks(key.model()).bonds.keys()]).toEqual([bondOf(m, 8, 9)]);
  });

  it("a mark that no longer stands holds nothing, nor does Clean-up's own on an atom that lies on another", async () => {
    // (the tosylamide's S and one of its bonds marked, and each changed since)
    const m = drawn("Cc1ccc(cc1)S(=O)(=O)NCCCCOC");
    const stale = { said: [HARD], as: "O|0|1" };
    const atom: Model = { ...m, atoms: m.atoms.map((a) => (a.id === 8 ? { ...a, unsure: stale } : a)) };
    const bond: Model = { ...m, bonds: m.bonds.map((b) => (b.id === bondOf(m, 8, 9) ? { ...b, unsure: { ...stale, as: "1|none||" } } : b)) };
    // (its methyl put down on the chain's carbon 13, and so marked)
    const [on, under] = [1, 13].map((id) => m.atoms.find((a) => a.id === id)!);
    const lying: Model = { ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, x: under.x, y: under.y, unsure: onAnotherMark(on, m.bonds) } : a)) };
    expect([...readMarks(lying).atoms.keys()]).toEqual([1]);
    for (const page of [atom, bond, lying]) {
      const p = pageOf(page);
      expect(await p.clean()).toBeNull();
      expect(labels(p.model())).toEqual({ 11: "NHTs" });
    }
    // (and of a label on the page, a phenyl's: drawn out by the key, as one with no mark is)
    const ph = drawn("CCCCCCCCCC");
    const p = pageOf({ ...ph, atoms: ph.atoms.map((a) => (a.id === 1 ? { ...a, el: "Ph", unsure: stale } : a)) });
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual({});
  });

  it("a centre marked as arranged no way that was given holds nothing: SF4Cl drawn out is written again, which says no more of it", async () => {
    // (2-(SF4Cl)ethanol, its label drawn out: S 1, and which of its atoms are across from each other not given)
    const ethanol = drawn("CCCO");
    const label: Model = { ...ethanol, atoms: ethanol.atoms.map((a) => (a.id === 1 ? { ...a, el: "SF4Cl" } : a)) };
    const out = expandAbbreviation({ ...createWorkspaceDocument().getState(), model: label, nextId: 100 }, 1).model;
    expect([...readMarks(out).atoms.keys()]).toEqual([1]);
    for (const how of ["auto", "byName"] as const) {
      const p = pageOf(out);
      expect(await p.clean(how)).toBeNull();
      expect(labels(p.model())).toEqual({ 1: "SF4Cl" });
      expect(readMarks(p.model()).atoms.size).toBe(0);
    }
    // (an arrow to one of its F's does hold it)
    const f = out.atoms.find((a) => a.el === "F")!.id;
    const p = pageOf(out, { relations: [electrons({ atom: 4 }, { atom: f })] });
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual({});
  });

  it("a label with a mark that stands stays that label, which the mark is about; asked for every one drawn out, that is said", async () => {
    const m = drawn("CCCCCCCCCC");
    const ph = unsureAtom({ ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, el: "Ph" } : a)) }, 1);
    for (const [how, said] of [["auto", null], ["drawnOut", "1 label was left written, because of a mark on it."]] as const) {
      const p = pageOf(ph);
      expect(await p.clean(how)).toBe(said);
      expect(labels(p.model())).toEqual({ 1: "Ph" });
      expect([...readMarks(p.model()).atoms]).toEqual([[1, HARD]]);
    }
  });

  it("a mark that stands outlasts every wedge Clean-up draws anew at its part, and holds its group again the next time", async () => {
    // (aspartame: its two centres 5 and 16, the CH2 of its phenylalanine 6, the N 17 and the CH2 18 of its aspartic acid. Its OMe written,
    //  each centre has its wedge on another bond)
    const m = drawn("COC(=O)[C@H](Cc1ccccc1)NC(=O)[C@@H](N)CC(=O)O");
    const [on, along] = [[5, 6, 16, 17, 18], [bondOf(m, 5, 6), bondOf(m, 16, 17), bondOf(m, 16, 18)]];
    const p = pageOf(along.reduce(unsureBond, on.reduce(unsureAtom, m)));
    await p.clean("byNameAlkylsDrawn");
    expect(labels(p.model())).toEqual({ 2: "OMe" });
    for (const id of along) expect(bondAs(p.model().bonds.find((b) => b.id === id)!)).not.toBe(bondAs(m.bonds.find((b) => b.id === id)!));
    for (let k = 0; k < 2; k++) {
      const marks = readMarks(p.model());
      expect([[...marks.atoms.keys()], [...marks.bonds.keys()].sort((a, b) => a - b)]).toEqual([on, along]);
      await p.clean("byName");
    }
  }, measured(3_000));

  it("so does Clean-up's own mark of an atom whose wedges it took off, where a wedge beside it moves onto its bond", async () => {
    const m = drawn("COC(=O)[C@H](Cc1ccccc1)NC(=O)[C@@H](N)CC(=O)O");
    // (on the CH2 of its phenylalanine 6 and the N 17 of its aspartic acid: each centre has its wedge on another bond after)
    const on = [6, 17];
    const marked = { ...m, atoms: m.atoms.map((a) => (on.includes(a.id) ? { ...a, unsure: unwedgedMark(a, m.bonds, "it keeps none") } : a)) };
    const p = pageOf(marked);
    await p.clean("byNameAlkylsDrawn");
    const moved = on.filter((id) => atomAs(p.model().atoms.find((a) => a.id === id)!, p.model().bonds) !== atomAs(m.atoms.find((a) => a.id === id)!, m.bonds));
    expect(moved.length).toBeGreaterThan(0);
    const marks = readMarks(p.model()).atoms;
    expect([...marks.keys()].sort((a, b) => a - b)).toEqual(on);
    expect(marks.get(17)).toBe("Its wedges were taken off: they did not say its configuration (it keeps none).");
    expect(p.model().atoms.find((a) => a.id === 17)!.unsure!.as).toMatch(/^unwedged\|/);
  }, measured(3_000));

  it("a mark of a structure checked against its figure, which shows none, holds nothing; no longer checked, it does", async () => {
    const seen = { sha256: "a".repeat(64), x: 0, y: 0, bond: 14.4 };
    const read = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, seen })) });
    const decane = drawn("CCCCCCCCCC");
    const ph = read(unsureAtom({ ...decane, atoms: decane.atoms.map((a) => (a.id === 1 ? { ...a, el: "Ph" } : a)) }, 1));
    const boc = read(unsureAtom(unsureBond(drawn(BOC_OTBS), bondOf(drawn(BOC_OTBS), 5, 6)), 6));
    for (const [page, how, written, held] of [[ph, "drawnOut", {}, "1 label was left written, because of a mark on it."], [boc, "byName", null, "1 group was left drawn out, because of a colour, a number or a mark on part of it."]] as const) {
      const p = pageOf(page);
      const ids = page.atoms.map((a) => a.id);
      p.doc.edit("check", (d) => setFigureChecked(d, ids, true));
      expect(await p.clean(how)).toBeNull();
      if (written) expect(labels(p.model())).toEqual(written);
      else expect(Object.values(labels(p.model()))).toContain("NHBoc");
      p.doc.undo();
      p.doc.edit("check", (d) => setFigureChecked(d, ids, false));
      expect(await p.clean(how)).toBe(held);
    }
  }, measured(3_000));

  it("a ring given a circle stays drawn, its group with it; one whose circle is taken off does not", async () => {
    // (octyl tosylate: its O 9, S 10, the ring 13 to 16, 18 and 19)
    const m = drawn("CCCCCCCCOS(=O)(=O)c1ccc(C)cc1");
    const RING = "13-14-15-16-18-19";
    expect(ringThere(m, RING)).toBe(true);
    const p = pageOf(m, { aromaticRings: { [RING]: true } });
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual({});
    expect(ringThere(p.model(), RING)).toBe(true);
    expect(p.doc.getState().aromaticRings).toEqual({ [RING]: true });
    const byName = pageOf(m, { aromaticRings: { [RING]: true } });
    expect(await byName.clean("byName")).toBe("1 group was left drawn out, because of a colour, a number or a mark on part of it.");
    const off = pageOf(m, { aromaticRings: { [RING]: false } });
    expect(await off.clean()).toBeNull();
    expect(labels(off.model())).toEqual({ 9: "OTs" });
  });

  it("a ring filled with a colour stays drawn, its group with it; a ring no longer there holds nothing", async () => {
    // (hexyl tosylate: its O 7, S 8, the ring 11 to 14, 16 and 17 - and below it, from 101, the same with no fill)
    const TOSYLATE = "CCCCCCOS(=O)(=O)c1ccc(C)cc1";
    const RING = "11-12-13-14-16-17";
    const [m, other] = [drawn(TOSYLATE), drawnAt(fromSmiles(TOSYLATE), 101, 0, -12)];
    const both: Model = { atoms: [...m.atoms, ...other.atoms], bonds: [...m.bonds, ...other.bonds] };
    const p = pageOf(both, { ringFills: { [RING]: YELLOW } });
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual({ 107: "OTs" });
    expect(ringThere(p.model(), RING)).toBe(true);
    expect(p.doc.getState().ringFills).toEqual({ [RING]: YELLOW });
    // (asked for by name, said)
    const byName = pageOf(m, { ringFills: { [RING]: YELLOW } });
    expect(await byName.clean("byName")).toBe("1 group was left drawn out, because of a colour, a number or a mark on part of it.");
    expect(ringThere(byName.model(), RING)).toBe(true);
    const gone = pageOf(m, { ringFills: { "11-12-13-14-16-18": YELLOW } });
    expect(await gone.clean()).toBeNull();
    expect(labels(gone.model())).toEqual({ 7: "OTs" });
  });

  it("a single bond drawn bold, hashed or dashed in it does; a double bond's own line does not", async () => {
    const m = drawn(BOC_OTBS);
    const side = pageOf({ ...m, bonds: m.bonds.map((b) => (b.order === 2 ? { ...b, display: "bold" as const } : b)) });
    expect(await side.clean()).toBeNull();
    expect(labels(side.model())).toEqual({ 8: "NHBoc", 13: "OTBS" });
    for (const display of ["bold", "hashed", "dashed"] as const) {
      const p = pageOf({ ...m, bonds: m.bonds.map((b) => (b.id === bondOf(m, 5, 6) ? { ...b, display } : b)) });
      expect(await p.clean()).toBeNull();
      expect(labels(p.model())).toEqual({ 13: "OTBS" });
      expect(p.model().bonds.filter((b) => b.display === display)).toHaveLength(1);
    }
  });

  it("the front edge of a ring drawn in perspective holds nothing: a phenyl so drawn is written Ph", async () => {
    // (decyl phenyl ether's ring: atoms 12 to 17, 12 on the O)
    const m = drawn("CCCCCCCCCCOc1ccccc1");
    // (its front edge a single bond, 13-14 or 14-15 as the ring is drawn, and the bond on either side)
    const single = m.bonds.find((b) => b.id === bondOf(m, 14, 15))!.order === 1;
    const [p, q, r, t] = single ? [13, 14, 15, 16] : [12, 13, 14, 15];
    const sides = new Map([[bondOf(m, p, q), p], [bondOf(m, r, t), t]]);
    const ring = { ...m, bonds: m.bonds.map((b) => (b.id === bondOf(m, q, r) ? { ...b, display: "bold" as const } : b)) };
    const edged = { ...m, bonds: ring.bonds.map((b) => (sides.has(b.id) ? { ...b, display: "wedge" as const, narrow: sides.get(b.id) } : b)) };
    const [flat, seen] = [pageOf(ring), pageOf(edged)];
    await flat.clean("byName");
    await seen.clean("byName");
    const phenyls = (of: Model) => Object.values(labels(of)).filter((l) => l.includes("Ph"));
    expect(phenyls(flat.model())).toEqual([]);
    expect(phenyls(seen.model())).toEqual(["OPh"]);
  });

  it("a salt made one structure stays one, its anion's label drawn out", async () => {
    // (benzyltrimethylammonium, atom 1 a methyl's, and PF6- as its label, atom 90)
    const cation = drawn("C[N+](C)(C)Cc1ccccc1");
    const right = Math.max(...cation.atoms.map((a) => a.x)) + 5;
    const p = pageOf(joinedStructures({ atoms: [...cation.atoms, { id: 90, el: "PF6-", x: right, y: 0, r: 0.3 }], bonds: cation.bonds }, [1, 90]));
    await p.clean("drawnOut");
    expect(labels(p.model())).toEqual({});
    expect(p.model().atoms).toHaveLength(cation.atoms.length + 7);
    expect(fragmentsHolding(p.model(), [1])).toEqual([new Set(p.model().atoms.map((a) => a.id))]);
  });

  it("so does one a group of which is written: the label is of the structure its atoms were of", async () => {
    // (Boc-NH-(CH2)4-OTBS and a water beside it, made one structure)
    const m = drawn(BOC_OTBS);
    const p = pageOf(joinedStructures({ atoms: [...m.atoms, { id: 90, el: "O", x: Math.max(...m.atoms.map((a) => a.x)) + 5, y: 0, r: 0.9 }], bonds: m.bonds }, [1, 90]));
    expect(await p.clean()).toBeNull();
    expect(labels(p.model())).toEqual({ 8: "NHBoc", 13: "OTBS" });
    expect(fragmentsHolding(p.model(), [90])).toEqual([new Set(p.model().atoms.map((a) => a.id))]);
    expect(p.model().atoms.every((a) => a.joined != null)).toBe(true);
  });

  it("a label on the page keeps its colour, its number and its mark: in no larger label, but where that is of one look", async () => {
    // (N-methylnonylamine, its methyl a Boc's label: atom 1, the N atom 2)
    const amine = drawn("CNCCCCCCCC");
    const boc = (put: object): Model => ({ ...amine, atoms: amine.atoms.map((a) => (a.id === 1 ? { ...a, el: "Boc", ...put } : a)) });
    const mark = unsureAtom(boc({}), 1).atoms.find((a) => a.id === 1)!.unsure;
    for (const put of [{ color: RED }, { highlight: YELLOW }, { unsure: mark }, { numberShown: "order" as const }, { weight: "bold" as const }]) {
      const p = pageOf(boc(put));
      expect(await p.clean()).toBeNull();
      expect(labels(p.model())).toEqual({ 1: "Boc" });
      expect(p.model().atoms.find((a) => a.id === 1)).toMatchObject(put);
    }
    const red = boc({});
    const all = pageOf(paint(red, red.atoms.map((a) => a.id), { color: RED }));
    expect(await all.clean()).toBeNull();
    expect(labels(all.model())).toEqual({ 2: "NHBoc" });
    expect(all.model().atoms.every((a) => a.color === RED)).toBe(true);
    const bold = pageOf({ ...red, atoms: red.atoms.map((a) => ({ ...a, weight: "bold" as const })) });
    expect(await bold.clean()).toBeNull();
    expect(labels(bold.model())).toEqual({ 2: "NHBoc" });
    expect(bold.model().atoms.every((a) => a.weight === "bold")).toBe(true);
  });

  it("a label drawn out gives its atoms and bonds its colour and highlight, its atoms its weight, and the atom it stands at its number", () => {
    const { model, nextId } = { model: drawn("CCO"), nextId: 100 };
    const doc = { ...createWorkspaceDocument().getState(), nextId, model: { ...model, atoms: model.atoms.map((a) => (a.id === 3 ? { ...a, el: "OTBS", color: RED, highlight: YELLOW, weight: "bold" as const, numberShown: "order" as const } : a)) } };
    const out = expandAbbreviation(doc, 3).model;
    // (O, Si and six C)
    const group = out.atoms.filter((a) => a.id === 3 || a.id >= 100);
    expect(group).toHaveLength(8);
    expect(group.every((a) => a.color === RED && a.highlight === YELLOW && a.weight === "bold")).toBe(true);
    expect(out.bonds.some((b) => "weight" in b)).toBe(false);
    expect(out.bonds.filter((b) => b.color === RED && b.highlight === YELLOW)).toHaveLength(7);
    expect(out.atoms.filter((a) => a.color)).toHaveLength(8);
    expect(out.atoms.filter((a) => a.numberShown).map((a) => [a.id, a.el])).toEqual([[3, "O"]]);
    // (a group handed to it to put in the label's place - an R-group's choice - is that group, with nothing of the label's look)
    const own = expandAbbreviation(doc, 3, abbreviationStructure("OMe")!).model;
    expect(own.atoms.filter((a) => a.color || a.highlight || a.weight || a.numberShown)).toEqual([]);
    expect(own.bonds.filter((b) => b.color || b.highlight)).toEqual([]);
  });
});

describe("words that belong to a structure", () => {
  const words = (atom: number, at: { x: number; y: number }) => ({ captions: [{ id: 900, ...at, text: "4a", of: { atom } }], nextId: 9200 });

  it("name the structure and hold nothing: tied by an atom a label takes in, they are the structure's by one that is left, and by the first again with an Undo", async () => {
    const m = drawn(BOC_OTBS);
    // (a methyl of the Boc, a methyl of the t-Bu on the Si)
    for (const atom of [1, 18]) {
      const p = pageOf(m, words(atom, { x: 5, y: -6 }));
      expect(await p.clean()).toBeNull();
      expect(labels(p.model())).toEqual({ 8: "NHBoc", 13: "OTBS" });
      const now = p.doc.getState().captions!;
      expect(now).toMatchObject([{ text: "4a" }]);
      expect(p.model().atoms.map((a) => a.id)).toContain((now[0].of as { atom: number }).atom);
      p.doc.undo();
      expect(p.doc.getState().captions).toEqual(words(atom, { x: 5, y: -6 }).captions);
      p.doc.redo();
      expect(p.doc.getState().captions).toEqual(now);
    }
  });

  it("stay its words where none of the atoms it had is left: ethyl benzoate, a phenyl with its CO2Et written, made an ethyl with its OBz", async () => {
    // (the phenyl 1 to 6, the label 7)
    const toluene = drawn("c1ccccc1C");
    const m: Model = { ...toluene, atoms: toluene.atoms.map((a) => (a.id === 7 ? { ...a, el: "CO2Et" } : a)) };
    for (const atom of [2, 7]) {
      const p = pageOf(m, words(atom, { x: 1, y: -6 }));
      expect(await p.clean("byName")).toBeNull();
      expect(Object.values(labels(p.model()))).toEqual(["OBz"]);
      expect(p.model().atoms.filter((a) => m.atoms.some((x) => x.id === a.id))).toEqual([]);
      const now = p.doc.getState().captions!;
      expect(now).toMatchObject([{ text: "4a" }]);
      expect(p.model().atoms.map((a) => a.id)).toContain((now[0].of as { atom: number }).atom);
      // (as far below its box as they were, and as far to a side)
      const [was, is] = [m, p.model()].map((x) => drawnStructureBox(x, new Set(x.atoms.map((a) => a.id)))!);
      expect(is.y0 - now[0].y).toBeCloseTo(was.y0 - -6, 6);
      expect(now[0].x - (is.x0 + is.x1) / 2).toBeCloseTo(1 - (was.x0 + was.x1) / 2, 6);
      p.doc.undo();
      expect(p.doc.getState().captions).toEqual(words(atom, { x: 1, y: -6 }).captions);
    }
  });
});

describe("what is said", () => {
  const s = (why: Stayed["why"], label?: true): Stayed => ({ atoms: [1], why, ...(label ? { label } : {}) });
  it.each<[Stayed[], string | null]>([
    [[], null],
    [[s("arrow")], "1 group was left drawn out, because of an arrow drawn to it."],
    [[s("arrow"), s("arrow")], "2 groups were left drawn out, because of arrows drawn to them."],
    [[s("arrow"), s("map"), s("map")], "3 groups were left drawn out, because of an arrow drawn to one and the atom map."],
    [[s("orbital")], "1 group was left drawn out, because of an orbital drawn on it."],
    [[s("orbital"), s("orbital"), s("arrow")], "3 groups were left drawn out, because of an arrow drawn to one and orbitals drawn on them."],
    [[s("mark"), s("mark")], "2 groups were left drawn out, because of a colour, a number or a mark on part of them."],
    [[s("map", true)], "1 label was left written, because of the atom map."],
    [[s("mark", true), s("mark", true)], "2 labels were left written, because of marks on them."],
    [[s("mark"), s("map", true), s("mark", true)], "1 group was left drawn out, because of a colour, a number or a mark on part of it. 2 labels were left written, because of the atom map and a mark on one."],
  ])("%#", (stayed, said) => expect(staySaid(stayed)).toBe(said));
});
