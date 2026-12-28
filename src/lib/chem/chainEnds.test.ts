import { describe, expect, it } from "vitest";
import { readBiopolymer } from "./biopolymer";
import { inventedChain, inventedPdb, type InventedResidue } from "../../testing/inventedChain";
import { readStructures } from "../io/structures";

const remark = (rows: string[]) => ["REMARK 465", "REMARK 465 MISSING RESIDUES", "REMARK 465   M RES C SSSEQI", ...rows.map((r) => `REMARK 465     ${r}`)];
const seqres = (chain: string, names: string[]) =>
  Array.from({ length: Math.ceil(names.length / 13) }, (_, k) => `SEQRES ${String(k + 1).padStart(3)} ${chain} ${String(names.length).padStart(4)}  ${names.slice(13 * k, 13 * k + 13).map((n) => n.padStart(3)).join(" ")}`);
/** Each residue the entry says its chain has more beyond, by number. */
const unseen = (residues: InventedResidue[], head: string[]) => inventedChain(residues, { head }).biopolymer.residues.flatMap((r) => (r.unseen ? [`${r.chain}${r.seq} ${r.unseen}`] : []));
/** Each it says its chain begins or ends with. */
const tips = (residues: InventedResidue[], head: string[]) => inventedChain(residues, { head }).biopolymer.residues.flatMap((r) => (r.tip ? [`${r.chain}${r.seq} ${r.tip}`] : []));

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
  it("as its sequence says", () => {
    expect(unseen(CHAIN, seqres("A", ["GLY", "ALA", "SER", "GLY"]))).toEqual(["A3 before"]);
    expect(unseen(CHAIN, seqres("A", ["ALA", "SER", "GLY", "LYS"]))).toEqual(["A5 after"]);
    expect(unseen(CHAIN, seqres("A", ["ALA", "SER", "GLY"]))).toEqual([]);
    // (fourteen, over two lines)
    expect(unseen(CHAIN, seqres("A", [...Array.from({ length: 11 }, () => "LYS"), "ALA", "SER", "GLY"]))).toEqual(["A3 before"]);
    // (its first stretch in two places of it, one the first; and residues that are not its sequence's: nothing said)
    expect(unseen(CHAIN, seqres("A", ["ALA", "SER", "GLY", "ALA", "SER", "GLY"]))).toEqual([]);
    expect(unseen(CHAIN, seqres("A", ["TRP", "TRP", "TRP", "TRP"]))).toEqual([]);
    expect(tips(CHAIN, seqres("A", ["ALA", "SER", "GLY", "ALA", "SER", "GLY"]))).toEqual([]);
    // (in two places of it, neither its beginning, or neither its end)
    expect(unseen(CHAIN, seqres("A", ["GLY", "ALA", "SER", "GLY", "TRP", "ALA", "SER", "GLY"]))).toEqual(["A3 before"]);
    expect(unseen(CHAIN, seqres("A", ["ALA", "SER", "GLY", "TRP", "ALA", "SER", "GLY", "TRP"]))).toEqual(["A5 after"]);
    // (and whatever the list has of others)
    expect(unseen(CHAIN, [...remark(["LYS A     9"]), ...seqres("A", ["GLY", "ALA", "SER", "GLY", "TRP", "ALA", "SER", "GLY"])])).toEqual(["A3 before", "A5 after"]);
    // (a residue before it that the list of those not located leaves out)
    expect(unseen(CHAIN, [...remark(["LYS A     6"]), ...seqres("A", ["GLY", "ALA", "SER", "GLY", "LYS"])])).toEqual(["A3 before", "A5 after"]);
  });
  it("its sequence over its numbers: a chain whose first part has the greater ones begins where its sequence does", () => {
    const fused: InventedResidue[] = [{ name: "SER", seq: 1002 }, { name: "ALA", seq: 1003 }, { name: "LYS", seq: 29 }, { name: "ALA", seq: 30 }, { name: "GLY", seq: 33, gap: true }];
    const list = remark(["TRP A    31", "TRP A    32"]);
    expect(unseen(fused, list)).toEqual(["A1002 before"]);
    const sequence = seqres("A", ["SER", "ALA", "LYS", "ALA", "TRP", "TRP", "GLY"]);
    expect([unseen(fused, [...list, ...sequence]), tips(fused, [...list, ...sequence])]).toEqual([[], ["A1002 first", "A33 last"]]);
    // (its first stretch in two places of the sequence: the list says)
    const twice = seqres("A", ["SER", "ALA", "LYS", "ALA", "TRP", "TRP", "GLY", "SER", "ALA"]);
    expect(unseen(fused, [...list, ...twice])).toEqual(["A1002 before", "A33 after"]);
  });
  it("by an insertion's letters, up or down as the chain or the list has them", () => {
    // (1C, 1B, 1A, 1 and 2, or 1, 1A, 1B, 1C and 2)
    const lettered = (letters: string, head: string[]) => {
      const text = inventedPdb([...letters, "2"].map((_, k) => ({ name: "ALA", seq: k + 1 })), { head });
      const renumbered = text.replace(/^(ATOM.{18})(.{4}) /gm, (_, start: string, n: string) => (+n > letters.length ? `${start}   2 ` : `${start}   1${letters[+n - 1]}`));
      return readStructures("pdb", "x.pdb", renumbered).molecules3d![0].biopolymer!.residues.flatMap((r) => (r.unseen ? [`${r.seq}${r.iCode} ${r.unseen}`] : []));
    };
    expect(lettered("CBA ", remark(["GLY A     1E", "GLY A     1D"]))).toEqual(["1C before"]);
    expect(lettered("CBA ", remark(["GLY A     1D"]))).toEqual(["1C before"]);
    expect(lettered(" ABC", remark(["GLY A     1D"]))).toEqual([]);
    // (one number's letters say nothing of another's)
    expect(lettered("BA ", remark(["GLY A     2A"]))).toEqual(["2 after"]);
    expect(lettered("BC", remark(["GLY A     1A"]))).toEqual(["1B before"]);
    // (one residue of the number: the list's own order)
    expect(lettered(" ", remark(["GLY A     1B", "GLY A     1A"]))).toEqual(["1 before"]);
    expect(lettered(" ", remark(["GLY A     1A", "GLY A     1B"]))).toEqual([]);
    // (one of the number listed, and one there: which way they go is not said, nor that the chain begins there, or ends)
    expect(tips(CHAIN, remark(["GLY A     3A"]))).toEqual(["A5 last"]);
    expect([unseen(CHAIN, remark(["GLY A     3A"])), tips(CHAIN, remark(["GLY A     3A", "GLY A     3B"]))]).toEqual([[], ["A3 first", "A5 last"]]);
  });
  it("and where a chain begins and ends, as the entry has it: its sequence, or a list of those not located without any there", () => {
    expect(tips(CHAIN, seqres("A", ["ALA", "SER", "GLY"]))).toEqual(["A3 first", "A5 last"]);
    expect(tips(CHAIN, seqres("A", ["GLY", "ALA", "SER", "GLY"]))).toEqual(["A5 last"]);
    expect(tips(CHAIN, remark(["GLY A     1"]))).toEqual(["A5 last"]);
    expect(tips(CHAIN, remark(["GLY B     1"]))).toEqual(["A3 first", "A5 last"]);
    expect(tips([{ name: "ALA", seq: 3 }], remark(["GLY B     1"]))).toEqual(["A3 both"]);
    // (not said: no such records, a sequence that is not its own, or another chain's)
    expect(tips(CHAIN, [])).toEqual([]);
    expect(tips(CHAIN, seqres("A", ["TRP", "TRP", "TRP", "TRP"]))).toEqual([]);
    expect(tips(CHAIN, seqres("B", ["ALA", "SER", "GLY"]))).toEqual([]);
  });
  it("kept in a copy and a saved workspace; one that is no such word does not read", () => {
    const { atoms, biopolymer } = inventedChain(CHAIN, { head: remark(["GLY A     1"]) });
    const saved = JSON.parse(JSON.stringify(biopolymer));
    expect(readBiopolymer(saved, atoms.length)).toEqual(biopolymer);
    expect(saved.residues.map((r: { unseen?: string; tip?: string }) => [r.unseen, r.tip])).toEqual([["before", undefined], [undefined, undefined], [undefined, "last"]]);
    const as = (change: object) => ({ ...saved, residues: [{ ...saved.residues[0], ...change }, ...saved.residues.slice(1)] });
    expect(readBiopolymer(as({ unseen: "above" }), atoms.length)).toBeUndefined();
    expect(readBiopolymer(as({ tip: "top" }), atoms.length)).toBeUndefined();
  });
  it("nothing of an entry that says neither", () => {
    expect(unseen(CHAIN, [])).toEqual([]);
  });
});

describe("a water a LINK record names", () => {
  const link = (water: string, to: string, operators = "  1555   1555") => `LINK         O   ${water}${" ".repeat(15)}${to}  ${operators}  2.10`;
  const linked = (head: string[]) => {
    const { biopolymer, atoms } = inventedChain([{ name: "GLY" }, { name: "SER", end: true }], { waters: [[0, "O", 2.8], [1, "OG", 2.8]], head });
    expect(readBiopolymer(JSON.parse(JSON.stringify(biopolymer)), atoms.length)).toEqual(biopolymer);
    return biopolymer.residues.flatMap((r) => (r.linked ? [`${r.name} ${r.seq}`] : []));
  };
  it("is told, to a copy of the entry beside it too, through a saved file; another residue is not", () => {
    expect(linked([])).toEqual([]);
    expect(linked([link("HOH A 951 ", " OG  SER A   2 ", "  1555   3655")])).toEqual(["HOH 951"]);
    expect(linked([link("HOH A 950 ", " O   HOH A 951 ")])).toEqual(["HOH 950", "HOH 951"]);
    // (no water of that number, or by that letter)
    expect(linked([link("HOH A 952 ", " OG  SER A   2 "), link("HOH A 950B", " OG  SER A   2 "), link("HOH B 950 ", " OG  SER A   2 ")])).toEqual([]);
  });
  it("is no such word but true", () => {
    const { biopolymer: bp, atoms } = inventedChain([{ name: "GLY", end: true }], { water: true });
    expect(readBiopolymer({ ...bp, residues: bp.residues.map((r) => ({ ...r, linked: "yes" })) }, atoms.length)).toBeUndefined();
    expect(readBiopolymer({ ...bp, linksRead: "yes" }, atoms.length)).toBeUndefined();
  });
  it("is looked for in every entry opened; of one saved before, it is not known, and it opens as it is", () => {
    for (const head of [[], [link("HOH A 951 ", " OG  SER A   2 ")]]) expect(inventedChain([{ name: "GLY", end: true }], { water: true, head }).biopolymer.linksRead).toBe(true);
    const { biopolymer, atoms } = inventedChain([{ name: "GLY", end: true }], { water: true });
    const { linksRead: _, ...before } = biopolymer;
    expect(readBiopolymer(JSON.parse(JSON.stringify(before)), atoms.length)).toEqual(before);
  });
});
