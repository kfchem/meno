import { describe, expect, it } from "vitest";
import { factsOf } from "./facts";
import { LOCANT_PARENTS, skeletonOf } from "./locantParents";
import { laidOut } from "./locants";

/** What the rules by themselves say of a skeleton: its atoms, each with its locant, and its bonds between them. */
function byRule(els: string[], bonds: { a: number; b: number }[]) {
  const input = { atoms: els.map((el) => ({ el })), bonds: bonds.map((b) => ({ ...b, order: 1 })) };
  const { rings } = factsOf(input);
  const way = laidOut({ input, rings }, { atoms: els.map((_, i) => i), rings: rings.map((_, i) => i) })?.cands[0];
  if (!way) return null;
  const at = els.map((_, i) => { const l = way.locants[way.atoms.indexOf(i)]; return l.base + (l.sup ? `^${l.sup}` : ""); });
  return bonds.map((b) => [b.a, b.b].map((i) => els[i].replace("C", "") + at[i]).sort().join("-")).sort().join(" ");
}

// (the skeletons whose own numbers go against the rule, P-25.3.3: they keep them)
const THEIR_OWN = /anthracene|^phenanthrene|acridine|carbazole|xanthene|purine|cyclopenta/;

/** Which rule decided the numbers of a skeleton, its bonds as pairs of atoms. */
function decidedBy(els: string, pairs: string) {
  const atoms = els.split("").map((el) => ({ el }));
  const input = { atoms, bonds: pairs.split(" ").map((p) => p.split("-").map(Number)).map(([a, b]) => ({ a, b, order: 1 })) };
  const { rings } = factsOf(input);
  return laidOut({ input, rings }, { atoms: atoms.map((_, i) => i), rings: rings.map((_, i) => i) })?.by;
}

describe("the rule that decided the numbers", () => {
  it.each([
    ["none that is open: the skeleton of carbazole", "CCCCCCNCCCCCC", "0-1 1-2 2-3 3-4 4-5 5-0 5-6 6-7 7-8 8-4 8-9 9-10 10-11 11-12 12-7", null],
    ["a nitrogen where rings meet beside another: indolo[1,2-b]cinnoline", "NCCCCNCCCCCCCCCCC", "0-1 1-2 2-3 3-4 4-5 5-0 4-6 6-7 7-8 8-5 1-9 9-10 10-11 11-12 12-2 7-13 13-14 14-15 15-16 16-8", "P-25.3.3.1.2 (d)"],
    ["fewest rings in the lower left: five rings, one of them of seven", "CCCCCCCCCCCCCNCCCCCNCN", "0-1 1-2 2-3 3-4 4-5 5-0 2-6 6-7 7-8 8-9 9-10 10-3 9-11 11-12 12-13 13-14 14-10 13-15 15-16 16-17 17-18 18-14 7-19 19-20 20-21 21-8", "P-25.3.2.3.3 (c)"],
  ])("%s", (_, els, pairs, by) => expect(decidedBy(els, pairs)).toBe(by));
});

describe("three rings about a ring of seven, which the usual shapes cannot draw (P-25.3.2.3.2)", () => {
  // (three in a row and the third above it: 1-4, 4a, 4b, 5-8, 8a, then the ring of seven's own atom, 9)
  const ring = "0-1 1-2 2-3 3-4 4-5 5-6 6-0 1-7 7-8 8-9 9-10 10-2 3-11 11-12 12-13 13-14 14-4 5-15 15-16 16-17 17-18 18-6";
  it.each(["N", "O"])("numbers the atom of tribenzo[b,d,f]azepine and its kin 9: %s", (el) => {
    const bonds = ring.split(" ").map((p) => p.split("-").map(Number)).map(([a, b]) => ({ a, b }));
    expect(byRule([el, ..."C".repeat(18)], bonds)?.split(" ").filter((b) => b.includes(el)).sort()).toEqual([`8a-${el}9`, `9a-${el}9`]);
  });
});

describe("a fused system laid out and numbered (P-25.3.2.3, P-25.3.3.1)", () => {
  // (four rings about one of eight, and the helicenes, are not laid out: they are entries for that)
  const entries = LOCANT_PARENTS.filter((e) => !THEIR_OWN.test(e.name) && !/^tetraphenylene$|helicene$/.test(e.name));
  it.each(entries.map((e) => [e.name, e] as const))("%s has the numbers of the table", (_, e) => {
    const { els, bonds } = skeletonOf(e);
    const own = e.atoms.map((l) => l.base + (l.sup ? `^${l.sup}` : ""));
    expect(byRule(els, bonds)).toBe(bonds.map((b) => [b.a, b.b].map((i) => els[i].replace("C", "") + own[i]).sort().join("-")).sort().join(" "));
  });
  it.each(LOCANT_PARENTS.filter((e) => /^(anthracene|phenanthrene|acridine|9H-carbazole|9H-xanthene|7H-purine|cyclopenta\[a\]phenanthrene)$/.test(e.name)).map((e) => [e.name, e] as const))("%s is no such system: its numbers are its own", (_, e) => {
    const { els, bonds } = skeletonOf(e);
    const own = e.atoms.map((l) => l.base);
    expect(byRule(els, bonds)).not.toBe(bonds.map((b) => [b.a, b.b].map((i) => els[i].replace("C", "") + own[i]).sort().join("-")).sort().join(" "));
  });
});

describe("a ring of eight as it is drawn for this, its slanting sides those of a ring of six (P-25.3.2.3.1)", () => {
  const pairs = (said: string) => said.split(" ").map((p) => p.split("-").map(Number)).map(([a, b]) => ({ a, b }));
  const beside = (said: string | undefined, el: string) => said?.split(" ").filter((b) => b.includes(el)).sort();
  it("numbers 12H-dibenzo[d,g][1,3,2]dioxaphosphocine: O 5, P 6, O 7, and the carbon between the benzenes 12", () => {
    const said = byRule([..."CCCCCCOPOCCCCCCC"], pairs("0-1 1-2 2-3 3-4 4-5 5-0 5-6 6-7 7-8 8-9 9-10 10-11 11-12 12-13 13-14 14-9 14-15 15-4"));
    expect(beside(said, "O")).toEqual(["4a-O5", "7a-O7", "O5-P6", "O7-P6"]);
    expect(said?.split(" ").filter((b) => b.split("-").includes("12")).sort()).toEqual(["11a-12", "12-12a"]);
  });
  // (three in a row would need a ring of six on its side; no ring is out of shape with two in a row, and that goes first, P-25.3.2.3.2)
  it("numbers indolo[1,2-e][1,5]benzoxazocine from the indole's benzene: N 5, O 9", () => {
    const said = byRule([..."CCCOCCCCCCCCCCCCCCN"], pairs("0-1 1-2 2-3 3-4 4-5 5-6 6-7 7-8 8-9 9-4 9-10 10-11 11-12 12-13 13-14 14-15 15-16 16-17 17-12 17-18 18-10 18-0"));
    expect([...beside(said, "N")!, ...beside(said, "O")!]).toEqual(["13b-N5", "4a-N5", "6-N5", "8-O9", "9a-O9"]);
  });
});
