/**
 * Axial and equatorial at the atoms of a cage drawn in perspective: which word, if either, is right for a group at each place an atom of it
 * leaves free, told by the forms its rings take in the core's own solid (./embed, ./ringShape) and by whether one of them is drawn as a chair.
 *
 * - The words belong to a chair (Pure Appl. Chem. 1996, 68, 2193: the bonds of the chair form of cyclohexane and of other saturated six-membered
 *   rings). So a word is given only where every six-membered ring through the atom (../facts `everyRing`) is a chair in the solid, and is
 *   drawn as that same chair, each atom above or below its ring as the solid has it. One ring a boat (its places are bowsprit and flagpole at
 *   two atoms, and have no name at the other four), a twist-boat, flat or otherwise puckered: no word at any atom of it. An atom in no such
 *   ring has none either: norbornane's rings are of five, and the boat they make between them is no chair; cubane's are of four.
 * - A word is said of a ring the reader of the page sees to be a chair: one ring through the atom at least is drawn lying, as a chair a
 *   chemist knows at sight (./recognise `sixRingDrawn`). Where every one is drawn flat, or as a chair stood on its end, the picture shows no
 *   axis for a bond to be along, and nothing is said, chairs though they are in the solid: at the top CH of adamantane, on the ring drawn
 *   flat at the back and not on the lying chair, and at the CH2s of that ring in homoadamantane.
 * - A place is axial to a chair within `AXIAL_WITHIN` of the ring's axis, equatorial within `AXIAL_WITHIN` of its middle plane, and neither
 *   between the two. Every chair through the atom must give the place one word: at a CH2 of adamantane each place is axial to one chair
 *   and equatorial to the other, and none is said; at a CH its one place is equatorial to all three.
 * - No word at an atom of a double or triple bond, at one with no place left, nor at one with a wedge narrow at it: the reader takes its
 *   configuration from its wedges, whatever place a group is drawn towards.
 *
 * Which place a bond drawn out of the atom takes is the reader's rule (../stereo/from2d `volumeInSpace`): the place seen nearest the way it
 * is drawn, and with a group at the atom already, the two of them the way that fits both best. Drawn about half way between the two places,
 * or where they are seen close together, no word: the picture does not say which.
 */
import { factsOf } from "../facts";
import { ofTheStructure } from "../graph";
import { freeCorners } from "../stereo/senses";
import { fitsRead, type CageFit, type DrawnAtom, type DrawnBond } from "../stereo/from2d";
import { cageFits } from "./cageFit";
import { sixRingDrawn } from "./recognise";
import { heights, ringShape } from "./ringShape";
import * as ownMath from "../../../ownMath";

type Vec3 = [number, number, number];

export type CageWord = "axial" | "equatorial";

/** What the atom of a cage leaves free: each place's direction on the page and its word, and the ways the groups it has already are drawn. */
export type FreeOfCage = { places: { way: { x: number; y: number }; word: CageWord | null }[]; groups: { x: number; y: number }[] };

/**
 * How far from a chair's axis a place is still axial, and from its middle plane still equatorial; the 10 degrees between are neither. A true
 * chair's are at 0 and 19.5 degrees; a chair opened by a longer bridge has its equatorial places at up to 40 (homoadamantane's CH beside the
 * two-carbon bridge at 38), and no axial one more than 25 from the axis was met.
 */
export const AXIAL_WITHIN = (40 * Math.PI) / 180;

/** How near half way between two places a bond may be drawn before it says neither (as ../stereo/from2d reads a group of a chair on its own). */
export const HALF_WAY = (12 * Math.PI) / 180;

const sub = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const unit = (p: Vec3): Vec3 => {
  const l = ownMath.hypotOf(p) || 1;
  return [p[0] / l, p[1] / l, p[2] / l];
};

/** The axis of a ring as its solid has it: the normal of the plane its atoms go round. */
function axisOf(ring: readonly Vec3[]): Vec3 {
  const n = ring.length;
  const c = [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / n) as Vec3;
  let axis: Vec3 = [0, 0, 0];
  ring.forEach((p, i) => {
    const [u, v] = [sub(p, c), sub(ring[(i + 1) % n], c)];
    axis = [axis[0] + u[1] * v[2] - u[2] * v[1], axis[1] + u[2] * v[0] - u[0] * v[2], axis[2] + u[0] * v[1] - u[1] * v[0]];
  });
  return unit(axis);
}

/**
 * What each atom of a cage in perspective leaves free (this file's header), by atom, `fits` the solid each is read against (../stereo/from2d
 * `fitsRead`). None for an atom in no such cage, nor for one whose chairs the drawing shows otherwise than the solid has them.
 */
export function freeOfCage(
  atoms: readonly DrawnAtom[],
  bonds: readonly DrawnBond[],
  fits: ReadonlyMap<number, CageFit> = fitsRead(atoms, bonds, cageFits),
): Map<number, FreeOfCage> {
  const out = new Map<number, FreeOfCage>();
  // (a hydrogen bond drawn is no bond of a cage: two between two cages make them no one system)
  if (!bonds.every(ofTheStructure)) return freeOfCage(atoms, bonds.filter(ofTheStructure), fits);
  const facts = factsOf({ atoms: atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs })), bonds });
  const neighbours = facts.around;
  const orderOf = (a: number, b: number) => bonds[facts.bondBetween(a, b)].order;
  const bondIndex = new Map(bonds.map(({ a, b }): [string, number] => [a < b ? `${a},${b}` : `${b},${a}`, facts.bondBetween(a, b)]));
  const drawn = (a: number): Vec3 => [atoms[a].x, atoms[a].y, atoms[a].z!];
  for (const fit of new Set(fits.values())) {
    const at = (a: number) => fit.solid.get(a)!;
    const system = facts.ringSystems.findIndex((sys) => fit.solid.has(sys.atoms[0]));
    const rings = facts.everyRing(system).filter((ring) => ring.length === 6).map((ring) => {
      // (the chair the solid has is the chair drawn: each atom on the same side of the ring in the drawing as in the solid seen the way it is
      //  drawn - mirrored, where that is the nearer picture of a solid that is its own mirror image)
      const seen = heights(ring.map((a) => fit.map(at(a))));
      return {
        ring,
        chair: ringShape({ bonds, bondIndex }, ring, at).kind === "chair",
        asDrawn: heights(ring.map(drawn)).every((h, i) => h * seen[i] > 0),
        known: sixRingDrawn(ring.map((a) => atoms[a])) === "lying chair",
        axis: axisOf(ring.map(at)),
      };
    });
    for (const c of fit.solid.keys()) {
      const inCage = neighbours[c].filter((n) => fit.solid.has(n));
      const others = neighbours[c].filter((n) => !fit.solid.has(n));
      const mine = rings.filter((r) => r.ring.includes(c));
      const saturated = neighbours[c].every((n) => orderOf(c, n) === 1);
      const wedged = bonds.some((b) => b.wedge?.narrow === c);
      const open = saturated && !wedged && inCage.length >= 2 && inCage.length + others.length <= 3;
      const chairs = open && mine.length > 0 && mine.every((r) => r.chair);
      // (every ring a chair, and one of them not drawn so: this solid is not what is drawn there, and says nothing of it)
      if (chairs && !mine.every((r) => r.asDrawn)) continue;
      // (chairs all, and none of them drawn as one a chemist knows at sight: places, and no word for them)
      const told = chairs && mine.some((r) => r.known);
      const places = (open ? freeCorners(inCage.map((n) => unit(sub(at(n), at(c))))) : []).map((way) => {
        const [x, y] = fit.map(way);
        const words = new Set(told ? mine.map((r) => wordOf(way, r.axis)) : [null]);
        return { way: { x, y }, word: words.size === 1 ? [...words][0] : null };
      });
      out.set(c, { places, groups: others.map((n) => ({ x: atoms[n].x - atoms[c].x, y: atoms[n].y - atoms[c].y })) });
    }
  }
  return out;
}

/** The word of a place that lies along `way` from an atom of a chair whose axis is `axis`. */
function wordOf(way: Vec3, axis: Vec3): CageWord | null {
  const up = Math.abs(dot(way, axis));
  if (up >= ownMath.cos(AXIAL_WITHIN)) return "axial";
  return up <= ownMath.sin(AXIAL_WITHIN) ? "equatorial" : null;
}

/** The word for a bond drawn `to` a point, from the atom: the place it takes by the reader's rule (this file's header), and none where the picture does not say which. */
export function wordToward({ places, groups }: FreeOfCage, to: { x: number; y: number }): CageWord | null {
  if (places.length === 1) return groups.length ? null : places[0].word;
  if (places.length !== 2) return null;
  const off = (d: { x: number; y: number }, k: number) => {
    const a = ownMath.atan2(d.y, d.x) - ownMath.atan2(places[k].way.y, places[k].way.x);
    return Math.abs(ownMath.atan2(ownMath.sin(a), ownMath.cos(a)));
  };
  const turned = (k: number) => ownMath.cos(off(to, k)) + (groups.length ? ownMath.cos(off(groups[0], 1 - k)) : 0);
  const apart = (k: number) => off(to, k) + (groups.length ? off(groups[0], 1 - k) : 0);
  if (Math.abs(apart(0) - apart(1)) < 2 * HALF_WAY) return null;
  return places[turned(0) >= turned(1) ? 0 : 1].word;
}
