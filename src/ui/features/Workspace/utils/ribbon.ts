/**
 * A biopolymer's chains as ribbons (docs/WORKSPACE.md, *Ribbons*): a smooth
 * line along each run's backbone atoms - a protein's alpha carbons, a
 * nucleic acid's phosphorus atoms: a cubic B-spline they are the control
 * points of, so that a helix's line winds smoothly within its atoms, not
 * corner to corner through them - and round it a band: wide and flat
 * through a helix, wide through a strand, ending in an arrowhead at its
 * C-terminal end, a thin tube elsewhere; the band's face turned as each
 * peptide's plane is (its carbonyl oxygen says which way), so a helix's
 * band winds round its axis. Where a residue's side chain is asked for by
 * itself, the line goes through that residue's own atom, so that the side
 * chain stands on the band (`controls`). Pure: over the places a molecule's
 * atoms are drawn at, about its centre, in the page's units.
 */
import * as THREE from "three";
import type { Biopolymer, ChainRun, ChainsDrawn, Structure } from "../../../../lib/chem/biopolymer";

/** How wide and how thick the band is, in ångströms: through a helix, a strand and elsewhere; and how wide a strand's arrowhead starts. */
export const RIBBON_SIZE = {
  helix: { w: 1.6, h: 0.3 },
  strand: { w: 1.7, h: 0.35 },
  coil: { w: 0.5, h: 0.5 },
  arrow: 2.6,
};

/** A ribbon's colours: by its secondary structure, its chain, or along its sequence - or one colour (lib/chem/style3d). */
export type RibbonColours = "structure" | "chain" | "sequence" | `#${string}`;

/** What a molecule's ribbons are coloured by: the style's way - but for the chains the chemist has given a colour of their own, by their letters. */
export type RibbonsBy = RibbonColours | { rest: RibbonColours; chains: ReadonlyMap<string, string> };

/** How a molecule's ribbons are coloured in a look: `by`, the style's way, and the colours chosen for its chains there (`said`, `Molecule3D.chainsDrawn`). */
export function ribbonsBy(by: RibbonColours, said: ChainsDrawn | undefined): RibbonsBy {
  const own = (said?.chains ?? []).flatMap((c) => (c.colour ? [[c.chain, c.colour] as const] : []));
  return own.length ? { rest: by, chains: new Map(own) } : by;
}

/** Each kind's colour: muted, as the surfaces' are (lib/chem/style3d). */
export const STRUCTURE_COLOURS: Record<Structure | "coil", string> = { helix: "#c75a6b", strand: "#e2b04a", coil: "#a8adb3" };
/** A chain's colour, chain after chain. */
export const CHAIN_COLOURS = ["#4f7cc4", "#d98a4b", "#5aa469", "#b05fae", "#c9a227", "#4fa8b8", "#c75a6b", "#8a7fd1"];

/** How many points a residue's stretch of the line is drawn with, and how many sides the band has round. */
const STEPS = 8;
const SIDES = 10;

/** One point along a ribbon: where, which way it runs, which way its width lies, how wide and how thick, its colour, and the residue it is of. */
export type RibbonPoint = { at: THREE.Vector3; along: THREE.Vector3; across: THREE.Vector3; w: number; h: number; colour: THREE.Color; residue: number };

/** Each residue's colour in a run, as `by` says. */
function coloursOf(bp: Biopolymer, run: ChainRun, all: RibbonsBy, chainIndex: Map<string, number>): THREE.Color[] {
  // (a run is one chain's)
  const by = typeof all === "string" ? all : ((all.chains.get(bp.residues[run.residues[0]].chain) as `#${string}` | undefined) ?? all.rest);
  return run.residues.map((r, i) => {
    if (by === "chain") return new THREE.Color(CHAIN_COLOURS[(chainIndex.get(bp.residues[r].chain) ?? 0) % CHAIN_COLOURS.length]);
    // (from blue at its start to red at its end)
    if (by === "sequence") return new THREE.Color().setHSL((2 / 3) * (1 - i / Math.max(1, run.residues.length - 1)), 0.45, 0.55);
    return new THREE.Color(by === "structure" ? STRUCTURE_COLOURS[bp.structure[r] ?? "coil"] : by);
  });
}

/** The chains' order of first coming, for colouring by chain. */
function chainsOf(bp: Biopolymer): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of bp.residues) if (!m.has(r.chain)) m.set(r.chain, m.size);
  return m;
}

/** How much a ribbon's line goes through each residue's own backbone atom, by the residue: 0, smoothly past it, to 1, through it. */
export type Through = ArrayLike<number> | null;

/**
 * The control points of a run's line: its backbone atoms, `p` - but where
 * the line is to go through an atom (`w`, 0 to 1, for each), as far off it
 * as brings the line there. A uniform cubic B-spline passes its control
 * point c[i] at (c[i-1] + 4 c[i] + c[i+1]) / 6 (its ends, carried on in a
 * line, at the ends themselves): each row asks that much of the way `w`
 * from the control point to the line there to be the atom. The rows are
 * diagonally dominant, so they are solved in one sweep down and one up.
 */
function controls(p: readonly THREE.Vector3[], w: readonly number[]): readonly THREE.Vector3[] {
  const n = p.length;
  if (!w.some((x, i) => x > 0 && i > 0 && i < n - 1)) return p;
  const over = new Float64Array(n);
  const c = p.map((v) => v.clone());
  for (let i = 1; i < n - 1; i++) {
    const side = w[i] / 6;
    const own = 1 - w[i] / 3 - side * over[i - 1];
    over[i] = side / own;
    c[i].addScaledVector(c[i - 1], -side).multiplyScalar(1 / own);
  }
  for (let i = n - 2; i > 0; i--) c[i].addScaledVector(c[i + 1], -over[i]);
  return c;
}

/**
 * The points a run's ribbon is drawn through, `steps` to a residue, at
 * `scale` of its full size - a ribbon going, or coming, as the molecule
 * goes over to a look that draws its atoms instead - `k` page units to the
 * ångström.
 */
export function ribbonPoints(
  places: ArrayLike<number>,
  run: ChainRun,
  bp: Biopolymer,
  by: RibbonsBy,
  scale: number,
  k: number,
  steps = STEPS,
  chainIndex = chainsOf(bp),
  through: Through = null,
): RibbonPoint[] {
  const n = run.trace.length;
  if (n < 2) return [];
  const at = (i: number) => new THREE.Vector3(places[3 * i], places[3 * i + 1], places[3 * i + 2]);
  const p = run.trace.map(at);
  const q = through ? controls(p, run.residues.map((r) => through[r])) : p;
  // the ends carried on in a line, for the curve's first and last stretch
  // (so that it begins on the first atom and ends on the last)
  const carried = (c: readonly THREE.Vector3[], i: number) => (i < 0 ? c[0].clone().multiplyScalar(2).sub(c[1]) : i >= n ? c[n - 1].clone().multiplyScalar(2).sub(c[n - 2]) : c[i]);
  const ctrl = (i: number) => carried(q, i);
  // which way each residue's band is turned: towards its carbonyl oxygen,
  // or else square to the chain's bend there - each turned as the one
  // before it, so that the band does not flip
  const guides: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const g = run.guide[i];
    let v = g != null ? at(g).sub(p[i]) : carried(p, i + 1).clone().sub(p[i]).cross(carried(p, i - 1).clone().sub(p[i]));
    if (v.lengthSq() < 1e-12) v = new THREE.Vector3(0, 0, 1);
    v.normalize();
    if (i > 0 && v.dot(guides[i - 1]) < 0) v.negate();
    guides.push(v);
  }
  const colours = coloursOf(bp, run, by, chainIndex);
  const kind = (i: number): Structure | "coil" => bp.structure[run.residues[i]] ?? "coil";
  // a strand's last residue: where its arrowhead points to
  const lastOfStrand = (i: number) => kind(i) === "strand" && (i === n - 1 || kind(i + 1) !== "strand");
  const size = (i: number) => (lastOfStrand(i) ? RIBBON_SIZE.coil : RIBBON_SIZE[kind(i)]);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const out: RibbonPoint[] = [];
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [ctrl(i - 1), ctrl(i), ctrl(i + 1), ctrl(i + 2)];
    const last = i === n - 2;
    for (let s = 0; s <= (last ? steps : steps - 1); s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      // (the uniform cubic B-spline's point and its way along, over its four control points)
      const u = 1 - t;
      const pt = a.clone().multiplyScalar(u * u * u)
        .addScaledVector(b, 3 * t3 - 6 * t2 + 4)
        .addScaledVector(c, -3 * t3 + 3 * t2 + 3 * t + 1)
        .addScaledVector(d, t3)
        .multiplyScalar(1 / 6);
      const along = a.clone().multiplyScalar(-u * u)
        .addScaledVector(b, 3 * t2 - 4 * t)
        .addScaledVector(c, -3 * t2 + 2 * t + 1)
        .addScaledVector(d, t2)
        .normalize();
      const g = guides[i].clone().lerp(guides[i + 1], t);
      let across = g.sub(along.clone().multiplyScalar(g.dot(along)));
      if (across.lengthSq() < 1e-12) across = new THREE.Vector3(0, 0, 1).cross(along);
      if (across.lengthSq() < 1e-12) across = new THREE.Vector3(0, 1, 0).cross(along);
      across.normalize();
      // how wide: a strand's arrowhead from its widest down to a tube; else
      // going over from one residue's size to the next's
      let w: number;
      let h: number;
      if (kind(i) === "strand" && lastOfStrand(i + 1)) {
        w = RIBBON_SIZE.arrow + (RIBBON_SIZE.coil.w - RIBBON_SIZE.arrow) * t;
        h = RIBBON_SIZE.strand.h + (RIBBON_SIZE.coil.h - RIBBON_SIZE.strand.h) * t;
      } else {
        const u = smooth(t);
        const from = size(i);
        const to = size(i + 1);
        w = from.w + (to.w - from.w) * u;
        h = from.h + (to.h - from.h) * u;
      }
      const near = t < 0.5 ? i : i + 1;
      out.push({ at: pt, along, across, w: w * scale * k, h: h * scale * k, colour: colours[near], residue: run.residues[near] });
    }
  }
  return out;
}

/** A ribbon as triangles: where each corner is, which way it faces, its colour, and the residue each is of. */
export type RibbonMesh = { positions: Float32Array; normals: Float32Array; colours: Float32Array; indices: Uint32Array; residues: Int32Array };

/** Corner `s` of the `SIDES` round a ribbon's point: about its middle by `c` across it and `sn` up from it, half as wide as `hw` and as thick as `hh`. */
function cornerOf(pt: RibbonPoint, up: THREE.Vector3, s: number): { at: THREE.Vector3; c: number; sn: number; hw: number; hh: number } {
  const hw = Math.max(pt.w / 2, 1e-6);
  const hh = Math.max(pt.h / 2, 1e-6);
  const th = (2 * Math.PI * s) / SIDES;
  const c = Math.cos(th);
  const sn = Math.sin(th);
  return { at: pt.at.clone().addScaledVector(pt.across, c * hw).addScaledVector(up, sn * hh), c, sn, hw, hh };
}

/** The ribbons of a molecule's runs, drawn round their points (`ribbonPoints`): a band of `SIDES` sides, each end closed - at `scale` of their full size, or each run at its own, none for one at 0. */
export function ribbonMesh(places: ArrayLike<number>, runs: readonly ChainRun[], bp: Biopolymer, by: RibbonsBy, scale: number | ArrayLike<number>, k: number, through: Through = null): RibbonMesh {
  const chainIndex = chainsOf(bp);
  const sizeOf = (i: number) => (typeof scale === "number" ? scale : scale[i]);
  const lines = runs.map((run, i) => (sizeOf(i) > 0 ? ribbonPoints(places, run, bp, by, sizeOf(i), k, STEPS, chainIndex, through) : [])).filter((l) => l.length >= 2);
  const count = lines.reduce((s, l) => s + l.length * SIDES + 2, 0);
  const tris = lines.reduce((s, l) => s + (l.length - 1) * SIDES * 2 + 2 * SIDES, 0);
  const positions = new Float32Array(3 * count);
  const normals = new Float32Array(3 * count);
  const colours = new Float32Array(3 * count);
  const residues = new Int32Array(count);
  const indices = new Uint32Array(3 * tris);
  let v = 0;
  let f = 0;
  const put = (pos: THREE.Vector3, nor: THREE.Vector3, col: THREE.Color, residue: number) => {
    pos.toArray(positions, 3 * v);
    nor.toArray(normals, 3 * v);
    colours[3 * v] = col.r;
    colours[3 * v + 1] = col.g;
    colours[3 * v + 2] = col.b;
    residues[v] = residue;
    return v++;
  };
  const tri = (a: number, b: number, c: number) => {
    indices[3 * f] = a;
    indices[3 * f + 1] = b;
    indices[3 * f + 2] = c;
    f++;
  };
  for (const line of lines) {
    const first = v;
    for (const pt of line) {
      const up = pt.along.clone().cross(pt.across);
      for (let s = 0; s < SIDES; s++) {
        const { at: pos, c, sn, hw, hh } = cornerOf(pt, up, s);
        // (square to an ellipse's edge)
        const nor = pt.across.clone().multiplyScalar(c / hw).addScaledVector(up, sn / hh).normalize();
        put(pos, nor, pt.colour, pt.residue);
      }
    }
    for (let j = 0; j < line.length - 1; j++) {
      for (let s = 0; s < SIDES; s++) {
        const a = first + j * SIDES + s;
        const b = first + j * SIDES + ((s + 1) % SIDES);
        // (anticlockwise seen from outside, as its normals face: glTF's and three's front - 3.7.2.1)
        tri(a, b, a + SIDES);
        tri(b, b + SIDES, a + SIDES);
      }
    }
    // (each end closed)
    const ends: [number, number][] = [
      [0, -1],
      [line.length - 1, 1],
    ];
    for (const [j, sign] of ends) {
      const pt = line[j];
      const centre = put(pt.at.clone(), pt.along.clone().multiplyScalar(sign), pt.colour, pt.residue);
      for (let s = 0; s < SIDES; s++) {
        const a = first + j * SIDES + s;
        const b = first + j * SIDES + ((s + 1) % SIDES);
        if (sign < 0) tri(centre, b, a);
        else tri(centre, a, b);
      }
    }
  }
  return { positions, normals, colours, indices, residues };
}

/**
 * A molecule's ribbons as the pointer is found on them: their lines, and
 * round each stretch of one, from a point to the next, a sphere - so that of
 * a protein's hundred thousand triangles only those of the few stretches a
 * ray passes are made, and met.
 */
export type RibbonBand = { lines: RibbonPoint[][]; stretches: { line: number; from: number }[]; centres: Float32Array; radii: Float32Array };

/** The stretches of a ribbon at some of its residues (`at`), as triangles of their own: which of the ribbon's corners they have, and each triangle's three among those. */
export function stretchesOf(made: Pick<RibbonMesh, "residues" | "indices">, at: Iterable<number>): { corners: Uint32Array; indices: Uint32Array } {
  const { residues, indices } = made;
  const lit = new Set(at);
  // (each corner's place among theirs, from 1: 0 where its residue is none of them, -1 until a triangle has it)
  const place = new Int32Array(residues.length);
  for (let i = 0; i < residues.length; i++) if (lit.has(residues[i])) place[i] = -1;
  const corners: number[] = [];
  const some: number[] = [];
  for (let t = 0; t < indices.length; t += 3) {
    if (!place[indices[t]] || !place[indices[t + 1]] || !place[indices[t + 2]]) continue;
    for (let k = t; k < t + 3; k++) {
      const i = indices[k];
      if (place[i] < 0) place[i] = corners.push(i);
      some.push(place[i] - 1);
    }
  }
  return { corners: Uint32Array.from(corners), indices: Uint32Array.from(some) };
}

/**
 * The stretches of a ribbon (`made`) at some of its residues, as `g`'s
 * triangles: its corners, each grown as much as its residue is (`of`, 0 to
 * 1). Found once for a ribbon and its residues and kept, so that as they
 * light up only how much each corner is grown is written. Whether there are
 * any.
 */
export function fillStretches(g: THREE.BufferGeometry, made: RibbonMesh, of: ReadonlyMap<number, number>): boolean {
  const kept = g.userData as { made?: RibbonMesh; at?: ReadonlySet<number>; corners?: Uint32Array };
  if (kept.made !== made || !kept.at || !kept.corners || kept.at.size !== of.size || [...of.keys()].some((r) => !kept.at!.has(r))) {
    const { corners, indices } = stretchesOf(made, of.keys());
    const at = (from: Float32Array) => {
      const to = new Float32Array(3 * corners.length);
      for (let k = 0; k < corners.length; k++) for (let c = 0; c < 3; c++) to[3 * k + c] = from[3 * corners[k] + c];
      return new THREE.BufferAttribute(to, 3);
    };
    // (what the graphics card holds of the last ones let go)
    g.dispose();
    g.setAttribute("position", at(made.positions));
    g.setAttribute("normal", at(made.normals));
    g.setAttribute("grown", new THREE.BufferAttribute(new Float32Array(corners.length), 1));
    g.setIndex(new THREE.BufferAttribute(indices, 1));
    kept.made = made;
    kept.at = new Set(of.keys());
    kept.corners = corners;
  }
  const grown = g.getAttribute("grown") as THREE.BufferAttribute;
  const corners = kept.corners!;
  for (let k = 0; k < corners.length; k++) (grown.array as Float32Array)[k] = of.get(made.residues[corners[k]]) ?? 0;
  grown.needsUpdate = true;
  return corners.length > 0;
}

/** The ribbons of a molecule's runs for the pointer: the same as `ribbonMesh` draws, at their full size. */
export function ribbonBand(places: ArrayLike<number>, runs: readonly ChainRun[], bp: Biopolymer, k: number, through: Through = null): RibbonBand {
  const chainIndex = chainsOf(bp);
  const lines = runs.map((run) => ribbonPoints(places, run, bp, "structure", 1, k, STEPS, chainIndex, through)).filter((l) => l.length >= 2);
  const stretches = lines.flatMap((l, line) => Array.from({ length: l.length - 1 }, (_, from) => ({ line, from })));
  const centres = new Float32Array(3 * stretches.length);
  const radii = new Float32Array(stretches.length);
  stretches.forEach(({ line, from }, i) => {
    const [p, q] = [lines[line][from], lines[line][from + 1]];
    for (const [a, v] of [(p.at.x + q.at.x) / 2, (p.at.y + q.at.y) / 2, (p.at.z + q.at.z) / 2].entries()) centres[3 * i + a] = v;
    // (a little over, for what a place kept in single precision loses)
    radii[i] = (p.at.distanceTo(q.at) / 2 + Math.max(p.w, p.h, q.w, q.h) / 2) * (1 + 1e-5);
  });
  return { lines, stretches, centres, radii };
}

const middle = new THREE.Vector3();
const met = new THREE.Vector3();

/** The residue whose ribbon a ray meets first - the band's own triangles, as drawn - in the ribbon's own frame, and how far along the ray; none, where it meets none. */
export function residueOnRay(band: RibbonBand, ray: THREE.Ray): { residue: number; distance: number } | null {
  let distance = Infinity;
  let residue = -1;
  const { x: ox, y: oy, z: oz } = ray.origin;
  const { x: dx, y: dy, z: dz } = ray.direction;
  for (let i = 0; i < band.stretches.length; i++) {
    const cx = band.centres[3 * i] - ox;
    const cy = band.centres[3 * i + 1] - oy;
    const cz = band.centres[3 * i + 2] - oz;
    const t = cx * dx + cy * dy + cz * dz;
    const r = band.radii[i];
    if (cx * cx + cy * cy + cz * cz - t * t > r * r) continue;
    // (all of it farther than what is met already)
    if (t - r > distance) continue;
    const { line, from } = band.stretches[i];
    const points = band.lines[line];
    const [p, q] = [points[from], points[from + 1]];
    const round = (pt: RibbonPoint) => {
      const up = pt.along.clone().cross(pt.across);
      return Array.from({ length: SIDES }, (_, s) => cornerOf(pt, up, s).at);
    };
    const [a, b] = [round(p), round(q)];
    const meet = (u: THREE.Vector3, v: THREE.Vector3, w: THREE.Vector3, of: number) => {
      const d = ray.intersectTriangle(u, v, w, false, met) ? met.distanceTo(ray.origin) : Infinity;
      if (d < distance) [distance, residue] = [d, of];
    };
    for (let s = 0; s < SIDES; s++) {
      const n = (s + 1) % SIDES;
      meet(a[s], a[n], b[s], p.residue);
      meet(a[n], b[n], b[s], p.residue);
      // (each end closed)
      if (from === 0) meet(middle.copy(p.at), a[n], a[s], p.residue);
      if (from === points.length - 2) meet(middle.copy(q.at), b[s], b[n], q.residue);
    }
  }
  return residue < 0 ? null : { residue, distance };
}
