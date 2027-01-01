import { describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, storeOf } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { createWorkspaceDocument } from "../document";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { cleanUp } from "./cleanUp";
import { smilesToCopy } from "./drawnSmiles";

// A wedge at a label Meno reads as words - a carbon with its F, "CF" - through Clean-up (docs/LAYOUT-2D.md, *When the layout cannot draw
// it right*). Known answers: the drawing with a plain carbon in the label's place, whose undrawn H stands where the F does, has the
// configuration worked out on paper, before and after.

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

const atom = (id: number, el: string, x: number, y: number): Atom => ({ id, el, x: x * L, y: y * L }) as Atom;
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more }) as Bond;

/** `label` with a methyl, an ethyl and a chlorine on it, the bond to the chlorine drawn `stereo`; turned by `turn` degrees, and seen in a mirror. */
function drawn(label: string, stereo: "up" | "down", turn: number, mirror: boolean): Model {
  const places: [number, string, number, number][] = [[1, label, 0, 0], [2, "C", -0.866, -0.5], [3, "C", 0.866, -0.5], [4, "C", 1.732, 0], [5, "Cl", 0, 1]];
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  return {
    atoms: places.map(([id, el, x, y]) => atom(id, el, (mirror ? -1 : 1) * (x * c - y * s), x * s + y * c)),
    bonds: [bond(11, 1, 2), bond(12, 1, 3), bond(13, 3, 4), bond(14, 1, 5, { stereo, narrow: 1 })],
  };
}

async function cleaned(model: Model, options: Partial<CleanUpOptions> = {}) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model, nextId: 1000 }));
  store.getState().setSel({ atoms: new Set(model.atoms.map((a) => a.id)), bonds: new Set() });
  await cleanUp(store, model.atoms.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, ...options }, { part: store.getState().sel });
  return store.getState().model;
}
/** What the drawing says with a CH in the label's place. */
const withCH = (m: Model) => smilesToCopy({ ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, el: "C" } : a)) }).smiles;

describe("Clean-up with a wedge at a label read as words", () => {
  it.each(["CF", "COH", "CMe", "CCN", "SiPh"])("%s keeps what its wedge says, however the drawing was turned and mirrored", async (label) => {
    for (const stereo of ["up", "down"] as const)
      for (const mirror of [false, true])
        for (const turn of [0, 25, 90, 200]) {
          const was = drawn(label, stereo, turn, mirror);
          // (on paper: methyl, ethyl and Cl go anticlockwise on the page as given, the H behind it where the Cl is wedged: clockwise seen from the H, @@)
          expect(withCH(was)).toBe((stereo === "up") !== mirror ? "[C@@H](C)(CC)Cl" : "[C@H](C)(CC)Cl");
          for (const labels of ["auto", "kept"] as const) {
            const now = await cleaned(was, { labels });
            expect(now.atoms.find((a) => a.id === 1)!.el).toBe(label);
            expect(withCH(now), JSON.stringify([stereo, mirror, turn, labels])).toBe(withCH(was));
            expect(now.atoms.some((a) => a.unsure)).toBe(false);
          }
        }
  });

  it.each(["CF", "COH"])("%s beside a carboxylic acid's or a ketone's C=O: the wedge is the group's in it, not the single bond's to the C=O", async (label) => {
    // (methyl, nitrogen and the C=O on the label, the wedge to the nitrogen - or for the ketone to a chlorine -, the C=O with its two groups:
    // both sides of that single bond have two neighbours, as a hindered axis has)
    for (const [x, end] of [["N", "O"], ["Cl", "C"]] as const)
      for (const stereo of ["up", "down"] as const)
        for (const mirror of [false, true])
          for (const turn of [0, 40, 90, 200]) {
            const base = drawn(label, stereo, turn, mirror);
            const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
            const at = (px: number, py: number) => [(mirror ? -1 : 1) * (px * c - py * s), px * s + py * c] as const;
            const was: Model = {
              atoms: [...base.atoms.map((a) => (a.id === 5 ? { ...a, el: x } : a.id === 4 ? { ...a, el: end } : a)), atom(6, "O", ...at(0.866, -1.5))],
              bonds: [...base.bonds, bond(15, 3, 6, { order: 2 })],
            };
            const says = withCH(was);
            expect(says).toMatch(/@/);
            // (as given: from the wedged atom methyl and the C=O go anticlockwise, and its mirror image the other way)
            expect(says === withCH({ ...was, bonds: was.bonds.map((b) => (b.id === 14 ? { ...b, stereo: stereo === "up" ? "down" : "up" } : b)) })).toBe(false);
            for (const labels of ["auto", "kept"] as const) {
              const now = await cleaned(was, { labels });
              expect(withCH(now), JSON.stringify([x, stereo, mirror, turn, labels])).toBe(says);
            }
          }
  });

  it("an amine's N, whose wedge says nothing, has it taken off and is said so, as before", async () => {
    const now = await cleaned({ ...drawn("N", "up", 0, false) });
    expect(now.bonds.some((b) => b.stereo === "up" || b.stereo === "down")).toBe(false);
    expect(now.atoms.find((a) => a.id === 1)!.unsure).toBeDefined();
  });
});
