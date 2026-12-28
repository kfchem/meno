// Which plain bond to a metal in a file of version 0.1.37 holds a pair lent (./pairsLentToMetals), by hand: a donor that has its whole
// valence without it, and none that may have a bond of its own. The page that version wrote itself: utils/pairsLentSettled.test.
import { describe, expect, it } from "vitest";
import { ELEMENTS } from "../chem/elements";
import { coordinatedByDonors, metal } from "../chem/perception/elements";
import { pairsAsFiled, pairsLentToMetals, pairsSaid } from "./pairsLentToMetals";

type A = { el: string; [key: string]: unknown };
/** A drawing: its atoms, numbered from 1, and its bonds by their numbers, each with its order and what else it is. */
const drawing = (atoms: (string | A)[], bonds: [number, number, number?, object?][]) => ({
  atoms: atoms.map((a, i) => ({ id: i + 1, x: i, y: 0, ...(typeof a === "string" ? { el: a } : a) })),
  bonds: bonds.map(([a, b, order = 1, more], i) => ({ id: 100 + i, a, b, order, ...more })),
});
/** The bonds made lent, each as "donor-metal". */
const lent = (d: ReturnType<typeof drawing>) =>
  (pairsLentToMetals(d).bonds as { a: number; b: number; coordination?: true }[]).flatMap((b) => (b.coordination ? [`${d.atoms[b.a - 1].el}${b.a}-${d.atoms[b.b - 1].el}${b.b}`] : []));
/** A donor `at` on a metal by a plain bond, with these besides. */
const on = (metalEl: string, at: string | A, besides: [string | A, number?][]) => drawing([at, metalEl, ...besides.map(([a]) => a)], [[1, 2], ...besides.map(([, order], k): [number, number, number?] => [1, k + 3, order])]);
/** The C2 of 1,3-dimethylimidazole on a metal, `c` said of it; `other` in place of one of its nitrogens. */
const ring = (metalEl: string, c: object = {}, other = "N") => drawing([{ el: "C", ...c }, metalEl, "N", other, "C", "C"], [[1, 2], [1, 3], [1, 4], [3, 5], [4, 6], [5, 6, 2]]);

describe("a plain bond to a metal, by what its donor has without it", () => {
  it.each([
    ["Ph3P, drawn by hand", on("Pd", "P", [["C"], ["C"], ["C"]]), ["P1-Pd2"]],
    ["ammonia, its three H said", on("Pt", { el: "N", valence: 4 }, []), ["N1-Pt2"]],
    ["ammonia, its H drawn as atoms", on("Pt", "N", [["H"], ["H"], ["H"]]), ["N1-Pt2"]],
    ["Me2NH, its one H said", on("Pd", { el: "N", valence: 4 }, [["C"], ["C"]]), ["N1-Pd2"]],
    ["an imine by its N", on("Cu", "N", [["C", 2], ["C"]]), ["N1-Cu2"]],
    ["dinitrogen by its end", on("Ru", "N", [["N", 3]]), ["N1-Ru2"]],
    ["water between two metals", drawing([{ el: "O", valence: 4 }, "Na", "Na"], [[1, 2], [1, 3]]), ["O1-Na2", "O1-Na3"]],
    ["CO written C=O, no H said", on("Fe", { el: "C", valence: 3, radical: "doublet" }, [["O", 2]]), ["C1-Fe2"]],
    ["a ring carbene, drawn by hand", ring("Ag"), ["C1-Ag2"]],
    ["an oxazole's carbene", ring("Au", {}, "O"), ["C1-Au2"]],
    ["a ring carbene on lithium, no H said", ring("Li", { valence: 3, radical: "doublet" }), ["C1-Li2"]],
  ])("%s: lent", (_, d, by) => expect(lent(d)).toEqual(by));

  it.each([
    ["a dimethylamide", on("Ti", "N", [["C"], ["C"]])],
    ["an amine's N with no H said: an amide's, as well", on("Pd", "N", [["C"]])],
    ["a nitrosyl, bent", on("Fe", "N", [["O", 2]])],
    ["a phosphide", on("Li", "P", [["C"], ["C"]])],
    ["a phosphinoyl's P", on("Pd", "P", [["O", 2], ["C"], ["C"]])],
    ["a hydroxide, or water", on("Cu", "O", [])],
    ["a hydroxide, its H said", on("Cu", { el: "O", valence: 2 }, [])],
    ["a thiolate", on("Au", "S", [["C"]])],
    ["a sulfinate's S", on("Cu", "S", [["O", 2], ["O", 2], ["C"]])],
    ["a sulfinyl's S", on("Pd", "S", [["O", 2], ["C"]])],
    ["an amide's N between two metals", drawing(["N", "Al", "Al", "C", "C"], [[1, 2], [1, 3], [1, 4], [1, 5]])],
    ["a pyridine's N between two metals: one pair, and which has it not said", drawing(["N", "Cu", "Cu", "C", "C"], [[1, 2], [1, 3], [1, 4, 2], [1, 5]])],
    ["a formyl's C", on("Fe", "C", [["O", 2]])],
    ["a formyl's C, its H said", on("Fe", { el: "C", valence: 4 }, [["O", 2]])],
    ["CO between two metals", drawing([{ el: "C", valence: 4 }, "Fe", "Fe", "O"], [[1, 2], [1, 3], [1, 4, 2]])],
    ["the same C2 on lithium, no carbene said", ring("Li")],
    ["a carbon between two sulfurs", drawing(["C", "Ag", "S", "S", "C", "C"], [[1, 2], [1, 3], [1, 4], [3, 5], [4, 6], [5, 6]])],
    ["a carbon with two N of no one ring, its H not said", on("Pd", "C", [["N"], ["N"]])],
    ["an imine by its side", drawing(["N", "Ti", "C", "C"], [[1, 2], [3, 2], [1, 3, 2], [1, 4]])],
    ["a nitrogen of a ring with a line to each atom", drawing(["N", "Mn", "C", "C", "C", "C", "C"], [[1, 2], [3, 2], [4, 2], [5, 2], [6, 2], [1, 3], [3, 4, 2], [4, 5], [5, 6, 2], [6, 1], [1, 7]])],
    ["an N with its plus drawn", on("Pd", { el: "N", charge: 1 }, [["C"], ["C"], ["C"]])],
    ["a cyanide, charged", on("Fe", { el: "C", charge: -1 }, [["N", 3]])],
    ["an N with an electron marked by hand", on("Pd", { el: "N", radical: "doublet" }, [["C"], ["C"], ["C"]])],
    ["a carbene's carbon with an electron marked by hand", ring("Ag", { radical: "doublet" })],
    ["a label", on("Pd", { el: "PPh3", abbrev: { atoms: [], bonds: [], attach: [] } }, [])],
    ["an amine on tin", on("Sn", "N", [["C"], ["C"], ["C"]])],
    ["a dashed line, half made", drawing(["N", "Pd", "C", "C", "C"], [[1, 2, 1, { display: "dashed" }], [1, 3], [1, 4], [1, 5]])],
    ["an amine oxide's N", drawing(["N", "Pd", "C", "C", "O"], [[1, 2], [1, 3], [1, 4], [1, 5, 1, { dative: true }]])],
    ["an amine by itself", drawing(["N", "C", "C", "C", "Pd"], [[1, 2], [1, 3], [1, 4]])],
  ])("%s: as it was saved", (_, d) => {
    expect(lent(d)).toEqual([]);
    expect(pairsLentToMetals(d)).toBe(d);
  });

  it("on each metal donors coordinate up to lawrencium, and on no other element", () => {
    const upTo = ELEMENTS.map((e) => e.symbol).slice(0, 103);
    expect(upTo.filter((el) => lent(on(el, "P", [["C"], ["C"], ["C"]])).length > 0 !== coordinatedByDonors.has(el))).toEqual([]);
    // (and beside each metal of any kind it has one pair to give, not two)
    const between = (el: string) => lent(drawing(["N", "Pd", el, "C", "C"], [[1, 2], [1, 3], [1, 4, 2], [1, 5]]));
    expect(upTo.filter((el) => el !== "N" && metal.has(el) && between(el).length)).toEqual([]);
  });
});

describe("what the file had", () => {
  const d = { ...ring("Ag", { valence: 3, radical: "doublet" }), sets: [{ drawnCollection: [on("Pt", { el: "N", valence: 4 }, [])] }] };
  const made = pairsLentToMetals(d);

  it("goes along, for what was made of it: its bonds plain, its donor's valence and electron", () => {
    expect((made.atoms as object[])[0]).toEqual({ id: 1, x: 0, y: 0, el: "C", lentAsFiled: { valence: 3, radical: "doublet" } });
    expect(pairsAsFiled(made.atoms as unknown[], made.bonds as unknown[])).toEqual({ atoms: d.atoms, bonds: d.bonds });
  });

  it("is said of the page's own, and left nowhere", () => {
    const { data, lent: taken } = pairsSaid(made);
    expect(taken).toEqual({ bonds: [100], donors: [[1, { valence: 3, radical: "doublet" }]] });
    expect(JSON.stringify(data)).not.toMatch(/lentAsFiled|pairsLent/);
    // (a structure kept off the page too)
    const kept = (data.sets as { drawnCollection: { atoms: object[]; bonds: object[] }[] }[])[0].drawnCollection[0];
    expect([kept.atoms[0], kept.bonds[0]]).toEqual([{ id: 1, x: 0, y: 0, el: "N" }, { id: 100, a: 1, b: 2, order: 1, coordination: true }]);
    expect(pairsSaid(d)).toEqual({ data: d });
  });
});
