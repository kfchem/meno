/**
 * A molecule in 3D on its way to being another of the same compound (docs/PRESENTING.md, *One thing becoming another*): the two laid
 * over each other as they lie best (utils/laidOver3d), each atom goes straight to where it is in the other, while the molecule turns,
 * goes and grows to how the other lies, and takes on its look. Each of the two is drawn so, by what draws it on the page, its atoms
 * where they are by then - the same picture of both, but for what each says and shows of itself, which goes over with it -; its bonds
 * are its own all the way. Two of other compounds have no such way. Pure.
 */
import * as THREE from "three";
import type { Style3D } from "../../../../lib/chem/style3d";
import type { Molecule3D, Turn3D } from "../store/types";
import { laidOver, type LaidOver } from "../utils/laidOver3d";
import { frameOf, heightOf, lookOf, magnifiedOf, solidOf, WORLD_PER_ANGSTROM } from "../utils/molecule3d";

/** A molecule as it is shown: in which of its frames, and how it is turned. */
export type Shown3D = { m: Molecule3D; frame?: number; turn?: Turn3D };
type Vec3 = { x: number; y: number; z: number };

/** How one of the two goes: the other's atoms, in its own order and about its own axes; and where it lies, how it is turned, how large it is and how far in its second look (0 to 1), first and last. */
type Way3D = { places: Float32Array; at: [Vec3, Vec3]; turn: [THREE.Quaternion, THREE.Quaternion]; size: [number, number]; fill: [number, number] };
export type WayOfTwo = readonly [Way3D, Way3D];

/** A molecule on its way, as it is drawn: how far its atoms are from their own places to the other's (`off`, 0 to 1); where it lies, how it is turned, how large it is and how far in its second look. */
export type OnItsWay = { places: Float32Array; off: number; at: Vec3; turn: THREE.Quaternion; size: number; fill: number };

/** What two shapes laid over each other come to, by the places of the two: a molecule's frame is one list, kept. */
const known = new WeakMap<Float32Array, WeakMap<Float32Array, LaidOver | null>>();

function laid(a: { m: Molecule3D; places: Float32Array }, b: { m: Molecule3D; places: Float32Array }): LaidOver | null {
  let by = known.get(a.places);
  if (!by) known.set(a.places, (by = new WeakMap()));
  let over = by.get(b.places);
  if (over === undefined) {
    const inAngstroms = ({ m, places }: typeof a) => ({ atoms: m.atoms, bonds: m.bonds, stereo: m.stereo, places: Array.from(places, (x) => x / WORLD_PER_ANGSTROM) });
    by.set(b.places, (over = laidOver(inAngstroms(a), inAngstroms(b))));
  }
  return over;
}

/** The atoms at `places`, each taken by `turn`, in the order `of` (which of them the k-th is). */
function taken(places: Float32Array, of: readonly number[], turn: THREE.Quaternion): Float32Array {
  const out = new Float32Array(3 * of.length);
  const v = new THREE.Vector3();
  of.forEach((j, i) => v.fromArray(places, 3 * j).applyQuaternion(turn).toArray(out, 3 * i));
  return out;
}

/** How two molecules go, the one to the other, each lying as far from `from` as it does from the page's own middle; none, where they are not of one compound. */
export function wayBetween(a: Shown3D, b: Shown3D, style: Style3D, from: readonly [{ x: number; y: number }, { x: number; y: number }] = [{ x: 0, y: 0 }, { x: 0, y: 0 }]): WayOfTwo | null {
  const [p, q] = [a, b].map(({ m, frame, turn }, i) => {
    const solid = solidOf(m, style);
    const look = lookOf(m);
    return {
      m,
      places: solid.frames[frameOf(solid, frame)],
      at: { x: m.at.x - from[i].x, y: m.at.y - from[i].y, z: heightOf(m, solid, look) },
      turn: turn ? new THREE.Quaternion(...turn) : new THREE.Quaternion(),
      size: magnifiedOf(m),
      fill: look === "secondary" ? 1 : 0,
    };
  });
  const over = laid(p, q);
  if (!over) return null;
  const back = over.turn.clone().invert();
  const whose = new Array<number>(over.to.length);
  over.to.forEach((j, i) => (whose[j] = i));
  const both = { at: [p.at, q.at] as [Vec3, Vec3], size: [p.size, q.size] as [number, number], fill: [p.fill, q.fill] as [number, number] };
  return [
    { ...both, places: taken(q.places, over.to, over.turn), turn: [p.turn, q.turn.clone().multiply(back)] },
    { ...both, places: taken(p.places, whose, back), turn: [p.turn.clone().multiply(over.turn), q.turn] },
  ];
}

/** The one of the two (`side`) `u` of the way (0 to 1) from the first to the second. */
export function onItsWay(ways: WayOfTwo, side: 0 | 1, u: number): OnItsWay {
  const { places, at, turn, size, fill } = ways[side];
  const between = (p: number, q: number) => (u <= 0 ? p : u >= 1 ? q : p + (q - p) * u);
  return {
    places,
    off: side ? 1 - u : u,
    at: { x: between(at[0].x, at[1].x), y: between(at[0].y, at[1].y), z: between(at[0].z, at[1].z) },
    turn: turn[0].clone().slerp(turn[1], u),
    size: size[0] === size[1] ? size[0] : Math.exp(between(Math.log(size[0]), Math.log(size[1]))),
    fill: between(fill[0], fill[1]),
  };
}
