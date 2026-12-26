// A ligand bound to a metal face-on has one form for identity, however it is drawn (./faceOnForm): one text for the drawings of one
// compound, whatever order its atoms come in, and another for any other compound.
import { describe, expect, it } from "vitest";
import { identity, identityBefore, type IdentityAtom, type IdentityInput } from "../identity";
import type { ChemBond } from "./graph";

/** A structure by its atoms and bonds, a line at a time. */
class Drawn {
  atoms: IdentityAtom[] = [];
  bonds: ChemBond[] = [];
  at(el: string, hs = 0, more: Partial<IdentityAtom> = {}): number {
    return this.atoms.push({ el, hs, ...more }) - 1;
  }
  bond(a: number, b: number, order = 1, more: Partial<ChemBond> = {}): this {
    this.bonds.push({ a, b, order, ...more });
    return this;
  }
  /** A ring of these bonds' orders, or a chain, its atoms with these hydrogens. */
  ring(orders: readonly number[], hs = 1): number[] {
    const ids = orders.map(() => this.at("C", hs));
    orders.forEach((o, i) => this.bond(ids[i], ids[(i + 1) % ids.length], o));
    return ids;
  }
  chain(orders: readonly number[]): number[] {
    const ids = [0, ...orders].map((_, i) => this.at("C", i === 0 || i === orders.length ? 2 : 1));
    orders.forEach((o, i) => this.bond(ids[i], ids[i + 1], o));
    return ids;
  }
  bound(metal: number, atoms: readonly number[], how: How): this {
    if (how === "middle") return this.bond(metal, this.at("*", 0, { pi: [...atoms] }));
    for (const i of atoms) this.bond(metal, i);
    return this;
  }
  get input(): IdentityInput {
    return { atoms: this.atoms, bonds: this.bonds };
  }
}
type How = "lines" | "middle";
const HOWS: How[] = ["lines", "middle"];
const KEKULE = [0, 1, 2, 3, 4].map((k) => [2, 1, 2, 1, 1].map((_, i, o) => o[(i + k) % 5]));
const ONES = [1, 1, 1, 1, 1];

/** `g` with its atoms in another order. */
function numbered(g: IdentityInput, by: number): IdentityInput {
  const n = g.atoms.length;
  let seed = by * 7919 + 1;
  const to = g.atoms.map((_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 48271) % 2147483647;
    const j = seed % (i + 1);
    [to[i], to[j]] = [to[j], to[i]];
  }
  const atoms: IdentityAtom[] = new Array(n);
  g.atoms.forEach((a, i) => (atoms[to[i]] = { ...a, ...(a.pi ? { pi: a.pi.map((x) => to[x]) } : {}), ...(a.tetra ? { tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((x) => (x < 0 ? x : to[x])) } } : {}) } as IdentityAtom));
  return { ...g, atoms, bonds: g.bonds.map((b) => ({ ...b, a: to[b.a], b: to[b.b], ...(b.stereo ? { stereo: { ...b.stereo, refs: [to[b.stereo.refs[0]], to[b.stereo.refs[1]]] as [number, number] } } : {}) })) };
}
/** The one text of these, each in six numberings. */
function one(drawings: readonly IdentityInput[]): string {
  const texts = new Set(drawings.flatMap((g) => [0, 1, 2, 3, 4, 5].map((k) => identity(k ? numbered(g, k) : g).text)));
  expect(texts.size).toBe(1);
  return [...texts][0];
}
const apart = (...texts: string[]) => expect(new Set(texts).size).toBe(texts.length);

const sandwich = (how: How, orders: readonly number[], fe: Partial<IdentityAtom> = {}, ring: Partial<IdentityAtom> = {}, on = 5): IdentityInput => {
  const d = new Drawn();
  const m = d.at("Fe", 0, fe);
  const rings = [d.ring(orders), d.ring(orders)];
  for (const r of rings) Object.assign(d.atoms[r[4]], ring);
  d.bound(m, rings[0], how).bound(m, rings[1].slice(0, on), how);
  return d.input;
};

describe("a ligand bound face-on in one form", () => {
  it("ferrocene: by lines or by middles, either set of double bonds or none, its charges on the rings or none", () => {
    const own = one([
      ...HOWS.flatMap((how) => [...KEKULE, ONES].map((orders) => sandwich(how, orders))),
      ...HOWS.map((how) => sandwich(how, KEKULE[0], { charge: 2 }, { charge: -1 })),
    ]);
    // (before, each its own: the keys of an older file are made so)
    expect(new Set(HOWS.flatMap((how) => [KEKULE[0], ONES].map((orders) => identityBefore(sandwich(how, orders)).text))).size).toBe(4);
    const cation = one(HOWS.flatMap((how) => [sandwich(how, KEKULE[0], { charge: 1 }), sandwich(how, KEKULE[1], { charge: 3 }, { charge: -1 })]));
    apart(own, cation, one(HOWS.map((how) => sandwich(how, KEKULE[0], {}, {}, 3))), identity(sandwich("lines", KEKULE[0], {}, {}, 1)).text);
  });

  it("an unpaired electron drawn on a ring stays said, on whichever of its atoms it is drawn", () => {
    const own = one(HOWS.flatMap((how) => KEKULE.map((orders) => sandwich(how, orders, {}, { radical: "doublet" }))));
    apart(own, one([sandwich("lines", KEKULE[0])]), one([sandwich("lines", KEKULE[0], {}, { radical: "triplet" })]), one([sandwich("lines", KEKULE[0], { radical: "doublet" })]));
  });

  it("an indenyl: its benzo ring's double bonds move with the ring's own", () => {
    // (C1 C2 C3 C3a C7a, then C4 to C7)
    const indenyl = (how: How, five: readonly number[], six: readonly number[], h4 = 1) => {
      const d = new Drawn();
      const m = d.at("Mn");
      const r = d.ring(five);
      d.atoms[r[3]].hs = d.atoms[r[4]].hs = 0;
      const c = six.slice(1).map(() => d.at("C", h4));
      [r[3], ...c, r[4]].forEach((a, i, all) => i && d.bond(all[i - 1], a, six[i - 1]));
      return d.bound(m, r, how).input;
    };
    const own = one(HOWS.flatMap((how) => [indenyl(how, [2, 1, 1, 2, 1], [1, 2, 1, 2, 1]), indenyl(how, [1, 2, 1, 1, 2], [1, 2, 1, 2, 1]), indenyl(how, [1, 2, 1, 1, 1], [2, 1, 2, 1, 2])]));
    apart(own, one([indenyl("lines", [2, 1, 1, 2, 1], [1, 1, 1, 1, 1], 2)]));
  });

  it("a diene, from the middle or as a metal's two single bonds and a C=C; its cis and trans stand", () => {
    const diene = (how: How, orders: readonly number[], cis?: boolean) => {
      const d = new Drawn();
      const m = d.at("Fe");
      const c = d.chain(orders);
      d.atoms[c[0]].hs = 1;
      const me = d.at("C", 3);
      d.bond(c[0], me).bound(m, c, how);
      if (cis != null) Object.assign(d.bonds[0], { stereo: { refs: [me, c[2]], cis } });
      return d.input;
    };
    const open = one(HOWS.flatMap((how) => [diene(how, [2, 1, 2]), diene(how, [1, 2, 1])]));
    const [cis, trans] = [true, false].map((side) => one(HOWS.map((how) => diene(how, [2, 1, 2], side))));
    apart(open, cis, trans);
  });

  it("a pentadienyl, from either end; a side said of its double bond is not lost", () => {
    const pentadienyl = (how: How, orders: readonly number[], cis?: boolean) => {
      const d = new Drawn();
      const m = d.at("Mn");
      const c = d.chain(orders);
      d.atoms[c[0]].hs = 1;
      const me = d.at("C", 3);
      d.bond(c[0], me).bound(m, c, how);
      if (cis != null) Object.assign(d.bonds[0], { stereo: { refs: [me, c[2]], cis } });
      return d.input;
    };
    const open = one(HOWS.flatMap((how) => [pentadienyl(how, [2, 1, 2, 1]), pentadienyl(how, [1, 2, 1, 2]), pentadienyl(how, [2, 1, 1, 2])]));
    const [cis, trans] = [true, false].map((side) => one(HOWS.map((how) => pentadienyl(how, [2, 1, 2, 1], side))));
    apart(open, cis, trans);
  });

  it("a ring between two metals keeps its charge as its own, and each metal its own", () => {
    const triple = (how: How, left: number, right: number, at: number) => {
      const d = new Drawn();
      const [p, q] = [d.at("Ni", 0, { charge: left }), d.at("Ru", 0, { charge: right })];
      const [a, b, c] = [d.ring(KEKULE[0]), d.ring(KEKULE[at]), d.ring(KEKULE[0])];
      d.atoms[b[at]].charge = -1;
      return d.bound(p, a, how).bound(p, b, how).bound(q, b, how).bound(q, c, how).input;
    };
    apart(one(HOWS.flatMap((how) => [triple(how, 1, 0, 0), triple(how, 1, 0, 3)])), one(HOWS.map((how) => triple(how, 0, 1, 0))));
    // (nor is it both metals': a nickel(0) and a ruthenium of charge -1 round a ring with none are another ion)
    const other = triple("lines", 0, -1, 0);
    apart(one([triple("lines", 1, 0, 0)]), one([{ ...other, atoms: other.atoms.map((a) => (a.el === "C" ? { ...a, charge: 0 } : a)) }]));
  });

  it("a ligand drawn in two pieces, a carbon's line beside a bond to the middle of the rest", () => {
    const pieces = (orders: readonly number[], how: How | "pieces") => {
      const d = new Drawn();
      const m = d.at("Mn");
      const c = d.chain(orders);
      return (how === "pieces" ? d.bound(m, c.slice(1), "middle").bound(m, c.slice(0, 1), "lines") : d.bound(m, c, how)).input;
    };
    one([pieces([1, 2, 1, 2], "pieces"), pieces([1, 2, 1, 2], "middle"), pieces([2, 1, 2, 1], "lines")]);
  });

  it("a C=C with two lines is left as it is drawn, a metallacyclopropene: which of them is an alkene the drawing says", () => {
    const pair = (order: number) => {
      const d = new Drawn();
      const m = d.at("Pt");
      const c = [d.at("C", 1), d.at("C", 1)];
      return d.bond(c[0], c[1], order).bound(m, c, "lines").input;
    };
    expect([2, 3].map((order) => one([pair(order)]).includes("*"))).toEqual([false, true]);
  });

  it("a chain with a configuration given at one of its atoms is left as it is drawn, its two hands two", () => {
    const hand = (volume: 1 | -1) => {
      const d = new Drawn();
      const m = d.at("Fe");
      const c = d.chain([2, 1, 2]);
      const me = d.at("C", 3);
      d.atoms[c[0]].hs = 1;
      d.bond(c[0], me).bound(m, c, "lines");
      d.atoms[c[0]] = { ...d.atoms[c[0]], tetra: { neighbours: [c[1], me, m, -1], volume } };
      return d.input;
    };
    const [p, q] = [one([hand(1)]), one([hand(-1)])];
    apart(p, q);
    expect(p).not.toContain("*");
  });

  it("a ring of a methyl and a chloride: its two hands, and none given, by marks at any of its atoms, naming the metal or the star", () => {
    const planar = (how: How, sense: 1 | -1 | 0, marked: readonly number[], by: "metal" | "star" = "metal", turn = 0) => {
      const d = new Drawn();
      const m = d.at("Fe");
      const [r, r2] = [d.ring(KEKULE[turn]), d.ring(KEKULE[0])];
      const out = [d.at("C", 3), d.at("Cl")];
      out.forEach((x, k) => (d.bond(r[k], x), (d.atoms[r[k]].hs = 0)));
      d.bound(m, r, how).bound(m, r2, how);
      const star = d.atoms.findIndex((a) => a.pi?.includes(r[0]));
      if (sense) for (const k of marked) d.atoms[r[k]] = { ...d.atoms[r[k]], tetra: { neighbours: [r[(k + 4) % 5], r[(k + 1) % 5], by === "star" ? star : m, out[k] ?? -1], volume: sense } };
      return d.input;
    };
    const hand = (sense: 1 | -1) => one([planar("lines", sense, [0]), planar("lines", sense, [1, 3], "metal", 2), planar("lines", sense, [0, 1, 2, 3, 4]), planar("middle", sense, [0, 1, 2, 3, 4]), planar("middle", sense, [2], "star")]);
    const open = one(HOWS.map((how) => planar(how, 0, [])));
    apart(hand(1), hand(-1), open);
    // (marks that say both hands say none)
    const both = planar("lines", 1, [0]);
    const other = planar("lines", -1, [1]);
    expect(identity({ ...both, atoms: both.atoms.map((a, i) => (other.atoms[i].tetra ? other.atoms[i] : a)) }).text).toBe(open);
  });
});
