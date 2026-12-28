import * as THREE from "three";
import { bondRadiusOf, type Style3D } from "../../../../lib/chem/style3d";
import type { Molecule3D, Turn3D } from "../store/types";
import { bondLines, bondReach, drawnBonds, drawnLines, frameBondsOf, frameOf, heightOf, lookOf, magnifiedOf, reachOf, RIBBON_REACH, solidOf, WORLD_PER_ANGSTROM, type Look, type Solid } from "../utils/molecule3d";
import { residueOnRay, ribbonBand, type RibbonBand } from "../utils/ribbon";
import { bentPieces } from "../utils/stickBend";
import { placeAtoms, placePiece } from "./placed3d";
import { raycastCylinders, raycastSpheres } from "./raycast3d";

/**
 * What of the molecules in 3D is under the pointer (docs/WORKSPACE.md,
 * *Under the pointer in 3D*): the one answer the light under the pointer, a
 * press and a right-click all take. A ray through the pointer is met with
 * what is drawn - each ball as large as it is, each stick, each triangle of
 * a ribbon's band - and what it meets first is what is there: nothing is
 * found through what is drawn in front of it, and nothing that is not drawn
 * is found before what is.
 */
export type FrontPart = {
  /** The atom: a ball's; or a residue's backbone atom, where its ribbon is what is there. */
  atom: number | null;
  /** The bond (in the molecule's `bonds`), where a stick is what is there; none for a stick to a ring's centre, which is no bond. */
  bond: number | null;
  /** The residue whose ribbon is there. */
  residue: number | null;
  /** How far along the ray, in the page's units. */
  distance: number;
  /** Not drawn there itself: a ribbon near enough, where the ray meets nothing drawn (`RIBBON_REACH`). */
  near?: true;
};

/** How a molecule stands as it is asked about: turned as it is, in the frame it shows. */
export type Standing = { turn?: Turn3D; frame?: number };

/** A stick, or a piece of one that curves: the bond it is of, and that bond's atoms. */
type StickOf = { bond: number | null; /** Where it is no bond's: the atom's it is. */ atom?: number; a1: number; a2: number | null; reach: number };

type Drawn = {
  of: Pick<Molecule3D, "bonds" | "centres" | "forming" | "biopolymer" | "bondsFrom">;
  look: Look;
  frame: number;
  places: Float32Array;
  radii: Float32Array;
  balls: THREE.InstancedMesh;
  sticks: THREE.InstancedMesh | null;
  stickOf: StickOf[];
  band: RibbonBand | null;
  /** Each residue of a ribbon with its backbone atom. */
  traces: { residue: number; atom: number }[];
  /** What was last asked of it, and the answer: the light and the press ask the same of one pointer event. */
  last: { ray: THREE.Ray; at: THREE.Matrix4; part: FrontPart | null } | null;
};

/** A ball's shape, and a stick's: one of radius 1, as each instance scales it. */
const BALL = new THREE.BufferGeometry();
BALL.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
const STICK = new THREE.CylinderGeometry(1, 1, 1, 3);
const PLAIN = new THREE.MeshBasicMaterial();

/** How many ways a molecule is kept ready for the pointer: copies of it can show other frames, or stand in the other look. */
const KEPT = 4;
const kept = new WeakMap<Solid, Drawn[]>();

/** What is drawn of a molecule in the look and frame it shows, about its centre: made once, and kept while it is shown so. */
function drawnOf(m: Molecule3D, solid: Solid, style: Style3D, look: Look, frame: number): Drawn {
  let list = kept.get(solid);
  if (!list) kept.set(solid, (list = []));
  const at = list.findIndex((d) => d.look === look && d.frame === frame && d.of.bonds === m.bonds && d.of.centres === m.centres && d.of.forming === m.forming && d.of.biopolymer === m.biopolymer && d.of.bondsFrom === m.bondsFrom);
  if (at >= 0) return list[at];
  const n = m.atoms.length;
  const places = solid.frames[frame];
  const radii = solid.radii[look];
  const balls = new THREE.InstancedMesh(BALL, PLAIN, n);
  placeAtoms(balls, places, (i) => radii[i], 0);
  // the sticks: as they are drawn, those that curve in to a lone atom piece by piece
  const stickOf: StickOf[] = [];
  let sticks: THREE.InstancedMesh | null = null;
  const r = bondRadiusOf(style[look]) * WORLD_PER_ANGSTROM;
  if (r > 0) {
    const fb = frameBondsOf(m);
    const bonds = drawnBonds(m, fb ? fb.bonds : m.bonds);
    // (where the bonds go frame by frame, those the frame shown has - said by the molecule's own bond, where it is one)
    const keyOf = (b: { a1: number; a2: number }) => (b.a1 < b.a2 ? b.a1 * n + b.a2 : b.a2 * n + b.a1);
    const own = fb ? new Map(m.bonds.map((b, i) => [keyOf(b), i])) : null;
    const there = fb?.present[Math.min(frame, fb.present.length - 1)];
    const one = style[look].multipleBonds === "one";
    const lines = bondLines({ ...m, bonds }, places, r, solid.ends[look], one, { balls: (i) => radii[i] });
    const pieces: { a: THREE.Vector3; b: THREE.Vector3; r: number }[] = [];
    drawnLines(bonds).forEach(({ bond: i, a: near }, k) => {
      const b = bonds[i];
      const line = lines[k];
      const centre = !!b.endpoints?.length;
      if (!(line.r > 0 && radii[b.a1] > 0 && radii[b.a2] > 0) || (there && there[i] === 0)) return;
      const bondAt = (at: number) => (own ? (own.get(keyOf(bonds[at])) ?? null) : at);
      // (a forming bond's dash: the bond's whose place it takes - where its atoms are not bonded, the atom's it is nearer)
      const of: StickOf =
        b.dashed && b.dashed.over === null
          ? { bond: null, atom: near, a1: b.a1, a2: b.a2, reach: r }
          : { bond: centre ? null : bondAt(b.dashed?.over ?? i), a1: b.a1, a2: centre ? null : b.a2, reach: one || b.dashed ? r : bondReach(b.order, r) };
      for (const p of bentPieces(line)) {
        pieces.push(p);
        stickOf.push(of);
      }
    });
    if (pieces.length) {
      const mesh = new THREE.InstancedMesh(STICK, PLAIN, pieces.length);
      pieces.forEach((p, i) => placePiece(mesh, i, p.a, p.b, p.r));
      sticks = mesh;
    }
  }
  let band: RibbonBand | null = null;
  let traces: Drawn["traces"] = [];
  if (solid.ribbons[look] && m.biopolymer) {
    const { runs, through } = solid.bands[look];
    band = ribbonBand(places, runs, m.biopolymer, WORLD_PER_ANGSTROM, through);
    traces = runs.flatMap((run) => run.residues.map((residue, i) => ({ residue, atom: run.trace[i] })));
  }
  const { bonds, centres, forming, biopolymer, bondsFrom } = m;
  const drawn: Drawn = { of: { bonds, centres, forming, biopolymer, bondsFrom }, look, frame, places, radii, balls, sticks, stickOf, band, traces, last: null };
  list.push(drawn);
  if (list.length > KEPT) list.shift();
  return drawn;
}

const at = new THREE.Vector3();
const turned = new THREE.Quaternion();
const sized = new THREE.Vector3();
const placed = new THREE.Matrix4();
const inverse = new THREE.Matrix4();
const own = new THREE.Vector3();
const along = new THREE.Vector3();
const local = new THREE.Ray();
const met: THREE.Intersection[] = [];

/** The nearest of what `raycast` meets. */
function nearest(raycast: (hits: THREE.Intersection[]) => void): THREE.Intersection | null {
  met.length = 0;
  raycast(met);
  return met.length ? met[0] : null;
}

/**
 * Whose a stick is where the ray meets it: its bond's - but an atom's, where
 * the atom's ball is no wider than its sticks and so shows only as the joint
 * they meet in (a look of sticks alone): as much of each stick as the ball
 * is wide.
 */
function onStick(d: Drawn, k: number, point: THREE.Vector3, back: THREE.Matrix4): { atom: number | null; bond: number | null } {
  const { bond, a1, a2, reach } = d.stickOf[k];
  if (a2 != null) {
    own.copy(point).applyMatrix4(back);
    const from = 3 * a1;
    const to = 3 * a2;
    along.set(d.places[to] - d.places[from], d.places[to + 1] - d.places[from + 1], d.places[to + 2] - d.places[from + 2]);
    const length = along.length();
    if (length > 0) {
      const s = ((own.x - d.places[from]) * along.x + (own.y - d.places[from + 1]) * along.y + (own.z - d.places[from + 2]) * along.z) / length;
      const joint = (i: number, off: number) => d.radii[i] <= reach * (1 + 1e-6) && off <= d.radii[i];
      if (joint(a1, s)) return { atom: a1, bond: null };
      if (joint(a2, length - s)) return { atom: a2, bond: null };
    }
  }
  return { atom: d.stickOf[k].atom ?? null, bond };
}

/** What of a molecule a ray meets first, as it is drawn; else, meeting nothing of it, a ribbon near enough; else null. */
export function frontPart(m: Molecule3D, style: Style3D, standing: Standing, raycaster: THREE.Raycaster): FrontPart | null {
  const solid = solidOf(m, style);
  const look = lookOf(m);
  const scale = magnifiedOf(m);
  at.set(m.at.x, m.at.y, heightOf(m, solid, look));
  // (nowhere near it: nothing of it is asked for, or made)
  const reach = reachOf(m, solid, look) + bondRadiusOf(style[look]) * WORLD_PER_ANGSTROM * scale;
  if (raycaster.ray.distanceSqToPoint(at) > reach * reach) return null;
  const d = drawnOf(m, solid, style, look, frameOf(solid, standing.frame));
  if (standing.turn) turned.set(...standing.turn);
  else turned.identity();
  placed.compose(at, turned, sized.setScalar(scale));
  if (d.last && d.last.at.equals(placed) && d.last.ray.equals(raycaster.ray)) return d.last.part;
  const part = partMet(d, scale, raycaster);
  d.last = { ray: raycaster.ray.clone(), at: placed.clone(), part };
  return part;
}

function partMet(d: Drawn, scale: number, raycaster: THREE.Raycaster): FrontPart | null {
  let front: FrontPart | null = null;
  d.balls.matrixWorld.copy(placed);
  const ball = nearest((hits) => raycastSpheres(d.balls, raycaster, hits));
  if (ball) front = { atom: ball.instanceId!, bond: null, residue: null, distance: ball.distance };
  inverse.copy(placed).invert();
  if (d.sticks) {
    d.sticks.matrixWorld.copy(placed);
    const stick = nearest((hits) => raycastCylinders(d.sticks!, raycaster, hits));
    // (a ball and a stick met at one place - the joint they make - are the ball)
    if (stick && !(front && front.distance <= stick.distance + 1e-9)) front = { ...onStick(d, stick.instanceId!, stick.point, inverse), residue: null, distance: stick.distance };
  }
  if (!d.band) return front;
  local.copy(raycaster.ray).applyMatrix4(inverse);
  const band = residueOnRay(d.band, local);
  if (band && !(front && front.distance <= band.distance * scale)) {
    const { residue } = band;
    return { atom: d.traces.find((t) => t.residue === residue)?.atom ?? null, bond: null, residue, distance: band.distance * scale };
  }
  if (front) return front;
  // nothing drawn there: a ribbon within easy reach, by its backbone atoms - the nearest to the eye
  const reach = RIBBON_REACH * WORLD_PER_ANGSTROM;
  let best = Infinity;
  let found: Drawn["traces"][number] | null = null;
  for (const t of d.traces) {
    own.fromArray(d.places, 3 * t.atom);
    const far = along.subVectors(own, local.origin).dot(local.direction);
    if (far < best && local.distanceSqToPoint(own) <= reach * reach) {
      best = far;
      found = t;
    }
  }
  return found && { atom: found.atom, bond: null, residue: found.residue, distance: best * scale, near: true };
}

/** Whether `a` is before `b` under the pointer: what is drawn before what is only near, and then the nearer to the eye. */
export function isBefore(a: FrontPart, b: FrontPart): boolean {
  return !!a.near !== !!b.near ? !a.near : a.distance < b.distance;
}

/** Of molecules one before the other, which is under the pointer, and what of it: the first the ray meets (at one place, the last placed, drawn over the rest). */
export function frontOf<M extends Molecule3D>(molecules: readonly M[], style: Style3D, standing: (m: M) => Standing, raycaster: THREE.Raycaster): { molecule: M; part: FrontPart } | null {
  let front: { molecule: M; part: FrontPart } | null = null;
  for (const molecule of molecules) {
    const part = frontPart(molecule, style, standing(molecule), raycaster);
    if (part && !(front && isBefore(front.part, part))) front = { molecule, part };
  }
  return front;
}
