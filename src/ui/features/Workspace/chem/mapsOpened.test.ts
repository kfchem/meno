/**
 * Workspaces saved with a mapped reaction pasted, as releases to v0.1.37 pasted one: the copy's arrow holding the first one's map, of the
 * first one's atoms (chem/mapsOpened). `mapsPasted.v0.1.37.json` was written by that release's own code, from made-up reactions. Opened,
 * no arrow has another's map: the copy has its own where the numbers it shows say which atom is which, and else none, and it is said.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { watchConfiguration } from "../configuration/watch";
import type { WorkspaceDocument } from "../document";
import type { Arrow } from "../store/types";
import { currentForm, RECORD, WORKSPACE } from "../../../../lib/fileForms";
import { readRecord, recordText } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { leftOutSaid, noting } from "../utils/readNotes";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { exportOf, mapAtoms, mapStanding, reactionOf } from "./atomMap";
import files from "./testdata/mapsPasted.v0.1.37.json";
import since from "./testdata/mapsPastedMoved.v0.1.37.json";
import written from "./testdata/mapsPastedPages.v0.1.37.json";
import stated from "./testdata/mapsPastedStated.v0.1.37.json";
import { copied, editing, mapsAfresh, mapsShown, mappedPage, numbersOn, put, select } from "./testdata/mappedPage";
import { schemeOf } from "./testdata/reactionStep";
import { measured } from "../../../../testing/timeouts";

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
/** `text` as saved in the form before a page said that each arrow's map is its own, or in an earlier one. */
const inForm = (text: string, version = 7) => JSON.stringify({ ...JSON.parse(text), version });
/** Each arrow's map's atoms, and those of the structures the arrow takes. */
const itsOwn = (d: WorkspaceDocument) =>
  d.arrows.every((a) => {
    if (!a.atomMap) return true;
    const { reactants, products } = reactionOf(d.model, a, d.pluses, [a]);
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

  it("a quadruple bond in the structures: the copy has its own map, and none where one of the two has a triple bond there", () => {
    type Bond = { a: number; b: number; order: number; quadruple?: true };
    // (the first reaction's bond from atom 2 to atom 3, in its map as well, and the copy's)
    const page = (first: boolean, copy: boolean) =>
      copyWith((_, file) => {
        const bonds = file.bonds as Bond[];
        for (const [a, b, quadruple] of [[2, 3, first], [1001, 1002, copy]] as const) {
          const bond = bonds.find((x) => Math.min(x.a, x.b) === a && Math.max(x.a, x.b) === b)!;
          Object.assign(bond, { order: 3 }, quadruple ? { quadruple } : {});
        }
        for (const { atomMap } of file.arrows) atomMap!.drawnAs = atomMap!.drawnAs!.replace(/((?:2-3|3-2):)2:/, `$1${first ? "3q" : "3"}:`);
      });
    expect([page(true, true).maps, page(false, false).maps]).toEqual([["ready", "ready"], ["ready", "ready"]]);
    expect([page(true, false).maps, page(false, true).maps]).toEqual([["ready", "none"], ["ready", "none"]]);
  });

  it("acetone's two methyls, alike in the drawing: each under the number the copy shows it by, moved or turned about as the copy may be", () => {
    for (const [name, change] of [
      ["as pasted", () => {}],
      ["the two under each other's number", (a: Saved["atoms"]) => ([a[0].map, a[3].map] = [4, 1])],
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

/**
 * Pages the release's own code wrote, of made-up reactions whose structures state a configuration - stereocentres, in a chain and on a ring, a
 * double bond's E or Z, an axis, an odd cumulene's ends - each kept by the ids of the atoms round it: a mapped reaction, its copy, a second
 * copy of it, and the copy's copy within a bond of the first. Each atom stands with what it is: the atom of the first page it is a copy of,
 * and the paste it came with (0 for the first). The four arrows' maps are the first one's, held once.
 */
describe("pages of copies as the release wrote them, their structures' configurations kept", () => {
  type Page = Record<string, unknown> & { row: string; atoms: [number, string, number, number, number, number, object][]; arrows: Arrow[]; map: NonNullable<Arrow["atomMap"]> };
  const pages = stated as unknown as Page[];

  it.each(pages.map((p) => [p.row, p] as const))("%s: each copy has its own map", (_row, { row: _, map, ...p }) => {
    const configured = p.atoms.filter((a) => "config" in a[6]).length + (p.bonds as object[]).filter((b) => "config" in b).length;
    expect(configured).toBeGreaterThan(3);
    const page = opened({
      ...p,
      atoms: p.atoms.map(([id, el, x, y, , , more]) => ({ id, el, x, y, r: 0.9, numberShown: "map", ...more })),
      arrows: p.arrows.map((a) => ({ ...a, atomMap: map })),
      pluses: [],
    });
    const { d } = page;
    // (atom by atom: that one of the copy which is of the first page's atom the map names)
    const ofPaste = (n: number) => new Map(p.atoms.flatMap(([id, , , , of, paste]) => (paste === n ? [[of, id] as const] : [])));
    d.arrows.forEach((a, n) =>
      ([[map.reactant, a.atomMap!.reactant], [map.product, a.atomMap!.product]] as const).forEach(([first, own]) => expect(own.drawnFrom).toEqual(first.drawnFrom.map((id) => (id == null ? null : ofPaste(n).get(id))))),
    );
    expect([page.left, page.maps.includes("changed"), pairsAgree(d)]).toEqual([0, false, true]);
    const again = opened(workspaceText(page.e.st()));
    expect([again.left, again.d.arrows.map((a) => a.atomMap)]).toEqual([0, d.arrows.map((a) => a.atomMap)]);
  });
});

describe("a copied reaction whose structures state a configuration", () => {
  /** (E)-pent-3-en-2-ol hydrogenated, mapped, and its copy with the first one's map, as the release left it: the file, its copy's atoms changed by `change`. */
  const saved = (change: (atoms: Set<number>, file: Saved) => void = () => {}) => {
    const { model, arrows } = schemeOf(["C[C@H](O)/C=C/C", "C[C@H](O)CCC"], [6]);
    const e = editing();
    const stop = watchConfiguration(e.store, e.doc);
    e.st().pasteModel({ ...model, arrows: arrows.map((a) => ({ ...a, atomMap: { ...a.atomMap!, shown: true } })) });
    select(e, atomsOf(e.now()), [e.now().arrows[0].id]);
    const { atoms } = put(e, copied(e));
    stop();
    const file = JSON.parse(workspaceText(e.st())) as Saved & { bonds: { a: number; stereo?: string }[] };
    // (a centre on each side, and the double bond)
    expect(e.now().model.atoms.filter((a) => a.config).length + e.now().model.bonds.filter((b) => b.config).length).toBe(6);
    Object.assign(file, { version: 6 });
    file.arrows[1].atomMap = file.arrows[0].atomMap;
    change(new Set(atoms), file);
    return opened(file);
  };

  it("the copy has its own map, each atom under the number it shows", () => {
    const page = saved();
    const [first, copy] = page.d.arrows.map((a) => [...mapAtoms(a.atomMap!)]);
    expect([page.maps, page.left, page.in3d, itsOwn(page.d), pairsAgree(page.d)]).toEqual([["ready", "ready"], 0, [true, true], true, true]);
    expect([first, copy].map((ids) => numbersOn(page.d, ids))).toEqual(Array(2).fill([1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6]));
    expect(new Set([...first, ...copy]).size).toBe(24);
  });

  it("the copy is another structure, its wedges turned over since: no map, and it is said", () => {
    const page = saved((copy, file) => {
      for (const b of (file as unknown as { bonds: { a: number; stereo?: string }[] }).bonds) if (copy.has(b.a) && (b.stereo === "up" || b.stereo === "down")) b.stereo = b.stereo === "up" ? "down" : "up";
      for (const a of file.atoms) if (copy.has(a.id)) delete (a as { config?: unknown }).config;
    });
    expect([page.maps, page.left]).toEqual([["ready", "none"], 1]);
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

describe("a copy's arrow drawn before the first's, or put between other structures", () => {
  /** "copied" with the copy brought `y` below the first, changed as given: the page, and arrow by arrow whose atoms its map holds. */
  const near = (y: number, change: (file: Saved, copy: Saved["atoms"]) => void) => {
    const file = structuredClone(files["copied"]) as unknown as Saved;
    const copy = file.atoms.filter((a) => a.id >= 1000);
    const [dx, dy] = [file.arrows[0].x - file.arrows[1].x, file.arrows[0].y + y - file.arrows[1].y];
    for (const a of [...copy, file.arrows[1]]) [a.x, a.y] = [a.x + dx, a.y + dy];
    change(file, copy);
    const page = opened(file);
    const whose = page.d.arrows.map((a) => {
      const ids = a.atomMap ? [...mapAtoms(a.atomMap)] : [];
      return !a.atomMap ? "none" : ids.every((id) => id < 1000) ? "the first's" : ids.every((id) => id >= 1000) ? "the copy's" : "of both";
    });
    return { ...page, whose };
  };
  /** The first's own arrow deleted once its reaction was copied, and brought back or drawn anew: its number is the last given. */
  const anew = (file: Saved) => (file.arrows = [file.arrows[1], { ...file.arrows[0], id: 9200 }]);

  it("the first's arrow drawn anew once its reaction was copied: the first keeps its map, and the copy has its own", () => {
    for (const y of [6, -6, 12, 300]) {
      const page = near(y, anew);
      expect([page.whose, page.maps, page.left], String(y)).toEqual([["the copy's", "the first's"], ["ready", "ready"], 0]);
    }
  });

  it("and the copy changed since: the first keeps its map, the copy has none, and it is said", () => {
    const changes: [string, (copy: Saved["atoms"]) => void][] = [
      ["a number gone", (a) => delete a[0].map],
      ["another element", (a) => (a[2].el = "S")],
      ["its structures without numbers", (a) => a.forEach((x) => delete x.map)],
    ];
    for (const y of [6, -6, 12, 300]) {
      for (const [name, change] of changes) {
        const page = near(y, (file, copy) => (change(copy), anew(file)));
        expect([page.whose, page.left], `${name}, ${y}`).toEqual([["none", "the first's"], 1]);
        expect(numbersOn(page.d, [...ONE, 101, 102, 103, 104]), `${name}, ${y}`).toEqual([...ONE, ...ONE]);
      }
    }
  });

  it("the first's arrow turned about, a copy on it or within two bonds of it: the first keeps its map, whichever arrow stands nearer its structures", () => {
    for (const y of [0.9, -0.9, 1.8, -1.8, 3]) {
      for (const by of [0, 1.8, -1.8, 3.6, -3.6]) {
        const page = near(y, (file) => ((file.arrows[0].angle += 180), (file.arrows[1].y += by)));
        expect([page.whose, page.left], `${y}, ${by}`).toEqual([["the first's", "none"], 1]);
      }
    }
  });

  /** The copy's structures as others, with no numbers: an arrow copied alone, and put between what was drawn there. */
  const others = (copy: Saved["atoms"]) => copy.forEach((a, i) => (delete a.map, delete (a as { numberShown?: string }).numberShown, (a.el = i % 4 === 2 ? "N" : "C")));

  it("an arrow copied alone for other structures, the first's arrow deleted: no map, as none is its own, and no number left of it", () => {
    for (const y of [6, -6, 12, 300]) {
      const page = near(y, (file, copy) => (others(copy), file.arrows.shift()));
      expect([page.whose, page.left, page.in3d], String(y)).toEqual([["none"], 1, [false]]);
      expect(numbersOn(page.d, atomsOf(page.d)), String(y)).toEqual(Array(16).fill(0));
    }
  });

  it("nor where it leads from one of the map's own to another structure; each of two such arrows the same", () => {
    // (turned down from the acetone to what is drawn below it, the enol standing where it did)
    const down = near(6, (file, copy) => {
      others(copy);
      const drop = copy.slice(4);
      const [dx, dy] = [1.6 - drop[1].x, -12 - drop[1].y];
      for (const a of drop) [a.x, a.y] = [a.x + dx, a.y + dy];
      for (const a of copy.slice(0, 4)) a.y += 60;
      file.arrows = [{ ...file.arrows[1], x: 1.6, y: -6, angle: -90 }];
    });
    expect([down.whose, down.left]).toEqual([["none"], 1]);
    const two = near(300, (file, copy) => (others(copy), (file.arrows = [file.arrows[1], { ...file.arrows[1], id: 9101, y: file.arrows[1].y + 1 }])));
    expect([two.whose, two.left]).toEqual([["none", "none"], 2]);
  });

  it("nor where it was put down past the reaction, over or under what was drawn there, a bond or two from it: that is no reagent of the map's", () => {
    for (const up of [1, -1]) {
      for (const bonds of [1, 1.5, 2]) {
        for (const from of [0, 1.8]) {
          const page = near(300, (file, copy) => {
            others(copy);
            // (the arrow four bonds on from the enol, one compound by its point and the other away from both)
            const [point, compound] = [30, copy.slice(0, 4)];
            const by = [point - from - Math.max(...compound.map((a) => a.x)), up > 0 ? -bonds * 1.8 - Math.max(...compound.map((a) => a.y)) : bonds * 1.8 - Math.min(...compound.map((a) => a.y))];
            for (const a of compound) [a.x, a.y] = [a.x + by[0], a.y + by[1]];
            for (const a of copy.slice(4)) a.y += 60;
            file.arrows = [{ ...file.arrows[1], x: point - 3.6, y: 0 }];
          });
          expect([page.whose, page.left], `${up}, ${bonds}, ${from}`).toEqual([["none"], 1]);
        }
      }
    }
  });

  it("the arrow of a reaction itself, moved off its structures or turned about between them, or taken to others with no arrow gone from the page: its map stays", () => {
    const alone = (change: (arrow: Saved["arrows"][number], file: Saved) => void) =>
      near(300, (file, copy) => {
        others(copy);
        change(file.arrows[0], file);
        file.arrows.pop();
      }).whose;
    expect(alone((a) => (a.y += 3))).toEqual(["the first's"]);
    expect(alone((a) => (a.angle += 180))).toEqual(["the first's"]);
    expect(alone((a, file) => ([a.id, a.x, a.y] = [1, file.arrows[1].x, file.arrows[1].y]))).toEqual(["the first's"]);
    // (and one drawn before it gone: it may be that one's copy)
    expect(alone((a, file) => ([a.id, a.x, a.y] = [2, file.arrows[1].x, file.arrows[1].y]))).toEqual(["none"]);
  });

  /** A reagent of seven carbons written over an arrow (`up` 1) or under it (-1), as long as the arrow: nearer both its ends than the reaction's own structures. */
  const reagentAlong = (file: Saved, arrow: Saved["arrows"][number], up: number) => {
    const chain = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ id: 500 + i, el: "C", x: arrow.x + (i - 3) * 1.2, y: arrow.y + up * (0.9 + 0.9 * (i % 2)) }));
    file.atoms.push(...chain);
    (file.bonds as object[]).push(...chain.slice(1).map((c, i) => ({ id: 510 + i, a: chain[i].id, b: c.id, order: 1 })));
  };
  const withoutCopy = (file: Saved) => {
    file.atoms = file.atoms.filter((a) => a.id < 1000);
    file.bonds = (file.bonds as { a: number }[]).filter((b) => b.a < 1000);
  };

  it("an arrow deleted, drawn anew and mapped under a reagent as long as it, nothing copied: its map stays, turned about since or not", () => {
    for (const up of [1, -1]) {
      for (const turn of [0, 180]) {
        const page = near(300, (file) => {
          withoutCopy(file);
          reagentAlong(file, file.arrows[0], up);
          file.arrows = [{ ...file.arrows[0], id: 9200, angle: turn }];
        });
        expect([page.whose, page.maps, page.left], `${up}, ${turn}`).toEqual([["the first's"], ["ready"], 0]);
      }
    }
  });

  it("the first's arrow moved along with its reagent, and of the copy its arrow alone left: the first keeps its map", () => {
    for (const y of [6, -6, 9, -9, 14.4, -14.4]) {
      for (const by of [4.5, 5.4]) {
        const page = near(y, (file) => {
          withoutCopy(file);
          file.arrows[0].x += by;
          [file.arrows[0].id, file.arrows[1].id] = [1, 2];
          reagentAlong(file, file.arrows[0], y > 0 ? -1 : 1);
        });
        expect([page.whose, page.left], `${y}, ${by}`).toEqual([["the first's", "none"], 1]);
      }
    }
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
    "own own own own own own own own",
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
    "own none",
    "own own own none none own none none",
    "none none",
    "own none none none",
    "changed changed own none own own",
  ];

  it.each(pages.map((p, i) => [p.did, i] as const))("%s (%i)", (_did, i) => {
    const { e, d, left } = opened(savedOf(pages[i]));
    const is = whose(d, pages[i]);
    expect(is.join(" ")).toBe(known[i]);
    expect(left).toBe(is.filter((w) => w === "none").length);
    expect(pairsAgree({ ...d, arrows: d.arrows.filter((a) => mapStanding(a, d.model) !== "changed") })).toBe(true);
    // (saved and opened again, and once more: every map as it is, and nothing more to say)
    let text = workspaceText(e.st());
    for (let k = 0; k < 2; k++) {
      const again = opened(text);
      expect([again.left, whose(again.d, pages[i]).join(" "), again.d.arrows.map((a) => a.atomMap), mapsShown(again.d)]).toEqual([0, known[i], d.arrows.map((a) => a.atomMap), mapsShown(d)]);
      text = workspaceText(again.e.st());
    }
  });
});

describe("pages on which an arrow or a structure was moved, or a structure deleted or changed, since the paste", () => {
  type Page = { atoms: { id: number; el: string; x: number; y: number; map?: number }[]; bonds: { id: number; a: number; b: number }[]; arrows: { id: number; x: number; y: number; angle: number; atomMap?: number }[] };
  const { maps, pages } = since as unknown as { maps: NonNullable<Arrow["atomMap"]>[]; pages: Record<keyof typeof since.pages, Page> };
  const savedOf = (p: Page) => ({ ...p, arrows: p.arrows.map(({ atomMap: k, ...a }) => ({ ...a, ...(k == null ? {} : { atomMap: maps[k] }) })) });
  /** The atoms each arrow's map is of, a run of them by its ends; none where it has no map. */
  const held = (arrows: readonly { atomMap?: Arrow["atomMap"] }[]) => {
    const run = (ids: number[]) => ids.reduce<number[][]>((runs, id) => { const last = runs[runs.length - 1]; if (last && id === last[1] + 1) last[1] = id; else runs.push([id, id]); return runs; }, []).map(([p, q]) => (p === q ? `${p}` : `${p}-${q}`)).join(" ");
    return arrows.map((a) => (a.atomMap ? [a.atomMap.reactant, a.atomMap.product].map((side) => run(side.drawnFrom.filter((id): id is number => id != null))).join(" > ") : "none"));
  };
  const known: [keyof typeof pages, string[]][] = [
    // (the first's arrow stands where it stood; the pasted one, at nothing now, is no longer said to be of the first's atoms)
    ["the pasted arrow dragged away", ["1-5 > 6-10", "none"]],
    ["the pasted arrow dragged away, its row farther below", ["1-5 > 6-10", "none"]],
    ["five pastes, some on others", ["1-3 > 4-6", "12-14 > 15-17", "23-25 > 26-28", "34-36 > 37-39", "none", "46-48 > 49-51"]],
    // (no map of structures of two rows: each whole row has its own, the one that lacks a structure none)
    ["three rows, a structure of the last deleted", ["1-4 > 5-8", "13-16 > 17-20", "none"]],
    ["four rows, a structure of the last not copied", ["1-5 > 6-10", "15-19 > 20-24", "29-33 > 34-38", "none"]],
    ["every row turned about but the first's product", ["6 8-11 > 15-18", "15-18 > 22-26", "none", "none"]],
    ["an atom of the copy drawn as another", ["1-5 19 > 6-10 21", "none"]],
    ["a hydride more on the copy's metal", ["none"]],
    // (each of the two structures shows a number of the other's: the map's too, and off with the rest)
    ["an atom of the copy's changed places with one of its product", ["1-12 > 13-21", "13-21 > 22-28", "none", "none"]],
    // (a copy whose own arrow of the two steps is gone: the one at it is not the first's)
    ["a copy's first arrow deleted, an atom of the first's drawn anew", ["1-7 > 8-14", "none", "none", "81-87 > 88-94", "88-94 > 95-101"]],
    ["a map that pairs nothing, the first's arrow deleted", ["none", "none", "none"]],
  ];

  it.each(known)("%s", (name, own) => {
    const page = opened(savedOf(pages[name]));
    expect([held(page.d.arrows), page.left]).toEqual([own, own.filter((x) => x === "none").length]);
    // (a map left out leaves no number and no reacting centre on the copy, one changed since or not, to a drawn hydrogen's bond too)
    expect(mapsShown(page.d)).toEqual(mapsAfresh(page.d));
    const again = opened(workspaceText(page.e.st()));
    expect([held(again.d.arrows), again.left, mapsShown(again.d)]).toEqual([own, 0, mapsShown(page.d)]);
    // (and whichever arrow is listed first, as a copy's record lists those chosen: the first is the one drawn first)
    const other = opened(savedOf({ ...pages[name], arrows: [...pages[name].arrows].reverse() }));
    expect([held([...other.d.arrows].reverse()), other.left]).toEqual([own, page.left]);
  });

  it("a hydride is an atom of its metal's structure: without the one drawn since, the copy is the map's and has its own", () => {
    const page = pages["a hydride more on the copy's metal"];
    const { d, left } = opened(savedOf({ ...page, atoms: page.atoms.filter((a) => a.id !== 160), bonds: page.bonds.filter((b) => b.a !== 160 && b.b !== 160) }));
    expect([held(d.arrows), left]).toEqual([["130-137 139 > 118-125 127-129"], 0]);
  });

  /** A page that never held a copy: opened, each map is as it was saved, its numbers and centres with it, and nothing is said. */
  const whole = (page: Page) => {
    const saved = savedOf(page);
    const { d, left } = opened(saved);
    expect([held(d.arrows), left]).toEqual([held(saved.arrows), 0]);
    expect(numbersOn(d, page.atoms.map((a) => a.id))).toEqual(page.atoms.map((a) => a.map ?? 0));
  };
  const alone = pages["one reaction, its arrow moved"];

  it.each(["one reaction, its arrow moved", "one reaction, its arrow turned about", "two steps, a structure moved"] as const)("with nothing pasted, %s: whole, and nothing said", (name) => whole(pages[name]));

  it("with nothing pasted, one reaction, its arrow or a structure put anywhere and the arrow turned anyhow: whole, and nothing said", () => {
    const product = new Set(maps[alone.arrows[0].atomMap!].product.drawnFrom);
    for (const [x, y] of [[0, 0], [4, 0], [-12, 1], [25, -3], [0, 9], [300, 200]]) {
      for (const angle of [0, 0.3, Math.PI / 2, Math.PI, -2]) whole({ ...alone, arrows: alone.arrows.map((a) => ({ ...a, x: a.x + x, y: a.y + y, angle })) });
      whole({ ...alone, atoms: alone.atoms.map((a) => (product.has(a.id) ? { ...a, x: a.x + x, y: a.y + y } : a)) });
    }
  });
});

describe("a page and a copy saved in this form, each arrow's map its own", () => {
  /** A mapped scheme of `steps`, and its copy `by` from it; and how the page's maps are when it is opened from `text`: whose each is, what was said. */
  const near = (steps: number, by: readonly [number, number]) => {
    const e = editing(mappedPage(steps, { solids: false }).d);
    select(e, atomsOf(e.now()), e.now().arrows.map((a) => a.id));
    const part = copied(e);
    const to = <T extends { x: number; y: number }>(o: T): T => ({ ...o, x: o.x + by[0], y: o.y + by[1] });
    e.st().pasteModel({ ...part, atoms: part.atoms.map(to), arrows: part.arrows!.map(to) });
    return e;
  };
  const mapsOf = (d: WorkspaceDocument) => d.arrows.map((a) => a.atomMap);
  /** On one another, within a bond, a bond, and well apart. */
  const BY = [[0.3, 0.3], [0.6, -2.3], [1.8, 0], [0, 1.8], [0, 3], [0, -3], [2, -5], [0, 6]] as const;

  it("opens with each map as it is, a mapped reaction and its copy within a bond of one another too, however often it is saved and opened", () => {
    for (const steps of [1, 2])
      for (const by of BY) {
        const e = near(steps, by);
        const first = workspaceText(e.st());
        let text = first;
        for (let k = 0; k < 3; k++) {
          const page = opened(text);
          expect([page.maps, page.left, mapsOf(page.d)], `${steps}, ${by}`).toEqual([Array(2 * steps).fill("ready"), 0, mapsOf(e.now())]);
          text = workspaceText(page.e.st());
        }
        expect(JSON.parse(text)).toEqual(JSON.parse(first));
      }
  });

  it("the same picture saved before: a copy's arrow with the first's map is given its own, and maps that are each arrow's own stay", () => {
    for (const version of [5, 6, 7])
      for (const steps of [1, 2])
        for (const by of BY) {
          const e = near(steps, by);
          const file = JSON.parse(inForm(workspaceText(e.st()), version)) as Saved;
          const right = opened(file);
          expect([right.left, mapsOf(right.d)], `right: ${version}, ${steps}, ${by}`).toEqual([0, mapsOf(e.now())]);
          file.arrows.forEach((a, i) => (a.atomMap = file.arrows[i % steps].atomMap));
          expect(JSON.stringify(mapsOf(e.now()))).not.toBe(JSON.stringify(file.arrows.map((a) => a.atomMap)));
          const page = opened(file);
          expect([page.maps, page.left, mapsOf(page.d)], `the first's: ${version}, ${steps}, ${by}`).toEqual([Array(2 * steps).fill("ready"), 0, mapsOf(e.now())]);
        }
  }, measured(1_400));

  it("a copy's record the same: as it is in this form, gone through in one before", () => {
    for (const by of BY) {
      const e = near(1, by);
      select(e, atomsOf(e.now()), e.now().arrows.map((a) => a.id));
      const text = recordText(partTaken(e.st())!.part);
      const read = readRecord(text)!;
      expect([read.leftOut, read.arrows!.map((a) => a.atomMap)], String(by)).toEqual([undefined, mapsOf(e.now())]);
      expect(JSON.parse(recordText(read))).toEqual(JSON.parse(text));
      for (const version of [3, 4, 5]) {
        const old = JSON.parse(inForm(text, version)) as Saved;
        old.arrows[1].atomMap = old.arrows[0].atomMap;
        const back = readRecord(JSON.stringify(old))!;
        expect([back.leftOut, back.arrows!.map((a) => a.atomMap)], `${version}, ${by}`).toEqual([undefined, mapsOf(e.now())]);
      }
    }
  });

  it("nothing in the file or the copy says that its maps were gone through: only the form", () => {
    const page = opened(files["a scheme copied"]);
    const text = workspaceText(page.e.st());
    select(page.e, atomsOf(page.d), page.d.arrows.map((a) => a.id));
    const record = recordText(partTaken(page.e.st())!.part);
    const now = editing(page.d);
    expect(Object.keys(JSON.parse(text))).toEqual(Object.keys(JSON.parse(workspaceText(now.st()))));
    for (const [saved, kind] of [[text, WORKSPACE], [record, RECORD]] as const) {
      expect(saved).not.toMatch(/earlier/i);
      expect(JSON.parse(saved).version).toBe(currentForm(kind));
    }
    expect(Object.keys(readRecord(inForm(record, 5))!)).not.toContain("mapsOfEarlierForm");
    expect(Object.keys(readWorkspace(inForm(text))!)).not.toContain("mapsOfEarlierForm");
  });
});

describe("a map that is its arrow's stays as it was saved", () => {
  const saved = (d: WorkspaceDocument) => inForm(workspaceText(editing(d).st()));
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
