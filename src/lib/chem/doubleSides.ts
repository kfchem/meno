/**
 * Which side of a double bond its second line is drawn on where Meno chooses it (`doubleMode` "auto"): one rule, read by the
 * drawing (lib/chem/layout2d) and by the editor (a double-click's round and the bond menu's icon, utils/bondKinds), so that a
 * bond drawn by hand and the same bond after Clean-up are drawn by it alike (docs/LAYOUT-2D.md, *A double bond's second line*).
 * After the IUPAC 2008 recommendations for structure diagrams, GR-1.10:
 *
 * - a bond in a ring: inside it - an aromatic ring's as `aromaticSides` shows it; a fusion bond into the ring with more other
 *   double bonds, a six-membered one on a tie, never a ring of more than eight atoms where a smaller shares it (GR-1.10.3 and
 *   GR-1.10.4, `aromaticSides` `ringSides`);
 * - a carboxylate's C=O, one of four that hold two metals together: away from the metals, all four alike (`heldByFour`) - inside, the
 *   line of the one drawn before the metals or behind them would run through the O of the one beside it;
 * - more of its neighbours on one side of its line than on the other: that side (GR-1.10.1) - propene's toward the methyl;
 * - as many on each side, all at one end: centred (GR-1.10.2) - a C=O, a C=CH2, an acid's C=O;
 * - as many on each side, at both ends - a trans bond with one group at each end (GR-1.10.3), four groups (GR-1.10.4) - in a
 *   chain: the side whose groups are larger, counted in atoms other than H; centred where each end's two groups are alike
 *   (GR-1.10.4); where the sides weigh the same, the side lower on the page (the right side, the bond upright);
 * - a double bond that runs straight on into the next (an allene's, a ketene's): centred, the way the next one is;
 * - the side chosen crowded by a bond leaning in along the bond, close beside where the line would run, and the other not: the
 *   other.
 *
 * Coordinates as the drawing's: y up. A side is a sign: +1 to the left of the bond from `a1` to `a2` (anticlockwise), -1 to its
 * right, undefined centred.
 */
import { ringSidesOf } from "./aromaticSides";
import { drawnRoundMetal } from "./perception/elements";
import { ofTheStructure } from "./perception/graph";
import { symmetryClasses } from "./perception/symmetry";
import * as ownMath from "../ownMath";

export type SideAtom = { x: number; y: number; el: string; charge?: number; hs?: number };
export type SideBond = { a1: number; a2: number; order: number; doubleMode?: "auto" | "center" | "left" | "right"; hydrogen?: boolean };
export type SideOptions = {
  /** A neighbour nearer the bond's line than this share of the bond's length counts on neither side (the style's). */
  doubleSideThreshold?: number;
  /** A bond leaning in along the double bond closer than this many degrees crowds the side it is on (the style's). */
  doubleCrowdingDeg?: number;
};

type V = { x: number; y: number };
const sub = (p: V, q: V): V => ({ x: p.x - q.x, y: p.y - q.y });
const dot = (p: V, q: V) => p.x * q.x + p.y * q.y;
const unit = (p: V): V => {
  const l = ownMath.hypot(p.x, p.y);
  return l > 1e-12 ? { x: p.x / l, y: p.y / l } : { x: 0, y: 0 };
};

/** Each atom's groups alike by their constitution (lib/chem/perception/symmetry `symmetryClasses`), remembered for the structure. */
const classesRemembered = new Map<string, number[]>();
function classesOf(atoms: readonly SideAtom[], bonds: readonly SideBond[]): number[] {
  const k = atoms.map((a) => `${a.el}${a.charge ?? 0}h${a.hs ?? ""}`).join(" ") + "|" + bonds.map((b) => `${b.a1}-${b.a2}:${b.order}`).join(" ");
  let found = classesRemembered.get(k);
  if (!found) {
    found = symmetryClasses({
      atoms: atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.hs != null ? { hs: a.hs } : {}) })),
      bonds: bonds.filter((b) => b.a1 !== b.a2).map((b) => ({ a: b.a1, b: b.a2, order: b.order })),
    });
    if (classesRemembered.size > 32) classesRemembered.delete(classesRemembered.keys().next().value!);
    classesRemembered.set(k, found);
  }
  return found;
}

/**
 * The two metals each carboxylate's carbon holds together, by its index in `atoms`, where four hold the same two - Mo2(OAc)4,
 * Rh2(OAc)4, Cu2(OAc)4(H2O)2 (docs/LAYOUT-2D.md, *Two metals held by four carboxylates*) -, whatever the bond between them, or none.
 */
function heldByFour(atoms: readonly SideAtom[], around: readonly (readonly number[])[]): Map<number, readonly [number, number]> {
  const out = new Map<number, readonly [number, number]>();
  if (atoms.reduce((n, a) => n + (drawnRoundMetal.has(a.el) ? 1 : 0), 0) < 2) return out;
  const by = new Map<string, { metals: readonly [number, number]; held: number[] }>();
  atoms.forEach((c, i) => {
    if (c.el !== "C") return;
    const on = around[i].filter((o) => atoms[o].el === "O").map((o) => around[o].filter((m) => drawnRoundMetal.has(atoms[m].el)));
    if (on.length !== 2 || on.some((ms) => ms.length !== 1) || on[0][0] === on[1][0]) return;
    const metals: readonly [number, number] = on[0][0] < on[1][0] ? [on[0][0], on[1][0]] : [on[1][0], on[0][0]];
    const key = metals.join("-");
    if (!by.has(key)) by.set(key, { metals, held: [] });
    by.get(key)!.held.push(i);
  });
  for (const { metals, held } of by.values()) if (held.length === 4) for (const c of held) out.set(c, metals);
  return out;
}

/**
 * The side of each double bond whose side Meno chooses (`doubleMode` unset or "auto"), by its index in `bonds`: +1, -1 or
 * undefined (centred). A bond whose side the chemist picked is not in it. A hydrogen bond closes no ring and is no neighbour
 * (perception/graph `ofTheStructure`): a double bond is drawn beside one as without it.
 */
export function doubleBondSides(atoms: readonly SideAtom[], bonds: readonly SideBond[], opts: SideOptions = {}): Map<number, 1 | -1 | undefined> {
  const out = new Map<number, 1 | -1 | undefined>();
  if (!bonds.some((b) => b.order === 2 && (b.doubleMode ?? "auto") === "auto")) return out;
  if (!bonds.every(ofTheStructure)) {
    const own = bonds.flatMap((b, i) => (ofTheStructure(b) ? [i] : []));
    return new Map([...doubleBondSides(atoms, own.map((i) => bonds[i]), opts)].map(([k, side]) => [own[k], side]));
  }
  // A ring's double bond goes inside the ring - an aromatic ring's into the ring that shows as aromatic by it, since fused rings
  // share a bond and it can go into only one of them (aromaticSides)
  const ringSide = ringSidesOf(
    atoms.length,
    bonds as readonly { a1: number; a2: number; order: number }[],
    atoms.map((a) => a.el),
    atoms.map((a) => a.charge ?? 0),
  );
  // each atom's neighbours, by the bonds in their order
  const around: number[][] = atoms.map(() => []);
  const bondsAt: number[][] = atoms.map(() => []);
  bonds.forEach((b, i) => {
    bondsAt[b.a1]?.push(i);
    if (b.a1 === b.a2) return;
    bondsAt[b.a2]?.push(i);
    around[b.a1]?.push(b.a2);
    around[b.a2]?.push(b.a1);
  });
  // (the atoms other than H a group holds: all that is reached from `from` not through `end`)
  const seen = new Int32Array(atoms.length); // (in which going through an atom was reached last)
  let going = 0;
  const weight = (from: number, end: number) => {
    seen[end] = seen[from] = ++going;
    let n = 0;
    for (const todo = [from]; todo.length; ) {
      const v = todo.pop()!;
      if (atoms[v].el !== "H") n++;
      for (const w of around[v]) {
        if (seen[w] === going) continue;
        seen[w] = going;
        todo.push(w);
      }
    }
    return n;
  };
  const four = heldByFour(atoms, around);
  bonds.forEach((b, i) => {
    if (b.order !== 2 || (b.doubleMode ?? "auto") !== "auto") return;
    const p1 = atoms[b.a1];
    const p2 = atoms[b.a2];
    if (!p1 || !p2) return;
    const axis = sub(p2, p1);
    const L0 = ownMath.hypot(axis.x, axis.y);
    const dir = L0 > 1e-9 ? { x: axis.x / L0, y: axis.y / L0 } : { x: 1, y: 0 };
    const n = { x: -dir.y, y: dir.x }; // +n: the left
    // (one of four carboxylates on two metals: away from the middle of the two)
    const metals = atoms[b.a1].el === "O" ? four.get(b.a2) : atoms[b.a2].el === "O" ? four.get(b.a1) : undefined;
    if (metals) {
      const [m, o] = metals.map((k) => atoms[k]);
      const toward = dot(sub({ x: (m.x + o.x) / 2, y: (m.y + o.y) / 2 }, { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }), n);
      if (Math.abs(toward) > 1e-9) {
        out.set(i, toward > 0 ? -1 : 1);
        return;
      }
    }
    const ring = ringSide.get(i);
    if (ring) {
      const c = ring.reduce((acc, k) => ({ x: acc.x + atoms[k].x / ring.length, y: acc.y + atoms[k].y / ring.length }), { x: 0, y: 0 });
      const toward = dot(sub(c, { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }), n);
      if (Math.abs(toward) > 1e-9) {
        out.set(i, toward > 0 ? 1 : -1);
        return;
      }
    }
    // its neighbours at each end, by the other bonds there
    const others = (end: number) => bondsAt[end].filter((k) => k !== i).map((k) => (bonds[k].a1 === end ? bonds[k].a2 : bonds[k].a1));
    const neigh1 = others(b.a1);
    const neigh2 = others(b.a2);
    // A double bond into an atom it runs straight through - an allene's, a ketene's or a carbodiimide's middle - has its lines
    // either side of the line they make, as the next one does: not one to a side, which reads as a bend
    const straightOn = (end: number, list: number[], along: V) => list.length === 1 && dot(unit(sub(atoms[list[0]], atoms[end])), along) > ownMath.cos((2 * Math.PI) / 180);
    if (straightOn(b.a1, neigh1, { x: -dir.x, y: -dir.y }) || straightOn(b.a2, neigh2, dir)) {
      out.set(i, undefined);
      return;
    }
    // Ignore neighbours near the axis, so a small nudge does not flip the side
    const EPS = Math.max(1e-4, L0 * (opts.doubleSideThreshold ?? 0.06));
    const sideOf = (from: V, o: number) => {
      const s = dot(sub(atoms[o], from), n);
      return s > EPS ? 1 : s < -EPS ? -1 : 0;
    };
    const ends = [
      { at: b.a1, from: p1, list: neigh1.map((o) => ({ o, side: sideOf(p1, o) })).filter((x) => x.side !== 0) },
      { at: b.a2, from: p2, list: neigh2.map((o) => ({ o, side: sideOf(p2, o) })).filter((x) => x.side !== 0) },
    ];
    let plus = 0;
    let minus = 0;
    for (const e of ends) for (const x of e.list) x.side > 0 ? plus++ : minus++;
    let sgn: 1 | -1 | undefined = plus === minus ? undefined : plus > minus ? 1 : -1;
    if (plus === minus && plus > 0 && ends.every((e) => e.list.length > 0)) {
      // as many each side, at both ends (GR-1.10.3, GR-1.10.4): centred where each end's two groups are alike; else the side
      // whose groups are larger; else the lower side
      const pairsAlike =
        ends.every((e) => e.list.length === 2) &&
        (() => {
          const cls = classesOf(atoms, bonds);
          return ends.every((e) => cls[e.list[0].o] === cls[e.list[1].o]);
        })();
      if (!pairsAlike) {
        let w = 0;
        for (const e of ends) for (const x of e.list) w += x.side * weight(x.o, e.at);
        // (lower on the page, y up: +n points down where the bond runs right to left; upright, the right side)
        const lower: 1 | -1 = Math.abs(dir.x) > 1e-6 ? (dir.x < 0 ? 1 : -1) : dir.y < 0 ? 1 : -1;
        sgn = w > 0 ? 1 : w < 0 ? -1 : lower;
      }
    }
    if (sgn != null) {
      // A bond leaning in along the double bond, close beside where the second line would run, leaves no room for it. Only one
      // leaning along it: a bond leaving backwards, however close to straight on, is nowhere near the second line.
      const clearance = (side: number) => {
        let worst = Math.PI;
        for (const [from, list, along] of [
          [p1, neigh1, dir],
          [p2, neigh2, { x: -dir.x, y: -dir.y }],
        ] as [V, number[], V][]) {
          for (const o of list) {
            const v = unit(sub(atoms[o], from));
            if (dot(v, n) * side <= 0) continue;
            worst = Math.min(worst, ownMath.acos(Math.max(-1, Math.min(1, dot(v, along)))));
          }
        }
        return worst;
      };
      const CROWDED = ((opts.doubleCrowdingDeg ?? 45) * Math.PI) / 180;
      const here = clearance(sgn);
      const there = clearance(-sgn);
      if (here < CROWDED && there > here) sgn = sgn === 1 ? -1 : 1;
    }
    out.set(i, sgn);
  });
  return out;
}
