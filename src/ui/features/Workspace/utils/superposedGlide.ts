/**
 * How superposed structures are drawn on their way (docs/WORKSPACE.md, *Superposition*): laid on one that stays, each glides there from
 * where it was; and from then on they move and turn as one body, at every moment of it. Were each eased by itself, as molecules are, a turn
 * would carry one's middle round after it had turned, and the structures would come apart until they stood still.
 *
 * So what is eased is where the first stands and how it is turned - at once under a drag, as any molecule - and, apart from that, where each
 * stands against the first: that changes only as one is laid there, or another of its frames is shown. The page's three.js layers read here
 * where each is drawn (components/Molecule3DView); it holds nothing of the document.
 */
import * as THREE from "three";
import { TAU, follow } from "../../../theme/motion";
import type { EditorState, Turn3D } from "../store/types";
import { atomsFrom, middleGoes, middleMoved } from "./heldStill";
import { magnifiedOf, placesOf } from "./molecule3d";
import { superpositionsIn } from "./superposition3d";

/** Where a molecule's middle is drawn, and how it is turned. */
export type Drawn3D = { p: THREE.Vector3; q: THREE.Quaternion };

/** A turn read as followed at once, under this angle in a frame of the page: a hand's, or a coast's; a larger one - an undone turn - is gone over to. */
export const TURN_FOLLOWED = 0.3;
/** Within this much a way is over, in the page's units and in radians. */
const THERE = 1e-4;

type Group = Drawn3D & { first: number; k: number; rel: Map<number, Drawn3D> };

const quaternion = (t: Turn3D | undefined) => (t ? new THREE.Quaternion(...t) : new THREE.Quaternion());

/** `now` brought nearer to `to`; whether it is still on its way. */
function nearer(now: Drawn3D, to: Drawn3D, by: number): boolean {
  if (now.p.distanceTo(to.p) <= THERE && now.q.angleTo(to.q) <= THERE) {
    now.p.copy(to.p);
    now.q.copy(to.q);
    return false;
  }
  now.p.lerp(to.p, by);
  now.q.slerp(to.q, by);
  return true;
}

export class SuperposedGlide {
  /** The middle of each structure drawn, across, its lowest point on the page and its highest, and its sides: by its id. */
  readonly lows = new Map<number, { x: number; y: number; top: number; x0: number; x1: number }>();
  /** Where a superposition's chip hangs, by its number: its structures' own chips under it. */
  readonly feet = new Map<number, { x: number; y: number }>();
  /** The top right corner of each structure drawn, and whether a sign of its notice stands there. */
  private corners = new Map<number, { x: number; y: number; signed: boolean }>();
  private seen = new Map<number, Drawn3D>();
  private groups = new Map<number, Group>();
  private drawn = new Map<number, Drawn3D>();
  /** The atoms each was last drawn with: others now, its middle is another (utils/heldStill). */
  private atoms = new Map<number, EditorState["molecules3d"][number]["atoms"]>();

  /** Told where a molecule is drawn, each time it is: what one laid on another sets out from. */
  saw(id: number, p: THREE.Vector3, q: THREE.Quaternion): void {
    const at = this.seen.get(id);
    if (at) {
      at.p.copy(p);
      at.q.copy(q);
    } else this.seen.set(id, { p: p.clone(), q: q.clone() });
  }

  /** Where a structure of a superposition is drawn in this frame of the page; none, a molecule by itself. */
  at(id: number): Drawn3D | undefined {
    return this.drawn.get(id);
  }

  /**
   * Told the top right corner of structure `id` of superposition `of`, as it is seen, and whether it has a sign there (components/NotesMark3D):
   * where its marks stand - at the corner of all of them, their signs in one row, in their order. `before`: how many signs stand before
   * its own; `after`: how many beside its own the mark of how large they are shown comes after.
   */
  corner(of: number, id: number, at: { x: number; y: number; signed: boolean }): { x: number; y: number; before: number; after: number } {
    this.corners.set(id, at);
    const ids = [...(this.groups.get(of)?.rel.keys() ?? [id])];
    const all = ids.flatMap((k) => this.corners.get(k) ?? []);
    const signed = (these: readonly number[]) => these.filter((k) => this.corners.get(k)?.signed).length;
    return {
      x: Math.max(at.x, ...all.map((c) => c.x)),
      y: Math.max(at.y, ...all.map((c) => c.y)),
      before: signed(ids.slice(0, Math.max(ids.indexOf(id), 0))),
      after: signed(ids) - (at.signed ? 1 : 0),
    };
  }

  /** One frame of the page, `dt` seconds long: whether any is still on its way. `atOnce`, whether they follow a hand or the keys now. */
  step(st: Pick<EditorState, "molecules3d" | "turns3d">, atOnce: (ids: readonly number[]) => boolean, dt: number): boolean {
    const laid = superpositionsIn(st.molecules3d);
    if (!laid.size && !this.groups.size) return false;
    const by = 1 - Math.exp(-dt / TAU.place);
    let moving = false;
    this.drawn.clear();
    for (const id of this.groups.keys()) {
      if (laid.has(id)) continue;
      this.groups.delete(id);
      this.feet.delete(id);
    }
    for (const [id, of] of laid) {
      const [first] = of;
      const stands: Drawn3D = { p: new THREE.Vector3(first.at.x, first.at.y, first.at.z ?? 0), q: quaternion(st.turns3d[first.id]) };
      const k = magnifiedOf(first);
      let g = this.groups.get(id);
      // (another of them first - the one that was, deleted: from where that one is drawn)
      if (!g || g.first !== first.id) {
        const from = this.seen.get(first.id) ?? stands;
        g = { first: first.id, p: from.p.clone(), q: from.q.clone(), k, rel: new Map() };
        this.groups.set(id, g);
      }
      this.held(g, of);
      if (atOnce(of.map((m) => m.id))) g.p.copy(stands.p);
      else if (g.p.distanceTo(stands.p) > THERE) {
        g.p.lerp(stands.p, by);
        moving = true;
      }
      if (g.q.angleTo(stands.q) < TURN_FOLLOWED) g.q.copy(stands.q);
      else {
        g.q.slerp(stands.q, by);
        moving = true;
      }
      if (g.k !== k) {
        // (as the molecules themselves go over to how large they are shown: components/Molecule3DView)
        const next = Math.exp(follow(Math.log(g.k), Math.log(k), dt, TAU.place));
        g.k = Math.abs(Math.log(next / k)) < 1e-3 ? k : next;
        moving = true;
      }
      const back = stands.q.clone().invert();
      const was = g.q.clone().invert();
      for (const m of of) {
        const goal: Drawn3D = {
          p: new THREE.Vector3(m.at.x, m.at.y, m.at.z ?? 0).sub(stands.p).applyQuaternion(back).divideScalar(k),
          q: back.clone().multiply(quaternion(st.turns3d[m.id])),
        };
        let rel = g.rel.get(m.id);
        if (!rel) {
          const from = this.seen.get(m.id);
          rel = from && m !== first ? { p: from.p.clone().sub(g.p).applyQuaternion(was).divideScalar(g.k), q: was.clone().multiply(from.q) } : goal;
          g.rel.set(m.id, rel);
        }
        if (m === first) {
          rel.p.copy(goal.p);
          rel.q.copy(goal.q);
        } else if (nearer(rel, goal, by)) moving = true;
        this.drawn.set(m.id, { p: rel.p.clone().multiplyScalar(g.k).applyQuaternion(g.q).add(g.p), q: g.q.clone().multiply(rel.q) });
      }
      for (const n of g.rel.keys()) if (!of.some((m) => m.id === n)) g.rel.delete(n);
    }
    return moving;
  }

  /** Structures whose atoms have changed: where each is drawn told about its middle as it is now, so that the atoms it keeps, and every other structure, hold still. */
  private held(g: Group, of: EditorState["molecules3d"]): void {
    for (const m of of) {
      const was = this.atoms.get(m.id);
      this.atoms.set(m.id, m.atoms);
      const rel = g.rel.get(m.id);
      const from = was && was !== m.atoms && rel ? atomsFrom(was, m.atoms) : null;
      if (!was || !from || !rel) continue;
      const about = (atoms: typeof was) => ({ atoms, places: placesOf(atoms.flatMap((a) => [a.x, a.y, a.z]), atoms.length) });
      const by = middleMoved(about(was), about(m.atoms), from);
      if (m.id !== g.first) rel.p.sub(by.applyQuaternion(rel.q));
      else {
        for (const [id, r] of g.rel) if (id !== m.id) r.p.add(by);
        middleGoes(g.p, g.q, g.k, by);
      }
    }
  }

  /** The molecules on the page now: what was kept of any other let go of. */
  keep(ids: ReadonlySet<number>): void {
    for (const id of this.seen.keys()) if (!ids.has(id)) this.seen.delete(id);
    for (const id of this.atoms.keys()) if (!ids.has(id)) this.atoms.delete(id);
    for (const id of this.lows.keys()) if (!ids.has(id)) this.lows.delete(id);
    for (const id of this.corners.keys()) if (!ids.has(id)) this.corners.delete(id);
  }
}
