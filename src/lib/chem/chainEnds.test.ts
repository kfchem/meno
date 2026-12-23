import { describe, expect, it } from "vitest";
import { readBiopolymer } from "./biopolymer";
import { inventedChain, type InventedResidue } from "../../testing/inventedChain";

const remark = (rows: string[]) => ["REMARK 465", "REMARK 465 MISSING RESIDUES", "REMARK 465   M RES C SSSEQI", ...rows.map((r) => `REMARK 465     ${r}`)];
const seqres = (chain: string, names: string[]) =>
  Array.from({ length: Math.ceil(names.length / 13) }, (_, k) => `SEQRES ${String(k + 1).padStart(3)} ${chain} ${String(names.length).padStart(4)}  ${names.slice(13 * k, 13 * k + 13).map((n) => n.padStart(3)).join(" ")}`);
/** Each residue the entry says its chain has more beyond, by number. */
const unseen = (residues: InventedResidue[], head: string[]) => inventedChain(residues, { head }).biopolymer.residues.flatMap((r) => (r.unseen ? [`${r.chain}${r.seq} ${r.unseen}`] : []));

// (Ala 3, Ser 4, Gly 5)
const CHAIN: InventedResidue[] = [{ name: "ALA", seq: 3 }, { name: "SER", seq: 4 }, { name: "GLY", seq: 5 }];

describe("whether a chain goes on beyond its atoms", () => {
  it("as the entry's list of residues not located says, by their numbers and their chain", () => {
    expect(unseen(CHAIN, remark(["GLY A     1", "GLY A     2"]))).toEqual(["A3 before"]);
    expect(unseen(CHAIN, remark(["GLY A    -1", "LYS A     6"]))).toEqual(["A3 before", "A5 after"]);
    expect(unseen(CHAIN, remark(["LYS A     5A"]))).toEqual(["A5 after"]);
    // (within it, or another chain's: not)
    expect(unseen(CHAIN, remark(["GLY B     1"]))).toEqual([]);
    expect(unseen([{ name: "ALA", seq: 3 }, { name: "GLY", seq: 7, gap: true }], remark(["SER A     5"]))).toEqual([]);
    expect(unseen([{ name: "ALA", seq: 3 }], remark(["GLY A     2", "GLY A     4"]))).toEqual(["A3 both"]);
  });
  it("as its sequence says, where it lists none", () => {
    expect(unseen(CHAIN, seqres("A", ["GLY", "ALA", "SER", "GLY"]))).toEqual(["A3 before"]);
    expect(unseen(CHAIN, seqres("A", ["ALA", "SER", "GLY", "LYS"]))).toEqual(["A5 after"]);
    expect(unseen(CHAIN, seqres("A", ["ALA", "SER", "GLY"]))).toEqual([]);
    // (fourteen, over two lines)
    expect(unseen(CHAIN, seqres("A", [...Array.from({ length: 11 }, () => "LYS"), "ALA", "SER", "GLY"]))).toEqual(["A3 before"]);
    // (its first stretch in two places of it, one the first; and residues that are not its sequence's: nothing said)
    expect(unseen(CHAIN, seqres("A", ["ALA", "SER", "GLY", "ALA", "SER", "GLY"]))).toEqual([]);
    expect(unseen(CHAIN, seqres("A", ["TRP", "TRP", "TRP", "TRP"]))).toEqual([]);
    // (the list of those not located before the sequence)
    expect(unseen(CHAIN, [...remark(["LYS A     6"]), ...seqres("A", ["GLY", "ALA", "SER", "GLY", "LYS"])])).toEqual(["A5 after"]);
  });
  it("kept in a copy and a saved workspace; one that is no such word does not read", () => {
    const { atoms, biopolymer } = inventedChain(CHAIN, { head: remark(["GLY A     1"]) });
    const saved = JSON.parse(JSON.stringify(biopolymer));
    expect(readBiopolymer(saved, atoms.length)).toEqual(biopolymer);
    saved.residues[0].unseen = "above";
    expect(readBiopolymer(saved, atoms.length)).toBeUndefined();
  });
  it("nothing of an entry that says neither: its first residue is the chain's start", () => {
    expect(unseen(CHAIN, [])).toEqual([]);
  });
});
