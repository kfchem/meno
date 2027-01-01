import { knownOf, speciesOf, type WrittenAtom, type WrittenMolecule } from "../../../../lib/io/writers";
import type { Known } from "../../../../lib/options";
import type { Carried3D } from "../store/types";
import { STYLE_3D, type Style3D } from "../../../../lib/chem/style3d";
import { bondsAt, heightOf, lookOf, solidOf, WORLD_PER_ANGSTROM } from "./molecule3d";
import { isSkeleton } from "./completeness";
import { writtenTogether } from "./superposition3d";

/** A molecule in 3D's atoms' places in one of its frames, where its file had them, in ångströms: x, y, z of each. */
function frameXyz(m: Carried3D, frame = 0): number[] {
  const n = m.atoms.length;
  const first = m.atoms.flatMap((a) => [a.x, a.y, a.z]);
  const frames = [first, ...(m.frames ?? []).filter((f) => f.length === 3 * n)];
  return frames[Math.min(Math.max(0, Math.round(frame)), frames.length - 1)] ?? first;
}

/** `v` turned by the quaternion `q` (x, y, z, w), in full precision. */
function turned([qx, qy, qz, qw]: readonly number[], [vx, vy, vz]: readonly number[]): [number, number, number] {
  // t = 2 (q × v); v' = v + w t + q × t
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [vx + qw * tx + (qy * tz - qz * ty), vy + qw * ty + (qz * tx - qx * tz), vz + qw * tz + (qx * ty - qy * tx)];
}

/** A file's name without its extension: what a molecule read from it is called. */
const stem = (name: string) => name.replace(/\.[^.]*$/, "");

/**
 * A molecule in 3D's atoms as a writer is given them, in ångströms, in one
 * of its frames: where its file had them; or - `placed`, one of several
 * written as one system - as it stands on the page, about its centre in
 * that frame, turned as it is seen, where on the page and how high, its
 * file's ångströms kept (superposed structures: given as `writtenTogether`
 * has them). With what its atoms carry.
 */
export function writtenAtoms(m: Carried3D, frame: number | undefined, placed: boolean, style: Style3D = STYLE_3D): WrittenAtom[] {
  const xyz = frameXyz(m, frame);
  const n = m.atoms.length;
  const k = WORLD_PER_ANGSTROM;
  let place = (i: number): [number, number, number] => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]];
  if (placed) {
    // (as it stands: about its centre, turned, where on the page and how high - in ångströms)
    const c = [0, 0, 0];
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) c[j] += xyz[3 * i + j] / n;
    const height = heightOf(m, solidOf({ ...m, id: 0 }, style), lookOf(m)) / k;
    const q = m.turn ?? [0, 0, 0, 1];
    place = (i) => {
      const [x, y, z] = turned(q, [xyz[3 * i] - c[0], xyz[3 * i + 1] - c[1], xyz[3 * i + 2] - c[2]]);
      return [m.at.x / k + x, m.at.y / k + y, height + z];
    };
  }
  return m.atoms.map((a, i) => {
    const [x, y, z] = place(i);
    return {
      el: a.el,
      x,
      y,
      z,
      ...(a.charge ? { charge: a.charge } : {}),
      ...(a.isotope ? { isotope: a.isotope } : {}),
      ...(a.radical ? { radical: a.radical } : {}),
    };
  });
}

/**
 * Molecules in 3D as one molecule a writer is given (lib/io/writers
 * `WrittenMolecule`), in ångströms, each in the frame it shows, with the
 * bonds that frame has: one, where its file had it; several, one system,
 * as they stand on the page (`writtenAtoms`) - so that a complex put
 * together on the page is written as it was put together, and structures
 * superposed there lie on each other. Called by the name of the file each
 * came from.
 */
export function writtenOf(molecules: readonly Carried3D[], style: Style3D = STYLE_3D): WrittenMolecule {
  const atoms: WrittenAtom[] = [];
  const bonds: WrittenMolecule["bonds"] = [];
  for (const m of writtenTogether(molecules)) {
    const first = atoms.length;
    for (const a of writtenAtoms(m, m.frame, molecules.length > 1, style)) atoms.push(a);
    for (const b of bondsAt(m, m.frame)) bonds.push({ a1: first + b.a1, a2: first + b.a2, order: b.order });
  }
  const names = molecules.map((m) => (m.name ? stem(m.name) : "")).filter(Boolean);
  return { atoms, bonds, ...(names.length ? { name: [...new Set(names)].join(" + ") } : {}), ...(molecules.some(isSkeleton) ? { skeleton: true } : {}) };
}

/**
 * What Meno knows of molecules in 3D as one is written, which a writer's
 * options start from (lib/io/writers `knownOf`): its charge and spin
 * multiplicity as its atoms say them - or, one molecule read from a
 * calculation, as that calculation said them, the state it was in there
 * (an output's atoms carry no charges of their own) - and its name.
 */
export function knownOfMolecules(molecules: readonly Carried3D[], style?: Style3D): Partial<Record<Known, string | number>> {
  const written = writtenOf(molecules, style);
  // (one molecule read from a calculation: the state it was in there - Meno's one rule)
  const species = speciesOf(written, molecules.length === 1 ? molecules[0].calc : undefined);
  // (a skeleton: no charge or spin to start from - lib/chem/skeleton)
  const { charge: _charge, multiplicity: _multiplicity, ...rest } = knownOf(written);
  return species ? { ...rest, charge: species.charge, multiplicity: species.multiplicity } : rest;
}
