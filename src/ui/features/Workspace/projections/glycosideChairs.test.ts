import { describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { knownChair } from "../../../../lib/chem/perception/chairChoice";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { chairFaults, GROUP_TURN } from "../../../../lib/layout/chairTurns";
import { layout2D, measureLaidOut, type Layout2D, type LayoutInput } from "../../../../lib/layout/engine";
import { perceive } from "../../../../lib/layout/perceive";
import { notAsGiven } from "../../../../lib/layout/readBack";
import { onAglycone } from "../../../../lib/layout/sugarChairs";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { kin } from "../../../../lib/layout/testdata/kin";
import { asSeen, shuffled } from "../../../../lib/layout/testdata/shuffled";
import { cleanUp } from "../chem/cleanUp";
import { sameStereo } from "../chem/engineLayout";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { chairDrawing, chairOf, chairsIn, chairSide, placeHeld } from "./chair";

// A glycoside's sugars laid out as chairs on its aglycone (lib/layout/sugarChairs `onAglycone`), the aglycone drawn as it is drawn with
// its sugars flat; and the glycosides that stay flat, each for its reason. Each structure written here as its SMILES.

/** beta-D-glucopyranose with the group `r` on its O1: C1 is atom 4, O1 atom 5. */
const glucoside = (r: string) => `OC[C@H]1O[C@@H](O${r})[C@H](O)[C@@H](O)[C@@H]1O`;

const CHAIRS = {
  "phenyl beta-D-glucopyranoside": glucoside("c2ccccc2"),
  "4-nitrophenyl beta-D-galactopyranoside": "OC[C@H]1O[C@@H](Oc2ccc(cc2)[N+](=O)[O-])[C@H](O)[C@@H](O)[C@H]1O",
  // (benzylic and homobenzylic aglycones)
  "benzyl beta-D-glucopyranoside": glucoside("Cc2ccccc2"),
  "2-phenylethyl beta-D-glucopyranoside": glucoside("CCc2ccccc2"),
  // (cholest-5-en-3beta-yl beta-D-glucopyranoside: the glucose written from its C1)
  "cholesteryl beta-D-glucopyranoside": "C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O[C@@H]5O[C@H](CO)[C@@H](O)[C@H](O)[C@H]5O)C)C",
  // (phenyl 4-O-beta-D-galactopyranosyl-beta-D-glucopyranoside: a disaccharide chain on an aglycone, the galactose turned over)
  "phenyl beta-lactoside": "OC[C@H]1O[C@@H](Oc2ccccc2)[C@H](O)[C@@H](O)[C@@H]1O[C@@H]5O[C@H](CO)[C@H](O)[C@H](O)[C@H]5O",
  // (three digitoxoses on a steroid: a chain of beta(1->4) links)
  digitoxin: kin("digitoxin").smiles,
} as const;

const FLAT = {
  // (the aglycone's O upright at C1 beside the equatorial C2 OH: the two labels meet, and neither bond may leave its place that far)
  "cyclohexyl alpha-D-glucopyranoside": "OC[C@H]1O[C@H](OC2CCCCC2)[C@H](O)[C@@H](O)[C@@H]1O",
  // (quercetin 3-O-beta-D-glucopyranoside: the chair's C2 hydroxyl meets the 4-oxo O in every way it can be set on the 3-O)
  "quercetin 3-O-beta-D-glucopyranoside": glucoside("c2c(-c3ccc(O)c(O)c3)oc3cc(O)cc(O)c3c2=O"),
  // (1,2,3,4-tetrahydronaphthalen-1-yl 3-amino-2,3,6-trideoxy-alpha-L-lyxo-hexopyranoside: its chair, as a free methyl glycoside's,
  //  keeps a label on a label - drawn flat free as well)
  "an alpha-L-daunosaminide of a ring alcohol": "C[C@H]1[C@H]([C@H](C[C@@H](O1)O[C@H]2CCCc3ccccc32)N)O",
  // (the cladinose's chair keeps a label on a label: one kind per structure, the desosamine flat with it)
  erythromycin:
    "CC[C@@H]1[C@@]([C@@H]([C@H](C(=O)[C@@H](C[C@@]([C@@H]([C@H]([C@@H]([C@H](C(=O)O1)C)O[C@H]2C[C@@]([C@H]([C@@H](O2)C)O)(C)OC)C)O[C@H]3[C@@H]([C@H](C[C@H](O3)C)N(C)C)O)(C)O)C)C)O)(C)O",
  // (a C-glycoside whose aryl carbon points the bond where neither way round of the chair has its angles)
  vitexin: kin("vitexin").smiles,
  // (a sugar on a cyclitol - a saturated six-ring of carbons, three carrying an O: chairs beside it drawn flat would be two kinds)
  "a glucoside of cyclohexane-1,2,3-triol": glucoside("C2C(O)C(O)CCC2"),
  // (a furanose: never a chair)
  "phenyl beta-D-ribofuranoside": "OC[C@H]1O[C@@H](Oc2ccccc2)[C@H](O)[C@@H]1O",
} as const;

const pageAtoms = (g: LayoutInput, out: Layout2D): Atom[] =>
  g.atoms.map((a, i) => ({ id: i, el: a.el, x: out.x[i], y: out.y[i], ...(out.depth[i] != null ? { z: out.depth[i]! } : {}) }) as Atom);

/** The atoms of each chain, C1's side of its bond to the aglycone's atom. */
function chainAtoms(g: LayoutInput): Set<number> {
  const f = factsOf(g);
  const side = new Set<number>();
  for (const chain of f.sugars.chains) {
    const c1 = f.sugars.units[chain.reducing].c1;
    const x = chain.aglycone[0];
    side.add(c1);
    for (const todo = [c1]; todo.length; ) {
      for (const b of f.around[todo.pop()!]) {
        if (b === x || side.has(b)) continue;
        side.add(b);
        todo.push(b);
      }
    }
  }
  return side;
}

/** Each unit's chair as the tools read it: found, Meno's own chair of the unit (its side the core's), each group on its place. */
function readAsChairs(g: LayoutInput, out: Layout2D): Map<number, number[]> {
  const f = factsOf(g);
  const atoms = pageAtoms(g, out);
  // (a link's atom and the aglycone's atom: their bonds from a chair never turned)
  const never = new Set([...f.sugars.chains.flatMap((c) => [...c.aglycone, ...c.links.map((l) => l.via)])]);
  const turned = new Map<number, number[]>();
  for (const u of f.sugars.units) {
    const found = chairOf({ atoms }, u.atoms);
    expect(found).not.toBeNull();
    const d = chairDrawing({ at: found!.at, form: found!.form, flip: found!.flip, firstId: 1, firstBondId: 1, length: found!.scale });
    expect(chairSide(d, u.atoms.map((a) => found!.index.get(a)!))).toBe(knownChair(g, u)!.way.side);
    for (const r of u.atoms) {
      for (const x of f.around[r].filter((b) => !u.atoms.includes(b))) {
        const k = found!.index.get(r)!;
        const place = placeHeld(d, k, atoms[r], atoms[x]);
        expect(place, `group ${x} on ${r}`).toBeDefined();
        const w = Math.atan2(place!.place.y - d.atoms[k].y, place!.place.x - d.atoms[k].x);
        const v = Math.atan2(out.y[x] - out.y[r], out.x[x] - out.x[r]);
        const off = (Math.abs(Math.atan2(Math.sin(v - w), Math.cos(v - w))) * 180) / Math.PI;
        expect(off).toBeLessThanOrEqual(never.has(x) ? 1e-6 : GROUP_TURN + 1e-6);
        // (no bond from a chair shorter than a bond)
        expect(Math.hypot(out.x[x] - out.x[r], out.y[x] - out.y[r])).toBeGreaterThan(1 - 1e-9);
        if (off > 1e-6) turned.set(f.sugars.unitAt.get(r)!, [...(turned.get(f.sugars.unitAt.get(r)!) ?? []), u.atoms.indexOf(r)]);
      }
    }
  }
  return turned;
}

/** The groups turned clear of a label in each structure, by unit and ring atom's place in the ring (C1 first, the ring O last). */
const TURNED: Record<keyof typeof CHAIRS, number[][]> = {
  "phenyl beta-D-glucopyranoside": [[2, 3]],
  "4-nitrophenyl beta-D-galactopyranoside": [[3, 4]],
  "benzyl beta-D-glucopyranoside": [[2, 3]],
  "2-phenylethyl beta-D-glucopyranoside": [[2, 3]],
  "cholesteryl beta-D-glucopyranoside": [[2, 3]],
  // (the glucose's C3 hydroxyl beside the link's O, alone)
  "phenyl beta-lactoside": [[2], [3, 4]],
  digitoxin: [[], [], []],
};

describe("a glycoside whose sugars' chairs are known, laid out", { timeout: 120_000 }, () => {
  it.each(Object.entries(CHAIRS))("%s: each unit Meno's chair, as the tools read it, the bonds to links and the aglycone exactly on their places, a group turned only where its label meets; the compound as given", (name, smiles) => {
    const g = fromSmiles(smiles);
    const out = layout2D(g);
    const turned = readAsChairs(g, out);
    const units = factsOf(g).sugars.units;
    expect(units.map((_, k) => [...new Set(turned.get(k) ?? [])].sort())).toEqual(TURNED[name as keyof typeof CHAIRS]);
    expect(notAsGiven(g, out)).toEqual([]);
  });

  it.each(Object.entries(CHAIRS))("%s: nothing lies on anything - no atom, label or bond overlapping, no label on a chair's label or bond", (_, smiles) => {
    const g = fromSmiles(smiles);
    const out = layout2D(g);
    const m = measureLaidOut(g, out);
    expect(m.overlaps + m.crossings + m.clashes).toBe(0);
    const f = factsOf(g);
    const units = f.sugars.units.map((u) => u.atoms);
    expect(chairFaults({ x: out.x, y: out.y, el: g.atoms.map((a) => a.el), hs: g.atoms.map((a) => a.hs ?? 0), neighbours: f.around, L: 1, units })).toEqual([]);
  });

  it.each(Object.entries(CHAIRS))("%s: the aglycone drawn as with the sugars flat, in the plane, but for its atom bound to C1", (_, smiles) => {
    const g = fromSmiles(smiles);
    const out = layout2D(g);
    const flat = layout2D({ ...g, sugarsFlat: true });
    const chain = chainAtoms(g);
    const f = factsOf(g);
    g.atoms.forEach((_, a) => {
      if (chain.has(a)) return;
      expect(out.depth[a]).toBeNull();
      // (the aglycone's atom, turned about the one other atom it is bound to: one bond from it still)
      const chainOn = f.sugars.chains.find((c) => c.aglycone[0] === a);
      if (chainOn) {
        const ys = f.around[a].filter((b) => b !== f.sugars.units[chainOn.reducing].c1);
        if (ys.length === 1) {
          expect(Math.hypot(out.x[a] - out.x[ys[0]], out.y[a] - out.y[ys[0]])).toBeCloseTo(Math.hypot(flat.x[a] - flat.x[ys[0]], flat.y[a] - flat.y[ys[0]]), 9);
          return;
        }
      }
      expect(out.x[a]).toBeCloseTo(flat.x[a], 9);
      expect(out.y[a]).toBeCloseTo(flat.y[a], 9);
      expect(out.depth[a]).toBeNull();
    });
  });

  it("phenyl beta-D-glucopyranoside and the 4-nitrophenyl galactoside: the aryl on the equatorial O1, C1 at the right-hand end", () => {
    for (const smiles of [CHAIRS["phenyl beta-D-glucopyranoside"], CHAIRS["4-nitrophenyl beta-D-galactopyranoside"]]) {
      const g = fromSmiles(smiles);
      const out = layout2D(g);
      const u = factsOf(g).sugars.units[0];
      expect(knownChair(g, u)!.way.places.get(u.c1)!.eq).toBe(5);
      expect(out.x[u.c1]).toBeCloseTo(Math.max(...u.atoms.map((a) => out.x[a])), 9);
      // (the aryl to the right of the sugar, as the O1 leads)
      expect(out.x[6]).toBeGreaterThan(out.x[5]);
    }
  });

  /** The direction, in degrees, from atom `a` to atom `b` of a drawing. */
  const deg = (out: Layout2D, a: number, b: number) => (Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]) * 180) / Math.PI;
  /** The angle, in degrees, at atom `at` between its bonds to `a` and `b`. */
  const angleAt = (out: Layout2D, at: number, a: number, b: number) => {
    const d = Math.abs(deg(out, at, a) - deg(out, at, b));
    return d > 180 ? 360 - d : d;
  };

  it("phenyl beta-D-glucopyranoside: C1-O on its equatorial place, 15 degrees above the level; the O where the flat drawing has it", () => {
    const g = fromSmiles(CHAIRS["phenyl beta-D-glucopyranoside"]);
    const out = layout2D(g);
    const flat = layout2D({ ...g, sugarsFlat: true });
    expect(deg(out, 4, 5)).toBeCloseTo(15, 6);
    expect(out.x[5]).toBeCloseTo(flat.x[5], 9);
    expect(out.y[5]).toBeCloseTo(flat.y[5], 9);
  });

  it("cholesteryl glucoside: the glycosidic O turned 15 degrees about C3, from 210 to 225 degrees; 150 degrees at the O; C1-O on its place", () => {
    const g = fromSmiles(CHAIRS["cholesteryl beta-D-glucopyranoside"]);
    const out = layout2D(g);
    const flat = layout2D({ ...g, sugarsFlat: true });
    const f = factsOf(g);
    const u = f.sugars.units[0];
    const o = f.sugars.chains[0].aglycone[0];
    const c3 = f.around[o].find((b) => b !== u.c1)!;
    expect(deg(flat, c3, o)).toBeCloseTo(-150, 6);
    expect(deg(out, c3, o)).toBeCloseTo(-135, 6);
    expect(angleAt(out, o, c3, u.c1)).toBeCloseTo(150, 6);
    expect(deg(out, u.c1, o)).toBeCloseTo(15, 6);
  });

  it("digitoxin: its three digitoxoses alternate, the middle one turned over; 150 degrees at each link's O", () => {
    const g = fromSmiles(CHAIRS.digitoxin);
    const out = layout2D(g);
    const s = factsOf(g).sugars;
    const [chain] = s.chains;
    const over = (k: number) => out.depth[s.units[k].o]! > out.depth[s.units[k].atoms[1]]!;
    // (the units from the reducing end outward)
    const order = [chain.reducing];
    while (order.length < 3) order.push(chain.links.find((l) => l.to === order[order.length - 1])!.from);
    expect(order.map(over)).toEqual([false, true, false]);
    for (const l of chain.links) expect(angleAt(out, l.via, s.units[l.from].c1, l.at)).toBeCloseTo(150, 6);
  });

  it("cholesteryl glucoside: the chair at the 3-O, clear of the steroid's rings, to the left of C3", () => {
    const g = fromSmiles(CHAIRS["cholesteryl beta-D-glucopyranoside"]);
    const out = layout2D(g);
    const u = factsOf(g).sugars.units[0];
    const c3 = factsOf(g).around[factsOf(g).sugars.chains[0].aglycone[0]].find((b) => b !== u.c1)!;
    expect(Math.max(...u.atoms.map((a) => out.x[a]))).toBeLessThan(out.x[c3]);
  });

  it.each(["phenyl beta-D-glucopyranoside", "benzyl beta-D-glucopyranoside", "cholesteryl beta-D-glucopyranoside"] as const)("%s: the same drawing in four other orders", (name) => {
    const g = fromSmiles(CHAIRS[name]);
    const seen = asSeen(g, layout2D(g));
    for (let k = 1; k <= 4; k++) {
      const other = shuffled(g, k * 7919);
      expect(asSeen(other, layout2D(other)), `order ${k}`).toBe(seen);
    }
  });

  it("an aglycone whose bond leaves the glycosidic O the other way: no chair can be set on it, the chair held level as it is drawn free", () => {
    // (phenyl beta-D-glucopyranoside's flat drawing mirrored left to right, its wedges turned over with it: the same compound, the O1's
    //  bond to the ring now leading left, where the chair's C1 at its right-hand end would have to stand)
    const g = fromSmiles(CHAIRS["phenyl beta-D-glucopyranoside"]);
    const flat = layout2D({ ...g, sugarsFlat: true });
    const mirrored: Layout2D = {
      ...flat,
      x: flat.x.map((v) => -v),
      wedges: flat.wedges.map((w) => ({ ...w, stereo: w.stereo === "up" ? "down" : "up" })),
      hydrogens: flat.hydrogens.map((h) => ({ ...h, at: { x: -h.at.x, y: h.at.y } })),
    };
    expect(notAsGiven(g, mirrored)).toEqual([]);
    expect(onAglycone(perceive(g), mirrored, layout2D)).toEqual([]);
    expect(onAglycone(perceive(g), flat, layout2D).length).toBeGreaterThan(0);
  });
});

describe("a glycoside drawn flat", { timeout: 120_000 }, () => {
  it.each(Object.entries(FLAT))("%s: as with the sugars flat", (_, smiles) => {
    const g = fromSmiles(smiles);
    expect(layout2D(g)).toEqual(layout2D({ ...g, sugarsFlat: true }));
  });
});

describe("Clean-up of a glycoside drawn flat", { timeout: 120_000 }, () => {
  /** phenyl beta-D-glucopyranoside drawn flat with wedges, on a page: atom k of the SMILES has id k + 1. */
  function page() {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    store.getState().pasteModel(drawnFromSmiles(CHAIRS["phenyl beta-D-glucopyranoside"]));
    return { doc, store };
  }

  it("with nothing selected: the sugar drawn as Meno's chair on the phenyl O, the compound the same", async () => {
    const { doc, store } = page();
    const was = doc.getState().model;
    expect(chairsIn(was, new Set(was.atoms.map((a) => a.id)))).toHaveLength(0);
    await cleanUp(store);
    const now = doc.getState().model;
    expect(chairsIn(now, new Set(now.atoms.map((a) => a.id)))).toHaveLength(1);
    expect(sameStereo(was, now)).toBe(true);
  });

  it("with the sugar's ring selected: that part cleaned flat, as before", async () => {
    const { doc, store } = page();
    const was = doc.getState().model;
    // (the ring: C5, O5, C1, C2, C3, C4 - atoms 2, 3, 4, 12, 14, 16 of the SMILES)
    const ring = [2, 3, 4, 12, 14, 16].map((k) => k + 1);
    const bonds = was.bonds.filter((b) => ring.includes(b.a) && ring.includes(b.b)).map((b) => b.id);
    await cleanUp(store, ring, CLEAN_UP_DEFAULTS, { part: { atoms: ring, bonds } });
    const now = doc.getState().model;
    expect(now.atoms.filter((a) => a.z != null)).toEqual([]);
    expect(sameStereo(was, now)).toBe(true);
  });
});
