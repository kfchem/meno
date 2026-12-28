import { expect, it } from "vitest";
import type { Model } from "../store/types";
import { drawingNamed } from "./formulasWritten";

const atom = (id: number, el: string) => ({ id, el, x: id, y: 0 });

it("names two waters a hydrogen bond joins as two, and ethanol as one", () => {
  const waters = { atoms: [atom(1, "O"), atom(2, "O")], bonds: [{ id: 3, a: 1, b: 2, order: 1, hydrogen: true }] } as Model;
  expect(drawingNamed(waters)).toBe("2 H2O");
  const ethanol = { atoms: [atom(1, "C"), atom(2, "C"), atom(3, "O")], bonds: [{ id: 4, a: 1, b: 2, order: 1 }, { id: 5, a: 2, b: 3, order: 1 }] } as Model;
  expect(drawingNamed(ethanol)).toBe("C2H6O");
  expect(drawingNamed({ atoms: [], bonds: [] })).toBe("");
});
