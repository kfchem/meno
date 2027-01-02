/** Names of inositols written (P-104; cyclitols I-1, I-4, I-7, I-10): each ring by hand as a line from place 1, the numbers running with the clock seen from above, and the name worked out by hand before. */
import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import type { IdentityInput } from "../identity";
import { writeNames } from "./write";

const written = (smiles: string) => {
  const w = writeNames(fromSmiles(smiles) as unknown as IdentityInput);
  return "names" in w ? w.names[0] : w.none;
};
/** The ring from place 1, each centre with its OH (or what `on` gives its place) up or down; seen from above with the clock, place 1 up is 1L (I-10). */
const ring = (up: string, on: Record<number, string> = {}) =>
  [1, 2, 3, 4, 5, 6].map((i) => {
    const x = on[i] ?? "O";
    const hand = (i === 1) !== up.includes(String(i)) ? "@@" : "@";
    return i === 1 ? `${x === "O" ? "O" : x}[C${hand}H]1` : i === 6 ? `[C${up.includes("6") ? "@" : "@@"}H]1${x}` : `[C${hand}H](${x})`;
  }).join("");
const P = "OP(=O)(O)O";
const ION = "OP(=O)([O-])[O-]";

/** The sides of I-1.1. */
const KINDS: [string, string][] = [
  ["cis-inositol", "123456"],
  ["epi-inositol", "12345"],
  ["allo-inositol", "1234"],
  ["myo-inositol", "1235"],
  ["muco-inositol", "1245"],
  ["neo-inositol", "123"],
  ["scyllo-inositol", "135"],
  ["1L-chiro-inositol", "124"],
  ["1D-chiro-inositol", "356"],
];
const WITH_GROUPS: [string, string][] = [
  ["2-O-methyl-myo-inositol", ring("1235", { 2: "OC" })],
  ["1L-1-O-methyl-myo-inositol", ring("1235", { 1: "CO" })],
  ["1D-1-O-methyl-myo-inositol", ring("46", { 1: "CO" })],
  // (3 is 1 of the other hand: the lowest place decides, I-4 iv)
  ["1D-1-O-methyl-myo-inositol", ring("1235", { 3: "OC" })],
  // (1 and 2 by either way round: the group first by the alphabet has the lower, I-4 v)
  ["1L-1-O-ethyl-4-O-methyl-muco-inositol", ring("1245", { 1: "CCO", 4: "OC" })],
  ["1L-5-O-ethyl-1,2-di-O-methyl-neo-inositol", ring("123", { 1: "CO", 2: "OC", 5: "OCC" })],
  ["1D-1-amino-1-deoxy-myo-inositol", ring("46", { 1: "N" })],
  ["1L-1-deoxy-6-O-methyl-1-sulfanyl-allo-inositol", ring("1234", { 1: "S", 6: "OC" })],
  ["1,3,5-triamino-1,3,5-trideoxy-scyllo-inositol", ring("135", { 1: "N", 3: "N", 5: "N" })],
  ["2-C-methyl-myo-inositol", "O[C@H]1[C@@](C)(O)[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],
  // (phosphates of myo-inositol alone are numbered as 1D)
  ["1D-myo-inositol 1,4,5-trisphosphate", ring("46", { 1: P, 4: P, 5: P })],
  ["1D-myo-inositol 3-phosphate", ring("1235", { 1: P })],
  ["1D-myo-inositol 3,4-bisphosphate", ring("46", { 3: P, 4: P })],
  ["myo-inositol 2-phosphate", ring("1235", { 2: P })],
  // (the ion by the same numbers as its acid, though 1L has the lower ones)
  ["1D-3,4,5,6-tetra-O-phosphonato-myo-inositol", ring("46", { 3: ION, 4: ION, 5: ION, 6: ION })],
  ["1D-3-O-phosphonato-myo-inositol", ring("1235", { 1: "[O-]P(=O)([O-])O" })],
  ["myo-inositol hexakisphosphate", ring("1235", { 1: P, 2: P, 3: P, 4: P, 5: P, 6: P })],
  ["myo-inositol 5-diphosphate 1,2,3,4,6-pentakisphosphate", ring("1235", { 1: P, 2: P, 3: P, 4: P, 5: "OP(=O)(O)OP(=O)(O)O", 6: P })],
  ["1L-1-O-methyl-chiro-inositol 4-phosphate", ring("124", { 1: "CO", 4: P })],
];

describe("an inositol's name, given before the systematic one (P-104)", () => {
  it.each(KINDS)("%s", (name, up) => expect(written(ring(up))).toEqual({ name, preferred: false, kind: "class" }));
  it.each(WITH_GROUPS)("%s", (name, smiles) => expect(written(smiles)).toEqual({ name, preferred: false, kind: "class" }));
  it("no such name where a centre is not stated, where a ring is closed over two places, and for five OH", () => {
    for (const smiles of ["OC1C(O)C(O)C(O)C(O)C1O", "O[C@H]1[C@@H]2OCO[C@@H]2[C@H](O)[C@@H](O)[C@@H]1O", "O[C@H]1[C@@H](O)[C@@H](O)[C@H](O)[C@@H](O)C1"]) {
      const w = written(smiles);
      expect(typeof w === "string" ? w : w.name).not.toContain("inositol");
    }
  });
});
