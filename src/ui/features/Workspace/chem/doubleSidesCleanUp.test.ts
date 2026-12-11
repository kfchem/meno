/**
 * A double bond's second line where Meno chooses its side, drawn by hand and after Clean-up (docs/LAYOUT-2D.md, *A double bond's
 * second line*): one rule for both (lib/chem/doubleSides, IUPAC 2008 GR-1.10), so the line is beside the same groups either way -
 * and a side the chemist picked stays beside the groups it was beside, however Clean-up turns the drawing.
 */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { doubleSideAuto } from "../utils/bondKinds";
import { cleanUp } from "./cleanUp";

const S = Math.sqrt(3) / 2;
type Spec = { atoms: [number, number, string?][]; bonds: [number, number, number?][] };

/** A model of `spec`: atom k has id k + 1, bond k id 100 + k. */
function modelOf(spec: Spec, picked?: { bond: number; mode: Bond["doubleMode"] }): Model {
  return {
    atoms: spec.atoms.map(([x, y, el], k) => ({ id: k + 1, x, y, r: 0.9, el: el ?? "C" })),
    bonds: spec.bonds.map(([a, b, order], k) => ({ id: 100 + k, a: a + 1, b: b + 1, order: (order ?? 1) as Bond["order"], ...(picked?.bond === k ? { doubleMode: picked.mode } : {}) })),
  };
}

/** Where bond `k`'s second line is drawn, as seen beside atom `r`: on its side ("toward"), the other ("away"), or "centred". */
function beside(m: Model, k: number, r: number): "toward" | "away" | "centred" {
  const bond = m.bonds[k];
  const mode = bond.doubleMode ?? "auto";
  const look = mode === "auto" ? doubleSideAuto(bond, m.atoms, m.bonds) : mode;
  if (look === "center") return "centred";
  const at = (id: number) => m.atoms.find((a) => a.id === id)!;
  const [p, q, o] = [at(bond.a), at(bond.b), at(r + 1)];
  const cross = (q.x - p.x) * (o.y - p.y) - (q.y - p.y) * (o.x - p.x);
  return Math.sign(cross) === (look === "left" ? 1 : -1) ? "toward" : "away";
}

/** Whether bond `k`'s second line is below it on the page (y up). */
function lower(m: Model, k: number): boolean {
  const bond = m.bonds[k];
  const look = doubleSideAuto(bond, m.atoms, m.bonds);
  const at = (id: number) => m.atoms.find((a) => a.id === id)!;
  const [p, q] = [at(bond.a), at(bond.b)];
  return look !== "center" && (q.x - p.x) * (look === "left" ? 1 : -1) < 0;
}

async function cleaned(m: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store);
  const after = store.getState().model;
  // (laid out anew: its atoms moved)
  expect(after.atoms.some((a, i) => Math.abs(a.x - m.atoms[i].x) > 1e-6 || Math.abs(a.y - m.atoms[i].y) > 1e-6)).toBe(true);
  return after;
}

/** A zigzag of `n` carbons, its second carbon up (or down), and more atoms after. */
const zigzag = (n: number, up = true, more: [number, number, string?][] = []): [number, number, string?][] => [
  ...Array.from({ length: n }, (_, i) => [i * S, i % 2 ? (up ? 0.5 : -0.5) : 0] as [number, number]),
  ...more,
];

describe("a double bond drawn by hand and after Clean-up: its second line beside the same groups", () => {
  // each: the drawing, the double bond, an atom it is beside ("toward") - or its answer "centred", or "lower" on the page
  const cases: { name: string; spec: Spec; k: number; r?: number; said: "toward" | "centred" | "lower" }[] = [
    { name: "(E)-but-2-ene: offset, lower", spec: { atoms: zigzag(4), bonds: [[0, 1], [1, 2, 2], [2, 3]] }, k: 1, said: "lower" },
    { name: "(E)-but-2-ene drawn the other way up: lower", spec: { atoms: zigzag(4, false), bonds: [[0, 1], [1, 2, 2], [2, 3]] }, k: 1, said: "lower" },
    { name: "(E)-pent-2-ene: toward the ethyl", spec: { atoms: zigzag(5), bonds: [[0, 1], [1, 2, 2], [2, 3], [3, 4]] }, k: 1, r: 3, said: "toward" },
    { name: "(E)-pent-2-ene drawn the other way up: toward the ethyl", spec: { atoms: zigzag(5, false), bonds: [[0, 1], [1, 2, 2], [2, 3], [3, 4]] }, k: 1, r: 3, said: "toward" },
    { name: "2-methylbut-2-ene: toward the two methyls", spec: { atoms: zigzag(4, true, [[S, 1.5]]), bonds: [[0, 1], [1, 2, 2], [2, 3], [1, 4]] }, k: 1, r: 4, said: "toward" },
    { name: "propene: toward the methyl", spec: { atoms: zigzag(3), bonds: [[0, 1], [1, 2, 2]] }, k: 1, r: 0, said: "toward" },
    { name: "acetone's C=O: centred", spec: { atoms: zigzag(3, true, [[S, 1.5, "O"]]), bonds: [[0, 1], [1, 2], [1, 3, 2]] }, k: 2, said: "centred" },
    { name: "isobutylene's C=CH2: centred", spec: { atoms: zigzag(3, true, [[S, 1.5]]), bonds: [[0, 1], [1, 2], [1, 3, 2]] }, k: 2, said: "centred" },
    {
      name: "cyclohexene: inside the ring",
      spec: { atoms: Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)] as [number, number]), bonds: [[0, 1, 2], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]] },
      k: 0,
      r: 3,
      said: "toward",
    },
    {
      name: "a fusion bond of two six-membered rings: toward the ring with another double bond",
      spec: {
        atoms: [[0, 0.5], [0, -0.5], [-S, -1], [-2 * S, -0.5], [-2 * S, 0.5], [-S, 1], [S, -1], [2 * S, -0.5], [2 * S, 0.5], [S, 1]],
        bonds: [[0, 1, 2], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [1, 6], [6, 7, 2], [7, 8], [8, 9], [9, 0]],
      },
      k: 0,
      r: 7,
      said: "toward",
    },
  ];
  for (const c of cases) {
    it(c.name, async () => {
      const hand = modelOf(c.spec);
      const after = await cleaned(hand);
      for (const m of [hand, after]) {
        if (c.said === "lower") expect(lower(m, c.k)).toBe(true);
        else if (c.said === "centred") expect(beside(m, c.k, 0)).toBe("centred");
        else expect(beside(m, c.k, c.r!)).toBe("toward");
      }
    });
  }
});

describe("a side picked by the chemist, through Clean-up", () => {
  it("stays beside the groups it was beside - (E)-pent-2-ene's line picked beside its methyl, drawn either way up", async () => {
    for (const up of [true, false])
      for (const mode of ["left", "right"] as const) {
        const hand = modelOf({ atoms: zigzag(5, up), bonds: [[0, 1], [1, 2, 2], [2, 3], [3, 4]] }, { bond: 1, mode });
        const was = beside(hand, 1, 3);
        const after = await cleaned(hand);
        expect(after.bonds[1].doubleMode).not.toBe("auto");
        expect(beside(after, 1, 3)).toBe(was);
      }
  });

  it("the middle picked stays the middle", async () => {
    const hand = modelOf({ atoms: zigzag(5), bonds: [[0, 1], [1, 2, 2], [2, 3], [3, 4]] }, { bond: 1, mode: "center" });
    const after = await cleaned(hand);
    expect(after.bonds[1].doubleMode).toBe("center");
  });
});
