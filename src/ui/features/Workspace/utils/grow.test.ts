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
import { grow, grownBy, NO_ATOM, NO_BOND, NO_PLACE, ONLY_RINGS_FUSE, putGrown, RING_STEP, SPIRO_ON_AN_ATOM, type GrowOn } from "./grow";
import { ringAtPoint } from "./ringBySize";
import { identityOfDrawn } from "../chem/identityOf";
import { partFormula } from "../chem/formulasWritten";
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
function bothWays(drawn: (st: St) => GrowOn, text: string, page = editor) {
  const field = page();
  const on = drawn(field.st);
  field.st().setQuickAdd({ at: { x: 10, y: 5 }, x: 100, y: 100, within: { width: 800, height: 600 }, typed: true, aim: on });
  const typed = groupTyped(field.store, field.st().quickAdd!);
  const read = fieldReadings(text, true, typed);
  const does = enterDoes(fieldRows(read.readings, false, read.group), 0, false, read.group);
  if (!read.refused && does === "group") typed.draw(read.group!);
  const call = page();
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

describe("a ring with the atom in it, \"spiro 5\": the same page as the field draws, and a known answer", () => {
  /** A regular ring of `n` drawn by hand, its first atom `el`, charged `charge`; that atom's id. */
  const ringWith = (n: number, el = "C", charge = 0) => (st: St): GrowOn => {
    const corners = ringAtPoint(n, { x: 0, y: 0 });
    const ids = [st().addAtom(corners[0].x, corners[0].y, el)];
    for (const p of corners.slice(1)) ids.push(st().addAtomBonded(ids[ids.length - 1], p.x, p.y));
    st().connectAtoms(ids[n - 1], ids[0], 1);
    if (charge) st().stepCharge(ids[0], charge as 1);
    return { atom: ids[0] };
  };
  /** A 1,3-dioxolane, C2 between its two O's: that carbon. */
  const dioxolane = (st: St): GrowOn => {
    const [c2, ...rest] = ringAtPoint(5, { x: 0, y: 0 });
    const ids = [st().addAtom(c2.x, c2.y, "C")];
    rest.forEach((p, k) => ids.push(st().addAtomBonded(ids[k], p.x, p.y, k === 0 || k === 3 ? "O" : "C")));
    st().connectAtoms(ids[4], ids[0], 1);
    return { atom: ids[0] };
  };
  /** Two atoms joined by a bond of `order`: the second's id. */
  const pair = (el: string, order: 1 | 2 = 1) => (st: St): GrowOn => {
    const c1 = st().addAtom(0, 0, "C");
    const x = st().addAtomBonded(c1, L, 0, el, order);
    return { atom: x };
  };
  /** Propane drawn as a chain: its CH2. */
  const propane = (st: St): GrowOn => {
    const c1 = st().addAtom(0, 0, "C");
    const c2 = st().addAtomBonded(c1, L * Math.cos(Math.PI / 6), L * Math.sin(Math.PI / 6));
    st().addAtomBonded(c2, 2 * L * Math.cos(Math.PI / 6), 0);
    return { atom: c2 };
  };

  // (each structure and formula written by hand: the ring adds one CH2 fewer than its size, and takes two H from the atom)
  it.each<[string, (st: St) => GrowOn, string, string, string]>([
    ["cyclohexane: spiro[4.5]decane", ringWith(6), "spiro 5", "C1CCC2(CC1)CCCC2", "C10H18"],
    ["1,3-dioxolane's C2: 1,4-dioxaspiro[4.5]decane, cyclohexanone's ketal", dioxolane, "spiro 6", "C1CCC2(CC1)OCCO2", "C8H14O2"],
    ["cyclopropane: spiropentane", ringWith(3), "spiro 3", "C1CC12CC2", "C5H8"],
    ["cyclobutane: spiro[3.3]heptane", ringWith(4), "Spiro 4", "C1CC2(C1)CCC2", "C7H12"],
    ["propane's CH2: 1,1-dimethylcyclopropane", propane, "spiro 3", "CC1(C)CC1", "C5H10"],
    ["ethane's CH3: methylcyclohexane", pair("C"), "spiro6", "CC1CCCCC1", "C7H14"],
    ["ethene's CH2: methylidenecyclopentane", pair("C", 2), "spiro 5", "C=C1CCCC1", "C6H10"],
    ["methylamine's N: 1-methylpyrrolidine", pair("N"), "spiro 5", "CN1CCCC1", "C5H11N"],
    ["piperidinium's N+, of two H: 5-azoniaspiro[4.5]decane", ringWith(6, "N", 1), "spiro 5", "C1CC[N+]2(CC1)CCCC2", "C9H18N+"],
    ["silinane's Si: 5-silaspiro[4.5]decane", ringWith(6, "Si"), "spiro 5", "C1CC[Si]2(CC1)CCCC2", "C9H18Si"],
    ["methylphosphine's P: 1-methylphospholane", pair("P"), "spiro 5", "CP1CCCC1", "C5H11P"],
    ["phosphinanium's P+, of two H: a spirophosphonium", ringWith(6, "P", 1), "spiro 5", "C1CC[P+]2(CC1)CCCC2", "C9H18P+"],
  ])("%s", (_, drawn, text, smiles, formula) => {
    const both = bothWays(drawn, text);
    expect(both.field.does).toBe("group");
    expect(both.grown.ok).toBe(true);
    expect(both.call.model).toEqual(both.field.model);
    expect(isStructure(both.call.model, smiles)).toBe(true);
    expect(partFormula(both.call.model)).toBe(formula);
    expect([both.call.step, both.call.depth]).toEqual([both.field.step, both.field.depth]);
    expect(both.call.step).toBe(RING_STEP);
    // (spiro is said only of a compound that is: two rings, one atom in both)
    const rings = both.call.model.bonds.length - both.call.model.atoms.length + 1;
    expect(both.grown.reading).toMatchObject({ name: rings === 2 ? `Spiro ring of ${text.slice(-1)}` : `Ring of ${text.slice(-1)} with this atom` });
  });

  it.each<[string, (st: St) => GrowOn, string, string]>([
    ["piperidine's N, of one H", ringWith(6, "N"), "Spiro ring of 5", "N has no room for two more bonds"],
    ["phosphinane's P, of one H", ringWith(6, "P"), "Spiro ring of 5", "P has no room for two more bonds"],
    ["thiane's S, of none", ringWith(6, "S"), "Spiro ring of 5", "S has no room for two more bonds"],
    ["methanol's O, of one H", pair("O"), "Ring of 5 with this atom", "O has no room for two more bonds"],
    ["a carbon of four bonds", (st) => ({ atom: quaternaryDrawn(st) }), "Ring of 5 with this atom", "C has no room for two more bonds"],
    ["a bond", (st) => { const [a, b] = ethanolDrawn(st); return { bond: bondOf(st, a, b) }; }, "Spiro ring of 5", SPIRO_ON_AN_ATOM],
  ])("%s refuses it, in the same words in the field: nothing drawn", (_, drawn, head, why) => {
    const both = bothWays(drawn, "spiro 5");
    expect(both.field.refused).toMatchObject({ head, why });
    expect(both.grown).toMatchObject({ ok: false, why });
    expect(both.call.model).toEqual(both.field.model);
    expect(both.call.depth).toBe(both.field.depth);
  });

  it("where the page has no free place for it, says so, and draws nothing", () => {
    const shut = (st: St): GrowOn => {
      const c = st().addAtom(0, 0, "C");
      for (let k = 0; k < 24; k++) st().addAtom(L * Math.cos((k * Math.PI) / 12), L * Math.sin((k * Math.PI) / 12), "C");
      return { atom: c };
    };
    const both = bothWays(shut, "spiro 6");
    expect(both.field.refused?.why).toBe(NO_PLACE);
    expect(both.grown).toMatchObject({ ok: false, why: NO_PLACE });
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

/** A page holding `model` as drawn. */
function pageHolding(model: Model) {
  const page = editor();
  page.doc.reset({ ...page.doc.getState(), model, nextId: 1000 });
  return page;
}

/** The atoms of `m` that a path of bonds leads to from `id`, and their bonds: one structure, as drawn. */
function structureOf(m: Model, id: number): Model {
  const ids = new Set([id]);
  for (const a of ids) for (const b of m.bonds) if (b.a === a || b.b === a) ids.add(b.a === a ? b.b : b.a);
  return { atoms: m.atoms.filter((a) => ids.has(a.id)), bonds: m.bonds.filter((b) => ids.has(b.a)) };
}

/** How near the two nearest atoms of `m` are, in bond lengths. */
const nearest = (m: Model) => Math.min(...m.atoms.flatMap((p, i) => m.atoms.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y)))) / L;

describe("a ring fused on the bond of a bay closes on the bay's own atoms, as the sheet of rings goes on", () => {
  // (each a known answer written by hand: the arene, a ring of six on each of its bonds in turn; how many of them make the compound
  //  named - the bonds round its bays, or beside its fusion atoms - and by how many new carbons)
  it.each([
    ["naphthalene, on a bond next to the middle one: 2,3-dihydro-1H-phenalene", "c1ccc2ccccc2c1", 4, 3, "C1Cc2cccc3cccc(C1)c23"],
    ["phenanthrene's bay: 4,5-dihydropyrene", "c1ccc2c(c1)ccc1ccccc12", 3, 2, "C1Cc2cccc3ccc4cccc1c4c23"],
    ["chrysene's two and the bonds beside them: 4,5-dihydrobenzo[a]pyrene", "c1ccc2c(c1)ccc1c2ccc2ccccc21", 6, 2, "C1Cc2cccc3ccc4c5ccccc5cc1c4c23"],
    ["benzo[c]phenanthrene's, one carbon wide: 6H-benzo[cd]pyrene", "c1ccc2c(c1)ccc1ccc3ccccc3c12", 4, 1, "C1c2cccc3ccc4ccc5cccc1c5c4c23"],
    ["perylene's: 1,2-dihydrobenzo[ghi]perylene", "c1cc2cccc3c4cccc5cccc(c(c1)c23)c45", 6, 2, "C1Cc2ccc3cccc4c5cccc6ccc1c(c2c34)c65"],
    ["triphenylene's: 4,5-dihydrobenzo[e]pyrene", "c1ccc2c(c1)c1ccccc1c1ccccc21", 9, 2, "C1Cc2cccc3c4ccccc4c4cccc1c4c23"],
    ["biphenyl's bond between the rings and those beside it: 9,10-dihydrophenanthrene", "c1ccc(-c2ccccc2)cc1", 5, 2, "C1Cc2ccccc2-c2ccccc12"],
  ])("%s", (_name, smiles, bonds, fresh, product) => {
    const m = drawnFromSmiles(smiles);
    const made = m.bonds.filter((b) => {
      const { st } = pageHolding(m);
      const grown = grow(m, { bond: b.id }, "6");
      if (!grown.ok || !("ring" in grown.edit) || grown.edit.ring.atoms.length !== fresh) return false;
      putGrown(st(), grown.edit);
      return isStructure(st().model, product);
    });
    expect(made).toHaveLength(bonds);
  });
});

describe("what is put on a molecule is joined to that one alone, whatever stands beside it", () => {
  const h = Math.cos(Math.PI / 6);
  /** Atoms at `points`, in bond lengths, named 1, 2.. in order, and the single bonds between them. */
  const drawn = (points: [number, number][], bonds: [number, number][]): Model => ({
    atoms: points.map(([x, y], i) => ({ id: i + 1, x: x * L, y: y * L, r: 0.9, el: "C" })),
    bonds: bonds.map(([a, b], i) => ({ id: 100 + i, a, b, order: 1, stereo: "none" })),
  });
  const six: [number, number][] = ringAtPoint(6, { x: 0, y: 0 }, 1).map((p) => [p.x, p.y]);
  const round: [number, number][] = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1]];
  const [top] = six;

  // (cyclohexane, and an ethane whose one carbon stands where the group's or the ring's second atom would: over the six's top atom)
  const beside = (x: number, y: number): Model => drawn([...six, [x, y], [x + 1, y]], [...round, [7, 8]]);
  it.each([
    ["5", "C1CCC(CC1)C1CCCC1", [top[0] + 0.6, top[1] + 1.8]],
    ["6", "C1CCC(CC1)C1CCCCC1", [top[0] + h, top[1] + 1.5]],
    ["8", "C1CCC(CC1)C1CCCCCCC1", [top[0] + 1, top[1] + 1.5]],
    ["Ph", "C1CCC(CC1)c1ccccc1", [top[0] + h, top[1] + 1.5]],
    ["OMe", "C1CCC(CC1)OC", [top[0], top[1] + 1]],
    ["*C(=O)C", "C1CCC(CC1)C(C)=O", [top[0], top[1] + 1]],
  ] as [string, string, [number, number]][])("%s on cyclohexane's atom, ethane's carbon where it would go: %s, clear of the ethane", (text, smiles, at) => {
    const page = beside(...at);
    const both = bothWays(() => ({ atom: 1 }), text, () => pageHolding(page));
    expect(both.field.does).toBe("group");
    expect(both.call.model).toEqual(both.field.model);
    expect(isStructure(structureOf(both.call.model, 1), smiles)).toBe(true);
    expect(isStructure(structureOf(both.call.model, 7), "CC")).toBe(true);
    expect(nearest(both.call.model)).toBeGreaterThan(0.3);
  });

  it("a six on butane's middle bond, ethane's carbon where it would go: the bond's other side, methylcyclohexane either way", () => {
    // (a zigzag chain, 1 to 4; over its middle bond, 2-3, the corner of the six furthest from it)
    const zigzag: [number, number][] = [[0, 0], [h, 0.5], [2 * h, 0], [3 * h, 0.5]];
    const alone = drawn(zigzag, [[1, 2], [2, 3], [3, 4]]);
    const free = grow(alone, { bond: 101 }, "6");
    if (!free.ok || !("ring" in free.edit)) throw new Error("not grown");
    const there = free.edit.ring.atoms[1];
    const page = drawn([...zigzag, [there.x / L, there.y / L], [there.x / L, there.y / L + 3]], [[1, 2], [2, 3], [3, 4], [5, 6]]);
    const both = bothWays(() => ({ bond: 101 }), "6", () => pageHolding(page));
    expect(both.call.model).toEqual(both.field.model);
    expect(isStructure(structureOf(both.call.model, 1), "CC1CCCCC1")).toBe(true);
    expect(isStructure(structureOf(both.call.model, 5), "CC")).toBe(true);
  });

  it("a ring on cyclohexane's bond, ethane's carbon where it would go: refused, for the bond's other side is inside the ring", () => {
    // (the bond between the six's first two corners: outside it, the apex of a three and the far corners of a six)
    const out = { x: (six[0][0] + six[1][0]) / 2, y: (six[0][1] + six[1][1]) / 2 };
    const away = (d: number): [number, number] => [out.x * (1 + d / Math.hypot(out.x, out.y)), out.y * (1 + d / Math.hypot(out.x, out.y))];
    for (const [text, d] of [["3", h], ["6", 2 * h]] as const) {
      const [x, y] = away(d);
      // (the six's far side: half a bond along from the middle of it)
      const at: [number, number] = text === "3" ? [x, y] : [x - (0.5 * out.y) / Math.hypot(out.x, out.y), y + (0.5 * out.x) / Math.hypot(out.x, out.y)];
      const page = beside(...at);
      const both = bothWays(() => ({ bond: 100 }), text, () => pageHolding(page));
      expect(both.field.refused?.why).toBe(NO_PLACE);
      expect(both.grown).toMatchObject({ ok: false, why: NO_PLACE });
      expect(both.call.model).toEqual(page);
      expect(both.field.model).toEqual(page);
    }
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

  it("a complex's formula with a part that is not read: which, and not that it is a bad SMILES", () => {
    const both = bothWays((st) => ({ atom: ethanolDrawn(st)[0] }), "[Cp*RhXq2]2");
    expect(both.field.refused?.why).toBe("Meno does not read \u201cXq\u201d in this formula.");
    expect(both.grown).toEqual({ ok: false, why: "Meno does not read \u201cXq\u201d in this formula." });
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
    expect(grow(model, { atom: c1 }, "spiro 21")).toEqual({ ok: false, why: "A ring's size is a whole number from 3 to 20, not 21" });
    expect(grow(model, { atom: 999 }, "spiro 5")).toMatchObject({ ok: false, why: NO_ATOM });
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
