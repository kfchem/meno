import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { Molecule } from "../../../../lib/chem/molecule";
import { mapReaction } from "../../../../lib/chem/reactionMap";
import { dielsAlder, molecule, place } from "../../../../lib/chem/reactionMap.fixtures";
import * as ops from "../document";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Arrow, ArrowAtomMap, Atom, Bond, Model, Molecule3D } from "../store/types";
import { atomCardHead, atomNumbersOf } from "../utils/atomNumbers";
import { linkOf, signatureOf } from "../utils/drawnLink";
import { readWorkspace, WORKSPACE_VERSION, workspaceText } from "../utils/workspace";
import { beforeNumbers, keptMap, mapMadeSaid, mapMarks, reactionOf, reactionSelected, renumbering, unpairedSaid, type Side3D } from "./atomMap";

/**
 * Reactions drawn on the page and mapped as the page maps them (docs/ATOM-MAPPING.md, *On a drawn scheme*): each structure in 3D,
 * every hydrogen an atom, its heavy atoms the drawn atoms of their names; the map's numbers read back off the drawing. The 3D
 * structures are made here by hand - bond lengths, angles and torsions placed one atom after another - and what each number
 * should be is the chemistry's: known before the map is made.
 */

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: V): V => {
  const n = Math.hypot(...a);
  return [a[0] / n, a[1] / n, a[2] / n];
};
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (c: V, d: V, r: number): V => [c[0] + r * d[0], c[1] + r * d[1], c[2] + r * d[2]];

/** The two places, `r` from an sp3 atom `c` bonded to `p` and `q`, its other two bonds point to. */
function twoMore(c: V, p: V, q: V, r: number): [V, V] {
  const [u, v] = [unit(sub(p, c)), unit(sub(q, c))];
  const away = unit([-(u[0] + v[0]), -(u[1] + v[1]), -(u[2] + v[2])]);
  const n = unit(cross(u, v));
  const [cos, sin] = [Math.cos((54.75 * Math.PI) / 180), Math.sin((54.75 * Math.PI) / 180)];
  return [along(c, unit([cos * away[0] + sin * n[0], cos * away[1] + sin * n[1], cos * away[2] + sin * n[2]]), r), along(c, unit([cos * away[0] - sin * n[0], cos * away[1] - sin * n[1], cos * away[2] - sin * n[2]]), r)];
}

/** The three places, `r` from an sp3 atom `c` bonded to `p`, staggered against `ref` on `p`. */
const threeMore = (c: V, p: V, ref: V, r: number): V[] => [60, 180, 300].map((t) => place(ref, p, c, r, 109.5, t));

type Atoms = Record<string, [string, V]>;

/** A chair of six carbons, C1 to C6, C-C 1.53 A: each a little above or below the ring's middle plane in turn. */
function chair(): Atoms {
  const out: Atoms = {};
  for (let k = 0; k < 6; k++) out[`C${k + 1}`] = ["C", [1.446 * Math.cos((Math.PI / 3) * k), 1.446 * Math.sin((Math.PI / 3) * k), k % 2 ? -0.25 : 0.25]];
  return out;
}
const RING: [string, string, number][] = [1, 2, 3, 4, 5, 6].map((k) => [`C${k}`, `C${(k % 6) + 1}`, 1]);
/** The hydrogens of the ring's CH2 groups, C2 to C6. */
function ringHydrogens(a: Atoms): { atoms: Atoms; bonds: [string, string, number][] } {
  const atoms: Atoms = {};
  const bonds: [string, string, number][] = [];
  for (let k = 2; k <= 6; k++) {
    const [p, q] = [a[`C${k - 1}`][1], a[`C${(k % 6) + 1}`][1]];
    twoMore(a[`C${k}`][1], p, q, 1.09).forEach((h, i) => {
      atoms[`H${k}${"ab"[i]}`] = ["H", h];
      bonds.push([`C${k}`, `H${k}${"ab"[i]}`, 1]);
    });
  }
  return { atoms, bonds };
}

/** Cyclohexanol, a cyclohexyl ether's O and its ring: C1 bears the O, equatorial, and its H axial. */
function cyclohexylO(): { atoms: Atoms; bonds: [string, string, number][] } {
  const ring = chair();
  const [o, h1] = twoMore(ring.C1[1], ring.C2[1], ring.C6[1], 1.0);
  const hs = ringHydrogens(ring);
  const atoms: Atoms = { ...ring, O: ["O", along(ring.C1[1], unit(sub(o, ring.C1[1])), 1.43)], H1: ["H", along(ring.C1[1], unit(sub(h1, ring.C1[1])), 1.09)], ...hs.atoms };
  return { atoms, bonds: [...RING, ["C1", "O", 1], ["C1", "H1", 1], ...hs.bonds] };
}

/** Cyclohexanol + iodoethane -> cyclohexyl ethyl ether + HI: its four structures in 3D, the heavy atoms of each named first. */
function williamson() {
  const ol = cyclohexylO();
  const atoms = ol.atoms;
  const cyclohexanol = molecule(
    { ...atoms, HO: ["H", place(atoms.C2[1], atoms.C1[1], atoms.O[1], 0.96, 108.5, 180)] },
    [...ol.bonds, ["O", "HO", 1]],
    ["C1", "C2", "C3", "C4", "C5", "C6", "O", ...Object.keys(atoms).filter((k) => k.startsWith("H")), "HO"],
  );
  // iodoethane: Ca the methyl, Cb the CH2 that bears the I
  const ca: V = [0, 0, 0];
  const cb: V = [1.52, 0, 0];
  const i = place([0, 1, 0], ca, cb, 2.14, 109.5, 180);
  const [hb1, hb2] = twoMore(cb, ca, i, 1.09);
  const [ha1, ha2, ha3] = threeMore(ca, cb, i, 1.09);
  const iodoethane = molecule(
    { Ca: ["C", ca], Cb: ["C", cb], I: ["I", i], Ha1: ["H", ha1], Ha2: ["H", ha2], Ha3: ["H", ha3], Hb1: ["H", hb1], Hb2: ["H", hb2] },
    [
      ["Ca", "Cb", 1],
      ["Cb", "I", 1],
      ["Ca", "Ha1", 1],
      ["Ca", "Ha2", 1],
      ["Ca", "Ha3", 1],
      ["Cb", "Hb1", 1],
      ["Cb", "Hb2", 1],
    ],
  );
  // the ether: the ethyl on the O, anti to C2 and to C1
  const eb = place(atoms.C2[1], atoms.C1[1], atoms.O[1], 1.42, 113, 180);
  const ea = place(atoms.C1[1], atoms.O[1], eb, 1.52, 109.5, 180);
  const [eb1, eb2] = twoMore(eb, atoms.O[1], ea, 1.09);
  const [ea1, ea2, ea3] = threeMore(ea, eb, atoms.O[1], 1.09);
  const ether = molecule(
    { ...atoms, Cb: ["C", eb], Ca: ["C", ea], Hb1: ["H", eb1], Hb2: ["H", eb2], Ha1: ["H", ea1], Ha2: ["H", ea2], Ha3: ["H", ea3] },
    [...ol.bonds, ["O", "Cb", 1], ["Cb", "Ca", 1], ["Cb", "Hb1", 1], ["Cb", "Hb2", 1], ["Ca", "Ha1", 1], ["Ca", "Ha2", 1], ["Ca", "Ha3", 1]],
    ["C1", "C2", "C3", "C4", "C5", "C6", "O", "Cb", "Ca", ...Object.keys(atoms).filter((k) => k.startsWith("H")), "Hb1", "Hb2", "Ha1", "Ha2", "Ha3"],
  );
  const hi = molecule({ I: ["I", [0, 0, 0]], H: ["H", [1.61, 0, 0]] }, [["I", "H", 1]]);
  return { cyclohexanol, iodoethane, ether, hi };
}

/** Acetyl chloride + methanol -> methyl acetate + HCl. */
function esterification() {
  const c1: V = [0, 0, 0];
  const c2: V = [1.5, 0, 0];
  const up: V = [0, 1, 0];
  const o = place(up, c1, c2, 1.19, 124, 0);
  const cl = place(up, c1, c2, 1.79, 112, 180);
  const methyl = (ref: V) => threeMore(c1, c2, ref, 1.09);
  const [h1, h2, h3] = methyl(o);
  const acetylChloride = molecule(
    { C1: ["C", c1], C2: ["C", c2], O: ["O", o], Cl: ["Cl", cl], H1: ["H", h1], H2: ["H", h2], H3: ["H", h3] },
    [
      ["C1", "C2", 1],
      ["C2", "O", 2],
      ["C2", "Cl", 1],
      ["C1", "H1", 1],
      ["C1", "H2", 1],
      ["C1", "H3", 1],
    ],
  );
  const mc: V = [0, 0, 0];
  const mo: V = [1.43, 0, 0];
  const ho = place(up, mc, mo, 0.96, 108.5, 180);
  const [m1, m2, m3] = threeMore(mc, mo, ho, 1.09);
  const methanol = molecule(
    { C: ["C", mc], O: ["O", mo], HO: ["H", ho], H1: ["H", m1], H2: ["H", m2], H3: ["H", m3] },
    [
      ["C", "O", 1],
      ["O", "HO", 1],
      ["C", "H1", 1],
      ["C", "H2", 1],
      ["C", "H3", 1],
    ],
  );
  // methyl acetate: the acetyl as above, its O2 where the Cl was, the O-methyl anti to C1
  const eo = place(up, c1, c2, 1.21, 125, 0);
  const eo2 = place(up, c1, c2, 1.34, 111, 180);
  const ec3 = place(c1, c2, eo2, 1.44, 116, 180);
  const [k1, k2, k3] = methyl(eo);
  const [n1, n2, n3] = threeMore(ec3, eo2, c2, 1.09);
  const ester = molecule(
    { C1: ["C", c1], C2: ["C", c2], O: ["O", eo], O2: ["O", eo2], C3: ["C", ec3], H1: ["H", k1], H2: ["H", k2], H3: ["H", k3], H4: ["H", n1], H5: ["H", n2], H6: ["H", n3] },
    [
      ["C1", "C2", 1],
      ["C2", "O", 2],
      ["C2", "O2", 1],
      ["O2", "C3", 1],
      ["C1", "H1", 1],
      ["C1", "H2", 1],
      ["C1", "H3", 1],
      ["C3", "H4", 1],
      ["C3", "H5", 1],
      ["C3", "H6", 1],
    ],
  );
  const hcl = molecule({ Cl: ["Cl", [0, 0, 0]], H: ["H", [1.27, 0, 0]] }, [["Cl", "H", 1]]);
  return { acetylChloride, methanol, ester, hcl };
}

/** Butadiene and ethylene, apart, -> cyclohexene (lib/chem/reactionMap.fixtures `dielsAlder`, its one structure of both taken apart). */
function dielsAlderApart() {
  const da = dielsAlder();
  const [both] = da.reactants;
  // (the fixture's atoms: the diene's ten, then the ethylene's six)
  const part = (from: number, to: number): Molecule => ({
    atoms: both.atoms.slice(from, to),
    bonds: both.bonds.filter((b) => b.a1 >= from && b.a1 < to && b.a2 >= from && b.a2 < to).map((b) => ({ ...b, a1: b.a1 - from, a2: b.a2 - from })),
  });
  return { butadiene: part(0, 10), ethylene: part(10, 16), product: da.product, productOrder: da.productOrder };
}

/** A structure drawn: its atoms by id, element and place (in bond lengths), its bonds by id pairs and order. */
type Drawn = { atoms: [number, string, number, number][]; bonds: [number, number, number][] };

/** A reaction drawn: its structures in a row, an arrow between the reactants and the products. */
function drawnReaction(reactants: Drawn[], products: Drawn[], arrowAt: number): WorkspaceDocument {
  const atoms: Atom[] = [];
  const bonds: Bond[] = [];
  let id = 900;
  for (const s of [...reactants, ...products]) {
    for (const [i, el, x, y] of s.atoms) atoms.push({ id: i, el, x: x * L, y: y * L, r: 0 } as Atom);
    for (const [a, b, order] of s.bonds) bonds.push({ id: id++, a, b, order } as Bond);
  }
  const arrow = { id: 1, x: arrowAt * L, y: 0, angle: 0, length: 2.5 * L } as Arrow;
  return { ...emptyWorkspaceDocument(), model: { atoms, bonds } as Model, arrows: [arrow], nextId: 2000 };
}

/** A six-membered ring drawn, its atoms `ids` round it from the one at the right, at (x, y). */
const hexagon = (ids: number[], x: number, y: number): Drawn => ({
  atoms: ids.map((i, k) => [i, "C", x + Math.cos((Math.PI / 3) * k), y + Math.sin((Math.PI / 3) * k)] as [number, string, number, number]),
  bonds: ids.map((i, k) => [i, ids[(k + 1) % 6], 1] as [number, number, number]),
});
const joined = (...parts: Drawn[]): Drawn => ({ atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) });

/** Each structure in 3D, its heavy atoms the drawn atoms `ids` in order, its hydrogens none of them. */
const side = (molecule: Molecule, ids: number[]): Side3D => ({ molecule, drawnFrom: molecule.atoms.map((a, i) => (a.el === "H" ? null : (ids[i] ?? null))) });

/** The reaction mapped as the page maps an arrow's (chem/useAtomMaps `makeAtomMap`), its sides in 3D in the order the arrow takes them, and put on the drawing. */
function mappedOn(d: WorkspaceDocument, in3d: Map<number, Side3D>): { doc: WorkspaceDocument; kept: ArrowAtomMap } {
  const { reactants, products } = reactionOf(d.model, d.arrows[0], d.pluses, d.arrows);
  const of = (pieces: number[][]) => pieces.map((ids) => in3d.get(Math.min(...ids))!);
  const [rs, ps] = [of(reactants), of(products)];
  const result = mapReaction({ reactants: rs.map((s) => s.molecule), products: ps.map((s) => s.molecule) });
  if ("error" in result) throw new Error(result.message);
  const kept = keptMap(d.model, result, rs, ps);
  return { doc: ops.setAtomMap(d, 1, kept), kept };
}

/** The number each drawn atom shows, by id: 0 for none. */
const shown = (doc: WorkspaceDocument) => (id: number) => doc.model.atoms.find((a) => a.id === id)!.map ?? 0;

/** The heavy-atom bonds the numbers say are made and broken: each product bond whose atoms' numbers no reactant bond joins, and the other way round. */
function bondsChanged(doc: WorkspaceDocument, reactantIds: number[], productIds: number[]): { formed: string[]; broken: string[] } {
  const n = shown(doc);
  const inside = (ids: number[]) => new Set(ids);
  const pairsOf = (ids: Set<number>) =>
    new Set(
      doc.model.bonds
        .filter((b) => ids.has(b.a) && ids.has(b.b))
        .map((b) => [n(b.a), n(b.b)].sort((p, q) => p - q).join("-")),
    );
  const [r, p] = [pairsOf(inside(reactantIds)), pairsOf(inside(productIds))];
  return { formed: [...p].filter((k) => !r.has(k)).sort(), broken: [...r].filter((k) => !p.has(k)).sort() };
}

// cyclohexanol 1-7 (O 7 on C1), iodoethane 11 (CH3), 12 (CH2), 13 (I); the ether 21-27 (O 27 on 21), 28 (CH2), 29 (CH3); HI 31
const CYCLOHEXANOL = joined(hexagon([1, 2, 3, 4, 5, 6], -11, 0), { atoms: [[7, "O", -9, 0]], bonds: [[1, 7, 1]] });
const IODOETHANE: Drawn = { atoms: [[11, "C", -7, 0], [12, "C", -6.13, 0.5], [13, "I", -5.26, 0]], bonds: [[11, 12, 1], [12, 13, 1]] };
const ETHER = joined(hexagon([21, 22, 23, 24, 25, 26], 4, 0), {
  atoms: [[27, "O", 6, 0], [28, "C", 6.87, 0.5], [29, "C", 7.74, 0]],
  bonds: [[21, 27, 1], [27, 28, 1], [28, 29, 1]],
});
const HI: Drawn = { atoms: [[31, "I", 10, 0]], bonds: [] };

function williamsonDrawn() {
  const d = drawnReaction([CYCLOHEXANOL, IODOETHANE], [ETHER, HI], -1);
  const w = williamson();
  const in3d = new Map<number, Side3D>([
    [1, side(w.cyclohexanol, [1, 2, 3, 4, 5, 6, 7])],
    [11, side(w.iodoethane, [11, 12, 13])],
    [21, side(w.ether, [21, 22, 23, 24, 25, 26, 27, 28, 29])],
    [31, side(w.hi, [31])],
  ]);
  return { d, in3d };
}

describe("a reaction drawn, mapped", () => {
  it("cyclohexanol + iodoethane -> the ethyl ether + HI: each reactant atom its own number, each product atom its partner's", () => {
    const { d, in3d } = williamsonDrawn();
    const { doc, kept } = mappedOn(d, in3d);
    expect(kept.complete).toBe(true);
    const n = shown(doc);
    const reactants = [1, 2, 3, 4, 5, 6, 7, 11, 12, 13];
    // every heavy atom of the reactants numbered, no number twice: 1 to 10
    expect(reactants.map(n).sort((p, q) => p - q)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // the ether's O is the alcohol's; its CH2 and CH3 are iodoethane's; the I of HI is iodoethane's I; the ring's C1 is the alcohol's C1
    expect(n(27)).toBe(n(7));
    expect(n(28)).toBe(n(12));
    expect(n(29)).toBe(n(11));
    expect(n(31)).toBe(n(13));
    expect(n(21)).toBe(n(1));
    // the ring's other carbons are the alcohol's, round it one way or the other (the ring is the same either way)
    const ring = [2, 3, 4, 5, 6].map(n);
    const productRing = [22, 23, 24, 25, 26].map(n);
    expect([ring, [...ring].reverse()].map((r) => r.join())).toContain(productRing.join());
    // the O bonds the ethyl's CH2; the CH2's bond to I is broken - nothing else among the heavy atoms
    expect(bondsChanged(doc, [...reactants], [21, 22, 23, 24, 25, 26, 27, 28, 29, 31])).toEqual({
      formed: [[n(7), n(12)].sort((p, q) => p - q).join("-")],
      broken: [[n(12), n(13)].sort((p, q) => p - q).join("-")],
    });
  });

  it("acetyl chloride + methanol -> methyl acetate + HCl: the ester's O-methyl is methanol's, its C=O the acid chloride's", () => {
    // acetyl chloride 1 (CH3), 2 (C=O), 3 (O), 4 (Cl); methanol 11 (C), 12 (O); methyl acetate 21-23 as the acid chloride's, 24 (O), 25 (CH3); HCl 31
    const acid: Drawn = { atoms: [[1, "C", -8, 0], [2, "C", -7.13, 0.5], [3, "O", -7.13, 1.5], [4, "Cl", -6.26, 0]], bonds: [[1, 2, 1], [2, 3, 2], [2, 4, 1]] };
    const alcohol: Drawn = { atoms: [[11, "C", -4.5, 0], [12, "O", -3.63, 0.5]], bonds: [[11, 12, 1]] };
    const ester: Drawn = {
      atoms: [[21, "C", 2, 0], [22, "C", 2.87, 0.5], [23, "O", 2.87, 1.5], [24, "O", 3.74, 0], [25, "C", 4.61, 0.5]],
      bonds: [[21, 22, 1], [22, 23, 2], [22, 24, 1], [24, 25, 1]],
    };
    const hcl: Drawn = { atoms: [[31, "Cl", 7, 0]], bonds: [] };
    const d = drawnReaction([acid, alcohol], [ester, hcl], -1);
    const e = esterification();
    const { doc, kept } = mappedOn(
      d,
      new Map([
        [1, side(e.acetylChloride, [1, 2, 3, 4])],
        [11, side(e.methanol, [11, 12])],
        [21, side(e.ester, [21, 22, 23, 24, 25])],
        [31, side(e.hcl, [31])],
      ]),
    );
    expect(kept.complete).toBe(true);
    const n = shown(doc);
    expect([1, 2, 3, 4, 11, 12].map(n).sort((p, q) => p - q)).toEqual([1, 2, 3, 4, 5, 6]);
    expect([21, 22, 23, 24, 25, 31].map(n)).toEqual([1, 2, 3, 12, 11, 4].map(n));
    expect(bondsChanged(doc, [1, 2, 3, 4, 11, 12], [21, 22, 23, 24, 25, 31])).toEqual({
      formed: [[n(2), n(12)].sort((p, q) => p - q).join("-")],
      broken: [[n(2), n(4)].sort((p, q) => p - q).join("-")],
    });
  });

  it("butadiene + ethylene -> cyclohexene: two bonds made, from the diene's ends to the ethylene's carbons, and none broken", () => {
    // butadiene 1-4, ethylene 5 and 6; cyclohexene 11-16, its double bond 12=13
    const diene: Drawn = { atoms: [[1, "C", -9, 0], [2, "C", -8.5, 0.87], [3, "C", -7.5, 0.87], [4, "C", -7, 0]], bonds: [[1, 2, 2], [2, 3, 1], [3, 4, 2]] };
    const ene: Drawn = { atoms: [[5, "C", -5, 0], [6, "C", -4, 0]], bonds: [[5, 6, 2]] };
    const ring: Drawn = {
      atoms: [[11, "C", 2, 0], [12, "C", 2.5, 0.87], [13, "C", 3.5, 0.87], [14, "C", 4, 0], [16, "C", 3.5, -0.87], [15, "C", 2.5, -0.87]],
      bonds: [[11, 12, 1], [12, 13, 2], [13, 14, 1], [14, 16, 1], [16, 15, 1], [15, 11, 1]],
    };
    const d = drawnReaction([diene, ene], [ring], -1);
    const da = dielsAlderApart();
    const productIds = da.productOrder.map((k) => ({ C1: 11, C2: 12, C3: 13, C4: 14, C5: 15, C6: 16 })[k] ?? null);
    const { doc, kept } = mappedOn(
      d,
      new Map<number, Side3D>([
        [1, side(da.butadiene, [1, 2, 3, 4])],
        [5, side(da.ethylene, [5, 6])],
        [11, { molecule: da.product, drawnFrom: productIds }],
      ]),
    );
    expect(kept.complete).toBe(true);
    const n = shown(doc);
    expect([1, 2, 3, 4, 5, 6].map(n).sort((p, q) => p - q)).toEqual([1, 2, 3, 4, 5, 6]);
    // the ring's double bond is the diene's middle; its neighbours the diene's ends; the other two the ethylene's
    expect(new Set([12, 13].map(n))).toEqual(new Set([2, 3].map(n)));
    expect(new Set([11, 14].map(n))).toEqual(new Set([1, 4].map(n)));
    expect(new Set([15, 16].map(n))).toEqual(new Set([5, 6].map(n)));
    const { formed, broken } = bondsChanged(doc, [1, 2, 3, 4, 5, 6], [11, 12, 13, 14, 15, 16]);
    expect(broken).toEqual([]);
    expect(formed.length).toBe(2);
    for (const bond of formed) {
      const [p, q] = bond.split("-").map(Number);
      expect([p, q].some((k) => [n(1), n(4)].includes(k)) && [p, q].some((k) => [n(5), n(6)].includes(k))).toBe(true);
    }
  });
});

describe("a drawn reaction selected whole, and Atom map from a structure's menu", () => {
  const all = new Set([1, 2, 3, 4, 5, 6, 7, 11, 12, 13, 21, 22, 23, 24, 25, 26, 27, 28, 29, 31]);
  it("is the arrow's reaction, from whichever of its structures it is asked", () => {
    const { d } = williamsonDrawn();
    for (const at of [[1, 2, 3, 4, 5, 6, 7], [11, 12, 13], [21, 22, 23, 24, 25, 26, 27, 28, 29], [31]]) expect(reactionSelected(d.model, d.arrows, d.pluses, new Set(at), all)).toBe(1);
    // (a reagent written over the arrow, selected with it, is not of the reaction: still the arrow's)
    const reagent = { ...d, model: { ...d.model, atoms: [...d.model.atoms, { id: 41, el: "Na", x: -1 * L, y: 1 * L, r: 0 } as Atom] } };
    expect(reactionSelected(reagent.model, reagent.arrows, reagent.pluses, new Set([1]), new Set([...all, 41]))).toBe(1);
  });

  it("is no reaction where the selection leaves a structure of it out, or the arrow means none", () => {
    const { d } = williamsonDrawn();
    // the alcohol and the ether alone: mapped between them, Before and After
    expect(reactionSelected(d.model, d.arrows, d.pluses, new Set([1]), new Set([1, 2, 3, 4, 5, 6, 7, 21, 22, 23, 24, 25, 26, 27, 28, 29]))).toBeNull();
    for (const patch of [{ kind: "noReaction" as const }, { kind: "retrosynthetic" as const }, { heads: 2 as const }]) {
      expect(reactionSelected(d.model, [{ ...d.arrows[0], ...patch }], d.pluses, new Set([1]), all)).toBeNull();
    }
  });

  it("is no reaction where two arrows' reactions are selected and the one asked from is of both", () => {
    // A -> B -> C: B, the middle, is the product of one and the reactant of the other
    const ring = (ids: number[], x: number) => hexagon(ids, x, 0);
    const d = drawnReaction([ring([1, 2, 3, 4, 5, 6], -6)], [ring([11, 12, 13, 14, 15, 16], 0)], -3);
    const two = { ...d, model: { ...d.model, atoms: [...d.model.atoms, ...ring([21, 22, 23, 24, 25, 26], 6).atoms.map(([id, el, x, y]) => ({ id, el, x: x * L, y: y * L, r: 0 }) as Atom)] } };
    two.model.bonds = [...two.model.bonds, ...ring([21, 22, 23, 24, 25, 26], 6).bonds.map(([a, b, order], k) => ({ id: 1500 + k, a, b, order }) as Bond)];
    const arrows = [two.arrows[0], { ...two.arrows[0], id: 2, x: 3 * L }];
    const every = new Set(two.model.atoms.map((a) => a.id));
    expect(reactionSelected(two.model, arrows, two.pluses, new Set([11]), every)).toBeNull();
    expect(reactionSelected(two.model, arrows, two.pluses, new Set([1]), every)).toBe(1);
    expect(reactionSelected(two.model, arrows, two.pluses, new Set([21]), every)).toBe(2);
  });
});

describe("maps between structures on the page, one Before and several Afters", () => {
  it("number Before alike in every map, and leave an atom set against one of another element unnumbered", () => {
    const { d, in3d } = williamsonDrawn();
    const before = in3d.get(1)!;
    // (the ether, then HI: each mapped onto cyclohexanol alone, each in part)
    const made = [21, 31].map((k) => {
      const after = in3d.get(k)!;
      const result = mapReaction({ reactants: [before.molecule], products: [after.molecule] });
      if ("error" in result) throw new Error(result.message);
      return keptMap(d.model, result, [before], [after]);
    });
    const doc = ops.addStructureMaps(d, made).doc;
    const n = shown(doc);
    const numbered = [1, 2, 3, 4, 5, 6, 7].map(n).filter((k) => k > 0);
    // no number on Before twice, whatever each map pairs
    expect(new Set(numbered).size).toBe(numbered.length);
    // each number on an After is that of an atom of Before of its own element
    const elOf = new Map([1, 2, 3, 4, 5, 6, 7].map((id) => [n(id), doc.model.atoms.find((a) => a.id === id)!.el]));
    for (const a of doc.model.atoms) if (a.map && ![1, 2, 3, 4, 5, 6, 7].includes(a.id)) expect(elOf.get(a.map)).toBe(a.el);
    // HI's iodine has none to pair with in cyclohexanol: it is not numbered; the ether's ring and O are cyclohexanol's, its ethyl not
    expect(n(31)).toBe(0);
    expect([21, 22, 23, 24, 25, 26, 27].every((id) => n(id) > 0)).toBe(true);
    expect([28, 29].map(n)).toEqual([0, 0]);
  });

  it("a partial map: an atom set against one of another element is said not mapped, on either side", () => {
    const at = (el: string) => ({ el, x: 0, y: 0, z: 0 });
    const map: ArrowAtomMap = {
      drawnAs: "",
      reactant: { atoms: [at("C"), at("C"), at("O")], bonds: [], drawnFrom: [1, 2, 3] },
      product: { atoms: [at("C"), at("I")], bonds: [], drawnFrom: [11, 12] },
      // (the product's I set against the reactant's second C)
      maps: [[0, 1]],
      complete: false,
      chosen: 0,
      shown: true,
    };
    expect(beforeNumbers(map)).toEqual([1, 0, 0]);
    expect([...mapMarks(map, { bonds: [] }).numbers]).toEqual([
      [1, 1],
      [11, 1],
    ]);
    expect(unpairedSaid(map, ["Before", "After"])).toBe("Not mapped: C, O of Before; I of After");
    const said = (of: ArrowAtomMap) => mapMadeSaid({ atoms: [], bonds: [] }, { left: [], either: [], how: () => [] }, of);
    expect(said(map)).toBe("The map is partial: C, O of the reactants and I of the products have no counterpart on the other side. The atoms that pair are numbered.");
    // (an alcohol made a ketone: every atom drawn paired, two hydrogens the drawing does not show without a counterpart - nothing said as it is made, and the menu names them)
    const H = [at("H"), at("H")];
    const oxidised: ArrowAtomMap = { ...map, reactant: { atoms: [at("C"), at("O"), ...H], bonds: [], drawnFrom: [1, 2, null, null] }, product: { atoms: [at("C"), at("O")], bonds: [], drawnFrom: [11, 12] } };
    expect([said(oxidised), unpairedSaid(oxidised, ["Before", "After"])]).toEqual([null, "Not mapped: 2 H of Before"]);
    // (drawn as atoms, they are named)
    expect(said({ ...oxidised, reactant: { ...oxidised.reactant, drawnFrom: [1, 2, 3, 4] } })).toBe("The map is partial: 2 H of the reactants have no counterpart on the other side. The atoms that pair are numbered.");
    expect(said({ ...map, complete: true })).toBeNull();
    // another map of the same Before, pairing its second C: numbered as in the whole, 2, never 1 again
    expect(beforeNumbers({ ...map, maps: [[1, -1]] })).toEqual([0, 2, 0]);
  });
});

/**
 * The reaction's structures each with its molecule in 3D on the page, still its drawing's - as *3D structure* leaves them - and the
 * molecules ids 1 to 4 in the order given: each the side in 3D it is mapped as, so that the map's sides are made of them.
 */
function withMolecules(d: WorkspaceDocument, sides: readonly Side3D[]): WorkspaceDocument {
  const molecules3d = sides.map(
    (s, k) =>
      ({
        id: k + 1,
        atoms: s.molecule.atoms.map((a) => ({ ...a })),
        bonds: s.molecule.bonds.map((b) => ({ ...b })),
        at: { x: 10 * k, y: -10 },
        drawnFrom: [...s.drawnFrom],
        drawnAs: signatureOf(d.model, s.drawnFrom.filter((x): x is number => x != null)),
      }) as Molecule3D,
  );
  return { ...d, molecules3d, nextMolecule3dId: sides.length + 1 };
}

/** The williamson drawn, mapped from its arrow: cyclohexanol (molecule 1), iodoethane (2), the ether (3) and HI (4) in 3D on the page. */
function williamsonMapped() {
  const { d, in3d } = williamsonDrawn();
  const on = withMolecules(d, [...in3d.values()]);
  return { on, ...mappedOn(on, in3d) };
}

/** A molecule in 3D's numbers on its balls, as the map numbers them, in a frame: by atom, 0 for none. */
const balls = (doc: WorkspaceDocument, id: number, frame = 0) => Array.from(atomNumbersOf(doc.molecules3d!.find((m) => m.id === id)!, "map", frame));

/**
 * Each drawn atom's number on the drawing against the number on the ball made from it, in every molecule in 3D still its drawing's
 * (0 for none): the pairs that differ, none where the drawing and 3D agree.
 */
function disagree(doc: WorkspaceDocument): string[] {
  const drawn = new Map(doc.model.atoms.map((a) => [a.id, a.map ?? 0]));
  const out: string[] = [];
  for (const m of doc.molecules3d ?? []) {
    if (linkOf(m, doc.model) !== "live") continue;
    m.drawnFrom!.forEach((id, i) => {
      if (id == null) return;
      const ball = m.atoms[i].map ?? 0;
      if (ball !== drawn.get(id)) out.push(`atom ${id}: drawing ${drawn.get(id)}, ball ${ball}`);
    });
  }
  return out;
}

/** Each hydrogen's number, by the number of the heavy atom it is on: the numbers a molecule's hydrogens show, atom by atom. */
function hydrogensOn(doc: WorkspaceDocument, ids: readonly number[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const id of ids) {
    const m = doc.molecules3d!.find((x) => x.id === id)!;
    const n = balls(doc, id);
    for (const b of m.bonds) {
      for (const [h, on] of [[b.a1, b.a2], [b.a2, b.a1]]) {
        if (m.atoms[h].el !== "H" || m.atoms[on].el === "H") continue;
        out.set(n[on], [...(out.get(n[on]) ?? []), n[h]].sort((p, q) => p - q));
      }
    }
  }
  return out;
}

describe("a reaction mapped from its arrow, in 3D", () => {
  it("cyclohexanol + iodoethane -> the ethyl ether + HI: the balls show the drawing's numbers, atom for atom, as soon as it is mapped", () => {
    const { doc } = williamsonMapped();
    // cyclohexanol: its ring's carbons and its O 1 to 7, as drawn first; iodoethane's CH3 8, CH2 9 and I 10
    expect(balls(doc, 1).slice(0, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(balls(doc, 2).slice(0, 3)).toEqual([8, 9, 10]);
    // the ether: its ring C1 1, its O 7 - cyclohexanol's - its CH2 9 and its CH3 8, iodoethane's; HI's iodine 10
    const ether = balls(doc, 3);
    expect([ether[0], ether[6], ether[7], ether[8]]).toEqual([1, 7, 9, 8]);
    expect(new Set(ether.slice(1, 6))).toEqual(new Set([2, 3, 4, 5, 6]));
    expect(balls(doc, 4)[0]).toBe(10);
    // (and every drawn atom's number on the drawing is the one on its ball)
    expect(disagree(doc)).toEqual([]);
    expect(doc.model.atoms.filter((a) => a.map).length).toBe(20);
    // (shown at once, every atom's - the map's numbers: P16-Q1)
    expect(doc.molecules3d!.map((m) => m.atomNumbers)).toEqual([{ kind: "map" }, { kind: "map" }, { kind: "map" }, { kind: "map" }]);
  });

  it("numbers every hydrogen after the heavy atoms, 11 to 27 once on each side, each on the atom it was on before", () => {
    const { doc } = williamsonMapped();
    const hs = (ids: number[]) =>
      ids
        .flatMap((id) => {
          const m = doc.molecules3d!.find((x) => x.id === id)!;
          return balls(doc, id).filter((_, i) => m.atoms[i].el === "H");
        })
        .sort((p, q) => p - q);
    const all = Array.from({ length: 17 }, (_, i) => i + 11);
    expect(hs([1, 2])).toEqual(all);
    expect(hs([3, 4])).toEqual(all);
    // HI's hydrogen is the alcohol's: the one on O 7
    const before = hydrogensOn(doc, [1, 2]);
    const after = hydrogensOn(doc, [3, 4]);
    expect(after.get(10)).toEqual(before.get(7));
    // each carbon keeps its hydrogens' numbers: the ether's ring, its CH2 and its CH3 alike
    for (let k = 1; k <= 9; k++) if (k !== 7) expect(after.get(k), `carbon ${k}`).toEqual(before.get(k));
    expect(after.get(7)).toBeUndefined();
  });

  it("is the same map in 3D whichever route made it: hidden, shown, another, renumbered - each one step, drawing and 3D together, undone alike", () => {
    const { on, kept } = williamsonMapped();
    expect(kept.maps.length).toBeGreaterThan(1);
    const store = createWorkspaceDocument();
    store.reset(on);
    const depth = () => store.history().undoDepth;
    const map = () => store.getState().arrows[0].atomMap!;
    store.edit("map atoms", (d) => ops.setAtomMap(d, 1, kept));
    const mapped = store.getState();
    const steps: [string, (d: WorkspaceDocument) => WorkspaceDocument][] = [
      ["hide atom map", (d) => ops.setAtomMap(d, 1, { ...map(), shown: false })],
      ["show atom map", (d) => ops.setAtomMap(d, 1, { ...map(), shown: true })],
      ["show another atom map", (d) => ops.setAtomMap(d, 1, { ...map(), chosen: (map().chosen + 1) % map().maps.length, shown: true })],
      ["renumber atoms", (d) => ops.setAtomMap(d, 1, { ...map(), ...renumbering(map(), new Map(d.model.atoms.map((a, i) => [a.id, i]))), shown: true })],
    ];
    const seen: WorkspaceDocument[] = [mapped];
    for (const [label, step] of steps) {
      const was = depth();
      store.edit(label, step);
      expect(depth(), label).toBe(was + 1);
      const now = store.getState();
      expect(disagree(now), label).toEqual([]);
      seen.push(now);
    }
    // (hidden: no number on the drawing nor on a ball; and each other step shows numbers on both)
    expect(seen[1].model.atoms.some((a) => a.map) || seen[1].molecules3d!.some((m) => m.atoms.some((a) => a.map) || m.atomNumbers)).toBe(false);
    for (const k of [2, 3, 4]) expect(seen[k].molecules3d!.every((m) => m.atoms.every((a) => (a.map ?? 0) > 0)), steps[k - 1][0]).toBe(true);
    // (another map: other numbers on the ether's ring, the same on both)
    expect(balls(seen[3], 3).join()).not.toBe(balls(seen[2], 3).join());
    // (undone one step at a time: each state as it was, drawing and 3D together; then redone)
    for (let k = steps.length - 1; k >= 0; k--) {
      store.undo();
      expect(store.getState().molecules3d).toEqual(seen[k].molecules3d);
      expect(store.getState().model).toEqual(seen[k].model);
    }
    store.redo();
    expect(store.getState().molecules3d).toEqual(seen[1].molecules3d);
  });

  it("fails closed: an edit takes the numbers off the drawing and the balls at once, the molecule's own showing none; undo gives both back", () => {
    const { doc } = williamsonMapped();
    const store = createWorkspaceDocument();
    store.reset(doc);
    const count = (d: WorkspaceDocument) => ({ drawn: d.model.atoms.filter((a) => a.map).length, balls: d.molecules3d!.map((m) => m.atoms.filter((a) => a.map).length), shown: d.molecules3d!.map((m) => m.atomNumbers ?? null) });
    const before = count(store.getState());
    expect(before).toEqual({ drawn: 20, balls: [19, 8, 25, 2], shown: [{ kind: "map" }, { kind: "map" }, { kind: "map" }, { kind: "map" }] });
    const off = { drawn: 0, balls: [0, 0, 0, 0], shown: [null, null, null, null] };
    // (iodoethane's I made a Br)
    store.edit("element", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 13 ? { ...a, el: "Br" } : a)) } }));
    expect(count(store.getState())).toEqual(off);
    store.undo();
    expect(count(store.getState())).toEqual(before);
    expect(disagree(store.getState())).toEqual([]);
    // (an atom added to the ether's ring)
    store.edit("atom", (d) => ({
      ...d,
      model: { atoms: [...d.model.atoms, { id: 50, el: "C", x: 5 * L, y: 2 * L, r: 0 } as Atom], bonds: [...d.model.bonds, { id: 1999, a: 22, b: 50, order: 1 } as Bond] },
    }));
    expect(count(store.getState())).toEqual(off);
    store.undo();
    expect(count(store.getState())).toEqual(before);
    // (an edit elsewhere on the page leaves them)
    store.edit("atom", (d) => ({ ...d, model: { ...d.model, atoms: [...d.model.atoms, { id: 51, el: "C", x: 0, y: 9 * L, r: 0 } as Atom] } }));
    expect(count(store.getState())).toEqual(before);
  });

  it("shows nothing on drawing and balls while its arrow means no reaction, and shows it again when it does", () => {
    const { doc } = williamsonMapped();
    const crossed = ops.setArrowForm(doc, [1], { kind: "noReaction" });
    expect(crossed.model.atoms.some((a) => a.map)).toBe(false);
    expect(crossed.molecules3d!.some((m) => m.atoms.some((a) => a.map) || m.atomNumbers)).toBe(false);
    const again = ops.setArrowForm(crossed, [1], { kind: null });
    expect(again.molecules3d).toEqual(doc.molecules3d);
    expect(disagree(again)).toEqual([]);
  });

  it("numbers a molecule in 3D made after the map in the step that makes it, its numbers shown", () => {
    const { d, in3d } = williamsonDrawn();
    // (mapped with no molecule in 3D on the page: on the conformers made for the map alone)
    const { doc } = mappedOn(d, in3d);
    expect(doc.molecules3d ?? []).toEqual([]);
    const store = createWorkspaceDocument();
    store.reset(doc);
    // (*3D structure* on iodoethane)
    const made = withMolecules(doc, [in3d.get(11)!]).molecules3d!;
    store.edit("3d structure", (x) => ({ ...x, molecules3d: made, nextMolecule3dId: 2 }));
    expect(balls(store.getState(), 1).slice(0, 3)).toEqual([8, 9, 10]);
    expect(store.getState().molecules3d![0].atomNumbers).toEqual({ kind: "map" });
    expect(disagree(store.getState())).toEqual([]);
    // (undone: as it was, with no molecule)
    store.undo();
    expect(store.getState().molecules3d ?? []).toEqual([]);
  });

  it("keeps a molecule's numbers hidden by hand through another map and renumbering; shows none once the map is gone", () => {
    const { doc, kept } = williamsonMapped();
    // (iodoethane's numbers hidden by hand; cyclohexanol showing them)
    const hidden = ops.setAtomNumbers(doc, [{ id: 2 }], false);
    expect(hidden.molecules3d![1].atomNumbers).toBeUndefined();
    const other = ops.setAtomMap(hidden, 1, { ...kept, chosen: 1 });
    expect(other.molecules3d![1].atomNumbers).toBeUndefined();
    expect(other.molecules3d![0].atomNumbers).toEqual({ kind: "map" });
    const renumbered = ops.setAtomMap(other, 1, { ...kept, ...renumbering(kept, new Map(doc.model.atoms.map((a, i) => [a.id, i]))) });
    expect(renumbered.molecules3d![1].atomNumbers).toBeUndefined();
    expect(disagree(renumbered)).toEqual([]);
    // (the map removed: no numbers on the drawing nor on the balls, none shown)
    const gone = ops.setAtomMap(renumbered, 1, null);
    expect(gone.arrows[0].atomMap).toBeUndefined();
    expect(gone.model.atoms.some((a) => a.map)).toBe(false);
    expect(gone.molecules3d!.some((m) => m.atoms.some((a) => a.map) || m.atomNumbers || m.mapFrames || m.locants)).toBe(false);
  });

  it("brings a workspace saved before its arrow's map numbered its molecules in 3D to the drawing's numbers as it opens - and opens it again unchanged", () => {
    const { doc } = williamsonMapped();
    const save = (d: WorkspaceDocument) => {
      const store = createWorkspaceDocument();
      const editor = createEditorStore(store);
      connectStoreToDocument(editor, store);
      store.reset(d);
      return workspaceText(editor.getState());
    };
    const open = (text: string) => {
      const store = createWorkspaceDocument();
      const editor = createEditorStore(store);
      connectStoreToDocument(editor, store);
      editor.getState().openWorkspace(readWorkspace(text)!, true);
      return store.getState();
    };
    // (the old shape: the drawing numbered, the arrow's map kept, its molecules in 3D bare)
    const saved = JSON.parse(save(doc)) as { molecules3d: { atoms: { map?: number }[]; atomNumbers?: unknown }[] };
    expect(saved.molecules3d.length).toBe(4);
    for (const m of saved.molecules3d) {
      for (const a of m.atoms) delete a.map;
      delete m.atomNumbers;
    }
    const old = JSON.stringify(saved);
    const opened = open(old);
    expect(disagree(opened)).toEqual([]);
    expect(opened.molecules3d!.map((m) => m.atoms.filter((a) => a.map).length)).toEqual([19, 8, 25, 2]);
    expect(opened.molecules3d!.map((m) => m.atomNumbers)).toEqual([{ kind: "map" }, { kind: "map" }, { kind: "map" }, { kind: "map" }]);
    // (saved as it opened, and opened again: the same file, the same page)
    const once = save(opened);
    expect(save(open(once))).toBe(once);
    // (a file saved since, its numbers hidden by hand on one molecule: opened as it was)
    const hiddenText = save(ops.setAtomNumbers(opened, [{ id: 2 }], false));
    expect(open(hiddenText).molecules3d!.map((m) => m.atomNumbers ?? null)).toEqual([{ kind: "map" }, null, { kind: "map" }, { kind: "map" }]);
  });
});

describe("atom numbers on a reaction's drawing and its molecules in 3D, one kind to a group (docs/WORKSPACE.md, *Atom numbers*)", () => {
  /** The williamson on a page, each structure with its molecule in 3D, mapped from its arrow in one step - as *Atom map* maps it. */
  function mappedPage() {
    const { d, in3d } = williamsonDrawn();
    const on = withMolecules(d, [...in3d.values()]);
    const store = createWorkspaceDocument();
    store.reset(on);
    const { kept } = mappedOn(on, in3d);
    store.edit("map atoms", (x) => ops.setAtomMap(x, 1, kept));
    return { store, kept, on };
  }
  /** The number each drawn atom shows, as written beside it: "" for none. */
  const written = (doc: WorkspaceDocument) => new Map(doc.model.atoms.map((a) => [a.id, a.numberText ? `${a.numberText.base}${a.numberText.sup ?? ""}` : ""]));
  /** Each tied drawn atom's number against its ball's, of the kind each shows: the pairs that differ. */
  function apart(doc: WorkspaceDocument): string[] {
    const w = written(doc);
    const out: string[] = [];
    for (const m of doc.molecules3d ?? []) {
      if (linkOf(m, doc.model) !== "live" || !m.atomNumbers) continue;
      const n = atomNumbersOf(m, m.atomNumbers.kind, 0);
      m.drawnFrom!.forEach((id, i) => {
        if (id != null && w.get(id) !== (n[i] ? String(n[i]) : "")) out.push(`atom ${id}: drawing ${w.get(id)}, ball ${n[i]}`);
      });
    }
    return out;
  }
  const kinds = (doc: WorkspaceDocument) => [...new Set([...doc.model.atoms.map((a) => a.numberShown ?? "-"), ...(doc.molecules3d ?? []).map((m) => m.atomNumbers?.kind ?? "-")])];

  it("iodoethane alone shows its own order: 1, 2, 3 on C, C, I on the drawing, 1 to 8 on its balls - the same numbers", () => {
    const { d, in3d } = williamsonDrawn();
    const on = withMolecules(d, [...in3d.values()]);
    const store = createWorkspaceDocument();
    store.reset(on);
    store.edit("show", (x) => ops.setAtomNumbers(x, [{ id: 2 }], true, [11, 12, 13]));
    const st = store.getState();
    expect([11, 12, 13].map((id) => written(st).get(id))).toEqual(["1", "2", "3"]);
    expect(Array.from(atomNumbersOf(st.molecules3d![1], "order", 0))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(st.molecules3d![1].atomNumbers).toEqual({ kind: "order" });
    expect(apart(st)).toEqual([]);
  });

  it("shows the map's numbers at once on every structure - its 20 drawn atoms and its 4 molecules - the drawing's and the balls' the same", () => {
    const { store } = mappedPage();
    const st = store.getState();
    expect(st.model.atoms.length).toBe(20);
    expect(st.model.atoms.every((a) => a.numberShown === "map" && a.numberText?.base === String(a.map))).toBe(true);
    expect(st.molecules3d!.map((m) => m.atomNumbers)).toEqual([{ kind: "map" }, { kind: "map" }, { kind: "map" }, { kind: "map" }]);
    // (iodoethane's C, C, I: 8, 9, 10 - after cyclohexanol's seven - on the drawing and on the balls alike)
    expect([11, 12, 13].map((id) => written(st).get(id))).toEqual(["8", "9", "10"]);
    expect(balls(st, 2).slice(0, 3)).toEqual([8, 9, 10]);
    // (the ether's O is the alcohol's: 7 on both)
    expect([written(st).get(7), written(st).get(27)]).toEqual(["7", "7"]);
    expect(apart(st)).toEqual([]);
    // (and the map's numbers plain numbers: no element joined, no letters)
    expect(st.model.atoms.every((a) => /^\d+$/.test(a.numberText!.base) && !a.numberText!.sup)).toBe(true);
  });

  it("switches the whole group with one pick on any member: Atom order on HI turns all four drawings and molecules, in one undo step", () => {
    const { store } = mappedPage();
    store.edit("change atom numbering", (x) => ops.setAtomNumberKind(x, [], "order", [31]));
    const st = store.getState();
    expect(kinds(st)).toEqual(["order"]);
    // (each drawing its molecule's own numbers: the ether's C1 to C6, O, CH2, CH3 1 to 9; HI's I 1)
    expect([21, 22, 23, 24, 25, 26, 27, 28, 29, 31].map((id) => written(st).get(id))).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "1"]);
    expect(apart(st)).toEqual([]);
    store.undo();
    expect(kinds(store.getState())).toEqual(["map"]);
    expect(apart(store.getState())).toEqual([]);
  });

  it("never holds two kinds in one group: hiding numbers on one member and showing them again takes the group's kind", () => {
    const { store } = mappedPage();
    store.edit("order", (x) => ops.setAtomNumberKind(x, [2], "order"));
    store.edit("hide", (x) => ops.setAtomNumbers(x, [{ id: 4 }], false, [31]));
    expect(store.getState().molecules3d![3].atomNumbers).toBeUndefined();
    store.edit("show", (x) => ops.setAtomNumbers(x, [{ id: 4 }], true, [31]));
    expect(kinds(store.getState())).toEqual(["order"]);
  });

  it("takes the numbers off every member when an edit breaks the map - none shows its order in their place until it is picked", () => {
    const { store } = mappedPage();
    // (iodoethane's I made a Br: the map no longer the drawing's)
    store.edit("element", (x) => ({ ...x, model: { ...x.model, atoms: x.model.atoms.map((a) => (a.id === 13 ? { ...a, el: "Br" } : a)) } }));
    const st = store.getState();
    expect(st.model.atoms.some((a) => a.numberShown || a.numberText)).toBe(false);
    expect(st.molecules3d!.some((m) => m.atomNumbers)).toBe(false);
    // (undone: the map and its numbers back)
    store.undo();
    expect(kinds(store.getState())).toEqual(["map"]);
    expect(apart(store.getState())).toEqual([]);
  });

  it("hides the map's numbers with Hide atom map, and shows them again with the map", () => {
    const { store, kept } = mappedPage();
    store.edit("hide atom map", (x) => ops.setAtomMap(x, 1, { ...x.arrows[0].atomMap!, shown: false }));
    expect(store.getState().model.atoms.some((a) => a.numberShown || a.numberText)).toBe(false);
    expect(store.getState().molecules3d!.some((m) => m.atomNumbers)).toBe(false);
    store.edit("show atom map", (x) => ops.setAtomMap(x, 1, { ...kept, shown: true }));
    expect(kinds(store.getState())).toEqual(["map"]);
    expect(apart(store.getState())).toEqual([]);
  });

  it("opens a file of the form before kinds - its map's numbers shown, a locant in a number's place - with plain map numbers shown on every atom, and saves it so", () => {
    const { store } = mappedPage();
    const save = (d: WorkspaceDocument) => {
      const s = createWorkspaceDocument();
      const editor = createEditorStore(s);
      connectStoreToDocument(editor, s);
      s.reset(d);
      return workspaceText(editor.getState());
    };
    const open = (text: string) => {
      const s = createWorkspaceDocument();
      const editor = createEditorStore(s);
      connectStoreToDocument(editor, s);
      editor.getState().openWorkspace(readWorkspace(text)!, true);
      return s.getState();
    };
    // (the form before: no kind on an atom; the ring fusion's atom 4 shown as 4a by a renumbered map, on the drawing, its balls and the map)
    type OldAtom = { id: number; map?: number; numberShown?: string; mapText?: { base: string } };
    const saved = JSON.parse(save(store.getState())) as { version: number; atoms: OldAtom[]; molecules3d: { mapTexts?: unknown }[]; arrows: { atomMap?: { texts?: unknown; reactant: { atoms: unknown[] } } }[] };
    saved.version = 4;
    for (const a of saved.atoms) delete a.numberShown;
    const four = saved.atoms.find((a) => a.id === 4)!;
    four.mapText = { base: "4a" };
    saved.molecules3d[0].mapTexts = [[four.map, { base: "4a" }]];
    saved.arrows[0].atomMap!.texts = saved.arrows[0].atomMap!.reactant.atoms.map(() => null);
    const opened = open(JSON.stringify(saved));
    expect(opened.model.atoms.every((a) => a.numberShown === "map" && a.numberText?.base === String(a.map))).toBe(true);
    expect(written(opened).get(4)).toBe(String(four.map));
    expect(opened.molecules3d!.map((m) => m.atomNumbers)).toEqual([{ kind: "map" }, { kind: "map" }, { kind: "map" }, { kind: "map" }]);
    expect(apart(opened)).toEqual([]);
    // (saved again: the form written now - the kind kept, no number as written - and opened again unchanged)
    const once = save(opened);
    const back = JSON.parse(once);
    expect(back.version).toBe(WORKSPACE_VERSION);
    expect(back.atoms.every((a: OldAtom & { numberText?: unknown }) => a.numberShown === "map" && a.numberText === undefined && a.mapText === undefined)).toBe(true);
    expect(back.molecules3d.some((m: { mapTexts?: unknown }) => m.mapTexts)).toBe(false);
    expect(save(open(once))).toBe(once);
  });
});

describe("the card of an atom pointed at in a reaction's molecules in 3D, mapped from its arrow", () => {
  /** What the card of a molecule's atom, or bond, says above its results: its title, then each number under its kind's name. */
  const card = (doc: WorkspaceDocument, id: number, atoms: number[]) => {
    const h = atomCardHead(doc.molecules3d!.find((m) => m.id === id)!, atoms);
    return [h.title, ...h.numbers.map((r) => `${r.label} ${r.text}`)].join(" | ");
  };

  it("says iodoethane's CH2 is a C, second in its molecule and 9 in the map - and the ether's CH2, the same atom after it, eighth and 9", () => {
    const { doc } = williamsonMapped();
    expect(card(doc, 2, [1])).toBe("C | Atom order 2 | Atom map 9");
    expect(card(doc, 2, [2])).toBe("I | Atom order 3 | Atom map 10");
    expect(card(doc, 2, [1, 2])).toBe("C\u2013I | Atom order 2\u20133 | Atom map 9\u201310");
    expect(card(doc, 3, [7])).toBe("C | Atom order 8 | Atom map 9");
    expect(card(doc, 3, [6])).toBe("O | Atom order 7 | Atom map 7");
    // (HI's I: its first atom, iodoethane's I in the map)
    expect(card(doc, 4, [0])).toBe("I | Atom order 1 | Atom map 10");
    // (every atom of the four molecules: its place, and the number its ball shows as the map's)
    for (const m of doc.molecules3d!) {
      const map = atomNumbersOf(m, "map");
      m.atoms.forEach((a, i) => expect(card(doc, m.id, [i]), `molecule ${m.id}, atom ${i + 1}`).toBe(`${a.el} | Atom order ${i + 1} | Atom map ${map[i]}`));
    }
  });

  it("says the same with the balls on Atom order or showing none; its Atom order alone once an edit takes the map off - never in its place", () => {
    const { doc } = williamsonMapped();
    const onOrder = ops.setAtomNumberKind(doc, [2], "order");
    expect(onOrder.molecules3d!.find((m) => m.id === 2)!.atomNumbers).toEqual({ kind: "order" });
    expect(card(onOrder, 2, [1])).toBe("C | Atom order 2 | Atom map 9");
    expect(card(ops.setAtomNumbers(doc, [{ id: 2 }], false), 2, [1])).toBe("C | Atom order 2 | Atom map 9");
    // (iodoethane's I made a Br: the map no longer fits, and its numbers leave)
    const store = createWorkspaceDocument();
    store.reset(doc);
    store.edit("element", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 13 ? { ...a, el: "Br" } : a)) } }));
    expect(card(store.getState(), 2, [1])).toBe("C | Atom order 2");
    expect(card(store.getState(), 3, [7])).toBe("C | Atom order 8");
    store.undo();
    expect(card(store.getState(), 2, [1])).toBe("C | Atom order 2 | Atom map 9");
  });
});
