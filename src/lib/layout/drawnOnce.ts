/**
 * The configuration a drawing shows, read once for one drawing (./drawn `readStereo`). One Clean-up asks it of the same structure some ten
 * times over - as it is drawn, as it is laid out, each compared with the other -, each time of a drawing made anew, its atoms and bonds
 * equal to the last one's: so it is kept by what the drawing says, not by the object that says it.
 *
 * For the page's own thread. The engine, which reads each of the many drawings it tries once, reads them itself.
 */
import { readStereo, type DrawnAtom, type DrawnBond, type DrawnStereo } from "./drawn";

/** How much of the drawings read is kept, in characters of what they say: some thousand structures of 30 atoms, the last asked for. */
export const KEPT_CHARACTERS = 4_000_000;

const kept = new Map<string, DrawnStereo>();
let characters = 0;

/** All a drawing says that a reading could turn on: every field of every atom and bond, a place's own sign of nought too, which an angle is taken by and JSON leaves out. */
function saidBy(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): string {
  const minus = atoms.flatMap((a, i) => [a.x, a.y, a.z].flatMap((v, k) => (Object.is(v, -0) ? [3 * i + k] : [])));
  return JSON.stringify([atoms, bonds, minus]);
}

/** The reading for one who asks: maps and lists of its own, so that what one does with them is not read by the next. */
const own = (r: DrawnStereo): DrawnStereo => ({ tetra: new Map(r.tetra), cisTrans: new Map(r.cisTrans), axes: [...r.axes], cumulated: [...r.cumulated] });

/** `readStereo` of a drawing, read once as long as the drawing says the same. */
export function readStereoOnce(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): DrawnStereo {
  const said = saidBy(atoms, bonds);
  const was = kept.get(said);
  // (the last asked for kept longest)
  if (was) kept.delete(said);
  else characters += said.length;
  const read = was ?? readStereo(atoms, bonds);
  kept.set(said, read);
  for (const oldest of kept.keys()) {
    if (characters <= KEPT_CHARACTERS || oldest === said) break;
    kept.delete(oldest);
    characters -= oldest.length;
  }
  return own(read);
}
