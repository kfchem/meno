/**
 * A molecule in 3D whose drawing is only drawn another way is still its drawing's (./drawnAlike): known answers, each pair one compound by
 * its bonds - toluene's two Kekule forms, zinc porphine's, an allene seen from its other side, an H drawn, nitrobenzene with its NO2 written - and beside each, one that
 * is another compound, or the same with its atoms elsewhere.
 */
import { describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { cleanUp } from "../chem/cleanUp";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { connectStoreToDocument, createEditorStore } from "../store";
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

/** Zinc porphine, zinc on its four N's by a bond each, its inner ring of eighteen in order; phthalocyanine, a ring of twenty-six of its bonds in turn. */
const ZINC_PORPHINE = "[Zn]123N4C5=CC=C4C=C4C=CC(=N41)C=C1C=CC(=CC4=N2C(=C5)C=C4)N13";
const ZINC_RING = [3, 4, 5, 6, 7, 8, 12, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
const PHTHALOCYANINE = "C1=CC=C2C(=C1)C3=NC4=NC(=NC5=C6C=CC=CC6=C(N5)N=C7C8=CC=CC=C8C(=N7)N=C2N3)C9=CC=CC=C94";
const PC_RING = [1, 2, 3, 4, 33, 32, 30, 31, 23, 22, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 5, 6];

describe("a large ring in its other Kekule form", () => {
  it("is its molecule's still where it has 4n + 2 atoms: zinc porphine's eighteen, phthalocyanine's twenty-six, a bridged [10]annulene, whose drawn sides are read with it", () => {
    for (const [smiles, ring] of [[ZINC_PORPHINE, ZINC_RING], [PHTHALOCYANINE, PC_RING], ["C1C2=CC=CC1=CC=CC=C2", [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]]] as const) {
      const was = drawnFromSmiles(smiles);
      const now = otherKekule(was, [...ring]);
      expect(now.bonds.filter((b, i) => b.order !== was.bonds[i].order), smiles).toHaveLength(ring.length);
      expect(linked(was, now), smiles).toBe("live");
      expect(linked(now, was), smiles).toBe("live");
    }
  });

  it("is another's where it has 4n - [12]annulene - and where anything beside it is another: a double bond taken, a charge, the metal", () => {
    const twelve = drawnFromSmiles("C1=CC=CC=CC=CC=CC=C1");
    expect(linked(twelve, otherKekule(twelve, allOf(twelve)))).toBe("changed");
    const was = drawnFromSmiles(ZINC_PORPHINE);
    const now = otherKekule(was, ZINC_RING);
    expect(linked(was, shifted(now, [[9, 10]], []))).toBe("changed");
    expect(linked(was, shifted(was, [[3, 4]], []))).toBe("changed");
    expect(linked(was, { ...now, atoms: now.atoms.map((a) => (a.id === 1 ? { ...a, el: "Mg" } : a)) })).toBe("changed");
    expect(linked(was, { ...now, atoms: now.atoms.map((a) => (a.id === 13 ? { ...a, charge: 1 } : a)) })).toBe("changed");
  });
});

/** `m` with an H drawn on atom `on`, `dx`, `dy` from it, under the id 900, its bond as `stereo` says. */
const withH = (m: Model, on: number, dx: number, dy: number, stereo: Bond["stereo"] = "none"): Model => {
  const at = m.atoms.find((a) => a.id === on)!;
  return {
    atoms: [...m.atoms, { id: 900, el: "H", x: at.x + dx, y: at.y + dy, r: at.r }],
    bonds: [...m.bonds, { id: 901, a: on, b: 900, order: 1, stereo, ...(stereo === "none" ? {} : { narrow: on }) } as Bond],
  };
};
const taken = (m: Model, id: number): Model => ({ atoms: m.atoms.filter((a) => a.id !== id), bonds: m.bonds.filter((b) => b.a !== id && b.b !== id) });

describe("a plain H drawn, or left to its atom", () => {
  it("is its molecule's still, both ways: ethanol's on its O and its C, pyrrole's on its N, methylammonium's, cyanoborohydride's", () => {
    for (const [smiles, on] of [["CCO", 3], ["CCO", 2], ["C1=CC=CN1", 5], ["C[NH3+]", 2], ["[BH3-]C#N", 1]] as const) {
      const bare = drawnFromSmiles(smiles);
      const drawn = withH(bare, on, 0.4, 1.4);
      expect(linked(bare, drawn), `${smiles} drawn`).toBe("live");
      expect(linked(drawn, bare), `${smiles} left to its atom`).toBe("live");
      // (taken away and drawn anew: another atom)
      const anew = { atoms: [...bare.atoms, { ...drawn.atoms[drawn.atoms.length - 1], id: 950 }], bonds: [...bare.bonds, { ...drawn.bonds[drawn.bonds.length - 1], b: 950 }] };
      expect(linked(drawn, anew), `${smiles} drawn anew`).toBe("live");
    }
  });

  it("dropped by Clean-up is its molecule's still: the H on the carbon of menthol's OH, one on norbornane's bridgehead", async () => {
    for (const [smiles, on] of [["O[C@@H]1C[C@H](C)CC[C@H]1C(C)C", 2], ["C1C[C@H]2CC[C@@H]1C2", 3]] as const) {
      const was = withH(drawnFromSmiles(smiles), on, 0.3, 1.4);
      const doc = createWorkspaceDocument();
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      doc.edit("draw", (d) => ({ ...d, model: was, nextId: 1000 }));
      await cleanUp(store, allOf(was), CLEAN_UP_DEFAULTS);
      const now = store.getState().model;
      expect(now.atoms.some((a) => a.id === 900), smiles).toBe(false);
      expect(linked(was, now), smiles).toBe("live");
    }
  });

  it("is another's where the atom has another number of H's or the H is another: a hydride taken from platinum or drawn on it, a D, an H made F", () => {
    const hydride = drawnFromSmiles("[H][Pt](Cl)(<-P(C)(C)C)<-P(C)(C)C");
    expect(hydride.atoms[0].el).toBe("H");
    expect(linked(hydride, taken(hydride, 1))).toBe("changed");
    expect(linked(taken(hydride, 1), hydride)).toBe("changed");
    const drawn = withH(drawnFromSmiles("CCO"), 3, 0.4, 1.4);
    const last = (to: object): Model => ({ ...drawn, atoms: drawn.atoms.map((a) => (a.id === 900 ? { ...a, ...to } : a)) });
    for (const to of [{ isotope: 2 }, { el: "F" }, { charge: 1 }]) {
      expect(linked(drawn, last(to)), JSON.stringify(to)).toBe("changed");
      expect(linked(drawnFromSmiles("CCO"), last(to)), JSON.stringify(to)).toBe("changed");
      expect(linked(last(to), drawnFromSmiles("CCO")), JSON.stringify(to)).toBe("changed");
    }
    expect(linked(drawn, { ...drawn, atoms: drawn.atoms.map((a) => (a.id === 3 ? { ...a, charge: -1 } : a)) })).toBe("changed");
  });

  it("taken away with the configuration its wedge gave is a change: lactic acid's", () => {
    const flat = drawnFromSmiles("CC(O)C(=O)O");
    const [c, o] = [2, 3].map((id) => flat.atoms.find((a) => a.id === id)!);
    // (the H beside the OH, over the paper)
    const wedged = withH(flat, 2, (o.x - c.x) * 0.5 - (o.y - c.y) * 0.8, (o.y - c.y) * 0.5 + (o.x - c.x) * 0.8, "up");
    expect(signatureOf(wedged, allOf(wedged))).toMatch(/,c2:-?1/);
    expect(linked(wedged, taken(wedged, 900))).toBe("changed");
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

describe("a double bond and a charge changed over between two ends on one atom", () => {
  /** `m` with the charge and the double bond of `ends`, on one atom, changed over; and with an N's =O and O- both double, the N of five bonds. */
  const changedOver = (m: Model, [double, single]: [number, number]): Model => ({
    atoms: m.atoms.map((a) => (a.id === double ? { ...a, charge: -1 } : a.id === single ? { ...a, charge: undefined } : a)),
    bonds: m.bonds.map((b) => ([b.a, b.b].includes(double) ? { ...b, order: 1 as const } : [b.a, b.b].includes(single) ? { ...b, order: 2 as const } : b)),
  });
  const uncharged = (m: Model, n: number, o: number): Model => ({
    atoms: m.atoms.map((a) => (a.id === n || a.id === o ? { ...a, charge: undefined } : a)),
    bonds: m.bonds.map((b) => ([b.a, b.b].includes(n) && [b.a, b.b].includes(o) ? { ...b, order: 2 as const } : b)),
  });
  const said = (was: Model, now: Model) => {
    expect(structureText(now, allOf(now))).not.toBe(structureText(was, allOf(was)));
    return [linked(was, now), linked(now, was)];
  };

  it("is its molecule's still: a nitro group's O, a carboxylate's, a sulfonate's, a nitrate's, a dithiocarboxylate's S", () => {
    for (const [smiles, ends] of [
      ["O=[N+]([O-])C1=CC=C(C)C=C1", [1, 3]],
      ["CC(=O)[O-]", [3, 4]],
      ["CS(=O)(=O)[O-]", [3, 5]],
      ["O=[N+]([O-])OC", [1, 3]],
      ["CC(=S)[S-]", [3, 4]],
    ] as const) {
      const was = drawnFromSmiles(smiles);
      expect(said(was, changedOver(was, [...ends])), smiles).toEqual(["live", "live"]);
    }
  });

  it("is its molecule's still with the N of five bonds: a nitro group's N(=O)=O, a pyridine N-oxide's and a trimethylamine oxide's N=O, an H drawn elsewhere or not", () => {
    for (const [smiles, n, o] of [["O=[N+]([O-])C1=CC=C(C)C=C1", 2, 3], ["[O-][N+]1=CC=CC=C1", 2, 1], ["C[N+](C)(C)[O-]", 2, 5]] as const) {
      const was = drawnFromSmiles(smiles);
      expect(said(was, uncharged(was, n, o)), smiles).toEqual(["live", "live"]);
    }
    const was = drawnFromSmiles("O=[N+]([O-])C1=CC=C(C)C=C1");
    const five = uncharged(was, 2, 3);
    const h: Model = { atoms: [...five.atoms, { id: 50, el: "H", x: 9, y: 9, r: 0.9 }], bonds: [...five.bonds, { id: 51, a: 5, b: 50, order: 1, stereo: "none" }] };
    expect(linked(was, h)).toBe("live");
  });

  it("is so together with the other ways: the ring in its other Kekule form, the group written by its label or drawn out of it, another group written", () => {
    const was = drawnFromSmiles("O=[N+]([O-])C1=CC=C(C(=O)OC)C=C1");
    const ring = [4, 5, 6, 7, 12, 13];
    expect(was.bonds.filter((b) => ring.includes(b.a) && ring.includes(b.b))).toHaveLength(6);
    const over = changedOver(was, [1, 3]);
    expect(linked(was, otherKekule(over, ring))).toBe("live");
    const label = (m: Model) => writtenAsLabels(page(m), [{ at: 2, atoms: [1, 2, 3], label: "NO2" }]);
    for (const m of [over, uncharged(was, 2, 3)]) {
      expect(linked(m, label(was).model)).toBe("live");
      expect(linked(label(was).model, uncharged(expandAbbreviation(label(was), 2).model, 2, expandAbbreviation(label(was), 2).model.atoms.find((a) => a.charge === -1)!.id))).toBe("live");
      expect(linked(was, writtenAsLabels(page(m), [{ at: 8, atoms: [8, 9, 10, 11], label: "CO2Me" }]).model)).toBe("live");
    }
  });

  it("is another's where more than that is another: the charge taken, a C=O and an O- on two atoms, an H moved from one O to the other, an O made S, two atoms' isotopes, a double bond more, two N's with more on them", () => {
    const acetate = drawnFromSmiles("CC(=O)[O-]");
    expect(linked(acetate, { ...acetate, atoms: acetate.atoms.map((a) => ({ ...a, charge: undefined })) })).toBe("changed");
    // (glycolaldehyde's anion: the O- on one carbon, the =O on the next)
    const enolate = drawnFromSmiles("O=CC[O-]");
    expect(linked(enolate, changedOver(enolate, [1, 4]))).toBe("changed");
    const acid = drawnFromSmiles("CC(=O)O");
    expect(linked(acid, { ...acid, bonds: acid.bonds.map((b) => (b.a === 3 || b.b === 3 ? { ...b, order: 1 as const } : b.a === 4 || b.b === 4 ? { ...b, order: 2 as const } : b)) })).toBe("changed");
    // (an amidinate's two N's with a methyl on each: its C=N has sides, and which is which is said)
    const amidinate = drawnFromSmiles("CC(=NC)[N-]C");
    expect(linked(amidinate, changedOver(amidinate, [3, 5]))).toBe("changed");
    // (a thioacetate: the charge on O or on S, each its own)
    const thio = drawnFromSmiles("CC(=O)[S-]");
    expect(linked(thio, changedOver(thio, [3, 4]))).toBe("changed");
    const labelled = drawnFromSmiles("CC(=[18O])[O-]");
    expect(linked(labelled, changedOver(labelled, [3, 4]))).toBe("live");
    expect(linked(labelled, drawnFromSmiles("CC(=O)[18O-]"))).toBe("changed");
    const sulfonate = drawnFromSmiles("CS(=O)(=O)[O-]");
    expect(linked(sulfonate, { ...sulfonate, atoms: sulfonate.atoms.map((a) => (a.id === 3 ? { ...a, charge: -1 } : a)), bonds: sulfonate.bonds.map((b) => (b.a === 3 || b.b === 3 ? { ...b, order: 1 as const } : b)) })).toBe("changed");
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
    // (and in the other form of a large ring; not with an H it numbers left to its atom)
    const of = (m: Model) => ({ atomMap: { ...map, drawnAs: signatureOf(m, allOf(m)), reactant: { atoms: m.atoms.map((a) => ({ el: a.el })), drawnFrom: allOf(m) } } as unknown as ArrowAtomMap });
    const zinc = drawnFromSmiles(ZINC_PORPHINE);
    expect(mapStanding(of(zinc), otherKekule(zinc, ZINC_RING))).toBe("ready");
    const ethanol = drawnFromSmiles("CCO");
    expect(mapStanding(of(withH(ethanol, 3, 0.4, 1.4)), ethanol)).toBe("changed");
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
