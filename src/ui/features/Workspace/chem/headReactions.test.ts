import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { writtenAlong } from "../../../../lib/chem/arrowSides";
import { headAdded, headLines, headTaken, laid } from "../../../../lib/chem/arrowBranches";
import type { Arrow, Atom, Bond, Caption, Model } from "../store/types";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { arrowsAsLaid } from "../utils/arrowWords";
import { schemeRoles } from "../workflow/schemeRoles";
import { reactionOf, reactionsRead } from "./atomMap";

/**
 * An arrow with several heads among a scheme's other arrows: each head a
 * reaction of its own, beside the steps before and after it; and each of
 * those beside an arrow to each head.
 */

/** A chain named `name`, its atoms `els` from (`x`, `y`) on, in bond lengths. */
const chain = (name: string, x: number, y: number, els: string) => {
  const first = 100 * (name.charCodeAt(0) - 64);
  return {
    atoms: [...els].map((el, i) => ({ id: first + i, el, x: (x + i * 0.87) * L, y: (y + (i % 2) * 0.5) * L, r: 0 }) as Atom),
    bonds: [...els].slice(1).map((_, i) => ({ id: first + i, a: first + i, b: first + i + 1, order: 1 }) as Bond),
  };
};
const DOWN = -Math.PI / 2;
const arrow = (id: number, x: number, y: number, length = 6, angle = 0): Arrow => ({ id, x: x * L, y: y * L, angle, length: length * L });
/** The arrow with a second head, `out` bonds to its left (to its right, less than none). */
const forked = (a: Arrow, out = -4): Arrow => laid(a, headAdded(a, out * L));
const page = (...s: ReturnType<typeof chain>[]) => ({ atoms: s.flatMap((x) => x.atoms), bonds: s.flatMap((x) => x.bonds) }) as Model;

/** What each arrow's reactions are, by the structures' names: "1.0 A > B" - and what is left out, or may be another's. */
function read(model: Model, arrows: Arrow[], pluses: { id: number; x: number; y: number }[] = []): string[] {
  const names = (side: number[][]) => side.map((ids) => String.fromCharCode(64 + Math.floor(ids[0] / 100))).sort().join(" + ");
  return arrows.flatMap((a) =>
    reactionsRead(model, a, pluses, arrows).map((r) => `${a.id}.${r.head} ${names(r.reactants)} > ${names(r.products)}${r.left.length ? `, left ${names(r.left)}` : ""}${r.either.length ? `, either ${names(r.either)}` : ""}`),
  );
}

const [A, B, C, D, E] = [chain("A", -7, 0, "CCO"), chain("B", 4.5, 0, "CCOC"), chain("C", 4.5, -4, "CCOCC"), chain("D", 15, -4, "CCOCCF"), chain("E", 15, 0, "CCOCN")];
const fork = forked(arrow(1, 0, 0));

describe("arrows drawn out for their words", () => {
  const words = (id: number, over: number, x: number, y: number): Caption => ({ id, text: "HNO3, H2SO4", arrow: over, x: x * L, y: (y + 0.8) * L }) as Caption;
  /** The same arrows as the page draws them, one of them at least longer. */
  const seen = (model: Model, arrows: Arrow[], captions: Caption[], pluses: { id: number; x: number; y: number }[] = []) => {
    const drawn = arrowsAsLaid({ model, arrows, captions, pluses }, editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)));
    expect(drawn.map((a, i) => a.length > arrows[i].length + 0.5 * L)).toContain(true);
    return drawn;
  };

  it("are the reactions they are as they were made: what stands at each tail and past each point, a sum's two, a reagent over it, a next step", () => {
    const row = page(A, B, E);
    const steps = [arrow(1, 0, 0, 3), arrow(2, 11, 0, 3)];
    const made = read(row, steps);
    expect(made).toEqual(["1.0 A > B", "2.0 B > E"]);
    expect(read(row, seen(row, steps, [words(1, 1, 0, 0), words(2, 2, 11, 0)]))).toEqual(made);
    // (a "+" and a second reactant before it; a reagent drawn over it)
    const sum = page(chain("F", -12, 0, "CN"), A, B, chain("G", -0.4, 2.6, "OC"));
    const plus = [{ id: 1, x: -8.9 * L, y: 0 }];
    const [one] = [[arrow(1, 0, 0, 3)]];
    const under = [{ ...words(1, 1, 0, 0), y: -0.8 * L }];
    const alone = read(sum, one, plus);
    expect(alone).toEqual(["1.0 A + F > B"]);
    expect(read(sum, seen(sum, one, under, plus), plus)).toEqual(alone);
    const along = (a: Arrow) => writtenAlong(sum, a, plus, new Set([...reactionOf(sum, a, plus, [a]).reactants, ...reactionOf(sum, a, plus, [a]).products].flat())).map((r) => r.ids);
    expect(along(one[0])).toEqual([[700, 701]]);
    expect(along(seen(sum, one, under, plus)[0])).toEqual([[700, 701]]);
  });

  it("are so with several heads", () => {
    const short = forked(arrow(1, 0, 0, 3.4));
    const all = page(A, B, C);
    const made = read(all, [short]);
    expect(made).toEqual(["1.0 A > B", "1.1 A > C"]);
    const own = headLines(short).map((h) => h.line)[2];
    expect(read(all, seen(all, [short], [words(1, 1, own.x / L, own.y / L)]))).toEqual(made);
  });
});

describe("an arrow with several heads among other steps", () => {
  it("goes on from both heads, from either alone, and round a corner: each step starts from what stands at its own head", () => {
    expect(read(page(A, B, C), [fork])).toEqual(["1.0 A > B", "1.1 A > C"]);
    expect(read(page(A, B, C, D, E), [fork, arrow(2, 11, 0), arrow(3, 11, -4)])).toEqual(["1.0 A > B", "1.1 A > C", "2.0 B > E", "3.0 C > D"]);
    expect(read(page(A, B, C, D), [fork, arrow(3, 11, -4)])).toEqual(["1.0 A > B", "1.1 A > C", "3.0 C > D"]);
    expect(read(page(A, B, C, E), [fork, arrow(2, 11, 0)])).toEqual(["1.0 A > B", "1.1 A > C", "2.0 B > E"]);
    expect(read(page(A, B, C, chain("D", 4.5, -13, "CCOCCF")), [fork, arrow(3, 6, -8.5, 5, DOWN)])).toEqual(["1.0 A > B", "1.1 A > C", "3.0 C > D"]);
  });

  it("has the product of the step before at its tail, drawn level or upright, and nothing from before that", () => {
    expect(read(page(chain("Z", -14, 0, "CC"), A, B, C), [arrow(5, -9.6, 0, 3.4), fork])).toEqual(["5.0 Z > A", "1.0 A > B", "1.1 A > C"]);
    // (a column so close that only the arrow between tells its first two apart)
    const upright = [chain("Z", -1, 10, "CC"), chain("A", -1, 7, "CCO"), chain("B", -1, -5, "CCOC"), chain("C", 3.5, -5, "CCOCC")];
    expect(read(page(...upright), [arrow(5, 0, 8.7, 1.6, DOWN), forked(arrow(1, 0, 1, 8, DOWN), 4)])).toEqual(["5.0 Z > A", "1.0 A > B", "1.1 A > C"]);
  });

  it("with one head drawn short, has at it what lies level with the other's line, and no reagent of that", () => {
    const short = laid(fork, headTaken(fork, 1, { x: -0.2 * L, y: -4 * L }, { near: 0, shortest: L, free: true }));
    expect(read(page(A, B, chain("C", 0.6, -4, "CCOCC"), chain("D", 11, -4, "CCOCCF")), [short, arrow(3, 7.5, -4, 4)])).toEqual(["1.0 A > B", "1.1 A > C", "3.0 C > D"]);
  });

  it("says of a structure by one head that the next step has, that this one may have made it: at that head alone", () => {
    const W = chain("W", 9, -4, "C");
    expect(read(page(A, B, C, D, W), [fork, arrow(3, 13, -4, 3)], [{ id: 1, x: 8.5 * L, y: -4 * L }])).toEqual(["1.0 A > B", "1.1 A > C, either W", "3.0 C + W > D"]);
  });

  it("with its heads as far on either side of the shaft, reads each beside the next arrow where that lies: level with the shaft, a hair off it, or not", () => {
    // (made as a person makes it: a head added below, the arrow's own dragged up as far above)
    const below = forked(arrow(1, 0, 0));
    const even = laid(below, headTaken(below, 0, { x: 3.1 * L, y: 4.2 * L }, { near: 0.5 * L, shortest: 1.5 * L }));
    expect(even.branches).toHaveLength(1);
    const scheme = page(chain("A", -5, -0.5, "CCO"), chain("B", 5.5, 3.5, "CCOC"), chain("C", 5.5, -4.5, "CCOCC"), chain("D", 16, -0.5, "CCOCCF"));
    for (const y of [0, 0.001, 0.5]) {
      const [first, second, next] = read(scheme, [even, arrow(3, 10.5, y)], [{ id: 1, x: 5.5 * L, y: 0 }]);
      expect([first, second]).toEqual(["1.0 A > B", "1.1 A > C"]);
      expect(next).toMatch(/^3\.0 .* > D/);
    }
  });

  it("goes on to another fork, each read beside the other", () => {
    expect(read(page(A, B, C, D, chain("E", 15, -8, "CCOCN")), [fork, forked(arrow(3, 11, -4))])).toEqual(["1.0 A > B", "1.1 A > C", "3.0 C > D", "3.1 C > E"]);
  });

  it("is read by its own line where an arrow is read whole, as a map kept from when it had one head was", () => {
    const { reactants } = reactionOf(page(A, B, C), fork, [], [fork]);
    expect(reactants.map((ids) => ids[0])).toEqual([100]);
  });

  it("has its product by a head though the other head's next arrow runs down close beside that", () => {
    const past = reactionsRead(page(A, B, C, chain("E", 7.6, -12, "CCOCN")), fork, [], [fork, arrow(2, 8.6, -5.2, 9, DOWN)]);
    expect(past.map((r) => r.products.map((ids) => ids[0]))).toEqual([[200], [300]]);
  });

  it("in a set, gives each structure its role at its own head, the steps after it theirs", () => {
    const model = page(A, B, C, D);
    const structures = [A, B, C, D].map((s) => s.atoms.map((a) => a.id));
    const roles = schemeRoles({ model, arrows: [fork, arrow(3, 11, -4)] }, { x0: -60 * L, y0: -60 * L, x1: 60 * L, y1: 60 * L }, structures)!;
    // (A before both heads and C on two arrows: neither has one role)
    expect(roles.roles).toEqual([null, { role: "product", reaction: 1 }, null, { role: "product", reaction: 3 }]);
    expect(roles.said).toEqual([
      "3 reactions: 2 products",
      "1 branched arrow: each head a reaction of its own",
      "1 structure before several heads: draw it once for each, with an arrow of its own",
      "1 structure on two arrows: draw it once for each",
    ]);
  });
});
