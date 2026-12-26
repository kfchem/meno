/**
 * An entry in 3D as a row a step asks about (docs/WORKFLOWS.md, *A step
 * that asks*; workflow/asked): what it is known by, and as the card draws
 * it.
 */
import type { EntryStereo } from "../../../../lib/entry";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Model } from "../store/types";
import { principalTurn } from "../utils/align3d";
import type { Open } from "./asked";
import { keyOf } from "./configurations";
import { hash, type SetEntry } from "./entries";

type Entry = Pick<SetEntry, "atoms" | "bonds" | "xyz">;

/** What an entry in 3D is known by: its atoms, bonds and places - not the molecule on the page it is of, which a step before it that runs again makes anew -, so that an answer holds while the geometry is the same one. */
export function entryRow(e: Entry): string {
  const text = keyOf(e);
  return `3d-${hash(text).toString(36)}-${hash(text, 0x01000193).toString(36)}`;
}

/** The atoms of an entry the card draws, by their places in it: all but the hydrogens on carbon. */
function drawnPlaces(e: Entry): number[] {
  const onCarbon = new Set(e.bonds.flatMap((b) => [[b.a1, b.a2], [b.a2, b.a1]]).filter(([h, c]) => e.atoms[h].el === "H" && e.atoms[c].el === "C").map(([h]) => h));
  return e.atoms.flatMap((_a, i) => (onCarbon.has(i) ? [] : [i]));
}

/**
 * An entry as the card draws it: its own geometry seen from its broad side
 * (utils/align3d `principalTurn`), as lines and letters. No wedge is put on
 * it: which stereoisomer it is is what is not known.
 */
export function entryDrawn(e: Entry): Model {
  const places = drawnPlaces(e);
  const [x, y, z, w] = principalTurn(places.flatMap((i) => [0, 1, 2].map((k) => e.xyz[3 * i + k]))) ?? [0, 0, 0, 1];
  // (a point turned by a quaternion: its x and y alone)
  const seen = places.map((i) => {
    const [px, py, pz] = [0, 1, 2].map((k) => e.xyz[3 * i + k]);
    const [tx, ty, tz] = [2 * (y * pz - z * py), 2 * (z * px - x * pz), 2 * (x * py - y * px)];
    return { x: px + w * tx + y * tz - z * ty, y: py + w * ty + z * tx - x * tz };
  });
  const at = new Map(places.map((i, k) => [i, k]));
  const bonds = e.bonds.filter((b) => at.has(b.a1) && at.has(b.a2));
  const long = bonds.map((b) => Math.hypot(...[0, 1, 2].map((k) => e.xyz[3 * b.a1 + k] - e.xyz[3 * b.a2 + k])));
  const scale = long.length ? (NOMINAL_BOND_LENGTH * long.length) / long.reduce((sum, l) => sum + l, 0) : 1;
  return {
    atoms: places.map((i, k) => ({ id: k + 1, el: e.atoms[i].el, x: seen[k].x * scale, y: seen[k].y * scale, ...(e.atoms[i].charge ? { charge: e.atoms[i].charge } : {}) })),
    bonds: bonds.map((b, k) => ({ id: k + 1, a: at.get(b.a1)! + 1, b: at.get(b.a2)! + 1, order: b.order === 2 || b.order === 3 ? b.order : 1 })),
  } as Model;
}

/** What is open in an entry whose stereoisomer is not known, `why` in plain words: the centres and double bonds left unspecified, where it was perceived, by their places in its drawing (`entryDrawn`). Nothing to pick from. */
export function isomerOpen(e: Entry & { stereo?: EntryStereo }, why: string): Open {
  const at = new Map(drawnPlaces(e).map((i, k) => [i, k]));
  const open = e.stereo?.perceived ? e.stereo.elements.filter((el) => !el.specified).flatMap((el) => el.atoms) : [];
  const atoms = [...new Set(open.flatMap((i) => at.get(i) ?? []))].sort((p, q) => p - q);
  return { kind: "isomer", said: why, atoms, bonds: [], choices: [], every: 0 };
}
