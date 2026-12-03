/**
 * Sugars drawn as chairs (docs/LAYOUT-2D.md, *Sugars and nucleosides*): where every sugar unit of a structure is one whose chair is known
 * (the core's `knownChair`) and every sugar chain of it is free, each unit is a level chair - C1 at the right-hand end, the ring O at the
 * back right, C2 and C3 in front, C4 at the left-hand end, the ring numbered clockwise as seen from above - in the chair the core names;
 * otherwise none is, and every unit is drawn flat (one kind per structure). The places are the core's own pictures of a chair
 * (perception/projection: `drawn`), so that the tools find every unit drawn so a chair of theirs.
 *
 * Each unit is handed to the engine as a ring system laid out already - its places, its depth, and where each group goes: on its axial or
 * equatorial place, as the chair puts it - held level and never turned: a unit hung from another by its glycosidic atom is only moved,
 * so that the atom sits one bond from each of the two places it has. What is not a ring goes by the general rules. Then each link is
 * bent and each group turned clear of the labels it meets, in the one place that does so for every chair of a sugar (./chairTurns).
 */
import { knownChair, sideOnPicture, type ChairWay } from "../chem/perception/chairChoice";
import { chair, flipped } from "../chem/perception/projection/solids";
import { drawn } from "../chem/perception/projection/views";
import type { Point } from "./geometry";
import type { Molecule } from "./perceive";

/** A unit laid out as a chair: its ring's atoms' places and depth, where each of their groups goes, and the groups on a wavy bond. */
export type ChairLaid = { pos: Map<number, Point>; depth: Map<number, number>; hints: Map<number, Map<number, Point>>; wavy: [number, number][] };

/**
 * Whether the sugars of `mol` are drawn as chairs: each unit's ring system laid out as its chair, by the system's index; none where they
 * are drawn flat.
 */
export function sugarChairs(mol: Molecule): Map<number, ChairLaid> | null {
  const { units, chains } = mol.sugars;
  if (!units.length) return null;
  // (a chain on an aglycone - a glycoside of a steroid, a macrolide's sugars - is drawn flat: the one place a chain's being free is asked)
  if (!chains.every((c) => c.free)) return null;
  const out = new Map<number, ChairLaid>();
  for (const unit of units) {
    const known = knownChair(mol.input, unit);
    if (!known) return null;
    const laid = unitOnChair(unit.atoms, known.way);
    if (!laid) return null;
    const system = mol.systemOf[unit.c1];
    // (a unit with a star or a metal in its system is none of these)
    if (system < 0 || mol.systems[system].atoms.length !== unit.atoms.length) return null;
    out.set(system, laid);
  }
  return out;
}

/**
 * The chair a unit is drawn as: of the core's four pictures of a chair and every way round of the ring on each, the one that is the chair
 * `way` names, C1 at the right-hand end and C4 at the left, the ring O behind C2 and right of the ring's middle, the ring numbered clockwise
 * as seen. `ring`: C1 first, the ring O last.
 */
export function unitOnChair(ring: readonly number[], way: ChairWay): ChairLaid | null {
  for (const flip of [false, true]) {
    for (const form of [1, 0] as const) {
      const solid = flip ? flipped(chair()) : chair();
      const d = drawn(solid, form);
      if (!d) continue;
      for (let turn = 0; turn < 6; turn++) {
        for (const dir of [1, -1]) {
          const k = ring.map((_, i) => (turn + dir * i + 6) % 6);
          const p = k.map((j) => d.atoms[j]);
          const axial0 = d.free.find((f) => f.free.at === k[0] && f.free.kind === "axial")!;
          if (sideOnPicture(p, axial0) !== way.side) continue;
          const xs = p.map((q) => q.x);
          const mx = xs.reduce((s, v) => s + v, 0) / 6;
          const my = p.reduce((s, q) => s + q.y, 0) / 6;
          const right = p[0].x >= Math.max(...xs) - 1e-9;
          const left = p[3].x <= Math.min(...xs) + 1e-9;
          const back = p[5].z < p[1].z && p[5].z < p[2].z && p[5].x > mx;
          // (clockwise as seen: the signed area of the ring, y up, negative)
          const area = p.reduce((s, q, i) => s + q.x * p[(i + 1) % 6].y - p[(i + 1) % 6].x * q.y, 0);
          if (!right || !left || !back || area >= 0) continue;
          const pos = new Map<number, Point>();
          const depth = new Map<number, number>();
          const hints = new Map<number, Map<number, Point>>();
          ring.forEach((a, i) => {
            const here = { x: p[i].x - mx, y: p[i].y - my };
            pos.set(a, here);
            depth.set(a, p[i].z);
            const on = way.places.get(a);
            const toward = new Map<number, Point>();
            for (const f of d.free.filter((f) => f.free.at === k[i])) {
              const group = f.free.kind === "axial" ? on?.ax : on?.eq;
              if (group != null && group >= 0) toward.set(group, { x: here.x + f.x, y: here.y + f.y });
            }
            if (toward.size) hints.set(a, toward);
          });
          const wavy = way.wavy.flatMap((g): [number, number][] => {
            const at = ring.find((a) => way.places.get(a)?.eq === g);
            return at != null ? [[at, g]] : [];
          });
          return { pos, depth, hints, wavy };
        }
      }
    }
  }
  return null;
}
