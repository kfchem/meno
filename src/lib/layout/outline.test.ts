import { describe, expect, it } from "vitest";
import { bondAngles, closeAtFive, closeAtFour, latticeOutlines, oddOutlines, openedAtFour, pairsIn, rotationOrder, symmetricOutlines, type Outline, type OutlineCosts, type OutlineTerms } from "./outline";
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

describe("the search for an odd ring's closures, done without working every one out", () => {
  const [ring] = latticeOutlines(16, free, 1, 1);
  /** Each way of bending the ring of 15 left by its atom 0 taken out: the two atoms beside the gap, and two more. */
  const left = ring.pts.slice(1);
  const n = left.length;
  const ways = Array.from({ length: n }, (_, h3) => Array.from({ length: n }, (_, h4) => [h3, h4] as const))
    .flat()
    .filter(([h3, h4]) => h3 > 0 && h4 > h3 && h4 < n - 1);

  /** What a closure's four bends cost, by the angles of the ring as closed: each its angle off 120 in tens, squared, and ten a degree past 108 to 135. */
  const cost = (pts: readonly { x: number; y: number }[], hinges: readonly number[]) => {
    const angles = bondAngles(pts);
    return hinges.reduce((s, i) => s + ((angles[i] - 120) / 10) ** 2 + 10 * Math.max(0, 108 - angles[i], angles[i] - 135), 0);
  };

  /** How near two atoms not bonded of a ring come. */
  const nearest = (pts: readonly { x: number; y: number }[]) =>
    Math.min(...pts.flatMap((p, i) => pts.slice(i + 2).flatMap((q, k) => (i === 0 && i + 2 + k === pts.length - 1 ? [] : [dist(p, q)]))));

  it("finds the four bends that cost least: no other way round the linkage, a degree at a time, costs less by more than a quarter of a degree's worth", () => {
    // (the linkage by hand: b on the circle of one round a, h3 where b..h3 and h3..h4 keep their lengths, on the side it lies on)
    const [a, b] = [n - 1, 0];
    let closures = 0;
    for (const [h3, h4] of ways) {
      const closed = closeAtFour(left, a, b, h3, h4);
      const [A, H4] = [left[a], left[h4]];
      const [L1, L2] = [dist(left[b], left[h3]), dist(left[h3], left[h4])];
      const side = Math.sign((left[h4].x - left[b].x) * (left[h3].y - left[b].y) - (left[h4].y - left[b].y) * (left[h3].x - left[b].x));
      let least = Infinity;
      let near = Infinity;
      for (let deg = 0; deg < 360; deg++) {
        const B = { x: A.x + Math.cos((deg * Math.PI) / 180), y: A.y + Math.sin((deg * Math.PI) / 180) };
        const d = dist(B, H4);
        if (d > L1 + L2 || d < Math.abs(L1 - L2) || d < 1e-9) continue;
        const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
        const off = side * Math.sqrt(Math.max(0, L1 * L1 - along * along));
        const H3 = { x: B.x + ((H4.x - B.x) * along - (H4.y - B.y) * off) / d, y: B.y + ((H4.y - B.y) * along + (H4.x - B.x) * off) / d };
        const moved = (from0: (typeof left)[0], to0: (typeof left)[0], from: (typeof left)[0], to: (typeof left)[0]) => (p: (typeof left)[0]) => {
          const t = Math.atan2(to.y - from.y, to.x - from.x) - Math.atan2(to0.y - from0.y, to0.x - from0.x);
          return { x: from.x + Math.cos(t) * (p.x - from0.x) - Math.sin(t) * (p.y - from0.y), y: from.y + Math.sin(t) * (p.x - from0.x) + Math.cos(t) * (p.y - from0.y) };
        };
        const [m1, m2] = [moved(left[b], left[h3], B, H3), moved(left[h3], left[h4], H3, H4)];
        const pts = left.map((p, i) => (i === b ? B : i === h3 ? H3 : i > b && i < h3 ? m1(p) : i > h3 && i < h4 ? m2(p) : p));
        // (0 where the ring runs straight through the atom, whatever the last digits say)
        const turnOf = (ps: readonly { x: number; y: number }[], i: number) => {
          const turn = (ps[i].x - ps[(i - 1 + n) % n].x) * (ps[(i + 1) % n].y - ps[i].y) - (ps[i].y - ps[(i - 1 + n) % n].y) * (ps[(i + 1) % n].x - ps[i].x);
          return Math.abs(turn) < 1e-6 ? 0 : Math.sign(turn);
        };
        if ([h3, h4].some((i) => turnOf(pts, i) !== turnOf(left, i))) continue;
        if (cost(pts, [a, b, h3, h4]) < least) [least, near] = [cost(pts, [a, b, h3, h4]), nearest(pts)];
      }
      if (!closed) {
        // (none only where no way round closes it with h3 and h4 turned as they were, or the best has two atoms too near)
        expect(near === Infinity || near < 0.77, `${h3}, ${h4}: ${near}`).toBe(true);
        continue;
      }
      closures++;
      expect(cost(closed, [a, b, h3, h4]), `${h3}, ${h4}`).toBeLessThan(least + 2);
    }
    expect(closures).toBeGreaterThan(10);
  });

  it("passes over a closure that costs more than it may, and gives any other as it would have been", () => {
    let over = 0;
    for (const [h3, h4] of ways) {
      const closed = closeAtFour(left, n - 1, 0, h3, h4);
      if (!closed) continue;
      // (as a closure is weighed against another: 0.3 for each bend's tens of degrees off 120, squared, 1 for each degree past 108 to
      // 135, and 1.5 for each bond off the grid most of them lie on)
      const hinges = [n - 1, 0, h3, h4];
      const angles = bondAngles(closed);
      const bent = hinges.reduce((s, i) => s + 0.3 * ((angles[i] - 120) / 10) ** 2 + Math.max(0, 108 - angles[i], angles[i] - 135), 0);
      const way = closed.map((p, i) => (Math.atan2(closed[(i + 1) % n].y - p.y, closed[(i + 1) % n].x - p.x) * 180) / Math.PI);
      const alike = (u: number, v: number) => Math.abs(((((u - v) % 30) + 45) % 30) - 15) < 1.5;
      const own = bent + 1.5 * (n - Math.max(...way.map((u) => way.filter((v) => alike(u, v)).length)));
      expect(closeAtFour(left, n - 1, 0, h3, h4, own + 0.01), `${h3}, ${h4}`).toEqual(closed);
      if (closeAtFour(left, n - 1, 0, h3, h4, own - 0.01) === null) over++;
    }
    expect(over).toBeGreaterThan(10);
  });

  it("closes no ring so that two atoms not bonded come nearer than 0.75 of a bond", () => {
    // (a ring of 18 folded so that, its atom 7 out, two ways of closing it bring atoms to 0.63 to 0.75)
    const folded = latticeOutlines(18, free, 1, 8)[5].pts;
    const open = [...folded.slice(8), ...folded.slice(0, 7)];
    let closures = 0;
    for (let h3 = 1; h3 < 15; h3++) {
      for (let h4 = h3 + 1; h4 < 16; h4++) {
        const closed = closeAtFour(open, 16, 0, h3, h4);
        if (!closed) continue;
        closures++;
        expect(nearest(closed), `${h3}, ${h4}`).toBeGreaterThanOrEqual(0.75);
      }
    }
    expect(closures).toBeGreaterThan(10);
  });

  it("asks what each atom's turn and each two neighbours' cost once, though every way round reads them", () => {
    let atoms = 0;
    let pairs = 0;
    latticeOutlines(16, { atom: () => (atoms++, 0), pair: () => (pairs++, 0) }, 1, 5);
    expect([atoms, pairs]).toEqual([2 * 16, 4 * 16]);
  });

  it("gives as many outlines as it is asked for while the ring has them, the best of them those it gives when asked for fewer", () => {
    // (a 13-ring whose atoms 0, 1, 7 and 8 cost ten each pointing in)
    const costs: OutlineCosts = { atom: (i, convex) => (!convex && [0, 1, 7, 8].includes(i) ? 10 : 0), pair: (_, here, next) => (here || next ? 0 : 1.5) };
    const [three, twelve] = [3, 12].map((count) => oddOutlines(13, costs, () => 1, alike(13), count));
    expect([three.length, twelve.length]).toEqual([3, 12]);
    expect(twelve.slice(0, 3)).toEqual(three);
    for (const o of twelve) expect(closedApart(o)).toBe(true);
  }, measured(1_500));

  it("closes a ring at every gap where it is asked to, not at the likeliest three alone: every dear atom out, where three gaps leave one in", () => {
    // (a 13-ring whose atoms 0, 1, 2, 3, 8 and 11 cost ten each pointing in)
    const costs: OutlineCosts = { atom: (i, convex) => (!convex && [0, 1, 2, 3, 8, 11].includes(i) ? 10 : 0), pair: (_, here, next) => (here || next ? 0 : 1.5) };
    const fewestIn = (found: readonly Outline[]) => Math.min(...found.map((o) => o.convex.reduce((s, c, i) => s + costs.atom(i, c), 0)));
    const every = oddOutlines(13, costs, () => 1, { ...alike(13), everyGap: true }, 3);
    for (const o of every) expect(closedApart(o)).toBe(true);
    expect(fewestIn(every)).toBe(0);
    expect(fewestIn(oddOutlines(13, costs, () => 1, alike(13), 3))).toBe(10);
  }, measured(1_450));
});

describe("an odd ring closed with no two corners side by side pointing in", () => {
  /** Whether each atom of a closed ring is a corner pointing out, read from its places alone. */
  const corners = (o: Outline) => {
    const n = o.pts.length;
    const at = (i: number) => o.pts[(i + n) % n];
    const area = o.pts.reduce((s, p, i) => s + p.x * at(i + 1).y - at(i + 1).x * p.y, 0);
    return o.pts.map((p, i) => Math.sign((p.x - at(i - 1).x) * (at(i + 1).y - p.y) - (p.y - at(i - 1).y) * (at(i + 1).x - p.x)) === Math.sign(area));
  };

  /**
   * A made-up ring's outlines, one letter an atom: `g` holds a group, `o` a C=O, `.` nothing. It bends at no group's atom unless
   * `groupsBend`; `pair` is what two neighbours' turns cost together. With no dent (`out`), or as any odd ring (`any`).
   */
  const made = (kinds: string, { pair = () => 0, groupsBend = false, level }: { pair?: OutlineCosts["pair"]; groupsBend?: boolean; level?: number[] } = {}) => {
    const costs: OutlineCosts = { atom: (i, convex) => (convex ? 0 : { g: 7, o: 0.4 }[kinds[i]] ?? 0), pair };
    const hinge = (i: number) => ({ g: groupsBend ? 6 : Infinity, o: 3 })[kinds[i]] ?? 1;
    const terms: OutlineTerms = { ...alike(kinds.length), stiff: [...kinds].map((k) => k === "o"), level };
    const found = (pairOut: boolean) => oddOutlines(kinds.length, costs, hinge, { ...terms, pairOut }, 3);
    return { out: found(true), any: found(false) };
  };
  const inward = (o: Outline, kinds: string, kind: string) => corners(o).filter((c, i) => !c && kinds[i] === kind).length;
  const bends = (o: Outline) => bondAngles(o.pts).filter((a) => Math.abs(a - 120) > 1e-3);

  it("counts the corners pointing in that stand side by side, round the ring's end too", () => {
    const turns = (s: string) => [...s].map((c) => c === "o");
    expect(pairsIn(turns("oioioo"))).toBe(0);
    expect(pairsIn(turns("oiiooo"))).toBe(1);
    expect(pairsIn(turns("ioiioi"))).toBe(2);
  });

  it("has none as it is closed, its groups all out, where one closed as any odd ring has", { timeout: measured(3_000) }, () => {
    for (const kinds of ["...............", ".go.go.go.go.go", "..go.go.go.go.go.", ".go.go.go.go.go.go.go"]) {
      const { out, any } = made(kinds);
      expect(out.length, kinds).toBeGreaterThan(0);
      for (const o of out) {
        expect(closedApart(o), kinds).toBe(true);
        expect(pairsIn(corners(o)), kinds).toBe(0);
        // (its turns are those it is closed with, not the lattice ring's it was found by)
        expect(o.convex, kinds).toEqual(corners(o));
        expect(inward(o, kinds, "g"), kinds).toBe(0);
      }
      // (five residues alike close without one either way)
      if (kinds !== ".go.go.go.go.go") expect(any.some((o) => pairsIn(corners(o)) > 0), kinds).toBe(true);
    }
  });

  it("is not offered where a group would have to point in for it: groups out come first", { timeout: measured(1_000) }, () => {
    const kinds = "g..g.g.gg.ggg..g.";
    const { out, any } = made(kinds, { groupsBend: true });
    expect(any.some((o) => inward(o, kinds, "g") === 0 && pairsIn(corners(o)) === 1)).toBe(true);
    expect(out).toEqual([]);
  });

  it("is not offered where two neighbours held as they are would both point in, and else keeps them as held", { timeout: measured(3_000) }, () => {
    const bare = ".".repeat(15);
    expect(made(bare, { pair: (i, here, next) => (i === 2 && (here || next) ? 1000 : 0) }).out).toEqual([]);
    for (const alikeHeld of [true, false]) {
      const { out } = made(bare, { pair: (i, here, next) => (i === 2 && (here === next) !== alikeHeld ? 1000 : 0) });
      expect(out.length).toBeGreaterThan(0);
      for (const o of out) expect(corners(o)[2] === corners(o)[3]).toBe(alikeHeld);
    }
  });

  it("points as few C=O in as any such ring, before what its bends cost", { timeout: measured(1_000) }, () => {
    const kinds = "..go.go.go.go.go.";
    const { out, any } = made(kinds);
    expect(out.map((o) => inward(o, kinds, "o"))).toEqual(out.map(() => 0));
    any.forEach((o) => expect(inward(o, kinds, "o")).toBeGreaterThan(0));
  });

  it("sets no C=O's O nearer than 0.95 of a bond to an atom of the ring, if one more C=O points in for it", { timeout: measured(1_000) }, () => {
    // (five residues with a group on one or two of their N's: every ring of theirs with two C=O in has an O by an atom across it, 0.89 of a bond off at best)
    for (const kinds of ["ggo.go.gog.o..o", "ggo..oggo..o..o"]) {
      const { out } = made(kinds);
      expect(out.length, kinds).toBeGreaterThan(0);
      for (const o of out) {
        const turned = corners(o);
        const oIn = [...kinds].flatMap((k, i) => (k === "o" && !turned[i] ? [i] : []));
        expect(oIn, kinds).toHaveLength(3);
        for (const i of oIn) {
          const [p, c, q] = [o.pts[(i + 14) % 15], o.pts[i], o.pts[(i + 1) % 15]];
          const away = { x: 2 * c.x - p.x - q.x, y: 2 * c.y - p.y - q.y };
          const tip = { x: c.x + away.x / Math.hypot(away.x, away.y), y: c.y + away.y / Math.hypot(away.x, away.y) };
          expect(Math.min(...o.pts.filter((_, j) => j !== i).map((r) => Math.hypot(r.x - tip.x, r.y - tip.y))), kinds).toBeGreaterThan(0.95);
        }
      }
    }
  });

  it("bends at four atoms, each from 100 to 143 degrees, and at five only where no four keep to that", { timeout: measured(3_000) }, () => {
    for (const [kinds, most] of [
      [".go.go.go.go.go", 4],
      ["..go.go.go.go.go.", 4],
      [".go.go.go.go.go.go.go", 5],
    ] as const) {
      for (const o of made(kinds).out) {
        expect(bends(o), kinds).toHaveLength(most);
        // (five bends are found to within half a degree)
        bends(o).forEach((a) => expect(a >= 100 - 1e-6 && a <= 143.5, `${kinds}: ${a}`).toBe(true));
      }
    }
  });

  it("keeps the atom a tail leaves by off its bends, both its ring bonds on the lattice's own directions", { timeout: measured(3_500) }, () => {
    for (const [kinds, tail] of [
      [".go.go.go.go.go.g..o.go", 1],
      [".go..o.go.go.go.g..o.", 4],
    ] as const) {
      const { out } = made(kinds, { level: [tail] });
      expect(out.length, kinds).toBeGreaterThan(0);
      for (const o of out) {
        expect(bondAngles(o.pts)[tail], kinds).toBeCloseTo(120, 6);
        for (const i of [tail - 1, tail]) {
          const k = ((Math.atan2(o.pts[i + 1].y - o.pts[i].y, o.pts[i + 1].x - o.pts[i].x) * 180) / Math.PI - 30) / 60;
          expect(Math.abs(k - Math.round(k)) * 60, kinds).toBeLessThan(1);
        }
      }
    }
  });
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
