/**
 * A label that names a ligand bound to its metal by its ring, its chain or its C=C - Cp, Cp*, allyl, cod - is bound so by whatever reads it
 * (lib/chem/ligands `ligandByFace`): Clean up with each of its options, Expand abbreviation, a file, Copy as SMILES, 3D, the count of its
 * atoms. Known answers: the same complex drawn by hand with one bond to the middle of each ligand, and how many carbons are on the metal.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import type { Contraction } from "../../../../lib/chem/contract";
import { createWorkspaceDocument, expandAbbreviation } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { templateFormula } from "../utils/templates";
import { atomsHeld } from "./atomsHeld";
import { cleanUp, NOT_ITS_COMPOUND } from "./cleanUp";
import { smilesToCopy } from "./drawnSmiles";
import { identityOfStructure } from "./identityOf";
import { labelsReadOtherwise } from "./labelsSince";
import { CP, FaceOnHand as Hand, metallocene, typed } from "./testdata/faceOnHand";
import { docOf, filesOf } from "./testdata/labelPlaces";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));
// (the groups a Clean up writes, put wrong here to see what it does with another compound: none, unless a test sets it - `always`, where it is
//  asked to keep the labels as they stand too)
const wrong = vi.hoisted(() => ({ labels: null as Contraction[] | null, always: false }));
vi.mock("../../../../lib/chem/contract", async (own) => {
  const real = await own<typeof import("../../../../lib/chem/contract")>();
  return {
    ...real,
    labelTrials: (...asked: Parameters<typeof real.labelTrials>) => (wrong.labels && (wrong.always || asked[2] !== "kept") ? [wrong.labels][Symbol.iterator]() : real.labelTrials(...asked)),
  };
});
afterEach(() => Object.assign(wrong, { labels: null, always: false }));

const same = (m: Model) => identityOfStructure(m).text;
/** How many atoms each metal of `m` has bonds to, a bond to a middle by each atom it stands for. */
const onMetal = (m: Model, metal: string) => {
  const at = m.atoms.find((a) => a.el === metal)!.id;
  return m.bonds.reduce((n, b) => n + (b.a === at || b.b === at ? (b.endpoints?.length ?? 1) : 0), 0);
};
/** How many bonds the metal has in the SMILES copied: a ring's five, an allyl's three, two for each C=C. */
const inSmiles = (m: Model, metal: string) => {
  const { smiles, why, left } = smilesToCopy(m);
  expect([why, left, smiles.includes("."), smiles.includes("*")]).toEqual([undefined, [], false, false]);
  const [, closed] = new RegExp(`^\\[${metal}\\]((?:%\\d\\d|\\d)*)`).exec(smiles)!;
  return (closed.match(/%\d\d|\d/g) ?? []).length;
};
function page(model: Model) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(model);
  return { doc, store };
}
async function cleaned(model: Model, options: Partial<CleanUpOptions> = {}): Promise<Model> {
  const { store } = page(model);
  await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, ...options });
  return store.getState().model;
}

/** `m` with each of these labels expanded in turn. */
const allExpanded = (m: Model, labels: readonly string[]): Model => m.atoms.filter((a) => labels.includes(a.el)).reduce((d, a) => expandAbbreviation(d, a.id), docOf(m)).model;

const TRANSITION = ["Fe", "Ru", "Ti", "Zr", "Rh", "Ir", "Ni", "Pd", "Mn", "Mo", "W", "Cr", "Co"];
/** Each name, and how many of its atoms are on the metal. */
const NAMES: [string, number][] = [["Cp", 5], ["C5H5", 5], ["Cp*", 5], ["C5Me5", 5], ["allyl", 3], ["C3H5", 3], ["cod", 4]];
const ASKED: Partial<CleanUpOptions>[] = [{}, { labels: "drawnOut" }, { labels: "byName" }, { labels: "byNameAlkylsDrawn" }, { labels: "kept" }, { skeleton: "asItLies" }, { skeleton: "asItLies", labels: "drawnOut" }, { chairs: "flat" }, { perspective: "flat" }, { hydrogens: "none" }];

describe("a ligand named on a transition metal", () => {
  it.each(TRANSITION)("%s: stays on it by its whole ring, chain or C=C through Clean up, by one label and by two", async (metal) => {
    for (const [name, atoms] of NAMES)
      for (const labels of [[name], [name, name]]) {
        const m = typed(metal, labels);
        const was = same(m);
        const now = await cleaned(m);
        expect([same(now), now.atoms.map((a) => a.el)], `${labels} on ${metal}`).toEqual([was, [metal, ...labels]]);
        const out = allExpanded(m, labels);
        expect([same(out), onMetal(out, metal), out.atoms.some((a) => a.radical)], `${labels} on ${metal}, expanded`).toEqual([was, atoms * labels.length, false]);
        expect(inSmiles(out, metal)).toBe(inSmiles(m, metal));
      }
  }, measured(1_200));

  it.each(ASKED)("asked %j: the compound it was", async (options) => {
    for (const [metal, labels] of [["Fe", ["Cp", "Cp"]], ["Zr", ["Cp", "Cp", "Cl", "Cl"]], ["Pd", ["allyl", "Cl"]], ["Rh", ["cod", "Cp"]], ["Fe", ["Cp*", "CO", "CO", "I"]], ["Ti", ["Cp", "Cl", "Cl", "Cl"]], ["Mg", ["Cp", "Cp"]]] as [string, string[]][]) {
      const m = typed(metal, labels);
      const now = await cleaned(m, options);
      expect(same(now), `${labels} on ${metal}`).toBe(same(m));
      const middles = labels.flatMap((l) => (l === "cod" ? [2, 2] : l === "allyl" ? [3] : l.startsWith("Cp") ? [5] : []));
      if (options.labels === "drawnOut" && !options.skeleton) expect(now.bonds.flatMap((b) => (b.endpoints ? [b.endpoints.length] : [])).sort()).toEqual(middles.sort());
    }
  });

  it("is the complex drawn by hand with a bond to each ligand's middle: ferrocene, (allyl)palladium chloride", async () => {
    const allyl = new Hand();
    const m = allyl.at("Pd", 0, 0);
    allyl.bound(m, allyl.chain(m, [2, 1], 2), "middle").bond(m, allyl.at("Cl", 0, -1.5));
    for (const labels of ["auto", "drawnOut"] as const) {
      expect(same(await cleaned(typed("Fe", ["Cp", "Cp"]), { labels }))).toBe(same(metallocene("Fe", "middle", { orders: CP })));
      expect(same(await cleaned(typed("Pd", ["allyl", "Cl"]), { labels }))).toBe(same(allyl.model));
    }
  });

  it("among others on the page, cleaned up together and each alone, one step to undo", async () => {
    const [p, q] = [typed("Fe", ["Cp", "Cp"]), typed("Pd", ["allyl", "Cl"])];
    const apart: Model = { atoms: [...p.atoms, ...q.atoms.map((a) => ({ ...a, id: a.id + 50, x: a.x + 12 }))], bonds: [...p.bonds, ...q.bonds.map((b) => ({ ...b, id: b.id + 50, a: b.a + 50, b: b.b + 50 }))] };
    const { doc, store } = page(apart);
    const drawn = store.getState().model;
    await cleanUp(store, null, CLEAN_UP_DEFAULTS);
    expect(same(store.getState().model)).toBe(same(apart));
    doc.undo();
    expect(store.getState().model).toEqual(drawn);
    const iron = drawn.atoms.find((a) => a.el === "Fe")!.id;
    await cleanUp(store, [iron], { ...CLEAN_UP_DEFAULTS, labels: "drawnOut" });
    expect([same(store.getState().model), store.getState().model.atoms.some((a) => a.el === "allyl"), doc.history().undoDepth]).toEqual([same(apart), true, 2]);
  });

  it("on a metal written with its other ligands in one label, Mn(CO)3 or PdCl: as on the metal alone, in every reading", async () => {
    for (const [on, name, metal, atoms] of [["Mn(CO)3", "Cp", "Mn", 5], ["Mn(CO)3", "Cp*", "Mn", 5], ["PdCl", "allyl", "Pd", 3], ["RhCl", "cod", "Rh", 4]] as const) {
      const m = typed(on, [name]);
      expect(inSmiles(m, metal), `${name} on ${on}`).toBe(atoms - 1);
      const files = filesOf(m);
      for (const text of [files.V3000, files["what 3D is made from"]]) expect([...text.matchAll(/ENDPTS=\((\d)/g)].reduce((n, x) => n + Number(x[1]), 0)).toBe(atoms);
      for (const labels of ["auto", "drawnOut"] as const) expect(same(await cleaned(m, { labels }))).toBe(same(m));
      expect(allExpanded(m, [name]).atoms.some((a) => a.radical)).toBe(false);
    }
  });

  it("counts its atoms and its formula as drawn out: Cp2Fe C10H10Fe, (cod)Fe C8H12Fe", () => {
    for (const [labels, C, H, formula] of [[["Cp", "Cp"], 10, 10, "C10H10Fe"], [["cod"], 8, 12, "C8H12Fe"], [["Cp*", "Cp*"], 20, 30, "C20H30Fe"]] as const) {
      const m = typed("Fe", labels);
      expect([Object.fromEntries(atomsHeld(m)), templateFormula(m)]).toEqual([{ Fe: 1, C, H }, formula]);
    }
  });

  it("is not marked to be checked in an earlier version's page: its files had it by its ring too", () => {
    for (const [metal, name] of [["Fe", "Cp"], ["Pd", "allyl"], ["Ti", "C5H5"], ["Li", "Cp"]]) {
      const m = typed(metal, [name]);
      expect(labelsReadOtherwise(m)(m.atoms[1])).toBe(false);
    }
  });
});

describe("the same names where they do not say they are bound so", () => {
  it.each([["Be", "Cp"], ["Al", "Cp"], ["Sn", "Cp"], ["Pb", "Cp"], ["Tl", "Cp"], ["In", "Cp"], ["Si", "Cp"], ["C", "Cp"], ["Mg", "allyl"], ["Sn", "allyl"], ["Si", "allyl"], ["C", "allyl"], ["Si", "Cp*"], ["C", "Cp*"]])("%s: %s stays the group, by one carbon", async (el, name) => {
    const m = typed(el, [name]);
    for (const labels of ["auto", "drawnOut", "byName"] as const) {
      const now = await cleaned(m, { labels });
      expect([same(now), now.bonds.some((b) => b.endpoints)]).toEqual([same(m), false]);
    }
    expect(onMetal(allExpanded(m, [name]), el)).toBe(1);
  });

  it("on magnesium and the alkali metals Cp is bound by its ring, and stays so", async () => {
    for (const metal of ["Mg", "Ca", "Li", "Na", "K"]) for (const labels of ["auto", "drawnOut"] as const) expect(inSmiles(await cleaned(typed(metal, ["Cp"]), { labels }), metal)).toBe(4);
  });
});

describe("a Clean up that would make another compound of a structure with a metal", () => {
  // (an allyl on iron by one carbon; its three atoms written as allyl are as many and as charged, and would be bound by all three)
  const byOne = (): Model => {
    const h = new Hand();
    const m = h.at("Fe", 0, 0);
    const [a, b, c] = [h.at("C", 1.5, 0), h.at("C", 2.2, 1.3), h.at("C", 3.7, 1.3)];
    return h.bond(m, a).bond(a, b).bond(b, c, 2).bond(m, h.at("I", -1.5, 0)).model;
  };

  it("is not put on the page: with no label that would change it, or not at all, the structure as it was drawn, nothing to undo, and said why", async () => {
    const m = byOne();
    expect(smilesToCopy(m).smiles).toBe("[Fe](CC=C)I");
    wrong.labels = [{ atoms: [1, 2, 3], at: 1, label: "allyl" }];
    const now = await cleaned(m);
    expect([same(now), now.atoms.map((a) => a.el)]).toEqual([same(m), ["Fe", "C", "C", "C", "I"]]);
    wrong.always = true;
    const { doc, store } = page(m);
    const [drawn, depth] = [store.getState().model, doc.history().undoDepth];
    expect(await cleanUp(store, null, CLEAN_UP_DEFAULTS).then(() => "", (e: Error) => e.message)).toBe(`Clean-up left C3H5FeI as drawn: ${NOT_ITS_COMPOUND}.`);
    expect([store.getState().model, doc.history().undoDepth]).toEqual([drawn, depth]);
  });

  it("holds a label Meno has no group for as itself: L, X and Cp' stay, and the structure is laid out", async () => {
    for (const labels of [["L", "Cl", "Ar"], ["R", "X"], ["Cp'", "Cp'"]]) expect((await cleaned(typed("Pd", labels))).atoms.map((a) => a.el)).toEqual(["Pd", ...labels]);
  });
});
