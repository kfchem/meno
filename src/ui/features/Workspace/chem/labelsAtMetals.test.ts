// The labels round a metal, put down and cleaned up: none on another, none reading on into another, none under another ligand's bond, in
// each of Meno's styles - read the other way first, and the ligand turned about its metal, or the metal set out from its chelate, only where
// that does not do it. What a complex is stays as it was.
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { MENO, STYLE_PRESETS, type DrawingStyle } from "../../../../lib/chem/style";
import { labelsLandingIn, labelsReadingOn } from "../../../../lib/layout/labelsRead";
import { isMetal } from "../../../../lib/layout/perceive";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { cleanUp, complexPlaced } from "./cleanUp";
import { partFormula } from "./formulasWritten";
import { readAs } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { labelsDrawnOut } from "./identityOf";
import { forgetCleared, JOINED_WITHIN, labelsClearAtMetals, labelsClearing } from "./labelsAtMetals";
import { measured } from "../../../../testing/timeouts";

/** How many times a drawing was judged for labels landing in one another (lib/layout/labelsRead), since it was last set to nought. */
const judged = vi.hoisted(() => ({ n: 0 }));
vi.mock("../../../../lib/layout/labelsRead", async (real) => {
  const read = await real<typeof import("../../../../lib/layout/labelsRead")>();
  return { ...read, labelsLandingIn: (...of: Parameters<typeof read.labelsLandingIn>) => (judged.n++, read.labelsLandingIn(...of)) };
});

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

/** Each label at a metal of `m` that lies on another label, or on a line not its own, or reads on into another label, as `style` draws it: `O~N`, `N/Pd-O`. `any`: any label, at a metal or not; `within`, nearer than so much of a bond. */
const lying = (m: Model, style: DrawingStyle, any = false, within?: number): string[] => {
  const metals = new Set(m.atoms.filter((a) => isMetal(readAs(a))).map((a) => a.id));
  const round = new Set([...metals, ...m.bonds.flatMap((b) => (metals.has(b.a) ? [b.b] : metals.has(b.b) ? [b.a] : []))]);
  const drawn = [m.atoms.map((a) => layoutAtomOf(a)), layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i])))] as const;
  const as = editorLayoutOptions(style, { minLinePx: 0, ownCuts: false });
  return [...new Set([...labelsLandingIn(...drawn, as, String, within, undefined, within), ...labelsReadingOn(...drawn, as)])]
    .filter((k) => any || k.split("/")[0].split("~").some((i) => round.has(m.atoms[Number(i)].id)))
    .map((k) => k.replace(/\d+/g, (i) => m.atoms[Number(i)].el))
    // (dppf's own iron beside a phenyl's name on its phosphorus: a ligand held by a ring's face, drawn as it is)
    .filter((k) => k !== "Ph~Fe");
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
  // (and those whose NH2 or NHMe had its H on the palladium's height, right beside it: H2Pd, PdH)
  const SEEN = [...["PPh3", "XPhos", "SPhos", "dppf"].flatMap((l) => ["G2", "G3", "G4"].map((g) => `${l} Pd ${g}`)), "PCy3 Pd G3", "DavePhos Pd G2", "PhDavePhos Pd G4", "GPhos Pd G4", "tBuXPhos Pd G3"];
  it.each(SEEN)("lie on nothing and read into nothing as it is put down and cleaned up, in every style: %s", async (name) => {
    const down = await put(name);
    expect(inEveryStyle(down)).toEqual(NOWHERE);
    // (dppf's four phenyls drawn out have no room beside the biaryl: Clean-up says so and leaves it as it was)
    // (nor GPhos Pd G4's; and PCy3 Pd G3's mesylate, drawn out as Clean-up does it, has none off the palladium)
    for (const options of name.startsWith("dppf") || ["PCy3 Pd G3", "GPhos Pd G4"].includes(name) ? [{}] : [{}, { labels: "drawnOut" } as const]) {
      const m = await cleaned(down, options);
      expect([options, inEveryStyle(m)]).toEqual([options, NOWHERE]);
      // (the same compound, and nothing more moved by a second Clean-up)
      expect(partFormula(labelsDrawnOut(m))).toBe(partFormula(labelsDrawnOut(down)));
      expect(smilesToCopy(labelsDrawnOut(m)).smiles).toBe(smilesToCopy(labelsDrawnOut(down)).smiles);
      expect(await cleaned(m, options)).toEqual(m);
    }
  }, 60_000);

  // (six donors: the two Cl on the upright line of RuCl2(dppp)2 ran into a Ph of the dppp on their right, above and below)
  it("are clear at a metal of six donors too, set out from its chelate, and the donors across from each other stay: RuCl2(dppp)2", async () => {
    const m = await put("RuCl2(dppp)2");
    expect(inEveryStyle(m)).toEqual(NOWHERE);
    const ru = m.atoms.find((x) => isMetal(readAs(x)))!;
    const donors = m.bonds.flatMap((x) => (x.a === ru.id ? [x.b] : x.b === ru.id ? [x.a] : [])).map((id) => m.atoms.find((x) => x.id === id)!);
    expect(donors.map((d) => d.el).sort()).toEqual(["Cl", "Cl", "P", "P", "P", "P"]);
    const way = (d: Atom) => (Math.atan2(d.y - ru.y, d.x - ru.x) * 180) / Math.PI;
    // (each has one across from it, to a few degrees, a Cl a Cl and a P a P)
    for (const d of donors) {
      const across = donors.filter((o) => o !== d && Math.abs(((way(o) - way(d) + 540) % 360) - 180) > 170);
      expect(across.map((o) => o.el)).toEqual([d.el]);
    }
    const now = await cleaned(m);
    expect(inEveryStyle(now)).toEqual(NOWHERE);
    expect(smilesToCopy(labelsDrawnOut(now)).smiles).toBe(smilesToCopy(labelsDrawnOut(m)).smiles);
    expect(await cleaned(now)).toEqual(now);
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

  // (as the dictionary draws it, the H2 stands beside the palladium and reads H2Pd)
  it("stand off another ligand's bond by more than a pixel at the size it prints: DavePhos Pd G2's Cl and the cyclohexyl beside it", async () => {
    const m = await put("DavePhos Pd G2");
    expect(STYLE_PRESETS.map((p) => [p.id, lying(m, p.style, false, JOINED_WITHIN)])).toEqual(NOWHERE);
    // (and what stands further off already is left: AdBrettPhos Pd G3's O by its Ad, 0.086)
    const ad = await put("AdBrettPhos Pd G3");
    expect(labelsClearAtMetals(ad, MENO)).toBe(ad);
  }, measured(4700));
  it("are not read on into the metal: CPhos Pd G3's NH2 has its H clear of it", async () => {
    const drawn = namedDrawn("CPhos Pd G3");
    expect(inEveryStyle(drawn).flatMap(([, on]) => on)).toContain("Pd~N");
    expect(inEveryStyle(await complexPlaced(drawn, MENO))).toEqual(NOWHERE);
  });

  // (a SMILES's bonds say nothing of a wedge, where a named one's say there is none: the ligands may move all the same. The last two have
  //  a label of one ligand on another's that is neither the metal's nor a donor's: a mesylate's O on an OPh, a CF3's F on a donor's Dipp)
  const PASTED = ["PhDavePhos Pd G4", "XPhos Pd G3", "GPhos Pd G4", "BrettPhos Pd G2", "tBuMePhos Pd G2", "P(OPh)3 Pd G3", "Schrock's catalyst"];
  it.each(PASTED)("lie on nothing and read into nothing pasted as Meno's own SMILES either, in every style: %s", async (name) => {
    const named = await complexPlaced(namedDrawn(name), MENO);
    const pasted = withoutStereoOpen(await structureFromSmiles(smilesToCopy(named).smiles, MENO));
    expect(STYLE_PRESETS.map((p) => [p.id, lying(pasted, p.style, true)])).toEqual(NOWHERE);
  }, measured(3800));
  it("and those laid out alike are one drawing by either way: PhDavePhos Pd G4, XPhos Pd G3", async () => {
    // (how far apart its atoms stand, each two: the two texts name them in another order)
    const between = (m: Model) => m.atoms.flatMap((a, i) => m.atoms.slice(0, i).map((b) => Math.hypot(a.x - b.x, a.y - b.y))).sort((p, q) => p - q);
    for (const name of ["PhDavePhos Pd G4", "XPhos Pd G3"]) {
      const named = await complexPlaced(namedDrawn(name), MENO);
      const [one, other] = [named, await structureFromSmiles(smilesToCopy(named).smiles, MENO)].map(between);
      expect([name, other.length]).toEqual([name, one.length]);
      expect([name, Math.max(...one.map((d, i) => Math.abs(d - other[i]))) < 0.01 * L]).toEqual([name, true]);
    }
  }, 20_000);

  // (HN there would set the H right over the palladium, before its bond)
  it("have an N's H on the side away from the metal: PhDavePhos Pd G4 is NH, its palladium down on the left", async () => {
    const m = await complexPlaced(namedDrawn("PhDavePhos Pd G4"), MENO);
    const pd = label(m, /^Pd$/);
    const n = m.atoms.find((a) => a.el === "N" && m.bonds.some((b) => b.coordination && b.a === a.id && b.b === pd.id))!;
    expect([pd.x < n.x, pd.y < n.y]).toEqual([true, true]);
    expect(n.reads).toBe("right");
    expect(inEveryStyle(m)).toEqual(NOWHERE);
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
  it("where two stand a hair apart, under a pixel at the size they print, too: they read as joined", () => {
    const joined = (m: Model) => STYLE_PRESETS.map((p) => [p.id, lying(m, p.style, false, 0.05)]);
    const angle = Array.from({ length: 200 }, (_, k) => -50 - k / 4).find((d) => {
      const m = chelate([["PMe3", -30], ["Cl", d]]);
      return JSON.stringify(inEveryStyle(m)) === JSON.stringify(NOWHERE) && JSON.stringify(joined(m)) !== JSON.stringify(NOWHERE);
    })!;
    const m = labelsClearAtMetals(chelate([["PMe3", -30], ["Cl", angle]]), MENO);
    expect(joined(m)).toEqual(NOWHERE);
  });
  it("goes a step at a time, each a drawing judged in one style, to the same drawing", () => {
    forgetCleared();
    const steps = labelsClearing(crowded, MENO);
    let [n, longest] = [0, 0];
    for (;;) {
      judged.n = 0;
      const step = steps.next();
      longest = Math.max(longest, judged.n);
      if (step.done) {
        expect(step.value).toEqual(labelsClearAtMetals(crowded, MENO));
        break;
      }
      n++;
    }
    expect(n).toBeGreaterThan(20);
    expect(longest).toBe(1);
  });
  it("once for one drawing, whatever its atoms are numbered; and again for one that differs, or in another style", () => {
    const clear = labelsClearAtMetals(crowded, MENO);
    const asked = (m: Model, style?: DrawingStyle, still = false) => {
      judged.n = 0;
      const done = labelsClearAtMetals(m, style, still);
      return { done, judged: judged.n };
    };
    const again = asked(crowded, MENO);
    expect(again).toEqual({ done: clear, judged: 0 });
    const numbered: Model = { atoms: crowded.atoms.map((a) => ({ ...a, id: a.id + 100 })), bonds: crowded.bonds.map((b) => ({ ...b, id: b.id + 100, a: b.a + 100, b: b.b + 100 })) };
    const other = asked(numbered, MENO);
    expect(other.judged).toBe(0);
    expect(other.done.atoms.map((a) => ({ ...a, id: a.id - 100 }))).toEqual(clear.atoms);
    expect(asked({ ...crowded, atoms: crowded.atoms.map((a, i) => (i === 1 ? { ...a, x: a.x + 0.01 } : a)) }, MENO).judged).toBeGreaterThan(0);
    expect(asked(crowded, { ...MENO }).judged).toBe(0);
    expect(asked(crowded, STYLE_PRESETS.find((p) => p.style !== MENO)!.style).judged).toBeGreaterThan(0);
    expect(asked(crowded, MENO, true).judged).toBeGreaterThan(0);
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
  it("as one whose bonds say nothing of a wedge, as those read from a SMILES do", () => {
    const unsaid = { ...crowded, bonds: crowded.bonds.map(({ stereo: _none, ...b }) => b) };
    expect(labelsClearAtMetals(unsaid, MENO).atoms).toEqual(labelsClearAtMetals(crowded, MENO).atoms);
  });
  it("not where the chemist set the label's side", () => {
    // (MsO on the H of the N beside it: that H goes over its N, but where it was set under it)
    const under = chelate([["PMe3", -45], ["OMs", -90]]);
    const reads = (m: Model) => labelsClearAtMetals(m, MENO).atoms.find((a) => a.id === 3)!.reads;
    expect(reads(under)).toBe("above");
    // (that alone, and nothing moved)
    expect(labelsClearAtMetals(under, MENO).atoms.map((a) => [a.x, a.y])).toEqual(under.atoms.map((a) => [a.x, a.y]));
    expect(reads({ ...under, atoms: under.atoms.map((a) => (a.id === 3 ? { ...a, labelSide: "below" as const } : a)) })).toBeUndefined();
  });
  it("not so far that its donor stands by another's: with a carbon 45 degrees off on either side, neither is turned", () => {
    // (the two carbons one ligand's, its chain round behind the metal)
    const chain = [50, 100, 150, 200].map((d, i) => atom(4 + i, "C", ...deg(d, 1.9)));
    const between: Model = {
      atoms: [atom(1, "Pd", 0, 0), atom(2, "C", ...deg(15)), atom(3, "C", ...deg(-120)), ...chain, atom(10, "PMe3", ...deg(-30)), atom(11, "OMs", ...deg(-75))],
      bonds: [bond(21, 1, 2), bond(22, 1, 3), bond(23, 2, 4), bond(24, 4, 5), bond(25, 5, 6), bond(26, 6, 7), bond(27, 7, 3), bond(30, 1, 10), bond(31, 1, 11)],
    };
    expect(lying(between, MENO)).not.toEqual([]);
    const ways = (m: Model) => m.atoms.map((a) => Math.round((Math.atan2(a.y, a.x) * 180e6) / Math.PI));
    expect(ways(labelsClearAtMetals(between, MENO))).toEqual(ways(between));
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
  it("but what is on one of the four is turned about its donor, no donor about the metal", () => {
    // (a phenoxide, its Ph on the chloride beside it)
    const ends = [["O", 0], ["Cl", 90], ["Cl", 180], ["Cl", 270]] as const;
    const at = deg(120);
    const cross: Model = {
      atoms: [atom(1, "Pd", 0, 0), ...ends.map(([el, d], i) => atom(10 + i, el, ...deg(d))), atom(20, "Ph", 1 + at[0], at[1])],
      bonds: [...ends.map((_, i) => bond(30 + i, 1, 10 + i)), bond(40, 10, 20)],
    };
    expect(inEveryStyle(cross)).not.toEqual(NOWHERE);
    const now = labelsClearAtMetals(cross, MENO);
    expect(inEveryStyle(now)).toEqual(NOWHERE);
    expect(movedIn(now, cross)).toEqual([20]);
    expect(apart(now, 10, 20)).toBeCloseTo(1, 9);
  });
  /** A palladium with a chelate alone, its two N at `first` and `second`, each giving its pair; on the first a methyl at `methyl`, where given. */
  const biting = (first: number, second: number, more: Partial<Atom> = {}, methyl?: number, ends: readonly (readonly [string, number])[] = []): Model => {
    const s = Math.sign(second - first);
    const [n, c1, c2] = [deg(first), deg(first + 20 * s, 1.9), deg(second - 20 * s, 1.9)];
    const on = methyl == null ? null : [n[0] + deg(methyl)[0], n[1] + deg(methyl)[1]];
    return {
      atoms: [atom(1, "Pd", 0, 0), atom(2, "N", n[0], n[1], more), atom(3, "N", ...deg(second)), atom(4, "C", ...c1), atom(5, "C", ...c2), ...(on ? [atom(6, "C", on[0], on[1])] : []), ...ends.map(([el, d], i) => atom(10 + i, el, ...deg(d)))],
      bonds: [bond(21, 2, 1, { coordination: true }), bond(22, 3, 1, { coordination: true }), bond(23, 2, 4), bond(24, 4, 5), bond(25, 5, 3), ...(on ? [bond(26, 2, 6)] : []), ...ends.map((_, i) => bond(30 + i, 1, 10 + i))],
    };
  };
  const apart = (m: Model, a: number, b: number) => {
    const [p, q] = [a, b].map((id) => m.atoms.find((x) => x.id === id)!);
    return Math.hypot(p.x - q.x, p.y - q.y) / L;
  };
  const movedIn = (m: Model, was: Model) => m.atoms.filter((a, i) => a.x !== was.atoms[i].x || a.y !== was.atoms[i].y).map((a) => a.id);

  it("a donor's methyl is turned about it, for its H to stand in line on the far side: NH, and not PdH", () => {
    const m = biting(40, 120, {}, 330);
    expect(inEveryStyle(m)).toEqual(STYLE_PRESETS.map((p) => [p.id, ["Pd~N"]]));
    const now = labelsClearAtMetals(m, MENO);
    expect(inEveryStyle(now)).toEqual(NOWHERE);
    expect(movedIn(now, m)).toEqual([6]);
    expect(apart(now, 2, 6)).toBeCloseTo(1, 9);
  });
  it("where no ligand's turn does it, the metal is set out from its chelate, both bonds alike, all else on it with it", () => {
    // (the H set over its N by the chemist, on the palladium's height)
    const m = biting(220, 140, { labelSide: "above" }, undefined, [["Cl", 30], ["Cl", -30]]);
    expect(inEveryStyle(m)).toEqual(STYLE_PRESETS.map((p) => [p.id, ["Pd~N"]]));
    const now = labelsClearAtMetals(m, MENO);
    expect(inEveryStyle(now)).toEqual(NOWHERE);
    expect(movedIn(now, m)).toEqual([1, 10, 11]);
    expect([apart(now, 1, 2), apart(now, 1, 3), apart(now, 1, 10), apart(now, 1, 11)].map((d) => Math.round(d * 1e3) / 1e3)).toEqual([1.2, 1.2, 1, 1]);
  });
  it("and so where the H is further from the metal than labels need stand from a line, yet reads as its own", () => {
    const m = biting(215, 135, { labelSide: "above" });
    expect(lying(m, MENO)).toEqual(["Pd~N"]);
    expect(inEveryStyle(labelsClearAtMetals(m, MENO))).toEqual(NOWHERE);
  });
  it("a ligand that may not be turned is set out along its bond", () => {
    // (a carbon of the other ligand 45 degrees off on either side)
    const chain = [50, 100, 150, 200].map((d, i) => atom(4 + i, "C", ...deg(d, 1.9)));
    const between: Model = {
      atoms: [atom(1, "Pd", 0, 0), atom(2, "C", ...deg(20)), atom(3, "C", ...deg(-115)), ...chain, atom(10, "Cl", ...deg(-25)), atom(11, "OMs", ...deg(-70))],
      bonds: [bond(21, 1, 2), bond(22, 1, 3), bond(23, 2, 4), bond(24, 4, 5), bond(25, 5, 6), bond(26, 6, 7), bond(27, 7, 3), bond(30, 1, 10), bond(31, 1, 11)],
    };
    expect(inEveryStyle(between)).not.toEqual(NOWHERE);
    const now = labelsClearAtMetals(between, MENO);
    expect(inEveryStyle(now)).toEqual(NOWHERE);
    expect(movedIn(now, between)).toEqual([11]);
    expect(apart(now, 1, 11)).toBeGreaterThan(1.1);
    expect(apart(now, 1, 11)).toBeLessThan(1.4);
  });
  it("a drawing with nothing on anything is the drawing itself", () => {
    const free = chelate([["Cl", 5], ["Cl", -85]]);
    expect(labelsClearAtMetals(free, MENO)).toBe(free);
  });
});
