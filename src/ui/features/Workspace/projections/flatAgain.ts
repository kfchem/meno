/**
 * The flat drawing a chair was drawn from, kept and given back (docs/EDITOR-2D.md, *Projections*): as *Draw as chair* turns a flat ring of
 * a structure into a chair, each atom and bond it changes keeps what it was in the flat drawing (store/types `FlatKept`); *Draw flat* on that
 * ring, the structure the same since, puts each back as it was - moved and turned as the chair has been moved or turned whole since, and
 * through any number of *Flip chair*. Where the structure is not the same, nothing is given back and the ring is laid out flat as before.
 *
 * What is kept rides on the atoms and bonds themselves, so a copy, a file and Undo carry it as they carry the drawing. Whether the structure
 * is the same is asked in one place (`givenBack`): its identity - atoms, bonds, orders, charges, configuration - and its labels, as it was
 * when the chair was drawn, every atom and bond that kept the drawing still there, and the chair still a chair, moved or turned only whole.
 * Pure: the drawing in, what changes out.
 */
import { hashed, identityBefore, identityText, identityUntied } from "../../../../lib/chem/identity";
import { CHAIR_PLACE_TOLERANCE } from "../../../../lib/chem/perception/projection/chairDrawn";
import { chair, flipped } from "../../../../lib/chem/perception/projection/solids";
import { drawn } from "../../../../lib/chem/perception/projection/views";
import * as ownMath from "../../../../lib/ownMath";
import { fragmentOf } from "../chem/pieces";
import { partOf } from "../chem/structuresIn";
import { sameStereo } from "../chem/sameStereo";
import { identityInputOf, identityOfDrawn, readBefore, withGroups } from "../chem/identityOf";
import type { Atom, Bond, FlatKept, FlatKeptBond, Model } from "../store/types";
import { withChair, type FromFlat } from "./fromFlat";

/** Where a chair lies on the page: its middle, its bond length, and how far it is turned from its level pictures (radians, anticlockwise on the page). */
type Frame = { x: number; y: number; scale: number; turn: number };

/** The four level pictures of a chair, by form and flip, a bond long, each about its own middle: made once. */
let pictures: { x: number; y: number; z: number }[][] | undefined;

function picturesOf(): { x: number; y: number; z: number }[][] {
  if (pictures) return pictures;
  const out: { x: number; y: number; z: number }[][] = [];
  for (const form of [0, 1] as const) {
    for (const flip of [false, true]) {
      const atoms = drawn(flip ? flipped(chair()) : chair(), form)!.atoms.slice(0, 6);
      const m = { x: atoms.reduce((s, p) => s + p.x, 0) / 6, y: atoms.reduce((s, p) => s + p.y, 0) / 6 };
      out.push(atoms.map((p) => ({ x: p.x - m.x, y: p.y - m.y, z: p.z })));
    }
  }
  return (pictures = out);
}

/**
 * Where a ring of six, its atoms in order round it, lies as a chair - one of the chair's pictures, from any of its atoms and either way
 * round, moved, scaled evenly and turned in the plane, each place within `CHAIR_PLACE_TOLERANCE` of a bond of the picture's and the
 * nearer atoms the picture's nearer ones - or none: a ring drawn otherwise.
 */
export function chairFrame(ring: readonly { x: number; y: number; z?: number }[]): Frame | null {
  if (ring.length !== 6 || ring.some((p) => p.z == null)) return null;
  const at = { x: ring.reduce((s, p) => s + p.x, 0) / 6, y: ring.reduce((s, p) => s + p.y, 0) / 6 };
  const depth = ring.reduce((s, p) => s + p.z!, 0) / 6;
  const found: Frame[] = [];
  for (const picture of picturesOf()) {
    for (let turn = 0; turn < 6; turn++) {
      for (const way of [1, -1]) {
        const on = (i: number) => picture[(turn + way * i + 6) % 6];
        // (the even scale and the turn that lay the picture nearest the ring: its places and the ring's, each from its middle)
        let dot = 0;
        let cross = 0;
        let size = 0;
        ring.forEach((p, i) => {
          const [q, r] = [on(i), { x: p.x - at.x, y: p.y - at.y }];
          dot += q.x * r.x + q.y * r.y;
          cross += q.x * r.y - q.y * r.x;
          size += q.x * q.x + q.y * q.y;
        });
        const scale = ownMath.hypot(dot, cross) / size;
        if (!(scale > 0)) continue;
        const [c, s] = [dot / (size * scale), cross / (size * scale)];
        const fits = ring.every((p, i) => {
          const q = on(i);
          return ownMath.hypot(p.x - at.x - scale * (c * q.x - s * q.y), p.y - at.y - scale * (s * q.x + c * q.y)) < CHAIR_PLACE_TOLERANCE * scale;
        });
        // (seen from above, as every picture is: the atoms the picture has nearer are nearer in the drawing too - not the picture turned over)
        const nearer = ring.reduce((t, p, i) => t + (p.z! - depth) * on(i).z, 0);
        if (fits && nearer > 0) found.push({ ...at, scale, turn: ownMath.atan2(s, c) });
      }
    }
  }
  return found[0] ?? null;
}

/**
 * A place on the page as it was when the chair lay at `from`, where it is now the chair lies at `to` - and the rest of its structure lies
 * `shift` from there (a chair flipped beside a part kept where it is, set beside it again): the same place where none of it has moved.
 */
function carried(from: Frame, to: Frame, shift = { x: 0, y: 0 }): (p: { x: number; y: number }) => { x: number; y: number } {
  const turn = to.turn - from.turn;
  const k = to.scale / from.scale;
  const [x, y] = [to.x + shift.x, to.y + shift.y];
  const unmoved = ownMath.hypot(x - from.x, y - from.y) <= 1e-9 * from.scale && Math.abs(k - 1) <= 1e-9 && Math.abs(ownMath.atan2(ownMath.sin(turn), ownMath.cos(turn))) <= 1e-9;
  if (unmoved) return (p) => ({ x: p.x, y: p.y });
  const [c, s] = [ownMath.cos(turn) * k, ownMath.sin(turn) * k];
  return (p) => {
    const [dx, dy] = [p.x - from.x, p.y - from.y];
    return { x: x + c * dx - s * dy, y: y + s * dx + c * dy };
  };
}

/**
 * A structure's key as a drawing kept is checked against: its identity - atoms, bonds, orders, charges, configuration (lib/chem/identity
 * `identityKey`) - with how many atoms and bonds are drawn and each label as written, counted: "OMe" for "OCH3" is a change too.
 */
function structureKey(part: Model, as: "now" | "untied" | "before" = "now"): string | undefined {
  const { input } = identityInputOf(part);
  const labels = new Map<string, number>();
  for (const a of part.atoms) labels.set(a.el, (labels.get(a.el) ?? 0) + 1);
  const written = [...labels].sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0)).map(([el, n]) => `${el}${n}`);
  const text =
    as === "before"
      ? identityBefore(withGroups(readBefore(input, part), part, false)).text
      : as === "untied"
        ? identityUntied(withGroups(input, part))?.text
        : identityText(withGroups(input, part));
  return text == null ? undefined : `${hashed(text)}/${part.atoms.length}/${part.bonds.length}/${written.join(",")}`;
}

/** What `o` holds of drawings kept, those of number `of` let go. */
function letGo<T extends { flatKept?: (FlatKept | FlatKeptBond)[] }>(o: T, of: ReadonlySet<number>): T {
  if (!o.flatKept?.some((e) => of.has(e.of))) return o;
  const kept = o.flatKept.filter((e) => !of.has(e.of));
  const { flatKept: _f, ...rest } = o;
  return (kept.length ? { ...rest, flatKept: kept } : rest) as T;
}

/**
 * *Draw as chair*'s change of one ring (`made`, projections/fromFlat `chairFromFlat`'s), the structure before it `part` (its atoms and bonds
 * alone) and `ring` its atoms in order round it, with the flat drawing kept on what it changes: each atom it moves its place before - its
 * depth, whether a centre in space and which way its label read with it - each bond it changes its wedge before, and each atom next to them
 * it does not move where it lies, which must lie so still. An atom of another projection the chair moved along whole (`held`) keeps where it
 * lies after too, so that a chair flipped beside since is never put back. `made` as it is where the ring lies as no chair.
 */
export function withFlatKept(part: Model, ring: readonly number[], made: FromFlat, held: ReadonlySet<number>): FromFlat {
  const after = withChair(part, made);
  const atAfter = new Map(after.atoms.map((a) => [a.id, a]));
  const frame = chairFrame(ring.map((id) => atAfter.get(id)!));
  if (!frame) return made;
  const atBefore = new Map(part.atoms.map((a) => [a.id, a]));
  const of = Math.max(0, ...part.atoms.flatMap((a) => (a.flatKept ?? []).map((e) => e.of)), ...part.bonds.flatMap((b) => (b.flatKept ?? []).map((e) => e.of))) + 1;
  const moved = new Set(made.atoms.map((a) => a.id));
  const changed = new Set(made.bonds.map((b) => b.id));
  const inRing = new Map(ring.map((id, i) => [id, i]));
  const near = new Set(part.bonds.flatMap((b) => (moved.has(b.a) && !moved.has(b.b) ? [b.b] : moved.has(b.b) && !moved.has(b.a) ? [b.a] : [])));
  const atomsOut = new Map<number, Atom>();
  const bondsOut = new Map<number, Bond>();
  const madeAtoms = new Map(made.atoms.map((a) => [a.id, a]));
  const madeBonds = new Map(made.bonds.map((b) => [b.id, b]));
  const count = { atoms: moved.size + near.size, bonds: changed.size };
  for (const id of [...moved, ...near]) {
    const was = atBefore.get(id)!;
    const now = madeAtoms.get(id) ?? was;
    const i = inRing.get(id);
    const entry: FlatKept = { of };
    if (moved.has(id)) {
      entry.was = { x: was.x, y: was.y, ...(was.z != null ? { z: was.z } : {}), ...(was.stereoCentre != null ? { stereoCentre: was.stereoCentre } : {}), ...(was.reads ? { reads: was.reads } : {}) };
      if (held.has(id)) entry.still = { x: now.x, y: now.y };
    } else entry.still = { x: was.x, y: was.y };
    if (i != null) entry.ring = i;
    if (i === 0) entry.chair = { structure: structureKey(part)!, ...count, ...frame };
    atomsOut.set(id, { ...now, flatKept: [...(now.flatKept ?? []), entry] });
  }
  for (const b of part.bonds) {
    const now = madeBonds.get(b.id);
    if (!now) continue;
    const entry: FlatKeptBond = { of, ...(b.stereo != null ? { stereo: b.stereo } : {}), ...(b.narrow != null ? { narrow: b.narrow === b.a ? "a" : "b" } : {}) };
    bondsOut.set(b.id, { ...now, flatKept: [...(now.flatKept ?? []), entry] });
  }
  return { atoms: [...atomsOut.values()], bonds: [...bondsOut.values()] };
}

/** Whether `part` is the structure a drawing was kept of, by its key there: this Meno's, or the one version 0.1.37 gave it, which had a complex by how its ligands are drawn, and a radical by the atom its electron is drawn on; or 0.1.39, to which a small cage's bridgeheads did not say each other's hand. */
export const sameAsKept = (part: Model, kept: string): boolean => structureKey(part) === kept || structureKey(part, "untied") === kept || structureKey(part, "before") === kept;

/**
 * The flat drawing kept of `ring` (its atoms, in a structure `part` - its atoms and bonds alone), given back: its atoms and bonds as they
 * were in it, moved and turned as the chair has been since, the drawing let go of everything that kept it. None where the structure is not
 * the one the chair was drawn from (`structureKey`), an atom or bond that kept it is gone, the ring is no chair, an atom that must lie
 * still does not, or the drawing given back would not read as the compound the chair is (a ring drawn as a chair since among what hangs
 * from it, put back flat with no wedge) - the one place that says whether the structure is the same.
 */
export function givenBack(part: Model, ring: readonly number[]): FromFlat | null {
  const at = new Map(part.atoms.map((a) => [a.id, a]));
  const inRing = new Set(ring);
  // (the drawing kept of this ring: the one every ring atom keeps, its place round the ring each its own)
  const ofs = [...new Set(ring.flatMap((id) => (at.get(id)?.flatKept ?? []).filter((e) => e.ring != null).map((e) => e.of)))];
  const of = ofs.find((n) => {
    const places = ring.map((id) => at.get(id)?.flatKept?.find((e) => e.of === n)?.ring);
    return places.every((p) => p != null) && new Set(places).size === 6;
  });
  if (of == null) return null;
  const atoms = part.atoms.flatMap((a) => (a.flatKept ?? []).filter((e) => e.of === of).map((e) => ({ a, e })));
  const bonds = part.bonds.flatMap((b) => (b.flatKept ?? []).filter((e) => e.of === of).map((e) => ({ b, e })));
  const chairs = atoms.filter(({ e }) => e.chair);
  if (chairs.length !== 1 || atoms.some(({ a, e }) => e.ring != null && !inRing.has(a.id))) return null;
  const kept = chairs[0].e.chair!;
  if (kept.atoms !== atoms.length || kept.bonds !== bonds.length || new Set(atoms.map(({ a }) => a.id)).size !== atoms.length) return null;
  if (!sameAsKept(part, kept.structure)) return null;
  // (the ring as it lies now: its atoms in their places round it as kept)
  const round: Atom[] = [];
  for (const { a, e } of atoms) if (e.ring != null) round[e.ring] = a;
  const frame = chairFrame(round);
  if (!frame) return null;
  const tolerance = CHAIR_PLACE_TOLERANCE * frame.scale;
  // (what must lie still lies as the chair lies - or all of it one shift from there, the chair flipped beside it and set beside it again:
  //  the drawing given back beside it, where it was)
  const still = atoms.filter(({ e }) => e.still);
  const byChair = carried(kept, frame);
  const off = still.map(({ a, e }) => {
    const p = byChair(e.still!);
    return { x: a.x - p.x, y: a.y - p.y };
  });
  if (off.some((d) => ownMath.hypot(d.x - off[0].x, d.y - off[0].y) >= tolerance)) return null;
  const to = off.length && ownMath.hypot(off[0].x, off[0].y) >= tolerance ? carried(kept, frame, off[0]) : byChair;
  const of1 = new Set([of]);
  const k = frame.scale / kept.scale;
  const atomsOut: Atom[] = atoms.map(({ a, e }) => {
    const rest = letGo(a, of1);
    if (!e.was) return rest;
    const { z: _z, stereoCentre: _c, reads: _r, ...plain } = rest;
    const p = to(e.was);
    return { ...plain, x: p.x, y: p.y, ...(e.was.z != null ? { z: k === 1 ? e.was.z : e.was.z * k } : {}), ...(e.was.stereoCentre != null ? { stereoCentre: e.was.stereoCentre } : {}), ...(e.was.reads ? { reads: e.was.reads } : {}) };
  });
  const bondsOut: Bond[] = bonds.map(({ b, e }) => {
    const { stereo: _s, narrow: _n, ...plain } = letGo(b, of1);
    return { ...plain, ...(e.stereo != null ? { stereo: e.stereo } : {}), ...(e.narrow != null ? { narrow: e.narrow === "a" ? b.a : b.b } : {}) };
  });
  const made = { atoms: atomsOut, bonds: bondsOut };
  // (the last check: the drawing given back reads as the compound the chair is, every configuration as the chair shows it)
  const flat = withChair(part, made);
  if (identityOfDrawn(flat).text !== identityOfDrawn(part).text || !sameStereo(part, flat)) return null;
  return made;
}

/**
 * *Draw flat* on the rings `rings` (each its atoms in order round it), as far as it gives back flat drawings kept: in each structure where
 * every one of its rings asked has its drawing given back (`givenBack`) - the latest drawn as a chair first, each on the drawing the last
 * left, as Undo would - the atoms and bonds that change (`made`, one step); the rings of every other structure (`rest`), laid out flat as
 * before.
 */
export function flatsGivenBack(model: Model, rings: readonly (readonly number[])[]): { made: FromFlat | null; rest: number[][] } {
  const structures: { ids: Set<number>; rings: number[][] }[] = [];
  for (const ring of rings) {
    const have = structures.find((s) => s.ids.has(ring[0]));
    if (have) have.rings.push([...ring]);
    else structures.push({ ids: fragmentOf(model, ring[0]), rings: [[...ring]] });
  }
  const atoms = new Map<number, Atom>();
  const bonds = new Map<number, Bond>();
  const rest: number[][] = [];
  for (const s of structures) {
    let part = partOf(model, s.ids);
    // (the ring drawn as a chair last first: its drawing's number, the largest its atoms keep)
    const latest = (ring: readonly number[]) => Math.max(-1, ...ring.flatMap((id) => (part.atoms.find((a) => a.id === id)?.flatKept ?? []).filter((e) => e.ring != null).map((e) => e.of)));
    const order = [...s.rings].sort((p, q) => latest(q) - latest(p));
    const atomsHere = new Map<number, Atom>();
    const bondsHere = new Map<number, Bond>();
    let whole = true;
    for (const ring of order) {
      const made = givenBack(part, ring);
      if (!made) {
        whole = false;
        break;
      }
      part = withChair(part, made);
      for (const a of made.atoms) atomsHere.set(a.id, a);
      for (const b of made.bonds) bondsHere.set(b.id, b);
    }
    if (!whole) {
      rest.push(...s.rings);
      continue;
    }
    for (const [id, a] of atomsHere) atoms.set(id, a);
    for (const [id, b] of bondsHere) bonds.set(id, b);
  }
  return { made: atoms.size || bonds.size ? { atoms: [...atoms.values()], bonds: [...bonds.values()] } : null, rest };
}
