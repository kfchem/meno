/** Atoms that stand as a crowd, each bonded by distance to nearly every other - a crystal's ion over all the places it may take, written out in one file: no bond order is read of them, and at once. */
import { expect, it } from "vitest";
import { readStructures } from "../io/structures";
import { drawingFrom3d } from "./drawingFrom3d";
import { crowded, ordersFromGeometry } from "./ordersFromGeometry";

const places = (q: readonly number[], el: string) =>
  [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [1, 0, 2], [2, 1, 0]].flatMap((o) => [0, 1, 2, 3, 4, 5, 6, 7].map((s) => ({ el, at: o.map((x, k) => ((s >> k) & 1 ? -q[x] : q[x])) })));
/** A C and an N over the 24 places each that a cube's symmetry gives them. */
const crowd = [...places([0.33, 0.87, 0], "N"), ...places([0.24, 0.24, -0.53], "C")].filter((p, i, all) => all.findIndex((q) => Math.hypot(...p.at.map((x, d) => x - q.at[d])) < 0.05) === i);
const far = (p: { at: number[] }, q: { at: number[] }) => Math.hypot(...p.at.map((x, d) => x - q.at[d]));
const joined = (atoms: { at: number[] }[], most: number) => atoms.flatMap((p, a1) => atoms.flatMap((q, a2) => (a2 > a1 && far(p, q) < most ? [{ a1, a2, order: 1 }] : [])));
const placed = (atoms: { el: string; at: number[] }[]) => atoms.map(({ el, at: [x, y, z] }) => ({ el, x, y, z }));
const inTime = <T>(f: () => T): T => {
  const from = performance.now();
  const r = f();
  expect(performance.now() - from).toBeLessThan(2000);
  return r;
};

it("its orders are not read, and its atoms said to be those left open", () => {
  const bonds = joined(crowd, 1.9);
  expect([crowd.length, bonds.length]).toEqual([48, 1128]);
  const r = inTime(() => ordersFromGeometry(placed(crowd), bonds));
  expect([r.decided, r.open.length, r.tired.length, r.orders.every((o) => o === 1), r.charges.every((c) => !c)]).toEqual([false, 48, 48, true, true]);
  const d = inTime(() => drawingFrom3d(crowd.map(({ el }) => ({ el })), bonds, crowd.flatMap((a) => a.at)));
  expect([d.ordersUnknown, d.clear]).toEqual([true, false]);
});

it("a file of it beside its crystal's other atoms is read whole", () => {
  const [a, h] = [5.9, 2.95];
  const rest = [["Sn", h, h, h], ["Br", h, h, 0], ["Br", h, 0, h], ["Br", 0, h, h], ["Br", h, h, a], ["Br", h, a, h], ["Br", a, h, h]];
  const lines = [...rest.map((r) => r.join(" ")), ...crowd.map((p) => [p.el, ...p.at].join(" "))];
  const read = inTime(() => readStructures("xyz", "made-up.xyz", `${lines.length}\nmade up\n${lines.join("\n")}\n`));
  expect(JSON.stringify(read)).toContain("Sn");
  // (and the orders asked of it after: every atom of the file together, the six bonds to the metal among them)
  const all = [...rest.map(([el, ...at]) => ({ el: el as string, at: at as number[] })), ...crowd];
  const bonds = [...joined(all, 1.9), ...[1, 2, 3, 4, 5, 6].map((a2) => ({ a1: 0, a2, order: 1 }))];
  expect(inTime(() => drawingFrom3d(all.map(({ el }) => ({ el })), bonds, all.flatMap((p) => p.at))).clear).toBe(false);
});

it("twelve neighbours are a molecule's, thirteen about an atom that is no metal a crowd's; a metal may have more", () => {
  const star = (el: string, n: number) => [[{ el }, ...Array.from({ length: n }, () => ({ el: "Ni" }))], Array.from({ length: n }, (_, k) => ({ a1: 0, a2: k + 1 }))] as const;
  expect([crowded(...star("Sn", 12)), crowded(...star("Sb", 12)), crowded(...star("Sb", 13)), crowded(...star("C", 13)), crowded(...star("U", 16))]).toEqual([false, false, true, true, false]);
});

it("a carbide in six metal atoms and a closo borane are read as ever", () => {
  const six = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const scaled = (r: number, el: string) => six.map((u) => ({ el, at: u.map((x) => x * r) }));
  const carbide = [{ el: "C", at: [0, 0, 0] }, ...scaled(2.05, "Ru")];
  expect(ordersFromGeometry(placed(carbide), joined(carbide, 2.95))).toMatchObject({ orders: joined(carbide, 2.95).map(() => 1), decided: true, open: [] });
  // (B6H6 2-: B-B 1.72 A, B-H 1.19 A)
  const borane = [...scaled(1.72 / Math.SQRT2, "B"), ...scaled(1.72 / Math.SQRT2 + 1.19, "H")];
  const bonds = joined(borane, 1.8);
  expect(bonds).toHaveLength(18);
  expect(ordersFromGeometry(placed(borane), bonds)).toMatchObject({ orders: bonds.map(() => 1), charges: borane.map(() => 0), decided: true, open: [] });
});
