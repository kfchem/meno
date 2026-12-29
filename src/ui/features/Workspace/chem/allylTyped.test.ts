/**
 * An allyl complex typed by its formula is the drawing Clean up makes of it: its allyl as far out as its metal's label needs
 * (docs/EDITOR-2D.md, *An η3-allyl*; chem/cleanUp `complexPlaced`).
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { namedArriving } from "../utils/quickAddSmiles";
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

async function cleaned(model: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(model);
  const m = store.getState().model;
  store.getState().setSel({ atoms: new Set(m.atoms.map((a) => a.id)), bonds: new Set(m.bonds.map((b) => b.id)) });
  await cleanUp(store, m.atoms.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, labels: "kept" }, { part: store.getState().sel });
  return store.getState().model;
}

/** How far the atoms of two drawings are apart at most, in bond lengths, each drawing about its own middle, atom for atom of one element. */
function apart(p: Model, q: Model): number {
  const about = ({ atoms }: Model) => {
    const [x, y] = [atoms.reduce((t, a) => t + a.x, 0) / atoms.length, atoms.reduce((t, a) => t + a.y, 0) / atoms.length];
    return atoms.map((a) => ({ el: a.el, x: a.x - x, y: a.y - y }));
  };
  const [a, b] = [about(p), about(q)];
  if (a.length !== b.length) return Infinity;
  return Math.max(...a.map((u) => Math.min(...b.filter((v) => v.el === u.el).map((v) => Math.hypot(u.x - v.x, u.y - v.y) / L))));
}

describe("an allyl complex typed", () => {
  // (each formula by hand; before, off by 0.38, 0.14, 0.24, 0.54, 0.32 and 0.22 of a bond)
  it.each([
    ["[Pd(allyl)Cl]2", "C6H10Cl2Pd2"],
    ["[Pd(allyl)(PMe3)2]+", "C9H23P2Pd+"],
    ["[Pd(allyl)(cod)]BF4", "C11H17BF4Pd"],
    ["Pd(allyl)Cl(PPh3)", "C21H20ClPPd"],
    ["Pd(allyl)2", "C6H10Pd"],
    ["Cp2Ti(allyl)", "C13H15Ti"],
  ])("%s is one drawing typed and after Clean up", async (text, formula) => {
    const m = await typed(text);
    expect(partFormula(labelsDrawnOut(m))).toBe(formula);
    expect(apart(await cleaned(m), m)).toBeLessThan(0.02);
  }, 60000);
});
