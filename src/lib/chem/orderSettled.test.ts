import { describe, expect, it } from "vitest";
import { chargesPaired, dianionNear } from "./orderSettled";

/** A structure as `el` and `el+`, `el-` atoms and `[a, b, order]` bonds, asked. */
const asked = (atoms: string[], bonds: [number, number, number][], stated: number[] = []) => {
  const charges = atoms.map((a) => (a.endsWith("+") ? 1 : a.endsWith("-") ? -1 : 0));
  return chargesPaired(atoms.map((a) => ({ el: a.replace(/[+-]/, "") })), bonds.map(([a, b]) => ({ a, b })), bonds.map((b) => b[2]), charges, atoms.map((_, i) => stated[i] ?? 0));
};
const ring = (from: number, orders: number[]): [number, number, number][] => orders.map((o, k) => [from + k, from + ((k + 1) % orders.length), o]);

describe("the charges an estimate leaves", () => {
  it("an amide's two, C(-O-)=N+, go together; and a vinylogous one's, along its bonds", () => {
    expect(asked(["C", "O-", "N+"], [[0, 1, 1], [0, 2, 2]])).toEqual({ orders: [2, 1], charges: [0, 0, 0], open: [] });
    expect(asked(["O-", "C", "C", "C", "N+"], [[0, 1, 1], [1, 2, 2], [2, 3, 1], [3, 4, 2]])).toEqual({ orders: [2, 1, 2, 1], charges: [0, 0, 0, 0, 0], open: [] });
  });

  it("a nitro group is written as one, where both its bonds to oxygen were read single", () => {
    expect(asked(["C", "N", "O-", "O-"], [[0, 1, 1], [1, 2, 1], [1, 3, 1]])).toEqual({ orders: [1, 2, 1], charges: [0, 1, 0, -1], open: [] });
  });

  it("stay where nothing takes them away - a nitro group's, an azide's, an amine oxide's - and where the file states them", () => {
    for (const [atoms, bonds] of [
      [["C", "N+", "O", "O-"], [[0, 1, 1], [1, 2, 2], [1, 3, 1]]],
      [["C", "N", "N+", "N-"], [[0, 1, 1], [1, 2, 2], [2, 3, 2]]],
      [["C", "C", "C", "N+", "O-"], [[0, 3, 1], [1, 3, 1], [2, 3, 1], [3, 4, 1]]],
    ] as [string[], [number, number, number][]][]) {
      const before = asked(atoms, bonds);
      expect([before.orders, before.charges.map((c) => Math.sign(c)), before.open]).toEqual([bonds.map((b) => b[2]), atoms.map((a) => (a.endsWith("+") ? 1 : a.endsWith("-") ? -1 : 0)), []]);
    }
    expect(asked(["C", "O-", "N+"], [[0, 1, 1], [0, 2, 2]], [0, -1, 1]).charges).toEqual([0, -1, 1]);
  });

  it("of one sign, leave it open where the same hydrogens are another compound's: a hydroquinone's dianion and a quinone, a diiminium and an enediamine", () => {
    expect(asked(["C", "C", "C", "C", "C", "C", "O-", "O-"], [...ring(0, [2, 1, 2, 1, 2, 1]), [0, 6, 1], [3, 7, 1]]).open).not.toEqual([]);
    expect(asked(["N+", "C", "C", "N+"], [[0, 1, 2], [1, 2, 1], [2, 3, 2]]).open).not.toEqual([]);
    // (two carboxylates: no way between them)
    expect(asked(["O-", "C", "O", "C", "O", "O-"], [[0, 1, 1], [1, 2, 2], [1, 3, 1], [3, 4, 2], [3, 5, 1]]).open).toEqual([]);
  });

  it("a viologen's two are its own, each in an aromatic ring", () => {
    const viologen: [number, number, number][] = [...ring(0, [2, 1, 2, 1, 2, 1]), ...ring(6, [2, 1, 2, 1, 2, 1]), [3, 9, 1], [0, 12, 1], [6, 13, 1]];
    const atoms = ["N+", "C", "C", "C", "C", "C", "N+", "C", "C", "C", "C", "C", "C", "C"];
    expect(asked(atoms, viologen)).toMatchObject({ orders: viologen.map((b) => b[2]), open: [] });
  });
});

/** A ring of `n` carbons with an oxygen each, every C-C bond `cc` and every C-O bond `co` long, read as C=O. */
const oxocarbon = (n: number, cc: number, co: number) => {
  const r = cc / (2 * Math.sin(Math.PI / n));
  const at = (k: number, far: number) => ({ x: far * Math.cos((2 * Math.PI * k) / n), y: far * Math.sin((2 * Math.PI * k) / n), z: 0 });
  const all = [...Array(n).keys()];
  return {
    atoms: [...all.map((k) => ({ el: "C", ...at(k, r) })), ...all.map((k) => ({ el: "O", ...at(k, r + co) }))],
    bonds: [...all.map((k) => ({ a: k, b: (k + 1) % n, order: 1 })), ...all.map((k) => ({ a: k, b: k + n, order: 2 }))],
  };
};
describe("two oxygens doubly bonded, or a dianion's", () => {
  const near = (m: { atoms: { el: string; x: number; y: number; z: number }[]; bonds: { a: number; b: number; order: number }[] }) => {
    const { open, doubtful } = dianionNear(m.atoms, m.bonds, m.atoms.map(() => 0));
    return open.length ? "open" : doubtful.length ? doubtful.sort((p, q) => p - q).join(" ") : "";
  };
  it("a ring of nothing but C=O: its lengths as a ketone's; as squarate's, croconate's, rhodizonate's, or between the two", () => {
    for (const n of [4, 5, 6]) expect([near(oxocarbon(n, 1.54, 1.2)), near(oxocarbon(n, 1.53, 1.215)), near(oxocarbon(n, 1.5, 1.23)), near(oxocarbon(n, 1.46, 1.25))], `${n}`).toEqual(["", "", "open", "open"]);
  });

  it("a diketone and a quinone by the bonds between the two", () => {
    const chain = (lengths: number[], orders: number[]) => {
      let x = 0;
      const atoms = ["O", ...lengths.slice(1).map(() => "C"), "O"].map((el, k) => ({ el, x: (x += k ? lengths[k - 1] : 0), y: 0, z: 0 }));
      return near({ atoms, bonds: orders.map((order, k) => ({ a: k, b: k + 1, order })) });
    };
    expect([chain([1.21, 1.54, 1.21], [2, 1, 2]), chain([1.24, 1.53, 1.24], [2, 1, 2]), chain([1.25, 1.44, 1.25], [2, 1, 2]), chain([1.3, 1.4, 1.3], [2, 1, 2])]).toEqual(["", "", "0 1 2 3", "open"]);
    expect([chain([1.22, 1.48, 1.34, 1.48, 1.22], [2, 1, 2, 1, 2]), chain([1.23, 1.48, 1.4, 1.48, 1.23], [2, 1, 2, 1, 2]), chain([1.27, 1.44, 1.37, 1.44, 1.27], [2, 1, 2, 1, 2]), chain([1.3, 1.41, 1.4, 1.41, 1.3], [2, 1, 2, 1, 2])]).toEqual(["", "", "0 1 2 3 4 5", "open"]);
    // (no way between the two, single and double bonds in turn: not asked)
    expect(chain([1.28, 1.45, 1.45, 1.28], [2, 1, 1, 2])).toBe("");
  });
});
