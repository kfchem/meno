/**
 * A molecule in 3D whose drawing is only drawn another way is still its drawing's (./drawnAlike): known answers, each pair one compound by
 * its bonds - toluene's two Kekule forms, an allene seen from its other side, nitrobenzene with its NO2 written - and beside each, one that
 * is another compound, or the same with its atoms elsewhere.
 */
import { describe, expect, it } from "vitest";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { contractToAbbreviation, createWorkspaceDocument, expandAbbreviation, writtenAsLabels, type WorkspaceDocument } from "../document";
import { mapStanding } from "../chem/atomMap";
import type { ArrowAtomMap, Model } from "../store/types";
import { linkOf, relinked, signatureOf, structureText } from "./drawnLink";
import { drawnLocants, ownOrder } from "./drawnNumbers";
import { turnedOver } from "./selection";

type Bond = Model["bonds"][number];
const allOf = (m: Model) => m.atoms.map((a) => a.id);
const madeOf = (m: Model) => ({ drawnFrom: allOf(m), drawnAs: signatureOf(m, allOf(m)) });
const linked = (was: Model, now: Model) => linkOf(madeOf(was), now);
/** `m` with the double bonds of `pairs` single, and those of `to` double. */
const shifted = (m: Model, pairs: [number, number][], to: [number, number][]): Model => {
  const is = (b: Bond, of: [number, number][]) => of.some(([p, q]) => (b.a === p && b.b === q) || (b.a === q && b.b === p));
  return { ...m, bonds: m.bonds.map((b) => (is(b, pairs) ? { ...b, order: 1 as const } : is(b, to) ? { ...b, order: 2 as const } : b)) };
};
/** Every double bond of `m` between two of `ring` one place on. */
const otherKekule = (m: Model, ring: number[]): Model => {
  const pairs = ring.map((a, i) => [a, ring[(i + 1) % ring.length]] as [number, number]);
  const double = (p: [number, number]) => m.bonds.some((b) => b.order === 2 && p.includes(b.a) && p.includes(b.b));
  return shifted(m, pairs.filter(double), pairs.filter((p) => !double(p)));
};
const over = (m: Model, axis: "vertical" | "horizontal"): Model => {
  const t = turnedOver(m, new Set(allOf(m)), axis);
  const [at, on] = [new Map(t.atoms.map((a) => [a.id, a])), new Map(t.bonds.map((b) => [b.id, b]))];
  return { atoms: m.atoms.map((a) => ({ ...a, ...at.get(a.id) })), bonds: m.bonds.map((b) => ({ ...b, ...on.get(b.id) }) as Bond) };
};
const page = (model: Model, nextId = 1000): WorkspaceDocument => ({ ...createWorkspaceDocument().getState(), model, nextId });

describe("a drawing in its other Kekule form", () => {
  it("is its molecule's still: toluene, 2-picoline, naphthalene", () => {
    for (const [smiles, ring] of [["CC1=CC=CC=C1", [2, 3, 4, 5, 6, 7]], ["CC1=CC=CC=N1", [2, 3, 4, 5, 6, 7]], ["C1=CC=C2C=CC=CC2=C1", [1, 2, 3, 4, 9, 10]]] as const) {
      const was = drawnFromSmiles(smiles);
      const now = otherKekule(was, [...ring]);
      expect(structureText(now, allOf(now)), smiles).not.toBe(structureText(was, allOf(was)));
      expect(linked(was, now), smiles).toBe("live");
      expect(linked(now, was), smiles).toBe("live");
    }
  });

  it("is another's where a bond is: toluene with one double bond taken, a cyclooctatetraene's bonds shifted, an atom or a charge changed beside it", () => {
    const tol = drawnFromSmiles("CC1=CC=CC=C1");
    const other = otherKekule(tol, [2, 3, 4, 5, 6, 7]);
    expect(linked(tol, { ...tol, bonds: tol.bonds.map((b) => (b.order === 2 && b.a !== 2 && b.b !== 2 ? { ...b, order: 1 as const } : b)) })).toBe("changed");
    const cot = drawnFromSmiles("CC1=C(C)C=CC=CC=C1");
    const ring = [2, 3, 5, 6, 7, 8, 9, 10];
    expect(linked(cot, otherKekule(cot, ring))).toBe("changed");
    expect(linked(tol, { ...other, atoms: other.atoms.map((a) => (a.id === 1 ? { ...a, el: "Cl" } : a)) })).toBe("changed");
    expect(linked(tol, { ...other, atoms: other.atoms.map((a) => (a.id === 1 ? { ...a, charge: -1 } : a)) })).toBe("changed");
    expect(linked(tol, { ...other, atoms: other.atoms.map((a) => (a.id === 1 ? { ...a, radical: "doublet" as const } : a)) })).toBe("changed");
  });
});

describe("a chiral allene", () => {
  it("turned over is its molecule's still, both ways; its wedge made a hash in place, the other hand, is not", () => {
    for (const smiles of ["CC=[C@]=CC", "CC(CC)=[C@]=CC", "OC(=O)C=[C@@]=CC(=O)O"]) {
      const was = drawnFromSmiles(smiles);
      const wedged = was.bonds.filter((b) => b.stereo === "up" || b.stereo === "down");
      expect(wedged.length, smiles).toBeGreaterThan(0);
      for (const axis of ["vertical", "horizontal"] as const) expect(linked(was, over(was, axis)), smiles).toBe("live");
      const hand = { ...was, bonds: was.bonds.map((b) => (wedged.includes(b) ? { ...b, stereo: b.stereo === "up" ? ("down" as const) : ("up" as const) } : b)) };
      expect(linked(was, hand), smiles).toBe("changed");
      expect(linked(was, { ...was, bonds: was.bonds.map((b) => (wedged.includes(b) ? { ...b, stereo: "none" as const } : b)) }), smiles).toBe("changed");
    }
  });
});

describe("a group written by its label, or drawn out of it", () => {
  const nitro = drawnFromSmiles("O=[N+]([O-])C1=CC=CC=C1");
  const written = writtenAsLabels(page(nitro), [{ at: 2, atoms: [1, 2, 3], label: "NO2" }]);

  it("is its molecule's still: nitrobenzene's NO2, one way and the other, in another Kekule form too", () => {
    expect(written.model.atoms.find((a) => a.id === 2)!.el).toBe("NO2");
    expect(linked(nitro, written.model)).toBe("live");
    expect(linked(nitro, otherKekule(written.model, [4, 5, 6, 7, 8, 9]))).toBe("live");
    const out = expandAbbreviation(written, 2).model;
    expect(out.atoms).toHaveLength(9);
    expect(linked(written.model, out)).toBe("live");
    // (written, then drawn out again: its O atoms are new ones)
    expect(linked(nitro, out)).toBe("live");
  });

  it("is another's where the group is another: NO2 made NO, SO2Me or a methyl; drawn out, an O made S or a carbon more", () => {
    const labelled = (el: string): Model => ({ ...written.model, atoms: written.model.atoms.map((a) => (a.id === 2 ? { ...a, el } : a)) });
    for (const el of ["NO", "SO2Me", "C", "ONO", "R"]) expect(linked(nitro, labelled(el)), el).toBe("changed");
    const out = expandAbbreviation(written, 2).model;
    expect(linked(written.model, { ...out, atoms: out.atoms.map((a) => (a.id >= 1000 && a.el === "O" && !a.charge ? { ...a, el: "S" } : a)) })).toBe("changed");
    const [o] = out.atoms.filter((a) => a.id >= 1000);
    expect(linked(written.model, { atoms: [...out.atoms, { ...o, id: 5000, el: "C", charge: undefined, x: o.x + 1.5 }], bonds: [...out.bonds, { id: 5001, a: o.id, b: 5000, order: 1, stereo: "none" }] })).toBe("changed");
    // (moved to the next carbon: the same compound, its atoms elsewhere)
    expect(linked(nitro, { ...written.model, bonds: written.model.bonds.map((b) => (b.a === 2 || b.b === 2 ? { ...b, a: 2, b: 5 } : b)) })).toBe("changed");
  });

  it("keeps the configuration beside it, and says another: methyl lactate's CO2Me", () => {
    const was = drawnFromSmiles("C[C@H](O)C(=O)OC");
    const label = writtenAsLabels(page(was), [{ at: 4, atoms: [4, 5, 6, 7], label: "CO2Me" }]).model;
    expect(label.atoms).toHaveLength(4);
    expect(linked(was, label)).toBe("live");
    const other = { ...label, bonds: label.bonds.map((b) => (b.stereo === "up" ? { ...b, stereo: "down" as const } : b.stereo === "down" ? { ...b, stereo: "up" as const } : b)) };
    expect(other.bonds.some((b, i) => b.stereo !== label.bonds[i].stereo)).toBe(true);
    expect(linked(was, other)).toBe("changed");
    const out = expandAbbreviation(page(label), 4).model;
    expect(linked(label, out)).toBe("live");
  });

  it("under a name of the chemist's own, read by the group it holds", () => {
    const was = drawnFromSmiles("CC(=O)NCC1=CC=CC=C1");
    const own = contractToAbbreviation(page(was), new Set([1, 2, 3, 4]), "Group A").model;
    expect(own.atoms.some((a) => a.el === "Group A")).toBe(true);
    expect(linked(was, own)).toBe("live");
    const held = own.atoms.find((a) => a.abbrev)!;
    const other = { ...own, atoms: own.atoms.map((a) => (a === held ? { ...a, abbrev: { ...held.abbrev!, atoms: held.abbrev!.atoms.map((x) => (x.el === "O" ? { ...x, el: "S" } : x)) } } : a)) };
    expect(linked(was, other)).toBe("changed");
  });

  it("leaves what is told by its atoms standing: the numbers of those drawn, a copy pasted, the locants", () => {
    const m = { ...madeOf(nitro), id: 1 };
    const order = ownOrder(written.model, [m as never]);
    expect([...order].sort(([p], [q]) => p - q)).toEqual([[2, 2], [4, 4], [5, 5], [6, 6], [7, 7], [8, 8], [9, 9]]);
    expect(() => drawnLocants(written.model, m.drawnFrom)).not.toThrow();
    const at = (id: number) => (written.model.atoms.some((a) => a.id === id) ? id + 100 : undefined);
    const pasted: Model = { atoms: written.model.atoms.map((a) => ({ ...a, id: a.id + 100 })), bonds: written.model.bonds.map((b) => ({ ...b, id: b.id + 100, a: b.a + 100, b: b.b + 100 })) };
    const copy = relinked(m, written.model, pasted, at);
    expect(copy.drawnFrom.slice(0, 4)).toEqual([null, 102, null, 104]);
    expect(linkOf(copy, pasted)).toBe("live");
  });
});

describe("an atom map", () => {
  it("stands while each atom it numbers is drawn: in another Kekule form, not with a group written by its label or a bond another", () => {
    const nitro = drawnFromSmiles("O=[N+]([O-])C1=CC=CC=C1");
    const side = { atoms: nitro.atoms.map((a) => ({ el: a.el })), drawnFrom: allOf(nitro) };
    const map = { drawnAs: signatureOf(nitro, allOf(nitro)), reactant: side, product: { atoms: [], drawnFrom: [] }, maps: [], complete: true, by: "meno" } as unknown as ArrowAtomMap;
    const stands = (m: Model) => mapStanding({ atomMap: map }, m);
    expect(stands(nitro)).toBe("ready");
    expect(stands(otherKekule(nitro, [4, 5, 6, 7, 8, 9]))).toBe("ready");
    expect(stands(writtenAsLabels(page(nitro), [{ at: 2, atoms: [1, 2, 3], label: "NO2" }]).model)).toBe("changed");
    expect(stands(shifted(nitro, [[4, 5]], []))).toBe("changed");
  });
});

describe("a signature written before Meno said the whole of a structure", () => {
  it("is compared as it was: drawn another way, it is said to have changed", () => {
    const tol = drawnFromSmiles("CC1=CC=CC=C1");
    const before = { drawnFrom: allOf(tol), drawnAs: structureText(tol, allOf(tol), false) };
    expect(linkOf(before, tol)).toBe("live");
    expect(linkOf(before, otherKekule(tol, [2, 3, 4, 5, 6, 7]))).toBe("changed");
  });
});
