import { describe, expect, it } from "vitest";
import { computeMoveSnap } from "./moveSnap";
import { dropOutcome } from "./dropOutcome";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Model } from "../store/types";

const L = NOMINAL_BOND_LENGTH;
const H = Math.sqrt(3) / 2; // 0.8660254
const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 as const, stereo: "none" as const });
const none = { x: 0, y: 0 };
const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);

/** A three-membered ring: 1 and 2 bonded, 3 (the atom dragged, element `el`) bonded to both, held at `at`. */
const threeRing = (at: { x: number; y: number }, el = "C"): Model => ({
  atoms: [atom(1, 0, 0), atom(2, L, 0), atom(3, at.x, at.y, el)],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 1)],
});

/** Where the preview springs to: about the snap's centre, one bond length away, toward the snap. */
const previewTarget = (model: Model, id: number, pointer: { x: number; y: number }) => {
  const snap = computeMoveSnap(model, id, pointer);
  const C = snap.center!;
  const a = Math.atan2(snap.py - C.y, snap.px - C.x);
  return { x: C.x + L * Math.cos(a), y: C.y + L * Math.sin(a) };
};

describe("an atom of a ring dragged alone", () => {
  it("comes back to the equilateral place in a three-membered ring, on either side", () => {
    for (const el of ["C", "O", "N"]) {
      const model = threeRing({ x: 0.5 * L, y: 1.1 * L }, el);
      const up = computeMoveSnap(model, 3, { x: 0.5 * L, y: 0.8 * L });
      expect(up.px).toBeCloseTo(0.5 * L, 6);
      expect(up.py).toBeCloseTo(H * L, 6);
      expect(dist({ x: up.px, y: up.py }, { x: 0, y: 0 })).toBeCloseTo(L, 6);
      expect(dist({ x: up.px, y: up.py }, { x: L, y: 0 })).toBeCloseTo(L, 6);
      const down = computeMoveSnap(model, 3, { x: 0.5 * L, y: -0.9 * L });
      expect(down.px).toBeCloseTo(0.5 * L, 6);
      expect(down.py).toBeCloseTo(-H * L, 6);
    }
  });

  it("is dropped where the preview springs to", () => {
    const model = threeRing({ x: 0.5 * L, y: 1.1 * L });
    for (const p of [
      { x: 0.5 * L, y: 0.8 * L },
      { x: 0.45 * L, y: 0.9 * L },
      { x: 0.5 * L, y: -0.9 * L },
    ]) {
      const out = dropOutcome(model, 3, p, none, false);
      expect("move" in out).toBe(true);
      if (!("move" in out)) continue;
      const t = previewTarget(model, 3, p);
      expect(t.x).toBeCloseTo(out.move.x, 6);
      expect(t.y).toBeCloseTo(out.move.y, 6);
    }
  });

  it("comes back to the square's corner in a four-membered ring", () => {
    const model: Model = {
      atoms: [atom(1, 0, 0), atom(2, L, L), atom(3, 0, L), atom(4, 1.2 * L, -0.2 * L)],
      bonds: [bond(11, 1, 3), bond(12, 3, 2), bond(13, 2, 4), bond(14, 4, 1)],
    };
    const p = { x: 1.02 * L, y: 0.03 * L };
    const snap = computeMoveSnap(model, 4, p);
    expect(snap.px).toBeCloseTo(L, 9);
    expect(snap.py).toBeCloseTo(0, 9);
    const out = dropOutcome(model, 4, p, none, false);
    expect(out).toEqual({ move: { x: snap.px, y: snap.py } });
    const t = previewTarget(model, 4, p);
    expect(t.x).toBeCloseTo(L, 9);
    expect(t.y).toBeCloseTo(0, 9);
  });

  it("comes back equilateral in the three-membered ring of a spiro compound", () => {
    // spiro[2.5]octane: the spiro carbon 1 at the origin, its six-membered ring to the left, its three-membered ring (1, 2, 3) to the right
    const c = Math.cos(Math.PI / 6);
    const s = Math.sin(Math.PI / 6);
    // (a regular hexagon of side L centred at (-L, 0): its corner at the origin is the spiro carbon)
    const hexAt = [0, 1, 2, 3, 4, 5].map((k) => ({ x: -L + L * Math.cos((k * Math.PI) / 3), y: L * Math.sin((k * Math.PI) / 3) }));
    const model: Model = {
      atoms: [
        atom(1, 0, 0),
        atom(2, 1.1 * c * L, 0.7 * L),
        atom(3, c * L, -s * L),
        ...hexAt.slice(1).map((p, k) => atom(4 + k, p.x, p.y)),
      ],
      bonds: [
        bond(11, 1, 2),
        bond(12, 2, 3),
        bond(13, 3, 1),
        bond(14, 1, 4),
        bond(15, 4, 5),
        bond(16, 5, 6),
        bond(17, 6, 7),
        bond(18, 7, 8),
        bond(19, 8, 1),
      ],
    };
    const snap = computeMoveSnap(model, 2, { x: 0.85 * L, y: 0.45 * L });
    expect(snap.px).toBeCloseTo(c * L, 6);
    expect(snap.py).toBeCloseTo(s * L, 6);
    expect(dist({ x: snap.px, y: snap.py }, { x: 0, y: 0 })).toBeCloseTo(L, 6);
    expect(dist({ x: snap.px, y: snap.py }, { x: c * L, y: -s * L })).toBeCloseTo(L, 6);
  });

  it("still lands a six-membered ring's corner at 120 degrees", () => {
    // a regular hexagon of side L, corner 1 at (0, L) dragged; its neighbours at (-c L, L/2) and (c L, L/2)
    const c = Math.cos(Math.PI / 6);
    const ring = [0, 1, 2, 3, 4, 5].map((k) => {
      const a = Math.PI / 2 + (k * Math.PI) / 3;
      return { x: L * Math.cos(a), y: L * Math.sin(a) };
    });
    const model: Model = {
      atoms: ring.map((p, k) => atom(k + 1, p.x, p.y)),
      bonds: ring.map((_, k) => bond(11 + k, k + 1, ((k + 1) % 6) + 1)),
    };
    expect(ring[1].x).toBeCloseTo(-c * L, 9);
    for (const dx of [-0.2, -0.1, 0, 0.1, 0.2]) {
      for (const dy of [-0.15, 0, 0.15, 0.25]) {
        const p = { x: dx * L, y: (1 + dy) * L };
        const snap = computeMoveSnap(model, 1, p);
        expect(snap.px).toBeCloseTo(0, 6);
        expect(snap.py).toBeCloseTo(L, 6);
        // (about the centre of the circle on which the neighbours subtend 120 degrees, one bond length away)
        const t = previewTarget(model, 1, p);
        expect(t.x).toBeCloseTo(0, 6);
        expect(t.y).toBeCloseTo(L, 6);
      }
    }
  });
});

/** Pointers 0.1, 0.2 and 0.3 bond lengths from `at`, in eight directions. */
const around = (at: { x: number; y: number }) => {
  const out: { x: number; y: number }[] = [];
  for (const d of [0.1, 0.2, 0.3]) {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      out.push({ x: at.x + d * L * Math.cos(a), y: at.y + d * L * Math.sin(a) });
    }
  }
  return out;
};

const S = 0.5; // sin 30
const C = H; // cos 30

/** A model from atoms [id, x, y, element?] and bonds [a, b], all single. */
const mol = (atoms: [number, number, number, string?][], bonds: [number, number, (1 | 2)?][]): Model => ({
  atoms: atoms.map(([id, x, y, el]) => atom(id, x, y, el ?? "C")),
  bonds: bonds.map(([a, b, order], k) => ({ ...bond(100 + k, a, b), order: order ?? 1 })),
});

/** Every pointer around the atom's regular place gives that place, to 1e-6. */
const landsRegular = (model: Model, id: number) => {
  const at = model.atoms.find((a) => a.id === id)!;
  for (const p of around(at)) {
    const snap = computeMoveSnap(model, id, p);
    expect(Math.abs(snap.px - at.x)).toBeLessThan(1e-6 * L);
    expect(Math.abs(snap.py - at.y)).toBeLessThan(1e-6 * L);
  }
};

// cyclopropane, its third carbon (3) above the bond 1-2
const cyclopropane = (el1 = "C", el3 = "C") =>
  mol([[1, 0, 0, el1], [2, L, 0], [3, S * L, C * L, el3]], [[1, 2], [2, 3], [3, 1]]);

// spiro[2.5]octane: the spiro carbon 1 at the origin, its three-membered ring (1, 2, 3) to the right, its six-membered ring to the left
const spiro25 = () => {
  const hex = [1, 2, 3, 4, 5].map((k) => ({ x: -L + L * Math.cos((k * Math.PI) / 3), y: L * Math.sin((k * Math.PI) / 3) }));
  return mol(
    [[1, 0, 0], [2, C * L, S * L], [3, C * L, -S * L], ...hex.map((p, k): [number, number, number] => [4 + k, p.x, p.y])],
    [[1, 2], [2, 3], [3, 1], [1, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 1]]
  );
};

// spiro[3.3]heptane: the spiro carbon 1 at the origin, one square to the right, one to the left, each turned 45 degrees
const spiro33 = () => {
  const r = Math.SQRT1_2 * L;
  return mol(
    [[1, 0, 0], [2, r, r], [3, 2 * r, 0], [4, r, -r], [5, -r, r], [6, -2 * r, 0], [7, -r, -r]],
    [[1, 2], [2, 3], [3, 4], [4, 1], [1, 5], [5, 6], [6, 7], [7, 1]]
  );
};

describe("an atom of a three- or four-membered ring let go near its regular place", () => {
  it("lands on it in cyclopropane, whichever atom", () => {
    for (const id of [1, 2, 3]) landsRegular(cyclopropane(), id);
  });

  it("lands on it in cyclobutane, whichever atom", () => {
    const model = mol([[1, 0, 0], [2, L, 0], [3, L, L], [4, 0, L]], [[1, 2], [2, 3], [3, 4], [4, 1]]);
    for (const id of [1, 2, 3, 4]) landsRegular(model, id);
  });

  it("lands on it in oxirane, a carbon and the oxygen", () => {
    const model = cyclopropane("C", "O");
    landsRegular(model, 1);
    landsRegular(model, 3);
  });

  it("lands on it in aziridine, a carbon", () => {
    const model = cyclopropane("C", "N");
    landsRegular(model, 1);
  });

  it("lands on it in methylcyclopropane, the substituted ring carbon and an unsubstituted one", () => {
    const base = cyclopropane();
    const model: Model = { atoms: [...base.atoms, atom(4, S * L, (C + 1) * L)], bonds: [...base.bonds, bond(14, 3, 4)] };
    landsRegular(model, 3);
    landsRegular(model, 1);
  });

  it("lands on it in the three-membered ring of spiro[2.5]octane", () => {
    landsRegular(spiro25(), 2);
    landsRegular(spiro25(), 3);
  });

  it("brings the spiro carbon back to where all its rings are regular", () => {
    landsRegular(spiro25(), 1);
    landsRegular(spiro33(), 1);
  });
});

/**
 * Every pointer around atom `id` (at (0, y0)) gives (0, y), where y is `near`, or `beyond` for the pointers
 * whose indices in `around` order are in `toBeyond` (0.1, 0.2, 0.3 bond lengths, each at 0, 45, ..., 315 degrees).
 */
const landsOnAxis = (model: Model, id: number, y0: number, near: number, beyond: number, toBeyond: number[]) =>
  around({ x: 0, y: y0 }).forEach((p, n) => {
    const snap = computeMoveSnap(model, id, p);
    expect(snap.px).toBeCloseTo(0, 6);
    expect(snap.py).toBeCloseTo(toBeyond.includes(n) ? beyond : near, 6);
  });

describe("an atom of no three- or four-membered ring let go near its place", () => {
  it("lands a chain's middle atom at 120 degrees, or pulled 0.3 bond lengths out one bond beyond its neighbours' midpoint", () => {
    const model = mol([[1, 0, 0], [2, -C * L, -S * L], [3, C * L, -S * L]], [[1, 2], [1, 3]]);
    landsOnAxis(model, 1, 0, 0, -S * L + L, [16 + 2]);
  });

  it("lands a six-membered ring's corner at 120 degrees, or pulled 0.3 bond lengths out one bond beyond its neighbours' midpoint", () => {
    const ring = [0, 1, 2, 3, 4, 5].map((k): [number, number, number] => [k + 1, L * Math.cos(Math.PI / 2 + (k * Math.PI) / 3), L * Math.sin(Math.PI / 2 + (k * Math.PI) / 3)]);
    landsOnAxis(mol(ring, [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1]]), 1, L, L, S * L + L, [16 + 2]);
  });

  it("lands a seven-membered ring's atom where its neighbours meet at 120 degrees", () => {
    const R = L / (2 * Math.sin(Math.PI / 7));
    const ring = [0, 1, 2, 3, 4, 5, 6].map((k): [number, number, number] => [k + 1, R * Math.cos(Math.PI / 2 + (k * 2 * Math.PI) / 7), R * Math.sin(Math.PI / 2 + (k * 2 * Math.PI) / 7)]);
    const model = mol(ring, [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 1]]);
    // (the neighbours' midpoint, and their distance apart)
    const midY = R * Math.cos((2 * Math.PI) / 7);
    const c = 2 * R * Math.sin((2 * Math.PI) / 7);
    landsOnAxis(model, 1, R, midY - c / (2 * Math.sqrt(3)) + c / Math.sqrt(3), midY + L, []);
  });
});

const R5 = L / (2 * Math.sin(Math.PI / 5)); // a regular pentagon's circumradius
const A5 = L / (2 * Math.tan(Math.PI / 5)); // and its apothem
/** A regular pentagon of side L about (cx, cy), its first corner at `from` radians, numbered from `id`. */
const pentagon = (id: number, cx: number, cy: number, from: number): [number, number, number][] =>
  [0, 1, 2, 3, 4].map((k) => [id + k, cx + R5 * Math.cos(from + (k * 2 * Math.PI) / 5), cy + R5 * Math.sin(from + (k * 2 * Math.PI) / 5)]);
const fiveBonds = (id: number): [number, number][] => [0, 1, 2, 3, 4].map((k) => [id + k, id + ((k + 1) % 5)]);
const withEl = (atoms: [number, number, number][], id: number, el: string): [number, number, number, string?][] =>
  atoms.map((a) => (a[0] === id ? [a[0], a[1], a[2], el] : a));

describe("an atom of a five-membered ring let go near its regular place", () => {
  it("lands on it in cyclopentane, whichever atom", () => {
    const model = mol(pentagon(1, 0, 0, Math.PI / 2), fiveBonds(1));
    for (const id of [1, 2, 3, 4, 5]) landsRegular(model, id);
  });

  it("lands on it in cyclopentadiene", () => {
    const model = mol(pentagon(1, 0, 0, Math.PI / 2), [[1, 2], [2, 3, 2], [3, 4], [4, 5, 2], [5, 1]]);
    for (const id of [1, 2, 3]) landsRegular(model, id);
  });

  it("lands on it in furan, a carbon and the oxygen", () => {
    const model = mol(withEl(pentagon(1, 0, 0, Math.PI / 2), 1, "O"), [[1, 2], [2, 3, 2], [3, 4], [4, 5, 2], [5, 1]]);
    landsRegular(model, 1);
    landsRegular(model, 2);
    landsRegular(model, 3);
  });

  it("lands on it in pyrrole, the nitrogen", () => {
    landsRegular(mol(withEl(pentagon(1, 0, 0, Math.PI / 2), 1, "N"), [[1, 2], [2, 3, 2], [3, 4], [4, 5, 2], [5, 1]]), 1);
  });

  it("lands on it in methylcyclopentane, the substituted carbon", () => {
    const model = mol([...pentagon(1, 0, 0, Math.PI / 2), [6, 0, R5 + L]], [...fiveBonds(1), [1, 6]]);
    landsRegular(model, 1);
  });

  it("lands on it in indane, the five-membered ring's CH2 atoms and a fusion atom", () => {
    // the fusion atoms 1 (0, L/2) and 2 (0, -L/2); the five-membered ring to the right (1, 2, 3, 4, 5), the benzene ring to the left
    const five = pentagon(1, A5, 0, (4 * Math.PI) / 5).map((a, k): [number, number, number] => [[1, 2, 3, 4, 5][k], a[1], a[2]]);
    const hex = [1, 2, 3, 4].map((k): [number, number, number] => [6 + k - 1, -C * L + L * Math.cos(Math.PI / 6 + (k * Math.PI) / 3), L * Math.sin(Math.PI / 6 + (k * Math.PI) / 3)]);
    // (five's first corner, at 144 degrees, is 1 at (0, L/2); its last, at 72 degrees past 360, closes back to it through 2 at 216)
    expect(five[0][1]).toBeCloseTo(0, 9);
    expect(five[0][2]).toBeCloseTo(S * L, 9);
    expect(five[1][2]).toBeCloseTo(-S * L, 9);
    const model = mol(
      [...five, ...hex],
      [[1, 2], [2, 3], [3, 4], [4, 5], [5, 1], [1, 6, 2], [6, 7], [7, 8, 2], [8, 9], [9, 2, 2]]
    );
    for (const id of [3, 4, 5, 1]) landsRegular(model, id);
  });

  it("brings the spiro carbon of spiro[4.4]nonane and of spiro[2.4]heptane back to where all its rings are regular", () => {
    // the spiro carbon 1 at the origin, a five-membered ring to the right
    const right = pentagon(1, R5, 0, Math.PI);
    const left = pentagon(5, -R5, 0, 0).slice(1);
    landsRegular(mol([...right, ...left], [...fiveBonds(1), [1, 6], [6, 7], [7, 8], [8, 9], [9, 1]]), 1);
    // (a three-membered ring to the left)
    landsRegular(mol([...right, [6, -C * L, S * L], [7, -C * L, -S * L]], [...fiveBonds(1), [1, 6], [6, 7], [7, 1]]), 1);
  });
});

describe("an atom on a metal dragged alone", () => {
  // (pulled to the metal's other side, and as far out)
  const dragged = (nb: string, from: number) => {
    const out = dropOutcome({ atoms: [atom(1, 0, 0, nb), atom(2, from * L, 0, "Cl")], bonds: [bond(11, 1, 2)] }, 2, { x: 0, y: 5 * L }, none, false);
    return "move" in out ? out.move : null;
  };

  it("goes round it at the length its bond is drawn, from one bond length to the 1.4 a ligand is laid at; off any other atom at one", () => {
    for (const [nb, from, to] of [["Pd", 1.4, 1.4], ["Pd", 1.2, 1.2], ["Pd", 1, 1], ["Pd", 0.6, 1], ["Pd", 3, 1.4], ["C", 1.4, 1]] as const) {
      const at = dragged(nb, from)!;
      expect(at.x, `${nb} ${from}`).toBeCloseTo(0, 6);
      expect(at.y, `${nb} ${from}`).toBeCloseTo(to * L, 6);
    }
  });

  /** A metal at the origin with chelates, each its bite's middle at `angles`: two N 1.4 out, 45 degrees either side, two C past them; and a Cl at 90 degrees. */
  const chelated = (metal: string, angles: readonly number[]): Model => {
    const out = (id: number, el: string, r: number, deg: number) => atom(id, r * L * Math.cos((deg * Math.PI) / 180), r * L * Math.sin((deg * Math.PI) / 180), el);
    return {
      atoms: [atom(1, 0, 0, metal), out(2, "Cl", 1.4, 90), ...angles.flatMap((a, k) => [out(10 * k + 11, "N", 1.4, a - 45), out(10 * k + 12, "C", 2.1, a - 14), out(10 * k + 13, "C", 2.1, a + 14), out(10 * k + 14, "N", 1.4, a + 45)])],
      bonds: [bond(101, 1, 2), ...angles.flatMap((_, k) => [bond(200 + 10 * k, 1, 10 * k + 11), bond(201 + 10 * k, 10 * k + 11, 10 * k + 12), bond(202 + 10 * k, 10 * k + 12, 10 * k + 13), bond(203 + 10 * k, 10 * k + 13, 10 * k + 14), bond(204 + 10 * k, 10 * k + 14, 1)])],
    };
  };
  const angleOf = (m: Model, deg: number) => {
    const { px, py } = computeMoveSnap(m, 2, { x: 3 * L * Math.cos((deg * Math.PI) / 180), y: 3 * L * Math.sin((deg * Math.PI) / 180) });
    return Math.round((((Math.atan2(py, px) * 180) / Math.PI) + 360) % 360);
  };

  it("is never left inside a chelate's ring, between its two donors, wherever the pointer is", () => {
    const m = chelated("Co", [0, 180]);
    const taken = new Set(Array.from({ length: 72 }, (_, k) => angleOf(m, 5 * k)));
    expect([...taken].sort((p, q) => p - q)).toEqual([90, 270]);
    // (and dropped where it is previewed)
    const out = dropOutcome(m, 2, { x: 3 * L, y: 0.1 * L }, none, false);
    expect("move" in out && Math.round((Math.atan2(out.move!.y, out.move!.x) * 180) / Math.PI)).toBe(90);
  });

  it("goes inside where a metal has rings all round it, and on a carbon as before", () => {
    expect(angleOf(chelated("Fe", [0, 90, 180, 270]), 2)).toBe(0);
    // (and there too clear of the donors: not at 30 degrees, by the N at 45)
    expect(angleOf(chelated("Fe", [0, 90, 180, 270]), 28)).toBe(0);
    expect(angleOf(chelated("C", [0, 180]), 2)).toBe(0);
  });

  it("goes round praseodymium so, and stays one bond length off a propyl typed Pr", () => {
    const pr = atom(1, 0, 0, "Pr");
    const propyl = { ...pr, abbrev: { atoms: [0, 1, 2].map((k) => ({ el: "C", x: k * L, y: 0 })), bonds: [{ a1: 0, a2: 1, order: 1 as const }, { a1: 1, a2: 2, order: 1 as const }], attach: [0] } };
    const at = (nb: typeof pr) => computeMoveSnap({ atoms: [nb, atom(2, 1.4 * L, 0, "Cl")], bonds: [bond(11, 1, 2)] }, 2, { x: 0, y: 5 * L }).py;
    expect(at(pr)).toBeCloseTo(1.4 * L, 6);
    expect(at(propyl)).toBeCloseTo(L, 6);
  });

  it("is previewed where it is dropped", () => {
    const model: Model = { atoms: [atom(1, 0, 0, "Pd"), atom(2, 1.4 * L, 0, "Cl")], bonds: [bond(11, 1, 2)] };
    const snap = computeMoveSnap(model, 2, { x: 0, y: 5 * L });
    expect(snap.px).toBeCloseTo(0, 6);
    expect(snap.py).toBeCloseTo(1.4 * L, 6);
  });
});
