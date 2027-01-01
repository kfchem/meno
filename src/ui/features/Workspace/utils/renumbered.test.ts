import { describe, expect, it } from "vitest";
import { identityOfDrawn } from "../chem/identityOf";
import { readingOf } from "../configuration/changes";
import { keptFrom, withKept } from "../configuration/kept";
import type { Atom, Bond, Model } from "../store/types";
import { arrangementAs, ARRANGEMENT_SAID } from "./arrangement";
import { structuresOf } from "../workflow/entries";
import { ATOM, BESIDE, besideOn, BOND, movedBy, numberedApart, onNumbers, renumbered } from "./renumbered";

const FIRST = { id: 101, joined: 5, stack: 3 };
const at = (id: number, el: string, x: number, y: number, more: Partial<Atom> = {}): Atom => ({ id, el, x, y, r: 0.9, ...more });
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more });

/** A drawing with something in every field that names an atom, a bond, a group or a number of its own. */
const full = (): Model => ({
  atoms: [
    at(1, "C", 0, 0, { config: { set: { neighbours: [2, 3, 4, -1], sense: 1 } }, sgroups: [{ id: 8, type: "MUL", multiplier: 2, parent: 9 }, { id: 9, type: "MUL", multiplier: 3 }], joined: 2 }),
    at(2, "N", 1, 0, { unsure: { said: [ARRANGEMENT_SAID], as: "arrangement|N|0|1,1|1-3,1-4" }, stack: { id: 1, record: 0 } }),
    at(3, "O", -1, 0, { stack: { id: 1, record: 1 } }),
    at(4, "C", 0, 1, { hChosen: [2, 3] }),
    at(5, "*", 0, 2),
  ],
  bonds: [
    bond(11, 1, 2, { stereo: "up", narrow: 1, behind: [12, 13], behindLaid: [12], noGap: [14] }),
    bond(12, 1, 3, { config: { set: { refs: [2, 4], cis: true, ends: [1, 3] } } }),
    bond(13, 1, 4),
    bond(14, 4, 5, { endpoints: [1, 2, 3], attach: "all" }),
  ],
});

describe("a drawing on other numbers (utils/renumbered)", () => {
  it("names every atom, bond and group in it by its new number", () => {
    const { model, to, next } = renumbered(full(), FIRST);
    // (the atoms, the groups, the bonds: from 101)
    expect([...to.atoms]).toEqual([[1, 101], [2, 102], [3, 103], [4, 104], [5, 105]]);
    expect([...to.groups]).toEqual([[8, 106], [9, 107]]);
    expect([...to.bonds]).toEqual([[11, 108], [12, 109], [13, 110], [14, 111]]);
    expect(next).toEqual({ id: 112, joined: 6, stack: 4 });
    const [c, n, o, last] = model.atoms;
    // (the atoms that could have carried its H)
    expect(last).toMatchObject({ id: 104, hChosen: [102, 103] });
    expect(c).toMatchObject({ id: 101, config: { set: { neighbours: [102, 103, 104, -1], sense: 1 } }, sgroups: [{ id: 106, parent: 107 }, { id: 107 }], joined: 5 });
    expect(n).toMatchObject({ id: 102, unsure: { as: "arrangement|N|0|1,1|101-103,101-104" }, stack: { id: 3, record: 0 } });
    expect(o).toMatchObject({ id: 103, stack: { id: 3, record: 1 } });
    expect(model.bonds).toEqual([
      { id: 108, a: 101, b: 102, order: 1, stereo: "up", narrow: 101, behind: [109, 110], behindLaid: [109], noGap: [111] },
      { id: 109, a: 101, b: 103, order: 1, config: { set: { refs: [102, 104], cis: true, ends: [101, 103] } } },
      { id: 110, a: 101, b: 104, order: 1 },
      { id: 111, a: 104, b: 105, order: 1, endpoints: [101, 102, 103], attach: "all" },
    ]);
  });

  it("the drawing above has something in every field said to name anything: a field added to the tables is added there", () => {
    const has = (all: readonly object[]) => new Set(all.flatMap((x) => Object.keys(x)));
    const named = (table: object) => Object.entries(table).flatMap(([k, v]) => (v === "same" ? [] : [k]));
    const { atoms, bonds } = full();
    expect(named(ATOM).filter((k) => !has(atoms).has(k))).toEqual([]);
    expect(named(BOND).filter((k) => !has(bonds).has(k))).toEqual([]);
  });

  it("drops what named one that did not come along - and a bond to a whole ring that came without it, with its star", () => {
    const { atoms, bonds } = full();
    const { model } = renumbered({ atoms: atoms.filter((a) => a.id !== 3), bonds: bonds.filter((b) => b.id !== 12) }, FIRST);
    expect(model.atoms.map((a) => [a.id, a.el])).toEqual([[101, "C"], [102, "N"], [103, "C"]]);
    expect(model.atoms[0].config).toBeUndefined();
    // (bonds 11 and 13 - 106 and 107 after the two groups; 12, not there, passed behind by none; the star's bond gone)
    expect(model.bonds).toEqual([
      { id: 106, a: 101, b: 102, order: 1, stereo: "up", narrow: 101, behind: [107] },
      { id: 107, a: 101, b: 103, order: 1 },
    ]);
  });

  it("names a ring by its atoms' new numbers, for its colour and its circle, in their new order - and leaves out one not all of whose atoms came along", () => {
    // (the atoms not in the order of their ids: the ring's last is numbered first)
    const { atoms, bonds } = full();
    const { to } = renumbered({ atoms: [atoms[3], atoms[0], atoms[1]], bonds: bonds.filter((b) => b.id === 11 || b.id === 13) }, FIRST);
    expect([...to.atoms]).toEqual([[4, 101], [1, 102], [2, 103]]);
    const rings = { ringFills: { "1-2-4": "#ffcc00", "1-2-3": "#cd4560" }, aromaticRings: { "1-2-4": true as const, "1-2-3": true as const } };
    expect(besideOn(rings, to)).toEqual({ ringFills: { "101-102-103": "#ffcc00" }, aromaticRings: { "101-102-103": true } });
    expect(besideOn({ aromaticRings: { "1-2-3": true } }, to)).toEqual({});
    // (all a drawing has beside its atoms and bonds that names them: what is added to the table is added here, or to pasteLeavesOut.test.ts)
    expect(Object.keys(BESIDE).sort()).toEqual(["aromaticRings", "relations", "ringFills"]);
  });

  it("on its own numbers where it is to keep them, the first free after its own", () => {
    const { model, next } = renumbered(full(), { id: 4, joined: 1, stack: 1 }, true);
    expect(model.atoms.map((a) => a.id)).toEqual([1, 2, 3, 4, 5]);
    expect(model.atoms[0].config).toEqual({ set: { neighbours: [2, 3, 4, -1], sense: 1 } });
    expect(next.id).toBe(15);
  });

  it("on numbers given, the same as numbered so", () => {
    const { model, to } = renumbered(full(), { id: 101, joined: 2, stack: 1 });
    expect(onNumbers(full(), to)).toEqual(model);
  });
});

/** Cl2Pt(NH3)2 drawn flat, the two N next to each other, marked as Meno marks a metal whose arrangement nobody gave - or not. */
const platinum = (marked: boolean): Model => {
  const atoms = [at(1, "Pt", 0, 0, { charge: -2 }), at(2, "Cl", 1, 1), at(3, "Cl", 1, -1), at(4, "N", -1, 1, { charge: 1 }), at(5, "N", -1, -1, { charge: 1 })];
  const bonds = [2, 3, 4, 5].map((to, k) => bond(6 + k, 1, to));
  if (marked) atoms[0].unsure = { said: [ARRANGEMENT_SAID], as: arrangementAs(atoms[0], atoms, bonds) };
  return { atoms, bonds };
};
const partIn = (m: Model, ids: readonly number[]): Model => ({ atoms: m.atoms.filter((a) => ids.includes(a.id)), bonds: m.bonds.filter((b) => ids.includes(b.a) && ids.includes(b.b)) });

describe("structures as one model, each on numbers of its own", () => {
  it("three of a platinum whose arrangement is not given: each still not given, none said to be cis", () => {
    const [open, cis] = [identityOfDrawn(platinum(true)).text, identityOfDrawn(platinum(false)).text];
    expect(open).not.toBe(cis);
    const all = numberedApart([platinum(true), platinum(true), platinum(true)]);
    const each = structuresOf(all).map((ids) => identityOfDrawn(partIn(all, ids)).text);
    expect(each).toEqual([open, open, open]);
  });

  it("three of a centre that its kept configuration alone states, its wedge not drawn: none turned over, none lost", () => {
    // (alanine, its N on the wedge or the hash)
    const alanine = (stereo: "up" | "down"): Model => ({
      atoms: [at(1, "C", 0, 0), at(2, "N", 0, 1), at(3, "C", -0.87, -0.5), at(4, "C", 0.87, -0.5), at(5, "O", 1.73, 0), at(6, "O", 0.87, -1.5)],
      bonds: [bond(7, 1, 2, { stereo, narrow: 1 }), bond(8, 1, 3), bond(9, 1, 4), bond(10, 4, 5), bond(11, 4, 6, { order: 2 })],
    });
    const keptOnly = (m: Model): Model => {
      const kept = withKept(m, new Set(m.atoms.map((a) => a.id)), keptFrom(m, readingOf(m)));
      return { atoms: kept.atoms, bonds: kept.bonds.map(({ stereo: _s, narrow: _n, ...b }) => b) };
    };
    const [up, down] = [alanine("up"), alanine("down")].map((m) => identityOfDrawn(m).text);
    expect(up).not.toBe(down);
    const given = [keptOnly(alanine("up")), keptOnly(alanine("down")), keptOnly(alanine("up"))];
    expect(given[0].bonds.some((b) => b.stereo)).toBe(false);
    const all = numberedApart(given);
    expect(structuresOf(all).map((ids) => identityOfDrawn(partIn(all, ids)).text)).toEqual([up, down, up]);
  });

  it("three salts, each of two parts that are one structure: three structures, not one", () => {
    const salt = (): Model => ({ atoms: [at(1, "Na", 0, 0, { charge: 1, joined: 1 }), at(2, "Cl", 2, 0, { charge: -1, joined: 1 })], bonds: [] });
    const all = numberedApart([salt(), salt(), salt()]);
    expect(structuresOf(all).map((ids) => ids.map((id) => all.atoms.find((a) => a.id === id)!.el).sort())).toEqual([["Cl", "Na"], ["Cl", "Na"], ["Cl", "Na"]]);
  });

  it("a record of a stack is a structure in its own right", () => {
    expect(numberedApart([full()]).atoms.some((a) => a.stack)).toBe(false);
  });
});

describe("a drawing moved", () => {
  it("a charge, an R and an E put by hand stay where they were from their atom and bond", () => {
    const m: Model = { atoms: [at(1, "N", 0, 0, { charge: 1, chargeAt: { x: 0.8, y: 0.2 }, stereoAt: { x: -0.5, y: 0.5 } }), at(2, "C", 1, 0)], bonds: [bond(3, 1, 2, { stereoAt: { x: 0, y: 0.6 } })] };
    expect(movedBy(m, 68, -4)).toEqual({ atoms: [{ ...m.atoms[0], x: 68, y: -4 }, { ...m.atoms[1], x: 69, y: -4 }], bonds: m.bonds });
    // (of one atom alone: the other where it was)
    expect(movedBy(m, 1, 1, new Set([2])).atoms.map((a) => [a.x, a.y])).toEqual([[0, 0], [2, 1]]);
  });
});
