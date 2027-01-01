// Several structures becoming one together, as the starting materials of a reaction become its product: which atom of the product is
// which of theirs, written down by hand; and the way there, each going whole to its own part.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { acsWorldOptions } from "../../../../lib/chem/acs";
import { cipLabels } from "../../../../lib/chem/cip";
import { cipInput } from "../../../../lib/chem/cip/testdata/cipFrom";
import { CORE_MOST_ATOMS_OFF } from "../../../../lib/layout/morph";
import { laidApart } from "../../../../test/laidApart";
import type { Model } from "../store/types";
import { atomsShared, sharedAsked, sharedIn, together } from "./atomsShared";
import { becomingOf, drawnAt, standsAt } from "./becoming";

type Seen = { atoms: string; broken: string[]; made: string[] };
/** Of each atom of the product but hydrogens, in the order its SMILES has them, the structure it comes from (A, B, C) and its place in that one's SMILES, "-" for none; and the bonds broken and made, each by its two elements. */
function seen(materials: Model[], product: Model, said?: ReadonlyMap<number, number>): Seen | null {
  const a = together(materials);
  const of = sharedIn(sharedAsked(a, product, said), CORE_MOST_ATOMS_OFF);
  if (!of) return null;
  const nameOf = materials.flatMap((m, k) => m.atoms.map((_, i) => `${"ABC"[k]}${i}`));
  const bondsOf = (p: Pick<Model, "atoms" | "bonds">) => {
    const at = new Map(p.atoms.map((x, i) => [x.id, i]));
    return p.bonds.map((b) => [at.get(b.a)!, at.get(b.b)!] as const);
  };
  const [A, P] = [bondsOf(a as Model), bondsOf(product)];
  const back = a.atoms.map((_, i) => of.indexOf(i));
  const without = (atoms: readonly { el: string }[], mine: typeof A, theirs: typeof A, to: readonly number[]) => {
    const all = new Set(theirs.flatMap(([i, j]) => [`${i} ${j}`, `${j} ${i}`]));
    return mine
      .flatMap(([i, j]) => {
        const both = [atoms[i].el, atoms[j].el].sort();
        return both.includes("H") || (to[i] < 0 && to[j] < 0) || all.has(`${to[i]} ${to[j]}`) ? [] : [both.join(" ")];
      })
      .sort();
  };
  expect(new Set(of.filter((i) => i >= 0)).size).toBe(of.filter((i) => i >= 0).length);
  return { atoms: of.flatMap((i, j) => (product.atoms[j].el === "H" ? [] : [i < 0 ? "-" : nameOf[i]])).join(" "), broken: without(a.atoms, A, P, back), made: without(product.atoms, P, A, of) };
}

const ENDO = "O=C1OC(=O)[C@H]2[C@@H]1[C@H]1C=C[C@@H]2C1";
/** Each: the materials, the product, and which atoms of theirs its are. A ring of a material that lies as well either way about has two answers alike to the eye. */
const REACTIONS: [string, string[], string, Omit<Seen, "atoms"> & { atoms: string[] }][] = [
  // (the double bond between the two that were single; the CH that has the ester is the acrylate's)
  ["butadiene and methyl acrylate", ["C=CC=C", "C=CC(=O)OC"], "COC(=O)C1CCC=CC1", { atoms: ["B5 B4 B2 B3 B1 B0 A3 A2 A1 A0", "B5 B4 B2 B3 B1 B0 A0 A1 A2 A3"], broken: [], made: ["C C", "C C"] }],
  ["cyclopentadiene and maleic anhydride, the endo adduct", ["C1=CC=CC1", "O=C1OC(=O)C=C1"], ENDO, { atoms: ["B0 B1 B2 B3 B4 B5 B6 A3 A2 A1 A0 A4", "B0 B1 B2 B3 B4 B5 B6 A0 A1 A2 A3 A4", "B4 B3 B2 B1 B0 B6 B5 A3 A2 A1 A0 A4", "B4 B3 B2 B1 B0 B6 B5 A0 A1 A2 A3 A4"], broken: [], made: ["C C", "C C"] }],
  // (the acid's OH leaves, not its C=O)
  ["an amide from an acid and an amine", ["OC(=O)c1ccccc1", "NCC"], "CCNC(=O)c1ccccc1", { atoms: ["B2 B1 B0 A1 A2 A3 A4 A5 A6 A7 A8", "B2 B1 B0 A1 A2 A3 A8 A7 A6 A5 A4"], broken: ["C O"], made: ["C N"] }],
  ["a Suzuki coupling", ["Brc1ccc(OC)cc1", "OB(O)c1ccccc1"], "COc1ccc(cc1)-c1ccccc1", { atoms: ["A6 A5 A4 A3 A2 A1 A8 A7", "A6 A5 A4 A7 A8 A1 A2 A3"].flatMap((x) => ["B3 B8 B7 B6 B5 B4", "B3 B4 B5 B6 B7 B8"].map((y) => `${x} ${y}`)), broken: ["B C", "Br C"], made: ["C C"] }],
  ["an ester from an acid chloride and an alcohol", ["ClC(=O)CC", "OCC"], "CCC(=O)OCC", { atoms: ["A4 A3 A1 A2 B0 B1 B2"], broken: ["C Cl"], made: ["C O"] }],
  // (the alcohol keeps its O, as the anhydride's acyl comes to the phenol's)
  ["an ester from an acid and an alcohol", ["OC(=O)CC", "OCC"], "CCC(=O)OCC", { atoms: ["A4 A3 A1 A2 B0 B1 B2"], broken: ["C O"], made: ["C O"] }],
  ["an ester's alcohol changed for another", ["O=C(OC)CCl", "OCC"], "CCOC(=O)CCl", { atoms: ["B2 B1 B0 A1 A0 A4 A5"], broken: ["C O"], made: ["C O"] }],
  ["a Wittig reaction: one carbon of nineteen", ["C=P(c1ccccc1)(c1ccccc1)c1ccccc1", "O=C1CCCCC1"], "C=C1CCCCC1", { atoms: ["A0 B1 B2 B3 B4 B5 B6", "A0 B1 B6 B5 B4 B3 B2"], broken: ["C O", "C P"], made: ["C C"] }],
  ["three: a Mannich reaction", ["CC(=O)C(C)(C)C", "C=O", "CNC"], "CN(C)CCC(=O)C(C)(C)C", { atoms: ["C0 C1 C2", "C2 C1 C0"].flatMap((n) => ["A4 A5 A6", "A4 A6 A5", "A5 A4 A6", "A5 A6 A4", "A6 A4 A5", "A6 A5 A4"].map((t) => `${n} B0 A0 A1 A2 A3 ${t}`)), broken: ["C O"], made: ["C C", "C N"] }],
];

const bench = JSON.parse(readFileSync("scripts/layout/molecules.json", "utf8")).molecules as { name: string; smiles?: string }[];

describe("several structures that become one together", () => {
  it("the adduct drawn here is the endo one: (3aR,4S,7R,7aS)", () => {
    const { centres } = cipLabels(cipInput(ENDO));
    const label = (i: number) => (centres.get(i) as { label: string }).label;
    // (each ring CH and the bridgehead beside it: the one R and the other S; in the exo one both are the same)
    expect([[label(5), label(10)], [label(6), label(7)]].map((x) => x.sort().join(""))).toEqual(["RS", "RS"]);
  });

  it.each(REACTIONS)("%s: each atom of the product is the one the reaction leaves there", (_, from, into, { atoms, ...bonds }) => {
    const [product, ...materials] = laidApart(into, ...from);
    const is = seen(materials, product)!;
    expect(atoms).toContain(is.atoms);
    expect({ broken: is.broken, made: is.made }).toEqual(bonds);
    // (whichever of them is named first)
    const other = seen([...materials].reverse(), product)!;
    expect({ broken: other.broken, made: other.made }).toEqual(bonds);
    expect(other.atoms.includes("-")).toBe(false);
  });

  it("two of some tens of atoms: paclitaxel's side chain put on its core, and two halves of a peptide of 14", () => {
    const paclitaxel = bench.find((m) => m.name === "Paclitaxel")!.smiles!;
    const chain = "OC(=O)[C@@H]([C@H](C5=CC=CC=C5)NC(=O)C6=CC=CC=C6)O";
    expect(paclitaxel.split(chain)).toHaveLength(2);
    const [whole, core, acid] = laidApart(paclitaxel, paclitaxel.replace(chain, "O"), chain);
    const a = seen([core, acid], whole)!;
    expect([a.atoms.includes("-"), a.atoms.split(" ").filter((x) => x[0] === "B").length, a.broken, a.made]).toEqual([false, 20, ["C O"], ["C O"]]);
    const SIDE: Record<string, string> = { A: "C", V: "C(C)C", L: "CC(C)C", F: "Cc1ccccc1", S: "CO", D: "CC(=O)O", Y: "Cc1ccc(O)cc1", T: "C(C)O", N: "CC(=O)N" };
    const peptide = (letters: string, end: string) => `${[...letters].map((x) => `N[C@@H](${SIDE[x]})C(=O)`).join("")}${end}`;
    const [joined, acid2, amine] = laidApart(peptide("LSDAVFTDNYTFLA", "OC"), peptide("LSDAVFT", "O"), peptide("DNYTFLA", "OC"));
    const b = seen([acid2, amine], joined)!;
    expect([b.atoms.includes("-"), b.broken, b.made]).toEqual([false, ["C O"], ["C N"]]);
  }, 30_000);

  it("has what an atom map says of them, and puts beside it one it says nothing of; one that has no place in the product is left over", () => {
    const [product, acid, amine, salt] = laidApart("CCNC(=O)CC", "OC(=O)CC", "NCC", "[Na+]");
    const at = (m: Model, i: number) => m.atoms[i].id;
    // (said of the acid alone, and that its own O and C=O change places: what is said stays)
    const said = new Map([[at(product, 3), at(acid, 1)], [at(product, 4), at(acid, 0)], [at(product, 5), at(acid, 3)], [at(product, 6), at(acid, 4)]]);
    expect(seen([acid, amine], product)!.atoms).toBe("B2 B1 B0 A1 A2 A3 A4");
    expect(seen([acid, amine], product, said)!.atoms).toBe("B2 B1 B0 A1 A0 A3 A4");
    expect(seen([acid, salt, amine], product)!.atoms).toBe("C2 C1 C0 A1 A2 A3 A4");
    // (too little in common, all of them together, and they fade into it: one carbon of seven atoms)
    const [big, sulfate, methanol] = laidApart("c1ccccc1CCCC", "OS(=O)(=O)O", "CO");
    expect(seen([sulfate, methanol], big)).toBeNull();
  });
});

const OPTS = acsWorldOptions([], [], { units: "world" });

describe("their way there", () => {
  const [product, halide, acid] = laidApart("COc1ccc(cc1)-c1ccccc1", "Brc1ccc(OC)cc1", "OB(O)c1ccccc1");
  const a = together([halide, acid]);
  // (the product turned besides, as another slide may have it)
  const into: Model = { ...product, atoms: product.atoms.map((p) => ({ ...p, x: 40 - p.y, y: p.x })) };
  const w = becomingOf(a, into, OPTS, 40);
  const of = atomsShared(a, into)!;
  const places = (u: number) => new Map(a.atoms.map((p) => [p.id, standsAt(w, "a", u)([p.id], p)!.at]));
  const far = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);

  it("begins where they lie and ends at the product, each going as one to its own part, both at once and evenly", () => {
    const [from, to] = [places(0), places(1)];
    of.forEach((i, j) => {
      if (i < 0) return;
      const id = a.atoms[i].id;
      expect(far(from.get(id)!, a.atoms[i])).toBeLessThan(1e-9);
      expect(far(to.get(id)!, into.atoms[j])).toBeLessThan(1e-9);
    });
    const kept = [halide, acid].map((m) => m.atoms.filter((p) => of.includes(a.atoms.indexOf(p))));
    const middle = (u: number, its: typeof kept[number]) => {
      const at = places(u);
      return { x: its.reduce((s, p) => s + at.get(p.id)!.x, 0) / its.length, y: its.reduce((s, p) => s + at.get(p.id)!.y, 0) / its.length };
    };
    for (const u of [0.25, 0.5, 0.75]) {
      const at = places(u);
      for (const its of kept) {
        // (a ring stays a ring on its way: no two of its atoms nearer or farther than they lie in the one or in the other)
        for (const p of its) for (const q of its) {
          const [was, is] = [far(p, q), far(to.get(p.id)!, to.get(q.id)!)];
          const now = far(at.get(p.id)!, at.get(q.id)!);
          expect(now).toBeGreaterThan(Math.min(was, is) - 0.05);
          expect(now).toBeLessThan(Math.max(was, is) + 0.05);
        }
        const [p, q, m] = [middle(0, its), middle(1, its), middle(u, its)];
        expect(far(m, { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u })).toBeLessThan(1e-9);
      }
    }
  });

  it("has every bond the materials and the product share once at every moment; the new one comes, and those that break go", () => {
    for (const t of [0, 0.2, 0.5, 0.8, 1]) {
      const drawn = drawnAt(w, t, t).filter((d) => d.strength > 0 && "line" in d.ink);
      const bonds = new Map<string, number>();
      for (const d of drawn) {
        const key = d.b && "bond" in d.b ? `b${d.b.bond}` : d.a && "bond" in d.a ? `a${d.a.bond}` : "";
        bonds.set(key, (bonds.get(key) ?? 0) + (d.way === "from" || d.way === "to" || d.way === "shrinks" || d.way === "grows" ? 0 : 1));
      }
      const between = into.bonds.flatMap((b, k) => {
        const [i, j] = [b.a, b.b].map((id) => of[into.atoms.findIndex((p) => p.id === id)]);
        return a.each![i] === a.each![j] ? [] : [`b${k}`];
      });
      expect(between).toHaveLength(1);
      expect(bonds.get(between[0]) ?? 0).toBe(t > 0.6 ? 1 : 0);
      const order = (key: string) => into.bonds[Number(key.slice(1))].order;
      expect([...bonds].filter(([key, n]) => key[0] === "b" && key !== between[0] && (n < 1 || n > order(key)))).toEqual([]);
      expect([...bonds.keys()].filter((key) => key[0] === "b" && key !== between[0])).toHaveLength(into.bonds.length - 1);
      expect(drawn.some((d) => d.way === "goes")).toBe(t < 0.4);
    }
  });

  it("one with no part in the product goes from where it lies, unmoved", () => {
    const [ester, chloride, alcohol, water] = laidApart("CCC(=O)OCC", "ClC(=O)CC", "OCC", "[Na+]");
    const way = becomingOf(together([chloride, water, alcohol]), ester, OPTS, 40);
    const p = water.atoms[0];
    const { at, turn } = standsAt(way, "a", 0.7)([p.id], p)!;
    expect([at, Math.abs(turn)]).toEqual([{ x: p.x, y: p.y }, 0]);
  });
});
