// The labels round a metal, put down and cleaned up: none on another, none under another ligand's bond, in each of Meno's styles - read the
// other way first, and the ligand turned about its metal only where that does not do it. What a complex is stays as it was.
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { MENO, STYLE_PRESETS, type DrawingStyle } from "../../../../lib/chem/style";
import { labelsLandingIn } from "../../../../lib/layout/labelsRead";
import { isMetal } from "../../../../lib/layout/perceive";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { cleanUp, complexPlaced, partFormula } from "./cleanUp";
import { readAs } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { nextFree } from "./engineLayout";
import { structureFromSmiles, withoutStereoOpen } from "./fromSmiles";
import { labelsDrawnOut } from "./identityOf";
import { labelsClearAtMetals } from "./labelsAtMetals";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const cleaned = async (m: Model, options: Partial<CleanUpOptions> = {}): Promise<Model> => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: { atoms: m.atoms, bonds: m.bonds }, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const ids = m.atoms.map((a) => a.id);
  store.getState().setSel({ atoms: new Set(ids), bonds: new Set() });
  await cleanUp(store, ids, { ...CLEAN_UP_DEFAULTS, ...options }, { part: store.getState().sel });
  return store.getState().model;
};

/** Each label at a metal of `m` that lies on another label, or on a line not its own, as `style` draws it: `O~N`, `N/Pd-O`. */
const lying = (m: Model, style: DrawingStyle): string[] => {
  const metals = new Set(m.atoms.filter((a) => isMetal(readAs(a))).map((a) => a.id));
  const round = new Set([...metals, ...m.bonds.flatMap((b) => (metals.has(b.a) ? [b.b] : metals.has(b.b) ? [b.a] : []))]);
  const drawn = [m.atoms.map((a) => layoutAtomOf(a)), layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i])))] as const;
  return [...labelsLandingIn(...drawn, editorLayoutOptions(style, { minLinePx: 0, ownCuts: false }))]
    .filter((k) => k.split("/")[0].split("~").some((i) => round.has(m.atoms[Number(i)].id)))
    .map((k) => k.replace(/\d+/g, (i) => m.atoms[Number(i)].el));
};
const inEveryStyle = (m: Model) => STYLE_PRESETS.map((p) => [p.id, lying(m, p.style)]);
const NOWHERE = STYLE_PRESETS.map((p) => [p.id, []]);

const DPPF = "(<-[P]([C-]12[CH]3=[CH]4[CH]5=[CH]1[Fe+2]23451234[C-]56[CH]1=[CH]2[CH]3=[CH]64)(C1=CC=CC=C1)C1=CC=CC=C1)(<-[P]5(C1=CC=CC=C1)C1=CC=CC=C1)";
/** dppf's own precatalysts: both its P on the palladium, the chloride or the mesylate beside the cation. */
const DPPF_PD: Record<string, string> = {
  G2: `[Pd+]%11${DPPF}c%12ccccc%12-c%13ccccc%13[NH2]->%11.[Cl-]`,
  G3: `[Pd+]%11${DPPF}c%12ccccc%12-c%13ccccc%13[NH2]->%11.CS(=O)(=O)[O-]`,
  G4: `[Pd+]%11${DPPF}c%12ccccc%12-c%13ccccc%13[NH]->%11C.CS(=O)(=O)[O-]`,
};
/** `name` put down: by its name, as the dictionary has it with nothing kept; dppf's, by SMILES. */
const put = async (name: string): Promise<Model> =>
  name.startsWith("dppf") ? withoutStereoOpen(await structureFromSmiles(DPPF_PD[name.slice(-2)], MENO)) : complexPlaced(namedDrawn(name), MENO);
const label = (m: Model, of: RegExp): Atom => m.atoms.find((a) => of.test(a.el))!;

describe("the labels round a metal", () => {
  it.each(["PPh3", "XPhos", "SPhos", "dppf"].flatMap((l) => ["G2", "G3", "G4"].map((g) => `${l} Pd ${g}`)))("lie on nothing as it is put down and cleaned up, in every style: %s", async (name) => {
    const down = await put(name);
    expect(inEveryStyle(down)).toEqual(NOWHERE);
    // (dppf's four phenyls drawn out have no room beside the biaryl: Clean-up says so and leaves it as it was)
    for (const options of name.startsWith("dppf") ? [{}] : [{}, { labels: "drawnOut" } as const]) {
      const m = await cleaned(down, options);
      expect([options, inEveryStyle(m)]).toEqual([options, NOWHERE]);
      // (the same compound, and nothing more moved by a second Clean-up)
      expect(partFormula(labelsDrawnOut(m))).toBe(partFormula(labelsDrawnOut(down)));
      expect(smilesToCopy(labelsDrawnOut(m)).smiles).toBe(smilesToCopy(labelsDrawnOut(down)).smiles);
      expect(await cleaned(m, options)).toEqual(m);
    }
  }, 60_000);

  // (the mesylate is moved a little way round, away from the NH2, and read from its O: OMs, not MsO)
  it("are those a chemist writes: PPh3 Pd G3's mesylate is OMs beside the NH2", async () => {
    const m = await cleaned(await put("PPh3 Pd G3"));
    const [o, n, pd] = [label(m, /^OMs$/), label(m, /^N$/), label(m, /^Pd$/)];
    expect(o.x).toBeGreaterThan(n.x + L);
    expect(o.y).toBeLessThan(pd.y - L);
    expect(m.atoms.filter((a) => a.reads).map((a) => a.el)).toEqual([]);
  });

  // (the furyls drawn out leave the mesylate and the NH2 other room than their names did)
  it("are clear with the ligands' groups drawn out too, where the names left them clear: TFP Pd G3", async () => {
    expect(inEveryStyle(await cleaned(await put("TFP Pd G3"), { labels: "drawnOut" }))).toEqual(NOWHERE);
  });

  // (PCy3 Pd G3's NH2 has its H over the N, off the ring beside it, and no atom is moved: the label first)
  it("are read the other way where that does it, and nothing is moved", async () => {
    const drawn = namedDrawn("PCy3 Pd G3");
    const m = await complexPlaced(drawn, MENO);
    expect(inEveryStyle(drawn)).not.toEqual(NOWHERE);
    expect(inEveryStyle(m)).toEqual(NOWHERE);
    expect(m.atoms.map(({ reads: _reads, ...a }) => a)).toEqual(drawn.atoms);
    expect(m.atoms.filter((a) => a.reads).map((a) => [a.el, a.reads])).toEqual([["N", "above"]]);
  });
});

// --- drawn by hand, each rule alone ---

const atom = (id: number, el: string, x: number, y: number, more: Partial<Atom> = {}): Atom => ({ id, x: x * L, y: y * L, r: 0.9, el, ...more });
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, stereo: "none", ...more });
const deg = (d: number, by = 1): [number, number] => [by * Math.cos((d * Math.PI) / 180), by * Math.sin((d * Math.PI) / 180)];
/** A palladium with an ethylenediamine's two N up on the left, and `ends` round it, each a label at an angle. */
const chelate = (ends: readonly (readonly [string, number])[], more: Partial<Atom> = {}): Model => {
  const [n1, n2] = [deg(95), deg(175)];
  const [c1, c2] = [deg(115, 1.9), deg(155, 1.9)];
  return {
    atoms: [atom(1, "Pd", 0, 0, more), atom(2, "N", ...n1), atom(3, "N", ...n2), atom(4, "C", ...c1), atom(5, "C", ...c2), ...ends.map(([el, d], i) => atom(10 + i, el, ...deg(d)))],
    bonds: [bond(21, 1, 2), bond(22, 1, 3), bond(23, 2, 4), bond(24, 4, 5), bond(25, 5, 3), ...ends.map((_, i) => bond(30 + i, 1, 10 + i))],
  };
};

describe("a ligand set where there is room", () => {
  // (45 degrees apart, the 3 of PMe3 lies on the M of OMs, and MsO would lie on the N's H)
  const crowded = chelate([["PMe3", -30], ["OMs", -75]]);
  it("turns the smallest way about its metal, at the length its bond had", () => {
    expect(lying(crowded, MENO)).not.toEqual([]);
    const m = labelsClearAtMetals(crowded, MENO);
    expect(inEveryStyle(m)).toEqual(NOWHERE);
    const moved = m.atoms.filter((a, i) => a.x !== crowded.atoms[i].x || a.y !== crowded.atoms[i].y);
    expect(moved.length).toBe(1);
    expect(Math.hypot(moved[0].x, moved[0].y)).toBeCloseTo(L, 9);
  });
  it("not where nothing may move, nor at a metal drawn in space or with a wedge on it", () => {
    expect(labelsClearAtMetals(crowded, MENO, true).atoms.map((a) => [a.x, a.y])).toEqual(crowded.atoms.map((a) => [a.x, a.y]));
    const inSpace = { ...crowded, atoms: crowded.atoms.map((a) => ({ ...a, z: 0 })) };
    expect(labelsClearAtMetals(inSpace, MENO)).toBe(inSpace);
    const metalInSpace = { ...crowded, atoms: crowded.atoms.map((a) => (a.el === "Pd" ? { ...a, z: 0 } : a)) };
    expect(labelsClearAtMetals(metalInSpace, MENO).atoms.map((a) => [a.x, a.y])).toEqual(crowded.atoms.map((a) => [a.x, a.y]));
    const wedged = { ...crowded, bonds: crowded.bonds.map((b) => (b.id === 31 ? { ...b, stereo: "up" as const, narrow: 1 } : b)) };
    expect(labelsClearAtMetals(wedged, MENO).atoms.map((a) => [a.x, a.y])).toEqual(crowded.atoms.map((a) => [a.x, a.y]));
  });
  it("not where the chemist set the label's side", () => {
    // (MsO on the H of the N beside it: that H goes over its N, but where it was set under it)
    const under = chelate([["PMe3", -45], ["OMs", -90]]);
    const reads = (m: Model) => labelsClearAtMetals(m, MENO).atoms.find((a) => a.id === 3)!.reads;
    expect(reads(under)).toBe("above");
    expect(reads({ ...under, atoms: under.atoms.map((a) => (a.id === 3 ? { ...a, labelSide: "below" as const } : a)) })).toBeUndefined();
  });
  it("not so far that its donor stands by another's: with a carbon 45 degrees off on either side, neither is moved", () => {
    // (the two carbons one ligand's, its chain round behind the metal)
    const chain = [50, 100, 150, 200].map((d, i) => atom(4 + i, "C", ...deg(d, 1.9)));
    const between: Model = {
      atoms: [atom(1, "Pd", 0, 0), atom(2, "C", ...deg(15)), atom(3, "C", ...deg(-120)), ...chain, atom(10, "PMe3", ...deg(-30)), atom(11, "OMs", ...deg(-75))],
      bonds: [bond(21, 1, 2), bond(22, 1, 3), bond(23, 2, 4), bond(24, 4, 5), bond(25, 5, 6), bond(26, 6, 7), bond(27, 7, 3), bond(30, 1, 10), bond(31, 1, 11)],
    };
    expect(lying(between, MENO)).not.toEqual([]);
    expect(labelsClearAtMetals(between, MENO).atoms.map((a) => [a.x, a.y])).toEqual(between.atoms.map((a) => [a.x, a.y]));
  });
  it("nor a part of a ligand held by a ring's face elsewhere too, as dppf's is by its iron", () => {
    // (a phosphorus on a carbon each way round; that carbon and another a ring's bound face-on, by the star at its middle)
    const held = (face: boolean): Model => {
      const m = chelate([["PMe2", -30], ["PMe2", -75]]);
      const [c1, c2, s1, s2] = [deg(-30, 2), deg(-75, 2), deg(-30, 3), deg(-75, 3)];
      const more = face ? [bond(52, 60, 70, { endpoints: [50] }), bond(53, 61, 71, { endpoints: [51] })] : [];
      return {
        atoms: [...m.atoms, atom(50, "C", ...c1), atom(51, "C", ...c2), ...(face ? [atom(60, "*", ...s1), atom(61, "*", ...s2), atom(70, "Fe", ...deg(-30, 4)), atom(71, "Fe", ...deg(-75, 4))] : [])],
        bonds: [...m.bonds, bond(50, 10, 50), bond(51, 11, 51), ...more],
      };
    };
    const places = (m: Model) => m.atoms.map((a) => [a.x, a.y]);
    expect(places(labelsClearAtMetals(held(false), MENO))).not.toEqual(places(held(false)));
    expect(places(labelsClearAtMetals(held(true), MENO))).toEqual(places(held(true)));
  });
  it("and four ligands each on its own stay the cross they were drawn as", () => {
    const cross: Model = { atoms: [atom(1, "Pd", 0, 0), ...["OMs", "PMe3", "OMs", "PMe3"].map((el, i) => atom(10 + i, el, ...deg(20 + 50 * i)))], bonds: [0, 1, 2, 3].map((i) => bond(30 + i, 1, 10 + i)) };
    expect(lying(cross, MENO)).not.toEqual([]);
    expect(labelsClearAtMetals(cross, MENO).atoms.map((a) => [a.x, a.y])).toEqual(cross.atoms.map((a) => [a.x, a.y]));
  });
  it("a drawing with nothing on anything is the drawing itself", () => {
    const free = chelate([["Cl", 5], ["Cl", -85]]);
    expect(labelsClearAtMetals(free, MENO)).toBe(free);
  });
});
