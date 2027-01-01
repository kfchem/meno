/**
 * A Clean-up of a page of many structures begins, and follows the page meanwhile, in one walk through the page's atoms and bonds - not one
 * for each structure: on a page of hundreds that held the page still as the key was pressed, and at each edit made while it went on.
 */
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { watchStructures, type CleanUpPage } from "./meanwhile";
import { partOf } from "./structuresIn";
import { piecesAsked } from "./piecesAsked";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanedInView } from "../components/cleanedInView";

/** `n` drawings side by side, one of each of `smiles` in turn, each atom and bond counting how often its id or its ends are read. */
function many(n: number, smiles: readonly string[]) {
  const read = { times: 0 };
  const drawn = smiles.map((s) => drawnFromSmiles(s)!);
  const counted = <T extends object>(x: T): T =>
    new Proxy(x, {
      get(t, key) {
        if (key === "id" || key === "a" || key === "b") read.times++;
        return Reflect.get(t, key);
      },
    });
  const model: Model = { atoms: [], bonds: [] };
  let next = 1;
  for (let i = 0; i < n; i++) {
    const m = drawn[i % drawn.length];
    const id = new Map(m.atoms.map((a) => [a.id, next++]));
    for (const a of m.atoms) model.atoms.push(counted({ ...a, id: id.get(a.id)!, x: a.x + 30 * i }));
    for (const b of m.bonds) model.bonds.push(counted({ ...b, id: next++, a: id.get(b.a)!, b: id.get(b.b)! }));
  }
  return { model, read, size: model.atoms.length + model.bonds.length };
}
const SMILES = ["CC(=O)Oc1ccccc1C(=O)O", "CC(C)Cc1ccc(C(C)C(=O)O)cc1", "CC(=O)Nc1ccc(O)cc1"];

/** The page a Clean-up follows, its drawing changed by hand. */
function followed(model: Model) {
  let now = model;
  const told = new Set<() => void>();
  const page = { getState: () => ({ model: now }), subscribe: (f: () => void) => (told.add(f), () => told.delete(f)) } as unknown as CleanUpPage;
  return { page, edit: (to: Model) => ((now = to), told.forEach((f) => f())) };
}

describe("a Clean-up of many structures", () => {
  it("takes the page's pieces, and follows them through an edit, reading each atom and bond a few times - 20 structures or 200", () => {
    const each = [20, 200].map((n) => {
      const { model, read, size } = many(n, SMILES);
      const times = (work: () => void) => {
        read.times = 0;
        work();
        return read.times / size;
      };
      let parts: Model[] = [];
      const asked = times(() => (parts = piecesAsked(model, null, true)));
      expect(parts).toHaveLength(n);
      const ids = parts.map((p) => p.atoms.map((a) => a.id));
      const { page, edit } = followed(model);
      let watched: ReturnType<typeof watchStructures> | undefined;
      const begun = times(() => (watched = watchStructures(page, ids)));
      const moved = { ...model, atoms: model.atoms.map((a, i) => (i === 0 ? { ...a, x: a.x + 1 } : a)) };
      const edited = times(() => edit(moved));
      expect(parts.map((_, k) => watched!.stands(k))).toEqual(parts.map((_, k) => k !== 0));
      // (and which of them the view shows whole, as it is asked for: components/cleanedInView)
      const seen = times(() => cleanedInView(page as never, { zoom: 1, position: { x: 0, y: 0 } } as never, { clientWidth: 1e5, clientHeight: 1e5 }));
      return [asked, begun, edited, seen];
    });
    expect(Math.max(...each.flat())).toBeLessThan(20);
    each[1].forEach((x, i) => expect(x).toBeLessThan(1.2 * each[0][i]));
  });

  it("takes each piece as it is taken alone, in the page's order, whatever order its atoms and bonds stand in", () => {
    const { model } = many(9, [...SMILES, "[Na+].[Cl-]", "O"]);
    const mixed: Model = { atoms: [...model.atoms].reverse(), bonds: model.bonds.map((_, i) => model.bonds[(i * 7) % model.bonds.length]) };
    const parts = piecesAsked(mixed, null, true);
    expect(parts.length).toBeGreaterThan(5);
    for (const p of parts) expect(p).toEqual(partOf(mixed, new Set(p.atoms.map((a) => a.id))));
  });

  it("follows each bond that leaves a structure: one joined to another by hand is edited, the rest stand", () => {
    const { model } = many(4, SMILES);
    const parts = piecesAsked(model, null, true);
    const { page, edit } = followed(model);
    const watched = watchStructures(page, parts.map((p) => p.atoms.map((a) => a.id)));
    edit({ ...model, bonds: [...model.bonds, { id: 9999, a: parts[1].atoms[0].id, b: parts[2].atoms[0].id, order: 1 }] });
    expect(parts.map((_, k) => watched.stands(k))).toEqual([true, false, false, true]);
    // (a bond through a whole ring - a metal's - is a bond of each of its atoms)
    const over = followed(model);
    const also = watchStructures(over.page, parts.map((p) => p.atoms.map((a) => a.id)));
    over.edit({ ...model, bonds: [...model.bonds, { id: 9999, a: parts[0].atoms[0].id, b: parts[0].atoms[1].id, order: 1, endpoints: [parts[3].atoms[0].id, parts[3].atoms[1].id] }] });
    expect(parts.map((_, k) => also.stands(k))).toEqual([false, true, true, false]);
  });
});
