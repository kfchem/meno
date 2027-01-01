import { describe, expect, it } from "vitest";
import { unsureOf, type Unsure } from "../chem/drawing";
import type { Atom, Bond, Model } from "../store/types";
import { byStructure, onlyMoved, structureValues } from "./byStructure";
import { peptide, turned } from "../../../../testing/peptide";
import { stepsOf } from "../../../../testing/steps";

const at = (id: number, deg: number, from = { x: 0, y: 0 }): Atom => ({ id, el: "C", x: from.x + 1.5 * Math.cos((deg * Math.PI) / 180), y: from.y + 1.5 * Math.sin((deg * Math.PI) / 180) }) as Atom;

/** A centre with all four bonds in one half of the page, one wedged: shown only by luck (lib/layout/drawn). */
function fan(first: number, x: number): Model {
  const c = { x, y: 0 };
  const atoms: Atom[] = [{ id: first, el: "C", ...c } as Atom, ...[-20, 30, 80, 130].map((d, k) => at(first + 1 + k, d, c))];
  atoms[2] = { ...atoms[2], el: "N" };
  atoms[3] = { ...atoms[3], el: "O" };
  const bonds: Bond[] = [1, 2, 3, 4].map((k) => ({ id: first + 10 + k, a: first, b: first + k, order: 1, ...(k === 1 ? { stereo: "up" as const } : {}) }) as Bond);
  return { atoms, bonds };
}

function join(...ms: Model[]): Model {
  return { atoms: ms.flatMap((m) => m.atoms), bonds: ms.flatMap((m) => m.bonds) };
}

describe("what is made of each structure of a drawing", () => {
  it("is made once for each structure, in the drawing's order, and again only for one whose atoms or bonds changed", () => {
    const m = join(fan(100, 0), fan(200, 10), fan(300, 20));
    const kept = structureValues<number>();
    const made: number[] = [];
    const of = (part: Model) => (made.push(part.atoms[0].id), part.atoms.length * 100 + part.bonds.length);
    expect(byStructure(m, kept, of)).toEqual([504, 504, 504]);
    expect(made).toEqual([100, 200, 300]);
    made.length = 0;
    expect(byStructure(m, kept, of)).toEqual([504, 504, 504]);
    expect(made).toEqual([]);
    // (an atom of the second moved, and the third's bond changed)
    const moved = { ...m, atoms: m.atoms.map((a) => (a.id === 201 ? { ...a, x: a.x + 0.1 } : a)), bonds: m.bonds.map((b) => (b.id === 314 ? { ...b, order: 2 as const } : b)) };
    byStructure(moved, kept, of);
    expect(made).toEqual([200, 300]);
  });

  it("splits the drawing again as bonds join structures or atoms go, and not as atoms only move", () => {
    const m = join(fan(100, 0), fan(200, 10));
    const kept = structureValues<string>();
    const ids = (part: Model) => part.atoms.map((a) => a.id).join();
    expect(byStructure(m, kept, ids)).toEqual(["100,101,102,103,104", "200,201,202,203,204"]);
    const split = kept.split;
    byStructure({ atoms: m.atoms.map((a) => ({ ...a, x: a.x + 1 })), bonds: [...m.bonds] }, kept, ids);
    expect(kept.split).toBe(split);
    const joined = { ...m, bonds: [...m.bonds, { id: 999, a: 104, b: 201, order: 1 } as Bond] };
    expect(byStructure(joined, kept, ids)).toEqual(["100,101,102,103,104,200,201,202,203,204"]);
    const fewer = { ...joined, atoms: joined.atoms.filter((a) => a.id !== 104) };
    expect(byStructure(fewer, kept, ids)).toEqual(["100,101,102,103", "200,201,202,203,204"]);
  });

  it("leaves out a bond to an atom the drawing does not have, and keeps a lone atom a structure of its own", () => {
    const m: Model = { atoms: [{ id: 1, el: "C", x: 0, y: 0 } as Atom, { id: 2, el: "O", x: 5, y: 0 } as Atom], bonds: [{ id: 9, a: 1, b: 7, order: 1 } as Bond] };
    expect(byStructure(m, structureValues<string>(), (part) => part.atoms.map((a) => a.id).join() + "/" + part.bonds.length)).toEqual(["1/0", "2/0"]);
  });

  it("finds what a drawing shows only by luck as the whole drawing read at once does, as structures move", () => {
    const m = join(fan(100, 0), fan(200, 10));
    const kept = structureValues<Unsure>();
    expect(unsureOf(m, kept)).toEqual(unsureOf(m));
    expect(unsureOf(m, kept).atoms).toEqual(new Set([100, 200]));
    // (the second's bonds spread round it: no longer by luck)
    const spread = { ...m, atoms: m.atoms.map((a) => (a.id === 204 ? at(204, 210, { x: 10, y: 0 }) : a)) };
    expect(unsureOf(spread, kept)).toEqual(unsureOf(spread));
    expect(unsureOf(spread, kept).atoms).toEqual(new Set([100]));
  });

  it("works out one structure of a thousand moved in a small share of the work the thousand take", () => {
    const m = join(...Array.from({ length: 1000 }, (_, k) => fan(100 * (k + 1), 10 * k)));
    const kept = structureValues<Unsure>();
    const all = stepsOf(() => unsureOf(m, kept));
    const moved = { ...m, atoms: m.atoms.map((a) => (a.id === 101 ? { ...a, x: a.x + 0.01 } : a)) };
    const one = stepsOf(() => unsureOf(moved, kept));
    // (counted, not timed: the 999 structures not moved are taken as they were - each looked up, its atoms and bonds
    //  seen to be the same objects - and the one moved is worked out again; worked out again, all thousand would be)
    expect(one).toBeLessThan(all / 20);
  });

  it("keeps, while a gesture is under way, what was made of a structure it only carries - turned or moved whole, its marks with it - and makes it again once, let go", () => {
    const m = join(fan(100, 0), fan(200, 10));
    const kept = structureValues<number>();
    const made: number[] = [];
    const of = (part: Model) => (made.push(part.atoms[0].id), part.atoms[0].x);
    byStructure(m, kept, of);
    made.length = 0;
    // (the first turned, a charge put by hand on it and its bond's letters carried round; the second moved)
    const there = turned(join(fan(100, 0)), 1).atoms.map((a) => (a.id === 102 ? { ...a, chargeAt: { x: 0.3, y: 0.9 } } : a));
    const during: Model = {
      atoms: [...there, ...fan(200, 10).atoms.map((a) => ({ ...a, x: a.x + 3 }))],
      bonds: m.bonds.map((b) => (b.id === 112 ? { ...b, stereoAt: { x: 1, y: 0 } } : b)),
    };
    byStructure(during, kept, of, true);
    byStructure({ ...during, atoms: during.atoms.map((a) => ({ ...a, y: a.y + 1 })) }, kept, of, true);
    expect(made).toEqual([]);
    // (let go: each made again, once)
    byStructure(during, kept, of);
    byStructure(during, kept, of);
    expect(made).toEqual([100, 200]);
    made.length = 0;
    // (one atom of the second pulled out of its place, an atom of the first another element: no longer only carried)
    byStructure({ ...during, atoms: during.atoms.map((a) => (a.id === 203 ? { ...a, x: a.x + 0.5 } : a)) }, kept, of, true);
    expect(made).toEqual([200]);
    made.length = 0;
    byStructure({ ...during, atoms: during.atoms.map((a) => (a.id === 103 ? { ...a, el: "S" } : a)) }, kept, of, true);
    expect(made).toEqual([100, 200]);
  });

  it("reads a long peptide's configurations once for a turn of it, not at each of its frames", () => {
    const m = peptide(30);
    const kept = structureValues<Unsure>();
    const reading = stepsOf(() => unsureOf(m, kept));
    // (counted, not timed: each frame sees that the atoms are only carried; read again, each would take as many as the first)
    for (let k = 1; k <= 5; k++) expect(stepsOf(() => unsureOf(turned(m, k / 10), kept, true))).toBeLessThan(reading / 20);
    expect(unsureOf(turned(m, 0.5), kept)).toEqual(unsureOf(turned(m, 0.5)));
  });

  it("tells a drawing only moved from one changed", () => {
    const m = fan(100, 0);
    expect(onlyMoved(m, turned(m, 1))).toBe(true);
    expect(onlyMoved(m, { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x * 2, chargeAt: { x: 1, y: 0 } })), bonds: [...m.bonds] })).toBe(true);
    expect(onlyMoved(m, { ...m, bonds: m.bonds.map((b) => (b.id === 112 ? { ...b, order: 2 as const } : b)) })).toBe(false);
    expect(onlyMoved(m, { ...m, atoms: m.atoms.map((a) => (a.id === 102 ? { ...a, charge: 1 } : a)) })).toBe(false);
    expect(onlyMoved(m, { ...m, atoms: m.atoms.slice(1) })).toBe(false);
  });
});
