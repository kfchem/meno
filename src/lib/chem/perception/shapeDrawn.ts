/**
 * How the donors of a centre of five or six stand, as its wedges draw it (./polyhedral holds it): the forms IUPAC's recommendations on
 * drawing stereochemistry give an octahedron, a trigonal bipyramid and a square pyramid (Brecher, Pure Appl. Chem. 2006, 78, 1897: ST-2.9
 * to ST-2.11), each a list of bonds - where it points on the page, and whether it is plain, a solid wedge or a hashed one - in the order
 * of its shape's corners. A drawing is matched to them turned as it lies, and which bond is at which corner follows; the mirror image of a
 * drawing matches with the corners the other way round.
 *
 * Nothing is guessed: five or six plain bonds state no shape here, and wedges that are none of these forms, or lie between two that say
 * different things, state none.
 *
 * Pure.
 */
import { leastTurned, type Shape } from "./polyhedral";

/** A bond as it is drawn from the centre: its angle on the page, in degrees anticlockwise as the page is seen, and its kind - a wedge's by its narrow end at the centre; "other", which no form has: a wedge narrow at the donor, a wavy or a double bond. */
export type Spoke = { angle: number; kind: "plain" | "up" | "down" | "other" };

/** A form: its shape and, corner by corner, each bond's kind and its angle. Behind the page is hashed, in front of it solid. */
type Form = { name: string; shape: Shape; spokes: readonly (readonly [Spoke["kind"], number])[] };

const FORMS: readonly Form[] = [
  // (ST-2.11: an upright line, two hashed bonds above and two solid below - upside down, the same turned)
  { name: "octahedron", shape: "OC-6", spokes: [["plain", 90], ["plain", 270], ["up", 330], ["down", 30], ["down", 150], ["up", 210]] },
  // (down the threefold axis: solid and hashed in turn)
  { name: "octahedron down its threefold axis", shape: "OC-6", spokes: [["up", 90], ["down", 270], ["up", 210], ["up", 330], ["down", 30], ["down", 150]] },
  // (a plain cross in the page, a solid and a hashed wedge in one line)
  { name: "octahedron, four of it in the page", shape: "OC-6", spokes: [["up", 45], ["down", 225], ["plain", 0], ["plain", 90], ["plain", 180], ["plain", 270]] },
  // (ST-2.9: the axis upright and one bond at right angles to it in the page, a hashed and a solid one opposite - seen from above, from below)
  { name: "bipyramid", shape: "TBPY-5", spokes: [["plain", 90], ["plain", 270], ["plain", 0], ["down", 150], ["up", 210]] },
  { name: "bipyramid", shape: "TBPY-5", spokes: [["plain", 90], ["plain", 270], ["plain", 0], ["down", 210], ["up", 150]] },
  // (down its axis: three plain bonds evenly round, the axis a solid and a hashed wedge in one line)
  { name: "bipyramid down its axis", shape: "TBPY-5", spokes: [["up", 0], ["down", 180], ["plain", 90], ["plain", 210], ["plain", 330]] },
  { name: "bipyramid down its axis", shape: "TBPY-5", spokes: [["up", 180], ["down", 0], ["plain", 90], ["plain", 210], ["plain", 330]] },
  // (ST-2.10: the apex upright, two solid and two hashed bonds - the base level with the centre, or below it; seen from above, from below)
  { name: "square pyramid", shape: "SPY-5", spokes: [["plain", 90], ["up", 330], ["down", 30], ["down", 150], ["up", 210]] },
  { name: "square pyramid", shape: "SPY-5", spokes: [["plain", 90], ["up", 30], ["down", 330], ["down", 210], ["up", 150]] },
  { name: "square pyramid", shape: "SPY-5", spokes: [["plain", 90], ["up", 300], ["down", 345], ["down", 195], ["up", 240]] },
  { name: "square pyramid", shape: "SPY-5", spokes: [["plain", 90], ["up", 345], ["down", 300], ["down", 240], ["up", 195]] },
  // (down on its apex: four plain bonds evenly round, the apex a solid wedge)
  { name: "square pyramid from its apex", shape: "SPY-5", spokes: [["up", 45], ["plain", 0], ["plain", 90], ["plain", 180], ["plain", 270]] },
  // (the apex upright, two of the base level in the page, a solid and a hashed wedge in one line)
  { name: "square pyramid, two of its base in the page", shape: "SPY-5", spokes: [["plain", 90], ["plain", 0], ["down", 45], ["plain", 180], ["up", 225]] },
  { name: "square pyramid, two of its base in the page", shape: "SPY-5", spokes: [["plain", 90], ["plain", 0], ["down", 225], ["plain", 180], ["up", 45]] },
  { name: "square pyramid, two of its base in the page", shape: "SPY-5", spokes: [["plain", 90], ["plain", 0], ["down", 135], ["plain", 180], ["up", 315]] },
  { name: "square pyramid, two of its base in the page", shape: "SPY-5", spokes: [["plain", 90], ["plain", 0], ["down", 315], ["plain", 180], ["up", 135]] },
];

/**
 * The form a shape is usually drawn in - the first of its own above: an octahedron's upright line with two hashed bonds above and two solid
 * below, a trigonal bipyramid's upright axis, a square pyramid's upright apex - or an octahedron's down its threefold axis (`propeller`):
 * each corner's bond, in the order of the corners.
 */
export const usualForm = (shape: Shape, propeller = false): Spoke[] => FORMS.filter((f) => f.shape === shape)[propeller ? 1 : 0].spokes.map(([kind, angle]) => ({ kind, angle }));

/** How far, in degrees, a bond may be drawn from its place in a form, the form turned as it fits best. */
export const FORM_WITHIN = 30;
/** How much nearer, in degrees, the furthest bond of the form read must be than that of any that says otherwise: the third form of a trigonal bipyramid and the sixth of a square pyramid lie 22.5 degrees from each other. */
const FORM_CLEARLY = 8;

const turned = (t: number) => ((((t + 180) % 360) + 360) % 360) - 180;

/** The forms of `n` bonds, each once: its bonds in the order they lie round the page. */
const lying = FORMS.map((f) => ({ ...f, order: f.spokes.map((_, k) => k).sort((p, q) => f.spokes[p][1] - f.spokes[q][1]) }));

/**
 * The shape five or six `spokes` draw, and which of them is at each of its corners, by their places in `spokes`. Null where they are none
 * of the forms (above): no wedge among them, a bond no form has, or no form near enough or clearly nearest.
 */
export function shapeDrawn(spokes: readonly Spoke[]): { shape: Shape; sites: number[] } | null {
  const n = spokes.length;
  if ((n !== 5 && n !== 6) || spokes.every((s) => s.kind === "plain")) return null;
  const round = spokes.map((_, i) => i).sort((p, q) => spokes[p].angle - spokes[q].angle);
  const found: { off: number; shape: Shape; sites: number[] }[] = [];
  for (const f of lying) {
    if (f.spokes.length !== n) continue;
    for (let r = 0; r < n; r++) {
      const at = (k: number) => round[(k + r) % n];
      if (!f.order.every((c, k) => spokes[at(k)].kind === f.spokes[c][0])) continue;
      const offs = f.order.map((c, k) => spokes[at(k)].angle - f.spokes[c][1]);
      // (the form turned to stand in the middle of how far they are off it)
      const from = offs.map((o) => turned(o - offs[0]));
      const off = (Math.max(...from) - Math.min(...from)) / 2;
      if (off > FORM_WITHIN + 1e-6) continue;
      const sites: number[] = [];
      f.order.forEach((c, k) => (sites[c] = at(k)));
      found.push({ off, shape: f.shape, sites });
    }
  }
  if (!found.length) return null;
  const best = found.reduce((p, q) => (q.off < p.off - 1e-9 ? q : p));
  const says = (x: { shape: Shape; sites: number[] }) => `${x.shape}:${leastTurned(x.shape, x.sites).join()}`;
  return found.some((x) => says(x) !== says(best) && x.off < best.off + FORM_CLEARLY) ? null : { shape: best.shape, sites: best.sites };
}
