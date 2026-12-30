import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { openDoubleBonds, readStereo, sameConfiguration } from "../../../../lib/layout/drawn";
import { wedgesForFlat } from "../../../../lib/layout/wedgesForFlat";
import { layout2D, type LayoutInput } from "../../../../lib/layout/engine";
import { layoutMetrics } from "../../../../lib/layout/metrics";
import cages from "../../../../lib/layout/testdata/cages.json";
import { kekuleOrders } from "../../../../lib/chem/kekulize";
import { readSmiles } from "../../../../lib/chem/smiles";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { seenPlaces } from "../projections/chair";
import { haworthDrawing } from "../projections/haworth";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { readMarks } from "../utils/readMarks";
import { cleanUp, CleanUpSuperseded, laidOut, runsAsCame } from "./cleanUp";
import { fragmentOf, fragmentsHolding, fragmentsOf } from "./pieces";
import { partFormula } from "./formulasWritten";
import { partOf } from "./structuresIn";
import { CleanUpRefused, failureSaid } from "./cleanUpSaid";
import { overlapsMade } from "./engineLayout";
import { sameStereo } from "./sameStereo";
import { degrees, drawingOf, forFlatReaders } from "./drawing";
import { labelBox, labelSetOf } from "../../../../lib/chem/layout2d";
import { MENO } from "../../../../lib/chem/style";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { drawingLayout, drawnOf } from "../fileActions";
import { structureFileText } from "../exportMade";
import { editorModelOf } from "../utils/io";
import { identityInputOf, identityOfDrawn } from "./identityOf";
import { formulaOfDrawn, formulaWritten } from "./nameLookup";
import { constitutionKey } from "../../../../lib/chem/identity";
import { drawingOf as drawnFromBlock } from "./fromSmiles";
import { blocksOf } from "./blocks3d";
import messyTaxol from "../../../../../scripts/gui/fixtures/messy-taxol.mol?raw";
import { measured } from "../../../../testing/timeouts";
import { stepsOf } from "../../../../testing/steps";

const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });

// a methyl on a wedge from a CH with two more carbons, drawn as a Y (as a
// T, its two carbons in line, it would state no configuration: IUPAC 2006,
// ST-1.2.12), and apart from them an ethane
const model: Model = {
  atoms: [
    atom(1, 0, 0),
    atom(2, 0.866, -0.5),
    atom(3, -0.866, -0.5),
    atom(4, 0, 1),
    atom(5, 10, 0),
    atom(6, 11, 0),
  ],
  bonds: [
    { id: 7, a: 1, b: 2, order: 1 },
    { id: 8, a: 1, b: 3, order: 1 },
    { id: 9, a: 1, b: 4, order: 1, stereo: "up" },
    { id: 10, a: 5, b: 6, order: 1 },
  ],
};

/** A canvas holding `m`, the way a workspace tab is put together. */
function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

/** The stereochemistry `m` shows, by atom id, an H drawn on its own counted as its centre's. */
function stereo(m: Model) {
  const d = drawingOf(m);
  const ids = m.atoms.map((a) => a.id);
  const degree = degrees(m.bonds);
  const asId = (n: number) => (n === -1 || (m.atoms[n].el === "H" && degree.get(ids[n]) === 1) ? -1 : ids[n]);
  return new Map(
    [...readStereo(d.atoms, d.bonds).tetra].map(([c, t]) => [ids[c], { neighbours: t.neighbours.map(asId), volume: t.volume }]),
  );
}

/**
 * The stereochemistry the plugin that makes a structure in 3D is told of `m` (chem/make3d `blocksOf`), read back from the
 * MOL block it is sent, by the drawing's atom ids - an H added for the plugin (not the drawing's) as an implicit one.
 */
function toldTo3d(m: Model) {
  const [block] = blocksOf(m, m.atoms.map((a) => a.id));
  const back = editorModelOf(moleculesToEditorModel(readMoleculesFromText(block.molblock, "mol")).model);
  const drawn = new Map(back.atoms.map((a, i) => [a.id, i < block.atoms.length ? block.atoms[i] : -1]));
  return {
    block,
    told: new Map([...stereo(back)].map(([c, t]) => [drawn.get(c)!, { neighbours: t.neighbours.map((n) => (n === -1 ? -1 : drawn.get(n)!)), volume: t.volume }])),
  };
}

const centroid = (m: Model, ids: Set<number>) => {
  const as = m.atoms.filter((a) => ids.has(a.id));
  return { x: as.reduce((s, a) => s + a.x, 0) / as.length, y: as.reduce((s, a) => s + a.y, 0) / as.length };
};

/**
 * A structure drawn flat, as a file or RDKit would have it: laid out by the
 * engine, and a cage it draws in perspective given the wedges that say its
 * stereochemistry instead.
 */
/** How many double bonds a drawing states cis or trans of, as the reader reads it. */
function drawingCisTrans(m: Model): number {
  const d = drawingOf(m);
  return readStereo(d.atoms, d.bonds).cisTrans.size;
}

function flatDrawing(input: LayoutInput): Model {
  const out = layout2D(input);
  const k = NOMINAL_BOND_LENGTH;
  const atoms = input.atoms.map((a, i) => atom(i + 1, out.x[i] * k, out.y[i] * k, a.el));
  const bonds: Bond[] = input.bonds.map((b, i) => ({ id: 100 + i, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 }));
  const wedge = (from: number, to: number, stereo: "up" | "down") => {
    const i = bonds.findIndex((b) => (b.a === from && b.b === to) || (b.a === to && b.b === from));
    bonds[i] = { ...bonds[i], stereo, narrow: from };
  };
  const addH = (on: number, at: { x: number; y: number }) => {
    const id = 500 + atoms.length;
    atoms.push(atom(id, at.x * k, at.y * k, "H"));
    bonds.push({ id: id + 1000, a: on + 1, b: id, order: 1 });
    return id;
  };
  const hOf = new Map(out.hydrogens.map((h) => [h.on, addH(h.on, h.at)]));
  for (const w of out.wedges) wedge(w.from + 1, w.to === -1 ? hOf.get(w.from)! : w.to + 1, w.stereo);
  // the cage's own stereocentres, said with wedges on the drawing as it is
  const perspective: Model = {
    atoms: atoms.map((a, i) => ({
      ...a,
      ...(i < input.atoms.length && out.depth[i] != null ? { z: out.depth[i]! * k } : {}),
      ...(i < input.atoms.length && out.solid[i] && input.atoms[i].tetra ? { stereoCentre: true } : {}),
    })),
    bonds,
  };
  const flat = forFlatReaders(perspective);
  return { atoms: flat.atoms.map(({ id, x, y, el }) => atom(id, x, y, el)), bonds: flat.bonds as Bond[] };
}

describe("fragmentOf and partOf", () => {
  it("find the atoms bonded to an atom, and the bonds among them", () => {
    expect([...fragmentOf(model, 4)].sort()).toEqual([1, 2, 3, 4]);
    expect([...fragmentOf(model, 6)].sort()).toEqual([5, 6]);
    const part = partOf(model, fragmentOf(model, 5));
    expect(part.atoms.map((a) => a.id)).toEqual([5, 6]);
    expect(part.bonds.map((b) => b.id)).toEqual([10]);
  });

  it("finds every structure on the canvas, a lone atom not among them", () => {
    const withLone: Model = { ...model, atoms: [...model.atoms, atom(20, 5, 5, "O")] };
    expect(fragmentsOf(withLone).map((f) => [...f].sort())).toEqual([
      [1, 2, 3, 4],
      [5, 6],
    ]);
  });

  it("finds the structures a selection's atoms are in, each once", () => {
    expect(fragmentsHolding(model, [2, 3, 99]).map((f) => [...f].sort())).toEqual([[1, 2, 3, 4]]);
    expect(fragmentsHolding(model, [6, 1]).map((f) => [...f].sort())).toEqual([
      [5, 6],
      [1, 2, 3, 4],
    ]);
  });

  it("find the structures of a large drawing in steps that grow as its size does", () => {
    // (toluenes side by side: each structure found went over every bond of
    // the drawing again, and each atom asked for was looked for among every
    // atom - 17 s for a thousand structures. Eight times the structures now
    // take eight times the steps, not sixty-four)
    const page = (n: number): Model => {
      const atoms: Model["atoms"] = [];
      const bonds: Model["bonds"] = [];
      for (let m = 0; m < n; m++) {
        const first = 7 * m + 1;
        for (let k = 0; k < 7; k++) atoms.push(atom(first + k, 4 * m + Math.cos(k), Math.sin(k)));
        for (let k = 0; k < 6; k++) bonds.push({ id: 1_000_000 + first + k, a: first + k, b: first + ((k + 1) % 6), order: k % 2 ? 1 : 2 });
        bonds.push({ id: 1_000_000 + first + 6, a: first, b: first + 6, order: 1 });
      }
      return { atoms, bonds };
    };
    // (what is counted is the finding alone: the checks, and the arrays they
    // build, are made outside it)
    const find = (m: Model, asked: number[]) => ({ all: fragmentsOf(m), held: fragmentsHolding(m, asked) });
    const [small, large] = [page(250), page(2000)];
    for (const m of [small, large]) {
      const { all, held } = find(m, m.atoms.map((a) => a.id));
      expect(all).toHaveLength(m.atoms.length / 7);
      expect(held).toHaveLength(m.atoms.length / 7);
      expect([...held[1]]).toEqual([8, 9, 13, 14, 12, 11, 10]);
    }
    // (the drawing eight times as large, the steps eight times as many - not sixty-four)
    const ids = (m: Model) => m.atoms.map((a) => a.id);
    const [few, many] = [small, large].map((m) => {
      const asked = ids(m);
      return stepsOf((counted) => find({ atoms: counted(m.atoms), bonds: counted(m.bonds) }, asked));
    });
    expect(many).toBeLessThanOrEqual(8 * few);
  });
});

describe("cleanUp, a silyl group whose file set its Si's valence", () => {
  // (a file's VAL=4 on Si - its element's own, as a typed SMILES's block has it: a hand-made drawing, not a program's)
  const silyl = (valence: number | undefined, oxygen: boolean): Model => {
    const at = (id: number, x: number, y: number, el = "C", more: object = {}) => ({ ...atom(id, x, y, el), ...more });
    const atoms = [
      at(1, 0, 0),
      at(2, 1, 0.5),
      at(3, 2, 0, oxygen ? "O" : "C"),
      at(4, 3, 0.5, "Si", valence == null ? {} : { valence }),
      at(5, 3, 1.5),
      at(6, 4, 0.5),
      at(7, 3, -0.5),
    ];
    const bonds: Bond[] = [
      { id: 101, a: 1, b: 2, order: 2 },
      { id: 102, a: 2, b: 3, order: 1 },
      { id: 103, a: 3, b: 4, order: 1 },
      { id: 104, a: 4, b: 5, order: 1 },
      { id: 105, a: 4, b: 6, order: 1 },
      { id: 106, a: 4, b: 7, order: 1 },
    ];
    // (TBS: one of the three a tert-butyl)
    if (oxygen) {
      atoms.push(at(8, 4, -0.5), at(9, 5, 0), at(10, 4, -1.5));
      bonds.push({ id: 107, a: 7, b: 8, order: 1 }, { id: 108, a: 7, b: 9, order: 1 }, { id: 109, a: 7, b: 10, order: 1 });
    }
    return { atoms, bonds };
  };
  const labels = async (m: Model) => {
    const { store } = canvas(m);
    await cleanUp(store);
    return store.getState().model.atoms.filter((a) => !["C", "O", "Si", "H"].includes(a.el)).map((a) => a.el);
  };

  it("writes it by name where the valence is its element's own: TMS, OTBS - as with none set", async () => {
    expect(await labels(silyl(4, false))).toEqual(["TMS"]);
    expect(await labels(silyl(undefined, false))).toEqual(["TMS"]);
    expect(await labels(silyl(4, true))).toEqual(["OTBS"]);
  });

  it("leaves it drawn out where the valence says more than its name would", async () => {
    expect(await labels(silyl(5, false))).toEqual([]);
  });
});

describe("cleanUp", () => {
  it("lays each structure out afresh where it was, keeping its stereochemistry, in one step", async () => {
    const { doc, store } = canvas(model);
    const before = store.getState().model;
    await cleanUp(store);
    const after = store.getState().model;
    expect(doc.history().undoDepth).toBe(1);
    for (const ids of fragmentsOf(before)) {
      const [p, q] = [centroid(before, ids), centroid(after, ids)];
      expect(q.x).toBeCloseTo(p.x, 6);
      expect(q.y).toBeCloseTo(p.y, 6);
    }
    // at the style's bond length, every bond alike - drawn at 1, it was not
    for (const b of after.bonds) {
      const [p, q] = [b.a, b.b].map((id) => after.atoms.find((a) => a.id === id)!);
      expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeCloseTo(NOMINAL_BOND_LENGTH, 3);
    }
    const [s0, s1] = [stereo(before), stereo(after)];
    expect([...s1.keys()]).toEqual([...s0.keys()]);
    for (const [c, t] of s0) expect(sameConfiguration(t, s1.get(c)!)).toBe(true);
  });

  it("brings a structure put down too small or too large to the style's bond length, alone or with all the rest, where it was", async () => {
    // butane twice: at half the style's bond and at twice it, far apart; and
    // a third shown magnified twice (its true size the style's)
    const zigzag = (first: number, by: number, x0: number, magnified?: number): Model => {
      const b = NOMINAL_BOND_LENGTH * by;
      const atoms = [0, 1, 2, 3].map((i) => ({ ...atom(first + i, x0 + i * b * Math.cos(Math.PI / 6), (i % 2) * b * 0.5), ...(magnified ? { magnified } : {}) }));
      return { atoms, bonds: [0, 1, 2].map((i) => ({ id: first + i, a: first + i, b: first + i + 1, order: 1 as const, stereo: "none" as const })) };
    };
    const parts = [zigzag(1, 0.5, 0), zigzag(11, 2, 40), zigzag(21, 2, 80, 2)];
    const drawn: Model = { atoms: parts.flatMap((m) => m.atoms), bonds: parts.flatMap((m) => m.bonds) };
    const bondsIn = (m: Model, first: number) =>
      m.bonds
        .filter((b) => b.a >= first && b.a < first + 10)
        .map((b) => {
          const [p, q] = [b.a, b.b].map((id) => m.atoms.find((a) => a.id === id)!);
          return Math.hypot(p.x - q.x, p.y - q.y);
        });
    const ids = (first: number) => new Set([0, 1, 2, 3].map((i) => first + i));
    // Clean-up on one: it alone, the other as it was
    const one = canvas(drawn);
    await cleanUp(one.store, 2);
    const once = one.store.getState().model;
    for (const l of bondsIn(once, 1)) expect(l).toBeCloseTo(NOMINAL_BOND_LENGTH, 3);
    for (const l of bondsIn(once, 11)) expect(l).toBeCloseTo(2 * NOMINAL_BOND_LENGTH, 6);
    const [p, q] = [centroid(drawn, ids(1)), centroid(once, ids(1))];
    expect(q.x).toBeCloseTo(p.x, 6);
    expect(q.y).toBeCloseTo(p.y, 6);
    // Clean up all: each, the magnified one shown as large as it was
    const all = canvas(drawn);
    await cleanUp(all.store);
    const after = all.store.getState().model;
    for (const l of [...bondsIn(after, 1), ...bondsIn(after, 11)]) expect(l).toBeCloseTo(NOMINAL_BOND_LENGTH, 3);
    for (const l of bondsIn(after, 21)) expect(l).toBeCloseTo(2 * NOMINAL_BOND_LENGTH, 3);
    const [r, t] = [centroid(drawn, ids(11)), centroid(after, ids(11))];
    expect(t.x).toBeCloseTo(r.x, 6);
    expect(t.y).toBeCloseTo(r.y, 6);
  });

  it("never puts one atom on another or on a bond where the drawing had none: it refuses, and moves nothing", async () => {
    // a tetrahydropyran bridged 2,5 by a long chain (made up): the engine's
    // first placement of such a system can lay the chain's first carbon on
    // the ring's O. Drawn round a circle - no atom on another, none on a bond
    const input = fromSmiles("C1CCCCC2CCC(CO2)CCCCCCCC1");
    const n = input.atoms.length;
    const R = (n * NOMINAL_BOND_LENGTH) / (2 * Math.PI);
    const drawn: Model = {
      atoms: input.atoms.map((a, i) => atom(i + 1, R * Math.cos((2 * Math.PI * i) / n), R * Math.sin((2 * Math.PI * i) / n), a.el)),
      bonds: input.bonds.map((b, i) => ({ id: 100 + i, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 })),
    };
    expect(overlapsMade({ atoms: [], bonds: [] }, { atoms: [], bonds: [] })).toEqual([]);
    for (const around of [null, 1]) {
      const { store } = canvas(drawn);
      const settled = await cleanUp(store, around).then(
        () => "laid out",
        (e: Error) => e.message,
      );
      const after = store.getState().model;
      // (laid out now - the small ring regular, the chain round it - with
      // none of its atoms on each other or on a bond, 2026-10-29; refused,
      // moving nothing, before)
      expect(settled).toBe("laid out");
      const moved = { atoms: after.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y })), bonds: [] as never[] };
      expect(overlapsMade(drawn, moved)).toEqual([]);
    }
    // (a drawing cleaned up and every placement checked: it ran close to or past Vitest's own 5 s on a busy Windows runner)
  }, measured(1_900));

  it("lays out the rest when it must leave one structure as drawn, and names that one by its formula and why", async () => {
    // the made-up bridged macrocycle drawn round a circle (the engine lays an atom on a bond there), and a butane
    const input = fromSmiles("C1CCCCC2CCC(CO2)CCCCCCCC1");
    const n = input.atoms.length;
    const R = (n * NOMINAL_BOND_LENGTH) / (2 * Math.PI);
    const ring = input.atoms.map((a, i) => atom(i + 1, R * Math.cos((2 * Math.PI * i) / n), R * Math.sin((2 * Math.PI * i) / n), a.el));
    const ringBonds: Bond[] = input.bonds.map((b, i) => ({ id: 100 + i, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 }));
    const butane = [0, 1, 2, 3].map((i) => atom(300 + i, 40 + i, i % 2 ? 0.6 : 0));
    const butaneBonds: Bond[] = [0, 1, 2].map((i) => ({ id: 400 + i, a: 300 + i, b: 301 + i, order: 1 }));
    const drawn: Model = { atoms: [...ring, ...butane], bonds: [...ringBonds, ...butaneBonds] };
    expect(partFormula({ atoms: ring, bonds: ringBonds })).toBe("C18H34O");
    const { store, doc } = canvas(drawn);
    const refused = await cleanUp(store).then(
      () => null,
      (e: unknown) => e,
    );
    const after = store.getState().model;
    // (laid out now, both of them, with nothing on anything)
    if (!refused) {
      const moved = { atoms: after.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y })), bonds: [] as never[] };
      expect(overlapsMade(drawn, moved)).toEqual([]);
    }
    if (refused) {
      expect(refused).toBeInstanceOf(CleanUpRefused);
      expect((refused as CleanUpRefused).message).toMatch(/^Clean-up left 1 of 2 structures as drawn - C18H34O: .*one atom on another or on a bond/);
      // (the macrocycle as drawn; the butane laid out, at the style's bond, in one step)
      for (const a of ring) expect(after.atoms.find((x) => x.id === a.id)).toEqual(a);
      const [p, q] = [300, 301].map((id) => after.atoms.find((x) => x.id === id)!);
      expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeCloseTo(NOMINAL_BOND_LENGTH, 3);
      expect(doc.history().undoDepth).toBe(1);
    }
  });

  it("lays out one whose wedges say no configuration - drawn crossed - with the rest, that centre left unwedged and ringed", async () => {
    // a centre with a wedge and a hash in line, its other two bonds across: what Clean-up cannot keep; and a butane
    const cross = [atom(1, 0, 0), atom(2, 1.8, 0), atom(3, -1.8, 0), atom(4, 0, 1.8), atom(5, 0, -1.8, "N")];
    const crossBonds: Bond[] = [
      { id: 11, a: 1, b: 2, order: 1, stereo: "up" },
      { id: 12, a: 1, b: 3, order: 1, stereo: "down" },
      { id: 13, a: 1, b: 4, order: 1 },
      { id: 14, a: 1, b: 5, order: 1 },
    ];
    const butane = [0, 1, 2, 3].map((i) => atom(300 + i, 40 + i, i % 2 ? 0.6 : 0));
    const butaneBonds: Bond[] = [0, 1, 2].map((i) => ({ id: 400 + i, a: 300 + i, b: 301 + i, order: 1 }));
    const { store } = canvas({ atoms: [...cross, ...butane], bonds: [...crossBonds, ...butaneBonds] });
    await cleanUp(store);
    // (laid out, both: the crossed centre with no wedge, ringed - its words why on the ring, chem/layoutMarked.test)
    const after = store.getState().model;
    expect(after.bonds.filter((b) => b.a === 1 || b.b === 1).every((b) => (b.stereo ?? "none") === "none")).toBe(true);
    expect(readMarks(after).atoms.get(1)).toMatch(/^Its wedges were taken off: they did not say its configuration/);
    const [p, q] = [300, 301].map((id) => after.atoms.find((x) => x.id === id)!);
    expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeCloseTo(NOMINAL_BOND_LENGTH, 3);
    // (a formula's charge: NH4+)
    expect(partFormula({ atoms: [{ ...atom(1, 0, 0, "N"), charge: 1 }], bonds: [] })).toBe("H4N+");
  });

  it("says a structure's formula as the compound's: a dative, coordination or hydrogen bond counted as a drawing counts it (the chemistry check's ruling)", () => {
    const bond = (id: number, a: number, b: number, more: object = {}) => ({ id, a, b, order: 1 as const, ...more });
    // (H3N->BH3: BH6N; NH3 on a PtCl2: Cl2H3NPt; (NH3)2PtCl2: Cl2H6N2Pt)
    expect(partFormula({ atoms: [atom(1, 0, 0, "N"), atom(2, 1, 0, "B")], bonds: [bond(10, 1, 2, { dative: true })] })).toBe("BH6N");
    const pt = (ammines: number) => ({
      atoms: [atom(1, 0, 0, "Pt"), atom(2, 1, 0, "Cl"), atom(3, -1, 0, "Cl"), ...Array.from({ length: ammines }, (_, k) => atom(4 + k, 0, k ? -1 : 1, "N"))],
      bonds: [bond(10, 1, 2), bond(11, 1, 3), ...Array.from({ length: ammines }, (_, k) => bond(12 + k, 4 + k, 1, { dative: true }))],
    });
    expect(partFormula(pt(1))).toBe("Cl2H3NPt");
    expect(partFormula(pt(2))).toBe("Cl2H6N2Pt");
    // (a methyl radical: CH3; diphenylphosphine oxide: C12H11OP; acetic acid, the control: C2H4O2)
    expect(partFormula({ atoms: [{ ...atom(1, 0, 0), radical: "doublet" as const }], bonds: [] })).toBe("CH3");
    const ring = (from: number) => Array.from({ length: 6 }, (_, k) => atom(from + k, k, 1));
    const ringBonds = (from: number, id: number) => Array.from({ length: 6 }, (_, k) => ({ id: id + k, a: from + k, b: from + ((k + 1) % 6), order: (k % 2 ? 1 : 2) as 1 | 2 }));
    const ph2po = {
      atoms: [atom(1, 0, 0, "P"), atom(2, 0, 1, "O"), ...ring(10), ...ring(20)],
      bonds: [{ id: 1, a: 1, b: 2, order: 2 as const }, bond(2, 1, 10), bond(3, 1, 20), ...ringBonds(10, 30), ...ringBonds(20, 40)],
    };
    expect(partFormula(ph2po)).toBe("C12H11OP");
    expect(partFormula({ atoms: [atom(1, 0, 0), atom(2, 1, 0), atom(3, 2, 0, "O"), atom(4, 1, 1, "O")], bonds: [bond(10, 1, 2), bond(11, 2, 3), { id: 12, a: 2, b: 4, order: 2 }] })).toBe("C2H4O2");
    // (two waters held by a hydrogen bond: no H taken at either end - H4O2)
    expect(partFormula({ atoms: [atom(1, 0, 0, "O"), atom(2, 2, 0, "O")], bonds: [bond(10, 1, 2, { hydrogen: true })] })).toBe("H4O2");
  });

  it("lays out only the structure an atom is in, when asked about one", async () => {
    const { store } = canvas(model);
    await cleanUp(store, 5);
    const after = store.getState().model;
    for (const id of [1, 2, 3, 4]) {
      expect(after.atoms.find((a) => a.id === id)).toEqual(model.atoms.find((a) => a.id === id));
    }
  });

  it("draws a cage in perspective, its stereocentres shown by the drawing and still read as they were", async () => {
    for (const [name, g] of Object.entries(cages)) {
      const flat = flatDrawing(g as LayoutInput);
      const { store } = canvas(flat);
      await cleanUp(store);
      const after = store.getState().model;
      expect(after.atoms.some((a) => a.z != null), name).toBe(true);
      expect(after.atoms.some((a) => a.stereoCentre), name).toBe(true);
      const [s0, s1] = [stereo(flat), stereo(after)];
      for (const [c, t] of s0) {
        expect(s1.get(c), `${name} ${c}`).toBeDefined();
        expect(sameConfiguration(t, s1.get(c)!), `${name} ${c}`).toBe(true);
      }
      // and a reader of wedges is told the same
      const told = forFlatReaders(after);
      const s2 = stereo({ atoms: told.atoms.map(({ id, x, y, el }) => atom(id, x, y, el)), bonds: told.bonds as Bond[] });
      for (const [c, t] of s0) expect(sameConfiguration(t, s2.get(c)!), `${name} ${c}, flat`).toBe(true);
    }
    // (every cage cleaned up in turn: under a second on a quiet machine, past
    // the 5 s default on a slow CI runner - 5.2 to 5.4 s seen there, with
    // the layout tests all as much slower)
  }, measured(2_200));

  it("writes tetrodotoxin's C4, shown by the drawing with no wedge, to a MOL or SD file with a wedge that says it", async () => {
    // (C4, in the ring with the C=N, is the drawing's nearest atom, its OH
    // and its H both toward the viewer: a wedge on the OH, read flat, says
    // the H goes back. The drawing shows it by its depth alone; a file,
    // which holds no depth, is given a wedge for it)
    const given = fromSmiles("C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O");
    const c4 = 4;
    expect(given.atoms[c4].tetra).toBeDefined();
    const { store } = canvas(flatDrawing(given));
    await cleanUp(store);
    const s = store.getState();
    const id = (i: number) => i + 1;
    const drawnC4 = s.model.atoms.find((a) => a.id === id(c4))!;
    expect(drawnC4.stereoCentre).toBe(true);
    expect(s.model.bonds.some((b) => (b.a === id(c4) || b.b === id(c4)) && (b.stereo === "up" || b.stereo === "down"))).toBe(false);
    // (one centre is drawn with a wedge, atom 13, C9, on a ring that looks flat)
    expect(s.model.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => b.narrow)).toEqual([id(13)]);
    for (const path of ["tetrodotoxin.mol", "tetrodotoxin.sdf"]) {
      const text = structureFileText(drawnOf(s), path);
      const read = moleculesToEditorModel(readMoleculesFromText(text, path.endsWith(".sdf") ? "sdf" : "mol")).model;
      const back = editorModelOf(read);
      // (the file's atoms in the drawing's order, any H it adds after them)
      expect(back.atoms.slice(0, given.atoms.length).map((a) => a.el)).toEqual(given.atoms.map((a) => a.el));
      const ids = back.atoms.map((a) => a.id);
      const atC4 = back.bonds.filter((b) => (b.a === ids[c4] || b.b === ids[c4]) && (b.stereo === "up" || b.stereo === "down"));
      expect(atC4.length, `${path}: a wedge at C4`).toBeGreaterThan(0);
      expect(back.atoms.some((a) => a.z != null || a.stereoCentre), path).toBe(false);
      // read back by its wedges alone, every centre as given
      const seen = stereo(back);
      const index = new Map(ids.map((x, i) => [x, i]));
      given.atoms.forEach((a, i) => {
        if (!a.tetra) return;
        const t = seen.get(ids[i]);
        expect(t, `${path}: centre ${i} read`).toBeDefined();
        const as = { neighbours: t!.neighbours.map((n) => (n === -1 ? -1 : index.get(n)!)), volume: t!.volume };
        expect(sameConfiguration(a.tetra, as), `${path}: centre ${i} as given`).toBe(true);
      });
    }
  }, measured(3_100));

  it("tells the plugin that makes it in 3D every centre of tetrodotoxin, drawn in perspective with one wedge", async () => {
    const given = fromSmiles("C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O");
    const { store } = canvas(flatDrawing(given));
    await cleanUp(store);
    const drawn = store.getState().model;
    expect(drawn.bonds.filter((b) => b.stereo === "up" || b.stereo === "down")).toHaveLength(1);
    const shown = stereo(drawn);
    expect(shown.size).toBe(given.atoms.filter((a) => a.tetra).length);
    // (each centre the drawing shows by its depth alone, told the plugin by a wedge in the block)
    const { block, told } = toldTo3d(drawn);
    // (the H a wedge needed, added to the block after every atom of the drawing: the places the drawing's atoms and bonds
    //  hold in the block - those the block names - are its own, as many as it has, the H none of them)
    const count = Number(/M {2}V30 COUNTS (\d+)/.exec(block.molblock)?.[1] ?? block.molblock.split("\n")[3].slice(0, 3).trim());
    expect(count).toBeGreaterThan(drawn.atoms.length);
    expect(block.atoms).toEqual(drawn.atoms.map((a) => a.id));
    expect(block.bonds).toHaveLength(drawn.bonds.length);
    for (const [c, t] of shown) {
      expect(told.get(c), `centre ${c}`).toBeDefined();
      expect(sameConfiguration(t, told.get(c)!), `centre ${c}`).toBe(true);
    }
  }, measured(3_100));

  it("tells it every centre of each cage the engine draws in perspective", async () => {
    for (const [name, g] of Object.entries(cages)) {
      const { store } = canvas(flatDrawing(g as LayoutInput));
      await cleanUp(store);
      const drawn = store.getState().model;
      const { told } = toldTo3d(drawn);
      for (const [c, t] of stereo(drawn)) expect(told.get(c) && sameConfiguration(t, told.get(c)!), `${name} ${c}`).toBe(true);
    }
  }, measured(2_200));

  it("sends a structure drawn flat, its centres wedged, as it is: nothing added to its block, every centre told", () => {
    const drawn = flatDrawing(fromSmiles("C[C@@H](N)C(=O)O"));
    expect(drawn.atoms.some((a) => a.z != null)).toBe(false);
    const { block, told } = toldTo3d(drawn);
    // (its atom count, as a V3000 or a V2000 block writes it)
    const count = /M {2}V30 COUNTS (\d+)/.exec(block.molblock)?.[1] ?? block.molblock.split("\n")[3].slice(0, 3).trim();
    expect(count).toBe(String(drawn.atoms.length));
    const shown = stereo(drawn);
    expect(shown.size).toBe(1);
    for (const [c, t] of shown) expect(sameConfiguration(t, told.get(c)!)).toBe(true);
  });

  it("takes away an H it no longer draws, and keeps one it does", async () => {
    // cocaine drawn flat has an H on each bridgehead, to carry its wedge;
    // in perspective the cage shows them, and they go
    const flat = flatDrawing(cages.Cocaine as LayoutInput);
    const hs = flat.atoms.filter((a) => a.el === "H").length;
    expect(hs).toBeGreaterThan(0);
    const { store } = canvas(flat);
    await cleanUp(store);
    expect(store.getState().model.atoms.filter((a) => a.el === "H")).toHaveLength(0);
    expect(wedgesForFlat(drawingOf(store.getState().model).atoms, drawingOf(store.getState().model).bonds).hydrogens.length).toBe(hs);
  });

  it("lays out a structure that has just arrived, before it is added", async () => {
    // RDKit's drawing of a SMILES, as it comes: flat, wedged
    const flat = flatDrawing(cages.Quinine as LayoutInput);
    const laid = await laidOut(flat);
    expect(laid.atoms.some((a) => a.z != null)).toBe(true);
    const [s0, s1] = [stereo(flat), stereo(laid)];
    for (const [c, t] of s0) expect(sameConfiguration(t, s1.get(c)!), `${c}`).toBe(true);
  });

  describe("a double bond its text leaves open, drawn open (Brecher 2006, ST-4.4)", () => {
    /** A plugin's drawing of a SMILES as it may come - laid out flat by the engine, its open double bond bent one way (no end kept straight). */
    const arrived = (smiles: string) => {
      const input = fromSmiles(smiles);
      return flatDrawing({ ...input, atoms: input.atoms.map(({ linear: _l, ...a }) => a) });
    };
    const dbl = (m: Model) => m.bonds.find((b) => b.order === 2)!;
    const angleAt = (m: Model, end: number, other: number, group: number) => {
      const at = (id: number) => m.atoms.find((a) => a.id === id)!;
      const [e, o, g] = [at(end), at(other), at(group)];
      const u = Math.atan2(g.y - e.y, g.x - e.x);
      const v = Math.atan2(e.y - o.y, e.x - o.x);
      return (Math.abs(Math.atan2(Math.sin(u - v), Math.cos(u - v))) * 180) / Math.PI;
    };

    it("lays out but-2-ene from CC=CC with each end straight on, read as no configuration", async () => {
      const m = arrived("CC=CC");
      // (as it came: bent, read as one of them)
      expect(drawingCisTrans(m)).toBe(1);
      const laid = await laidOut(m, undefined, undefined, openDoubleBonds(fromSmiles("CC=CC")));
      const b = dbl(laid);
      expect(drawingCisTrans(laid)).toBe(0);
      expect(angleAt(laid, b.a, b.b, b.a === 2 ? 1 : 4)).toBeLessThan(10);
      expect(angleAt(laid, b.b, b.a, b.b === 3 ? 4 : 1)).toBeLessThan(10);
    });

    it("gives 3-methylpent-2-ene from a SMILES with no marks a wavy bond: its double bond 'either', read as no configuration", async () => {
      const m = arrived("CC=C(C)CC");
      const laid = await laidOut(m, undefined, undefined, openDoubleBonds(fromSmiles("CC=C(C)CC")));
      expect(dbl(laid).stereo).toBe("either");
      expect(drawingCisTrans(laid)).toBe(0);
    });

    it("keeps the straight form through Clean-up, once and twice, where the plugin's drawing marks the bond 'either' too: but-2-ene, hexa-2,4-diene, stilbene", async () => {
      for (const s of ["CC=CC", "CC=CC=CC", "c1ccccc1C=Cc1ccccc1"]) {
        // (as the plugin's drawing comes: bent, and each open double bond marked either configuration)
        const came = arrived(s);
        const open = openDoubleBonds(fromSmiles(s));
        expect(open.straight.length, s).toBeGreaterThan(0);
        const ends = new Set(open.straight.map((i) => came.atoms[i].id));
        const m = { ...came, bonds: came.bonds.map((x) => (x.order === 2 && ends.has(x.a) && ends.has(x.b) ? { ...x, stereo: "either" as const } : x)) };
        expect(m.bonds.filter((x) => x.stereo === "either").length, s).toBe(s === "CC=CC=CC" ? 2 : 1);
        const laid = await laidOut(m, undefined, undefined, open);
        const straightOn = (d: Model) =>
          open.straight.every((i) => {
            const id = came.atoms[i].id;
            const bond = d.bonds.find((x) => x.order === 2 && (x.a === id || x.b === id) && open.straight.some((j) => came.atoms[j].id === (x.a === id ? x.b : x.a)))!;
            const other = bond.a === id ? bond.b : bond.a;
            const group = d.bonds.find((x) => x !== bond && (x.a === id || x.b === id))!;
            return angleAt(d, id, other, group.a === id ? group.b : group.a) < 10;
          });
        expect(straightOn(laid), s).toBe(true);
        expect(laid.bonds.some((x) => x.stereo === "either"), s).toBe(false);
        const was = identityOfDrawn(laid).text;
        const { store } = canvas(laid);
        for (const time of [1, 2]) {
          await cleanUp(store);
          const now = store.getState().model;
          expect(straightOn(now), `${s} ${time}`).toBe(true);
          expect(now.bonds.some((x) => x.stereo === "either"), `${s} ${time}`).toBe(false);
          expect(drawingCisTrans(now), `${s} ${time}`).toBe(0);
          expect(identityOfDrawn(now).text, `${s} ${time}`).toBe(was);
        }
      }
    }, 120000);

    it("lays out hexa-2,3,4-triene from CC=C=C=CC with its run's ends straight on, read as no cis or trans, and keeps it so through Clean-up", async () => {
      const s = "CC=C=C=CC";
      const cumulated = (m: Model) => {
        const d = drawingOf(m);
        return readStereo(d.atoms, d.bonds).cumulated.length;
      };
      const m = arrived(s);
      // (as it came: bent, read as one of them)
      expect(cumulated(m)).toBe(1);
      const open = openDoubleBonds(fromSmiles(s));
      const laid = await laidOut(m, undefined, undefined, open);
      expect(cumulated(laid)).toBe(0);
      // (each end's methyl straight on from the run: C1 from C2, C4 from C3)
      const id = (i: number) => m.atoms[i].id;
      expect(angleAt(laid, id(1), id(2), id(0))).toBeLessThan(10);
      expect(angleAt(laid, id(4), id(3), id(5))).toBeLessThan(10);
      const was = identityOfDrawn(laid).text;
      expect(was).not.toBe(identityOfDrawn(m).text);
      const { store } = canvas(laid);
      for (const time of [1, 2]) {
        await cleanUp(store);
        const now = store.getState().model;
        expect(cumulated(now), `${time}`).toBe(0);
        expect(identityOfDrawn(now).text, `${time}`).toBe(was);
      }
    }, 60000);

    it("lays out a run the SMILES writes beside a run it leaves open: the written one as written, the open one open", async () => {
      for (const [s, cis] of [
        ["C/C=C=C=C/CC=C=C=CC", false],
        ["C/C=C=C=C/CCCC=C=C=CC", false],
        ["C/C=C=C=C/[C@H](F)C=C=C=CC", false],
        [String.raw`C/C=C=C=C\CC=C=C=CC`, true],
      ] as const) {
        const own = readSmiles(s);
        const given = { axes: own.axes ?? [], cumulated: own.cumulated ?? [] };
        expect(given.cumulated, s).toHaveLength(1);
        // (the plugin's drawing as it may come: both runs bent, the written one either way - a MOL block cannot say it)
        const came = arrived(s.replace(/[/\\]/g, ""));
        const laid = await laidOut(came, undefined, given, openDoubleBonds(fromSmiles(s)));
        const d = drawingOf(laid);
        const read = readStereo(d.atoms, d.bonds).cumulated;
        expect(read.map((r) => [[...r.atoms].sort((p, q) => p - q), r.cis]), s).toEqual([[[1, 4], cis]]);
      }
    }, 60000);

    it("marks unsaid a run a drawing kept as it came shows other than its text gives: none given, or the other isomer; one shown as given stays", () => {
      const came = arrived("CC=C=C=CC");
      const shownOf = (m: Model) => {
        const d = drawingOf(m);
        return readStereo(d.atoms, d.bonds).cumulated;
      };
      const [shown] = shownOf(came);
      expect(shown).toBeDefined();
      const run = (cis: boolean) => ({ axes: [], cumulated: [{ atoms: [1, 4] as const, refs: [0, 5] as const, cis }] });
      for (const given of [undefined, run(!shown.cis)]) {
        const marked = runsAsCame(came, given);
        const either = marked.bonds.filter((b) => b.stereo === "either");
        expect(either, `${given?.cumulated[0].cis}`).toHaveLength(1);
        expect(either[0].order).toBe(2);
        // (the run's own double bond, at an end: C1=C2 or C3=C4)
        const ids = [either[0].a, either[0].b].map((id) => came.atoms.findIndex((a) => a.id === id)).sort();
        expect([[1, 2], [3, 4]]).toContainEqual(ids);
        expect(shownOf(marked)).toEqual([]);
      }
      expect(runsAsCame(came, run(shown.cis))).toBe(came);
      // (an allene's run, and a drawing that shows no run, as they are)
      const allene = arrived("CC=C=CC");
      expect(runsAsCame(allene, undefined)).toBe(allene);
    });

    describe("a run in a drawing nobody made - a plugin's, from a MOL block - that Meno's reading of the text does not give", () => {
      const runsOf = (m: Model) => {
        const d = drawingOf(m);
        return readStereo(d.atoms, d.bonds).cumulated;
      };
      /** The picture as a plugin's MOL block carries it, read as the app reads one. */
      const blockOf = (m: Model) => structureFileText(drawnOf({ ...emptyWorkspaceDocument(), model: m, nextId: 1000 } as never), "came.mol");

      it("is laid out open, and stays open through Clean-up, where nothing is given: the text not read by Meno, or a step's block", async () => {
        for (const s of ["CC=C=C=CC", "CC=C=C=CC[C@H]1CN1C", "CC=C=C=CCO[S](=O)c1ccccc1"]) {
          const came = arrived(s);
          expect(runsOf(came), s).toHaveLength(1);
          const laid = await laidOut(came, MENO, undefined, undefined, true);
          expect(runsOf(laid), s).toEqual([]);
          const { store } = canvas(laid);
          for (const time of [1, 2]) {
            await cleanUp(store);
            expect(runsOf(store.getState().model), `${s} ${time}`).toEqual([]);
          }
        }
      }, 120000);

      it("is drawn so through the route a plugin's block takes (fromSmiles drawingOf)", async () => {
        for (const s of ["CC=C=C=CC", "CC=C=C=CC[C@H]1CN1C"]) {
          const laid = await drawnFromBlock(blockOf(arrived(s)), MENO);
          expect(laid.asCame, s).toBeUndefined();
          expect(runsOf(laid), s).toEqual([]);
        }
      }, 60000);

      it("is drawn as given where Meno's reading gives it, either way", async () => {
        for (const [s, cis] of [["C/C=C=C=C/C", false], [String.raw`C/C=C=C=C\C`, true]] as const) {
          const own = readSmiles(s);
          const laid = await laidOut(arrived("CC=C=C=CC"), MENO, { axes: [], cumulated: own.cumulated ?? [] }, undefined, true);
          expect(runsOf(laid).map((r) => r.cis), s).toEqual([cis]);
        }
      }, 60000);

      it("is kept as drawn in a drawing someone made: Clean-up's own laying out keeps what a chemist drew", async () => {
        const came = arrived("CC=C=C=CC");
        const [was] = runsOf(came);
        const laid = await laidOut(came, MENO);
        expect(runsOf(laid).map((r) => r.cis)).toEqual([was.cis]);
      });
    });

    it("marks the run of a drawing read from a MOL block, as a plugin's comes: its bonds carry no mark, 'none'", () => {
      const came = arrived("CC=C=C=CC");
      const s = { ...emptyWorkspaceDocument(), model: came, nextId: 100 };
      const text = structureFileText(drawnOf(s as never), "came.mol");
      const read = editorModelOf(moleculesToEditorModel(readMoleculesFromText(text, "mol")).model);
      expect(read.bonds.some((b) => b.stereo === "none")).toBe(true);
      const d0 = drawingOf(read);
      expect(readStereo(d0.atoms, d0.bonds).cumulated).toHaveLength(1);
      const marked = runsAsCame(read, undefined);
      expect(marked.bonds.filter((b) => b.stereo === "either")).toHaveLength(1);
      const d = drawingOf(marked);
      expect(readStereo(d.atoms, d.bonds).cumulated).toEqual([]);
    });

    it("gives 2-methylhepta-2,3,4-triene from a SMILES with no marks a wavy bond: its run's double bond 'either', read as no cis or trans", async () => {
      const s = "CC=C=C=C(C)CC";
      const laid = await laidOut(arrived(s), undefined, undefined, openDoubleBonds(fromSmiles(s)));
      expect(laid.bonds.filter((b) => b.stereo === "either")).toHaveLength(1);
      const d = drawingOf(laid);
      expect(readStereo(d.atoms, d.bonds).cumulated).toEqual([]);
    });

    it("keeps a double bond the SMILES gives E or Z bent as given where the drawing is laid out as new too (a plugin's block, a step's): its odd runs are opened there, never its double bonds", async () => {
      for (const s of ["C/C=C/C", "C/C=C\\C", "C/C=C/C=C=C=CC", "C/C=C\\C=C=C=CC"]) {
        const open = openDoubleBonds(fromSmiles(s));
        const laid = await laidOut(arrived(s), MENO, undefined, open, true);
        // (the given double bond is read as one; the run, which the text leaves open, is not)
        expect(drawingCisTrans(laid), s).toBe(1);
      }
    });

    it("keeps a double bond the SMILES gives E or Z bent as given", async () => {
      for (const s of ["C/C=C/C", "C/C=C\\C"]) {
        const open = openDoubleBonds(fromSmiles(s));
        expect(open).toEqual({ straight: [], either: [] });
        const laid = await laidOut(arrived(s), undefined, undefined, open);
        expect(drawingCisTrans(laid), s).toBe(1);
      }
    });
  });

  it("lays out phenyl azide that has just arrived with its azide bent: no cis or trans to keep there", async () => {
    // RDKit's drawing as it may come, N(-)=N(+)=N off a straight line
    const ring = Array.from({ length: 6 }, (_, i) => atom(i + 1, 1.8 * Math.cos((i * Math.PI) / 3), 1.8 * Math.sin((i * Math.PI) / 3)));
    const model: Model = {
      atoms: [...ring, atom(7, 3.6, 0, "N"), { ...atom(8, 5.2, 0.6, "N"), charge: 1 }, { ...atom(9, 6.8, 0.2, "N"), charge: -1 }],
      bonds: [
        ...ring.map((_, i): Bond => ({ id: 100 + i, a: i + 1, b: ((i + 1) % 6) + 1, order: i % 2 ? 1 : 2 })),
        { id: 106, a: 1, b: 7, order: 1 },
        { id: 107, a: 7, b: 8, order: 2 },
        { id: 108, a: 8, b: 9, order: 2 },
      ],
    };
    const laid = await laidOut(model);
    expect(laid.atoms).toHaveLength(9);
    // and drawn straight, as an azide is: N-N-N 180 degrees
    const at = (id: number) => laid.atoms.find((a) => a.id === id)!;
    const [p, q, r] = [at(7), at(8), at(9)];
    const cos = ((p.x - q.x) * (r.x - q.x) + (p.y - q.y) * (r.y - q.y)) / Math.hypot(p.x - q.x, p.y - q.y) / Math.hypot(r.x - q.x, r.y - q.y);
    const t = Math.acos(Math.max(-1, Math.min(1, cos)));
    expect((t * 180) / Math.PI).toBeGreaterThan(175);
  });

  it("lays out a wedge at a metal of four or an N+ with an H with none, saying why on its ring: no configuration is read there", async () => {
    const metal: Model = {
      atoms: [atom(1, 0, 0, "Pt"), atom(2, 0, 1, "Cl"), atom(3, -1, -0.5, "N"), atom(4, 1, -0.5, "Br"), atom(5, 0, -1)],
      bonds: [2, 3, 4, 5].map((b, k) => ({ id: 10 + k, a: 1, b, order: 1 as const, ...(b === 2 ? { stereo: "up" as const } : {}) })),
    };
    const m = canvas(metal);
    await cleanUp(m.store);
    expect(readMarks(m.store.getState().model).atoms.get(1)).toMatch(/\(it is a metal, whose groups are not surely tetrahedral, so a wedge at it states none\)/);
    expect(m.store.getState().model.bonds.find((b) => b.id === 10)!.stereo).toBe("none");
    const ammonium: Model = {
      atoms: [{ ...atom(1, 0, 0, "N"), charge: 1 }, atom(2, 0, 1), atom(3, -1, -0.5), atom(4, 1, -0.5)],
      bonds: [2, 3, 4].map((b, k) => ({ id: 10 + k, a: 1, b, order: 1 as const, ...(b === 2 ? { stereo: "up" as const } : {}) })),
    };
    const n = canvas(ammonium);
    await cleanUp(n.store);
    expect(readMarks(n.store.getState().model).atoms.get(1)).toMatch(/\(it is an N\+ with an H, which loses its configuration through the free amine \(Meno's rule\), so a wedge at it states none\)/);
  });

  it("lays out, with no wedge, a centre whose wedge states no configuration it can carry, saying why on its ring", async () => {
    // an amine's N, wedged: its lone pair keeps no configuration
    // (lib/chem/lonePairCentres), so the wedge states none that Clean-up
    // can lay out and keep - it is taken off, and the N ringed
    const amine: Model = {
      atoms: [atom(1, 0, 0, "N"), atom(2, 0, 1), atom(3, -1, -0.5), atom(4, 1, -0.5)],
      bonds: [
        { id: 5, a: 1, b: 2, order: 1 },
        { id: 6, a: 1, b: 3, order: 1, stereo: "up" },
        { id: 7, a: 1, b: 4, order: 1 },
      ],
    };
    const { store } = canvas(amine);
    await cleanUp(store);
    expect(readMarks(store.getState().model).atoms.get(1)).toMatch(/\(it has three bonds and keeps no configuration of its own, so a wedge at it states none\)/);
    expect(store.getState().model.bonds.find((b) => b.id === 6)!.stereo).toBe("none");
    // (a phosphorane's P, wedged: five groups, said so - not three bonds)
    const phosphorane: Model = {
      atoms: [atom(1, 0, 0, "P"), atom(2, 0, 1, "F"), atom(3, -1, -0.5, "F"), atom(4, 1, -0.5, "F"), atom(5, 1, 0.5, "F"), atom(6, 0, -1, "F")],
      bonds: [2, 3, 4, 5, 6].map((b, k) => ({ id: 10 + k, a: 1, b, order: 1 as const, ...(b === 2 ? { stereo: "up" as const } : {}) })),
    };
    const p = canvas(phosphorane);
    await cleanUp(p.store);
    expect(readMarks(p.store.getState().model).atoms.get(1)).toMatch(/\(it has 5 groups round it, more than the four of a tetrahedral centre\)/);
  });

  it("lays out a centre with a lone pair for its fourth group, keeping its configuration on one wedge", async () => {
    // methyl ethyl sulfoxide's S, a phosphine's P, a sulfonium's S, a
    // selenoxide's Se, a stibine's Sb, a telluroxide's Te, a bismuthine's
    // Bi: each wedged, each the other way round too
    const centre = (el: string, stereo: "up" | "down", charge?: number, doubled = true): Model => ({
      atoms: [{ ...atom(1, 0, 0, el), ...(charge ? { charge } : {}) }, atom(2, 0, 1, doubled ? "O" : "C"), atom(3, -1, -0.5), atom(4, 1, -0.5), atom(5, 2, 0)],
      bonds: [
        { id: 6, a: 1, b: 2, order: doubled ? 2 : 1 },
        { id: 7, a: 1, b: 3, order: 1, stereo },
        { id: 8, a: 1, b: 4, order: 1 },
        { id: 9, a: 4, b: 5, order: 1 },
      ],
    });
    for (const [el, charge, doubled] of [["S", 0, true], ["P", 0, false], ["S", 1, false], ["Se", 0, true], ["Sb", 0, false], ["Te", 0, true], ["Bi", 0, false]] as const) {
      for (const stereo of ["up", "down"] as const) {
        const before = centre(el, stereo, charge, doubled);
        const { store } = canvas(before);
        await cleanUp(store);
        const after = store.getState().model;
        expect(sameStereo(before, after), `${el}${charge ? "+" : ""} ${stereo}`).toBe(true);
        expect(after.bonds.filter((b) => b.stereo === "up" || b.stereo === "down")).toHaveLength(1);
      }
    }
  });

  it("drops a wedge that says nothing, on a CH2", async () => {
    const propane: Model = {
      atoms: [atom(1, 0, 0), atom(2, 1, 0.5), atom(3, 2, 0)],
      bonds: [
        { id: 4, a: 2, b: 1, order: 1, stereo: "up" },
        { id: 5, a: 2, b: 3, order: 1 },
      ],
    };
    const { store } = canvas(propane);
    await cleanUp(store);
    expect(store.getState().model.bonds.every((b) => b.stereo !== "up")).toBe(true);
  });

  it("writes taxol's esters and amide by name, their letters clear of everything", async () => {
    const read = readSmiles(
      "CC1=C2[C@H](C(=O)[C@@]3([C@H](C[C@@H]4[C@]([C@H]3[C@@H]([C@@](C2(C)C)(C[C@@H]1OC(=O)[C@@H]([C@H](C5=CC=CC=C5)NC(=O)C6=CC=CC=C6)O)O)OC(=O)C7=CC=CC=C7)(CO4)OC(=O)C)O)C)OC(=O)C",
    );
    const orders = kekuleOrders(read.atoms, read.bonds);
    const drawn = flatDrawing({
      atoms: read.atoms.map((a) => ({ el: a.el, ...(a.hs != null ? { hs: a.hs } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) })),
      bonds: read.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: orders[i] })),
    });
    const { store } = canvas(drawn);
    await cleanUp(store);
    const m = store.getState().model;
    expect(m.atoms.filter((a) => !/^[A-Z][a-z]?$/.test(a.el)).map((a) => a.el).sort()).toEqual(["NHBz", "OAc", "OAc", "OBz"]);
    const index = new Map(m.atoms.map((a, i) => [a.id, i]));
    const crowding = (nameRoom: number) =>
      layoutMetrics({
        x: m.atoms.map((a) => a.x),
        y: m.atoms.map((a) => -a.y),
        edges: m.bonds.map((b) => [index.get(b.a)!, index.get(b.b)!] as [number, number]),
        elements: m.atoms.map((a) => a.el),
        labelled: m.atoms.map((a) => a.el !== "C"),
        nameRoom,
      }).crowdedLabels;
    // (OBz and OAc side by side on a line, a hair - 0.005 of a bond - within
    // the space reckoned between two names: not letters running together)
    expect(crowding(1) - crowding(0)).toBeLessThan(0.05);
    // (the whole engine on taxol, each of its ways of being written: about a
    // second alone, a few times that on a machine busy with the rest of the
    // tests)
  }, measured(3_500));

  it("cleans up taxol drawn any which way with its names and its ring-fusion H clear of one another", async () => {
    // (a drawing a reader cleaned up to find C3's H standing on the A of
    // C4's AcO, and that AcO on C2's OBz, with no paper between them)
    const model = editorModelOf(moleculesToEditorModel(readMoleculesFromText(messyTaxol, "mol")).model);
    const { store } = canvas(model);
    await cleanUp(store);
    const s = store.getState();
    expect(s.model.atoms.filter((a) => !/^[A-Z][a-z]?$/.test(a.el)).map((a) => a.el).sort()).toEqual(["NHBz", "OAc", "OAc", "OBz"]);
    // every two labels' letters, as the picture draws them, a quarter of a
    // letter apart or more
    const { layout, opts } = drawingLayout(drawnOf(s), s, MENO);
    const set = labelSetOf(opts);
    const boxes = layout.texts.map((t) => {
      const b = labelBox(t, t.fontPx, set);
      return { text: t.text, x0: t.x - b.left, x1: t.x + b.right, y0: t.y - b.bottom, y1: t.y + b.top };
    });
    for (const [i, p] of boxes.entries()) {
      for (const q of boxes.slice(i + 1)) {
        const gap = Math.max(q.x0 - p.x1, p.x0 - q.x1, q.y0 - p.y1, p.y0 - q.y1);
        expect(gap, `${p.text} and ${q.text}`).toBeGreaterThan(0.25 * opts.fontPx);
      }
    }
  }, 30_000);

  it("cleans up Stryker's reagent just drawn out, and writes its phosphines by name the next time", async () => {
    const model = expandAbbreviation(
      { ...emptyWorkspaceDocument(), model: { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "Stryker's reagent" }], bonds: [] }, nextId: 10 },
      1,
    ).model;
    // (as a file has it: its metals' contacts plain bonds)
    const plain: Model = { atoms: model.atoms, bonds: model.bonds.map(({ display: _d, ...b }) => b) };
    const { doc, store } = canvas(plain);
    // drawn out just now
    doc.edit("expand abbreviation", (d) => ({ ...d, expanded: plain.atoms.map((a) => a.id) }));
    await cleanUp(store);
    const drawn = store.getState().model;
    expect(drawn.atoms.filter((a) => a.el === "PPh3")).toHaveLength(0);
    const cus = new Set(drawn.atoms.filter((a) => a.el === "Cu").map((a) => a.id));
    expect(drawn.bonds.filter((b) => cus.has(b.a) && cus.has(b.b) && b.display === "dashed")).toHaveLength(12);
    await cleanUp(store);
    expect(store.getState().model.atoms.filter((a) => a.el === "PPh3")).toHaveLength(6);
    // (the first Clean-up lays the reagent out drawn out in full - 126 atoms,
    // eighteen phenyl rings round six coppers - scoring some 2,400 drawings
    // of it on the way: 3 to 4 s on a quiet machine, and many times that on
    // one busy with other work: at a load average of 30 the first Clean-up
    // took 26 s and the whole test 47 s, at 42 the test 87 s - the second
    // Clean-up is 0.25 s. The headroom is for such a machine, not for the work.)
  }, measured(68_000));

  it("writes tri-tert-butylphosphine on a metal as P(t-Bu)3, read as the phosphine it is (IUPAC GR-2.2, GR-2.3.5)", async () => {
    const tBu = "C(C)(C)C";
    const read = readSmiles(`P(${tBu})(${tBu})(${tBu})[Pd]P(${tBu})(${tBu})${tBu}`);
    const orders = kekuleOrders(read.atoms, read.bonds);
    const { doc, store } = canvas(
      flatDrawing({ atoms: read.atoms.map((a) => ({ el: a.el })), bonds: read.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: orders[i] })) }),
    );
    // what Meno takes the drawing to be: each label drawn out, its formula and constitution
    const compound = (m: Model) => {
      let d = { ...emptyWorkspaceDocument(), model: m, nextId: 5000 };
      for (const a of m.atoms) if (!/^[A-Z][a-z]?$/.test(a.el)) d = expandAbbreviation(d, a.id);
      return { formula: formulaWritten(formulaOfDrawn(d.model)!), constitution: constitutionKey(identityInputOf(d.model).input) };
    };
    const before = compound(store.getState().model);
    expect(before.formula).toBe("C24H54P2Pd");
    const labels = () => store.getState().model.atoms.filter((a) => !/^[A-Z][a-z]?$/.test(a.el)).map((a) => a.el);
    await cleanUp(store);
    expect(labels()).toEqual(["P(t-Bu)3", "P(t-Bu)3"]);
    expect(compound(store.getState().model)).toEqual(before);
    // drawn as written at a right end, turned round at a left end - P never beside a t
    const s = store.getState();
    const texts = drawingLayout(drawnOf(s), s, MENO).layout.texts.map((t) => t.text).sort();
    expect(texts).toEqual(["(t-Bu)3P", "P(t-Bu)3", "Pd"]);
    // undone, the atoms are back; redone, the labels
    doc.undo();
    expect(labels()).toEqual([]);
    expect(store.getState().model.atoms.filter((a) => a.el === "C")).toHaveLength(24);
    doc.redo();
    expect(labels()).toEqual(["P(t-Bu)3", "P(t-Bu)3"]);
  });

  it("writes a protecting group by name, in the same step, and leaves one just drawn out drawn", async () => {
    // tert-butyldimethylsilyl ethyl ether, drawn atom by atom
    const read = readSmiles("CCO[Si](C)(C)C(C)(C)C");
    const orders = kekuleOrders(read.atoms, read.bonds);
    const drawn = flatDrawing({
      atoms: read.atoms.map((a) => ({ el: a.el })),
      bonds: read.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: orders[i] })),
    });
    const { doc, store } = canvas(drawn);
    const labels = () => store.getState().model.atoms.filter((a) => !/^[A-Z][a-z]?$/.test(a.el)).map((a) => a.el);
    await cleanUp(store);
    expect(labels()).toEqual(["OTBS"]);
    expect(store.getState().model.atoms).toHaveLength(3);
    expect(doc.history().undoDepth).toBe(1);
    // drawn out, and cleaned up straight after: left drawn out, and laid out
    const label = store.getState().model.atoms.find((a) => a.el === "OTBS")!;
    store.getState().expandAbbreviation(label.id);
    expect(store.getState().justExpanded().size).toBe(8);
    await cleanUp(store);
    expect(labels()).toEqual([]);
    expect(store.getState().justExpanded().size).toBe(0);
    // and by the next Clean-up, written by name again
    await cleanUp(store);
    expect(labels()).toEqual(["OTBS"]);
    // undone, the label's atoms are back
    doc.undo();
    expect(labels()).toEqual([]);
  });
});

describe("a sandwich drawn by hand, a bond from the metal to each ring atom (the maintainer, 2026-10-13)", () => {
  // ferrocene as drawn with no haptic bond: two pentagons over and under the
  // iron, ten bonds from it - laid out as drawn, each a ring of three, it was a tangle
  const pentagon = (cy: number, from: number) =>
    Array.from({ length: 5 }, (_, i) => ({ id: from + i, x: 0.85 * Math.cos(Math.PI / 2 + (2 * Math.PI * i) / 5), y: cy + 0.4 * Math.sin(Math.PI / 2 + (2 * Math.PI * i) / 5), r: 0.9, el: "C" }));
  const ring = (from: number, id0: number): Bond[] =>
    Array.from({ length: 5 }, (_, i) => ({ id: id0 + i, a: from + i, b: from + ((i + 1) % 5), order: i === 0 || i === 2 ? 2 : 1, stereo: "none" }) as Bond);
  const ferrocene: Model = {
    atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "Fe" }, ...pentagon(1.5, 2), ...pentagon(-1.5, 7)],
    bonds: [
      ...ring(2, 20),
      ...ring(7, 30),
      ...Array.from({ length: 10 }, (_, i) => ({ id: 40 + i, a: 1, b: 2 + i, order: 1, stereo: "none" }) as Bond),
    ],
  };
  it("is laid out as the sandwich a written-out Cp2Fe is: each ring face-on, one over the metal and one under, its ten bonds two to the rings' centres", async () => {
    const laid = await laidOut(ferrocene);
    // the ten Fe-C bonds two bonds to stars at the rings' centres (the maintainer, 2026-10-17)
    expect(laid.atoms).toHaveLength(13);
    expect(laid.bonds).toHaveLength(12);
    const eta = laid.bonds.filter((b) => b.endpoints?.length);
    expect(eta.map((b) => [...b.endpoints!].sort((p, q) => p - q))).toEqual(expect.arrayContaining([[2, 3, 4, 5, 6], [7, 8, 9, 10, 11]]));
    for (const b of eta) {
      expect(b.a).toBe(1);
      expect(b.attach).toBe("all");
      expect(laid.atoms.find((a) => a.id === b.b)?.el).toBe("*");
    }
    expect(laid.bonds.filter((b) => (b.a === 1 || b.b === 1) && !b.endpoints)).toEqual([]);
    const at = new Map(laid.atoms.map((a) => [a.id, a]));
    const fe = at.get(1)!;
    const middle = (ids: number[]) => ({ x: ids.reduce((s, i) => s + at.get(i)!.x, 0) / ids.length, y: ids.reduce((s, i) => s + at.get(i)!.y, 0) / ids.length });
    const [top, bottom] = [middle([2, 3, 4, 5, 6]), middle([7, 8, 9, 10, 11])];
    // each star at its ring's centre
    for (const b of eta) {
      const c = middle(b.endpoints!);
      expect(Math.hypot(at.get(b.b)!.x - c.x, at.get(b.b)!.y - c.y)).toBeLessThan(1e-6);
    }
    // on the metal's axis, either side of it
    expect(Math.sign(top.y - fe.y)).toBe(-Math.sign(bottom.y - fe.y));
    expect(Math.abs(top.x - fe.x)).toBeLessThan(0.2 * NOMINAL_BOND_LENGTH);
    // each ring's own bonds crossing none of the other's, nor each other
    const ringBonds = laid.bonds.filter((b) => b.a !== 1 && b.b !== 1);
    // (the stars no atoms to measure: each is drawn as nothing)
    const drawn = laid.atoms.filter((a) => a.el !== "*");
    const idx = new Map(drawn.map((a, i) => [a.id, i]));
    const m = layoutMetrics({ x: drawn.map((a) => a.x), y: drawn.map((a) => a.y), edges: ringBonds.map((b) => [idx.get(b.a)!, idx.get(b.b)!] as const), orders: ringBonds.map((b) => b.order) });
    expect(m.crossings).toBe(0);
    expect(m.overlaps).toBe(0);
    // in perspective, as Haworth drew rings: some edges bold
    expect(laid.bonds.some((b) => b.display === "bold")).toBe(true);
  });

  it("uranocene drawn atom by atom is laid out as ferrocene so drawn: its eight-rings' double bonds no cis or trans, nothing refused (backlog 178)", async () => {
    const octagon = (cy: number, from: number) =>
      Array.from({ length: 8 }, (_, i) => ({ id: from + i, x: 1.1 * Math.cos(Math.PI / 2 + (2 * Math.PI * i) / 8), y: cy + 0.45 * Math.sin(Math.PI / 2 + (2 * Math.PI * i) / 8), r: 0.9, el: "C" }));
    // (the Kekule form on the odd bonds: the ring closed by a double bond from its last atom back to its first, its ids the larger
    //  first - each pair taken either way round)
    const eight = (from: number, id0: number): Bond[] =>
      Array.from({ length: 8 }, (_, i) => ({ id: id0 + i, a: from + i, b: from + ((i + 1) % 8), order: i % 2 ? 2 : 1, stereo: "none" }) as Bond);
    const uranocene: Model = {
      atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "U" }, ...octagon(1.6, 2), ...octagon(-1.6, 10)],
      bonds: [...eight(2, 20), ...eight(10, 30), ...Array.from({ length: 16 }, (_, i) => ({ id: 40 + i, a: 1, b: 2 + i, order: 1, stereo: "none" }) as Bond)],
    };
    const laid = await laidOut(uranocene);
    // (as ferrocene's ten Fe-C bonds: two, to stars at the rings' centres - the maintainer, 2026-10-17)
    const eta = laid.bonds.filter((b) => b.endpoints?.length);
    expect(eta.map((b) => [...b.endpoints!].sort((p, q) => p - q))).toEqual(
      expect.arrayContaining([
        [2, 3, 4, 5, 6, 7, 8, 9],
        [10, 11, 12, 13, 14, 15, 16, 17],
      ]),
    );
    const at = new Map(laid.atoms.map((a) => [a.id, a]));
    const middle = (ids: number[]) => ({ x: ids.reduce((s, i) => s + at.get(i)!.x, 0) / ids.length, y: ids.reduce((s, i) => s + at.get(i)!.y, 0) / ids.length });
    const [u, top, bottom] = [at.get(1)!, middle([2, 3, 4, 5, 6, 7, 8, 9]), middle([10, 11, 12, 13, 14, 15, 16, 17])];
    expect(Math.sign(top.y - u.y)).toBe(-Math.sign(bottom.y - u.y));
    // (each ring double bond kept as drawn, as a double bond)
    expect(laid.bonds.filter((b) => b.order === 2)).toHaveLength(8);
  });

  it("bis(benzene)chromium drawn atom by atom is laid out so too; an eta-4 cyclooctatetraene is as it was (backlog 178)", async () => {
    const ngon = (n: number, cy: number, from: number, w = 1) =>
      Array.from({ length: n }, (_, i) => ({ id: from + i, x: w * Math.cos(Math.PI / 2 + (2 * Math.PI * i) / n), y: cy + 0.4 * w * Math.sin(Math.PI / 2 + (2 * Math.PI * i) / n), r: 0.9, el: "C" }));
    const ring = (n: number, from: number, id0: number): Bond[] =>
      Array.from({ length: n }, (_, i) => ({ id: id0 + i, a: from + i, b: from + ((i + 1) % n), order: i % 2 ? 1 : 2, stereo: "none" }) as Bond);
    const chromium: Model = {
      atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "Cr" }, ...ngon(6, 1.5, 2), ...ngon(6, -1.5, 8)],
      bonds: [...ring(6, 2, 20), ...ring(6, 8, 30), ...Array.from({ length: 12 }, (_, i) => ({ id: 40 + i, a: 1, b: 2 + i, order: 1, stereo: "none" }) as Bond)],
    };
    const laid = await laidOut(chromium);
    expect(laid.bonds.filter((b) => b.endpoints?.length)).toHaveLength(2);
    // (an eight-ring bound through four of its atoms, as in (eta4-C8H8)Fe(CO)3: what Clean-up does with it is as before this fix)
    const fe = { id: 1, x: 0, y: -1.2, r: 0.9, el: "Fe" };
    const cot: Model = {
      atoms: [fe, ...ngon(8, 0.6, 2, 1.3), ...[0, 1, 2].map((k) => ({ id: 20 + k, x: -1 + k, y: -2.6, r: 0.9, el: "C" })), ...[0, 1, 2].map((k) => ({ id: 30 + k, x: -1.2 + 1.2 * k, y: -3.8, r: 0.9, el: "O" }))],
      bonds: [
        ...ring(8, 2, 40),
        ...[6, 7, 8, 9].map((a, k) => ({ id: 50 + k, a: 1, b: a, order: 1, stereo: "none" }) as Bond),
        ...[0, 1, 2].flatMap((k) => [{ id: 60 + k, a: 1, b: 20 + k, order: 1, stereo: "none" } as Bond, { id: 70 + k, a: 20 + k, b: 30 + k, order: 3, stereo: "none" } as Bond]),
      ],
    };
    // (refused today for its free double bonds as before this fix - their own question, not a ring bound through every atom)
    await expect(laidOut(cot)).rejects.toThrow("would show a configuration its drawing does not state");
  });

  it("a chain bound to its metal through every atom keeps the rule of any double bond: hexa-2,4-diene on Fe as before (backlog 178)", async () => {
    const at = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });
    const diene: Model = {
      atoms: [at(1, 0, 1.6, "Fe"), at(2, -2.2, 0), at(3, -0.75, 0.8), at(4, 0.75, 0), at(5, 2.2, 0.8), at(6, -3.6, 0.8), at(7, 3.6, 0)],
      bonds: [
        { id: 10, a: 6, b: 2, order: 1, stereo: "none" },
        { id: 11, a: 2, b: 3, order: 2, stereo: "none" },
        { id: 12, a: 3, b: 4, order: 1, stereo: "none" },
        { id: 13, a: 4, b: 5, order: 2, stereo: "none" },
        { id: 14, a: 5, b: 7, order: 1, stereo: "none" },
        ...[2, 3, 4, 5].map((b, k) => ({ id: 20 + k, a: 1, b, order: 1, stereo: "none" }) as Bond),
      ],
    };
    // (no ring: its double bonds are not one Kekule form of anything, and it is laid out, or not, as before this fix)
    await expect(laidOut(diene)).rejects.toThrow("would show a configuration its drawing does not state");
  });

  it("uranocene drawn with haptic bonds is laid out as the same sandwich: an actinoid's rings round it as iron's (foundation part 3, B1)", async () => {
    const octagon = (cy: number, from: number) =>
      Array.from({ length: 8 }, (_, i) => ({ id: from + i, x: 1.1 * Math.cos(Math.PI / 2 + (2 * Math.PI * i) / 8), y: cy + 0.45 * Math.sin(Math.PI / 2 + (2 * Math.PI * i) / 8), r: 0.9, el: "C" }));
    const eight = (from: number, id0: number): Bond[] =>
      Array.from({ length: 8 }, (_, i) => ({ id: id0 + i, a: from + i, b: from + ((i + 1) % 8), order: i % 2 ? 1 : 2, stereo: "none" }) as Bond);
    const uranocene: Model = {
      atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "U" }, ...octagon(1.6, 2), ...octagon(-1.6, 10), { id: 18, x: 0, y: 1.6, r: 0.9, el: "*" }, { id: 19, x: 0, y: -1.6, r: 0.9, el: "*" }],
      bonds: [
        ...eight(2, 20),
        ...eight(10, 30),
        { id: 40, a: 1, b: 18, order: 1, stereo: "none", endpoints: [2, 3, 4, 5, 6, 7, 8, 9] } as Bond,
        { id: 41, a: 1, b: 19, order: 1, stereo: "none", endpoints: [10, 11, 12, 13, 14, 15, 16, 17] } as Bond,
      ],
    };
    const laid = await laidOut(uranocene);
    // its two haptic bonds, to stars at the rings' centres
    const eta = laid.bonds.filter((b) => b.endpoints?.length);
    expect(eta.map((b) => [...b.endpoints!].sort((p, q) => p - q))).toEqual(
      expect.arrayContaining([
        [2, 3, 4, 5, 6, 7, 8, 9],
        [10, 11, 12, 13, 14, 15, 16, 17],
      ]),
    );
    expect(eta.every((b) => b.a === 1)).toBe(true);
    expect(laid.bonds.filter((b) => (b.a === 1 || b.b === 1) && !b.endpoints)).toEqual([]);
    const at = new Map(laid.atoms.map((a) => [a.id, a]));
    const middle = (ids: number[]) => ({ x: ids.reduce((s, i) => s + at.get(i)!.x, 0) / ids.length, y: ids.reduce((s, i) => s + at.get(i)!.y, 0) / ids.length });
    const [u, top, bottom] = [at.get(1)!, middle([2, 3, 4, 5, 6, 7, 8, 9]), middle([10, 11, 12, 13, 14, 15, 16, 17])];
    expect(Math.sign(top.y - u.y)).toBe(-Math.sign(bottom.y - u.y));
    expect(Math.abs(top.x - u.x)).toBeLessThan(0.2 * NOMINAL_BOND_LENGTH);
  });
});


describe("a Clean-up the chemist's own edit overtakes", () => {
  it("ends quietly where the structure changed under it: nothing said, nothing moved", async () => {
    const { store } = canvas(model);
    const asked = cleanUp(store, 1);
    store.getState().deleteAtom(4);
    const edited = store.getState().model;
    await expect(asked).rejects.toBeInstanceOf(CleanUpSuperseded);
    expect(store.getState().model).toBe(edited);
    expect(failureSaid(await asked.catch((e) => e))).toBeNull();
  });

  it("ends quietly where an undo changed it", async () => {
    const { doc, store } = canvas(model);
    store.getState().deleteAtom(4);
    const asked = cleanUp(store, 1);
    doc.undo();
    const undone = store.getState().model;
    await expect(asked).rejects.toBeInstanceOf(CleanUpSuperseded);
    expect(store.getState().model).toBe(undone);
  });

  it("still says any other failure", () => {
    expect(failureSaid(new Error("no room"))).toBe("Clean-up failed: no room");
    expect(failureSaid("odd")).toBe("Clean-up failed: odd");
  });
});

describe("a label on an upright bond, read by Clean-up", () => {
  // (phorbol, laid out as Clean-up lays it out: its C-9 OH stands upright, its H written rightward running into the drawing)
  const phorbol = () => flatDrawing(fromSmiles("C[C@@H]1[C@H]([C@@]2([C@@H](C2(C)C)[C@H]3[C@]1([C@@H]4C=C(C(=O)[C@]4(CC(=C3)CO)O)C)O)O)O"));
  const readings = (m: Model) => m.atoms.flatMap((a) => (a.reads ? [[a.id, a.el, a.reads]] : []));

  it("reads HO where the H written rightward would run into the drawing, and lets go of a reading where leftward runs into more", async () => {
    const { store } = canvas(phorbol());
    await cleanUp(store);
    expect(readings(store.getState().model)).toEqual([[24, "O", "left"]]);
    // (every OH put to read leftward beforehand: the one it clears kept, the rest read as their bonds decide)
    const m = phorbol();
    const all = canvas({ ...m, atoms: m.atoms.map((a) => (a.el === "O" ? { ...a, reads: "left" as const } : a)) });
    await cleanUp(all.store);
    expect(readings(all.store.getState().model)).toEqual([[24, "O", "left"]]);
  });

  it("never overrides a side the chemist set", async () => {
    const m = phorbol();
    const { store } = canvas({ ...m, atoms: m.atoms.map((a) => (a.id === 24 ? { ...a, labelSide: "right" as const } : a)) });
    await cleanUp(store);
    const o = store.getState().model.atoms.find((a) => a.id === 24)!;
    expect([o.labelSide, o.reads]).toEqual(["right", undefined]);
  });

  it("reads none of a Haworth ring's labels, which keep their own rule", async () => {
    const d = haworthDrawing({ at: { x: 0, y: 0 }, size: 6, firstId: 1, firstBondId: 1 });
    const model: Model = { atoms: [...d.atoms], bonds: [...d.bonds] };
    const p = seenPlaces(d, 2).find((q) => q.free.kind === "up")!;
    model.atoms.push({ id: 50, x: p.place.x, y: p.place.y, r: 0.9, el: "C" } as Model["atoms"][number]);
    model.bonds.push({ id: 250, a: d.atoms[2].id, b: 50, order: 1 } as Model["bonds"][number]);
    const { store } = canvas(model);
    const st = () => store.getState();
    st().beginLabelEdit(50, "");
    st().setLabelEditValue("OH");
    st().commitLabelEdit("OH");
    expect(st().model.atoms.find((a) => a.id === 50)!.reads).toBe("left");
    await cleanUp(store, 50);
    // (as before: Clean-up's layout lets the ring's reading go, and puts none of its own on the ring's labels)
    expect(readings(st().model)).toEqual([]);
  });
});
