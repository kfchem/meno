// Complexes of metals with pi ligands, each a known answer: one compound one text, two compounds two, however the atoms are numbered. The
// structures are made by hand, each pi ligand by a star on its metal, a carbonyl by its C=O.
import { describe, expect, it } from "vitest";
import { arrangementOpen, groupsAlike, identityText, placesOpen, type IdentityAtom, type IdentityInput } from "./identity";
import type { LayoutBond } from "../layout/perceive";
import { shuffled } from "../layout/testdata/shuffled";
import { measured } from "../../testing/timeouts";

/** How many ways each structure's atoms are numbered. */
const ORDERS = 6;

/** A structure put together atom by atom. */
class Made {
  atoms: IdentityAtom[] = [];
  bonds: LayoutBond[] = [];
  arrangements: { metal: number; pairs: [number, number][] }[] = [];
  atom(el: string, hs = 0): number {
    return this.atoms.push({ el, hs }) - 1;
  }
  bond(a: number, b: number, order = 1): void {
    this.bonds.push({ a, b, order });
  }
  /** An atom bonded to `to`. */
  on(to: number, el: string, hs = 0, order = 1): number {
    const x = this.atom(el, hs);
    this.bond(to, x, order);
    return x;
  }
  carbonyls(m: number, n: number): number[] {
    return Array.from({ length: n }, () => {
      const c = this.on(m, "C");
      this.on(c, "O", 0, 2);
      return c;
    });
  }
  /** The star of a pi system on a metal. */
  star(m: number, pi: readonly number[]): number {
    const s = this.atoms.push({ el: "*", hs: 0, pi: [...pi] }) - 1;
    this.bond(s, m);
    return s;
  }
  /** A ring of CHs, those of `bare` with no H: cyclopentadienyl (5) or benzene (6). */
  ring(size: number, bare: readonly number[] = []): number[] {
    const r = Array.from({ length: size }, (_, k) => this.atom("C", bare.includes(k) ? 0 : 1));
    r.forEach((x, k) => this.bond(x, r[(k + 1) % size], (k % 2 === 0) === (size % 2 === 0) ? 2 : 1));
    return r;
  }
  /** 1,1'-Bis(dimethylphosphino)ferrocene bound to the metal `m`; its two P. */
  diphosphinoferrocene(m: number): [number, number] {
    const fe = this.atom("Fe");
    const [p, q] = [0, 1].map(() => {
      const ring = this.ring(5, [0]);
      this.star(fe, ring);
      return this.phosphine(m, ring[0]);
    });
    return [p, q];
  }
  /** A PMe2 bound to the metal `m`, on the atom `to`. */
  phosphine(m: number, to: number): number {
    const p = this.on(m, "P");
    this.on(p, "C", 3);
    this.on(p, "C", 3);
    this.bond(p, to);
    return p;
  }
  /** 1,5-Cyclooctadiene on `m` by both its C=C; its two stars. */
  cyclooctadiene(m: number): [number, number] {
    const r = Array.from({ length: 8 }, (_, k) => this.atom("C", k % 4 < 2 ? 1 : 2));
    r.forEach((x, k) => this.bond(x, r[(k + 1) % 8], k % 4 === 0 ? 2 : 1));
    return [this.star(m, [r[0], r[1]]), this.star(m, [r[4], r[5]])];
  }
  /**
   * Two CHs joined by three bridges, each a row of atoms: "d" a CH of a C=C, its double bond to the next "d"; "m" the same with a methyl;
   * "2" a CH2; "O"; "N"; "f" a CHF. `sense`: the configurations of the two CHs, the bridges in one order at both. The bridges' atoms.
   */
  cage(bridges: readonly string[], sense?: readonly [1 | -1, 1 | -1]): number[][] {
    const heads = [this.atom("C", 1), this.atom("C", 1)];
    const rows = bridges.map((kinds) => {
      const row = [...kinds].map((k) => (k === "O" || k === "N" ? this.atom(k) : this.atom("C", k === "2" ? 2 : k === "m" ? 0 : 1)));
      row.forEach((x, k) => k && this.bond(row[k - 1], x, k % 2 && kinds[k] !== "2" ? 2 : 1));
      row.forEach((x, k) => kinds[k] === "m" && this.on(x, "C", 3));
      row.forEach((x, k) => kinds[k] === "f" && this.on(x, "F"));
      this.bond(heads[0], row[0]);
      this.bond(heads[1], row[row.length - 1]);
      return row;
    });
    if (sense) {
      this.atoms[heads[0]].tetra = { neighbours: [...rows.map((r) => r[0]), -1], volume: sense[0] };
      this.atoms[heads[1]].tetra = { neighbours: [...rows.map((r) => r[r.length - 1]), -1], volume: sense[1] };
    }
    return rows;
  }
  across(metal: number, ...pairs: [number, number][]): void {
    this.arrangements.push({ metal, pairs });
  }
  get input(): IdentityInput {
    return { atoms: this.atoms, bonds: this.bonds, ...(this.arrangements.length ? { arrangements: this.arrangements } : {}) };
  }
}

/** The structure `make` puts together. */
const structure = (make: (k: Made) => void): IdentityInput => {
  const k = new Made();
  make(k);
  return k.input;
};

/** Each structure by the compound it is: one text for one compound, whatever the order of its atoms, and no text for two. */
const known = (all: readonly (readonly [compound: string, make: (k: Made) => void])[]): void => {
  const texts = new Map<string, Set<string>>();
  for (const [compound, make] of all) {
    const g = structure(make);
    const own = texts.get(compound) ?? new Set();
    for (let k = 0; k < ORDERS; k++) own.add(identityText(k ? (shuffled(g, k * 7919) as IdentityInput) : g));
    texts.set(compound, own);
  }
  for (const [compound, own] of texts) expect(own.size, compound).toBe(1);
  expect(new Set([...texts.values()].flatMap((own) => [...own])).size).toBe(texts.size);
};

describe("a ligand whose two ends stand next to each other on a metal, joined through a metal's pi ligand", () => {
  it("a bis(phosphino)ferrocene's two P are never across: two on one palladium are one compound, said how they lie or not", () => {
    known(
      [0, 1, 2].map((way) => [
        "Pd(L)2",
        (k: Made) => {
          const pd = k.atom("Pd");
          const [[a, b], [p, q]] = [k.diphosphinoferrocene(pd), k.diphosphinoferrocene(pd)];
          if (way) k.across(pd, ...((way === 1 ? [[a, p], [b, q]] : [[a, q], [b, p]]) as [number, number][]));
        },
      ]),
    );
  }, measured(20_000));

  it("cyclooctadiene's two C=C are never across: its platinum dichloride is not open, and is one compound said how it lies or not", () => {
    const complex = (way: 0 | 1 | 2) => (k: Made) => {
      const pt = k.atom("Pt");
      const [a, b] = k.cyclooctadiene(pt);
      const [x, y] = [k.on(pt, "Cl"), k.on(pt, "Cl")];
      if (way) k.across(pt, ...((way === 1 ? [[a, x], [b, y]] : [[a, y], [b, x]]) as [number, number][]));
    };
    expect(arrangementOpen(structure(complex(0)), 0)).toBe(false);
    known(([0, 1, 2] as const).map((way) => ["PtCl2(cod)", complex(way)]));
  });

  it("two phosphines each on a ferrocene of its own may be across: cis, trans, and not said are three", () => {
    known(
      (["not said", "cis", "trans"] as const).map((said) => [
        said,
        (k: Made) => {
          const pd = k.atom("Pd");
          const [p, q] = [0, 1].map(() => {
            const fe = k.atom("Fe");
            const ring = k.ring(5, [0]);
            k.star(fe, ring);
            k.star(fe, k.ring(5));
            return k.phosphine(pd, ring[0]);
          });
          const [x, y] = [k.on(pd, "Cl"), k.on(pd, "Cl")];
          if (said !== "not said") k.across(pd, ...((said === "cis" ? [[p, x], [q, y]] : [[p, q], [x, y]]) as [number, number][]));
        },
      ]),
    );
  }, measured(10_000));

  it("and so may the two P of a ligand long enough, a ferrocene with a CH2 before each P", () => {
    known(
      (["cis", "trans"] as const).map((said) => [
        said,
        (k: Made) => {
          const [pd, fe] = [k.atom("Pd"), k.atom("Fe")];
          const [p, q] = [0, 1].map(() => {
            const ring = k.ring(5, [0]);
            k.star(fe, ring);
            return k.phosphine(pd, k.on(ring[0], "C", 2));
          });
          const [x, y] = [k.on(pd, "Cl"), k.on(pd, "Cl")];
          k.across(pd, ...((said === "cis" ? [[p, x], [q, y]] : [[p, q], [x, y]]) as [number, number][]));
        },
      ]),
    );
  }, measured(10_000));
});

describe("a cage held by a metal", () => {
  /** The senses a cage's two CHs are given: none, and the two ways round it may stand. */
  const SENSES = [undefined, [1, -1], [-1, 1]] as const;

  it.each<[string, readonly string[], (k: Made, rows: number[][]) => void]>([
    ["norbornadiene on PdCl2", ["dd", "dd", "2"], (k, [p, q]) => { const m = k.atom("Pd"); k.star(m, p); k.star(m, q); k.on(m, "Cl"); k.on(m, "Cl"); }],
    ["norbornadiene on Mo(CO)4", ["dd", "dd", "2"], (k, [p, q]) => { const m = k.atom("Mo"); k.star(m, p); k.star(m, q); k.carbonyls(m, 4); }],
    ["norbornadiene on Fe(CO)3", ["dd", "dd", "2"], (k, [p, q]) => { const m = k.atom("Fe"); k.star(m, p); k.star(m, q); k.carbonyls(m, 3); }],
    ["7-oxanorbornadiene on PdCl2", ["dd", "dd", "O"], (k, [p, q]) => { const m = k.atom("Pd"); k.star(m, p); k.star(m, q); k.on(m, "Cl"); k.on(m, "Cl"); }],
    ["barrelene on Cr(CO)3 by its three C=C", ["dd", "dd", "dd"], (k, rows) => { const m = k.atom("Cr"); rows.forEach((r) => k.star(m, r)); k.carbonyls(m, 3); }],
    ["norbornadiene with a metal on each C=C", ["dd", "dd", "2"], (k, rows) => rows.slice(0, 2).forEach((r) => { const m = k.atom("Fe"); k.star(m, r); k.carbonyls(m, 4); })],
  ])("%s has no sense: one compound, a sense given at its CHs or not", (_name, bridges, metals) => {
    known(SENSES.map((sense) => ["one", (k: Made) => metals(k, k.cage(bridges, sense))]));
  }, measured(10_000));

  it("norbornadiene on PdClBr, a C=C across from the Cl and one from the Br: one compound, a sense given at its CHs or not", () => {
    known(
      SENSES.flatMap((sense) =>
        [0, 1].map((turned) => [
          "one",
          (k: Made) => {
            const [p, q] = k.cage(["dd", "dd", "2"], sense);
            const pd = k.atom("Pd");
            const [a, b] = [k.star(pd, p), k.star(pd, q)];
            const [cl, br] = [k.on(pd, "Cl"), k.on(pd, "Br")];
            k.across(pd, ...((turned ? [[a, br], [b, cl]] : [[a, cl], [b, br]]) as [number, number][]));
          },
        ]),
      ),
    );
  }, measured(10_000));

  it("two N of a bicyclo[2.2.2]octane on one zinc: with a Cl and a Br on it, two hands, and a third compound where the cage's is not said; with two Cl, one, said or not", () => {
    const complex = (sense: readonly [1 | -1, 1 | -1] | undefined, second: string, volume?: 1 | -1) => (k: Made) => {
      const [p, q] = k.cage(["N2", "N2", "22"], sense);
      const zn = k.atom("Zn");
      for (const n of [p[0], q[0]]) k.bond(n, zn);
      const [x, y] = [k.on(zn, "Cl"), k.on(zn, second)];
      if (volume) k.atoms[zn].tetra = { neighbours: [p[0], q[0], x, y], volume };
    };
    known([
      ["one hand", complex([1, -1], "Br", 1)],
      ["one hand", complex([-1, 1], "Br", -1)],
      ["the other", complex([1, -1], "Br", -1)],
      ["the other", complex([-1, 1], "Br", 1)],
      ["not said which", complex(undefined, "Br", 1)],
      ["not said which", complex(undefined, "Br", -1)],
      ...SENSES.map((sense) => ["two Cl", complex(sense, "Cl")] as const),
    ]);
  }, measured(10_000));

  it("bicyclo[1.1.1]pentane of three CHF beside zinc chloride: two F one way round and one the other are one compound, the third said or not, and all one way another", () => {
    const beside = (...volumes: (1 | -1 | undefined)[]) => (k: Made) => {
      const rows = k.cage(["f", "f", "f"]);
      rows.forEach(([c], j) => {
        const f = k.bonds.find((b) => b.a === c && k.atoms[b.b].el === "F")!.b;
        if (volumes[j]) k.atoms[c].tetra = { neighbours: [0, 1, f, -1], volume: volumes[j] };
      });
      const zn = k.atom("Zn");
      for (let j = 0; j < 2; j++) k.on(zn, "Cl");
    };
    known([
      ["two and one", beside(-1, 1, undefined)],
      ["two and one", beside(-1, 1, 1)],
      ["two and one", beside(-1, 1, -1)],
      ["all one way", beside(1, 1, 1)],
      ["all one way", beside(-1, -1, -1)],
    ]);
  }, measured(10_000));

  it("bicyclo[4.4.1]undecatetraene with a CpCo on each diene: its two CHs both out, or one of them in, are two compounds", () => {
    known(
      ([["both out", [1, -1]], ["both out", [-1, 1]], ["one in", [1, 1]], ["one in", [-1, -1]]] as const).map(([compound, sense]) => [
        compound,
        (k: Made) => {
          for (const diene of k.cage(["dddd", "dddd", "2"], sense).slice(0, 2)) {
            const co = k.atom("Co");
            k.star(co, diene);
            k.star(co, k.ring(5));
          }
        },
      ]),
    );
  }, measured(10_000));

  it("a bicyclo[2.2.2]octadiene with a methyl on each C=C, both next to one CH: on a metal with a Cl across from one C=C and a Br across from the other, two compounds, and a third where it is not said which; with two Cl, one, said or not", () => {
    const complex = (sense: readonly [1 | -1, 1 | -1] | undefined, halogens: readonly [string, string]) => (k: Made) => {
      const [p, q] = k.cage(["md", "md", "22"], sense);
      const pd = k.atom("Pd");
      const [a, b] = [k.star(pd, p), k.star(pd, q)];
      const [x, y] = halogens.map((el) => k.on(pd, el));
      k.across(pd, [a, x], [b, y]);
    };
    known([
      ["one hand", complex([1, -1], ["Cl", "Br"])],
      ["the other", complex([-1, 1], ["Cl", "Br"])],
      ["the other", complex([1, -1], ["Br", "Cl"])],
      ["no hand", complex([1, -1], ["Cl", "Cl"])],
      ["no hand", complex([-1, 1], ["Cl", "Cl"])],
      ["no hand", complex(undefined, ["Cl", "Cl"])],
      ["not said which", complex(undefined, ["Cl", "Br"])],
    ]);
  }, measured(10_000));

  it("the octadiene with its two methyls next to the two CHs, one each, on PtCl2: two hands, and a third where it is not said which", () => {
    const complex = (sense?: readonly [1 | -1, 1 | -1]) => (k: Made) => {
      const [p, q] = k.cage(["md", "dm", "22"], sense);
      const pt = k.atom("Pt");
      for (const pi of [p, q]) k.star(pt, pi);
      for (let j = 0; j < 2; j++) k.on(pt, "Cl");
    };
    known([
      ["one hand", complex([1, -1])],
      ["the other", complex([-1, 1])],
      ["not said which", complex()],
    ]);
  }, measured(10_000));

  it("the octadiene with both methyls next to one CH, on two cobalts bonded to each other, one by each C=C, each with a CH2CH(OH)CH3: of opposite hand, two compounds, and a third where it is not said which; of one hand, one, said or not", () => {
    const complex = (sense: readonly [1 | -1, 1 | -1] | undefined, hands: readonly [1 | -1, 1 | -1]) => (k: Made) => {
      const metals = k.cage(["md", "md", "22"], sense).slice(0, 2).map((pi, j) => {
        const co = k.atom("Co");
        k.star(co, pi);
        k.carbonyls(co, 2);
        const [ch2, ch] = [k.on(co, "C", 2), k.atom("C", 1)];
        k.bond(ch2, ch);
        k.atoms[ch].tetra = { neighbours: [ch2, k.on(ch, "O", 1), k.on(ch, "C", 3), -1], volume: hands[j] };
        return co;
      });
      k.bond(metals[0], metals[1]);
    };
    known([
      ["one way round", complex([1, -1], [1, -1])],
      ["the other", complex([-1, 1], [1, -1])],
      ["the other", complex([1, -1], [-1, 1])],
      ["one hand", complex([1, -1], [1, 1])],
      ["one hand", complex([-1, 1], [1, 1])],
      ["one hand", complex(undefined, [1, 1])],
      ["not said which", complex(undefined, [1, -1])],
    ]);
  }, measured(10_000));
});

describe("two groups alike, asked of a structure with pi ligands: as its identity has it", () => {
  /** A CH(OH), atom 0, between two ferrocenes, each with a CH(OH)CH3 on its other ring, of the senses given; the two ring carbons on it. */
  const carbinol = (first: 1 | -1, second: 1 | -1): { g: IdentityInput; near: number[] } => {
    const k = new Made();
    const ch = k.atom("C", 1);
    k.on(ch, "O", 1);
    const near = ([first, second] as const).map((volume) => {
      const fe = k.atom("Fe");
      const [here, there] = [k.ring(5, [0]), k.ring(5, [0])];
      k.star(fe, here);
      k.star(fe, there);
      const c = k.on(there[0], "C", 1);
      k.atoms[c].tetra = { neighbours: [there[0], k.on(c, "O", 1), k.on(c, "C", 3), -1], volume };
      k.bond(ch, here[0]);
      return here[0];
    });
    return { g: k.input, near };
  };

  it("two ferrocenyls of opposite hand on their other rings are not alike at the CH between them, which is open; two of one hand are, and it is no place", () => {
    const [unlike, same] = [carbinol(1, -1), carbinol(1, 1)];
    expect(groupsAlike(unlike.g).pairs(0)).toEqual([]);
    expect(placesOpen(unlike.g).centre(0)).toBe("open");
    expect(groupsAlike(same.g).pairs(0)).toEqual([same.near]);
    expect(placesOpen(same.g).centre(0)).toBe(null);
  });

  it("two Fe(CO)2Cp on one CH are alike, and it is no place", () => {
    const k = new Made();
    const ch = k.atom("C", 1);
    k.on(ch, "C", 3);
    const irons = [0, 1].map(() => {
      const fe = k.on(ch, "Fe");
      k.star(fe, k.ring(5));
      k.carbonyls(fe, 2);
      return fe;
    });
    expect(groupsAlike(k.input).pairs(0)).toEqual([irons]);
    expect(placesOpen(k.input).centre(0)).toBe(null);
  });

  /** CHCH3, its CH atom 0, between two PtCl(NH3)2, the two NH3 of each across from each other or not, the CH given a sense or not. */
  const platinums = (across: readonly [boolean, boolean], volume?: 1 | -1) => (k: Made) => {
    const ch = k.atom("C", 1);
    const me = k.on(ch, "C", 3);
    const near = across.map((apart) => {
      const pt = k.on(ch, "Pt");
      const cl = k.on(pt, "Cl");
      const [p, q] = [k.on(pt, "N", 3), k.on(pt, "N", 3)];
      k.across(pt, ...((apart ? [[p, q], [ch, cl]] : [[ch, p], [cl, q]]) as [number, number][]));
      return pt;
    });
    if (volume) k.atoms[ch].tetra = { neighbours: [me, ...near, -1], volume };
  };

  it("two PtCl(NH3)2 on one CH, the two NH3 next to each other on one and across on the other, are not alike, and the CH has two hands; both across, they are alike, and it has none", () => {
    expect(groupsAlike(structure(platinums([false, true]))).pairs(0)).toEqual([]);
    expect(groupsAlike(structure(platinums([true, true]))).pairs(0)).toHaveLength(1);
    known([
      ["one hand", platinums([false, true], 1)],
      ["the other", platinums([false, true], -1)],
      ["both across", platinums([true, true], 1)],
      ["both across", platinums([true, true], -1)],
      ["both across", platinums([true, true])],
    ]);
  });
});

// (the two questions together: a metal's pi ligand is gone through, and what lies across from what is read at a chelate and at a main-group atom)
describe("a pi ligand beside an arrangement", () => {
  /** An SF4Cl on `to`, the Cl across from it, next to it, or not said. */
  const sf4cl = (k: Made, to: number, said: "cis" | "trans" | "not said") => {
    const s = k.on(to, "S");
    const cl = k.on(s, "Cl");
    const f = Array.from({ length: 4 }, () => k.on(s, "F"));
    if (said === "trans") k.across(s, [to, cl], [f[0], f[1]], [f[2], f[3]]);
    if (said === "cis") k.across(s, [to, f[0]], [cl, f[1]], [f[2], f[3]]);
  };
  /** A ferrocenyl on `to`, an SF4Cl on its other ring. */
  const ferrocenyl = (k: Made, to: number, said: "cis" | "trans" | "not said") => {
    const fe = k.atom("Fe");
    const [near, far] = [k.ring(5, [0]), k.ring(5, [0])];
    k.star(fe, near);
    k.star(fe, far);
    k.bond(to, near[0]);
    sf4cl(k, far[0], said);
    return near[0];
  };
  const two = (said: readonly ["cis" | "trans" | "not said", "cis" | "trans" | "not said"], volume?: 1 | -1) => (k: Made) => {
    const ch = k.atom("C", 1);
    const me = k.on(ch, "C", 3);
    const groups = said.map((x) => ferrocenyl(k, ch, x));
    if (volume) k.atoms[ch].tetra = { neighbours: [me, ...groups, -1], volume };
  };

  it("two ferrocenyls on one CH, the SF4Cl on their far rings cis on one and trans on the other: the CH has two hands; both the same, none", () => {
    expect(groupsAlike(structure(two(["cis", "trans"]))).pairs(0)).toEqual([]);
    expect(groupsAlike(structure(two(["cis", "cis"]))).pairs(0)).toHaveLength(1);
    known([
      ["one hand", two(["cis", "trans"], 1)],
      ["the other", two(["cis", "trans"], -1)],
      ["both cis", two(["cis", "cis"], 1)],
      ["both cis", two(["cis", "cis"], -1)],
      ["both cis", two(["cis", "cis"])],
    ]);
  }, measured(20_000));

  it("tris(ferrocenoylacetonato)cobalt is two compounds, fac and mer, whichever oxygen of each ligand is drawn with the double bond", () => {
    const complex = (said: "fac" | "mer" | "not said", ways: number) => (k: Made) => {
      const co = k.atom("Co");
      const ends = [0, 1, 2].map((i) => {
        const other = !!(ways & (1 << i));
        const o = k.on(co, "O");
        const c = k.on(o, "C", 0, other ? 2 : 1);
        const ch = k.on(c, "C", 1, other ? 1 : 2);
        const d = k.on(ch, "C", 0, other ? 2 : 1);
        k.on(d, "C", 3);
        const p = k.on(d, "O", 0, other ? 1 : 2);
        k.bond(p, co);
        const fe = k.atom("Fe");
        const near = k.ring(5, [0]);
        k.star(fe, near);
        k.star(fe, k.ring(5));
        k.bond(c, near[0]);
        return [o, p] as const;
      });
      const [[a, b], [p, q], [x, y]] = ends;
      if (said === "fac") k.across(co, [a, q], [p, y], [x, b]);
      if (said === "mer") k.across(co, [a, p], [b, y], [q, x]);
    };
    known((["fac", "mer", "not said"] as const).flatMap((said) => [0, 1, 3, 7].map((ways) => [said, complex(said, ways)] as const)));
  }, measured(60_000));

  it("a cage with an SF4 in two of its bridges is told apart by what lies across from what in them, and is one compound with its two bridgeheads turned over together", () => {
    const cage = (said: readonly boolean[], sense: readonly [1 | -1, 1 | -1]) => (k: Made) => {
      const rows = k.cage(["222", "222", "222"], sense);
      said.forEach((across, i) => {
        const [c, s, d] = rows[i];
        k.atoms[s] = { el: "S", hs: 0 };
        const f = Array.from({ length: 4 }, () => k.on(s, "F"));
        k.across(s, ...((across ? [[c, d], [f[0], f[1]], [f[2], f[3]]] : [[c, f[0]], [d, f[1]], [f[2], f[3]]]) as [number, number][]));
      });
    };
    known(
      ([[true, true], [false, false], [true, false]] as const).flatMap((said) => ([[1, -1], [-1, 1]] as const).map((sense) => [said.join(), cage(said, sense)] as const)),
    );
  }, measured(20_000));
});
