import * as THREE from "three";
import { frameStep } from "../../../theme/motion";
import type { Style3D } from "../../../../lib/chem/style3d";
import type { Molecule3D } from "../store/types";
import { bentLinesOf, drawnLines, WORLD_PER_ANGSTROM, type FrameBonds, type Look, type Solid } from "../utils/molecule3d";
import { occludedMaterial, type Occluded } from "../utils/occlusionMaterial";
import { outlineMaterial } from "../utils/outlineMaterial";
import { domeGeometry, paleRibbonMaterial, paleUniforms, withPale } from "../utils/paleMaterial";
import { ribbonMesh, ribbonsBy } from "../utils/ribbon";
import { bentStickGeometry } from "../utils/stickBend";
import { ALIKE, BENT_RINGS, cappedAt, frameKey, framesDrawn, framesMost, laidFrame, partsOf, rimSegments, roundnessOf, strengthsOf, thinned, type Laid, type Parts } from "../utils/together3d";

/**
 * When a molecule's other conformers are drawn: over the page, before the
 * molecules (whose order this is counted from), their glow and all that is
 * drawn with them - first the others' depth, then their colours
 * (utils/paleMaterial).
 */
export const TOGETHER_ORDER = -1.5;
/** How they come and go together, and how each goes over to another strength, place or look, in seconds. */
const TAU = 0.08;
/** How long, in ms, laying them out may take of a frame of the page: the rest of them in the next. */
const LAY_MS = 4;
/** About how many triangles a residue's ribbon has (utils/ribbon). */
const RESIDUE_TRIANGLES = 160;

/** What the molecule's own materials are now, which the others' follow. */
export type Alike = {
  atoms: THREE.MeshStandardMaterial;
  bonds: THREE.MeshStandardMaterial | null;
  /** What its balls' and sticks' materials are taught (components/shading3d): their fades, lines and colours shared. */
  atomsTaught: Occluded;
  bondsTaught: Occluded | null;
  outlines: Record<"atoms" | "bonds" | "bent", { material: THREE.MeshBasicMaterial; width: { value: number }; /** How strong it is of itself, where the molecule is drawn less than that. */ ink?: number }>;
  /** Whether its style's line is drawn now. */
  outlined: boolean;
  /** Its atoms' colours as they are drawn now: linear RGB, three to an atom; and which of their balls carry the style's lines (1, or 0). */
  colours: Float32Array;
  lined: ArrayLike<number> | null;
  segments: { balls: number; sticks: number };
};

/** What the layer is to show now. */
export type Shown = {
  on: boolean;
  drawn: Molecule3D;
  solid: Solid;
  style: Style3D;
  look: Look;
  fb: FrameBonds | null;
  weights?: readonly number[];
  /** Whether each is as strong as its share (utils/together3d `strengthsOf`). */
  byShare: boolean;
  /** The frame the molecule itself stands in - null, on its way from one to another. */
  resting: number | null;
  /** This frame alone, going over to another as it changes: the molecule itself, drawn paler (utils/memberLook). None, every frame. */
  only?: number | null;
  like: Alike;
};

const noRaycast = () => {};
const sizeOf = (kind: "balls" | "straight" | "bent", segments: number) =>
  kind === "balls" ? domeGeometry(segments) : kind === "bent" ? bentStickGeometry(segments, BENT_RINGS) : new THREE.CylinderGeometry(1, 1, 1, segments, 1, !cappedAt(segments));

/** One kind of what the others are drawn with - their balls, their straight sticks, their curving ones - each frame's after another's. */
class Kind {
  readonly group = new THREE.Group();
  per = 0;
  private meshes: THREE.InstancedMesh[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private segments = 0;
  private lineSegments = 0;
  matrices!: THREE.InstancedBufferAttribute;
  strengths!: THREE.InstancedBufferAttribute;
  colours: THREE.InstancedBufferAttribute[] = [];
  bends: THREE.InstancedBufferAttribute | null = null;
  lined: THREE.InstancedBufferAttribute | null = null;

  constructor(
    readonly kind: "balls" | "straight" | "bent",
    /** Its depth's and its colours' materials, and its line's. */
    private materials: readonly [THREE.Material, THREE.Material],
    private lines: readonly [THREE.Material, THREE.Material],
  ) {}

  /** Room made for `blocks` frames of `per` instances each. */
  make(blocks: number, per: number, order: number) {
    this.clear();
    this.per = per;
    const n = blocks * per;
    if (!n) return;
    this.matrices = new THREE.InstancedBufferAttribute(new Float32Array(16 * n), 16).setUsage(THREE.DynamicDrawUsage);
    this.strengths = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    // (a ball its atom's colour; a stick its two ends')
    this.colours = Array.from({ length: this.kind === "balls" ? 1 : 2 }, () => new THREE.InstancedBufferAttribute(new Float32Array(3 * n), 3).setUsage(THREE.DynamicDrawUsage));
    this.bends = this.kind === "bent" ? new THREE.InstancedBufferAttribute(new Float32Array(4 * n), 4) : null;
    this.lined = this.kind === "balls" ? new THREE.InstancedBufferAttribute(new Float32Array(n), 1) : null;
    const placeholder = new THREE.BufferGeometry();
    for (const [k, material] of [...this.materials, ...this.lines].entries()) {
      const mesh = new THREE.InstancedMesh(placeholder, material, 0);
      mesh.instanceMatrix = this.matrices;
      if (this.kind === "balls" && k < 2) mesh.instanceColor = this.colours[0];
      mesh.frustumCulled = false;
      mesh.raycast = noRaycast;
      mesh.renderOrder = order + (k % 2 ? 0.1 : 0);
      mesh.visible = false;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
    this.segments = this.lineSegments = 0;
  }

  /** As round as `segments` have it - the balls' line, a ball of its own, no finer than `line`. */
  round(segments: number, line: number) {
    if (!this.meshes.length || (this.segments === segments && this.lineSegments === line)) return;
    this.segments = segments;
    this.lineSegments = line;
    const old = this.geometries;
    const body = sizeOf(this.kind, segments);
    const rim = this.kind === "balls" ? new THREE.SphereGeometry(1, line, Math.max(4, line / 2)) : body;
    this.geometries = rim === body ? [body] : [body, rim];
    for (const g of this.geometries) {
      g.setAttribute("paleStrength", this.strengths);
      if (this.bends) g.setAttribute("stickBend", this.bends);
      if (this.lined && g === body) g.setAttribute("ballLined", this.lined);
      if (this.kind !== "balls") {
        g.setAttribute("bondEndA", this.colours[0]);
        g.setAttribute("bondEndB", this.colours[1]);
      }
    }
    this.meshes.forEach((m, k) => (m.geometry = k < 2 ? body : rim));
    this.letGo(old);
  }

  /** How many frames are drawn, and whether with their line. */
  show(blocks: number, outlined: boolean) {
    this.meshes.forEach((m, k) => {
      m.count = blocks * this.per;
      m.visible = m.count > 0 && (k < 2 || outlined);
    });
  }

  // (what each instance carries taken off first: three's dispose deletes the buffers of all a geometry still lists - utils/largeDrawing `carriedInstanced`)
  private letGo(geometries: THREE.BufferGeometry[]) {
    for (const g of geometries) {
      for (const [name, a] of Object.entries(g.attributes)) if (a instanceof THREE.InstancedBufferAttribute) g.deleteAttribute(name);
      g.dispose();
    }
  }

  clear() {
    for (const m of this.meshes) {
      m.removeFromParent();
      m.dispose();
    }
    this.meshes = [];
    for (const g of this.geometries) g.dispose();
    this.geometries = [];
  }
}

/** One frame drawn: which it is - told by where its atoms are (`key`; `id`, one of its own where two are alike) - how strongly now, and how strongly it is to be: as is usual, and by its share. */
type Block = { id: string; key: string; frame: number; strength: number; usual: number; share: number; drawn?: number; leaving?: true };

/** Frames being laid out: those to be drawn, and what of them has been laid. */
type Plan = Pick<Shown, "solid" | "drawn" | "style" | "look" | "fb" | "weights" | "only"> & { parts: Parts; lineBond: number[]; blocks: Block[]; laid: Laid[]; next: number; first: boolean };

const KINDS = ["balls", "straight", "bent"] as const;
/** What the one frame drawn alone is told by. */
const ONLY = "only";

/**
 * A molecule's other conformers, drawn (utils/together3d; the pale materials,
 * utils/paleMaterial): every frame's balls and sticks as instances, the
 * strongest first. Made when they are first shown and let go of once they
 * have faded out: off, they cost nothing.
 *
 * Laid out a few milliseconds a frame of the page, however many there are,
 * so that the page never waits on them. As the set changes - a search
 * bringing more, another look, another style - each goes from where it was
 * drawn to where it is now, a new one growing in where it stands and one no
 * longer in the set going out so. As the molecule goes from one conformer to
 * another it leaves the first one's paler self standing, and covers the
 * second's: only the molecule moves.
 */
export default class TogetherLayer {
  readonly group = new THREE.Group();
  private pale = paleUniforms();
  private kinds: Record<(typeof KINDS)[number], Kind>;
  private solids: THREE.MeshStandardMaterial[];
  private rims: ReturnType<typeof outlineMaterial>[];
  private ribbonMaterials: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private ribbons = new Map<string, { meshes: THREE.Mesh[]; strength: number }>();
  private blocks: Block[] = [];
  private parts: Parts | null = null;
  private lineBond: number[] = [];
  private bonds: Molecule3D["bonds"] = [];
  private plan: Plan | null = null;
  private room = 0;
  /** About how many triangles one frame's ribbons have, where the look draws them. */
  private ribbonTriangles = 0;
  /** What is on its way from one place to another: each kind's matrices as they were and as they are to be, and how far along. */
  private going: { from: Float32Array[]; to: Float32Array[]; u: number; stay: number } | null = null;
  private level = 0;
  /** What it was last laid out for, or is being. */
  private asked: Plan | null = null;
  /** Faded out for a moment: all its frames laid anew with other parts, to take the place of these. */
  private away = false;
  private coloured = new Float32Array(0);
  /** The frame the molecule itself stands in, by its key: null, none. */
  private resting: string | null | undefined = undefined;
  private rested: { solid: Solid | null; frame: number | null; key: string | null } = { solid: null, frame: null, key: null };
  /** Its shaders made: until then nothing of it is drawn. */
  ready = true;

  constructor(like: Alike) {
    const pale = this.pale;
    const taught = (faced: boolean) => ({ name: "pale", teach: (s: THREE.WebGLProgramParametersWithUniforms) => withPale(s, pale, faced) });
    // (each pass a material of its own, both drawn by one program: a point's depth is then the very same in both)
    const pair = <M extends THREE.Material>(make: () => M): [M, M] => {
      const depth = make();
      const colours = make();
      depth.colorWrite = false;
      depth.depthWrite = true;
      colours.depthWrite = false;
      return [depth, colours];
    };
    const open = { value: 0 };
    const solid = (kind: "atoms" | "bonds", bend: boolean) =>
      pair(() => {
        const m = new THREE.MeshStandardMaterial({ transparent: true });
        const of = kind === "atoms" ? like.atomsTaught : (like.bondsTaught ?? like.atomsTaught);
        // (nothing shades them: worked out for the molecule alone)
        occludedMaterial(m, kind, { bend, like: { ...of, strength: open }, also: taught(kind === "atoms") });
        return m;
      });
    this.solids = [...solid("atoms", false), ...solid("bonds", false), ...solid("bonds", true)];
    this.rims = [false, false, true].flatMap((sticks) => [outlineMaterial(sticks, taught(false)), outlineMaterial(sticks, taught(false))]);
    this.rims.forEach((r, k) => {
      r.material.colorWrite = k % 2 === 1;
      r.material.depthWrite = k % 2 === 0;
      Object.assign(r.fade, like.atomsTaught.fade);
    });
    this.ribbonMaterials = pair(() => paleRibbonMaterial(pale, like.atomsTaught.fade));
    const kind = (k: number) => new Kind(KINDS[k], [this.solids[2 * k], this.solids[2 * k + 1]], [this.rims[2 * k].material, this.rims[2 * k + 1].material]);
    this.kinds = { balls: kind(0), straight: kind(1), bent: kind(2) };
    for (const k of KINDS) this.group.add(this.kinds[k].group);
  }

  /** The order it is drawn in, after the molecules' (`base`). */
  order = 0;

  /** One frame of the page: whether anything is still on its way. Faded out and off, `gone`. */
  step(o: Shown, dt: number, seenBy: number): { moving: boolean; gone: boolean } {
    const step = frameStep(dt);
    const k = 1 - Math.exp(-step / TAU);
    const was = this.asked;
    // (what is being laid out, laid to its end first - a set growing faster than its frames are laid still shows them - unless it is of other atoms)
    const other = !was || was.solid !== o.solid || was.drawn !== o.drawn || was.style !== o.style || was.look !== o.look || was.weights !== o.weights || (was.only ?? null) !== (o.only ?? null);
    if (other && (!this.plan || was!.drawn.atoms.length !== o.drawn.atoms.length)) this.replan(o);
    if (this.plan) this.lay();
    let moving = !!this.plan || other;
    const to = o.on && !this.away ? 1 : 0;
    if (this.ready && (this.blocks.length || !o.on)) {
      const v = this.level + (to - this.level) * k;
      this.level = Math.abs(v - to) < 0.01 ? to : v;
      if (this.level !== to) moving = true;
    }
    if (!o.on && this.level === 0) return { moving: false, gone: true };
    // (from where they were to where they are)
    if (this.going) {
      const g = this.going;
      g.u += (1 - g.u) * k;
      const there = 1 - g.u < 0.004;
      KINDS.forEach((name, i) => {
        const kind = this.kinds[name];
        if (!kind.per) return;
        const out = kind.matrices.array as Float32Array;
        if (there) out.set(g.to[i]);
        else for (let j = 0; j < g.to[i].length; j++) out[j] = g.from[i][j] + (g.to[i][j] - g.from[i][j]) * g.u;
        kind.matrices.needsUpdate = true;
      });
      if (there) {
        // (those leaving, gone)
        this.blocks.length = g.stay;
        this.going = null;
      } else moving = true;
    }
    if (this.rested.solid !== o.solid || this.rested.frame !== o.resting) this.rested = { solid: o.solid, frame: o.resting, key: o.resting === null ? null : frameKey(o.solid.frames[o.resting]) };
    let restrengthened = this.resting !== this.rested.key;
    this.resting = this.rested.key;
    for (const b of this.blocks) {
      const goal = o.byShare ? b.share : b.usual;
      if (b.strength === goal) continue;
      const v = b.strength + (goal - b.strength) * k;
      b.strength = Math.abs(v - goal) < 0.004 ? goal : v;
      restrengthened = true;
      if (b.strength !== goal) moving = true;
    }
    if (restrengthened || this.fresh) this.strengthen();
    if (this.repaint || !this.sameColours(o.like.colours)) this.recolour(o.like);
    this.fresh = false;
    this.follow(o, seenBy);
    return { moving, gone: false };
  }
  /** Whether any of it is to be seen now. */
  get seen(): boolean {
    return this.ready && this.blocks.length > 0 && this.level > 0;
  }
  /** More of its frames laid since they were last given their strengths; the instances made anew, all their strengths and their colours to be given. */
  private fresh = true;
  private moved = true;
  private repaint = true;

  /** Its frames to be laid out anew. */
  private replan(o: Shown) {
    const { solid, drawn, look } = o;
    const lineBond = drawnLines(drawn.bonds).map((l) => l.bond);
    const parts = partsOf(solid, drawn.bonds, lineBond, bentLinesOf(drawn, solid), look, this.sameAtoms(drawn) ? this.parts : null);
    this.ribbonTriangles = RESIDUE_TRIANGLES * solid.bands[look].runs.reduce((s, r) => s + r.residues.length, 0);
    const most = framesMost(parts, o.like.outlined, this.ribbonTriangles);
    const usual = strengthsOf(solid.frames.length, o.weights);
    const shares = strengthsOf(solid.frames.length, o.weights, true);
    const alike = new Map<string, number>();
    const only = o.only ?? null;
    // (one frame alone: the same one whichever it is, so that it goes from where it was to where it is)
    const blocks = only != null ? [{ frame: only, key: ONLY, id: ONLY, strength: ALIKE, usual: ALIKE, share: ALIKE }] : framesDrawn(solid.frames.length, most, o.weights).map((frame): Block => {
      const key = frameKey(solid.frames[frame]);
      const nth = alike.get(key) ?? 0;
      alike.set(key, nth + 1);
      return { frame, key, id: `${key}#${nth}`, strength: (o.byShare ? shares : usual)[frame], usual: usual[frame], share: shares[frame] };
    });
    this.away = false;
    this.asked = this.plan = { solid, drawn, style: o.style, look, fb: o.fb, weights: o.weights, only, parts, lineBond, blocks, laid: [], next: 0, first: !this.blocks.length };
  }

  /** Whether a molecule has the atoms and the bonds of the one its instances are for. */
  private sameAtoms(m: Molecule3D): boolean {
    return this.count === m.atoms.length && this.bonds.length === m.bonds.length;
  }
  private count = 0;

  /** The next of its frames laid out, as many as there is time for in this frame of the page; all laid, drawn. */
  private lay() {
    const plan = this.plan!;
    const started = performance.now();
    if (plan.first && plan.next === 0) this.makeRoom(plan, plan.blocks.length);
    while (plan.next < plan.blocks.length) {
      const j = plan.next++;
      const b = plan.blocks[j];
      const laid = laidFrame(plan, b.frame);
      if (plan.first) {
        // (put in at once: the strongest first, each later one coming in as it is laid)
        this.put(j, laid);
        if (this.level > 0.2) b.strength = 0;
        this.blocks.push(b);
        this.fresh = true;
      } else plan.laid.push(laid);
      this.ribbon(b, plan);
      if (performance.now() - started > LAY_MS) break;
    }
    if (plan.next < plan.blocks.length) return;
    const same = !!this.parts && sameParts(this.parts, plan.parts) && this.lineBond.length === plan.lineBond.length;
    // (other parts than these, which cannot go over into them: they give way first, then those come)
    this.away = !plan.first && !same && this.level > 0;
    if (this.away) return;
    this.plan = null;
    if (plan.first) return;
    const before = this.blocks;
    const was = new Map(before.map((b, i) => [b.id, i]));
    // each from where it was drawn - a new one from nothing where it stands - to where it is; those gone from the set, to nothing
    const old = KINDS.map((name) => (this.kinds[name].per ? Float32Array.from((this.kinds[name].matrices.array as Float32Array).subarray(0, 16 * this.kinds[name].per * before.length)) : new Float32Array(0)));
    const oldBends = this.kinds.bent.per ? Float32Array.from(this.kinds.bent.bends!.array as Float32Array) : new Float32Array(0);
    const has = new Set(plan.blocks.map((b) => b.id));
    const leaving = same ? before.map((b, i) => ({ b, i })).filter(({ b }) => !has.has(b.id)) : [];
    for (const [key, r] of this.ribbons) if (!has.has(key)) this.dropRibbon(key, r);
    const blocks: Block[] = [...plan.blocks, ...leaving.map(({ b }): Block => ({ ...b, frame: -1, leaving: true }))];
    this.makeRoom(plan, blocks.length);
    const from: Float32Array[] = [];
    const to: Float32Array[] = [];
    KINDS.forEach((name, i) => {
      const kind = this.kinds[name];
      const size = 16 * kind.per;
      const f = new Float32Array(size * blocks.length);
      const t = new Float32Array(size * blocks.length);
      if (size) {
        blocks.forEach((b, j) => {
          const at = same ? was.get(b.id) : undefined;
          const here = at === undefined ? null : old[i].subarray(size * at, size * (at + 1));
          if (b.leaving) {
            f.set(here!, size * j);
            t.set(thinned(here!, name !== "balls"), size * j);
          } else {
            const goal = plan.laid[j][name];
            t.set(goal, size * j);
            f.set(here ?? (same ? thinned(goal, name !== "balls") : goal), size * j);
          }
          if (name === "bent") kind.bends!.set(b.leaving ? oldBends.subarray(4 * kind.per * at!, 4 * kind.per * (at! + 1)) : plan.laid[j].bends, 4 * kind.per * j);
        });
        (kind.matrices.array as Float32Array).set(f);
        kind.matrices.needsUpdate = true;
        if (kind.bends) kind.bends.needsUpdate = true;
      }
      from.push(f);
      to.push(t);
    });
    // (one drawn already goes over to its new strength; a new one has its own, growing)
    for (const b of plan.blocks) {
      const at = was.get(b.id);
      if (at !== undefined && before[at]) b.strength = before[at].strength;
    }
    this.blocks = blocks;
    this.going = { from, to, u: 0, stay: plan.blocks.length };
    this.fresh = true;
  }

  /** Room for `blocks` frames of a plan's parts, all their instances anew. */
  private makeRoom(plan: Plan, blocks: number) {
    const { parts } = plan;
    this.parts = parts;
    this.lineBond = plan.lineBond;
    this.bonds = plan.drawn.bonds;
    this.count = plan.drawn.atoms.length;
    this.room = blocks;
    this.moved = this.repaint = true;
    this.kinds.balls.make(blocks, parts.atoms.length, this.order);
    this.kinds.straight.make(blocks, parts.straight.length, this.order);
    this.kinds.bent.make(blocks, parts.bent.length, this.order);
  }

  private put(j: number, laid: Laid) {
    for (const name of KINDS) {
      const kind = this.kinds[name];
      if (!kind.per) continue;
      kind.matrices.set(laid[name], 16 * kind.per * j);
      kind.matrices.addUpdateRange(16 * kind.per * j, 16 * kind.per);
      kind.matrices.needsUpdate = true;
      if (kind.bends) {
        kind.bends.set(laid.bends, 4 * kind.per * j);
        kind.bends.addUpdateRange(4 * kind.per * j, 4 * kind.per);
        kind.bends.needsUpdate = true;
      }
    }
  }

  /** A frame's ribbons, where the look draws its chains so. */
  private ribbon(b: Block, plan: Plan) {
    const known = this.ribbons.get(b.id);
    if (known) this.dropRibbon(b.id, known);
    const { runs, through } = plan.solid.bands[plan.look];
    if (!runs.length || !plan.drawn.biopolymer) return;
    const made = ribbonMesh(plan.solid.frames[b.frame], runs, plan.drawn.biopolymer, ribbonsBy(plan.style.ribbonColours, plan.drawn.chainsDrawn?.[plan.look]), 1, WORLD_PER_ANGSTROM, through);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(made.positions, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(made.normals, 3));
    g.setAttribute("color", new THREE.BufferAttribute(made.colours, 3));
    g.setAttribute("paleStrength", new THREE.BufferAttribute(new Float32Array(made.positions.length / 3), 1));
    g.setIndex(new THREE.BufferAttribute(made.indices, 1));
    const meshes = this.ribbonMaterials.map((material, k) => {
      const mesh = new THREE.Mesh(g, material);
      mesh.frustumCulled = false;
      mesh.raycast = noRaycast;
      mesh.renderOrder = this.order + (k ? 0.1 : 0);
      this.group.add(mesh);
      return mesh;
    });
    this.ribbons.set(b.id, { meshes, strength: -1 });
  }

  private dropRibbon(key: string, r: { meshes: THREE.Mesh[] }) {
    r.meshes[0].geometry.dispose();
    for (const m of r.meshes) m.removeFromParent();
    this.ribbons.delete(key);
  }

  /** Each frame's strength given to what it is drawn with. */
  private strengthen() {
    this.blocks.forEach((b, j) => {
      const s = b.key === this.resting ? 0 : b.strength;
      if (b.drawn === s && !this.moved) return;
      b.drawn = s;
      for (const name of KINDS) {
        const { per, strengths } = this.kinds[name];
        if (!per) continue;
        (strengths.array as Float32Array).fill(s, per * j, per * (j + 1));
        // (its own alone sent to the graphics card)
        strengths.addUpdateRange(per * j, per);
        strengths.needsUpdate = true;
      }
      const r = this.ribbons.get(b.id);
      if (r && r.strength !== s) {
        r.strength = s;
        const at = r.meshes[0].geometry.getAttribute("paleStrength") as THREE.BufferAttribute;
        (at.array as Float32Array).fill(s);
        at.needsUpdate = true;
        for (const m of r.meshes) m.visible = s > 0;
      }
    });
    this.moved = false;
  }

  private sameColours(c: Float32Array): boolean {
    if (c.length !== this.coloured.length) return false;
    for (let i = 0; i < c.length; i++) if (c[i] !== this.coloured[i]) return false;
    return true;
  }

  /** Every frame's balls and sticks in the colours the molecule's atoms are drawn in now. */
  private recolour(like: Alike) {
    const c = like.colours;
    const { parts, bonds } = this;
    // (those of other atoms: until these are laid anew, as they are)
    if (!parts || c.length !== 3 * this.count) return;
    this.coloured = Float32Array.from(c);
    this.repaint = false;
    const fill = (at: THREE.InstancedBufferAttribute, atoms: Int32Array) => {
      const one = new Float32Array(3 * atoms.length);
      atoms.forEach((i, k) => one.set(c.subarray(3 * i, 3 * i + 3), 3 * k));
      for (let j = 0; j < this.room; j++) (at.array as Float32Array).set(one, one.length * j);
      at.needsUpdate = true;
    };
    const ends = drawnLines(bonds);
    const { balls, straight, bent } = this.kinds;
    if (balls.per) {
      fill(balls.colours[0], parts.atoms);
      const one = Float32Array.from(parts.atoms, (i) => like.lined?.[i] ?? 0);
      for (let j = 0; j < this.room; j++) (balls.lined!.array as Float32Array).set(one, one.length * j);
      balls.lined!.needsUpdate = true;
    }
    for (const [kind, lines] of [
      [straight, parts.straight],
      [bent, parts.bent],
    ] as const) {
      if (!kind.per) continue;
      fill(kind.colours[0], lines.map((l) => ends[l].a));
      fill(kind.colours[1], lines.map((l) => ends[l].b));
    }
  }

  /** The molecule's own finish, lines and roundness, as they are now. */
  private follow(o: Shown, seenBy: number) {
    const { like } = o;
    this.pale.paleLevel.value = this.level * seenBy;
    this.group.visible = this.ready && this.pale.paleLevel.value > 0;
    this.solids.forEach((m, k) => {
      const of = k < 2 ? like.atoms : like.bonds;
      if (!of) return;
      m.roughness = of.roughness;
      m.metalness = of.metalness;
      m.color.copy(of.color);
    });
    for (const m of this.ribbonMaterials) {
      m.roughness = like.atoms.roughness;
      m.metalness = like.atoms.metalness;
    }
    const rims = [like.outlines.atoms, like.outlines.bonds, like.outlines.bent];
    this.rims.forEach((r, k) => {
      const of = rims[k >> 1];
      r.width.value = of.width.value;
      r.material.color.copy(of.material.color);
      r.material.opacity = of.ink ?? (seenBy > 0 ? of.material.opacity / seenBy : 0);
    });
    const n = this.blocks.length;
    // (as round as there is room for, all of them laid - so that none changes as more come in - and never rounder than the molecule's own)
    const round = this.parts ? roundnessOf(this.parts, this.room, like.outlined, this.ribbonTriangles) : 8;
    const ball = Math.min(like.segments.balls, round);
    const stick = Math.min(like.segments.sticks, round);
    this.kinds.balls.round(ball, rimSegments(ball));
    this.kinds.straight.round(stick, stick);
    this.kinds.bent.round(stick, stick);
    for (const name of KINDS) this.kinds[name].show(n, like.outlined);
  }

  dispose() {
    this.group.removeFromParent();
    for (const name of KINDS) this.kinds[name].clear();
    for (const [key, r] of this.ribbons) this.dropRibbon(key, r);
    for (const m of [...this.solids, ...this.rims.map((r) => r.material), ...this.ribbonMaterials]) m.dispose();
  }
}

function sameParts(a: Parts, b: Parts): boolean {
  const same = (x: Int32Array, y: Int32Array) => x.length === y.length && x.every((v, i) => v === y[i]);
  return same(a.atoms, b.atoms) && same(a.straight, b.straight) && same(a.bent, b.bent);
}
