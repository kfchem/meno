/**
 * Workspaces saved with a mapped reaction pasted, as releases to v0.1.37 pasted one (chem/mapsOpened, mapsOpened.test.ts), whose structures
 * are more than atoms with a number each: with labels, a charge, isotopes, atoms the map does not pair, structures it does not number,
 * a ring on a metal, a drawn hydrogen. `mapsPastedKinds.v0.1.37.json` was written by that release's own code from made-up reactions, each
 * atom and arrow with the one of the first page it is a copy of and the paste it came with (0 for the first), each map held once.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import type { WorkspaceDocument } from "../document";
import type { Arrow } from "../store/types";
import { noting } from "../utils/readNotes";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { mapStanding } from "./atomMap";
import written from "./testdata/mapsPastedKinds.v0.1.37.json";
import { copied, editing, numbersOn, put, select } from "./testdata/mappedPage";

type More = { map?: number; charge?: number; abbrev?: { atoms: { el: string; x: number; y: number }[]; bonds: { a1: number; a2: number; order: number }[] } };
type Page = {
  did: string;
  version: number;
  nextId: number;
  atoms: [number, string, number, number, number, number, More][];
  bonds: [number, number, number, number, { stereo?: string; endpoints?: number[] }?][];
  arrows: [number, number, number, number, number | null, number, number, object][];
  maps: NonNullable<Arrow["atomMap"]>[];
  first: number[][];
};
type SavedAtom = More & { id: number; el: string; x: number; y: number; config?: unknown; numberShown?: string };
type SavedBond = { id: number; a: number; b: number; order: number; stereo?: string; narrow?: number; endpoints?: number[]; config?: unknown };
type Saved = { nextId: number; atoms: SavedAtom[]; bonds: SavedBond[]; arrows: { id: number }[] } & Record<string, unknown>;
const pages = written as unknown as Page[];
const kinds = pages.filter((p) => p.did.endsWith("copied twice"));
const pageOf = (kind: string) => kinds.find((p) => p.did === `${kind}, copied twice`)!;

/** A page's file, as the release wrote it. */
const savedOf = (p: Page): Saved => ({
  format: "meno-workspace",
  version: p.version,
  nextId: p.nextId,
  atoms: p.atoms.map(([id, el, x, y, , , more]) => {
    const atom = { id, el, x, y, r: 0.9, ...(more.map ? { numberShown: "map" } : {}), ...structuredClone(more) } as SavedAtom;
    if (atom.numberShown === null) delete atom.numberShown;
    return atom;
  }),
  bonds: p.bonds.map(([id, a, b, order, more]) => ({ id, a, b, order, ...structuredClone(more) })),
  arrows: p.arrows.map(([id, x, y, angle, map, , , more]) => ({ id, x, y, angle, ...more, ...(map == null ? {} : { atomMap: { ...structuredClone(p.maps[map]), shown: true } }) })),
  pluses: [],
});
const opened = (saved: unknown) => {
  const { value, left } = noting(() => readWorkspace(typeof saved === "string" ? saved : JSON.stringify(saved)));
  const e = editing();
  e.st().openWorkspace(value!, true);
  return { e, d: e.now(), left: value!.leftOut?.copiedMap ?? left.copiedMap ?? 0 };
};
/**
 * What each arrow's map is of: its "own" structures, each of the map's atoms the copy of the one it was; "changed", where it says that it
 * is to be made anew; "none"; else what is wrong with it. `is` says of each atom of the page which it is a copy of, and its paste.
 */
const whose = (d: WorkspaceDocument, p: Page, is: ReadonlyMap<number, readonly [number, number]> = new Map(p.atoms.map(([id, , , , of, paste]) => [id, [of, paste]]))) =>
  d.arrows.map((a, i) => {
    if (!a.atomMap) return "none";
    if (mapStanding(a, d.model) === "changed") return "changed";
    const paste = p.arrows[i][6];
    const held = [a.atomMap.reactant, a.atomMap.product].flatMap((side, k) => side.drawnFrom.flatMap((id, j) => (id == null ? [] : [{ of: is.get(id)?.[0], should: p.first[k][j], paste: is.get(id)?.[1] }])));
    return held.some((x) => x.of !== x.should) ? "ANOTHER ATOM" : held.some((x) => x.paste !== paste) ? "ANOTHER'S" : "own";
  });
/** Opened, saved and opened again: each map as it was, and nothing more to say. */
const staysSo = ({ e, d }: ReturnType<typeof opened>) => {
  const again = opened(workspaceText(e.st()));
  expect([again.left, again.d.arrows.map((a) => a.atomMap)]).toEqual([0, d.arrows.map((a) => a.atomMap)]);
};
const standing = (d: WorkspaceDocument) => d.arrows.map((a) => mapStanding(a, d.model));

describe("copies whose structures have labels, charges, isotopes, metals, or atoms with no number", () => {
  it.each(pages.filter((p) => /copied twice|another page/.test(p.did)).map((p) => [p.did, p] as const))("%s: each arrow has its own map", (_did, p) => {
    const page = opened(savedOf(p));
    expect([whose(page.d, p), page.left]).toEqual([p.arrows.map(() => "own"), 0]);
    expect(new Set(standing(page.d)).size).toBe(1);
    expect(["ready", "incomplete"]).toContain(standing(page.d)[0]);
    staysSo(page);
  });

  // (pages written at random, with what was once read wrongly of them: a map of other structures than its arrow's, or one lost that is its own)
  it.each([
    ["copied, pasted on it, an arrow deleted, copied, a wedge turned, pasted", "none own"],
    ["copied, pasted, turned over", "none none"],
    ["copied, pasted, laid out anew, an atom drawn as another, an arrow deleted", "none"],
    ["copied, pasted on it, turned over", "none none"],
    ["copied, pasted, an atom drawn anew, an arrow deleted", "changed"],
  ])("%s: %s", (did, expected) => {
    const p = pages.find((x) => x.did === did)!;
    const page = opened(savedOf(p));
    expect(whose(page.d, p).join(" ")).toBe(expected);
    expect(page.left).toBe(expected.split(" ").filter((w) => w === "none").length);
    staysSo(page);
  });

  it.each(kinds.map((p) => [p.did.replace(", copied twice", ""), p] as const))("%s, copied and pasted now: the copy's map stands as the first's", (_kind, p) => {
    const [atoms, saved] = [new Set(p.atoms.flatMap((a) => (a[5] === 0 ? [a[0]] : []))), savedOf(p)];
    const { e } = opened({ ...saved, atoms: saved.atoms.filter((a) => atoms.has(a.id)), bonds: saved.bonds.filter((b) => atoms.has(b.a)), arrows: saved.arrows.slice(0, 1) });
    select(e, atoms, [e.now().arrows[0].id]);
    put(e, copied(e));
    const maps = e.now().arrows.map((a) => a.atomMap!);
    expect(standing(e.now())).toEqual(Array(2).fill(standing(e.now())[0]));
    expect(["ready", "incomplete"]).toContain(standing(e.now())[0]);
    const held = maps.map((m) => [m.reactant, m.product].flatMap((side) => side.drawnFrom.filter((id): id is number => id != null)));
    expect(new Set(held.flat()).size).toBe(held[0].length * 2);
    expect(numbersOn(e.now(), held[1])).toEqual(numbersOn(e.now(), held[0]));
  });

  /** `kind`'s page with its first copy - a page's width below the first - changed by `change`, opened: whose map each arrow has, by the atoms each now is a copy of. */
  const changed = (kind: string, change: (file: Saved, its: SavedAtom[], is: Map<number, readonly [number, number]>) => void, paste = 1) => {
    const p = pageOf(kind);
    const file = savedOf(p);
    const is = new Map(p.atoms.map(([id, , , , of, n]) => [id, [of, n] as const]));
    change(file, file.atoms.filter((a) => is.get(a.id)![1] === paste), is);
    const page = opened(file);
    staysSo(page);
    return { ...page, whose: whose(page.d, p, is).join(" ") };
  };
  /** An atom of the file deleted and drawn again in its place, with the bonds it had: a new one, which shows no number. What the drawing states, by its atoms' ids, names it as the release would write it. */
  const drawnAnew = (file: Saved, was: SavedAtom, el = was.el) => {
    const id = file.nextId++;
    const to = (x: number) => (x === was.id ? id : x);
    const { map: _map, numberShown: _shown, ...rest } = was;
    const stated = <T extends { config?: unknown }>(x: T): T => (x.config ? { ...x, config: JSON.parse(JSON.stringify(x.config), (_key, v: unknown) => (typeof v === "number" ? to(v) : v)) as unknown } : x);
    file.atoms = [...file.atoms.filter((a) => a !== was), { ...rest, id, el }].map(stated);
    file.bonds = file.bonds.map((b) => ({ ...stated(b), ...(b.narrow == null ? {} : { narrow: to(b.narrow) }), a: to(b.a), b: to(b.b), ...(b.endpoints ? { endpoints: b.endpoints.map(to) } : {}) }));
    return id;
  };

  it.each(kinds.map((p) => p.did.replace(", copied twice", "")))("%s, an atom of the copy that shows a number deleted and drawn anew: no map, and it is said; the others keep theirs", (kind) => {
    const page = changed(kind, (file, its) => void drawnAnew(file, its.find((a) => a.map)!));
    expect([page.whose, page.left]).toEqual(["own none own", 1]);
  });

  it("an atom that shows no number, deleted and drawn anew: its map where it is the only such one of its structure, none among others like it; drawn as another element, none", () => {
    for (const [kind, own, left] of [["structures with no number", "own own own", 0], ["a side with atoms in no pair", "own none own", 1]] as const) {
      const bare = (its: SavedAtom[]) => its.find((a) => !a.map)!;
      const same = changed(kind, (file, its, is) => { const was = bare(its); is.set(drawnAnew(file, was), is.get(was.id)!); });
      expect([same.whose, same.left], kind).toEqual([own, left]);
      const other = changed(kind, (file, its) => { const was = bare(its); drawnAnew(file, was, "S"); });
      expect([other.whose, other.left], kind).toEqual(["own none own", 1]);
    }
  });

  it("two like groups changed over: each atom by the number it shows where they are alike, no map where they are not", () => {
    const over = (p: SavedAtom, q: SavedAtom) => ([p.x, p.y, q.x, q.y] = [q.x, q.y, p.x, p.y]);
    const methyls = (file: Saved, its: SavedAtom[]) => {
      const n = its.find((a) => a.charge === 1)!;
      return file.bonds.flatMap((b) => (b.a === n.id ? [b.b] : b.b === n.id ? [b.a] : [])).map((id) => its.find((a) => a.id === id)!).filter((a) => file.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1);
    };
    // (two methyls of the ammonium: dragged to each other's place; and drawn in the other order, each with the number of the other)
    const dragged = changed("a charge", (file, its) => { const [p, q] = methyls(file, its); over(p, q); });
    expect([dragged.whose, dragged.left]).toEqual(["own own own", 0]);
    const numbered = changed("a charge", (file, its, is) => { const [p, q] = methyls(file, its); [p.map, q.map] = [q.map, p.map]; const was = is.get(p.id)!; is.set(p.id, is.get(q.id)!); is.set(q.id, was); });
    expect([numbered.whose, numbered.left]).toEqual(["own own own", 0]);
    // (a methyl of it and the one at the chain's other end: their numbers say another reaction)
    const unlike = changed("a charge", (file, its) => { const [p] = methyls(file, its); const q = its.filter((a) => a.el === "C" && a.x < 14 && file.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1).pop()!; [p.map, q.map] = [q.map, p.map]; });
    expect([unlike.whose, unlike.left]).toEqual(["own none own", 1]);
  });

  /** Each structure of the copy put otherwise about its middle. */
  const each = (file: Saved, its: SavedAtom[], to: (x: number, y: number) => [number, number]) => {
    const left = new Set(its.map((a) => a.id));
    while (left.size) {
      const one = [[...left][0]];
      left.delete(one[0]);
      for (const id of one) for (const b of file.bonds) for (const other of [b.a, b.b, ...(b.endpoints ?? [])]) if ([b.a, b.b, ...(b.endpoints ?? [])].includes(id) && left.delete(other)) one.push(other);
      const atoms = its.filter((a) => one.includes(a.id));
      const [cx, cy] = [atoms.reduce((n, a) => n + a.x, 0) / atoms.length, atoms.reduce((n, a) => n + a.y, 0) / atoms.length];
      for (const a of atoms) { const [x, y] = to(a.x - cx, a.y - cy); [a.x, a.y] = [cx + x, cy + y]; }
    }
  };
  it.each(kinds.map((p) => p.did.replace(", copied twice", "")))("%s, the copy's structures laid out anew, or turned over: its map", (kind) => {
    const [c, s] = [Math.cos(2.2), Math.sin(2.2)];
    const cleaned = changed(kind, (file, its) => each(file, its, (x, y) => [1.1 * (x * c - y * s), 1.1 * (x * s + y * c)]));
    expect([cleaned.whose, cleaned.left]).toEqual(["own own own", 0]);
    const over = changed(kind, (file, its) => {
      each(file, its, (x, y) => [-x, y]);
      const ids = new Set(its.map((a) => a.id));
      for (const b of file.bonds) if (ids.has(b.a) && (b.stereo === "up" || b.stereo === "down")) b.stereo = b.stereo === "up" ? "down" : "up";
    });
    expect([over.whose, over.left]).toEqual(["own own own", 0]);
  });

  it("a label drawn out in one of the two: that one is no longer what the map says, the other keeps its map", () => {
    for (const kind of ["a label on each side", "a label on one side", "a phenyl's label"]) {
      const drawnOut = (file: Saved, its: SavedAtom[], is: Map<number, readonly [number, number]>) => {
        const label = its.find((a) => a.abbrev)!;
        const { atoms, bonds } = label.abbrev!;
        const ids = atoms.map((_, i) => (i ? file.nextId++ : label.id));
        const [x, y] = [label.x, label.y];
        delete label.abbrev;
        label.el = atoms[0].el;
        for (const [i, a] of atoms.entries()) if (i) { file.atoms.push({ id: ids[i], el: a.el, x: x + a.x - atoms[0].x, y: y + a.y - atoms[0].y }); is.set(ids[i], [-1, is.get(label.id)![1]]); }
        for (const b of bonds) file.bonds.push({ id: file.nextId++, a: ids[b.a1], b: ids[b.a2], order: b.order });
      };
      const copy = changed(kind, drawnOut);
      expect([copy.whose, copy.left], kind).toEqual(["own none own", 1]);
      const first = changed(kind, drawnOut, 0);
      expect([first.whose, first.left], kind).toEqual(["changed own own", 0]);
    }
  });

  it("a structure with no number: its copy where one alone can be meant, no map where a second like it stands there", () => {
    const another = (dx: number, dy: number) => changed("structures with no number", (file, its, is) => {
      const k = its.find((a) => a.el === "K")!;
      const { map: _map, numberShown: _shown, ...rest } = k;
      const id = file.nextId++;
      file.atoms.push({ ...rest, id, x: k.x + dx, y: k.y + dy });
      is.set(id, [-1, 1]);
    });
    const two = another(0, 3.6);
    expect([two.whose, two.left]).toEqual(["own none own", 1]);
    // (one that no arrow takes says nothing)
    const far = another(60, 8);
    expect([far.whose, far.left]).toEqual(["own own own", 0]);
  });
});
