/**
 * Places for a structure's atoms from the distances its bonds allow, every configuration asked of it held: the first half of a
 * structure in 3D, which needs no force field. A try draws a distance for each two atoms between their bounds, finds places in four
 * dimensions (./embed), and brings them inside the bounds with the volumes asked (./errorFunction), the fourth dimension pressed out;
 * then what it made is read back by Meno's own readers (./stereoHeld). One that is not what was asked starts again, from places at random,
 * a few times; then it is thrown away, and counted by why.
 * What it gives is a start for a force field: right by every configuration, its lengths and angles near the caller's, its turns
 * wherever the distances drawn put them.
 *
 * Pure, and no worker made: `tries` hands back after every try, so that whoever runs it can stop between two; a try is made from the
 * seed, the draw and its own index alone (`tryAt`), so that they can be dealt out in any way and come out the same.
 */
import { smoothedBounds, type Reference } from "./bounds";
import { drawDistances, placesFrom } from "./embed";
import { errorOf, farthestOut, termsOf, type Terms } from "./errorFunction";
import { minimise, type Limits } from "./minimise";
import { streamOf, type Random } from "./random";
import { shapeOf, type Structure3d } from "./shape";
import type { Bounds } from "./smooth";
import { readerOf, volumesOf, type Misread } from "./stereoHeld";

/** A structure made ready: all that every try of it reads. */
export type Ready = { bounds: Bounds; loosened: number; terms: Terms; misread: (xyz: Float64Array) => Misread | null };

/** Why a try is thrown away: distances that could not all be brought within their bounds, or a configuration read otherwise than asked. */
export type Thrown = "distances" | Misread;

/** Where a try starts: from places the distances drawn give, or from places drawn at random, where those came to nothing. */
export type Start = "distances" | "random";

/** One try: its places, x, y, z for each atom, or why it is thrown away; and which start that is of, its last. */
export type Try = { index: number; start: Start } & ({ places: Float64Array; thrown?: undefined } | { places?: undefined; thrown: Thrown });

/** Of how many tries, how many were given, how many of those from places at random, and why the others were not. */
export type Counts = { tried: number; given: number; random: number; thrown: Partial<Record<Thrown, number>> };

/** How the fourth dimension is pressed out: how hard its coordinate is weighed, one minimisation after another - at first hardly, for the centres to turn over in it. */
const FOURTH: readonly number[] = [0.02, 0.5, 5];
const IN_FOUR: Limits = { steps: 150, gradient: 1e-2, value: 1e-3 };
const IN_THREE: Limits = { steps: 400, gradient: 1e-4, value: 1e-7 };
/**
 * How often a try starts from places at random, at most, where its distances' places came to nothing. A cage's two bridgeheads can come out
 * of the distances one right and one wrong, each held where it is by the other: some one in ten of bicyclo[2.2.2]octane's, four of
 * triptycene's. Places at random come out so no more seldom, but each time anew.
 */
const RANDOM_MOST = 5;
/** The farthest a distance may be left out of its bounds, in angstroms. */
export const OUT_MOST = 0.25;

/** `structure` made ready for its tries, or why none can be made: `bounds`, its lengths and angles fit no places whatever the slack. */
export function readyFor(structure: Structure3d, ref: Reference): Ready | { refused: "bounds" } {
  if (structure.atoms.some((a) => a.hs)) throw new Error("A structure is given places with every hydrogen an atom of it.");
  const shape = shapeOf(structure);
  const found = smoothedBounds(structure, shape, ref);
  if (!found) return { refused: "bounds" };
  return { ...found, terms: termsOf(found.bounds, volumesOf(structure, shape, ref)), misread: readerOf(structure, shape) };
}

/** `four`, or its mirror image where that is nearer the volumes asked: distances are the same for both, so which of the two they gave is chance. */
function nearerHand(terms: Terms, four: Float64Array): Float64Array {
  const mirrored = four.map((x, k) => (k % 4 === 0 ? -x : x));
  const [error, g] = [errorOf(terms, 4), new Float64Array(four.length)];
  return error(mirrored, g) < error(four, g) ? mirrored : four;
}

/**
 * Places at random in four dimensions, in a box as wide as two atoms may be apart in the mean: a start that the distances' own places have
 * no part in (D. C. Spellmeyer, A. K. Wong, M. J. Bower, J. M. Blaney, J. Mol. Graphics Modell. 1997, 15, 18-36).
 */
function placesAtRandom({ n, upper }: Bounds, random: Random): Float64Array {
  const wide = upper.reduce((sum, u) => sum + u, 0) / Math.max(1, n * (n - 1));
  return new Float64Array(4 * n).map(() => wide * (random() - 0.5));
}

/** Places in three dimensions from a start in four: brought within the bounds and volumes, the fourth dimension pressed out. */
function settled(terms: Terms, start: Float64Array): Float64Array {
  const { n } = terms;
  const four = nearerHand(terms, start);
  for (const weight of FOURTH) minimise(errorOf(terms, 4, weight), four, IN_FOUR);
  const places = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) places[3 * i + d] = four[4 * i + d];
  minimise(errorOf(terms, 3), places, IN_THREE);
  return places;
}

/** Try `index` of `draw` from `seed`: the same places however many others are made, and whoever makes them. */
export function tryAt({ bounds, terms, misread }: Ready, seed: number, draw: number, index: number): Try {
  const random = streamOf(seed, draw, index);
  for (let again = 0; ; again++) {
    const start = again ? "random" : "distances";
    const places = settled(terms, again ? placesAtRandom(bounds, random) : placesFrom(drawDistances(bounds, random), bounds.n, 4, random));
    const thrown = misread(places) ?? (farthestOut(terms, places) > OUT_MOST ? "distances" : null);
    if (!thrown) return { index, start, places };
    if (again === RANDOM_MOST) return { index, start, thrown };
  }
}

/**
 * Tries of `draw` from `seed`, one after another from index `first`, until `wanted` are given or `most` have been made; the counts at the
 * end. Each is handed back as it is made, thrown away or not, so that the caller can stop after any.
 */
export function* tries(ready: Ready, { seed, draw = 0, first = 0, wanted, most }: { seed: number; draw?: number; first?: number; wanted: number; most: number }): Generator<Try, Counts, void> {
  const counts: Counts = { tried: 0, given: 0, random: 0, thrown: {} };
  while (counts.given < wanted && counts.tried < most) {
    const made = tryAt(ready, seed, draw, first + counts.tried++);
    if (made.places) {
      counts.given++;
      if (made.start === "random") counts.random++;
    } else counts.thrown[made.thrown] = (counts.thrown[made.thrown] ?? 0) + 1;
    yield made;
  }
  return counts;
}
