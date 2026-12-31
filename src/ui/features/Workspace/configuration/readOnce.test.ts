import { expect, it, vi } from "vitest";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { keptAfter } from "./keptAhead";
import { readingOf } from "./readings";

// What an edit's own step works out of the drawing: each thing once, and nothing of the drawing it was made from.
const asked = vi.hoisted(() => ({ drawings: 0, pieces: [] as unknown[] }));
vi.mock("../chem/drawing", async (own) => {
  const real = await own<typeof import("../chem/drawing")>();
  return { ...real, drawingOf: (...of: Parameters<typeof real.drawingOf>) => (asked.drawings++, real.drawingOf(...of)) };
});
vi.mock("../chem/pieces", async (own) => {
  const real = await own<typeof import("../chem/pieces")>();
  return { ...real, fragmentsHolding: (...of: Parameters<typeof real.fragmentsHolding>) => (asked.pieces.push(of[0]), real.fragmentsHolding(...of)) };
});

const lactic = (): Model => {
  const { atoms, bonds } = drawnFromSmiles("C[C@H](O)C(=O)O");
  return { atoms, bonds };
};

it("reads a structure from one drawing of it", () => {
  const drawn = lactic();
  asked.drawings = 0;
  const said = readingOf(drawn).said;
  expect(said.centres.size).toBe(1);
  expect(asked.drawings).toBe(1);
});

it("keeps what the structures touched state without looking for them in the drawing before", () => {
  const before = lactic();
  const at = before.atoms[0];
  const id = Math.max(...before.atoms.map((a) => a.id)) + 1;
  const after: Model = {
    atoms: [...before.atoms, { ...at, id, x: at.x - 1, y: at.y + 1 }],
    bonds: [...before.bonds, { id: Math.max(...before.bonds.map((b) => b.id)) + 1, a: at.id, b: id, order: 1 }],
  };
  asked.pieces = [];
  const kept = keptAfter(before, after);
  expect(kept.atoms.some((a) => a.config)).toBe(true);
  expect(asked.pieces).toEqual([after]);
});
