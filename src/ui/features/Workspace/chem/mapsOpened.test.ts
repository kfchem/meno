/**
 * Workspaces saved with a mapped reaction pasted, as releases to v0.1.37 pasted one: the copy's arrow holding the first one's map, of the
 * first one's atoms (chem/mapsOpened). `mapsPasted.v0.1.37.json` was written by that release's own code, from made-up reactions. Opened,
 * no arrow has another's map: the copy has its own where the numbers it shows say which atom is which, and else none, and it is said.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import type { WorkspaceDocument } from "../document";
import type { Arrow } from "../store/types";
import { leftOutSaid, noting } from "../utils/readNotes";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { exportOf, mapAtoms, mapStanding, reactionOf } from "./atomMap";
import files from "./testdata/mapsPasted.v0.1.37.json";
import written from "./testdata/mapsPastedPages.v0.1.37.json";
import { editing, mapsAfresh, mapsShown, mappedPage, numbersOn } from "./testdata/mappedPage";

type Saved = { atoms: { id: number; el: string; x: number; y: number; map?: number }[]; arrows: (Arrow & { atomMap?: { shown: boolean } })[] } & Record<string, unknown>;

/** `saved` opened as a file is: the page, what was left out, and how each arrow's map stands - "3D" where it is written in 3D. */
function opened(saved: unknown) {
  const { value, left } = noting(() => readWorkspace(typeof saved === "string" ? saved : JSON.stringify(saved)));
  const e = editing();
  e.st().openWorkspace(value!, true);
  const d = e.now();
  const maps = d.arrows.map((a) => (a.atomMap ? mapStanding(a, d.model) : "none"));
  const in3d = d.arrows.map((a) => "map" in exportOf(e.st(), { arrow: a.id }));
  return { e, d, maps, in3d, left: value!.leftOut?.copiedMap ?? left.copiedMap ?? 0 };
}
/** Each arrow's map's atoms, and those of the structures the arrow takes. */
const itsOwn = (d: WorkspaceDocument) =>
  d.arrows.every((a) => {
    if (!a.atomMap) return true;
    const { reactants, products } = reactionOf(d.model, a, d.pluses);
    const taken = new Set([...reactants, ...products].flat());
    return [...mapAtoms(a.atomMap)].every((id) => taken.has(id));
  });
/** Whether each of a map's pairs is of two drawn atoms under one number. */
const pairsAgree = (d: WorkspaceDocument) =>
  d.arrows.every((a) => {
    const m = a.atomMap;
    return !m || m.maps[m.chosen].every((r, j) => m.product.drawnFrom[j] == null || (numbersOn(d, [m.product.drawnFrom[j]])[0] > 0 && numbersOn(d, [m.product.drawnFrom[j]])[0] === numbersOn(d, [m.reactant.drawnFrom[r]!])[0]));
  });
const ONE = [1, 2, 3, 4];
const atomsOf = (d: WorkspaceDocument) => d.model.atoms.map((a) => a.id);

describe("a workspace the release saved with a mapped reaction pasted", () => {
  // (what each opens to: the maps by arrow, the number left out)
  const known: [keyof typeof files, string[], number, number[]][] = [
    ["copied", ["ready", "ready"], 0, [...ONE, ...ONE, ...ONE, ...ONE]],
    ["a scheme copied", ["ready", "ready", "ready", "ready"], 0, Array(6).fill(ONE).flat()],
    ["the first deleted", ["ready"], 0, [...ONE, ...ONE]],
    ["the first's arrow deleted", ["ready"], 0, [...Array(8).fill(0), ...ONE, ...ONE]],
    ["on another page", ["ready"], 0, [...ONE, ...ONE]],
    // (in doubt: changed since, or two lying on one another - no number left of a map that is not there)
    ["the copy changed", ["ready", "none"], 1, [...ONE, ...ONE, ...Array(9).fill(0)]],
    ["copied twice to one place", ["ready", "none", "none"], 2, [...ONE, ...ONE, ...Array(16).fill(0)]],
    ["twice on another page", ["none", "none"], 2, Array(16).fill(0)],
  ];

  it.each(known)("%s", (name, maps, left, numbers) => {
    const page = opened(files[name]);
    const d = page.d;
    expect([page.maps, page.left, numbersOn(d, atomsOf(d))]).toEqual([maps, left, numbers]);
    expect(page.in3d).toEqual(maps.map((m) => m === "ready"));
    expect([itsOwn(d), pairsAgree(d)]).toEqual([true, true]);
    expect(mapsShown(d)).toEqual(mapsAfresh(d));
    // (saved and opened again: as it is, and nothing more to say)
    const again = opened(workspaceText(page.e.st()));
    expect([again.maps, again.left, mapsShown(again.d)]).toEqual([maps, 0, mapsShown(d)]);
  });

  it("says which map it is, as it opens", () => {
    expect(leftOutSaid(readWorkspace(JSON.stringify(files["the copy changed"]))!.leftOut)).toBe("1 copied reaction's atom map in the file could not be read and was left out.");
  });

  it("then each reaction is its own: written in 3D as itself, and not once it is changed; its arrow deleted, its numbers alone go", () => {
    const { e, d } = opened(files["copied"]);
    const [first, copy] = d.arrows;
    const mine = [...mapAtoms(copy.atomMap!)];
    e.st().deleteNamed({ atoms: [mine[3]] });
    expect([exportOf(e.st(), { arrow: copy.id }), "map" in exportOf(e.st(), { arrow: first.id })]).toEqual([{ refused: expect.any(String) }, true]);
    e.doc.undo();
    e.st().removeArrow(first.id);
    expect([numbersOn(e.now(), mapAtoms(first.atomMap!)), numbersOn(e.now(), mine)]).toEqual([Array(8).fill(0), [...ONE, ...ONE]]);
    e.doc.undo();
    e.st().removeArrow(copy.id);
    expect([numbersOn(e.now(), mapAtoms(first.atomMap!)), numbersOn(e.now(), mine)]).toEqual([[...ONE, ...ONE], Array(8).fill(0)]);
  });

  /** "copied" with its copy changed as given: that copy's atoms, in order - acetone's C, C, O, C, then the enol's. */
  const copyWith = (change: (atoms: Saved["atoms"], file: Saved) => void) => {
    const file = structuredClone(files["copied"]) as unknown as Saved;
    change(file.atoms.filter((a) => a.id >= 1000), file);
    return opened(file);
  };

  it("where the numbers on the copy do not say it: no map, whatever else would seem to", () => {
    const doubts: [string, (atoms: Saved["atoms"], file: Saved) => void][] = [
      ["one number gone", (a) => delete a[0].map],
      ["two atoms of a structure under one number", (a) => (a[3].map = 1)],
      ["the oxygen's number and a carbon's exchanged", (a) => ([a[1].map, a[2].map] = [3, 2])],
      ["the numbers of acetone's two methyls exchanged, alike as they are", (a) => ([a[0].map, a[3].map] = [4, 1])],
      ["numbers of a file's own", (a) => a.forEach((x) => (x.map = x.map! + 10))],
      ["another element", (a) => (a[2].el = "S")],
      ["the first's map hidden, so that nothing was numbered", (a, file) => (a.forEach((x) => delete x.map), file.arrows.forEach((x) => (x.atomMap!.shown = false)))],
    ];
    for (const [name, change] of doubts) {
      const page = copyWith(change);
      expect([page.maps, page.left, page.in3d], name).toEqual([["ready", "none"], 1, [true, false]]);
      expect(numbersOn(page.d, ONE), name).toEqual(name.includes("hidden") ? [0, 0, 0, 0] : ONE);
    }
    // (numbers that are not the map's stay with their atoms)
    expect(numbersOn(copyWith((a) => a.forEach((x) => (x.map = x.map! + 10))).d, [1000, 1001, 1002, 1003])).toEqual([11, 12, 13, 14]);
  });

  it("acetone's two methyls, alike in the drawing: each under the number the copy shows it by, moved or turned about as the copy may be", () => {
    for (const [name, change] of [
      ["as pasted", () => {}],
      ["the copy moved", (a: Saved["atoms"], file: Saved) => (a.forEach((x) => (x.x += 7)), (file.arrows[1].x += 7))],
      ["the copy turned over", (a: Saved["atoms"], file: Saved) => (a.forEach((x) => (x.x = -x.x)), (file.arrows[1].x *= -1), (file.arrows[1].angle = 180 - file.arrows[1].angle))],
    ] as [string, (a: Saved["atoms"], file: Saved) => void][]) {
      let shows: (number | undefined)[] = [];
      const page = copyWith((a, file) => {
        change(a, file);
        shows = a.map((x) => x.map);
      });
      expect([page.maps, page.left, itsOwn(page.d), pairsAgree(page.d)], name).toEqual([["ready", "ready"], 0, true, true]);
      expect(numbersOn(page.d, atomsOf(page.d).filter((id) => id >= 1000)), name).toEqual(shows);
    }
  });
});

describe("a copy put down by the first, whose arrow takes structures of both", () => {
  /** "a scheme copied", its copy moved to `by` from the first: each of the four maps by whose atoms it holds, after `change`. */
  const by = (x: number, y: number, change: (file: Saved) => void = () => {}) => {
    const file = structuredClone(files["a scheme copied"]) as unknown as Saved;
    const [first, copy] = [file.atoms[0], file.atoms.find((a) => a.id >= 1000)!];
    const [dx, dy] = [first.x + x - copy.x, first.y + y - copy.y];
    for (const a of file.atoms) if (a.id >= 1000) [a.x, a.y] = [a.x + dx, a.y + dy];
    for (const a of file.arrows.slice(2)) [a.x, a.y] = [a.x + dx, a.y + dy];
    change(file);
    const page = opened(file);
    const whose = page.d.arrows.map((a) => {
      if (!a.atomMap) return "none";
      const ids = [...mapAtoms(a.atomMap)];
      return ids.every((id) => id < 1000) ? "the first's" : ids.every((id) => id >= 1000) ? "the copy's" : "of both";
    });
    expect([pairsAgree(page.d), page.left], `${x}, ${y}`).toEqual([true, whose.filter((w) => w === "none").length]);
    return whose;
  };

  it("each its own, however near they lie, as each lies from its arrow; just on one another, the first's kept and the copy's left out", () => {
    for (const [x, y] of [[0, 6], [0, -6], [2, 6], [-2.5, -7], [0, 12], [0, 0.4], [0.3, -0.5], [4, 1], [1.8, 0]]) expect(by(x, y), `${x}, ${y}`).toEqual(["the first's", "the first's", "the copy's", "the copy's"]);
    expect(by(0, 0)).toEqual(["the first's", "the first's", "none", "none"]);
  });

  it("with one arrow of the two deleted and the structures on one another: none, as the other may be either's", () => {
    for (const [x, y] of [[0, 0], [0, 1.8], [0.3, -0.5]]) {
      expect(by(x, y, (file) => file.arrows.splice(0, 2)), `the first's deleted: ${x}, ${y}`).toEqual(["none", "none"]);
      expect(by(x, y, (file) => file.arrows.splice(2, 2)), `the copy's deleted: ${x}, ${y}`).toEqual(["none", "none"]);
    }
  });

  it("the copy's own as well where the first's arrow was deleted, its numbers left on its structures", () => {
    for (const y of [6, -6, 12]) expect(by(0, y, (file) => file.arrows.splice(0, 1)), String(y)).toEqual(["the first's", "the copy's", "the copy's"]);
  });
});

/**
 * Pages the release's own code wrote as somebody might work: a made-up scheme mapped, then copied, pasted here and there and on itself, moved,
 * an arrow or an atom deleted, numbers written, a map hidden or renumbered - taken at random from some thousands so written, and those of
 * them that were read wrongly while this was made. Each atom and arrow stands with what it is: the first page's atom or arrow it is a copy
 * of, and the paste it came with (0 for the first). Short: what is the same on every page once (`rest`, `maps`), places to four decimals,
 * and no molecules in 3D.
 */
describe("pages of copies as the release wrote them, each atom and arrow known", () => {
  type Page = { did: string; nextId: number; atoms: [number, string, number, number, number | null, number, number][]; bonds: number[][]; arrows: [number, number, number, number | null, number, number][] };
  const { rest, maps, pages } = written as unknown as { rest: { arrow: object }; maps: NonNullable<Arrow["atomMap"]>[]; pages: Page[] };
  const { arrow, ...page } = rest;
  const savedOf = (p: Page) => ({
    ...page,
    nextId: p.nextId,
    atoms: p.atoms.map(([id, el, x, y, map]) => ({ id, x, y, r: 0.9, el, ...(map == null ? {} : { ...(map ? { map } : {}), numberShown: "map" }) })),
    bonds: p.bonds.map(([id, a, b, order, reactingCentre]) => ({ id, a, b, order, ...(reactingCentre ? { reactingCentre } : {}) })),
    arrows: p.arrows.map(([id, x, y, map]) => ({ ...arrow, id, x, y, ...(map == null ? {} : { atomMap: maps[map] }) })),
  });
  /** Whose atoms each arrow's map holds: its "own"; "changed", so that it says it is to be made anew; "none"; else what is wrong with it. */
  const whose = (d: WorkspaceDocument, p: Page) => {
    const is = new Map(p.atoms.map(([id, , , , , of, paste]) => [id, { of, paste }]));
    return d.arrows.map((a, i) => {
      if (!a.atomMap) return "none";
      if (mapStanding(a, d.model) === "changed") return "changed";
      const [of, paste] = p.arrows[i].slice(4) as number[];
      const step = of - 9001;
      const held = [a.atomMap.reactant, a.atomMap.product].flatMap((side, k) => side.drawnFrom.flatMap((id, j) => (id == null ? [] : [{ ...is.get(id)!, should: 100 * (step + k) + j + 1 }])));
      return held.some((x) => x.of !== x.should) ? "ANOTHER ATOM" : held.some((x) => x.paste !== paste) ? "ANOTHER'S" : "own";
    });
  };
  // (page by page, arrow by arrow: none where an arrow was deleted from between structures lying on one another, or a copy was changed)
  const known: string[] = [
    "own own own own own own",
    "own own own own own own",
    "own own own",
    "own own own own",
    "own own own own",
    "none",
    "own own none none own",
    "own none own",
    "own own own none own own none own",
    "none",
    "own own",
    "own own",
    "changed own own",
    "none own own own own own",
    "none none",
    "none",
    "own none own",
    "none",
    "own none own none own",
    "none none",
    "own own own none none own none none",
    "none none",
    "none none none none",
    "changed changed own none own own",
  ];

  it.each(pages.map((p, i) => [p.did, i] as const))("%s (%i)", (_did, i) => {
    const { d, left } = opened(savedOf(pages[i]));
    const is = whose(d, pages[i]);
    expect(is.join(" ")).toBe(known[i]);
    expect(left).toBe(is.filter((w) => w === "none").length);
    expect(pairsAgree({ ...d, arrows: d.arrows.filter((a) => mapStanding(a, d.model) !== "changed") })).toBe(true);
  });
});

describe("a map that is its arrow's stays as it was saved", () => {
  const saved = (d: WorkspaceDocument) => workspaceText(editing(d).st());
  const same = (d: WorkspaceDocument) => {
    const page = opened(saved(d));
    expect(page.left).toBe(0);
    expect(page.d.arrows.map((a) => a.atomMap)).toEqual(d.arrows.map((a) => a.atomMap));
    return page;
  };

  it("on a page of mapped schemes; of a drawing changed since; with one side of it gone, or drawn anew", () => {
    const { d, ids, arrows } = mappedPage(2, { rows: 2 });
    expect(same(d).maps).toEqual(Array(4).fill("ready"));
    const e = editing(d);
    e.st().deleteNamed({ atoms: [ids[0][3]] });
    expect(same(e.now()).maps).toEqual(["changed", "ready", "ready", "ready"]);
    e.st().deleteNamed({ atoms: ids[0] });
    expect(same(e.now()).maps[0]).toBe("changed");
    e.doc.edit("drawn anew", (x) => ({ ...x, model: { ...x.model, atoms: [...x.model.atoms, { id: 8000, el: "N", x: 0, y: 0, r: 0.9 }] } }));
    expect(same(e.now()).maps[0]).toBe("changed");
    // (its arrow moved off, away from every structure)
    const f = editing(d);
    f.doc.edit("arrow moved", (x) => ({ ...x, arrows: x.arrows.map((a) => (a.id === arrows[0] ? { ...a, y: a.y + 900 } : a)) }));
    same(f.now());
  });

  it("one that holds the structures of the row below as well, from before an arrow took its own step alone", () => {
    const { d } = mappedPage(1, { rows: 2, solids: false });
    const [a, b] = d.arrows.map((x) => x.atomMap!);
    const join = (p: typeof a.reactant, q: typeof a.reactant) => ({ atoms: [...p.atoms, ...q.atoms], bonds: [...p.bonds, ...q.bonds.map((x) => ({ ...x, a1: x.a1 + p.atoms.length, a2: x.a2 + p.atoms.length }))], drawnFrom: [...p.drawnFrom, ...q.drawnFrom] });
    const reactant = join(a.reactant, b.reactant);
    const both = { ...a, reactant, product: join(a.product, b.product), maps: [reactant.atoms.map((_, i) => i)], drawnAs: "of both rows" };
    const page = same({ ...d, arrows: d.arrows.map((x) => ({ ...x, atomMap: both })) });
    expect(page.maps).toEqual(["changed", "changed"]);
  });
});
