import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Layout2D } from "../../../../lib/layout/engine";
import { MENO } from "../../../../lib/chem/style";
import type { IsomerConfiguration } from "../../../../lib/chem/stereoOpen";
import { measured } from "../../../../testing/timeouts";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { readMarks } from "../utils/readMarks";
import { figureNoteSays } from "../utils/figureNotes";
import { layoutNoteLines, layoutNotesKey, layoutNotesOf, ON_ANOTHER, structureNoteSays, structureNotesOf, UNWEDGED } from "../utils/layoutNotes";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { watchConfiguration } from "../configuration/watch";
import { cleanUp, laidOut } from "./cleanUp";
import { CleanUpRefused } from "./cleanUpSaid";
import { stereoOf } from "./stereoOf";
import { nextFree } from "./pieces";
import { drawingOf, structureFromSmiles } from "./fromSmiles";
import { identityOfDrawn } from "./identityOf";
import { centreFrom, configurationOf, molblockOf, plainPicture } from "./testdata/givenPictures";
import { apart, same } from "./testdata/oneDrawing";

/**
 * Where the layout cannot draw a structure right (docs/LAYOUT-2D.md, *When the layout cannot draw it right*): a structure placed is
 * put down as the engine laid it out, each atom that lies on another ringed, its one mark at its top right saying so; Clean-up of a
 * drawing whose wedges at a centre say no configuration lays the rest out and leaves that centre unwedged, ringed; and a drawing kept
 * as it came keeps what it was given, for Clean-up to start from.
 */

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

// (the engine, stood in for where a test says: refusing - a plugin's drawing kept as it came - or laying one atom onto another or onto
//  the middle of a bond, as it could where it finds no room)
const engine = vi.hoisted(() => ({
  refuse: false,
  onto: null as null | { atom: number; at: number | [number, number] },
  // (an H the engine draws - its place among the layout's hydrogens - laid on the middle of a bond, by its two atoms)
  hOnto: null as null | { h: number; at: [number, number] },
}));
vi.mock("./layOut", async (actual) => {
  const real = await actual<typeof import("./layOut")>();
  const shaped = (laid: Layout2D): Layout2D => {
    const ho = engine.hOnto;
    if (ho && ho.h < laid.hydrogens.length && Math.max(...ho.at) < laid.x.length) {
      const [p, q] = ho.at;
      const at = { x: (laid.x[p] + laid.x[q]) / 2 + 0.03, y: (laid.y[p] + laid.y[q]) / 2 };
      return { ...laid, hydrogens: laid.hydrogens.map((h, i) => (i === ho.h ? { ...h, at } : h)) };
    }
    const o = engine.onto;
    const [p, q] = !o ? [] : typeof o.at === "number" ? [o.at, o.at] : o.at;
    // (only a layout of the whole structure: a trial with groups written by name has fewer atoms)
    if (!o || Math.max(o.atom, p!, q!) >= laid.x.length) return laid;
    const [x, y] = [[...laid.x], [...laid.y]];
    // (an atom laid on another a little off it, as the engine has been seen to leave one: 0.03 of a bond)
    x[o.atom] = (laid.x[p!] + laid.x[q!]) / 2 + 0.03;
    y[o.atom] = (laid.y[p!] + laid.y[q!]) / 2;
    return { ...laid, x, y };
  };
  const refused = () => Promise.reject(new Error("the structure could not be laid out"));
  return {
    ...real,
    layOut: (input: Parameters<typeof real.layOut>[0]) => (engine.refuse ? refused() : real.layOut(input).then(shaped)),
    layOutAhead: (input: Parameters<typeof real.layOutAhead>[0]) => {
      const going = real.layOutAhead(input);
      return () => (engine.refuse ? refused() : going().then(shaped));
    },
  };
});

const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });

/** A canvas holding `m`, as a workspace tab is put together, its configuration watched as the page watches it. */
function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  watchConfiguration(store, doc);
  return { doc, store };
}

/** The atoms ringed for a reason, by the start of what their mark is kept by: `ON_ANOTHER` or `UNWEDGED`. */
const ringed = (m: Model, kind: string) => new Set(m.atoms.filter((a) => a.unsure?.as.startsWith(kind) && readMarks(m).atoms.has(a.id)).map((a) => a.id));

/**
 * The atoms of `m` that lie on another atom, or on a bond they are not an end of, within a tenth of its middle bond: worked out here
 * plainly, pair by pair, not by the code under test.
 */
function lyingOnAnother(m: Model): Set<number> {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const lengths = m.bonds.map((b) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y)).sort((p, q) => p - q);
  const near = 0.1 * lengths[lengths.length >> 1];
  const out = new Set<number>();
  for (const a of m.atoms)
    for (const b of m.atoms) if (a.id < b.id && Math.hypot(a.x - b.x, a.y - b.y) < near) [a.id, b.id].forEach((id) => out.add(id));
  for (const b of m.bonds) {
    const [p, q] = [at.get(b.a)!, at.get(b.b)!];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    for (const r of m.atoms) {
      if (r.id === b.a || r.id === b.b) continue;
      const along = ((r.x - p.x) * (q.x - p.x) + (r.y - p.y) * (q.y - p.y)) / len;
      if (along < near || len - along < near) continue;
      if (Math.abs((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / len < near) out.add(r.id);
    }
  }
  return out;
}

describe("a structure the layout puts down with an atom on another", () => {
  it("is put down as laid out, not as it came: each atom lying on another ringed, the structure's one mark saying so", async () => {
    // (cyclohexane from its SMILES - no group a chemist writes by name - the engine laying its fourth carbon on the middle of the first bond)
    engine.onto = { atom: 3, at: [0, 1] };
    try {
      const placed = await structureFromSmiles("C1CCCCC1", MENO);
      expect("asCame" in placed).toBe(false);
      const marked = ringed(placed, ON_ANOTHER);
      expect(marked.size).toBeGreaterThan(0);
      expect(marked).toEqual(lyingOnAnother(placed));
      const notes = layoutNotesOf(placed);
      expect(notes).toHaveLength(1);
      expect(notes[0].atoms).toEqual(new Set(placed.atoms.map((a) => a.id)));
      expect(layoutNoteLines(notes[0])).toEqual([marked.size === 1 ? "1 atom lies on another atom or a bond: ringed" : `${marked.size} atoms lie on another atom or a bond: ringed`]);
      // (its one mark at its top right says that line; read from a figure besides, the same mark says it first, the figure's words after)
      const [note] = structureNotesOf(placed);
      expect(structureNotesOf(placed)).toHaveLength(1);
      expect(note.figure).toBeNull();
      expect(structureNoteSays(note, "")).toEqual({ warnings: layoutNoteLines(notes[0]), info: [] });
      const read = structureNotesOf({ ...placed, atoms: placed.atoms.map((a) => ({ ...a, seen: { sha256: "f".repeat(64), page: 1, x: 0, y: 0, bond: 1 } })) });
      expect(read).toHaveLength(1);
      const figure = figureNoteSays(read[0].figure!, "scheme.pdf");
      expect(structureNoteSays(read[0], "scheme.pdf")).toEqual({ warnings: [...layoutNoteLines(notes[0]), ...figure.warnings], info: figure.info });
      // (the drawing so marked and the SMILES are one compound)
      expect(identityOfDrawn(placed).text).toBe(identityOfDrawn(drawnFromSmiles("C1CCCCC1")).text);
    } finally {
      engine.onto = null;
    }
  });

  it("is still refused where that layout also draws a configuration other than the one given: no drawing of another compound put down", async () => {
    // (tetrahydropyran-3-ol from its SMILES - no group a chemist writes by name - its O laid on the middle of the centre's bond to C-4:
    //  the centre's two bonds on top of each other, its configuration no longer drawn)
    engine.onto = { atom: 0, at: [1, 2] };
    try {
      await expect(structureFromSmiles("O[C@H]1CCCOC1", MENO)).rejects.toThrow(/could not be laid out/);
      // (C-5 laid on the centre's bond to C-2 instead, the centre's own bonds where the engine put them: put down, marked)
      engine.onto = { atom: 3, at: [1, 6] };
      const placed = await structureFromSmiles("O[C@H]1CCCOC1", MENO);
      expect(ringed(placed, ON_ANOTHER).size).toBeGreaterThan(0);
      expect(stereoOf(placed).centres.size).toBe(1);
    } finally {
      engine.onto = null;
    }
  });

  it("is put down so from a plugin's drawing too, an atom laid on another atom", async () => {
    // (cyclopentane as a plugin drew it, laid out with its third carbon on its first)
    engine.onto = { atom: 2, at: 0 };
    try {
      const placed = await laidOut(plainPicture("C1CCCC1"), MENO, undefined, undefined, true);
      const marked = ringed(placed, ON_ANOTHER);
      expect(marked.size).toBeGreaterThanOrEqual(2);
      expect(marked).toEqual(lyingOnAnother(placed));
    } finally {
      engine.onto = null;
    }
  });

  it("is put down so where an H the layout draws lies on a bond: that H ringed", async () => {
    // (trans-decalin as a plugin drew it, plain, its two centres given beside it: the layout draws an H at each, wedged - the first laid
    //  on the middle of the bond C-1-C-2, away from its own centre)
    const smiles = "C1CC[C@H]2CCCC[C@@H]2C1";
    const given = { axes: [], cumulated: [], configuration: configurationOf(smiles) };
    const plain = await laidOut(plainPicture(smiles), MENO, given, undefined, true);
    const hs = plain.atoms.filter((a) => a.el === "H");
    expect(hs.length).toBeGreaterThan(0);
    expect(ringed(plain, ON_ANOTHER).size).toBe(0);
    engine.hOnto = { h: 0, at: [0, 1] };
    try {
      const placed = await laidOut(plainPicture(smiles), MENO, given, undefined, true);
      const lying = lyingOnAnother(placed);
      expect([...lying].map((id) => placed.atoms.find((a) => a.id === id)!.el)).toEqual(["H"]);
      expect(ringed(placed, ON_ANOTHER)).toEqual(lying);
      expect(stereoOf(placed).centres.size).toBe(2);
    } finally {
      engine.hOnto = null;
    }
  });

  it("is cleaned up as any drawing: never refused for the atoms it was put down with on each other, its marks gone once they are apart", async () => {
    engine.onto = { atom: 3, at: [0, 1] };
    let placed: Model;
    try {
      placed = await structureFromSmiles("C1CCCCC1", MENO);
      const { store } = canvas(placed);
      // (the key, the engine laying it out as before: nothing new on anything, so taken - and the marks stay while the atoms lie so)
      await cleanUp(store);
      expect(ringed(store.getState().model, ON_ANOTHER).size).toBeGreaterThan(0);
    } finally {
      engine.onto = null;
    }
    const { store, doc } = canvas(placed);
    await cleanUp(store);
    const after = store.getState().model;
    expect(lyingOnAnother(after).size).toBe(0);
    expect(ringed(after, ON_ANOTHER).size).toBe(0);
    expect(layoutNotesOf(after)).toEqual([]);
    // (and back with an undo, as the atoms lie on each other again)
    doc.undo();
    expect(ringed(store.getState().model, ON_ANOTHER).size).toBeGreaterThan(0);
    expect(layoutNotesOf(store.getState().model)).toHaveLength(1);
  });

  it("loses its mark at an atom moved clear by hand, and only that atom's", async () => {
    engine.onto = { atom: 3, at: [0, 1] };
    let placed: Model;
    try {
      placed = await structureFromSmiles("C1CCCCC1", MENO);
    } finally {
      engine.onto = null;
    }
    const [first] = [...ringed(placed, ON_ANOTHER)];
    const moved = { ...placed, atoms: placed.atoms.map((a) => (a.id === first ? { ...a, x: a.x + 30, y: a.y + 30 } : a)) };
    expect(ringed(moved, ON_ANOTHER).has(first)).toBe(false);
    expect(ringed(moved, ON_ANOTHER)).toEqual(lyingOnAnother(moved));
    // (the structure's mark worked out again as that changes - and no key at all for a drawing no layout marked, whatever is drawn)
    expect(layoutNotesKey(moved)).not.toBe(layoutNotesKey(placed));
    expect(layoutNotesKey({ ...placed, atoms: placed.atoms.map(({ unsure: _, ...a }) => a) })).toBe("");
  });

  it("left as drawn where Clean-up of a chemist's drawing would put an atom on another: refused, nothing moved", async () => {
    // (a cyclohexane drawn by hand, a little out of shape)
    const ring: Model = {
      atoms: [0, 1, 2, 3, 4, 5].map((i) => atom(1 + i, 1.6 * Math.cos((i * Math.PI) / 3), 1.4 * Math.sin((i * Math.PI) / 3))),
      bonds: [0, 1, 2, 3, 4, 5].map((i) => ({ id: 20 + i, a: 1 + i, b: 1 + ((i + 1) % 6), order: 1 as const })),
    };
    engine.onto = { atom: 3, at: [0, 1] };
    try {
      const { store } = canvas(ring);
      const refused = await cleanUp(store).then(
        () => null,
        (e: unknown) => e,
      );
      expect(refused).toBeInstanceOf(CleanUpRefused);
      expect((refused as Error).message).toMatch(/one atom on another or on a bond/);
      expect(store.getState().model).toEqual(ring);
    } finally {
      engine.onto = null;
    }
  });
});

describe("halichondrin B, laid out by the engine with atoms on each other", () => {
  const root = fileURLToPath(new URL("../../../../../", import.meta.url));
  const bench = JSON.parse(readFileSync(resolve(root, "scripts/layout/molecules.json"), "utf8")).molecules as { name: string; smiles?: string }[];
  const smiles = bench.find((m) => m.name === "Halichondrin B")!.smiles!;

  it("is put down from its SMILES, each atom on another ringed, and Clean-up of it changes nothing", async () => {
    const placed = await structureFromSmiles(smiles, MENO);
    expect("asCame" in placed).toBe(false);
    // (every one of its 32 stereocentres stated, as given)
    expect(stereoOf(placed).centres.size).toBe((smiles.match(/@/g) ?? []).length - (smiles.match(/@@/g) ?? []).length);
    const lying = lyingOnAnother(placed);
    console.info(`halichondrin B placed: ${lying.size} atoms lying on another, ringed ${ringed(placed, ON_ANOTHER).size}`);
    expect(ringed(placed, ON_ANOTHER)).toEqual(lying);
    expect(layoutNotesOf(placed)).toHaveLength(lying.size ? 1 : 0);
    const { store } = canvas(placed);
    await cleanUp(store);
    expect(same(apart(placed, store.getState().model))).toBe(true);
    // (placed, then the key: about 2.6 s and 2.4 s, measured on the Mac)
  }, measured(5_000));

  it("is drawn from its SMILES on its own, as the catalogue draws it, marked the same way", () => {
    const drawn = drawnFromSmiles(smiles);
    expect(ringed(drawn, ON_ANOTHER)).toEqual(lyingOnAnother(drawn));
    // (about 2.1 s, measured on the Mac)
  }, measured(2_100));
});

describe("a centre whose wedges say no configuration, in a drawing the chemist made", () => {
  it("is cleaned up with the rest - that centre left with no wedge and ringed, why with it - as one step to undo, with no note of a change", async () => {
    // a centre with a wedge and a hash in line, its other two bonds across; and a butane
    const cross = [atom(1, 0, 0), atom(2, 1.8, 0), atom(3, -1.8, 0), atom(4, 0, 1.8), atom(5, 0, -1.8, "N")];
    const crossBonds: Bond[] = [
      { id: 11, a: 1, b: 2, order: 1, stereo: "up" },
      { id: 12, a: 1, b: 3, order: 1, stereo: "down" },
      { id: 13, a: 1, b: 4, order: 1 },
      { id: 14, a: 1, b: 5, order: 1 },
    ];
    const butane = [0, 1, 2, 3].map((i) => atom(300 + i, 40 + i, i % 2 ? 0.6 : 0));
    const butaneBonds: Bond[] = [0, 1, 2].map((i) => ({ id: 400 + i, a: 300 + i, b: 301 + i, order: 1 }));
    const drawn = { atoms: [...cross, ...butane], bonds: [...crossBonds, ...butaneBonds] };
    const { store, doc } = canvas(drawn);
    await cleanUp(store);
    const after = store.getState().model;
    for (const id of [11, 12]) expect(after.bonds.find((b) => b.id === id)!.stereo ?? "none").toBe("none");
    expect(ringed(after, UNWEDGED)).toEqual(new Set([1]));
    expect(readMarks(after).atoms.get(1)).toMatch(/^Its wedges were taken off: they did not say its configuration \(its four bonds are not drawn as a tetrahedral centre's: draw two of them in the page side by side, a wedge and hashes on the far side\)\.$/);
    expect(layoutNoteLines(layoutNotesOf(after).find((n) => n.atoms.has(1))!)).toEqual(["1 atom's wedges taken off: they said no configuration (ringed)"]);
    // (both laid out at the style's bond)
    const [p, q] = [300, 301].map((id) => after.atoms.find((x) => x.id === id)!);
    expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeCloseTo(NOMINAL_BOND_LENGTH, 3);
    expect(store.getState().configurationNotes).toEqual([]);
    expect(doc.history().undoDepth).toBe(1);
    doc.undo();
    expect(store.getState().model).toEqual(drawn);
  });

  it("is cleaned up so at a metal of four, an N+ with an H, an amine's N and a phosphorane's P, each saying why", async () => {
    const wedged = (centre: Model["atoms"][number], around: Model["atoms"], at = [0]) => ({
      atoms: [centre, ...around],
      bonds: around.map((o, k) => ({ id: 10 + k, a: centre.id, b: o.id, order: 1 as const, ...(at.includes(k) ? { stereo: "up" as const } : {}) })),
    });
    // (the phosphorane with two of its five bonds wedged, not side by side: no form of a bipyramid or a square pyramid)
    const cases: [Model, RegExp][] = [
      [wedged(atom(1, 0, 0, "Pt"), [atom(2, 0, 1, "Cl"), atom(3, -1, -0.5, "N"), atom(4, 1, -0.5, "Br"), atom(5, 0, -1)]), /\(it is a metal, whose groups are not surely tetrahedral, so a wedge at it states none\)/],
      [wedged({ ...atom(1, 0, 0, "N"), charge: 1 }, [atom(2, 0, 1), atom(3, -1, -0.5), atom(4, 1, -0.5)]), /\(it is an N\+ with an H, which loses its configuration through the free amine \(Meno's rule\), so a wedge at it states none\)/],
      [wedged(atom(1, 0, 0, "N"), [atom(3, -1, -0.5), atom(2, 0, 1), atom(4, 1, -0.5)]), /\(it has three bonds and keeps no configuration of its own, so a wedge at it states none\)/],
      [wedged(atom(1, 0, 0, "P"), [2, 3, 4, 5, 6].map((id, k) => atom(id, Math.cos(k * 1.25), Math.sin(k * 1.25), "F")), [0, 2]), /\(it has 5 groups round it, more than the four of a tetrahedral centre\)/],
    ];
    for (const [m, why] of cases) {
      const { store } = canvas(m);
      await cleanUp(store);
      const after = store.getState().model;
      expect(after.bonds.every((b) => (b.stereo ?? "none") === "none"), m.atoms[0].el).toBe(true);
      expect(ringed(after, UNWEDGED)).toEqual(new Set([1]));
      expect(readMarks(after).atoms.get(1)).toMatch(why);
    }
  });

  it("loses its mark once the centre is changed - a wedge put at it - and has it again where the change is undone", async () => {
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
    const after = store.getState().model;
    expect(ringed(after, UNWEDGED)).toEqual(new Set([1]));
    const wedgedAgain = { ...after, bonds: after.bonds.map((b) => (b.id === 6 ? { ...b, stereo: "up" as const, narrow: 1 } : b)) };
    expect(ringed(wedgedAgain, UNWEDGED).size).toBe(0);
    expect(layoutNotesOf(wedgedAgain)).toEqual([]);
    expect(ringed(after, UNWEDGED)).toEqual(new Set([1]));
  });

  it("is still refused where a structure is placed: what nobody drew is not stripped of its wedges", async () => {
    const amine: Model = {
      atoms: [atom(1, 0, 0, "N"), atom(2, 0, 1), atom(3, -1, -0.5), atom(4, 1, -0.5)],
      bonds: [
        { id: 5, a: 1, b: 2, order: 1 },
        { id: 6, a: 1, b: 3, order: 1, stereo: "up" },
        { id: 7, a: 1, b: 4, order: 1 },
      ],
    };
    await expect(laidOut(amine, MENO)).rejects.toThrow(/wedges at N do not say its configuration/);
  });
});

describe("a drawing kept as it came, with a configuration given beside it", () => {
  // (the 1,2-diol C0 C1(O2) C3(O4) C5, both centres named by the plugin: its picture, drawn plain, shows neither)
  const DIOL = plainPicture("CC(O)C(O)C");
  const c1 = centreFrom(1, [{ at: 0, deg: 330 }, { at: 2, deg: 90 }, { at: 3, deg: 210 }]);
  const c3 = centreFrom(3, [{ at: 1, deg: 330 }, { at: 4, deg: 90 }, { at: 5, deg: 210 }]);
  const configuration: IsomerConfiguration = { centres: [c1, c3], doubles: [] };
  const given = { axes: [], cumulated: [], configuration };

  /** The plugin's drawing, kept as it came - the engine refusing it at placement - put down on a canvas as a placement puts one down. */
  async function keptAsItCame() {
    engine.refuse = true;
    let came: Model & { asCame?: string };
    try {
      came = await drawingOf(molblockOf(DIOL), MENO, given);
    } finally {
      engine.refuse = false;
    }
    expect(came.asCame).toBeDefined();
    const { store, doc } = canvas({ atoms: [], bonds: [] });
    const { asCame: _said, ...drawing } = came;
    store.getState().pasteModel(drawing);
    return { store, doc };
  }

  it("is cleaned up from what it was given: both centres drawn, the compound the plugin named", async () => {
    const { store } = await keptAsItCame();
    await cleanUp(store);
    const after = store.getState().model;
    expect(stereoOf(after).centres.size).toBe(2);
    expect(ringed(after, UNWEDGED).size).toBe(0);
    const named = await laidOut(DIOL, MENO, given, undefined, true);
    expect(identityOfDrawn(after).text).toBe(identityOfDrawn(named).text);
  });

  it("is read from its drawing alone once the chemist has changed it: an atom moved, nothing given is assumed", async () => {
    const { store } = await keptAsItCame();
    const m = store.getState().model;
    const o = m.atoms.find((a) => a.el === "O")!;
    store.getState().moveAtoms([{ id: o.id, x: o.x + 0.5, y: o.y + 0.5 }], "drag-1");
    await cleanUp(store);
    expect(stereoOf(store.getState().model).centres.size).toBe(0);
  });
});
