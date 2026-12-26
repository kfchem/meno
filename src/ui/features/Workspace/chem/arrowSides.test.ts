/**
 * Which structures each arrow of a scheme takes as its starting materials and its products (chem/atomMap `reactionOf`), against
 * schemes whose answer a chemist reads off the page: each drawn in rows, its structures A, B, C... in the order written, an arrow's
 * reaction said "A > B". The set around a drawn scheme (workflow/schemeRoles) and what a conversation reads of an arrow
 * (conversation/tools) say the same; and a reaction file written of one step alone (chem/reactionFile) has as many on each side.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { inScope } from "../conversation/scope";
import { readOne } from "../conversation/tools";
import { createWorkspaceDocument, emptyWorkspaceDocument, setAtomMap, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Arrow, Model, Plus } from "../store/types";
import { noting } from "../utils/readNotes";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { schemeRoles } from "../workflow/schemeRoles";
import { keptMap, mapMadeSaid, mapStanding, reactionOf, structuresNamed } from "./atomMap";
import type { HowTaken } from "../../../../lib/chem/arrowSides";
import { reactionForSmiles } from "./reactionFile";
import { drawnAt, heldMap } from "./testdata/reactionStep";

type Page = { model: Model; arrows: Arrow[]; pluses: Plus[] };
/** What a row holds, from its start: a structure by its SMILES; an arrow, so many bonds long; a "+", midway between the two beside it; a space of so many bonds more. */
type Item = string | { arrow: number; kind?: Arrow["kind"]; heads?: Arrow["heads"]; over?: string; under?: string } | "+" | { space: number };
type Row = { items: Item[]; /** The row's height, in bonds, up. */ y?: number; /** Where it starts, in bonds. */ x?: number; /** Which way it runs: -1, from right to left. */ way?: 1 | -1; /** From an arrow's end to the structure beside it, in bonds. */ gap?: number; /** Between two structures, in bonds. */ beside?: number };

/** A page of rows: its structures' atoms numbered from 1, 101, 201 and so on in the order written - A, B, C - each arrow's reagents (over it, then under) after it; its arrows from 1. */
function pageOf(...rows: Row[]): Page {
  const page: Page = { model: { atoms: [], bonds: [] }, arrows: [], pluses: [] };
  let next = 0;
  const put = (smiles: string, place: (m: Model) => { x: number; y: number }) => {
    const m = drawnAt(fromSmiles(smiles), 1 + 100 * next++, 0, 0);
    const by = place(m);
    page.model.atoms.push(...m.atoms.map((a) => ({ ...a, x: a.x + by.x, y: a.y + by.y })));
    page.model.bonds.push(...m.bonds);
  };
  const span = (m: Model, axis: "x" | "y") => [Math.min(...m.atoms.map((a) => a[axis])), Math.max(...m.atoms.map((a) => a[axis]))];
  for (const { items, y = 0, x: start = 0, way = 1, gap = 1, beside = 2 } of rows) {
    let x = start * L;
    let last: "structure" | "arrow" | null = null;
    for (const it of items) {
      if (it === "+") page.pluses.push({ id: 5000 + page.pluses.length, x: x + (way * beside * L) / 2, y: y * L });
      else if (typeof it === "string") {
        if (last) x += way * (last === "arrow" ? gap : beside) * L;
        put(it, (m) => {
          const [lo, hi] = span(m, "x");
          const by = { x: way > 0 ? x - lo : x - hi, y: y * L };
          x += way * (hi - lo);
          return by;
        });
        last = "structure";
      } else if ("space" in it) x += way * it.space * L;
      else {
        if (last) x += way * gap * L;
        const { arrow, over, under, ...form } = it;
        page.arrows.push({ id: page.arrows.length + 1, x: x + (way * arrow * L) / 2, y: y * L, angle: way > 0 ? 0 : Math.PI, length: arrow * L, ...form });
        const middle = x + (way * arrow * L) / 2;
        // (a reagent's nearest atom a bond from the arrow's line)
        if (over) put(over, (m) => ({ x: middle, y: (y + 1) * L - span(m, "y")[0] }));
        if (under) put(under, (m) => ({ x: middle, y: (y - 1) * L - span(m, "y")[1] }));
        x += way * arrow * L;
        last = "arrow";
      }
    }
  }
  return page;
}

/** A page drawn freely: each structure by its SMILES with its middle where given (in bonds), lettered A, B, C in the order written; arrows from tail to point, from 1; "+" signs. */
function drawn(structures: [smiles: string, x: number, y: number][], arrows: [x0: number, y0: number, x1: number, y1: number, form?: Pick<Arrow, "kind" | "heads">][], pluses: [number, number][] = []): Page {
  const models = structures.map(([smiles, x, y], i) => {
    const m = drawnAt(fromSmiles(smiles), 1 + 100 * i, 0, 0);
    const middle = (axis: "x" | "y") => (Math.min(...m.atoms.map((a) => a[axis])) + Math.max(...m.atoms.map((a) => a[axis]))) / 2;
    const [mx, my] = [middle("x"), middle("y")];
    return { atoms: m.atoms.map((a) => ({ ...a, x: a.x - mx + x * L, y: a.y - my + y * L })), bonds: m.bonds };
  });
  return {
    model: { atoms: models.flatMap((m) => m.atoms), bonds: models.flatMap((m) => m.bonds) },
    arrows: arrows.map(([x0, y0, x1, y1, form], i) => ({ id: i + 1, x: ((x0 + x1) / 2) * L, y: ((y0 + y1) / 2) * L, angle: Math.atan2(y1 - y0, x1 - x0), length: Math.hypot(x1 - x0, y1 - y0) * L, ...form })),
    pluses: pluses.map(([x, y], i) => ({ id: 5000 + i, x: x * L, y: y * L })),
  };
}

const letter = (id: number) => String.fromCharCode(65 + Math.floor((id - 1) / 100));
const letters = (sides: { reactants: number[][]; products: number[][] }) => {
  const side = (pieces: number[][]) => pieces.map((ids) => [...new Set(ids.map(letter))].sort().join("")).sort().join(" + ");
  return `${side(sides.reactants)} > ${side(sides.products)}`;
};
/** What each arrow of the page takes. */
const taken = (p: Page) => p.arrows.map((a) => letters(reactionOf(p.model, a, p.pluses, p.arrows)));

const [ESTER, ACID, CHLORIDE, AMIDE] = ["COC(=O)c1ccccc1", "OC(=O)c1ccccc1", "ClC(=O)c1ccccc1", "CCNC(=O)c1ccccc1"];
const [KETONE, ALCOHOL] = ["CC(=O)c1ccccc1", "CC(O)c1ccccc1"];

describe("an arrow's starting materials and products: a scheme in one row", () => {
  it("methyl benzoate, the acid, the acid chloride, four bonds apart or nearer: the first arrow's product is the acid alone, and the acid is the second's starting material", () => {
    for (const gap of [1, 0.9, 0.7]) expect(taken(pageOf({ items: [ESTER, { arrow: 2 }, ACID, { arrow: 2 }, CHLORIDE], gap })), `${gap}`).toEqual(["A > B", "B > C"]);
  });

  it("A -> B + R -> C: R is the second arrow's starting material and not the first's product - with a plus or without", () => {
    expect(taken(pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE, "+", "CCN", { arrow: 2.5 }, AMIDE] }))).toEqual(["A > B", "B + C > D"]);
    expect(taken(pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE, "CCN", { arrow: 2.5 }, AMIDE] }))).toEqual(["A > B", "B + C > D"]);
  });

  it("the last step's products are all its own: A -> B -> C + D", () => {
    expect(taken(pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE, { arrow: 2.5 }, AMIDE, "+", "Cl"] }))).toEqual(["A > B", "B > C + D"]);
  });

  it("two arrows with nothing drawn between them: neither takes what is beyond the other", () => {
    expect(taken(pageOf({ items: [ACID, { arrow: 1 }, { arrow: 1 }, CHLORIDE], gap: 0.5 }))).toEqual(["A > ", " > B"]);
  });
});

describe("an arrow's starting materials and products: a scheme in several rows", () => {
  it("two rows 4, 5, 6 and 7 bonds apart are two reactions", () => {
    for (const pitch of [4, 5, 6, 7])
      expect(taken(pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE] }, { items: [KETONE, { arrow: 2.5 }, ALCOHOL], y: -pitch })), `${pitch}`).toEqual(["A > B", "C > D"]);
  });

  it("two rows mapped are numbered each from 1, not one row on from the other", () => {
    const p = pageOf({ items: [KETONE, { arrow: 2.5 }, ALCOHOL] }, { items: ["O=Cc1ccccc1", { arrow: 2.5 }, "OCc1ccccc1"], y: -5 });
    let d: WorkspaceDocument = { ...emptyWorkspaceDocument(), model: p.model, arrows: p.arrows, nextId: 10_000 };
    // (each atom after an arrow paired with the one its SMILES writes in the same place)
    for (const a of p.arrows) {
      const { reactants, products } = reactionOf(d.model, a, d.pluses, d.arrows);
      const [before, after] = [reactants.flat(), products.flat()];
      d = setAtomMap(d, a.id, { ...heldMap(d.model, before, after, new Map(after.map((id, i) => [id, before[i]]))), shown: true });
    }
    const numbers = (of: string) => d.model.atoms.filter((a) => letter(a.id) === of && a.el !== "H").map((a) => a.map);
    for (const of of ["A", "B"]) expect(numbers(of), of).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const of of ["C", "D"]) expect(numbers(of), of).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("two rows of three, the second set in: each arrow has the structures of its own row", () => {
    for (const x of [0, 2, 4, 6, 8])
      expect(taken(pageOf({ items: [ESTER, { arrow: 2 }, ACID, { arrow: 2 }, CHLORIDE] }, { items: [KETONE, { arrow: 2 }, ALCOHOL, { arrow: 2 }, "CCc1ccccc1"], y: -5, x })), `${x}`).toEqual(["A > B", "B > C", "D > E", "E > F"]);
  });

  it("a second row that runs from right to left, under the first", () => {
    const width = 22;
    expect(taken(pageOf({ items: [ESTER, { arrow: 2 }, ACID, { arrow: 2 }, CHLORIDE] }, { items: [KETONE, { arrow: 2 }, ALCOHOL, { arrow: 2 }, "CCc1ccccc1"], y: -5, x: width, way: -1 }))).toEqual(["A > B", "B > C", "D > E", "E > F"]);
  });

  it("one turned down at the end of its row and run back: the arrow down takes the last of one row and the first of the next", () => {
    const p = pageOf({ items: [ESTER, { arrow: 2 }, ACID] }, { items: [CHLORIDE, { arrow: 2 }, AMIDE], y: -8, x: 14, way: -1 });
    const middle = (of: string) => {
      const xs = p.model.atoms.filter((a) => letter(a.id) === of).map((a) => a.x);
      return (Math.min(...xs) + Math.max(...xs)) / 2;
    };
    p.arrows.push({ id: 9, x: middle("B"), y: -4 * L, angle: -Math.PI / 2, length: 2.5 * L });
    expect(taken(p)).toEqual(["A > B", "C > D", "B > C"]);
  });

  it("reagents over and under the arrows, in the room between two rows, are on neither side of any arrow", () => {
    for (const x of [0, 3, 6])
      expect(taken(pageOf({ items: [ACID, { arrow: 3, over: "CO", under: "CN" }, CHLORIDE] }, { items: [KETONE, { arrow: 3, over: "CS", under: "CF" }, ALCOHOL], y: -6, x })), `${x}`).toEqual(["A > D", "E > H"]);
  });
});

describe("an arrow's starting materials and products: arrows between the same structures, and arrows that share one", () => {
  // (each structure here is a benzene ring with a group or two: some four bonds wide and two high)
  it("two arrows from A to B - other conditions, or one crossed out - three bonds apart and more: each has both", () => {
    for (const form of [undefined, { kind: "noReaction" as const }])
      for (const off of [1, 3, 4]) expect(taken(drawn([[ACID, 0, 0], [CHLORIDE, 9, 0]], [[3, 0, 6, 0], [3, -off, 6, -off, form]])), `${off}`).toEqual(["A > B", "A > B"]);
    expect(taken(drawn([[ACID, 0, 0], [CHLORIDE, 9, 0]], [[3, 3, 6, 3], [3, 0, 6, 0], [3, -3, 6, -3]]))).toEqual(["A > B", "A > B", "A > B"]);
  });

  it("one starting material over the other, and an equilibrium drawn as two arrows, or two arrows close together: each has both", () => {
    const stacked: Parameters<typeof drawn>[0] = [[CHLORIDE, 0, 2], ["CCN", 0, -2], [AMIDE, 10, 0]];
    expect(taken(drawn(stacked, [[3, 0.3, 6, 0.3], [6, -0.3, 3, -0.3]]))).toEqual(["A + B > C", "C > A + B"]);
    expect(taken(drawn(stacked, [[3, 1, 6, 1], [3, -1, 6, -1]]))).toEqual(["A + B > C", "A + B > C"]);
    expect(taken(drawn(stacked, [[3, 0, 6, 0], [3, -1.5, 6, -1.5, { kind: "noReaction" }]]))).toEqual(["A + B > C", "A + B > C"]);
  });

  it("two arrows out of A and B in a row, with no plus: both start from both", () => {
    const row: Parameters<typeof drawn>[0] = [["CCN", -5, 0], [CHLORIDE, 0, 0]];
    expect(taken(drawn([...row, [AMIDE, 9, 5], [ACID, 9, -5]], [[3, 0.5, 6, 3.5], [3, -0.5, 6, -3.5]]))).toEqual(["A + B > C", "A + B > D"]);
    expect(taken(drawn([...row, [AMIDE, 9, 0]], [[3, 0, 6, 0], [3, -1.5, 6, -1.5, { kind: "noReaction" }]]))).toEqual(["A + B > C", "A + B > C"]);
  });

  it("two rows into one arrow: it has the product of each", () => {
    for (const plus of [[], [[10, 0]]] as [number, number][][])
      expect(taken(drawn([[ESTER, 0, 2.5], [ACID, 10, 2.5], [KETONE, 0, -2.5], [ALCOHOL, 10, -2.5], [AMIDE, 21, 0]], [[3.2, 2.5, 6.5, 2.5], [3.2, -2.5, 6.5, -2.5], [14, 0, 17, 0]], plus))).toEqual(["A > B", "C > D", "B + D > E"]);
  });

  it("two arrows apart from each other into one product, each from its own", () => {
    expect(taken(drawn([[ESTER, 0, 4], [CHLORIDE, 0, -4], [ACID, 10, 0]], [[3.2, 3.5, 6.5, 1], [3.2, -3.5, 6.5, -1]]))).toEqual(["A > C", "B > C"]);
  });

  it("a second product joined by a plus stays its own arrow's where the next row's arrow starts farther on", () => {
    for (const y of [-4.5, -5.5])
      expect(taken(drawn([[ESTER, 2, 0], [ACID, 12, 0], ["CO", 17, 0], [KETONE, 4, y], ["CCN", 10, y], ["NCC", 15, y], [ALCOHOL, 27, y]], [[5, 0, 9, 0], [19, y, 23, y]], [[15.2, 0], [7.5, y], [12.6, y]]))).toEqual(["A > B + C", "D + E + F > G"]);
  });

  it("a line with no head takes nothing: one ruled under a scheme leaves it as it was", () => {
    const scheme: Parameters<typeof drawn>[0] = [[CHLORIDE, 0, 0], ["CCN", 1, -4], [AMIDE, 10, 0]];
    expect(taken(drawn(scheme, [[3, 0, 6, 0]]))).toEqual(["A + B > C"]);
    expect(taken(drawn(scheme, [[3, 0, 6, 0], [-4, -6, 14, -6, { heads: 0 }]]))[0]).toBe("A + B > C");
  });
});

it("a structure is read whole: a haptic bond's ring with its metal, atoms in one bracket", () => {
  const p = drawn([[ACID, 0, 0], [CHLORIDE, 9, 0], ["CCN", 9, -9]], [[3, 0, 6, 0]]);
  expect(taken(p)).toEqual(["A > B"]);
  const inBracket = new Set([p.model.atoms.find((a) => letter(a.id) === "B")!.id, p.model.atoms.find((a) => letter(a.id) === "C")!.id]);
  const bracket = { ...p.model, atoms: p.model.atoms.map((a) => (inBracket.has(a.id) ? { ...a, sgroups: [{ id: 1 }] } : a)) } as Model;
  expect(taken({ ...p, model: bracket })).toEqual(["A > BC"]);
  const haptic = { ...p.model, bonds: [...p.model.bonds, { id: 9000, a: 101, b: 102, order: 1 as const, endpoints: [201, 202] }] } as Model;
  expect(taken({ ...p, model: haptic })).toEqual(["A > BC"]);
});

it("a page of a hundred arrows is read against its structures once", () => {
  const rows = Array.from({ length: 50 }, (_, i): Row => ({ items: [ESTER, { arrow: 2 }, ACID, { arrow: 2 }, CHLORIDE], y: -6 * i }));
  const p = pageOf(...rows);
  let asked = 0;
  const model = { bonds: p.model.bonds, get atoms() { asked++; return p.model.atoms; } } as Model;
  expect(p.arrows.map((a) => letters(reactionOf(model, a, p.pluses, p.arrows)).length)).toEqual(p.arrows.map(() => "A > B".length));
  // (its atoms gone through a few times for the page, not for each arrow)
  expect(asked).toBeLessThan(10);
});

describe("a dense page is read in steps that grow as its arrows times its structures, and not much faster", () => {
  /** The distances and directions worked out while every arrow of a page is read. */
  const steps = (p: Page, structures: number) => {
    const { hypot, cos } = Math;
    let asked = 0;
    Math.hypot = (...of) => (asked++, hypot(...of));
    Math.cos = (of) => (asked++, cos(of));
    try {
      for (const a of p.arrows) reactionOf(p.model, a, p.pluses, p.arrows);
    } finally {
      Object.assign(Math, { hypot, cos });
    }
    return { asked, each: asked / (p.arrows.length * structures) };
  };

  it("rows of many steps, close under one another, a reagent over each arrow: four times the arrows and four times the structures, sixteen times the steps", () => {
    const rows = (n: number) => {
      const step = [ESTER, "CCN", { arrow: 2.67, over: "CCN" }];
      return steps(pageOf(...Array.from({ length: n }, (_, i): Row => ({ items: Array.from({ length: n }, () => step).flat(), y: -4.5 * i, gap: 0.8, beside: 1.5 }))), 3 * n * n);
    };
    const [small, large] = [rows(4), rows(8)];
    expect(large.asked / small.asked).toBeLessThan(20);
    expect(Math.max(small.each, large.each)).toBeLessThan(50);
  });

  it("columns so close that every arrow could stand on from half the others", () => {
    const heap = (n: number) => {
      const at = Array.from({ length: n }, (_, i) => -1.2 * i);
      return steps(drawn(at.flatMap((y): [string, number, number][] => [["CCN", 0, y], ["CCN", 9, y], ["CO", 12, y], ["CO", 15, y]]), at.flatMap((y, i): [number, number, number, number][] => (i % 2 ? [[2, y, 7, y], [17, y, 21, y]] : []))), 4 * n);
    };
    const [small, large] = [heap(10), heap(40)];
    // (four times the arrows and four times the structures; every pair of structures asked of every arrow would be sixty-four times the steps)
    expect(large.asked / small.asked).toBeLessThan(32);
    expect(Math.max(small.each, large.each)).toBeLessThan(100);
  });
});

describe("a structure as near one arrow as another, with no plus to say whose it is", () => {
  // (E stands midway between the two rows, under A and over C)
  const rows = (plus = false) => {
    const p = pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE] }, { items: [KETONE, { arrow: 2.5 }, ALCOHOL], y: -9 }, { items: ["CCN"], y: -4.5, x: 1.5 });
    const box = (of: string) => {
      const ys = p.model.atoms.filter((a) => letter(a.id) === of).map((a) => a.y);
      return { lo: Math.min(...ys), hi: Math.max(...ys) };
    };
    return plus ? { ...p, pluses: [{ id: 5000, x: 2.5 * L, y: (box("A").lo + box("E").hi) / 2 }] } : p;
  };
  const left = (p: Page) => p.arrows.map((a) => reactionOf(p.model, a, p.pluses, p.arrows).left.map((ids) => letter(ids[0])).join(""));

  it("is taken by neither, and is given as left, to be said", () => {
    expect(taken(rows())).toEqual(["A > B", "C > D"]);
    expect(left(rows())).toEqual(["E", "E"]);
  });

  it("a conversation that reads either arrow is told of it, apart from the arrow's own; and a set says it", () => {
    const p = rows();
    const doc = { ...emptyWorkspaceDocument(), ...p };
    for (const { id } of p.arrows) {
      const { thisArrowsOrAnothers } = readOne(doc, inScope(doc, { page: true }), "arrow", id) as { thisArrowsOrAnothers?: string[] };
      expect(thisArrowsOrAnothers?.map((ref) => letter(Number(ref.split(":")[1])))).toEqual(["E"]);
    }
    const structures = ["A", "B", "C", "D", "E"].map((of) => p.model.atoms.filter((x) => letter(x.id) === of).map((x) => x.id));
    expect(schemeRoles(doc, { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 }, structures)!.said).toContain("1 structure that could be one arrow's or another's: join it to its own with a plus");
  });

  it("a plus says whose it is: that arrow's, and nothing is left", () => {
    expect(taken(rows(true))).toEqual(["A + E > B", "C > D"]);
    expect(left(rows(true))).toEqual(["", ""]);
  });

  it("nothing is left of the schemes read above, nor where one arrow stands alone", () => {
    for (const p of [
      pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE, "+", "CCN", { arrow: 2.5 }, AMIDE] }),
      pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE] }, { items: [KETONE, { arrow: 2.5 }, ALCOHOL], y: -5 }),
      pageOf({ items: [CHLORIDE, "CCN", { arrow: 2.5 }, AMIDE] }),
    ])
      expect(left(p).join("")).toBe("");
  });
});

/** What an arrow leaves out, by letters: the drawing gives it to no one arrow (`left`), or the next step has it, that this one may have made (`either`). */
const said = (p: Page) =>
  p.arrows.map((a) => {
    const { left, either } = reactionOf(p.model, a, p.pluses, p.arrows);
    const of = (side: number[][]) => side.map((ids) => letter(ids[0])).sort().join("");
    return [...(left.length ? [`left ${of(left)}`] : []), ...(either.length ? [`either ${of(either)}`] : [])].join(", ");
  });

describe("drawn by hand: every structure, arrow and plus moved a little, the answer the same", () => {
  /** Each thing of a page moved by itself, up to `by` bonds any way: the same moves for the same `seed`. */
  const nudged = (p: Page, by: number, seed: number): Page => {
    let s = seed;
    const some = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const move = () => {
      const [turn, off] = [2 * Math.PI * some(), by * L * Math.sqrt(some())];
      return { x: off * Math.cos(turn), y: off * Math.sin(turn) };
    };
    const moved = <T extends { x: number; y: number }>(of: T, m = move()): T => ({ ...of, x: of.x + m.x, y: of.y + m.y });
    const whole = new Map<number, { x: number; y: number }>();
    const of = (id: number) => {
      const k = Math.floor((id - 1) / 100);
      if (!whole.has(k)) whole.set(k, move());
      return whole.get(k)!;
    };
    return { model: { ...p.model, atoms: p.model.atoms.map((a) => moved(a, of(a.id))) }, arrows: p.arrows.map((a) => moved(a)), pluses: p.pluses.map((q) => moved(q)) };
  };
  const [SILYL_CHLORIDE, SILYL_ETHER, PHOSPHINE, BASE] = ["CC(C)(C)[Si](C)(C)Cl", "CC(C)(C)[Si](C)(C)OC(C)c1ccccc1", "c1ccc(cc1)P(c1ccccc1)c1ccccc1", "CCN(CC)CC"];
  const schemes: Record<string, { rows: (arrow: number) => Row[]; answer: string[] }> = {
    "no reagents": { rows: (arrow) => [{ items: [ESTER, { arrow }, ACID, { arrow }, CHLORIDE, "+", "CCN", { arrow }, AMIDE] }], answer: ["A > B", "B > C", "C + D > E"] },
    "reagents over and under": {
      rows: (arrow) => [{ items: [ESTER, { arrow, over: "O", under: "CO" }, ACID, { arrow, over: "O=S(Cl)Cl", under: "CN(C)C=O" }, CHLORIDE, "+", "CCN", { arrow, over: BASE }, AMIDE] }],
      answer: ["A > D", "D > G", "G + H > J"],
    },
    "what goes in and what comes out beside them": {
      rows: (arrow) => [{ items: [ESTER, "+", "O", { arrow }, ACID, "+", "CO", { arrow, over: "O=S(Cl)Cl" }, CHLORIDE, "+", "CCN", { arrow, under: BASE }, AMIDE, "+", "Cl"] }],
      answer: ["A + B > C + D", "C > F", "F + G > I + J"],
    },
    "wide reagents over arrows of a common length": { rows: (arrow) => [{ items: [KETONE, { arrow, over: PHOSPHINE }, ALCOHOL, { arrow, over: SILYL_CHLORIDE, under: BASE }, SILYL_ETHER, { arrow, over: PHOSPHINE }, ALCOHOL] }], answer: ["A > C", "C > F", "F > H"] },
    "two rows": {
      rows: (arrow) => [
        { items: [ACID, { arrow, over: "O=S(Cl)Cl" }, CHLORIDE, "+", "CCN", { arrow, under: "CCO" }, AMIDE] },
        { items: [KETONE, { arrow, over: "CO" }, ALCOHOL, { arrow, over: SILYL_CHLORIDE }, SILYL_ETHER], y: -7.5 },
      ],
      answer: ["A > C", "C + D > F", "G > I", "I > K"],
    },
  };
  for (const [name, { rows, answer }] of Object.entries(schemes))
    it(`${name}: 200 pages, up to 0.2 bond, left to right and right to left`, () => {
      for (const way of [1, -1] as const)
        for (const arrow of [2.67, 5]) {
          const p = pageOf(...rows(arrow).map((r) => ({ ...r, way })));
          expect(taken(p)).toEqual(answer);
          expect(said(p).join("")).toBe("");
          for (let seed = 1; seed <= 50; seed++) {
            const by = nudged(p, 0.2, seed);
            expect([way, arrow, seed, taken(by), said(by).join("")]).toEqual([way, arrow, seed, answer, ""]);
          }
        }
    });

  it("the second arrow a thousandth of a bond lower than the first, or higher, its reagent over it: still the second's", () => {
    const p = pageOf({ items: [ESTER, { arrow: 4 }, ACID, { arrow: 4, over: "CCN" }, CHLORIDE] });
    for (const by of [-0.001, 0, 0.001]) expect(taken({ ...p, arrows: p.arrows.map((a, k) => (k ? { ...a, y: a.y + by * L } : a)) })).toEqual(["A > B", "B > D"]);
  });
});

describe("a structure drawn close to another arrow's reagent", () => {
  it("is not joined to it: a silyl chloride over an arrow of the usual length, a phosphine over one of five bonds", () => {
    for (const gap of [0.5, 1, 1.5]) {
      expect(taken(pageOf({ items: [KETONE, { arrow: 2.67 }, ALCOHOL, { arrow: 2.67, over: "CC(C)(C)[Si](C)(C)Cl" }, "CC(C)(C)[Si](C)(C)OC(C)c1ccccc1"], gap }))).toEqual(["A > B", "B > D"]);
      expect(taken(pageOf({ items: [ESTER, { arrow: 5 }, ACID, { arrow: 5, over: "c1ccc(cc1)P(c1ccccc1)c1ccccc1" }, CHLORIDE], gap }))).toEqual(["A > B", "B > D"]);
    }
  });

  it("a salt's ions stay one, told by charges that add up to nothing: a step's product, with a reagent over the next arrow", () => {
    // (B sodium benzoate's anion, E its Na+ close over the O-; C over the second arrow, near both)
    const row = pageOf({ items: [ESTER, { arrow: 4 }, ACID, { arrow: 4, over: "c1ccc(cc1)P(c1ccccc1)c1ccccc1" }, CHLORIDE], gap: 0.7 });
    const atoms = row.model.atoms.map((a) => (a.id === 101 ? { ...a, charge: -1 } : a));
    const o = atoms.find((a) => a.id === 101)!;
    const sodium = { ...o, id: 401, el: "Na", charge: 1, y: o.y + 0.9 * L };
    expect(taken({ ...row, model: { ...row.model, atoms: [...atoms, sodium] } })).toEqual(["A > BE", "BE > D"]);
    // (without a charge it is a structure of its own, and the drawing does not make it the acid's)
    const { charge: _, ...bare } = sodium;
    expect(taken({ ...row, model: { ...row.model, atoms: [...atoms, bare] } })[0]).not.toContain("BE");
  });
});

describe("a structure between two steps: which one it is of, by the atoms drawn", () => {
  const W = "CO";
  it("a by-product after a plus is the first step's, where the next does not need it", () => {
    for (const way of [1, -1] as const) {
      expect(taken(pageOf({ items: [ESTER, "+", "CCN", { arrow: 3 }, AMIDE, "+", W, { arrow: 3 }, "CCNCc1ccccc1"], way }))).toEqual(["A + B > C + D", "C > E"]);
      // (with the arrow of the step written with its reagent: what is over it went in too)
      expect(taken(pageOf({ items: [ACID, { arrow: 3, over: "O=S(Cl)Cl" }, CHLORIDE, "+", "O=S=O", { arrow: 3 }, KETONE], way }))).toEqual(["A > C + D", "C > E"]);
    }
  });

  it("what the next step needs, and the first could not have made, is the next's", () => {
    expect(taken(pageOf({ items: [ACID, { arrow: 3 }, CHLORIDE, "+", "CCN", { arrow: 3 }, AMIDE] }))).toEqual(["A > B", "B + C > D"]);
    // (and more of what went in is for the next)
    expect(taken(pageOf({ items: [CHLORIDE, "+", "CCN", { arrow: 3 }, AMIDE, "+", "CCN", { arrow: 3 }, KETONE] }))).toEqual(["A + B > C", "C + D > E"]);
    // (nor is what stands in the row below, under the first arrow, one of its reagents, that the next's could be made of)
    const upper: Row = { items: [ESTER, "+", "CCN", { arrow: 4.5 }, AMIDE, "+", "CCO", { arrow: 4.5 }, "CC(C)CC(=O)O"] };
    expect(taken(pageOf(upper, { items: [KETONE, { arrow: 3 }, "c1ccc(cc1)P(c1ccccc1)c1ccccc1"], y: -6 })).slice(0, 2)).toEqual(taken(pageOf(upper)));
    expect(taken(pageOf(upper))).toEqual(["A + B > C", "C + D > E"]);
  });

  it("where the first could have made it and the next needs it, the next has it, and the first says so - once drawn under its product with a plus, it is the first's", () => {
    // (methanol from the ester's hydrolysis, or for the acid's esterification)
    const p = pageOf({ items: [ESTER, "+", "O", { arrow: 3 }, ACID, "+", W, { arrow: 3 }, ESTER] });
    expect(taken(p)).toEqual(["A + B > C", "C + D > E"]);
    expect(said(p)).toEqual(["either D", ""]);
    const read = drawn([[ESTER, 0, 0], [ACID, 9, 0], [W, 9, -3.4], [ESTER, 18, 0]], [[3, 0, 6, 0], [12, 0, 15, 0]], [[9, -2.4]]);
    expect(taken(read)).toEqual(["A > B + C", "B > D"]);
    expect(said(read).join("")).toBe("");
  });

  it("everyday schemes, each way along the row", () => {
    const [AMINE, BOC_AMINE, BENZYLAMIDE] = ["NCc1ccccc1", "CC(C)(C)OC(=O)NCc1ccccc1", "O=C(NCc1ccccc1)c1ccccc1"];
    const arrow = { arrow: 3 };
    const known: Record<string, [Item[], string[]]> = {
      "an acid chloride and an amine, the hydrogen chloride drawn, then the amide reduced": [[CHLORIDE, "+", "CCN", arrow, AMIDE, "+", "Cl", arrow, "CCNCc1ccccc1"], ["A + B > C + D", "C > E"]],
      "an ester's hydrolysis, the methanol drawn, then the acid chloride": [[ESTER, "+", "O", arrow, ACID, "+", "CO", { arrow: 3, over: "O=S(Cl)Cl" }, CHLORIDE], ["A + B > C + D", "C > F"]],
      "an ester made from the acid chloride, then hydrolysed with the water drawn": [[CHLORIDE, "+", "CO", arrow, ESTER, "+", "O", arrow, ACID], ["A + B > C", "C + D > E"]],
      "a Boc group put on, taken off with hydrogen chloride, then a coupling": [[AMINE, arrow, BOC_AMINE, arrow, AMINE, "+", ACID, arrow, BENZYLAMIDE], ["A > B", "B > C", "C + D > E"]],
      "a Boc group taken off with hydrogen chloride drawn beside it, then a coupling": [[BOC_AMINE, "+", "Cl", arrow, AMINE, "+", ACID, arrow, BENZYLAMIDE], ["A + B > C", "C + D > E"]],
      "a Boc group put on with the anhydride drawn, then hydrogen chloride": [[AMINE, "+", "CC(C)(C)OC(=O)OC(=O)OC(C)(C)C", arrow, BOC_AMINE, "+", "Cl", arrow, AMINE], ["A + B > C", "C + D > E"]],
      "a halide exchanged, the salt drawn, then an amine": [["ClCc1ccccc1", "+", "[Na]I", arrow, "ICc1ccccc1", "+", "[Na]Cl", arrow, "CNCc1ccccc1"], ["A + B > C + D", "C > E"]],
      "a hydride before the arrow it is used at": [[ESTER, arrow, "O=Cc1ccccc1", "+", "[Na][BH4]", arrow, "OCc1ccccc1"], ["A > B", "B + C > D"]],
    };
    for (const [name, [items, answer]] of Object.entries(known))
      for (const way of [1, -1] as const) {
        const p = pageOf({ items, way });
        expect([taken(p), said(p).join("")], `${name}, ${way}`).toEqual([answer, ""]);
      }
  });

  it("what the next step takes in may be written before what the first gives: its product is read past it, and it is said", () => {
    for (const way of [1, -1] as const) {
      const p = pageOf({ items: [ACID, { arrow: 3 }, "CCN", "+", CHLORIDE, { arrow: 3 }, AMIDE], way });
      expect([taken(p), said(p)]).toEqual([["A > C", "B + C > D"], ["either B", ""]]);
    }
  });

  it("a doubt is said once, at the arrow after which it stands, and not again of what follows from it", () => {
    // (the water of the esterification, or for the hydrolysis, whose methanol is told whichever it was)
    const p = pageOf({ items: [ACID, "+", W, { arrow: 3 }, ESTER, "+", "O", { arrow: 3 }, ACID, "+", "CCN", { arrow: 3 }, AMIDE] });
    expect(taken(p)).toEqual(["A + B > C", "C + D > E", "E + F > G"]);
    expect(said(p)).toEqual(["either D", "", ""]);
    // (a salt of doubt before the first arrow of two: the acid's alkylation gives its acid all the same)
    const q = pageOf({ items: [CHLORIDE, "+", W, { arrow: 3 }, ESTER, "+", "Cl", { arrow: 3 }, ACID, "+", W, { arrow: 3 }, ESTER] });
    expect(said(q).filter((of) => of.includes("D"))).toEqual(["either D"]);
  });

  it("a scheme down the page: a by-product beside the product with a plus is that step's, and without one it is said", () => {
    const down = (plus: boolean) => drawn([[ACID, 0, 0], [ESTER, 0, -9], ["O", 5, -9], [ACID, 0, -18]], [[0, -2.5, 0, -6.5], [0, -11.5, 0, -15.5]], plus ? [[3.6, -9]] : []);
    expect(taken(down(true))).toEqual(["A > B + C", "B > D"]);
    expect(said(down(true)).join("")).toBe("");
    expect(taken(down(false))).toEqual(["A > B", "B > D"]);
    expect(said(down(false))).toEqual(["left C", "left C"]);
  });

  it("a water the drawing has no atoms for is not given to either in silence", () => {
    const p = pageOf({ items: [ACID, { arrow: 3 }, ESTER, "+", "O", { arrow: 3 }, ACID] });
    expect(taken(p)).toEqual(["A > B", "B + C > D"]);
    expect(said(p)).toEqual(["either C", ""]);
  });

  it("an equilibrium drawn as two arrows: the arrow and its reverse have the same two sides, a step after it or not", () => {
    for (const apart of [0.4, 0.8])
      for (const on of [false, true]) {
        const p = pageOf({ items: [ACID, "+", W, { arrow: 3 }, ESTER, "+", "O", ...(on ? [{ arrow: 3 }, AMIDE] : [])] });
        const [first, ...rest] = p.arrows;
        const both = [{ ...first, y: (apart / 2) * L }, { ...first, id: 90, y: (-apart / 2) * L, angle: Math.PI }];
        for (const arrows of [[...both, ...rest], [...rest, both[1], both[0]]]) {
          const read = Object.fromEntries(arrows.map((a) => [a.id, letters(reactionOf(p.model, a, p.pluses, arrows))]));
          expect(read).toEqual({ 1: "A + B > C + D", 90: "C + D > A + B", ...(on ? { 2: "C > E" } : {}) });
        }
      }
  });
});

const WAYS = { right: [1, 0], left: [-1, 0], up: [0, 1], down: [0, -1] } as const;
type Way = keyof typeof WAYS;
/** How far a page's structures reach, in bonds: those of the letters given. */
const reach = (p: Page, of: string) => {
  const at = p.model.atoms.filter((a) => of.includes(letter(a.id)));
  const [xs, ys] = [at.map((a) => a.x / L), at.map((a) => a.y / L)];
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
/**
 * A scheme that turns: A, an arrow one way to B, and from B an arrow another way to D. C stands `c` of B, so many bonds `beside` it, a
 * "+" between them or not; each arrow ends `gap` bonds from what it points at, or past C where that is in its way.
 */
function turning([a, b, c, d]: [string, string, string, string], first: Way, next: Way, at: Way, { beside = 2, gap = 1, plus = false } = {}): Page {
  const half = (s: string, way: Way) => {
    const { x0, x1, y0, y1 } = reach(drawn([[s, 0, 0]], []), "A");
    return WAYS[way][0] ? (x1 - x0) / 2 : (y1 - y0) / 2;
  };
  const on = (way: Way, by: number, from: readonly number[] = [0, 0]): [number, number] => [from[0] + WAYS[way][0] * by, from[1] + WAYS[way][1] * by];
  const [toB, fromB] = [half(b, first), half(b, next)];
  const toC = half(b, at) + beside + half(c, at);
  const start = fromB + gap + (at === next ? beside + 2 * half(c, next) : 0);
  return drawn(
    [[a, ...on(first, -(toB + 2 * gap + 3 + half(a, first)))], [b, 0, 0], [c, ...on(at, toC)], [d, ...on(next, start + 3 + gap + half(d, next))]],
    [[...on(first, -(toB + gap + 3)), ...on(first, -(toB + gap))], [...on(next, start), ...on(next, start + 3)]],
    plus ? [on(at, half(b, at) + beside / 2)] : [],
  );
}
/** The page with the structure the first arrow names drawn as its notice says (`how`): by the product with a "+", or the product over the next arrow; the row closed up where it says so. */
function asTold(p: Page): Page {
  const [arrow, next] = p.arrows;
  const read = reactionOf(p.model, arrow, p.pluses, p.arrows);
  const [how, named] = [read.how()[0]!, letter(read.either[0][0])];
  const product = letter(how.instead ? how.instead[0][0] : read.products[0][0]);
  const moved = how.instead ? product : named;
  const [m, b] = [reach(p, moved), reach(p, product)];
  const way = [Math.cos(arrow.angle), Math.sin(arrow.angle)];
  const size = Math.abs(way[0]) * (m.x1 - m.x0) + Math.abs(way[1]) * (m.y1 - m.y0);
  const past = (x: number, y: number) => (x / L - (m.x0 + m.x1) / 2) * way[0] + (y / L - (m.y0 + m.y1) / 2) * way[1] > 0;
  // (closed up: all that stands farther along the row, by the room the one that goes took)
  const shut = <T extends { x: number; y: number }>(s: T): T => (how.gap && past(s.x, s.y) ? { ...s, x: s.x - way[0] * (size + 2) * L, y: s.y - way[1] * (size + 2) * L } : s);
  const kept = p.pluses.filter((s) => Math.hypot(Math.max(m.x0 - s.x / L, 0, s.x / L - m.x1), Math.max(m.y0 - s.y / L, 0, s.y / L - m.y1)) > 1.5).map(shut);
  const arrows = [shut(arrow), shut(next)];
  const middle = (from: { x0: number; x1: number; y0: number; y1: number }) => [(from.x0 + from.x1) / 2, (from.y0 + from.y1) / 2];
  const stays = { ...p, model: { ...p.model, atoms: p.model.atoms.map((a) => (letter(a.id) === moved ? a : shut(a))) } };
  const beside = how.place === "to the left of" ? [-1, 0] : how.place === "to the right of" || how.place === "beside" ? [1, 0] : how.place === "over" ? [0, 1] : [0, -1];
  const by = reach(stays, product);
  const [bx, by0] = middle(by);
  const off = (r: typeof by) => (Math.abs(beside[0]) * (r.x1 - r.x0) + Math.abs(beside[1]) * (r.y1 - r.y0)) / 2;
  const to = how.instead ? [arrows[1].x / L, arrows[1].y / L + 1 + (b.y1 - b.y0) / 2] : [bx + beside[0] * (off(by) + 2 + off(m)), by0 + beside[1] * (off(by) + 2 + off(m))];
  const plus = how.instead ? [] : [{ id: 5900, x: (bx + beside[0] * (off(by) + 1)) * L, y: (by0 + beside[1] * (off(by) + 1)) * L }];
  const from = middle(m);
  const atoms = stays.model.atoms.map((a) => (letter(a.id) === moved ? { ...a, x: a.x + (to[0] - from[0]) * L, y: a.y + (to[1] - from[1]) * L } : a));
  return { model: { ...p.model, atoms }, arrows, pluses: [...kept, ...plus] };
}
const saidOf = (p: Page) => p.arrows.map((a) => reactionOf(p.model, a, p.pluses, p.arrows)).map(({ left, either }) => [...left.map((ids) => `left ${letter(ids[0])}`), ...either.map((ids) => `either ${letter(ids[0])}`)].join());

describe("a scheme that goes round a corner", () => {
  const corners = (["right", "left", "up", "down"] as Way[]).flatMap((first) => (["right", "left", "up", "down"] as Way[]).filter((next) => WAYS[first][0] === 0 !== (WAYS[next][0] === 0)).map((next) => [first, next] as const));

  it("what the next step takes in, drawn on past the product, is the next arrow's alone, whichever way each points; with a plus or without", () => {
    expect(corners.length).toBe(8);
    for (const [first, next] of corners)
      for (const beside of [1.5, 2, 2.5])
        for (const gap of [0.6, 1, 1.5])
          for (const plus of [true, false]) {
            const p = turning([ACID, CHLORIDE, "CCN", AMIDE], first, next, first, { beside, gap, plus });
            expect([taken(p), saidOf(p)], `${first}, ${next}, ${beside}, ${gap}, ${plus}`).toEqual([["A > B", "B + C > D"], ["", ""]]);
          }
  });

  it("a by-product drawn on past the product is the first arrow's alone", () => {
    for (const [first, next] of corners) expect(taken(turning([ESTER, ACID, "CO", CHLORIDE], first, next, first, { plus: true })), `${first}, ${next}`).toEqual(["A > B + C", "B > D"]);
  });

  it("where the atoms do not say, the next arrow has it and the first says so, and what it says to draw is then read so", () => {
    for (const [first, next] of corners)
      for (const at of [first, next])
        for (const plus of [true, false]) {
          const p = turning([ESTER, ACID, "CO", ESTER], first, next, at, { plus });
          const what = `${first}, ${next}, methanol ${at}, ${plus}`;
          expect([taken(p), saidOf(p)], what).toEqual([["A > B", "B + C > D"], ["either C", ""]]);
          const drawnSo = asTold(p);
          expect([taken(drawnSo), saidOf(drawnSo)], `${what}, as told`).toEqual([["A > B + C", "B > D"], ["", ""]]);
        }
  });
});

describe("a salt drawn as two ions more than a bond apart, where the scheme turns a corner", () => {
  // (sodium benzoate, its ions 2.4 bonds apart, the HCl of the next step on past them; that step's arrow at right angles from the salt)
  const turned = (up: 1 | -1, on: 1 | -1, plus: boolean, from: number) => {
    const row: [string, number, number][] = [[ESTER, 2.2, 0], ["[OH-]", 6.3, 0], ["[Na+]", 9.1, 0], ["[O-]C(=O)c1ccccc1", 16.9, 0], ["[Na+]", 21.05, 0], ["Cl", 23, 0], [ACID, from, 9], ["[Cl-]", from + 3.7, 9], ["[Na+]", from + 6.5, 9]];
    const p = drawn(row.map(([of, x, y]) => [of, x * on, y * up]), [[10.1 * on, 0, 14.1 * on, 0], [from * on, 2.5 * up, from * on, 6.5 * up]], plus ? [[5.3 * on, 0], [22 * on, 0], [(from + 2.7) * on, 9 * up]] : []);
    // (each ion's charge on the atom written first)
    const charges = new Map(row.flatMap(([of], i) => (of.startsWith("[") ? [[1 + 100 * i, of.includes("+") ? 1 : -1]] : [])));
    return { ...p, model: { ...p.model, atoms: p.model.atoms.map((a) => (charges.has(a.id) ? { ...a, charge: charges.get(a.id) } : a)) } };
  };

  it("both ions are the first arrow's product and the second's starting material, and so is the acid beside them the second's", () => {
    for (const up of [-1, 1] as const)
      for (const on of [1, -1] as const)
        for (const plus of [true, false])
          for (const from of [16.9, 18.1, 19.1]) {
            const p = turned(up, on, plus, from);
            expect([taken(p), saidOf(p)], `${up}, ${on}, ${plus}, ${from}`).toEqual([["A + B + C > D + E", "D + E + F > G + H + I"], ["", ""]]);
          }
  });
});

/** A page with a charge on each ion, by its letter, on the atom written first. */
const charged = (p: Page, charges: Record<string, number>): Page => ({ ...p, model: { ...p.model, atoms: p.model.atoms.map((a) => (a.id % 100 === 1 && charges[letter(a.id)] ? { ...a, charge: charges[letter(a.id)] } : a)) } });
/** A page turned over, left to right (`x` -1) or top to bottom (`y` -1): each structure's middle, each arrow and each plus. */
const turnedOver = <T extends [string, number, number][]>(structures: T, arrows: [number, number, number, number][], pluses: [number, number][], x: 1 | -1, y: 1 | -1) =>
  drawn(structures.map(([of, sx, sy]) => [of, sx * x, sy * y]), arrows.map(([x0, y0, x1, y1]) => [x0 * x, y0 * y, x1 * x, y1 * y]), pluses.map(([px, py]) => [px * x, py * y]));
const SIDES = ([1, -1] as const).flatMap((x) => ([1, -1] as const).map((y) => [x, y] as const));

describe("a by-product drawn in two pieces after a plus, the scheme going down and then on along the row", () => {
  it("is not left out of the first step in part, unsaid: both pieces are named", () => {
    // (an amide from the acid chloride, the salt of its base as the amine and HCl; then the amide's reduction)
    for (const [x, y] of SIDES) {
      const p = turnedOver([[CHLORIDE, 1.7, 0], ["CCN", 6.3, 0], [AMIDE, 1.7, -9], ["CCN(CC)CC", 8.1, -9], ["Cl", 11.5, -9], ["CCNCc1ccccc1", 20.1, -9]], [[1.7, -2.5, 1.7, -6.5], [12.5, -9, 16.5, -9]], [[4.5, 0], [5.3, -9]], x, y);
      expect([taken(p)[0], saidOf(p)[0].split(",").sort()], `${x}, ${y}`).toEqual(["A + B > C", ["either D", "either E"]]);
    }
  });
});

describe("two arrows into one group, one along the row and one from above, and a step on from it", () => {
  it("both made the by-product that stands with the product", () => {
    // (an ether made from the alcohol twice over, sodium iodide beside it; then the ester's hydrolysis)
    const [ALCOHOL_ESTER, ETHER] = ["OCc1ccc(cc1)C(=O)OC", "COCc1ccc(cc1)C(=O)OC"];
    for (const [x, y] of SIDES)
      for (const plus of [true, false]) {
        const p = turnedOver(
          [[ALCOHOL_ESTER, 1.3, 0], ["CI", 5.1, 0], [ETHER, 13.3, 0], ["[Na]I", 17.6, 0], ["COCc1ccc(cc1)C(=O)O", 25.4, 0], [ALCOHOL_ESTER, 13.3, 11], ["CI", 17.1, 11]],
          [[6.6, 0, 10.6, 0], [19.1, 0, 23.1, 0], [13.3, 7.5, 13.3, 3.5]],
          plus ? [[3.6, 0], [16.1, 0], [15.6, 11]] : [],
          x,
          y,
        );
        expect([taken(p), saidOf(p)], `${x}, ${y}, ${plus}`).toEqual([["A + B > C + D", "C > E", "F + G > C + D"], ["", "", ""]]);
      }
  });

  it("nor is what the next step takes in made by either, the arrow from above nearer it than the product", () => {
    // (a biaryl acid made twice over, borane beside it for its reduction)
    const [BROMO, BORONIC] = ["OC(=O)c1ccc(Br)cc1", "OB(O)c1ccccc1"];
    for (const [x, y] of SIDES) {
      const p = turnedOver(
        [[BROMO, 0.9, 0], [BORONIC, 6, 0], ["OC(=O)c1ccc(cc1)c1ccccc1", 17.5, 0], ["B", 23.1, 0], ["OCc1ccc(cc1)c1ccccc1", 32.9, 0], [BROMO, 23.1, 9.1], [BORONIC, 28.2, 9.1]],
        [[9.1, 0, 13.1, 0], [24.5, 0, 28.5, 0], [23.1, 5.4, 23.1, 1.4]],
        [[3, 0], [21.8, 0], [25.2, 9.1]],
        x,
        y,
      );
      expect([taken(p), saidOf(p)], `${x}, ${y}`).toEqual([["A + B > C", "C + D > E", "F + G > C"], ["", "", ""]]);
    }
  });
});

describe("two ways to one product, the arrow from above pointing at what stands beside it", () => {
  // (each page's last arrow comes from above; its own starting materials tell that it makes the row's product)
  const PAGES: Record<string, { row: [string, number, number][]; arrows: [number, number, number, number][]; pluses: [number, number][]; reads: string[]; says: string[] }> = {
    "one isocyanate made twice over, water beside it for the next step": {
      row: [["OC(=O)CCc1ccccc1", 2.6, 0], ["O=C=NCCc1ccccc1", 13.6, 0], ["O", 18.2, 0], ["NCCc1ccccc1", 25.7, 0], ["OC(=O)CCc1ccccc1", 18.2, 6.9]],
      arrows: [[5.9, 0, 9.9, 0], [18.9, 0, 22.9, 0], [18.2, 4.7, 18.2, 0.7]],
      pluses: [[17.4, 0]],
      reads: ["A > B", "B + C > D", "E > B"],
      says: ["either C", "", "either C"],
    },
    "one ring closed twice over, hydrogen beside it for the next step": {
      row: [["C=CCc1ccccc1CC=C", 2.2, 0], ["C1C=CCc2ccccc12", 12.1, 0], ["[H][H]", 16.3, 0], ["C1CCCc2ccccc12", 24.5, 0], ["C=CCc1ccccc1CC=C", 16.3, 7]],
      arrows: [[5.3, 0, 9.3, 0], [17.8, 0, 21.8, 0], [16.3, 5, 16.3, 1]],
      pluses: [[14.8, 0]],
      reads: ["A > B", "B + C > D", "E > B"],
      says: ["either C", "", "either C"],
    },
    "one amide made twice over, triethylamine beside it for the next step": {
      row: [["OC(=O)c1ccccc1", 1.7, 0], ["NCCO", 6.8, 0], ["CCN=C=NCCCN(C)C", 11.1, 2], ["OCCNC(=O)c1ccccc1", 17.1, 0], ["CCN(CC)CC", 23.9, 0], ["CS(=O)(=O)Cl", 28.6, 2], ["CS(=O)(=O)OCCNC(=O)c1ccccc1", 35.6, 0], ["OC(=O)c1ccccc1", 23.9, 8.5], ["NCCO", 28.9, 8.5], ["CCN=C=NCCCN(C)C", 28.3, 4]],
      arrows: [[9.1, 0, 13.1, 0], [26.6, 0, 30.6, 0], [23.9, 6, 23.9, 2]],
      pluses: [[4.5, 0], [21.1, 0], [26.6, 8.5]],
      reads: ["A + B > D", "D + E > G", "H + I > D"],
      says: ["either E", "", "either E"],
    },
    "an alcohol from its ether, and from an aldehyde and a Grignard reagent; acetone beside it to oxidise it": {
      row: [["CC(OCc1ccccc1)c1ccccc1", 3.5, 0], ["CC(O)c1ccccc1", 14.7, 0], ["CC(C)=O", 19.3, 0], ["CC(=O)c1ccccc1", 27.9, 0], ["O=Cc1ccccc1", 19.3, 7.8], ["C[Mg]Br", 23.9, 7.8]],
      arrows: [[7.9, 0, 11.9, 0], [21.1, 0, 25.1, 0], [19.3, 5.8, 19.3, 1.8]],
      pluses: [[17.4, 0], [22, 7.8]],
      reads: ["A > B", "B + C > D", "E + F > B"],
      says: ["", "", ""],
    },
    "benzyl bromide from toluene, and from the alcohol; the first way's succinimide beside it": {
      row: [["Cc1ccccc1", 1.3, 0], ["O=C1CCC(=O)N1Br", 5.6, 2.3], ["BrCc1ccccc1", 10.3, 0], ["O=C1CCC(=O)N1", 15.8, 0], ["CN", 20.6, 1], ["CNCc1ccccc1", 25.7, 0], ["OCc1ccccc1", 15.8, 7.8]],
      arrows: [[3.6, 0, 7.6, 0], [18.6, 0, 22.6, 0], [15.8, 5.8, 15.8, 1.8]],
      pluses: [[13.1, 0]],
      reads: ["A > C + D", "C > F", "G > C"],
      says: ["", "", "either D"],
    },
    "benzyl bromide from the alcohol, and from toluene; the first way's phosphine oxide beside it": {
      row: [["OCc1ccccc1", 1.7, 0], ["BrCc1ccccc1", 11.2, 0], ["O=P(c1ccccc1)(c1ccccc1)c1ccccc1", 17.5, 0], ["N#CCc1ccccc1", 28.3, 0], ["Cc1ccccc1", 14.8, 9.3]],
      arrows: [[4.5, 0, 8.5, 0], [21.1, 0, 25.1, 0], [14.8, 7.3, 14.8, 3.3]],
      pluses: [[13.9, 0]],
      reads: ["A > B", "B + C > D", "E > B"],
      says: ["either C", "", "either C"],
    },
  };

  for (const [name, { row, arrows, pluses, reads, says }] of Object.entries(PAGES))
    it(name, () => {
      for (const [x, y] of SIDES) {
        const p = turnedOver(row, arrows, pluses, x, y);
        expect([taken(p), saidOf(p)], `${x}, ${y}`).toEqual([reads, says]);
      }
    });

  it("the same made from above and from below, no step before in the row: both made the by-product too", () => {
    // (an ether of an alcohol and methyl iodide, sodium iodide beside it)
    const [ALCOHOL_ESTER, ETHER] = ["OCc1ccc(cc1)C(=O)OC", "COCc1ccc(cc1)C(=O)OC"];
    for (const [x, y] of SIDES) {
      const p = turnedOver([[ETHER, 13.3, 0], ["[Na]I", 17.6, 0], ["COCc1ccc(cc1)C(=O)O", 25.4, 0], [ALCOHOL_ESTER, 17.6, 8.5], ["CI", 21.4, 8.5], [ALCOHOL_ESTER, 17.6, -8.5], ["CI", 21.4, -8.5]], [[19.1, 0, 23.1, 0], [17.6, 5, 17.6, 1], [17.6, -5, 17.6, -1]], [[16.1, 0], [19.9, 8.5], [19.9, -8.5]], x, y);
      expect([taken(p).slice(1), saidOf(p)], `${x}, ${y}`).toEqual([["D + E > A + B", "F + G > A + B"], ["", "", ""]]);
    }
  });

  it("where its atoms do not tell the two apart, it has what it points at and the row's product is named", () => {
    // (hydrogen of an acid and sodium, pointing at the hydrogen that the row's alkene takes up)
    const row: [string, number, number][] = [["C=CCc1ccccc1CC=C", 2.2, 0], ["C1C=CCc2ccccc12", 12.1, 0], ["[H][H]", 16.3, 0], ["C1CCCc2ccccc12", 24.5, 0], [ACID, 16.3, 7.5], ["[Na]", 20, 7.5]];
    for (const [x, y] of SIDES) {
      const p = turnedOver(row, [[5.3, 0, 9.3, 0], [17.8, 0, 21.8, 0], [16.3, 5, 16.3, 1]], [[14.8, 0], [19, 7.5]], x, y);
      expect([taken(p), saidOf(p)], `${x}, ${y}`).toEqual([["A > B", "B + C > D", "E + F > C"], ["either C", "", "either B"]]);
    }
  });
});

describe("a row, and an arrow from above that makes what the row's product goes on with", () => {
  const PAGES: Record<string, { row: [string, number, number][]; arrows: [number, number, number, number][]; pluses: [number, number][]; charges: Record<string, number>; reads: string[]; says: string[] }> = {
    // (sodium benzoate from the acid, benzyl bromide from the alcohol above it, and the ester of the two)
    "an ester of a salt and a bromide": {
      row: [[ACID, 1.7, 0], ["[Na]", 5.5, 0], ["[O-]C(=O)c1ccccc1", 13.8, 0], ["[Na+]", 16.9, 0], ["BrCc1ccccc1", 21.1, 0], ["O=C(OCc1ccccc1)c1ccccc1", 32.3, 0], ["[Na+]", 38.6, 0], ["[Br-]", 40, 0], ["OCc1ccccc1", 21.1, 8]],
      arrows: [[6.5, 0, 10.5, 0], [23.8, 0, 27.8, 0], [21.1, 6, 21.1, 2]],
      pluses: [[4.5, 0], [18.3, 0], [36.7, 0]],
      charges: { C: -1, D: 1, G: 1, H: -1 },
      reads: ["A + B > C + D", "C + D + E > F + G + H", "I > E"],
      says: ["", "", ""],
    },
    // (benzaldehyde from the alcohol, the ylide from the phosphine above it, and the alkene of the two)
    "an alkene of an aldehyde and an ylide": {
      row: [["OCc1ccccc1", 1.7, 0], ["O=Cc1ccccc1", 11, 0], ["C=P(c1ccccc1)(c1ccccc1)c1ccccc1", 17.8, 0], ["C=Cc1ccccc1", 28.8, 0], ["c1ccc(cc1)P(c1ccccc1)c1ccccc1", 17.8, 9.5]],
      arrows: [[4.4, 0, 8.4, 0], [21.7, 0, 25.7, 0], [17.8, 6.6, 17.8, 2.6]],
      pluses: [[14, 0]],
      charges: {},
      reads: ["A > B", "B + C > D", "E > C"],
      says: ["either C", "", ""],
    },
  };

  for (const [name, { row, arrows, pluses, charges, reads, says }] of Object.entries(PAGES))
    it(`${name}: the arrow from above has what it points at, and the row's arrow its own product`, () => {
      for (const [x, y] of SIDES)
        for (const plus of [true, false]) {
          const p = charged(turnedOver(row, arrows, plus ? pluses : [], x, y), charges);
          expect([taken(p), saidOf(p)], `${x}, ${y}, ${plus}`).toEqual([reads, says]);
        }
    });
});

describe("a salt written over an arrow as its ions, the counter-ion past the arrow's end", () => {
  // (an azide made with sodium azide, then its reduction with a phosphine)
  const [BROMIDE, AZIDE, PHOSPHINE, AMINE] = ["BrCc1ccccc1", "[N-]=[N+]=NCc1ccccc1", "c1ccc(cc1)P(c1ccccc1)c1ccccc1", "NCc1ccccc1"];
  const row = (y: number): [string, number, number][] => [[BROMIDE, 1.7, y], ["[N-]=[N+]=[N-]", 5.3, y + 1], ["[Na+]", 8.7, y + 1], [AZIDE, 11.2, y], [PHOSPHINE, 17.5, y], [AMINE, 27.9, y]];

  it("is of no arrow's side: neither the first's product nor the next step's starting material", () => {
    for (const [x, y] of SIDES) {
      const p = charged(turnedOver(row(0), [[4.5, 0, 8.5, 0], [21.1, 0, 25.1, 0]], [], x, y), { B: -1, C: 1 });
      expect([taken(p), saidOf(p)], `${x}, ${y}`).toEqual([["A > D", "D + E > F"], ["", ""]]);
    }
  });

  it("nor of the row above or below, the one drawn like the other", () => {
    const p = charged(drawn([...row(0), ...row(-6)], [0, -6].flatMap((y): [number, number, number, number][] => [[4.5, y, 8.5, y], [21.1, y, 25.1, y]])), { B: -1, C: 1, H: -1, I: 1 });
    expect([taken(p), saidOf(p)]).toEqual([["A > D", "D + E > F", "G > J", "J + K > L"], ["", "", "", ""]]);
  });

  it("two rows of a coupling six bonds apart, its reagent's ions over the arrow: the next step takes its own row's alone", () => {
    const [CATION, ANION] = ["CN(C)C(On1nnc2cccnc12)=[N+](C)C", "F[P-](F)(F)(F)(F)F"];
    const coupling = (x: number, y: number): [string, number, number][] => [["OC(=O)CNC(=O)OC(C)(C)C", x + 3, y], [AMINE, x + 9.8, y], [CATION, x + 12.8, y + 3.3], [ANION, x + 18.2, y + 3.3], ["CCN(C(C)C)C(C)C", x + 14.5, y - 2.5], ["O=C(NCc1ccccc1)CNC(=O)OC(C)(C)C", x + 21.4, y], ["OC(=O)C(F)(F)F", x + 28.6, y], ["NCC(=O)NCc1ccccc1", x + 38.4, y]];
    for (const on of [0, 7]) {
      const p = charged(drawn([...coupling(0, 0), ...coupling(on, -6)], [[0, 0], [on, -6]].flatMap(([x, y]): [number, number, number, number][] => [[x + 12.5, y, x + 16.5, y], [x + 30.8, y, x + 34.8, y]])), { C: 1, D: -1, K: 1, L: -1 });
      expect([taken(p)[1], saidOf(p)[1], taken(p)[3], saidOf(p)[3]], `${on}`).toEqual(["F + G > H", "", "N + O > P", ""]);
      // (and each step's map is its own on the page as the last form saved it, opened: read by itself, an arrow takes of the other rows too)
      let d: WorkspaceDocument = { ...emptyWorkspaceDocument(), model: p.model, arrows: p.arrows, pluses: p.pluses, nextId: 10_000 };
      for (const a of p.arrows) {
        const { reactants, products, left, either, doubted } = reactionOf(d.model, a, d.pluses, d.arrows);
        d = setAtomMap(d, a.id, { ...heldMap(d.model, reactants.flat(), products.flat(), new Map()), ...([...left, ...either].length ? { left: [...left, ...either].flat() } : {}), ...(doubted.length ? { doubted: doubted.flat() } : {}) });
      }
      const doc = createWorkspaceDocument();
      doc.reset(d);
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const { value, left } = noting(() => readWorkspace(JSON.stringify({ ...JSON.parse(workspaceText(store.getState())), version: 7 })));
      expect([value!.drawn.arrows!.map((a) => a.atomMap), left.copiedMap ?? 0], `${on}`).toEqual([d.arrows.map((a) => a.atomMap), 0]);
    }
  });
});

describe("salts written over arrows as their ions, others near: which ions are of one", () => {
  const PAGES: Record<string, { row: [string, number, number][]; arrows: [number, number, number, number][]; pluses: [number, number][]; charges: Record<string, number>; reads: string[] }> = {
    "a silyl ether cleaved twice over, the fluoride past each arrow's end beside its cation": {
      row: [["CC(C)(C)[Si](C)(C)OCc1ccccc1", -2.2, 0], ["CCCC[N+](CCCC)(CCCC)CCCC", -7.9, 2.5], ["[F-]", -3.2, 2.5], ["OCc1ccccc1", -11.5, 0], ["CC(C)(C)[Si](C)(C)F", -16.2, 0], ["O=Cc1ccccc1", -24.8, 0], ["CCCC[N+](CCCC)(CCCC)CCCC", -7.9, 4.6], ["[F-]", -3.2, 4.6], ["OCc1ccccc1", -2.2, 8.3], ["CC(C)(C)[Si](C)(C)F", -6.9, 8.3]],
      arrows: [[-5, 0, -9, 0], [-18.4, 0, -22.4, 0], [-2.2, 2.6, -2.2, 6.6]],
      pluses: [[-13.9, 0], [-4.6, 8.3]],
      charges: { B: 1, C: -1, G: 1, H: -1 },
      reads: ["A > D + E", "D > F", "A > I + J"],
    },
    "an azide made twice over, the sodium of the one three bonds above the azide of the other": {
      row: [["BrCc1ccccc1", 1.7, 0], ["[Na+]", 8.7, 1], ["[N-]=[N+]=[N-]", 5.3, 1], ["[N-]=[N+]=NCc1ccccc1", 11.2, 0], ["c1ccc(cc1)P(c1ccccc1)c1ccccc1", 17.5, 0], ["NCc1ccccc1", 27.9, 0], ["[Na+]", 7.1, 4], ["[N-]=[N+]=[N-]", 3.7, 4], ["[N-]=[N+]=NCc1ccccc1", 1.7, 8.3], ["c1ccc(cc1)P(c1ccccc1)c1ccccc1", 8.1, 8.3], ["NCc1ccccc1", 18.4, 8.3]],
      arrows: [[4.5, 0, 8.5, 0], [21.1, 0, 25.1, 0], [1.7, 2, 1.7, 6], [11.7, 8.3, 15.7, 8.3]],
      pluses: [[13.9, 0], [4.5, 8.3]],
      charges: { B: 1, C: -1, G: 1, H: -1 },
      reads: ["A > D", "D + E > F", "A > I", "I + J > K"],
    },
    "sodium hydroxide in the row, sodium ethoxide over the arrow that comes down beside it": {
      row: [["CCOC(=O)CC(=O)OCC", 3.5, 0], ["CCCCBr", 10.7, 0], ["[Na+]", 16.7, 1], ["[O-]CC", 15, 1.3], ["CCOC(=O)C(CCCC)C(=O)OCC", 21.9, 0], ["[Na+]", 27.3, 0], ["[OH-]", 28.1, 0], ["OC(=O)C(CCCC)C(=O)O", 36.7, 0], ["CCOC(=O)CC(=O)OCC", 27.7, 6.8], ["CCCCBr", 34.9, 6.8], ["[Na+]", 31.3, 2.8], ["[O-]CC", 29.6, 3]],
      arrows: [[13.4, 0, 17.4, 0], [29.1, 0, 33.1, 0], [27.7, 5, 27.7, 1]],
      pluses: [[7.9, 0], [26.3, 0], [32.2, 6.8]],
      charges: { C: 1, D: -1, F: 1, G: -1, K: 1, L: -1 },
      reads: ["A + B > E", "E + FG > H", "I + J > E"],
    },
  };

  for (const [name, { row, arrows, pluses, charges, reads }] of Object.entries(PAGES))
    it(name, () => {
      for (const [x, y] of SIDES) {
        const p = charged(turnedOver(row, arrows, pluses, x, y), charges);
        expect([taken(p), saidOf(p)], `${x}, ${y}`).toEqual([reads, reads.map(() => "")]);
      }
    });
});

describe("a row whose ions stand over the arrow of the row below, eight bonds off", () => {
  it("each ion is of its own row's salt, and the reagent over the arrow of its own", () => {
    // (sodium benzoate from the acid, and its ester; under it a coupling with its reagent's two ions over the arrow)
    const upper: [string, number, number][] = [[ACID, 5.7, 8], ["[Na]", 9.5, 8], ["[O-]C(=O)c1ccccc1", 17.2, 8], ["[Na+]", 20.3, 8], ["BrCc1ccccc1", 25.1, 8], ["O=C(OCc1ccccc1)c1ccccc1", 36.3, 8], ["[Na+]", 42.6, 8], ["[Br-]", 44, 8]];
    const lower: [string, number, number][] = [["OC(=O)CNC(=O)OC(C)(C)C", 3, 0], ["NCc1ccccc1", 9.8, 0], ["CN(C)C(On1nnc2cccnc12)=[N+](C)C", 12.8, 3.3], ["F[P-](F)(F)(F)(F)F", 18.2, 3.3], ["O=C(NCc1ccccc1)CNC(=O)OC(C)(C)C", 21.4, 0], ["OC(=O)C(F)(F)F", 28.6, 0], ["NCC(=O)NCc1ccccc1", 38.4, 0]];
    for (const [x, y] of SIDES) {
      const p = charged(turnedOver([...upper, ...lower], [[10.5, 8, 14.5, 8], [27.8, 8, 31.8, 8], [12.5, 0, 16.5, 0], [30.8, 0, 34.8, 0]], [[8.5, 8], [22.3, 8], [40.7, 8]], x, y), { C: -1, D: 1, G: 1, H: -1, K: 1, L: -1 });
      expect([taken(p), saidOf(p)], `${x}, ${y}`).toEqual([["A + B > C + D", "C + D + E > F + G + H", "I + J > M", "M + N > O"], ["", "", "either N", ""]]);
    }
  });
});

describe("two rows of two steps four bonds apart, the second set in by three", () => {
  // (a coupling, its product carried on: so near that the one row stands within reach of the other's arrows)
  const [ACID_1, AMINE_1, PEPTIDE, BASE, FREED] = ["OC(=O)CNC(=O)OCC1c2ccccc2-c2ccccc12", "NCc1ccccc1", "O=C(NCc1ccccc1)CNC(=O)OCC1c2ccccc2-c2ccccc12", "C1CCNCC1", "NCC(=O)NCc1ccccc1"];

  it("the next step takes its own row's product alone, and not the one above it", () => {
    const row = (x: number, y: number): [string, number, number][] => [[ACID_1, x + 4, y], [AMINE_1, x + 12.3, y], [PEPTIDE, x + 25.1, y], [BASE, x + 32.7, y], [FREED, x + 43, y]];
    const at = [[0, 0], [3, -4]];
    const p = drawn(at.flatMap(([x, y]) => row(x, y)), at.flatMap(([x, y]): [number, number, number, number][] => [[x + 15.4, y, x + 19.4, y], [x + 35, y, x + 39, y]]), at.flatMap(([x, y]): [number, number][] => [[x + 9.3, y], [x + 30.6, y]]));
    expect([taken(p)[1], taken(p)[3]]).toEqual(["C + D > E", "H + I > J"]);
  });

  it("a cation written over the lower row's arrow, without its counter-ion, is not the upper step's product", () => {
    const row = (x: number, y: number): [string, number, number][] => [[ACID_1, x + 4, y], [AMINE_1, x + 11.8, y], ["CN(C)C(On1nnc2cccnc12)=[N+](C)C", x + 16.5, y + 3.3], ["CCN(C(C)C)C(C)C", x + 16.5, y - 2.5], [PEPTIDE, x + 23.6, y], [BASE, x + 30.9, y], [FREED, x + 40.4, y]];
    const at = [[0, 0], [3, -4]];
    const p = drawn(at.flatMap(([x, y]) => row(x, y)), at.flatMap(([x, y]): [number, number, number, number][] => [[x + 14.5, y, x + 18.5, y], [x + 32.8, y, x + 36.8, y]]), at.flatMap(([x, y]): [number, number][] => [[x + 9, y], [x + 29, y]]));
    expect(taken(charged(p, { C: 1, J: 1 }))[0]).toBe("A + B > E");
  });
});

describe("two salts in a row, each drawn as its ions, where the scheme turns a corner", () => {
  it("each ion with its own salt, whichever other stands nearer: the next step's base is not made by the first", () => {
    // (an amine freed as its hydrochloride, then sodium hydroxide for the next step)
    for (const [x, y] of SIDES) {
      const p = charged(
        turnedOver([["CC(C)(C)OC(=O)NCc1ccccc1", 3.5, 0], ["Cl", 8.9, 0], ["[Cl-]", 0.2, -8.5], ["[NH3+]Cc1ccccc1", 5, -8.5], ["[OH-]", 8.8, -8.5], ["[Na+]", 11.6, -8.5], ["NCc1ccccc1", 19.3, -8.5], ["[Na+]", 23, -8.5], ["[Cl-]", 25.8, -8.5], ["O", 27.8, -8.5]], [[3.5, -2.5, 3.5, -6.5], [12.6, -8.5, 16.6, -8.5]], [], x, y),
        { C: -1, D: 1, E: -1, F: 1, H: 1, I: -1 },
      );
      expect([taken(p), saidOf(p)], `${x}, ${y}`).toEqual([["A + B > C + D", "C + D + E + F > G + H + I + J"], ["", ""]]);
    }
  });
});

describe("two arrows out of one product, one on along the row and one turned", () => {
  // (the row: an ether's coupling, HBr beside its product for the next step; down from the product, a second arrow)
  const [PHENOL, BIARYL] = ["Oc1ccc(cc1)c1ccccc1", "COc1ccc(cc1)c1ccccc1"];
  const fork = (turn: 1 | -1, pluses: [number, number][] = [], other = PHENOL) =>
    drawn(
      [["COc1ccc(Br)cc1", 0.9, 0], ["OB(O)c1ccccc1", 5.5, 0], [BIARYL, 16.2, 0], ["Br", 21.3, 0], [PHENOL, 29.9, 0], [other, 16.2, 9.5 * turn]],
      [[8.2, 0, 12.2, 0], [22.3, 0, 26.3, 0], [16.2, 2.8 * turn, 16.2, 6.8 * turn]],
      pluses,
    );

  it("joined by a plus, what stands with the product starts both", () => {
    for (const turn of [1, -1] as const) expect(taken(fork(turn, [[3.3, 0], [20.2, 0]]))).toEqual(["A + B > C", "C + D > E", "C + D > F"]);
  });

  it("with no plus the arrow along the row has both, and the turned one the product alone and names the other", () => {
    for (const turn of [1, -1] as const) {
      const p = fork(turn);
      expect([taken(p), saidOf(p)]).toEqual([["A + B > C", "C + D > E", "C > F"], ["either D", "", "left D"]]);
    }
  });

  it("with no plus and no step before it, the arrow along the row has the nearest and names the product", () => {
    for (const turn of [1, -1] as const) {
      const p = fork(turn);
      const two = { ...p, model: { ...p.model, atoms: p.model.atoms.filter((a) => a.id > 200), bonds: p.model.bonds.filter((b) => b.a > 200) }, arrows: p.arrows.slice(1) };
      expect([taken(two), saidOf(two)]).toEqual([["D > E", "C > F"], ["left C", "left D"]]);
    }
  });
});

describe("the next step's reagent written before the product, its arrow turned down from it", () => {
  it("that arrow has the product too", () => {
    for (const turn of [1, -1] as const) {
      const p = drawn([[ACID, 2.2, 0], ["CI", 10.2, 0], ["[O-]C(=O)c1ccccc1", 15, 0], [ESTER, 10.2, 9.5 * turn]], [[5, 0, 9, 0], [10.2, 2.5 * turn, 10.2, 6.5 * turn]]);
      expect(taken(p)[1]).toBe("B + C > D");
    }
  });
});

describe("a notice's words, followed", () => {
  it("in a row: under the product with a plus, closed up where the next arrow would reach nothing", () => {
    for (const way of [1, -1] as const)
      for (const beside of [1.5, 2, 3])
        for (const [ester, c, gap] of [[ESTER, "CO", false], ["O=C(OCc1ccccc1)c1ccccc1", "OCc1ccccc1", true]] as const) {
          const p = pageOf({ items: [ester, { arrow: 3 }, ACID, "+", c, { arrow: 3 }, ester], way, beside });
          const read = reactionOf(p.model, p.arrows[0], p.pluses, p.arrows);
          expect([taken(p), saidOf(p)], `${way}, ${beside}, ${c}`).toEqual([["A > B", "B + C > D"], ["either C", ""]]);
          if (gap || beside < 3) expect(read.how()).toEqual([{ place: "under", gap, instead: null }]);
          const drawnSo = asTold(p);
          expect([taken(drawnSo), saidOf(drawnSo)], `${way}, ${beside}, ${c}, as told`).toEqual([["A > B + C", "B > D"], ["", ""]]);
        }
  });

  it("where the atoms say the next step's though a plus joins it: the other over the next arrow", () => {
    // (the amine written before the acid chloride it takes)
    for (const way of [1, -1] as const) {
      const p = pageOf({ items: [ACID, { arrow: 4 }, "CCN", "+", CHLORIDE, { arrow: 4 }, AMIDE], way });
      expect([taken(p), saidOf(p)]).toEqual([["A > C", "B + C > D"], ["either B", ""]]);
      expect(mapMadeSaid(p.model, reactionOf(p.model, p.arrows[0], p.pluses, p.arrows), true)).toMatch(/If this step makes it and not C7H5ClO, draw C7H5ClO over the next arrow/);
      const drawnSo = asTold(p);
      expect([taken(drawnSo), saidOf(drawnSo)]).toEqual([["A > B", "B > D"], ["", ""]]);
    }
  });
});

describe("two products drawn one over the other, one of them going on", () => {
  // (the first arrow level with the upper, midway, or level with the lower; the upper goes on, or the lower)
  const page = (level: number, on: 1 | -1, structures = [ACID, CHLORIDE, KETONE, AMIDE]) =>
    drawn([[structures[0], 0, level], [structures[1], 9, 2.5], [structures[2], 9, -2.5], [structures[3], 18, 2.5 * on]], [[3, level, 6, level], [12, 2.5 * on, 15, 2.5 * on]]);

  it("the first arrow has both, midway between them; level with the one that goes no farther, it has that one, and says it of the other", () => {
    for (const on of [1, -1] as const) {
      const next = on > 0 ? "B" : "C";
      const other = on > 0 ? "C" : "B";
      expect(taken(page(0, on))).toEqual(["A > B + C", `${next} > D`]);
      const lower = page(-2.5 * on, on);
      expect(taken(lower)).toEqual([`A > ${other}`, `${next} > D`]);
      expect(said(lower)[0]).toBe(`left ${next}`);
    }
  });

  it("joined by a plus, both are the first arrow's and the next starts from its own alone, whatever the atoms say", () => {
    for (const on of [1, -1] as const) {
      const p = page(0, on);
      expect(taken({ ...p, pluses: [{ id: 5000, x: 9 * L, y: 0 }] })).toEqual(["A > B + C", `${on > 0 ? "B" : "C"} > D`]);
    }
  });

  it("two isomers of an epoxide's opening: both the first step's, one the next's", () => {
    expect(taken(page(0, 1, ["C1OC1c1ccccc1", "CCNCC(O)c1ccccc1", "CCNC(CO)c1ccccc1", "CCN(C)CC(O)c1ccccc1"]))).toEqual(["A > B + C", "B > D"]);
  });
});

describe("a structure left out when an arrow's map was made", () => {
  it("is kept with the map, and once it is taken in - a plus drawn to it - the map is of a drawing changed, for the arrow's menu to make it again", () => {
    // (E midway between two rows, under A and over C)
    const p = pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE] }, { items: [KETONE, { arrow: 2.5 }, ALCOHOL], y: -9 }, { items: ["CCN"], y: -4.5, x: 1.5 });
    const { reactants, products, left } = reactionOf(p.model, p.arrows[0], p.pluses, p.arrows);
    expect(left.map((ids) => letter(ids[0]))).toEqual(["E"]);
    const side = (ids: number[]) => ({ molecule: { atoms: ids.map(() => ({ el: "C", x: 0, y: 0, z: 0 })), bonds: [] }, drawnFrom: ids });
    const [before, after] = [side(reactants.flat()), side(products.flat())];
    const result = { reactant: before.molecule, product: after.molecule, maps: [after.drawnFrom.map((_, i) => i)], complete: [true] } as never;
    const atomMap = keptMap(p.model, result, [before], [after], left.flat());
    const arrow = { ...p.arrows[0], atomMap };
    const arrows = [arrow, p.arrows[1]];
    const standing = (pluses: Plus[]) => mapStanding(arrow, p.model, reactionOf(p.model, arrow, pluses, arrows));
    expect(standing([])).toBe("ready");
    const ys = (of: string) => p.model.atoms.filter((a) => letter(a.id) === of).map((a) => a.y);
    const plus = { id: 5000, x: 2.5 * L, y: (Math.min(...ys("A")) + Math.max(...ys("E"))) / 2 };
    expect(standing([plus])).toBe("changed");
    // (its numbers stand meanwhile, and one with nothing left out is as it was)
    expect(mapStanding(arrow, p.model)).toBe("ready");
    expect(keptMap(p.model, result, [before], [after]).left).toBeUndefined();
  });

  it("one the next arrow took in, that the step before may have made, is kept with that arrow's map: drawn under the first's product, both arrows' maps are of a drawing changed", () => {
    // (the methanol of an ester's hydrolysis, or for the acid's esterification)
    const at = (x: number, y: number, on: number, pluses: [number, number][]) => drawn([[ESTER, 0, 0], [ACID, 9, 0], ["CO", x, y], [ESTER, on + 6, 0]], [[3, 0, 6, 0], [on, 0, on + 3, 0]], pluses);
    const [before, after] = [at(13.4, 0, 16, [[12.2, 0]]), at(9, -3.4, 12, [[9, -2.4]])];
    const read = (p: Page, k: number) => reactionOf(p.model, p.arrows[k], p.pluses, p.arrows);
    expect([taken(before), said(before)]).toEqual([["A > B", "B + C > D"], ["either C", ""]]);
    expect(read(before, 1).doubted.map((ids) => letter(ids[0]))).toEqual(["C"]);
    const side = (ids: number[]) => ({ molecule: { atoms: ids.map(() => ({ el: "C", x: 0, y: 0, z: 0 })), bonds: [] }, drawnFrom: ids });
    before.arrows.forEach((_, k) => {
      const { reactants, products, left, either, doubted } = read(before, k);
      const [rs, ps] = [side(reactants.flat()), side(products.flat())];
      const atomMap = keptMap(before.model, { reactant: rs.molecule, product: ps.molecule, maps: [ps.drawnFrom.map((_, i) => i)], complete: [true] } as never, [rs], [ps], [...left, ...either].flat(), doubted.flat());
      expect(mapStanding({ atomMap }, before.model, read(before, k)), `${k}`).toBe("ready");
      expect(mapStanding({ atomMap }, after.model, read(after, k)), `${k}`).toBe("changed");
    });
    expect([taken(after), said(after).join("")]).toEqual([["A > B + C", "B > D"], ""]);
  });

  it("the notice names each by its formula, and says how it is taken in", () => {
    const p = pageOf({ items: [CHLORIDE, "+", "CO", { arrow: 3 }, ESTER, "+", "Cl", { arrow: 3 }, ACID] });
    const [first, second] = p.arrows;
    const read = reactionOf(p.model, first, p.pluses, p.arrows);
    expect(mapMadeSaid(p.model, read, true)).toBe("HCl could be made by this step or used by the next, and was read as the next step's. If this step makes it, draw it under the product with a plus sign between them.");
    expect(mapMadeSaid(p.model, reactionOf(p.model, second, p.pluses, p.arrows), true)).toBeNull();
    const all = [...new Set(p.model.atoms.map((a) => letter(a.id)))].map((of) => p.model.atoms.filter((a) => letter(a.id) === of).map((a) => a.id));
    expect(mapMadeSaid(p.model, { left: [all[1]], either: [], how: () => [] }, true)).toBe("CH4O could be this arrow's or another's, so it was left out of the reaction. To take it in, draw a plus sign between it and the structure beside it.");
    const told = (...how: (HowTaken | null)[]) => mapMadeSaid(p.model, { left: [], either: [all[3], all[1]].slice(0, how.length), how: () => how }, true)!.replace(/^.* read as the next step's\.\s?/, "");
    const under: HowTaken = { place: "under", gap: false, instead: null };
    expect(told({ ...under, place: "beside" })).toBe("If this step makes it, draw it beside the product with a plus sign between them.");
    expect(told({ ...under, gap: true })).toBe("If this step makes it, draw it under the product with a plus sign between them, and close the gap it leaves.");
    expect(told({ ...under, instead: [all[1]] })).toBe("If this step makes it and not CH4O, draw CH4O over the next arrow.");
    expect(told(under, under)).toBe("If this step makes one, draw it under the product with a plus sign between them.");
    expect(told(under, { ...under, instead: [all[2]] })).toBe("If this step makes HCl, draw it under the product with a plus sign between them. If this step makes CH4O and not C8H8O2, draw C8H8O2 over the next arrow.");
    // (of one that no drawing gives this step, only whose it was read as)
    expect(told(null)).toBe("");
    expect(told(under, null)).toBe("If this step makes HCl, draw it under the product with a plus sign between them.");
    expect(mapMadeSaid(p.model, { left: [], either: [], how: () => [] }, false)).toContain("the map is partial");
  });

  it("an atom alone is named as its label is written, and two alike are counted", () => {
    const named = (...smiles: string[]) => {
      const models = smiles.map((s, i) => drawnAt(fromSmiles(s), 1 + 100 * i, 0, 0));
      return structuresNamed({ atoms: models.flatMap((m) => m.atoms), bonds: models.flatMap((m) => m.bonds) }, models.map((m) => m.atoms.map((a) => a.id)));
    };
    for (const [smiles, name] of [["O", "H2O"], ["Cl", "HCl"], ["Br", "HBr"], ["N", "NH3"], ["S", "H2S"], ["C", "CH4"], ["CO", "CH4O"]]) expect(named(smiles)).toBe(name);
    expect(named("Cl", "Cl")).toBe("2 HCl");
    expect(named("Cl", "O", "CO")).toBe("HCl, H2O and CH4O");
  });
});

describe("what else reads an arrow's sides says what its Atom map takes", () => {
  const pages = {
    "a row of three": pageOf({ items: [ESTER, { arrow: 2 }, ACID, { arrow: 2 }, CHLORIDE] }),
    "a reagent between two arrows": pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE, "+", "CCN", { arrow: 2.5 }, AMIDE] }),
    "two rows": pageOf({ items: [ACID, { arrow: 3, over: "CO", under: "CN" }, CHLORIDE] }, { items: [KETONE, { arrow: 3, over: "CS", under: "CF" }, ALCOHOL], y: -6 }),
    "one arrow, two with no plus": pageOf({ items: [CHLORIDE, "CCN", { arrow: 2.5 }, AMIDE, "+", "Cl"] }),
  };

  for (const [name, p] of Object.entries(pages))
    it(name, () => {
      const doc = { ...emptyWorkspaceDocument(), model: p.model, arrows: p.arrows, pluses: p.pluses };
      const menu = taken(p);
      // (a conversation, asked to read each arrow)
      const seen = inScope(doc, { page: true });
      const named = (refs: string[]) => refs.map((r) => letter(Number(r.split(":")[1]))).sort().join(" + ");
      expect(
        p.arrows.map((a) => {
          const r = readOne(doc, seen, "arrow", a.id) as { atTail: string[]; pastPoint: string[] };
          return `${named(r.atTail)} > ${named(r.pastPoint)}`;
        }),
      ).toEqual(menu);
      // (a set around the whole scheme: a structure of two arrows it gives no role, by its own rule)
      const structures = [...new Set(p.model.atoms.map((a) => letter(a.id)))].map((of) => p.model.atoms.filter((a) => letter(a.id) === of).map((a) => a.id));
      const read = schemeRoles(doc, { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 }, structures)!;
      p.arrows.forEach((_, k) => {
        const once = (side: string) => side.split(" + ").filter((of) => menu.filter((m) => m.includes(of)).length === 1);
        const [before, after] = menu[k].split(" > ").map(once);
        const having = (role: string) => structures.flatMap((s, i) => (read.roles[i]?.role === role && read.roles[i]?.reaction === k + 1 ? [letter(s[0])] : []));
        expect([having("reactant"), having("product")]).toEqual([before, after]);
      });
      // (the reaction written of each arrow with its own structures: as many on each side)
      p.arrows.forEach((arrow, k) => {
        const own = (id: number) => menu[k].includes(letter(id));
        const written = reactionForSmiles({ atoms: p.model.atoms.filter((a) => own(a.id)), bonds: p.model.bonds.filter((b) => own(b.a)), arrows: [arrow], pluses: p.pluses }) as { smiles: string };
        const [before, , after] = written.smiles.split(">");
        expect([before.split(".").length, after.split(".").length]).toEqual(menu[k].split(" > ").map((s) => s.split(" + ").length));
      });
    });
});

describe("an arrow's starting materials and products: what they take as they always did", () => {
  const under = (p: Page, of: string, x: number, y: number): Page => ({ ...p, model: { ...p.model, atoms: p.model.atoms.map((a) => (letter(a.id) === of ? { ...a, x: a.x + x * L, y: a.y + y * L } : a)) } });

  it("one arrow alone, with one structure or more on a side; a plus or none between them; a salt drawn as its ions one", () => {
    expect(taken(pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE] }))).toEqual(["A > B"]);
    expect(taken(pageOf({ items: [CHLORIDE, "+", "CCN", { arrow: 2.5 }, AMIDE, "+", "Cl"] }))).toEqual(["A + B > C + D"]);
    expect(taken(pageOf({ items: [CHLORIDE, "CCN", { arrow: 2.5 }, AMIDE] }))).toEqual(["A + B > C"]);
    expect(taken(pageOf({ items: ["[Na+]", "[Cl-]", { arrow: 2.5 }, AMIDE], beside: 0.6 }))).toEqual(["AB > C"]);
  });

  it("a wide space: with a plus in it, up to eight bonds from each; with none, past four bonds a structure stands apart", () => {
    for (const beside of [3.8, 4.2, 8, 15]) expect(taken(pageOf({ items: [CHLORIDE, "+", "CCN", { arrow: 2.5 }, AMIDE], beside })), `${beside}`).toEqual(["A + B > C"]);
    expect(taken(pageOf({ items: [CHLORIDE, "+", "CCN", { arrow: 2.5 }, AMIDE], beside: 17 }))).toEqual(["B > C"]);
    expect(taken(pageOf({ items: [CHLORIDE, "CCN", { arrow: 2.5 }, AMIDE], beside: 3.8 }))).toEqual(["A + B > C"]);
    expect(taken(pageOf({ items: [CHLORIDE, "CCN", { arrow: 2.5 }, AMIDE], beside: 4.2 }))).toEqual(["B > C"]);
  });

  it("two starting materials one under the other, with no plus: both, whether the arrow stands alone or a scheme goes on from it", () => {
    const alone = pageOf({ items: [CHLORIDE, "CCN", { arrow: 2.5 }, AMIDE] });
    expect(taken(under(alone, "B", -3, -4))).toEqual(["A + B > C"]);
    const goesOn = pageOf({ items: [CHLORIDE, "CCN", { arrow: 2.5 }, AMIDE, { arrow: 2.5 }, "NCc1ccccc1"] });
    expect(taken(under(goesOn, "B", -3, -4))).toEqual(["A + B > C", "C > D"]);
  });

  it("a reaction broken over two lines: its starting materials on both", () => {
    // (A + B, and under them C with the arrow and its product)
    const p = pageOf({ items: [CHLORIDE, "+", "CCN"] }, { items: ["CCO", { arrow: 2.5 }, AMIDE], y: -4, x: 4 });
    expect(taken(p)).toEqual(["A + B + C > D"]);
  });

  it("an arrow that points down, or up", () => {
    for (const turn of [-1, 1]) {
      const p = pageOf({ items: [ACID, { arrow: 2.5 }, CHLORIDE, { arrow: 2.5 }, AMIDE] });
      // (the row turned as a whole; the structures drawn as they were)
      const middles = new Map<string, { x: number; y: number }>();
      for (const of of ["A", "B", "C"]) {
        const atoms = p.model.atoms.filter((a) => letter(a.id) === of);
        const mid = (axis: "x" | "y") => (Math.min(...atoms.map((a) => a[axis])) + Math.max(...atoms.map((a) => a[axis]))) / 2;
        middles.set(of, { x: mid("x"), y: mid("y") });
      }
      const atoms = p.model.atoms.map((a) => {
        const m = middles.get(letter(a.id))!;
        return { ...a, x: a.x - m.x, y: a.y - m.y + turn * m.x };
      });
      const arrows = p.arrows.map((a) => ({ ...a, x: 0, y: turn * a.x, angle: (turn * Math.PI) / 2 }));
      expect(taken({ model: { ...p.model, atoms }, arrows, pluses: [] }), `${turn}`).toEqual(["A > B", "B > C"]);
    }
  });
});

describe("two arrows give B and C, one above the other, and B + C give D", () => {
  /** A at the left, B and C `dy` bonds above and below its line, D past a third arrow; the "+" midway between B and C. */
  const apart = (dy: number, x: number, plus: boolean, [b, c] = ["CC(=O)O", "OCCO"]) =>
    drawn([["CC(=O)OCCO", 0, 0], [b, x + 3, dy], [c, x + 3, -dy], ["OC(=O)CCCO", x + 13, 0]], [[3, 0.6, x, dy - 0.4], [3, -0.6, x, 0.4 - dy], [x + 5.5, 0, x + 9.5, 0]], plus ? [[x + 3, 0]] : []);

  it("the last step takes both, however far above and below they stand, and each other arrow what it points at", () => {
    for (const [dy, x] of [[1.8, 5], [3, 6], [4, 6], [6, 8], [8, 9]])
      for (const pair of [["CC(=O)O", "OCCO"], ["CCO", "CC(=O)Cl"], ["Brc1ccccc1", "CB(O)O"]] as [string, string][]) {
        const p = apart(dy, x, true, pair);
        expect(taken(p), `${dy} ${pair}`).toEqual(["A > B", "A > C", "B + C > D"]);
        expect(saidOf(p)).toEqual(["", "", ""]);
      }
  });

  it("also where an arrow drawn aslant to the one stands level with the other, which is no reagent of it", () => {
    const [AMINE, THIOL] = ["Nc1ccccc1", "Sc1ccccc1"];
    const wide = (third: number, plus = true) =>
      drawn([["Oc1ccccc1", 0, 0], [AMINE, 8, 3], [THIOL, 8, -3], ["Fc1ccccc1", 18, third]], [[2.6, 0.6, 5.8, 2.2], [2.6, -0.6, 5.8, -2.2], [11, third, 15, third]], plus ? [[8, 0]] : []);
    for (const third of [0, 2, -2, 3]) {
      expect(taken(wide(third)), `${third}`).toEqual(["A > B", "A > C", "B + C > D"]);
      expect(saidOf(wide(third))).toEqual(["", "", ""]);
    }
    // (what a conversation is told, a set around the last step, and its reaction SMILES: the same)
    const p = wide(0);
    const doc = { ...emptyWorkspaceDocument(), ...p };
    const read = readOne(doc, inScope(doc, { page: true }), "arrow", 3) as { atTail: string[]; pastPoint: string[] };
    expect([read.atTail, read.pastPoint].map((refs) => refs.map((ref) => letter(Number(ref.split(":")[1]))).sort())).toEqual([["B", "C"], ["D"]]);
    const of = (one: string) => p.model.atoms.filter((x) => letter(x.id) === one).map((x) => x.id);
    expect(schemeRoles(doc, { x0: 6 * L, y0: -1e6, x1: 1e6, y1: 1e6 }, [of("B"), of("C"), of("D")])!.roles.map((r) => r?.role)).toEqual(["reactant", "reactant", "product"]);
    const last = { atoms: p.model.atoms.filter((x) => letter(x.id) !== "A"), bonds: p.model.bonds.filter((b) => letter(b.a) !== "A") };
    expect((reactionForSmiles({ ...last, arrows: [p.arrows[2]], pluses: p.pluses }) as { smiles: string }).smiles.split(">").map((side) => side.split(".").filter(Boolean).length)).toEqual([2, 0, 1]);
    // (a third arrow that starts under the one and over the other, at the plus, has both, and each of the first two still its own alone)
    const under = drawn([["Oc1ccccc1", 0, 0], [AMINE, 8, 3.5], [THIOL, 8, -2.5], ["Fc1ccccc1", 16, 0]], [[2.2, 0.6, 5.8, 2.25], [2.2, -0.6, 5.8, -2.25], [7.7, 0, 12, 0]], [[7.4, 0]]);
    expect(taken(under)).toEqual(["A > B", "A > C", "B + C > D"]);
    // (two reagents over an arrow with a plus between them are that arrow's, the one by the next arrow's starting material too)
    const over2 = drawn([["CC(=O)OCCO", 0, 0], ["CCO", 11, 0], ["CC=O", 20, 0], ["CCN", 4.5, 1.6], ["CB(O)O", 8.6, 1.6]], [[3, 0, 9.3, 0], [13, 0, 17, 0]], [[6.5, 1.6]]);
    expect(taken(over2)).toEqual(["A > B", "B > C"]);
    // (and a reagent that an arrow of its own gives, with no plus to it, stays the arrow's it is written over)
    const made = drawn([["CC(=O)OCCO", 0, 0], ["CCO", 11, 0], ["CC=O", 20, 0], ["CB(O)O", 6.5, 2], ["CB(Cl)Cl", 6.5, 10]], [[3, 0, 8.5, 0], [13, 0, 17, 0], [6.5, 8, 6.5, 4]]);
    expect(taken(made)).toEqual(["A > B", "B > C", "E > D"]);
    // (A over the middle of the row that both stand in, or at its left and higher)
    const over = drawn([["Oc1ccccc1", 3, 7], [AMINE, 0, 0], [THIOL, 6, 0], ["Fc1ccccc1", 16, 0]], [[2, 5.4, 0.3, 2], [4, 5.4, 5.7, 2], [9, 0, 13, 0]], [[3, 0]]);
    expect(taken(over)).toEqual(["A > B", "A > C", "B + C > D"]);
    const left = drawn([["Oc1ccccc1", -7, 3], [AMINE, 0, 5], [THIOL, 0, 0.5], ["Fc1ccccc1", 10, 0.5]], [[-4.5, 3.4, -2.8, 4.6], [-4.5, 2.4, -2.8, 1.2], [3, 0.5, 7, 0.5]], [[0, 2.75]]);
    expect(taken(left)).toEqual(["A > B", "A > C", "B + C > D"]);
  });

  it("two rows that meet, and three arrows out of one structure: all that the pluses join", () => {
    const meet = drawn([["CCBr", 0, 3], ["CC#N", 0, -3], ["CCN", 8, 3], ["CC(=O)Cl", 8, -3], ["CCNC(C)=O", 18, 0]], [[2, 3, 6, 3], [2, -3, 6, -3], [10.5, 0, 14.5, 0]], [[8, 0]]);
    expect(taken(meet)).toEqual(["A > C", "B > D", "C + D > E"]);
    const three = drawn([["CC(=O)OCCO", 0, 0], ["CCO", 9, 5], ["CCN", 9, 0], ["CCS", 9, -5], ["CCF", 18, 0]], [[2.5, 0.8, 7, 4], [2.5, 0, 7, 0], [2.5, -0.8, 7, -4], [11, 0, 15, 0]], [[9, 2.5], [9, -2.5]]);
    expect(taken(three)).toEqual(["A > B", "A > C", "A > D", "B + C + D > E"]);
  });

  it("where each of the two goes on by an arrow of its own, a plus between them gives neither the other's", () => {
    const each = drawn([["CC(=O)OCCO", 0, 0], ["Nc1ccccc1", 8, 3], ["Sc1ccccc1", 8, -3], ["CCF", 18, 3], ["CCCl", 18, -3]], [[3, 0.6, 5.6, 2.2], [3, -0.6, 5.6, -2.2], [11, 3, 15, 3], [11, -3, 15, -3]], [[8, 0]]);
    expect(taken(each)).toEqual(["A > B", "A > C", "B > D", "C > E"]);
  });

  it("one arrow's two products, a plus between them, and a next arrow: from the plus it starts from both, level with the one from that one", () => {
    const on = (y: number) => drawn([["CC(=O)OCCO", 0, 0], ["Nc1ccccc1", 9, 3], ["Sc1ccccc1", 9, -3], ["CCF", 19, y]], [[3, 0, 6, 0], [12, y, 16, y]], [[9, 0]]);
    expect(taken(on(0))).toEqual(["A > B + C", "B + C > D"]);
    expect(taken(on(-3))).toEqual(["A > B + C", "C > D"]);
  });

  it("so do one arrow's two products, a plus midway between them at its point", () => {
    for (const dy of [3.5, 6]) expect(taken(drawn([["CC(=O)OCCO", 0, 0], ["CC(=O)O", 9, dy], ["OCCO", 9, -dy]], [[3, 0, 7, 0]], [[9, 0]])), `${dy}`).toEqual(["A > B + C"]);
  });

  it("with no plus, the last step has the nearer, and the other is said; with neither near its tail, it has none", () => {
    for (const [dy, x] of [[3, 6], [4, 6]]) {
      expect(taken(apart(dy, x, false))).toEqual(["A > B", "A > C", "B > D"]);
      expect(saidOf(apart(dy, x, false))).toEqual(["", "", "left C"]);
    }
    expect(taken(apart(6, 8, false))).toEqual(["A > B", "A > C", " > D"]);
  });

  it("a plus midway between two rows, each with an arrow of its own, joins neither to the other's; nor one with a structure nearer it", () => {
    expect(taken(drawn([["CC(=O)O", 0, 4], ["OCCO", 11, 4], ["CCO", 0, -4], ["CC=O", 11, -4]], [[3, 4, 7, 4], [3, -4, 7, -4]], [[0, 0]]))).toEqual(["A > B", "C > D"]);
    const rows = drawn([["CC(=O)O", 0, 5], ["OCCO", 14, 5], ["CCO", 0, 0], ["CC(=O)Cl", 5, 0], ["CC=O", 14, 0], ["CCN", 0, -5], ["CCC", 14, -5]], [[4, 5, 9, 5], [7, 0, 10, 0], [4, -5, 9, -5]], [[2.5, 0]]);
    expect(taken(rows)).toEqual(["A > B", "C + D > E", "F > G"]);
  });
});
