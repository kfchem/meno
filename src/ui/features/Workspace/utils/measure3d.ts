/**
 * Measurements on a molecule in 3D: what they come to, and the marks that
 * show them - pure, over atoms' places in the molecule's own frame.
 */
import * as THREE from "three";
import type { MeasureMark } from "../../../../lib/chem/layout2d";
import { bondRadiusOf, type Style3D } from "../../../../lib/chem/style3d";
import { COLORS } from "../../../theme/colors";
import { partedValues, VALUE_CHIP, valueAt, valueChipSize, valuesPlaced, VALUES_APART_PX } from "../pageGl/valueChip";
import { pagePx } from "../pageGl/units";
import type { Carried3D, Molecule3D } from "../store/types";
import { bondsAt, drawnBonds, frameOf, heightOf, isForming, lookOf, magnifiedOf, solidOf, WORLD_PER_ANGSTROM, type Ball, type StickUnder } from "./molecule3d";
import { PAGE_PX } from "./pageScale";
import { seenAt, type Eye } from "./page";

/**
 * How a measurement is drawn, on the canvas and in a picture alike: its
 * lines' radius, a distance's dashes and gaps (in ångströms), and how
 * strongly its fan is filled.
 */
export const MEASURE_RADIUS = 0.03;
export const MEASURE_DASH = 0.16;
export const MEASURE_GAP = 0.11;
export const MEASURE_FAN_OPACITY = 0.16;

const at = (places: ArrayLike<number>, i: number) =>
  new THREE.Vector3(places[3 * i], places[3 * i + 1], places[3 * i + 2]);

/** What a measurement is: a distance, the angle at the middle atom, or the torsion angle about the middle two. */
export type MeasureKind = "distance" | "angle" | "torsion";

export function kindOf(atoms: number[]): MeasureKind {
  return atoms.length === 2 ? "distance" : atoms.length === 3 ? "angle" : "torsion";
}

/** Shorter than this, in ångströms, two atoms are in one place: no way from one to the other. */
const ONE_PLACE = 1e-6;
/** Nearer straight than this - the sine of the angle at an atom - three atoms are in a line: no plane through them. */
const IN_A_LINE = 1e-3;

/**
 * What a measurement comes to: a distance in ångströms, an angle in degrees,
 * a torsion angle in degrees from -180 to 180 - the sign IUPAC's, positive
 * when, looking along the middle bond, the far atom is turned clockwise from
 * the near one. `places` in world units. NaN where there is none to give:
 * an angle with two of its atoms in one place, or a torsion with three of
 * its atoms in a line (across a triple bond, say) - it would otherwise
 * read 90° or 0°, as if it were one.
 */
export function measureValue(places: ArrayLike<number>, atoms: number[]): number {
  const p = atoms.map((i) => at(places, i));
  if (p.length === 2) return p[0].distanceTo(p[1]) / WORLD_PER_ANGSTROM;
  const short = ONE_PLACE * WORLD_PER_ANGSTROM;
  if (p.length === 3) {
    const u = p[0].clone().sub(p[1]);
    const v = p[2].clone().sub(p[1]);
    if (u.length() < short || v.length() < short) return NaN;
    return THREE.MathUtils.radToDeg(u.angleTo(v));
  }
  const b1 = p[1].clone().sub(p[0]);
  const b2 = p[2].clone().sub(p[1]);
  const b3 = p[3].clone().sub(p[2]);
  if (b1.length() < short || b2.length() < short || b3.length() < short) return NaN;
  const n1 = b1.clone().cross(b2);
  const n2 = b2.clone().cross(b3);
  if (n1.length() < IN_A_LINE * b1.length() * b2.length() || n2.length() < IN_A_LINE * b2.length() * b3.length()) return NaN;
  return THREE.MathUtils.radToDeg(Math.atan2(b2.clone().normalize().dot(n1.clone().cross(n2)), n1.dot(n2)));
}

/** A measurement as it is written: "1.535 Å" - three decimals, as a length a calculation gives (lib/calc/results) - "109.5°", "−60.2°"; and "–" where it has none (measureValue). */
export function measureText(kind: MeasureKind, value: number): string {
  if (!Number.isFinite(value)) return "–";
  const n = kind === "distance" ? value.toFixed(3) : value.toFixed(1);
  // (a true minus sign, and no "-0.0")
  const signed = /^-0\.0+$/.test(n) ? n.slice(1) : n.replace(/^-/, "−");
  return kind === "distance" ? `${signed} Å` : `${signed}°`;
}

/**
 * The marks that show a measurement, in the molecule's own frame: lines, as
 * points two by two; a fan, as triangles, drawn faintly; and where its
 * value is written.
 * - A distance: a line from atom to atom, dashed, the value at its middle.
 * - An angle: an arc between the two bonds at the middle atom, the fan
 *   within it, the value beyond the arc's middle.
 * - A torsion angle: the same about the middle bond, at its middle, from
 *   the first atom's side to the last's.
 * A distance along a forming bond marked (`forming`): no line of its own -
 * the bond's dashed stick is that - and its value beside the stick
 * (`besideStick`).
 */
export type MeasureMarks = { lines: THREE.Vector3[]; dashed: boolean; fan: THREE.Vector3[]; label: THREE.Vector3 };

/** How many steps an arc is drawn in. */
const ARC_STEPS = 24;

export function measureMarks(places: ArrayLike<number>, atoms: number[], forming?: Molecule3D["forming"]): MeasureMarks {
  const p = atoms.map((i) => at(places, i));
  if (p.length === 2) {
    return { lines: isForming({ forming }, atoms[0], atoms[1]) ? [] : [p[0], p[1]], dashed: true, fan: [], label: p[0].clone().add(p[1]).multiplyScalar(0.5) };
  }
  // the arc's middle, its two ends' ways out of it, and how far out it is drawn
  let centre: THREE.Vector3;
  let from: THREE.Vector3;
  let to: THREE.Vector3;
  if (p.length === 3) {
    centre = p[1];
    from = p[0].clone().sub(p[1]);
    to = p[2].clone().sub(p[1]);
  } else {
    centre = p[1].clone().add(p[2]).multiplyScalar(0.5);
    const axis = p[2].clone().sub(p[1]).normalize();
    const square = (v: THREE.Vector3) => v.addScaledVector(axis, -v.dot(axis));
    from = square(p[0].clone().sub(p[1]));
    to = square(p[3].clone().sub(p[2]));
  }
  const radius = Math.min(from.length(), to.length(), 1.2 * WORLD_PER_ANGSTROM) * 0.45;
  from.normalize();
  to.normalize();
  const angle = from.angleTo(to);
  // (straight, or nothing between: no arc to draw, the value at the middle)
  const normal = from.clone().cross(to);
  if (normal.lengthSq() < 1e-10 || angle < 1e-4) {
    return { lines: [], dashed: false, fan: [], label: centre.clone() };
  }
  normal.normalize();
  const arc: THREE.Vector3[] = [];
  for (let k = 0; k <= ARC_STEPS; k++) {
    const q = new THREE.Quaternion().setFromAxisAngle(normal, (angle * k) / ARC_STEPS);
    arc.push(centre.clone().addScaledVector(from.clone().applyQuaternion(q), radius));
  }
  const lines: THREE.Vector3[] = [];
  const fan: THREE.Vector3[] = [];
  for (let k = 0; k < ARC_STEPS; k++) {
    lines.push(arc[k], arc[k + 1]);
    fan.push(centre, arc[k], arc[k + 1]);
  }
  const middle = from.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(normal, angle / 2));
  return { lines, dashed: false, fan, label: centre.clone().addScaledVector(middle, radius * 1.6) };
}

/**
 * The stick a measurement's value has to stand beside: a distance's along a
 * forming bond, that bond's, `r` its half width on the screen; else none.
 * With what of the molecule is about it, by which the value takes the side
 * with more room: each atom's ball (`ball`, null for one not drawn), and
 * the middle of each of `bonds`, as thick.
 */
export function besideStick(m: Pick<Molecule3D, "forming" | "atoms">, atoms: readonly number[], r: number, ball: (i: number) => Ball | null, bonds: readonly { a1: number; a2: number }[]): StickUnder | null {
  if (!(r > 0) || atoms.length !== 2 || !isForming(m, atoms[0], atoms[1])) return null;
  const balls = m.atoms.map((_, i) => ball(i));
  const ends = [balls[atoms[0]], balls[atoms[1]]] as const;
  if (!ends[0] || !ends[1]) return null;
  const others = balls.filter((b, i): b is Ball => !!b && !atoms.includes(i));
  for (const { a1, a2 } of bonds) {
    const [a, b] = [balls[a1], balls[a2]];
    if (a && b && !(atoms.includes(a1) && atoms.includes(a2))) others.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r });
  }
  return { r, ends: [ends[0], ends[1]], others };
}

/** A line from `a` to `b` (world units) cut into a distance's dashes, each as its two ends. */
export function dashesOf(a: THREE.Vector3, b: THREE.Vector3): [THREE.Vector3, THREE.Vector3][] {
  const period = (MEASURE_DASH + MEASURE_GAP) * WORLD_PER_ANGSTROM;
  const dashes = Math.max(1, Math.round(a.distanceTo(b) / period));
  const along = b.clone().sub(a).divideScalar(dashes);
  const inset = MEASURE_GAP / (MEASURE_DASH + MEASURE_GAP) / 2;
  const out: [THREE.Vector3, THREE.Vector3][] = [];
  for (let d = 0; d < dashes; d++) {
    out.push([a.clone().addScaledVector(along, d + inset), a.clone().addScaledVector(along, d + 1 - inset)]);
  }
  return out;
}


/**
 * A measurement's lines as they are drawn, in the molecule's own frame: each
 * piece's two ends - a distance's line cut into its dashes, an arc into its
 * steps - on the canvas and in a picture alike.
 */
export function piecesOf(marks: MeasureMarks): [THREE.Vector3, THREE.Vector3][] {
  const pieces: [THREE.Vector3, THREE.Vector3][] = [];
  for (let k = 0; k + 1 < marks.lines.length; k += 2) {
    if (marks.dashed) pieces.push(...dashesOf(marks.lines[k], marks.lines[k + 1]));
    else pieces.push([marks.lines[k], marks.lines[k + 1]]);
  }
  return pieces;
}

/**
 * A molecule in 3D's measurements as a picture shows them (`MeasureMark`):
 * in the frame it shows, turned as it is, seen as the canvas sees it -
 * straight from above, or from an `eye` in perspective - each value a chip
 * (`chip`, pageGl/valueChip) drawn in the molecules' image by the canvas's
 * own WebGL (pageGl/valueChips), as large on the page as the canvas draws it.
 *
 * A value is placed as the canvas places it (pageGl/valueChip `valuesPlaced`,
 * the function the canvas calls every frame): on its point - a distance's
 * middle - while that is clear of the values before it; where one is in its
 * way, off it, square to a distance's line or out from an angle's atoms,
 * clear of them - on the screen's way round, y down, as the canvas works it
 * out, so that a picture made now has each where the canvas has it at rest.
 * Values of several molecules are parted after (`picturedValues`).
 */
export function measurePictureMarks(m: Carried3D, style: Style3D, eye?: Eye): MeasureMark[] {
  const measures = m.measures ?? [];
  if (!measures.length) return [];
  const molecule = { ...m, id: 0 } as Molecule3D;
  const solid = solidOf(molecule, style);
  const places = solid.frames[frameOf(solid, m.frame)];
  const look = lookOf(molecule);
  const height = heightOf(m, solid, look);
  const q = m.turn ? new THREE.Quaternion(...m.turn) : new THREE.Quaternion();
  // (as large as it is shown: docs/WORKSPACE.md, *Magnified display*)
  const mag = magnifiedOf(m);
  const seen = (v: THREE.Vector3) => {
    const p = v.clone().applyQuaternion(q).multiplyScalar(mag);
    const at = seenAt(m.at.x + p.x, m.at.y + p.y, height + p.z, eye);
    return { x: at.x, y: at.y };
  };
  const n = m.atoms.length;
  // (none of an atom its look leaves out - hydrogens on carbon, where it
  // hides them - as the canvas draws none: Molecule3DView. A backbone atom its ribbon goes along is seen on it)
  const hidden = solid.unseen[look];
  // (the screen's way round: y down)
  const down = (p: { x: number; y: number }) => ({ x: p.x, y: -p.y });
  const ball = (i: number) => (hidden[i] ? null : { ...down(seen(at(places, i))), r: solid.radii[look][i] * mag });
  const made = measures
    .filter((x) => x.atoms.length >= 2 && x.atoms.every((i) => i >= 0 && i < n && !hidden[i]))
    .map((x) => {
      const marks = measureMarks(places, x.atoms, m.forming);
      const lines = piecesOf(marks);
      const fan: MeasureMark["fan"] = [];
      for (let k = 0; k + 2 < marks.fan.length; k += 3) fan.push([seen(marks.fan[k]), seen(marks.fan[k + 1]), seen(marks.fan[k + 2])]);
      const text = measureText(kindOf(x.atoms), measureValue(places, x.atoms));
      const { w, h } = valueChipSize(text);
      const mark: MeasureMark = {
        lines: lines.map(([a, b]) => [seen(a), seen(b)] as [{ x: number; y: number }, { x: number; y: number }]),
        width: 2 * MEASURE_RADIUS * WORLD_PER_ANGSTROM,
        fan,
        fanOpacity: MEASURE_FAN_OPACITY,
        label: seen(marks.label),
        text,
        size: pagePx(VALUE_CHIP.size),
        color: COLORS.highlight,
        chip: { w: pagePx(w), h: pagePx(h) },
      };
      return { mark, own: x.atoms.map((i) => down(seen(at(places, i)))), stick: besideStick(m, x.atoms, bondRadiusOf(style[look]) * WORLD_PER_ANGSTROM * mag, ball, drawnBonds(m, bondsAt(m, frameOf(solid, m.frame)))) };
    });
  const placed = valuesPlaced(made.map(({ mark, own, stick }) => valueAt(down(mark.label), own, mark.text, PAGE_PX, undefined, stick)), PAGE_PX);
  return made.map(({ mark }, k) => ({ ...mark, label: down(placed[k].at) }));
}

/**
 * The measurements of molecules in 3D as a picture shows them, each
 * molecule's placed as the canvas places them (`measurePictureMarks`), then
 * those of all of them that run into one another parted, as the canvas
 * parts them (pageGl/valueChip `partedValues`).
 */
export function picturedValues(ms: readonly Carried3D[], style: Style3D, eye?: Eye): MeasureMark[] {
  const marks = ms.flatMap((m) => measurePictureMarks(m, style, eye));
  const dy = partedValues(
    marks.map((k) => ({ x: k.label.x, y: -k.label.y, hx: (k.chip?.w ?? 0) / 2, hy: (k.chip?.h ?? 0) / 2 })),
    pagePx(VALUES_APART_PX),
  );
  return marks.map((k, i) => (dy[i] ? { ...k, label: { x: k.label.x, y: k.label.y - dy[i] } } : k));
}
