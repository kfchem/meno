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
import { emptyWorkspaceDocument, setAtomMap, type WorkspaceDocument } from "../document";
import type { Arrow, Model, Plus } from "../store/types";
import { schemeRoles } from "../workflow/schemeRoles";
import { reactionOf } from "./atomMap";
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
      const { asNearAnotherArrow } = readOne(doc, inScope(doc, { page: true }), "arrow", id) as { asNearAnotherArrow?: string[] };
      expect(asNearAnotherArrow?.map((ref) => letter(Number(ref.split(":")[1])))).toEqual(["E"]);
    }
    const structures = ["A", "B", "C", "D", "E"].map((of) => p.model.atoms.filter((x) => letter(x.id) === of).map((x) => x.id));
    expect(schemeRoles(doc, { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 }, structures)!.said).toContain("1 structure as near one arrow as another: join it to its own with a plus");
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

  it("a wide space with a plus in it, up to four bonds; past that a structure stands apart", () => {
    expect(taken(pageOf({ items: [CHLORIDE, "+", "CCN", { arrow: 2.5 }, AMIDE], beside: 3.8 }))).toEqual(["A + B > C"]);
    expect(taken(pageOf({ items: [CHLORIDE, "+", "CCN", { arrow: 2.5 }, AMIDE], beside: 4.2 }))).toEqual(["B > C"]);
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
