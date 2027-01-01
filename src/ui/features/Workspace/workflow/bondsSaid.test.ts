import { describe, expect, it } from "vitest";
import { BONDS_CHANGED } from "../../../../lib/chem/bondsChanged";
import { ZWITTERION } from "../../../../lib/chem/bondsChanged.fixtures";
import { bondsChangedMarks } from "../utils/completeness";
import { notesOf, solidOf } from "../utils/molecule3d";
import type { Molecule3D } from "../store/types";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import type { SetEntry } from "./entries";
import { bondsSaidOn } from "./programs";
import { rebondedSet } from "./structureSteps";

const GLYCINE: SetEntry = { from: 1, compound: 0, number: 1, atoms: ZWITTERION.atoms, bonds: ZWITTERION.bonds, xyz: ZWITTERION.given };
const said = (e: Pick<SetEntry, "properties">) => e.properties?.[BONDS_CHANGED]?.value;
const at = (e: SetEntry, xyz: number[]): SetEntry => ({ ...e, xyz });

describe("a result whose bonding is no longer the one it was given", () => {
  it("says what changed, of a step that gives back the compound that went in - nothing of one that goes between two bondings, and what was said already where no atom moves", () => {
    for (const kind of ["optimise", "minimise", "conformers"] as const) expect(said(bondsSaidOn(kind, GLYCINE, at(GLYCINE, ZWITTERION.after))), kind).toBe("H moved from N to O");
    const moved = bondsSaidOn("optimise", { ...GLYCINE, properties: { tag: { value: "a", unit: "none", label: true, status: "computed" } } }, at({ ...GLYCINE, properties: { tag: { value: "a", unit: "none", label: true, status: "computed" } } }, ZWITTERION.after));
    expect(Object.keys(moved.properties!)).toEqual(["tag", BONDS_CHANGED]);
    for (const kind of ["energy", "frequencies"] as const) expect(said(bondsSaidOn(kind, moved, moved)), kind).toBe("H moved from N to O");
    for (const kind of ["saddle-point", "path-search", "reaction-path"] as const) {
      expect(said(bondsSaidOn(kind, GLYCINE, at(GLYCINE, ZWITTERION.after))), kind).toBeUndefined();
      // (nor what an earlier step said, of another geometry)
      expect(Object.keys(bondsSaidOn(kind, moved, moved).properties!), kind).toEqual(["tag"]);
    }
    // (back as it was given: nothing said, and no properties left where it had no others)
    const back = bondsSaidOn("optimise", at(bondsSaidOn("optimise", GLYCINE, at(GLYCINE, ZWITTERION.after)), ZWITTERION.after), GLYCINE);
    expect(back.properties).toBeUndefined();
  });

  it("says nothing of what the chemist held", () => {
    const apart = [...ZWITTERION.given];
    for (const i of [3, 4]) apart[3 * i] += 3;
    // (the C of the acid set 1.52 Å from the next, its oxygens 3 Å off: C=O and C-O)
    expect(said(bondsSaidOn("minimise", GLYCINE, at(GLYCINE, apart)))).toBe("2 C-O bonds broken");
    const hold = (a: number, b: number) => ({ kind: "distance" as const, atoms: [a, b], value: 4 });
    expect(said(bondsSaidOn("minimise", GLYCINE, at(GLYCINE, apart), [hold(2, 3)]))).toBe("C-O bond broken");
    expect(said(bondsSaidOn("minimise", GLYCINE, at(GLYCINE, apart), [{ kind: "fixed", atoms: [2, 3, 4] }]))).toBeUndefined();
  });

  it("no longer once Re-bond gives it the bonds it has: nor as a value it cannot vouch for", () => {
    const moved = bondsSaidOn("optimise", GLYCINE, at(GLYCINE, ZWITTERION.after));
    const neutral: SetEntry = { ...GLYCINE, from: 2, atoms: ZWITTERION.atoms.map(({ charge: _c, ...a }) => a), bonds: ZWITTERION.bonds.map((b) => (b.a2 === 5 ? { a1: 4, a2: 5, order: 1 } : b)) };
    const out = rebondedSet([moved], [neutral], "molecules", "each", "");
    if (!out.ok) throw new Error(out.said);
    expect([out.kept.length, out.kept[0].properties?.[BONDS_CHANGED], /bonds_changed/.test(out.said)]).toEqual([1, undefined, false]);
  });

  it("is in the molecule's one mark: of a path by its last frame, of conformers with whose it is", () => {
    const has = { [BONDS_CHANGED]: { value: "H moved from N to O; C-C bond broken", unit: "none" as const, status: "computed" as const } };
    const m = { id: 1, at: { x: 0, y: 0 }, atoms: ZWITTERION.atoms, bonds: ZWITTERION.bonds, frames: [ZWITTERION.after], path: true, properties: [{}, has] } as unknown as Molecule3D;
    expect(notesOf(m, solidOf(m, STYLE_3D), "primary")).toEqual(["H moved from N to O", "C-C bond broken"]);
    const { path: _p, ...set } = { ...m, conformerSet: true, frames: Array.from({ length: 9 }, () => ZWITTERION.after) };
    const one = { [BONDS_CHANGED]: { ...has[BONDS_CHANGED], value: "H moved from N to O" } };
    const of = (f: (i: number) => boolean, more: object = {}) => bondsChangedMarks({ ...set, properties: Array.from({ length: 10 }, (_, i) => (f(i) ? one : {})), ...more });
    expect(of((i) => i === 2)).toEqual(["Conformer 3: H moved from N to O"]);
    expect(of((i) => i === 2 || i === 6, { numbers: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13] })).toEqual(["Conformers 6, 10: H moved from N to O"]);
    expect(of((i) => i > 0)).toEqual(["Conformers 2, 3, 4, 5, 6, 7 and 3 more: H moved from N to O"]);
    expect(of(() => true)).toEqual(["H moved from N to O"]);
    // (one no longer known to hold)
    expect(bondsChangedMarks({ ...m, properties: [{}, { [BONDS_CHANGED]: { ...has[BONDS_CHANGED], status: { notApplicable: "another" } } }] })).toEqual([]);
  });
});
