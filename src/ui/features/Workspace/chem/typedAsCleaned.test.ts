/**
 * A compound typed by its name or its formula is the drawing Clean up makes of it (docs/LAYOUT-2D.md, *One door*, *A complex put down*;
 * chem/cleanUp `asKeyLays`, `namesStanding`): the key, pressed on it, writes names for its groups and moves no other atom; and with every
 * group drawn out nothing moves.
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { namedArriving } from "./namedArriving";
import { structureFromSmiles } from "./fromSmiles";
import { liesOnItself } from "./namedWhereCrossed";
import { cleanUp } from "./cleanUp";
import { partFormula } from "./formulasWritten";
import { labelsDrawnOut } from "./identityOf";
import { resolve } from "./resolve";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

const STYLE = STYLE_PRESETS[0].style;

async function typed(text: string): Promise<Model> {
  const [first] = resolve(text, "molecule").readings;
  if (first?.as !== "label") throw new Error(`${text}: ${first?.as ?? "nothing"}`);
  return namedArriving(first.label, STYLE);
}

/** `model` on a page, and there cleaned up. */
async function cleaned(model: Model, labels: CleanUpOptions["labels"]): Promise<{ was: Model; now: Model }> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(model);
  const was = store.getState().model;
  store.getState().setSel({ atoms: new Set(was.atoms.map((a) => a.id)), bonds: new Set(was.bonds.map((b) => b.id)) });
  await cleanUp(store, was.atoms.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, labels }, { part: store.getState().sel });
  return { was, now: store.getState().model };
}

/** How far, in bonds, the atoms still there after a Clean up are at most from the nearest place one of their element had, each drawing about the middle of those atoms. */
function moved({ was, now }: { was: Model; now: Model }): number {
  const before = new Map(was.atoms.map((a) => [a.id, a]));
  const still = now.atoms.filter((a) => before.has(a.id));
  const about = (atoms: readonly Atom[]) => {
    const [x, y] = [atoms.reduce((t, a) => t + a.x, 0) / atoms.length, atoms.reduce((t, a) => t + a.y, 0) / atoms.length];
    return atoms.map((a) => ({ el: before.get(a.id)!.el, x: a.x - x, y: a.y - y }));
  };
  const [p, q] = [about(still.map((a) => before.get(a.id)!)), about(still)];
  return Math.max(...q.map((u) => Math.min(...p.filter((v) => v.el === u.el).map((v) => Math.hypot(u.x - v.x, u.y - v.y) / L))));
}

describe("a salt or a complex typed is one drawing with what Clean up makes of it", () => {
  // (each formula by hand; behind it how far it moved in bonds before, by the key and with every group drawn out)
  it.each([
    ["NaOTf", "CF3NaO3S"], // 2.00, 2.54
    ["KOTf", "CF3KO3S"], // 2.00, 2.54
    ["Mg(OTf)2", "C2F6MgO6S2"], // 2.00, 2.48
    ["Cu(OTf)2", "C2CuF6O6S2"], // 0.00, 1.38
    ["Sc(OTf)3", "C3F9O9S3Sc"], // 1.40, 3.29
    ["AgOTf", "CAgF3O3S"], // 1.35, 4.99
    ["LiNTf2", "C2F6LiNO4S2"], // 0.00, 0.35
    ["AgNTf2", "C2AgF6NO4S2"], // 0.90, 3.35
    ["PdCl2(PPh3)2", "C36H30Cl2P2Pd"], // 1.98, 1.98
    ["K2Cr2O7", "Cr2K2O7"], // 0.66, 0.66
    ["[Cr2O7]2-", "Cr2O7 2-"], // 0.66, 0.66
    ["SnCl2", "Cl2Sn"], // 0.08, 0.08
    ["SnCl4", "Cl4Sn"], // 0.03, 0.03
    ["BeCl2", "BeCl2"], // 0.05, 0.05
    ["BeBr2", "BeBr2"], // 0.10, 0.10
    ["ZnCl2", "Cl2Zn"],
    ["[Pd(allyl)(dppf)]Cl", "C37H33ClFeP2Pd"], // 0.96, 1.14
    ["Pd(allyl)(OAc)(PPh3)", "C23H23O2PPd"], // 0.72, 1.70
    ["Ir(allyl)(CO)(PPh3)2", "C40H35IrOP2"], // 1.34, 1.49
    ["[Pd(MeCN)4](BF4)2", "C8H12B2F8N4Pd"],
    ["[Ru(bpy)3]Cl2", "C30H24Cl2N6Ru"],
    ["K4[Fe(CN)6]", "C6FeK4N6"],
    ["Ca(OAc)2", "C4H6CaO4"],
    ["N-fluoropyridinium triflate", "C6H5F4NO3S"], // 2.00, 2.96
    // (with no metal and no charge)
    ["TFA", "C2HF3O2"], // 0.52, 0.77
    ["TfOH", "CHF3O3S"],
    ["TFAA", "C4F6O3"], // 0.00, 0.17
    ["HFIP", "C3H2F6O"], // 1.00, 1.80
    ["TFE", "C2H3F3O"], // 1.70, 3.07
    ["DMP", "C13H13IO8"], // 0.16, 1.26
    ["PIFA", "C10H5F6IO4"], // 3.34, 3.28
    ["RuPhos", "C30H43O2P"], // 3.30, 2.59
    ["tBuXPhos", "C29H45P"], // 1.87, 1.32
    ["EPhos", "C36H55OP"], // 0.00, 0.85
    ["Lawesson's reagent", "C14H14O2P2S4"], // 1.78, 6.02
    ["Comins' reagent", "C7H3ClF6N2O4S2"], // 4.00, 7.21
    ["Togni II", "C8H4F3IO2"], // 0.00, 0.16
    ["SeO2", "O2Se"], // 0.06, 0.06
    ["PDC", "C10H12Cr2N2O7"], // 0.66, 0.66
    // (their groups have no room drawn out where the key's names stood: the names stand where the groups do)
    ["BINAP", "C44H32P2"], // 2.18, 0.00
    ["Xantphos", "C39H32OP2"], // 0.49, 0.00
    ["RockPhos", "C31H49OP"], // 6.49, 0.00
    ["Martin sulfurane", "C30H20F12O2S"], // 1.91, 0.00
    ["4DPAIPN", "C56H40N6"], // 1.13, 0.00
    ["RhCl(PPh3)3", "C54H45ClP3Rh"], // 1.87, 0.00
    ["RuCl2(PPh3)3", "C54H45Cl2P3Ru"], // 2.07, 0.00
    ["CuI(PPh3)3", "C54H45CuIP3"], // 1.93, 0.00
    ["trans-PdCl(Ph)(PPh3)2", "C42H35ClP2Pd"], // 1.98, 0.00
    ["RuCl2(dppe)2", "C52H48Cl2P4Ru"], // 1.14, 0.00
    ["[Ir(cod)(PCy3)(py)]PF6", "C31H50F6IrNP2"], // 3.09, 0.00
    ["Grubbs II", "C46H65Cl2N2PRu"], // 4.52, 0.00
    // (drawn out where the names stand they lie nearer another part than half a bond, and across no bond)
    ["Pd(OAc)2(PPh3)2", "C40H36O4P2Pd"], // 1.70, 3.35
    ["trans-Pd(OAc)2(PPh3)2", "C40H36O4P2Pd"], // 1.70, 3.35
  ])("%s", async (text, formula) => {
    const m = await typed(text);
    expect(partFormula(labelsDrawnOut(m))).toBe(formula);
    expect(moved(await cleaned(m, "auto")), "the key").toBeLessThan(0.01);
    expect(moved(await cleaned(m, "drawnOut")), "every group drawn out").toBeLessThan(0.01);
  }, 60000);

  it.each(["BeCl2", "BeF2", "ZnCl2"])("%s is drawn straight, its metal between the two halogens", async (text) => {
    const m = await typed(text);
    const at = m.atoms.find((a) => a.el === text.slice(0, 2))!;
    const [p, q] = m.atoms.filter((a) => a !== at).map((a) => Math.atan2(a.y - at.y, a.x - at.x));
    expect(Math.cos(p - q)).toBeCloseTo(-1, 6);
  }, 30000);

  it("a compound the key moves nothing of is put down as the dictionary draws it", async () => {
    for (const text of ["DMF", "Ac2O", "toluene"]) expect(await typed(text), text).toEqual(namedDrawn(text));
  });

  // (a precatalyst keeps the drawing it is put down with: its groups drawn out lie on something, or its names do, and the key goes by the same)
  it.each([
    ["XPhos Pd G2", "C45H59ClNPPd"], // 0.85 where its cyclohexyls drawn out were gone by
    ["tBuXPhos Pd G4", "C43H60NO3PPdS"], // 3.61 where its names were asked to lie on nothing
  ])("%s, by the key", async (text, formula) => {
    const m = await typed(text);
    expect(partFormula(labelsDrawnOut(m))).toBe(formula);
    expect(moved(await cleaned(m, "auto"))).toBeLessThan(0.01);
  }, 60000);

  // (each phenyl flat, a regular hexagon: three of its six edges were bold or wedge-shaped)
  it.each([
    ["trans-PdCl2(PPh3)2", 6],
    ["trans-PtCl2(PPh3)2", 6],
    ["NiBr2(PPh3)2", 6],
    ["trans-PdCl2(AsPh3)2", 6],
  ])("%s: its phenyls lie flat, and none has a bold edge", async (text, phenyls) => {
    const m = await typed(text);
    const at = new Map(m.atoms.map((a) => [a.id, a]));
    const inRing = m.bonds.filter((b) => b.order === 2 && at.get(b.a)!.el === "C" && at.get(b.b)!.el === "C");
    expect(inRing.length).toBe(3 * phenyls);
    expect(m.atoms.filter((a) => a.z != null)).toEqual([]);
    expect(m.bonds.filter((b) => b.display)).toEqual([]);
    // (and so when it is cleaned up with every group drawn out)
    expect((await cleaned(m, "drawnOut")).now.bonds.filter((b) => b.display)).toEqual([]);
  }, 60000);

  it("trans-RhCl(CO)(PPh3)2: its CO would stand between the phenyls, so its phosphines are by name, and stay so by the key", async () => {
    const m = await typed("trans-RhCl(CO)(PPh3)2");
    const names = (of: Model) => of.atoms.map((a) => a.el).filter((el) => el.length > 2);
    expect(names(m)).toEqual(["PPh3", "PPh3"]);
    expect(partFormula(labelsDrawnOut(m))).toBe("C37H30ClOP2Rh");
    expect(names((await cleaned(m, "auto")).now)).toEqual(["PPh3", "PPh3"]);
  }, 60000);

  // (three phenyls turned on their bonds; two Cp face-on to the metal, beside a group drawn out where its name stands)
  it.each([
    ["AuBr(PPh3)", 3],
    ["Cp2TiCl(OTIPS)", 2],
  ])("%s: a ring drawn in perspective keeps its near edge, bold between two atoms in front", async (text, rings) => {
    const m = await typed(text);
    const at = new Map(m.atoms.map((a) => [a.id, a]));
    const edges = m.bonds.filter((b) => b.display);
    expect(edges.map((b) => b.display).sort()).toEqual([...Array<string>(rings).fill("bold"), ...Array<string>(2 * rings).fill("wedge")]);
    expect(edges.every((b) => at.get(b.a)!.z != null && at.get(b.b)!.z != null)).toBe(true);
    expect(edges.filter((b) => b.display === "bold").every((b) => at.get(b.a)!.z! > 0 && at.get(b.b)!.z! > 0)).toBe(true);
  }, 60000);

  it("cleaned up again, nothing moves: the names set where the groups stand keep the drawing's middle", async () => {
    for (const text of ["BINAP", "RhCl(PPh3)3"]) {
      const { now } = await cleaned(await typed(text), "auto");
      const again = await cleaned(now, "auto");
      expect(again.now.atoms.map((a) => [a.x, a.y]), text).toEqual(again.was.atoms.map((a) => [a.x, a.y]));
    }
  }, 60000);

  it("names that would lie on one another where the groups stand are laid out for themselves: a hexitol's six OFmoc", async () => {
    const fmoc = "C(=O)OCC9c8ccccc8-c8ccccc98";
    const drawn = await structureFromSmiles(`C(O${fmoc})C(O${fmoc})C(O${fmoc})C(O${fmoc})C(O${fmoc})CO${fmoc}`, STYLE);
    const { now } = await cleaned(drawn, "auto");
    expect(now.atoms.filter((a) => a.el === "OFmoc")).toHaveLength(6);
    expect(liesOnItself(now)).toEqual([]);
  }, 30000);

  it("BINAP's two PPh2 are written where its two P stand", async () => {
    const { was, now } = await cleaned(await typed("BINAP"), "auto");
    const p = was.atoms.filter((a) => a.el === "P"), named = now.atoms.filter((a) => a.el === "PPh2");
    expect([p.length, named.length]).toEqual([2, 2]);
    for (const a of p) {
      const n = named.find((x) => x.id === a.id)!;
      expect(Math.hypot(n.x - a.x, n.y - a.y) / L).toBeLessThan(0.01);
    }
  }, 30000);
});
