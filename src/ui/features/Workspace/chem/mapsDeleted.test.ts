/**
 * What a page's atom maps show after an edit is what they would show written afresh, all of them (document `mapsWritten`), though only
 * those an edit can have renumbered are written (`mapsTogether`); and a deletion on a page of many mapped arrows asks no more of the
 * other maps than whether they are of the drawing still: counted in calls, not in time.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { calls, counted } = vi.hoisted(() => {
  const calls: Record<string, number> = {};
  const counted = (m: object, names: string[]) => {
    const of = m as Record<string, (...a: unknown[]) => unknown>;
    return { ...m, ...Object.fromEntries(names.map((n) => [n, (...a: unknown[]) => ((calls[n] = (calls[n] ?? 0) + 1), of[n](...a))])) };
  };
  return { calls, counted };
});
vi.mock("../utils/drawnLink", async (original) => counted(await original<object>(), ["signatureOf", "linkOf"]));
vi.mock("../../../../lib/chem/referenceNumbering", async (original) => counted(await original<object>(), ["numberedLike"]));

import * as ops from "../document";
import type { Arrow } from "../store/types";
import { editing, mappedPage, mapsAfresh, mapsShown } from "./testdata/mappedPage";

describe("a deletion on a page of mapped reactions", () => {
  beforeEach(() => Object.keys(calls).forEach((k) => delete calls[k]));

  it("reads no more of a page of 10 and of 40 mapped arrows than it did before its numbers went with it", () => {
    // (signatureOf, linkOf, numberedLike: at most what the same deletion called when it left the numbers behind)
    for (const [rows, most] of [[10, [49, 72, 32]], [40, [229, 312, 152]]] as const) {
      const { d, arrows } = mappedPage(1, { rows });
      const e = editing(d);
      e.st().removeArrow(arrows[1]);
      Object.keys(calls).forEach((k) => delete calls[k]);
      e.st().removeArrow(arrows[2]);
      const made = ["signatureOf", "linkOf", "numberedLike"].map((n) => calls[n] ?? 0);
      expect(made.map((n, i) => n <= most[i]), `${rows} arrows: ${made.join(", ")} calls`).toEqual([true, true, true]);
      expect(mapsShown(e.now())).toEqual(mapsAfresh(e.now()));
    }
  });
});

describe("what the maps show is what they would show written afresh", () => {
  const subsets = (of: number[]) => Array.from({ length: 2 ** of.length }, (_, k) => of.filter((_id, i) => k & (1 << i)));

  it("whichever arrows of two rows of three steps are deleted, at once or one by one, in the editor", () => {
    const { d, arrows } = mappedPage(3, { rows: 2 });
    expect(mapsShown(d)).toEqual(mapsAfresh(d));
    for (const gone of subsets(arrows)) {
      const e = editing(d);
      e.st().deleteNamed({ arrows: gone });
      expect(mapsShown(e.now()), `arrows ${gone.join(", ")}`).toEqual(mapsAfresh(e.now()));
      const one = editing(d);
      for (const id of [...gone].reverse()) one.st().removeArrow(id);
      expect(mapsShown(one.now()), `arrows ${gone.join(", ")}, one by one`).toEqual(mapsShown(e.now()));
      e.doc.undo();
      expect([e.now().model, e.now().molecules3d]).toEqual([d.model, d.molecules3d]);
    }
  }, 60_000);

  it("a structure deleted, a step's arrow moved past another, one crossed out, a map hidden and shown", () => {
    const { d, ids, arrows } = mappedPage(3, { rows: 2 });
    const edits: [string, (e: ReturnType<typeof editing>) => void][] = [
      ...ids.map((of, k): [string, (e: ReturnType<typeof editing>) => void] => [`structure ${k + 1} deleted`, (e) => e.st().deleteNamed({ atoms: of })]),
      ...arrows.map((id): [string, (e: ReturnType<typeof editing>) => void] => [`arrow ${id} moved`, (e) => e.doc.edit("move", (x) => ({ ...x, arrows: x.arrows.map((a) => (a.id === id ? { ...a, x: a.x + 500, y: a.y - 200 } : a)) }))]),
      ...arrows.map((id): [string, (e: ReturnType<typeof editing>) => void] => [`arrow ${id} two-headed`, (e) => e.doc.edit("form", (x) => ({ ...x, arrows: x.arrows.map((a) => (a.id === id ? { ...a, kind: "resonance" as const } : a)) as Arrow[] }))]),
      ...arrows.map((id): [string, (e: ReturnType<typeof editing>) => void] => [
        `arrow ${id}'s map hidden, then shown`,
        (e) => {
          const map = e.now().arrows.find((a) => a.id === id)!.atomMap!;
          e.doc.edit("hide", (x) => ops.setAtomMap(x, id, { ...map, shown: false }));
          expect(mapsShown(e.now())).toEqual(mapsAfresh(e.now()));
          e.doc.edit("show", (x) => ops.setAtomMap(x, id, map));
        },
      ]),
    ];
    for (const [name, edit] of edits) {
      const e = editing(d);
      edit(e);
      expect(mapsShown(e.now()), name).toEqual(mapsAfresh(e.now()));
    }
  }, 60_000);
});
