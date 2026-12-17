/**
 * A group or a ring grown at one place (./grow): the one call Quick Add's field and a conversation's grow both make. Each of the
 * field's own cases typed in the field, Enter pressed, and the same text given to `grow` on a second page holding the same drawing:
 * the same page after, atom by atom and bond by bond, or the same refusal in the same words - and each a known answer written by hand.
 */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument, GROUP_STEP } from "../document";
import type { EditorState, Model } from "../store/types";
import { groupTyped } from "./quickAddSmiles";
import { enterDoes, fieldReadings, fieldRows } from "../quickAddSmiles";
import { grow, grownBy, NO_ATOM, NO_BOND, ONLY_RINGS_FUSE, putGrown, RING_STEP, type GrowOn } from "./grow";
import { ringAtPoint } from "./ringBySize";
import { identityOfDrawn } from "../chem/identityOf";
import { drawnFromSmiles } from "./smilesDrawn";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";

const L = NOMINAL_BOND_LENGTH;

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}

type St = () => EditorState;

/** Ethanol drawn by hand, flat: its CH3's carbon, its CH2's, its O. */
function ethanolDrawn(st: St): [number, number, number] {
  const c1 = st().addAtom(0, 0, "C");
  const c2 = st().addAtomBonded(c1, L * Math.cos(Math.PI / 6), L * Math.sin(Math.PI / 6));
  const o = st().addAtomBonded(c2, 2 * L * Math.cos(Math.PI / 6), 0, "O");
  return [c1, c2, o];
}

/** A carbon of four bonds, each to a carbon of one: its id. */
function quaternaryDrawn(st: St): number {
  const c = st().addAtom(0, 0, "C");
  for (let k = 0; k < 4; k++) st().addAtomBonded(c, L * Math.cos((k * Math.PI) / 2), L * Math.sin((k * Math.PI) / 2));
  return c;
}

/** A six-membered ring drawn by hand, regular, its middle at the origin; its atoms' ids, in order round it. */
function sixDrawn(st: St): number[] {
  const corners = ringAtPoint(6, { x: 0, y: 0 });
  const ids = [st().addAtom(corners[0].x, corners[0].y, "C")];
  for (const p of corners.slice(1)) ids.push(st().addAtomBonded(ids[ids.length - 1], p.x, p.y));
  st().connectAtoms(ids[5], ids[0], 1);
  return ids;
}

const bondOf = (st: St, a: number, b: number) => st().model.bonds.find((x) => [x.a, x.b].includes(a) && [x.a, x.b].includes(b))!.id;

/** Whether `drawn` is the structure `smiles` is - a known answer written by hand - by Meno's identity of each, as drawn. */
const isStructure = (drawn: Model, smiles: string) => identityOfDrawn(drawn).text === identityOfDrawn(drawnFromSmiles(smiles)).text;

/**
 * `text` given at the place `drawn` names, both ways, each on a page of its own holding the same drawing: typed in Quick Add's field
 * opened by Space pressed twice there and Enter pressed (`groupTyped`, `fieldReadings`, `enterDoes`); and given to `grow`, its edit
 * made by `putGrown`. Each page after, and its last step's name.
 */
function bothWays(drawn: (st: St) => GrowOn, text: string) {
  const field = editor();
  const on = drawn(field.st);
  field.st().setQuickAdd({ at: { x: 10, y: 5 }, x: 100, y: 100, within: { width: 800, height: 600 }, typed: true, aim: on });
  const typed = groupTyped(field.store, field.st().quickAdd!);
  const read = fieldReadings(text, true, typed);
  const does = enterDoes(fieldRows(read.readings, false, read.group), 0, false, read.group);
  if (!read.refused && does === "group") typed.draw(read.group!);
  const call = editor();
  const callOn = drawn(call.st);
  const grown = grow(call.st().model, callOn, text);
  if (grown.ok) putGrown(call.st(), grown.edit);
  return {
    field: { model: field.st().model, step: field.doc.history().undoLabel, depth: field.doc.history().undoDepth, refused: read.refused, does },
    call: { model: call.st().model, step: call.doc.history().undoLabel, depth: call.doc.history().undoDepth },
    grown,
  };
}

describe("grow gives the field's own edit: on an atom, the group joined by a bond of its own", () => {
  // (each a known answer written by hand: ethanol's CH3 carbon given the group)
  it.each([
    ["Ph", "OCCc1ccccc1"],
    ["OMe", "OCCOC"],
    ["Boc", "OCCC(=O)OC(C)(C)C"],
    ["CO2Et", "OCCC(=O)OCC"],
    ["NCS", "OCCN=C=S"],
    ["Cl", "OCCCl"],
    ["C", "OCCC"],
    ["Me", "OCCC"],
    ["*C(=O)C", "OCCC(C)=O"],
    ["*c1ccccc1", "OCCc1ccccc1"],
    ["*c1ccncc1", "OCCc1ccncc1"],
    ["*N1CCCC1", "OCCN1CCCC1"],
    ["6", "OCCC1CCCCC1"],
  ])("%s: the same page as the field draws, %s, one step to undo", (text, smiles) => {
    const both = bothWays((st) => ({ atom: ethanolDrawn(st)[0] }), text);
    expect(both.field.does).toBe("group");
    expect(both.grown.ok).toBe(true);
    expect(both.call.model).toEqual(both.field.model);
    expect(isStructure(both.call.model, smiles)).toBe(true);
    expect([both.call.step, both.call.depth]).toEqual([both.field.step, both.field.depth]);
    expect(both.call.step).toBe(text === "6" ? RING_STEP : GROUP_STEP);
  });

  it("a SMILES's \"*\" on ethanol's CH2: 3-hydroxybutan-2-one, as the field draws it", () => {
    const both = bothWays((st) => ({ atom: ethanolDrawn(st)[1] }), "*C(=O)C");
    expect(both.call.model).toEqual(both.field.model);
    expect(isStructure(both.call.model, "CC(O)C(C)=O")).toBe(true);
  });

  it("a five joined to a six's atom: cyclopentylcyclohexane, as the field draws it", () => {
    const both = bothWays((st) => ({ atom: sixDrawn(st)[0] }), "5");
    expect(both.call.model).toEqual(both.field.model);
    expect(isStructure(both.call.model, "C1CCC(CC1)C1CCCC1")).toBe(true);
  });
});

describe("grow gives the field's own edit: on a bond, a ring fused on it", () => {
  it("a six on ethanol's C-C: cyclohexanol, the bond and its atoms kept", () => {
    const both = bothWays((st) => {
      const [c1, c2] = ethanolDrawn(st);
      return { bond: bondOf(st, c1, c2) };
    }, "6");
    expect(both.call.model).toEqual(both.field.model);
    expect(isStructure(both.call.model, "OC1CCCCC1")).toBe(true);
    expect(both.call.step).toBe(RING_STEP);
  });

  it("a three on a six's bond, outside it: bicyclo[4.1.0]heptane", () => {
    const both = bothWays((st) => {
      const six = sixDrawn(st);
      return { bond: bondOf(st, six[0], six[1]) };
    }, "3");
    expect(both.call.model).toEqual(both.field.model);
    expect(isStructure(both.call.model, "C1CCC2CC2C1")).toBe(true);
    // (outside the six: each new corner further from its middle than the six's own)
    const six = new Set(both.call.model.atoms.slice(0, 6).map((a) => a.id));
    for (const a of both.call.model.atoms.filter((x) => !six.has(x.id))) expect(Math.hypot(a.x, a.y)).toBeGreaterThan(L);
  });

  it("with no pointer, a lone bond's ring goes on its upper side; a pointer below it puts it below", () => {
    const lone = (st: St) => {
      const a = st().addAtom(0, 0, "C");
      const b = st().addAtomBonded(a, L, 0);
      return bondOf(st, a, b);
    };
    const up = editor();
    const upOn = { bond: lone(up.st) };
    const grownUp = grow(up.st().model, upOn, "6");
    if (!grownUp.ok || !("ring" in grownUp.edit)) throw new Error("not grown");
    for (const p of grownUp.edit.ring.atoms) expect(p.y).toBeGreaterThan(0);
    const down = editor();
    const downOn = { bond: lone(down.st), pointer: { x: L / 2, y: -1 } };
    const grownDown = grow(down.st().model, downOn, "6");
    if (!grownDown.ok || !("ring" in grownDown.edit)) throw new Error("not grown");
    for (const p of grownDown.edit.ring.atoms) expect(p.y).toBeLessThan(0);
  });
});

describe("grow refuses where the field does, in the field's own words: nothing drawn either way", () => {
  it.each([
    ["OMe", "C has no room for another bond"],
    ["6", "C has no room for another bond"],
  ])("%s on a carbon of four bonds: %s", (text, why) => {
    const both = bothWays((st) => ({ atom: quaternaryDrawn(st) }), text);
    expect(both.field.refused?.why).toBe(why);
    expect(both.grown).toMatchObject({ ok: false, why });
    expect(both.call.model).toEqual(both.field.model);
    expect(both.call.depth).toBe(both.field.depth);
  });

  it("a ring on a bond from a carbon of four bonds: the fused ring would give it a fifth", () => {
    const both = bothWays((st) => {
      const c = quaternaryDrawn(st);
      return { bond: st().model.bonds.find((b) => b.a === c || b.b === c)!.id };
    }, "6");
    expect(both.field.refused?.why).toBe("C has no room for another bond");
    expect(both.grown).toMatchObject({ ok: false, why: "C has no room for another bond" });
    expect(both.call.model).toEqual(both.field.model);
  });

  it.each(["Ph", "OMe", "*C(=O)C"])("%s on a bond: %s", (text) => {
    const both = bothWays((st) => {
      const [c1, c2] = ethanolDrawn(st);
      return { bond: bondOf(st, c1, c2) };
    }, text);
    expect(both.field.refused?.why).toBe(ONLY_RINGS_FUSE);
    expect(both.grown).toMatchObject({ ok: false, why: ONLY_RINGS_FUSE });
    expect(both.call.model).toEqual(both.field.model);
  });

  it("a SMILES with two \"*\": the reader's own words, as the field's chip says them", () => {
    const both = bothWays((st) => ({ atom: ethanolDrawn(st)[0] }), "**C");
    expect(both.field.refused?.why).toBe('Mark where it is attached with one "*".');
    expect(both.grown).toEqual({ ok: false, why: 'Mark where it is attached with one "*".' });
  });
});

describe("grow, given a text the field would read as something else, says why it grows nothing", () => {
  it("a text that is no group, a number that is no ring's size, an element's symbol on a bond, an atom or bond not drawn", () => {
    const { st } = editor();
    const [c1, c2] = ethanolDrawn(st);
    const model = st().model;
    expect(grow(model, { atom: c1 }, "xyz")).toEqual({ ok: false, why: '"xyz" is not a group, an element or a SMILES with "*"' });
    expect(grow(model, { atom: c1 }, "21")).toEqual({ ok: false, why: "A ring's size is a whole number from 3 to 20, not 21" });
    expect(grow(model, { atom: c1 }, "2")).toEqual({ ok: false, why: "A ring's size is a whole number from 3 to 20, not 2" });
    expect(grow(model, { bond: bondOf(st, c1, c2) }, "C")).toEqual({ ok: false, why: ONLY_RINGS_FUSE });
    expect(grow(model, { atom: c1 }, "benzene")).toEqual({ ok: false, why: "benzene is a whole molecule, not a group: it is attached by none of its atoms" });
    expect(grow(model, { atom: 999 }, "Ph")).toMatchObject({ ok: false, why: NO_ATOM });
    expect(grow(model, { bond: 999 }, "6")).toMatchObject({ ok: false, why: NO_BOND });
    // (none where nothing is drawn to grow on: the field then draws nothing and refuses nothing)
    expect(grownBy(model, { atom: 999 }, { typed: "6", as: "ring", size: 6, label: "cyclohexyl", group: { atoms: [], bonds: [], attach: [] }, formula: "" } as never)).toBeNull();
    // (and nothing on the page was changed by any of it)
    expect(st().model).toBe(model);
  });
});
