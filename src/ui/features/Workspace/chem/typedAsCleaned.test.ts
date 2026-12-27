/**
 * A salt or a complex typed by its formula is the drawing Clean up makes of it (docs/LAYOUT-2D.md, *A complex put down*; chem/cleanUp
 * `asKeyLays`): the key, pressed on it, writes names for its groups and moves no other atom; and with every group drawn out nothing moves.
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Model } from "../store/types";
import { namedArriving, namedDrawn } from "../utils/quickAddSmiles";
import { cleanUp, partFormula } from "./cleanUp";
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
  ])("%s", async (text, formula) => {
    const m = await typed(text);
    expect(partFormula(labelsDrawnOut(m))).toBe(formula);
    expect(moved(await cleaned(m, "auto")), "the key").toBeLessThan(0.01);
    expect(moved(await cleaned(m, "drawnOut")), "every group drawn out").toBeLessThan(0.01);
  }, 60000);

  // (its phenyls drawn out where the key writes PPh2 would lie on each other: with them drawn out it is one drawing, as one from a SMILES is)
  it("RuCl2(dppe)2 is one drawing with every group drawn out", async () => {
    const m = await typed("RuCl2(dppe)2");
    expect(partFormula(labelsDrawnOut(m))).toBe("C52H48Cl2P4Ru");
    expect(moved(await cleaned(m, "drawnOut"))).toBeLessThan(0.01); // (before, 1.33)
  }, 60000);

  it.each(["BeCl2", "BeF2", "ZnCl2"])("%s is drawn straight, its metal between the two halogens", async (text) => {
    const m = await typed(text);
    const at = m.atoms.find((a) => a.el === text.slice(0, 2))!;
    const [p, q] = m.atoms.filter((a) => a !== at).map((a) => Math.atan2(a.y - at.y, a.x - at.x));
    expect(Math.cos(p - q)).toBeCloseTo(-1, 6);
  }, 30000);

  it("a compound with no metal and no charge is put down as the dictionary draws it", async () => {
    for (const text of ["DMF", "Ac2O"]) expect(await typed(text), text).toEqual(namedDrawn(text));
  });
});
