import { describe, expect, it } from "vitest";
import { bondAngles, closeAtFive, closeAtFour, crowdedInside, latticeOutlines, oddOutlines, openedAtFour, rotationOrder, symmetricOutlines, type Outline, type OutlineCosts, type OutlineTerms } from "./outline";
import { dist } from "./geometry";
import { measured } from "../../testing/timeouts";
import { evenedOutline, turnsOutline } from "./outline";

// A macrocycle's outline found on the 60-degree lattice from what its atoms want (outline.ts): closed walks, one turn at each atom,
// its atoms kept apart; an odd ring closed again bending at four atoms, or at five where four close it only pressed.

const free: OutlineCosts = { atom: () => 0, pair: () => 0 };

/** Whether an outline is a ring of bonds of one, its atoms apart (no two not bonded nearer than 0.75). */
function closedApart(o: Outline): boolean {
  const n = o.pts.length;
  for (let i = 0; i < n; i++) {
    if (Math.abs(dist(o.pts[i], o.pts[(i + 1) % n]) - 1) > 1e-6) return false;
    for (let j = i + 2; j < n; j++) if ((i || j !== n - 1) && dist(o.pts[i], o.pts[j]) < 0.75) return false;
  }
  return true;
}

/** The terms an outline is reread by, for a ring of `n` atoms all alike. */
const alike = (n: number): OutlineTerms => ({ area: 1, aspect: 2, target: 0.55, symmetry: 0.5, classes: new Array<number>(n).fill(0) });

describe("an even ring's outlines on the lattice", () => {
  it("are closed walks of 120-degree angles, their atoms apart, with six more corners pointing out than in", () => {
    for (const n of [12, 18, 24]) {
      const found = latticeOutlines(n, free, 1, 10);
      expect(found.length, `${n}`).toBeGreaterThan(0);
      for (const o of found) {
        expect(closedApart(o), `${n}`).toBe(true);
        bondAngles(o.pts).forEach((a) => expect(a).toBeCloseTo(120, 6));
        const out = o.convex.filter(Boolean).length;
        expect(out - (n - out), `${n}`).toBe(6);
      }
    }
  });

  it("put a corner pointing out where an atom wants its group out, and keep a pair's turns as asked", () => {
    // (a 12-ring whose atoms 0, 4 and 8 each want a corner pointing out, and whose atoms 2 and 3 want to turn alike)
    const costs: OutlineCosts = { atom: (i, convex) => (i % 4 === 0 && !convex ? 10 : 0), pair: (i, here, next) => (i === 2 && here !== next ? 1000 : 0) };
    const [best] = latticeOutlines(12, costs, 1, 1);
    expect([0, 4, 8].map((i) => best.convex[i])).toEqual([true, true, true]);
    expect(best.convex[2]).toBe(best.convex[3]);
  });

  it("keeps the ring's own turn of symmetry where it is asked: three alike, a third of a turn", () => {
    const [o] = symmetricOutlines(18, 3, free, 1, 1);
    expect(closedApart(o)).toBe(true);
    const c = { x: o.pts.reduce((t, p) => t + p.x, 0) / 18, y: o.pts.reduce((t, p) => t + p.y, 0) / 18 };
    const turn = (2 * Math.PI) / 3;
    o.pts.forEach((p, i) => {
      const q = o.pts[(i + 6) % 18];
      const r = { x: c.x + (p.x - c.x) * Math.cos(turn) - (p.y - c.y) * Math.sin(turn), y: c.y + (p.x - c.x) * Math.sin(turn) + (p.y - c.y) * Math.cos(turn) };
      expect(Math.min(dist(r, q), dist(r, o.pts[(i + 12) % 18]))).toBeLessThan(1e-6);
    });
  });

  it("reads the turn a ring's classes repeat under", () => {
    expect(rotationOrder([0, 1, 2, 0, 1, 2, 0, 1, 2])).toBe(3);
    expect(rotationOrder([0, 1, 0, 1, 0, 2])).toBe(1);
    expect(rotationOrder([0, 0, 0, 0])).toBe(4);
  });
});

// (each of the three below took 1.0 to 1.5 s alone on a Mac, the slowest 1.44 s; a loaded Linux runner took over 5 s, past Vitest's own)
describe("an odd ring's outlines", () => {
  it("bend at four atoms, or five all within 108 to 135, the rest at 120, its bonds all one", () => {
    for (const n of [13, 23, 25, 31]) {
      const found = oddOutlines(n, free, () => 1, alike(n), 3);
      expect(found.length, `${n}`).toBeGreaterThan(0);
      for (const o of found) {
        expect(o.pts).toHaveLength(n);
        expect(closedApart(o), `${n}`).toBe(true);
        const angles = bondAngles(o.pts);
        const bent = angles.filter((a) => Math.abs(a - 120) > 1e-6);
        // (how far each of four bends is weighed, not barred: outside 108 to 135 degrees it costs more; five are taken only within)
        expect(bent.length, `${n}`).toBeLessThanOrEqual(5);
        if (bent.length === 5) bent.forEach((a) => expect(a >= 107.5 && a <= 135.5, `${n}: ${a}`).toBe(true));
      }
    }
  }, measured(1_450));

  it("are closed where most of their bonds stay on the 30-degree grid, each bend near 108 to 135 but never all of four within", () => {
    const onGrid = (o: Outline, i: number) => {
      const [p, q] = [o.pts[i], o.pts[(i + 1) % o.pts.length]];
      const d = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
      return Math.abs(d / 30 - Math.round(d / 30)) * 30 < 1;
    };
    for (const n of [13, 23, 25, 31]) {
      for (const o of oddOutlines(n, free, () => 1, alike(n), 3)) {
        expect(o.pts.filter((_, i) => !onGrid(o, i)).length, `${n}`).toBeLessThan(n / 2);
        const bent = bondAngles(o.pts).filter((a) => Math.abs(a - 120) > 1e-6);
        // (an odd ring's four bends turn by 60 degrees more or less than a lattice ring's: all within 108 to 135 they never close)
        if (bent.length <= 4) expect(bent.some((a) => a < 108 - 1e-6 || a > 135 + 1e-6), `${n}`).toBe(true);
        bent.forEach((a) => expect(a, `${n}`).toBeGreaterThanOrEqual(100 - 1e-6));
        bent.forEach((a) => expect(a, `${n}`).toBeLessThanOrEqual(143 + 1e-6));
      }
    }
  }, measured(1_450));

  it("keeps an atom where a tail leaves off the hinges, its ring bonds on the lattice's own directions and its tail leaving sideways", () => {
    for (const n of [13, 25, 31]) {
      const found = oddOutlines(n, free, () => 1, { ...alike(n), level: [3] }, 3);
      expect(found.length, `${n}`).toBeGreaterThan(0);
      for (const o of found) {
        expect(bondAngles(o.pts)[3], `${n}`).toBeCloseTo(120, 6);
        for (const [i, j] of [
          [2, 3],
          [3, 4],
        ]) {
          const k = ((Math.atan2(o.pts[j].y - o.pts[i].y, o.pts[j].x - o.pts[i].x) * 180) / Math.PI - 30) / 60;
          expect(Math.abs(k - Math.round(k)) * 60, `${n}: ${i}-${j}`).toBeLessThan(1);
        }
      }
      // (the first offered leaves by a bond within 30 degrees of level, not straight up or down)
      const [p, q, r] = found[0].pts.slice(2, 5);
      const out = { x: 2 * q.x - p.x - r.x, y: 2 * q.y - p.y - r.y };
      expect(Math.abs(out.y) / Math.hypot(out.x, out.y), `${n}`).toBeLessThanOrEqual(0.5 + 1e-6);
    }
  }, measured(1_450));

  it("bends where bending costs least, and never where it is not allowed", () => {
    // (a 15-ring that may bend only at its first eight atoms)
    const found = oddOutlines(15, free, (i) => (i < 8 ? 1 : Infinity), alike(15), 3);
    for (const o of found) bondAngles(o.pts).forEach((a, i) => i >= 8 && expect(a, `atom ${i}`).toBeCloseTo(120, 6));
  });

  it("closes a lattice ring with an atom taken out by its four-bar linkage, or not at all", () => {
    const [ring] = latticeOutlines(14, free, 1, 1);
    // (atom 0 taken out: 13 left, 13 and 1 now bonded)
    const left = ring.pts.slice(1);
    for (const [h3, h4] of [
      [4, 8],
      [3, 9],
    ]) {
      const closed = closeAtFour(left, left.length - 1, 0, h3, h4);
      if (!closed) continue;
      const n = closed.length;
      closed.forEach((p, i) => expect(dist(p, closed[(i + 1) % n])).toBeCloseTo(1, 6));
    }
  });

  it("closes a lattice ring with an atom taken out by five bends, each within 108 to 135, where four bend one outside", () => {
    const [ring] = latticeOutlines(14, free, 1, 1);
    const left = ring.pts.slice(1);
    const n = left.length;
    const four = closeAtFour(left, n - 1, 0, 1, 5);
    expect(four).not.toBeNull();
    expect(bondAngles(four!).some((a) => a < 108 - 1e-6 || a > 135 + 1e-6)).toBe(true);
    const closed = closeAtFive(left, n - 1, 0, 1, 5, 11);
    expect(closed).not.toBeNull();
    expect(closedApart({ pts: closed!, convex: [], cost: 0 })).toBe(true);
    const angles = bondAngles(closed!);
    angles.forEach((a, i) => {
      if ([n - 1, 0, 1, 5, 11].includes(i)) expect(a >= 107.5 && a <= 135.5, `atom ${i}: ${a}`).toBe(true);
      else expect(a, `atom ${i}`).toBeCloseTo(120, 6);
    });
  });
});

describe("a ring whose C=O point out as far as its shape allows", () => {
  const ringOf = (corners: string) => turnsOutline([...corners].map((c) => c === "o"))!;
  const at = (n: number, ...places: number[]) => Array.from({ length: n }, (_, i) => places.includes(i));

  it("counts an O inside near another's, and near a ring atom not its own", () => {
    // (coronene's outer ring: its six inner corners each point to a corner of the hexagon in the middle, a bond from the next one's and
    // the square root of three from any ring atom but its own)
    const wide = ringOf("ooiooiooiooiooiooi");
    expect(crowdedInside(wide, at(18, 2))).toBe(0);
    expect(crowdedInside(wide, at(18, 2, 11))).toBe(0);
    expect(crowdedInside(wide, at(18, 2, 5))).toBe(1);
    expect(crowdedInside(wide, at(18, 2, 5, 8, 11, 14, 17))).toBe(6);
    // (a corner pointing out has its O outside)
    expect(crowdedInside(wide, at(18, 0, 1, 3))).toBe(0);
    // (pyrene's: the corners 0 and 10 share one of the two atoms inside, 3 and 7 the other, a bond from it - so an O of one lies a bond
    // from the ring atom it shares with, and any two lie near each other as well)
    const narrow = ringOf("iooioooiooiooo");
    for (const i of [0, 3, 7, 10]) expect(crowdedInside(narrow, at(14, i)), `${i}`).toBe(1);
    expect(crowdedInside(narrow, at(14, 0, 10))).toBe(3);
    expect(crowdedInside(narrow, at(14, 0, 3))).toBe(3);
  });

  // (a ring of nineteen: six C=O three atoms apart but for one, a group on the atom before each)
  const n = 19;
  const stiff = at(n, 1, 4, 7, 10, 13, 17);
  const sizes = Array.from({ length: n }, (_, i) => (at(n, 0, 3, 9, 12)[i] ? 4 : at(n, 5, 14)[i] ? 1 : 0));
  const offered = (shift: number) => {
    const own = (i: number) => (i - shift + n) % n;
    const turned = <T,>(of: readonly T[]) => of.map((_, i) => of[own(i)]);
    const costs: OutlineCosts = {
      atom: (i, convex) => (convex ? 0 : stiff[own(i)] ? 0.4 : sizes[own(i)] ? sizes[own(i)] + 6 : 0),
      pair: (i, here, next) => (stiff[own(i)] && here === next ? 0.5 : 0),
    };
    const terms: OutlineTerms = { ...alike(n), classes: turned([...Array(n).keys()]), groups: turned(sizes), crowd: 0.3, crowdLeast: 1, stiff: turned(stiff), carbonylsOut: true };
    return oddOutlines(n, costs, () => 1, terms, 3);
  };

  it("closes an odd ring with the turns its points have, each paid for", () => {
    for (const o of offered(0)) {
      expect(closedApart(o)).toBe(true);
      const turns = o.pts.map((p, i) => {
        const [a, b] = [o.pts[(i + n - 1) % n], o.pts[(i + 1) % n]];
        return (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x) < 0;
      });
      expect(o.convex).toEqual(turns);
      sizes.forEach((g, i) => g && expect(o.convex[i], `group ${i}`).toBe(true));
    }
  }, measured(3_000));

  it("closes it alike whichever atom is counted first", () => {
    const first = offered(0)[0];
    for (const shift of [1, 8]) {
      const o = offered(shift)[0];
      expect(o.cost, `${shift}`).toBeCloseTo(first.cost, 6);
      expect(o.convex.map((_, i) => o.convex[(i + shift) % n]), `${shift}`).toEqual(first.convex);
    }
  }, measured(8_000));
});

describe("a ring evened round its units", () => {
  it("turns each unit alike, every angle eased off 120 degrees by the same amount, its bonds all one and its atoms apart", () => {
    // (12-crown-4's four units, 15-crown-5's five, 21-crown-7's seven, 24-crown-8's eight: a corner out, a corner out, a corner in)
    for (const [n, k, ease] of [
      [12, 4, 10],
      [15, 5, 4],
      [21, 7, 20 / 7],
      [24, 8, 5],
    ]) {
      const pts = evenedOutline(n, k, [true, true, false])!;
      expect(pts, `${n}`).toHaveLength(n);
      expect(closedApart({ pts } as Outline), `${n}`).toBe(true);
      bondAngles(pts).forEach((a, i) => expect(Math.abs(Math.abs(a - 120) - ease), `${n}: atom ${i}`).toBeLessThan(1e-6));
      // (the same at each unit: turned by one unit about its middle, each atom falls on the atom one unit on)
      const c = { x: pts.reduce((t, p) => t + p.x, 0) / n, y: pts.reduce((t, p) => t + p.y, 0) / n };
      const t = (-2 * Math.PI) / k;
      pts.forEach((p, i) => {
        const q = { x: c.x + (p.x - c.x) * Math.cos(t) - (p.y - c.y) * Math.sin(t), y: c.y + (p.x - c.x) * Math.sin(t) + (p.y - c.y) * Math.cos(t) };
        expect(dist(q, pts[(i + n / k) % n]), `${n}: atom ${i}`).toBeLessThan(1e-6);
      });
    }
  });

  it("is not made where an angle would leave 108 to 135 degrees, or the units do not fit the ring", () => {
    // (9-crown-3: each angle 20 degrees off)
    expect(evenedOutline(9, 3, [true, true, false])).toBeNull();
    expect(evenedOutline(14, 4, [true, true, false])).toBeNull();
  });

  it("draws a ring's turns on the lattice, or nothing where the walk does not close", () => {
    const trefoil = turnsOutline(Array.from({ length: 12 }, (_, i) => i % 4 !== 3))!;
    expect(closedApart({ pts: trefoil } as Outline)).toBe(true);
    bondAngles(trefoil).forEach((a) => expect(a).toBeCloseTo(120, 6));
    expect(turnsOutline(Array.from({ length: 12 }, () => true))).toBeNull();
  });
});

describe("an outline that touches itself at one place", () => {
  // twenty atoms on the lattice, thirteen corners pointing out and seven in (3, 6, 9, 11, 16, 17, 19): atoms 11 and 16 a bond apart.
  // Held, as a macrocycle holds the rings it runs through by three atoms: 18-19-0, 2-3-4 and 8-9-10
  const convex = [...Array(20).keys()].map((i) => ![3, 6, 9, 11, 16, 17, 19].includes(i));
  const held = new Set([18, 19, 0, 2, 3, 4, 8, 9, 10]);
  // (walked on the lattice: one bond on, then a turn at the next atom, to the right where it points out - `turnsOutline` keeps no walk
  // that touches itself)
  const walk = () => {
    const pts: { x: number; y: number }[] = [];
    let [x, y, t] = [0, 0, 0];
    for (let i = 0; i < convex.length; i++) {
      pts.push({ x, y });
      [x, y] = [x + Math.cos(t), y + Math.sin(t)];
      t += ((convex[(i + 1) % convex.length] ? -1 : 1) * Math.PI) / 3;
    }
    return pts;
  };
  const turned = (pts: readonly { x: number; y: number }[]) => {
    const n = pts.length;
    let area = 0;
    for (let i = 0; i < n; i++) area += pts[i].x * pts[(i + 1) % n].y - pts[(i + 1) % n].x * pts[i].y;
    return pts.map((q, i) => {
      const [p, r] = [pts[(i + n - 1) % n], pts[(i + 1) % n]];
      return Math.sign((q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x)) === Math.sign(area);
    });
  };

  it("is found on the lattice only where asked for", () => {
    const pts = walk();
    expect(dist(pts[11], pts[16])).toBeCloseTo(1, 9);
    expect(turned(pts)).toEqual(convex);
    expect(turnsOutline(convex)).toBeNull();
    const costs: OutlineCosts = { atom: (i, out) => (out === convex[i] ? 0 : 50), pair: () => 0 };
    const own = (o: Outline) => turned(o.pts).every((c, i) => c === convex[i]);
    expect(latticeOutlines(20, costs, 1, 40).some(own)).toBe(false);
    expect(latticeOutlines(20, costs, 1, 40, 1).some(own)).toBe(true);
  });

  it("is opened there to the gap asked, bending four atoms alone, every other angle, bond and corner as it was", () => {
    const pts = walk();
    const opened = openedAtFour(pts, (i) => !held.has(i), (i) => held.has(i), 1.5)!;
    expect(opened).not.toBeNull();
    expect(dist(opened[11], opened[16])).toBeGreaterThanOrEqual(1.5 - 1e-9);
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      expect(dist(opened[i], opened[(i + 1) % n])).toBeCloseTo(1, 9);
      // (no two atoms three bonds or more apart round the ring nearer than the gap)
      for (let j = i + 3; j < n; j++) if (n - (j - i) >= 3) expect(dist(opened[i], opened[j]), `${i} ${j}`).toBeGreaterThanOrEqual(1.5 - 1e-9);
    }
    const [before, after] = [bondAngles(pts), bondAngles(opened)];
    const bent = before.flatMap((a, i) => (Math.abs(a - after[i]) > 1e-6 ? [i] : []));
    expect(bent).toHaveLength(4);
    expect(bent.some((i) => held.has(i))).toBe(false);
    expect(turned(opened)).toEqual(convex);
    // (the held atoms' bonds keep their directions: the rings they run through stay as they lay, on the lattice)
    const direction = (o: readonly { x: number; y: number }[], i: number, j: number) => Math.atan2(o[j].y - o[i].y, o[j].x - o[i].x);
    for (const i of held)
      for (const j of [(i + 1) % n, (i + n - 1) % n]) expect(direction(opened, i, j), `${i} ${j}`).toBeCloseTo(direction(pts, i, j), 9);
  });

  it("never turns a run that holds an atom it is asked to keep", () => {
    // (opened with nothing kept, then with an atom of a run that turned kept: that atom's bonds keep their directions)
    const pts = walk();
    const n = pts.length;
    const direction = (o: readonly { x: number; y: number }[], i: number, j: number) => Math.atan2(o[j].y - o[i].y, o[j].x - o[i].x);
    const turnedAt = (o: readonly { x: number; y: number }[], i: number) => [(i + 1) % n, (i + n - 1) % n].some((j) => Math.abs(direction(o, i, j) - direction(pts, i, j)) > 1e-6);
    const free = openedAtFour(pts, (i) => !held.has(i), () => false, 1.5)!;
    const bent = bondAngles(pts).flatMap((a, i) => (Math.abs(a - bondAngles(free)[i]) > 1e-6 ? [i] : []));
    const kept = [...Array(n).keys()].find((i) => turnedAt(free, i) && !bent.includes(i))!;
    expect(kept).toBeDefined();
    const opened = openedAtFour(pts, (i) => !held.has(i), (i) => i === kept, 1.5);
    expect(opened).not.toBeNull();
    expect(turnedAt(opened!, kept)).toBe(false);
  });

  it("is not opened where it does not touch itself", () => {
    const clear = latticeOutlines(20, free, 1, 1)[0];
    expect(openedAtFour(clear.pts, () => true, () => false, 1.5)).toBeNull();
  });
});
