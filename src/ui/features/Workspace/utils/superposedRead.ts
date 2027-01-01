/**
 * What a file, or a copy, says of structures laid on each other (./superposition3d), read strictly: a superposition that does not read
 * whole - one of its structures missing, a turn that is none, a pair of an atom that is not there - is none, and its structures stand by
 * themselves where the file has them (docs/FILE-IO.md, *What does not read*). It is said once of each.
 */
import { leftOut } from "./readNotes";
import { LAID_COLOURS } from "./superposition3d";
import type { Point, RigidMove } from "../../../../lib/chem/rigidFit";
import type { Carried3D, Superposed3D, SuperposedFit } from "../store/types";

const counted = (v: unknown, least = 0): v is number => Number.isInteger(v) && (v as number) >= least;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isColour = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const object = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function pointRead(v: unknown): Point | null {
  const p = object(v);
  return p && isNum(p.x) && isNum(p.y) && isNum(p.z) ? { x: p.x, y: p.y, z: p.z } : null;
}

/** How far from 1 a turn's length may be, for it to be a turn. */
const UNIT = 1e-6;
function moveRead(v: unknown): RigidMove | null {
  const m = object(v);
  if (!m || !Array.isArray(m.q) || m.q.length !== 4 || !m.q.every(isNum) || Math.abs(Math.hypot(...m.q) - 1) > UNIT) return null;
  const [from, to] = [pointRead(m.from), pointRead(m.to)];
  return from && to ? { q: m.q as RigidMove["q"], from, to } : null;
}

/** Pairs, each an atom of this one's `atoms` and one of the other's, which is asked once the other is read; null where one is none. */
function pairsRead(v: unknown, atoms: number): [number, number][] | null {
  if (!Array.isArray(v) || !v.every((p) => Array.isArray(p) && p.length === 2 && counted(p[0]) && p[0] < atoms && counted(p[1]))) return null;
  return v.map(([i, j]: [number, number]) => [i, j]);
}

const BASES: readonly SuperposedFit["basis"][] = ["same", "skeleton", "shared", "sequence", "picked"];

const DOUBTS: readonly unknown[] = ["repeats", "ends", "short"] satisfies NonNullable<SuperposedFit["chains"]>["doubt"][];

function chainsRead(v: unknown): SuperposedFit["chains"] | null {
  const c = object(v);
  if (!c || (c.kind !== "protein" && c.kind !== "nucleic") || !Array.isArray(c.ids) || c.ids.length !== 2 || !c.ids.every((id) => typeof id === "string")) return null;
  if (!counted(c.aligned) || !counted(c.identical) || (c.over !== "backbone" && c.over !== "chosen")) return null;
  const several = c.ids[0].split(", ").length;
  const foldOf = Array.isArray(c.foldOf) && several > 1 && c.foldOf.length > 0 && c.foldOf.every((k, i, all) => counted(k) && k < several && (i === 0 || k > all[i - 1])) ? (c.foldOf as number[]) : null;
  return {
    kind: c.kind,
    ids: [c.ids[0], c.ids[1]],
    aligned: c.aligned,
    identical: c.identical,
    ...(c.numbered === true ? { numbered: true as const } : {}),
    over: c.over,
    ...(typeof c.fold === "number" && c.fold > 0 && c.fold <= 1 ? { fold: c.fold, ...(foldOf ? { foldOf: [...foldOf] } : {}) } : {}),
    ...(DOUBTS.includes(c.doubt) ? { doubt: c.doubt as NonNullable<SuperposedFit["chains"]>["doubt"] } : {}),
    ...(counted(c.along, 1) ? { along: c.along } : {}),
    ...(counted(c.far) ? { far: c.far } : {}),
  };
}

function fitRead(v: unknown, atoms: number): SuperposedFit | null {
  const f = object(v);
  if (!f || !counted(f.onto, 1) || !BASES.includes(f.basis as SuperposedFit["basis"])) return null;
  const pairs = pairsRead(f.pairs, atoms);
  const rest = f.rest === undefined ? [] : pairsRead(f.rest, atoms);
  const chains = f.chains === undefined ? undefined : chainsRead(f.chains);
  if (!pairs || pairs.length < 3 || !rest || chains === null) return null;
  const mirror = Array.isArray(f.mirror) && f.mirror.length === 2 && f.mirror.every((k) => counted(k)) ? (f.mirror as [number, number]) : null;
  return {
    onto: f.onto,
    basis: f.basis as SuperposedFit["basis"],
    pairs,
    ...(rest.length ? { rest } : {}),
    ...(f.searched === false ? { searched: false as const } : {}),
    ...(mirror ? { mirror: [mirror[0], mirror[1]] as [number, number] } : {}),
    ...(chains ? { chains } : {}),
  };
}

/** What a molecule of `atoms` atoms says of the superposition it is one of; none, where that does not read (`superpositionsRead` says so). */
export function superposedRead(v: unknown, atoms: number): Superposed3D | undefined {
  const s = object(v);
  if (!s || !counted(s.id, 1) || !counted(s.n, 1)) return undefined;
  const fit = s.fit === undefined ? undefined : fitRead(s.fit, atoms);
  const move = s.move === undefined ? undefined : moveRead(s.move);
  if (fit === null || move === null) return undefined;
  const colour = isColour(s.colour) ? s.colour : LAID_COLOURS[(s.n - 1) % LAID_COLOURS.length];
  return { id: s.id, n: s.n, colour, ...(s.pale === true ? { pale: true as const } : {}), ...(fit ? { fit } : {}), ...(move ? { move } : {}) };
}

/** Whether the structures of one superposition fit together: each numbered once, each laid on one that is there, by pairs of atoms that are, and none on itself by way of others. */
function whole(laid: readonly Carried3D[]): boolean {
  const by = new Map(laid.map((m) => [m.superposed!.n, m]));
  if (by.size < laid.length) return false;
  return laid.every((m) => {
    const { fit } = m.superposed!;
    if (!fit) return true;
    const on = by.get(fit.onto);
    if (!on || ![...fit.pairs, ...(fit.rest ?? [])].every(([, j]) => j < on.atoms.length)) return false;
    let steps = 0;
    for (let at: Carried3D | undefined = m; at?.superposed!.fit; at = by.get(at.superposed!.fit.onto)) if (++steps > laid.length) return false;
    return true;
  });
}

/**
 * The molecules of a file or a copy as read (`read`), from what it holds (`given`): each superposition among them whole, or none - and
 * said to be left out. One structure of a superposition that came alone, as a copy of it does, is that structure alone.
 */
export function superpositionsRead(given: unknown, read: readonly Carried3D[]): Carried3D[] {
  const claims = new Map<unknown, { n: number; frames: number }>();
  for (const v of Array.isArray(given) ? given : []) {
    const m = object(v);
    if (!m || m.superposed === undefined) continue;
    const id = object(m.superposed)?.id;
    const c = claims.get(id) ?? { n: 0, frames: 0 };
    claims.set(id, { n: c.n + 1, frames: c.frames + (Array.isArray(m.frames) ? m.frames.length : 0) });
  }
  if (!claims.size) return read as Carried3D[];
  const none = new Set<unknown>();
  const moved = new Set<unknown>();
  for (const [id, { n, frames }] of claims) {
    const laid = read.filter((m) => m.superposed?.id === id);
    if (n > 1 ? laid.length === n && whole(laid) : laid.length === 1) {
      // (frames left out of one as it was read: which frames were mirror images is no longer known by their numbers)
      if (laid.reduce((s, m) => s + (m.frames?.length ?? 0), 0) !== frames) moved.add(id);
      if (n > 1) continue;
    } else leftOut("superposition");
    none.add(id);
  }
  return read.map((m) => {
    if (!m.superposed) return m;
    const { superposed, ...rest } = m;
    if (none.has(superposed.id)) return rest;
    if (!moved.has(superposed.id) || !superposed.fit?.mirror) return m;
    const { mirror: _mirror, ...fit } = superposed.fit;
    return { ...rest, superposed: { ...superposed, fit } };
  });
}
