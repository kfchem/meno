import { describe, expect, it } from "vitest";
import { factsOf } from "./facts";
import { LOCANT_PARENTS, skeletonOf } from "./locantParents";
import { longestRow, orientations } from "./locantFusion";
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
    // (the two rings of six may also lie either side of a level side of the ring of eight: 1-4 are then its own atoms, and 4a, 8a, 8b come before 4a, 8a, 9a)
    ["a ring of eight that may lie another way: benzo[3,4]cycloocta[1,2-f][1,3]benzodioxole", "CCCCCCOCOCCCCCCCCCC", "1-14 1-0 2-9 2-0 3-0 4-3 5-8 5-4 6-4 7-6 8-7 9-5 10-2 11-10 12-11 13-12 14-15 14-13 16-18 16-15 17-1 18-17", "P-25.3.2.3.1"],
    ["a ring of eight whose other way changes nothing: benzo[3,4]cycloocta[1,2-b]thiophene", "CCCCCSCCCCCCCCC", "1-10 1-0 2-5 2-0 3-0 4-3 5-4 6-2 7-6 8-7 9-8 10-11 10-9 12-14 12-11 13-1 14-13", null],
  ])("%s", (_, els, pairs, by) => expect(decidedBy(els, pairs)).toBe(by));
});

describe("carbon atoms inside a fused system", () => {
  it("do not count with the fusion atoms at its edge, which are the lowest they can be first (P-25.3.3.1.2 (c), P-25.3.3.3.2)", () => {
    // (3a,3b,3c,3d,6a,7a,10a,11a,13a at the edge, not 3a,3b,3c,3d,6a,8a,9a,12a,13a, which would have the atom inside at 3b^1, before 3c^1)
    const bonds = "1-4 1-0 2-0 3-2 4-19 4-3 6-9 6-5 7-5 8-7 9-18 9-8 11-17 11-10 12-6 12-10 13-10 14-20 14-13 15-13 16-15 17-16 18-11 19-12 20-22 20-19 21-1 22-21".split(" ").map((p) => p.split("-").map(Number)).map(([a, b]) => ({ a, b }));
    const said = byRule([..."OCCOCOCCOCCCCCCNCCCCCCC"], bonds)?.split(" ") ?? [];
    expect(said.filter((b) => b.includes("N"))).toEqual(["10a-N10", "9-N10"]);
    expect(said.filter((b) => b.includes("^"))).toEqual(["10a-3c^1", "3c-3c^1", "3c^1-7a"]);
  });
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
  const beside = (said: string | null, el: string) => said?.split(" ").filter((b) => b.includes(el)).sort();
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

describe("no ring is drawn out of shape where none needs to be (P-25.3.2.3.2)", () => {
  const pairs = (said: string) => said.split(" ").map((p) => p.split("-").map(Number)).map(([a, b]) => ({ a, b }));
  const at = (els: string, bonds: string, el: string) => byRule(els.split(""), pairs(bonds))?.split(" ").filter((b) => b.includes(el)).sort() ?? null;
  // (any of its three rings can stand over the two others, 1 ring in the upper right each way; of the six ways the nitrogen is at 3, 5, 6, 8 or 10)
  it("numbers the nitrogen of azepino[3,2,1-hi]indole 3", () => {
    expect(at("CCCCCCCCCNCCC", "0-1 1-2 2-3 3-4 4-5 5-6 6-7 7-8 3-8 8-9 9-10 0-10 9-11 11-12 7-12", "N")).toEqual(["2-N3", "3^1-N3", "4-N3"]);
  });
  // (three rings of five in a row, the middle one's level side above; the ring of three over the right one, 1 3/4 rings in the upper right)
  it("numbers the oxygen of three rings of five in a row with one of three, where rings meet in one atom, 1", () => {
    expect(at("CCCCCCCCOCCC", "0-1 1-2 2-3 3-4 4-5 5-6 6-7 7-8 8-9 4-9 7-9 9-10 2-10 10-11 0-11", "O")).toEqual(["1a-O1", "7b-O1"]);
  });
  // (the skeleton of galanthamine: a ring of seven beside a ring of six that it shares one atom with, the sides drawn apart)
  it("numbers [1]benzofuro[3a,3,2-ef][2]benzazepine O 4, N 11", () => {
    const skeleton = ["CCCCCCOCCCCCCCCNC", "0-1 1-2 2-3 3-4 4-5 0-5 5-6 6-7 7-8 8-9 9-10 10-11 11-12 7-12 4-12 12-13 13-14 14-15 15-16 3-16"] as const;
    expect([...at(...skeleton, "O")!, ...at(...skeleton, "N")!]).toEqual(["3a-O4", "4a-O4", "10-N11", "12-N11"]);
  });
  // (the ring of seven stands with one side upright in the numbers in general use, which the figure does not show: both are open to it)
  it("numbers dinaphtho[2,1-d:1',2'-f][1,3,2]dioxaphosphepine O 3, P 4, O 5", () => {
    const naph = "0-1 1-2 2-3 3-4 4-5 5-6 6-7 7-8 8-9 9-0 4-9";
    const other = naph.split(" ").map((p) => p.split("-").map((n) => Number(n) + 10).join("-")).join(" ");
    expect(at("C".repeat(20) + "OPO", `${naph} ${other} 0-10 1-20 20-21 21-22 22-11`, "P")).toEqual(["O3-P4", "O5-P4"]);
  });
  // (with both its sides upright, as the figure has a ring of seven, the phosphorus would be 8: 4 is in general use, 8 by the letter of the
  // rule, so the numbers are given as ones that a rule with more than one reading decided)
  it("leaves the numbers of dinaphtho[2,1-d:1',2'-f][1,3,2]dioxaphosphepine open: a ring of seven with one side upright decides them", () => {
    const naph = "0-1 1-2 2-3 3-4 4-5 5-6 6-7 7-8 8-9 0-9 4-9";
    const other = naph.split(" ").map((p) => p.split("-").map((n) => Number(n) + 10).join("-")).join(" ");
    expect(decidedBy("C".repeat(20) + "OPO", `${naph} ${other} 0-10 1-20 20-21 21-22 11-22`)).toBe("P-25.3.2.3.1");
  });
  // (the indole's two rings side by side, the ring of seven over them, the outer ring of five on its flat side: all in shape, two in the row.
  // Three in a row through the ring of seven would put a ring out of shape; of the two ways round 4,9 is lower than 6,11)
  it("numbers the nitrogens of pyrrolo[1',2':1,7]azepino[5,4,3-cd]indole 4 and 9, and no open rule decides", () => {
    const skeleton = ["CCCNCCCCCCNCCCCC", "0-1 1-2 2-3 3-4 4-5 5-6 6-7 7-8 8-9 9-10 10-11 11-12 12-13 13-14 0-14 3-14 5-15 9-15 12-15"] as const;
    expect(at(...skeleton, "N")).toEqual(["10-N9", "11a-N4", "3-N4", "5-N4", "8a-N9"]);
    expect(decidedBy(...skeleton)).toBeNull();
  });
  // (the rings of four and five on a ring of six: by the figure the square stands in the row, in general use it leans and has 1 and 2, the lower places for the carbons where rings meet)
  it("numbers cyclobuta[e]indene by the ring of four leaning, where its two ways differ", () => {
    expect(byRule([..."CCCCCCCCCCC"], pairs("0-1 1-2 2-3 0-3 3-4 4-5 5-6 6-7 7-8 8-9 9-10 6-10 2-10"))).toBe("1-2 1-7b 2-2a 2a-3 2a-7b 3-4 4-4a 4a-5 4a-7a 5-6 6-7 7-7a 7a-7b");
  });
});

describe("rings about one atom that do not close up (P-25.3.2.3.3)", () => {
  /** Three rings of `sizes` about atom 0, an oxygen in the last: what is said with the rings in each order, each begun at each of three atoms. */
  const answers = (sizes: readonly [number, number, number]) => {
    let n = 4;
    const rings = sizes.map((size, i) => [0, 1 + i, ...Array.from({ length: size - 3 }, () => n++), 1 + ((i + 1) % 3)]);
    const atoms = Array.from({ length: n }, (_, i) => ({ el: i === n - 1 ? "O" : "C" }));
    const pairs = new Map(rings.flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length]].sort((x, y) => x - y))).map((p) => [p.join(), p]));
    const input = { atoms, bonds: [...pairs.values()].map(([a, b]) => ({ a, b, order: 1 })) };
    const said = new Set<string>();
    for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]])
      for (const turn of [0, 1, 2]) {
        const now = order.map((i) => [...rings[i].slice(turn), ...rings[i].slice(0, turn)]);
        const way = laidOut({ input, rings: now }, { atoms: atoms.map((_, i) => i), rings: [0, 1, 2] })?.cands[0];
        said.add(way ? way.locants[way.atoms.indexOf(n - 1)].base : "in doubt");
      }
    return [...said];
  };
  it("says one thing in every order of the rings", () => {
    for (const sizes of [[4, 7, 7], [7, 5, 7], [7, 5, 8], [6, 7, 8], [6, 5, 7], [6, 6, 5], [5, 8, 6], [6, 6, 6]] as const) expect([sizes, answers(sizes).length]).toEqual([sizes, 1]);
  });
  it("is in doubt where the choice of the ring put down first decides", () => expect(answers([7, 5, 7])).toEqual(["in doubt"]));
});

describe("how many rings stand in a row (P-25.3.2.3.3 (a), P-25.3.2.4 (g))", () => {
  /** A system in many orders: its rings in another order, each begun elsewhere and run the other way, its atoms numbered otherwise. */
  const orders = (rings: readonly (readonly number[])[]) =>
    Array.from({ length: 12 }, (_, k) => {
      const now = rings.map((r, i) => {
        const from = (k * (i + 1)) % r.length;
        const turned = [...r.slice(from), ...r.slice(0, from)].map((a) => (a * 7 + k) % 101);
        return (k >> (i % 3)) & 1 ? turned.reverse() : turned;
      });
      const first = k % rings.length;
      const on = [...now.slice(first), ...now.slice(0, first)];
      return k % 2 ? on.reverse() : on;
    });
  const rows = (rings: readonly (readonly number[])[]) => [...new Set(orders(rings).map(longestRow))];
  /** Three rings of `sizes` about atom 0. */
  const about = (...sizes: number[]) => {
    let n = 4;
    return sizes.map((size, i) => [0, 1 + i, ...Array.from({ length: size - 3 }, () => n++), 1 + ((i + 1) % 3)]);
  };

  it("counts three in anthracene, two in phenanthrene and in three rings of six about one atom", () => {
    expect(rows([[1, 2, 3, 4, 5, 6], [5, 4, 7, 8, 9, 10], [9, 8, 11, 12, 13, 14]])).toEqual([3]);
    expect(rows([[1, 2, 3, 4, 5, 6], [5, 4, 7, 8, 9, 10], [8, 7, 11, 12, 13, 14]])).toEqual([2]);
    expect(rows(about(6, 6, 6))).toEqual([2]);
  });
  it("is not known where three rings about one atom cannot close up and the side left open decides", () => {
    expect(rows(about(4, 5, 5))).toEqual([null]);
  });
  it("keeps a row whole that only the order of putting the rings down would break: six, six and five with an eight above the last two, its nitrogen 2", () => {
    const rings = [[0, 1, 2, 3, 4, 5], [2, 3, 8, 7, 6], [8, 3, 4, 13, 12, 11, 10, 9], [5, 0, 17, 16, 15, 14]];
    expect(rows(rings)).toEqual([3]);
    const pairs = new Map(rings.flatMap((r) => r.map((x, i) => [x, r[(i + 1) % r.length]].sort((x, y) => x - y))).map((q) => [q.join(), q]));
    const atoms = Array.from({ length: 18 }, (_, i) => ({ el: i === 12 ? "N" : "C" }));
    const way = laidOut({ input: { atoms, bonds: [...pairs.values()].map(([x, b]) => ({ a: x, b, order: 1 })) }, rings }, { atoms: atoms.map((_, i) => i), rings: [0, 1, 2, 3] })?.cands[0];
    expect(way?.locants[way.atoms.indexOf(12)].base).toBe("2");
  });
  it("says one thing, as the numbers do, in every order of a system with many ways to be drawn", () => {
    // (four rings about atom 0, the first and the last with a side left open between them; rings of five on three sides of one of six, and one more)
    const four = [[0, 1, 2, 3, 4], [1, 0, 5, 6, 7], [5, 0, 8, 9, 10, 11], [0, 4, 12, 13, 14]];
    const five = [[0, 1, 2, 3, 4, 5], [4, 3, 6, 7, 8], [3, 2, 9, 10, 11], [5, 4, 12, 13, 14], [4, 8, 15, 16, 17]];
    for (const rings of [four, five]) {
      const said = (now: number[][], free: boolean) => orientations(now, () => true, free) !== null;
      expect(rows(rings).length).toBe(1);
      for (const free of [false, true]) expect(new Set(orders(rings).map((now) => said(now, free))).size).toBe(1);
    }
  });
});
