/**
 * What `set` sets of a molecule in 3D in the frame (docs/CONVERSATIONS.md, *A molecule in 3D*): how it is turned, the frame it shows,
 * and its measurements - each through the calls the person's own controls end in: the selection's handle (`setTurn3d`, then
 * `keepTurns3d` as it is let go), the frames chip (`setFrame3d`), *Measure* and *Set distance…* (`measure3d`, then `setMeasure3d` as a
 * value is typed). How it is turned and which frame it shows are the view's (docs/WORKSPACE.md, *What is the view's*): kept, as a turn
 * by the handle is, as a step of the document's (`keepTurns3d`, `keepFrames3d`), so that they are in the turn's one change set -
 * *Discard* and undo put them back. Nothing here runs a program: a value set moves atoms as the person's typed one does.
 */
import * as THREE from "three";
import { refText, type Ref } from "../../../../lib/chem/reference";
import type { WorkspaceDocument } from "../document";
import type { Molecule3D, Turn3D } from "../store/types";
import { firstTurn } from "../utils/firstTurn";
import { movingAtoms, placesOf, settable, SET_LIMITS, valueOf } from "../utils/edit3d";
import { kindOf, type MeasureKind } from "../utils/measure3d";
import { bondsAt, isForming } from "../utils/molecule3d";
import { no, type Changed, type PageCalls, type Planned } from "./change";
import { inScope, type Scope } from "./scope";
import { frameShownOf, framesIn, measureRead, NO_SUCH, turnRead, type View3D } from "./tools";

/** What `set` sets of a molecule in 3D, one at a time - `value` goes with `measure`: its turn, the frame it shows (`show`, never named "frame": a conversation's frame is the person's), a measurement, a forming bond marked (`forming`, with which `marked` goes). */
export const VIEW_KEYS = ["turn", "show", "measure", "forming"] as const;
export type ViewKey = (typeof VIEW_KEYS)[number];

/** The page's axes a turn is about: x to the right, y up, z toward the person. */
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) } as const;
const TURN_KEYS = ["x", "y", "z", "first"];

/** What `set` will do to a molecule in 3D. Its atoms by index, from 0. */
export type View3DPlan =
  | { what: "turn"; id: number; was?: Turn3D; turn: Turn3D }
  | { what: "frame"; id: number; was?: number; frame: number; count: number }
  | { what: "measure"; id: number; atoms: number[]; frame: number }
  | { what: "value"; id: number; atoms: number[]; kind: MeasureKind; value: number }
  | { what: "forming"; id: number; atoms: [number, number]; on: boolean };

export const VIEW_EXAMPLES: Readonly<Record<ViewKey, string>> = {
  turn: '{"command": "set", "id": "molecule:3", "turn": {"y": 90}}',
  show: '{"command": "set", "id": "molecule:3", "show": 2}',
  measure: '{"command": "set", "id": "molecule:3", "measure": [1, 2, 3, 4], "value": 180}',
  forming: '{"command": "set", "id": "molecule:3", "forming": [1, 5]}',
};

/** Its kind's name, as the answer and the refusals say it. */
const KIND_WORD: Record<MeasureKind, string> = { distance: "distance", angle: "angle", torsion: "torsion angle" };
const UNIT: Record<MeasureKind, string> = { distance: "angstroms", angle: "degrees", torsion: "degrees" };

const same = (a: readonly number[], b: readonly number[]) => a.join() === b.join() || a.join() === [...b].reverse().join();

/**
 * `set` of a molecule in 3D planned: the molecule named, in scope, and the one thing set of it, checked as the person's control would
 * take it - from the view as the page shows it now (`view`). Refused, saying why: a name not in scope (as every tool answers one), a
 * thing set on what is not a molecule in 3D, and each refusal of its own below.
 */
export function planView3d(page: WorkspaceDocument, scope: Scope, ref: Ref, args: Record<string, unknown>, key: ViewKey, view: View3D | undefined): Planned<View3DPlan> {
  if (!("thing" in ref) || ref.thing !== "molecule") return { ok: false, why: `"${key}" is set on a molecule in 3D. Name one as list names it: ${VIEW_EXAMPLES[key]}` };
  const id = ref.id;
  if (!inScope(page, scope).molecule.includes(id)) return { ok: false, why: NO_SUCH };
  const m = page.molecules3d!.find((x) => x.id === id)!;
  if (key === "turn") return planTurn(m, args.turn, view);
  if (key === "show") return planFrame(m, args.show as number, view);
  if (key === "forming") return planForming(m, args.forming as number[], args.marked !== false);
  return planMeasure(m, args.measure as number[], args.value as number | undefined, view);
}

/** A turn: degrees about the page's axes, x then y then z, each from where the one before left it - from how it is turned now, or (`first`) as it was first seen. */
function planTurn(m: Molecule3D, asked: unknown, view: View3D | undefined): Planned<View3DPlan> {
  const t = asked as Record<string, unknown>;
  const form = `{"x": 0, "y": 90, "z": 0} - degrees about the page's axes - or {"first": true}: ${VIEW_EXAMPLES.turn}`;
  if (Object.keys(t).some((k) => !TURN_KEYS.includes(k))) return { ok: false, why: `"turn" takes "x", "y", "z" and "first": ${form}` };
  for (const k of ["x", "y", "z"] as const)
    if (t[k] !== undefined && (typeof t[k] !== "number" || !Number.isFinite(t[k]) || Math.abs(t[k]) > 360)) return { ok: false, why: `"${k}" is a number of degrees from -360 to 360: ${form}` };
  if (t.first !== undefined && typeof t.first !== "boolean") return { ok: false, why: `"first" is true or false: ${form}` };
  const by = (["x", "y", "z"] as const).filter((k) => typeof t[k] === "number" && t[k] !== 0);
  if (!by.length && t.first !== true) return { ok: false, why: `Say how far to turn it: ${form}` };
  const was = view?.turns3d[m.id];
  // (as first seen: as *Reset orientation* gives it back - utils/firstTurn - none for one lying as its drawing lies)
  const from = t.first === true ? firstTurn(m) : was;
  const q = from ? new THREE.Quaternion(...from) : new THREE.Quaternion();
  // (each about the page's own axis, as a drag across it turns it: utils/molecule3d, Molecules3D `turnBy`)
  for (const k of by) q.premultiply(new THREE.Quaternion().setFromAxisAngle(AXES[k], THREE.MathUtils.degToRad(t[k] as number))).normalize();
  const turn: Turn3D = [q.x, q.y, q.z, q.w];
  const now = new THREE.Quaternion(...(was ?? [0, 0, 0, 1]));
  if (Math.abs(now.dot(q)) > 1 - 1e-12) return { ok: false, why: "The molecule is turned so already: nothing was changed" };
  return { ok: true, plan: { what: "turn", id: m.id, ...(was ? { was } : {}), turn } };
}

/** A frame shown, counted from 1 as its chip counts them. */
function planFrame(m: Molecule3D, frame: number, view: View3D | undefined): Planned<View3DPlan> {
  const count = framesIn(m);
  if (count === 1) return { ok: false, why: "The molecule has one frame: there is no other to show" };
  if (frame > count) return { ok: false, why: `The molecule has ${count} frames: give one from 1 to ${count}, as ${VIEW_EXAMPLES.show}` };
  const shown = frameShownOf(m, view);
  if (shown === frame - 1) return { ok: false, why: `The molecule shows frame ${frame} already: nothing was changed` };
  const was = view?.frames3d[m.id];
  return { ok: true, plan: { what: "frame", id: m.id, ...(was != null ? { was } : {}), frame: frame - 1, count } };
}

/** Two atoms, by number from 1, marked as joined by a forming bond - or, not `on`, no longer. */
function planForming(m: Molecule3D, numbers: readonly number[], on: boolean): Planned<View3DPlan> {
  const n = m.atoms.length;
  const [a, b] = numbers.map((x) => x - 1);
  if (a === b) return { ok: false, why: `Name each atom once: ${VIEW_EXAMPLES.forming}` };
  if (numbers.some((x) => x > n)) return no(`The molecule has ${n} atoms`, `Number them from 1 to ${n}, as read lists them`, VIEW_EXAMPLES.forming);
  if (isForming(m, a, b) === on) return { ok: false, why: `Those two atoms are ${on ? "marked so already" : "not marked so"}: nothing was changed` };
  return { ok: true, plan: { what: "forming", id: m.id, atoms: [a, b], on } };
}

/** A measurement of two, three or four atoms, by number from 1 - and, with `value`, set to it, in the frame shown. */
function planMeasure(m: Molecule3D, numbers: readonly number[], value: number | undefined, view: View3D | undefined): Planned<View3DPlan> {
  const n = m.atoms.length;
  if (new Set(numbers).size !== numbers.length) return { ok: false, why: `Name each atom once: ${VIEW_EXAMPLES.measure}` };
  if (numbers.some((a) => a > n)) return no(`The molecule has ${n} atoms`, `Number them from 1 to ${n}, as read lists them`, VIEW_EXAMPLES.measure);
  const atoms = numbers.map((a) => a - 1);
  const kind = kindOf(atoms);
  const had = (m.measures ?? []).some((x) => same(x.atoms, atoms));
  // (in the frame shown, with the bonds that frame has: as *Set distance…* is offered, and as a value typed is set)
  const frame = frameShownOf(m, view);
  if (value === undefined) {
    if (had) return { ok: false, why: `That ${KIND_WORD[kind]} is measured already: nothing was changed` };
    return { ok: true, plan: { what: "measure", id: m.id, atoms, frame } };
  }
  const now = valueOf(placesOf(m, frame), atoms);
  const measured = 'It can be measured: leave "value" out';
  // (none to set from: two of its atoms in one place, or three in a line - utils/measure3d `measureValue`)
  if (!Number.isFinite(now)) return { ok: false, why: `That ${KIND_WORD[kind]} has no value to set from: its atoms lie in one place or in a line. ${measured}` };
  // (a torsion angle is set by turning about its middle bond: one there, in no ring - utils/edit3d `movingAtoms`)
  const bonds = bondsAt(m, frame);
  if (!movingAtoms({ atoms: m.atoms, bonds }, atoms)) {
    const middle = bonds.some((b) => same([b.a1, b.a2], atoms.slice(1, 3)));
    return { ok: false, why: `That torsion angle cannot be set: ${middle ? "the bond it turns about is in a ring" : "its middle two atoms are not bonded"}. ${measured}` };
  }
  if (kind !== "torsion" && (value < SET_LIMITS[kind].min || value > SET_LIMITS[kind].max))
    return { ok: false, why: `${kind === "distance" ? "A distance" : "An angle"} is set from ${SET_LIMITS[kind].min} to ${SET_LIMITS[kind].max} ${UNIT[kind]}` };
  const to = settable(kind, value);
  if (Math.abs(now - to) < 1e-6) return { ok: false, why: `That ${KIND_WORD[kind]} is ${to} already: nothing was changed` };
  return { ok: true, plan: { what: "value", id: m.id, atoms, kind, value: to } };
}

/** `set` of a molecule in 3D made, through the page's own calls - and what it answers: the molecule by its name, and what is now set. */
export function makeView3d(d: () => WorkspaceDocument, calls: PageCalls, p: View3DPlan): Changed {
  const name = refText({ thing: "molecule", id: p.id });
  const none = { atoms: [], bonds: [] };
  switch (p.what) {
    case "turn":
      // (as the selection's handle turns it, and keeps the turn as it is let go)
      calls.setTurn3d(p.id, p.turn);
      calls.keepTurns3d({ [p.id]: p.was }, { [p.id]: p.turn });
      return { ok: true, value: { id: name, turn: turnRead(p.turn) }, shown: { turns: { [p.id]: { ...(p.was ? { was: p.was } : {}), now: p.turn } } } };
    case "frame":
      calls.setFrame3d(p.id, p.frame);
      calls.keepFrames3d({ [p.id]: p.was }, { [p.id]: p.frame });
      return { ok: true, value: { id: name, frame: p.frame + 1, frames: p.count }, shown: { frames: { [p.id]: { ...(p.was != null ? { was: p.was } : {}), now: p.frame } } } };
    case "measure": {
      if (calls.measure3d(p.id, p.atoms) == null) return { ok: false, why: "It could not be measured" };
      const m = d().molecules3d!.find((x) => x.id === p.id)!;
      return { ok: true, value: { id: name, measure: p.atoms.map((a) => a + 1), ...measureRead(placesOf(m, p.frame), p.atoms) }, lit: { ...none, molecules3d: [p.id] } };
    }
    case "forming":
      calls.setForming3d(p.id, p.atoms, p.on);
      return { ok: true, value: { id: name, forming: p.atoms.map((a) => a + 1), marked: p.on }, lit: { ...none, molecules3d: [p.id] } };
    case "value": {
      // (as *Set distance…* puts the measurement in the order named - the side moved is the last atom's - and the value typed sets it)
      const measure = calls.measure3d(p.id, p.atoms, true);
      const edited = measure == null ? null : calls.setMeasure3d(p.id, measure, p.value);
      if (edited == null) return { ok: false, why: `The ${KIND_WORD[p.kind]} could not be set` };
      // (a result is never edited: its edit is a copy of it, beside it, of the frame shown - and either has one frame, its atoms: utils/edit3d)
      const m = d().molecules3d!.find((x) => x.id === edited)!;
      const xyz = placesOf(m, 0);
      return {
        ok: true,
        value: { id: refText({ thing: "molecule", id: edited }), ...(edited !== p.id ? { copyOf: name } : {}), measure: p.atoms.map((a) => a + 1), ...measureRead(xyz, p.atoms) },
        lit: { ...none, molecules3d: [...new Set([p.id, edited])] },
      };
    }
  }
}
