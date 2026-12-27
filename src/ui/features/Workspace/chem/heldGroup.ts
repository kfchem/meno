/**
 * Groups their labels hold as they were drawn (an atom's `abbrev`: *Save as abbreviation...*, a file's contracted group), turned over with
 * the drawing (docs/EDITOR-2D.md, *A group held under its label*). A label shows nothing of where its group's atoms lie, so nothing on the
 * page tells when they are left behind: they are drawn out in place, turned over by what turns over every other atom - its place, its
 * wedges, its depth - and put back under the label. Turned or moved, a held group with one bond out needs nothing done: it is read as it
 * lies now (lib/chem/abbreviationPlace `heldAsItLies`); one with several is put to say what the page shows of the move (`heldMoved`). And
 * its bonds out, each kept at the atom it leaves by as the label's bonds come and go.
 * Pure: no store.
 */
import { heldAsItLies, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { structuresOf } from "../../../../lib/chem/magnified2d";
import { doublesAcross, endReadAt, IN_LINE_MARK, inLineOpen, inSomeRing, leftInLine, openInLine, runsIn } from "../../../../lib/chem/openAtLabel";
import type { AbbreviationStructure } from "../../../../lib/chem/molecule";
import { compared, lowestOthers, type Difference, type Said, type SaidCentre } from "../../../../lib/chem/perception/stereo/compare";
import { drawnGraph, IN_LINE, readStereo, structureCentre } from "../../../../lib/chem/perception/stereo/from2d";
import { settingCisTrans } from "../../../../lib/chem/perception/symmetry";
import type { Atom, Bond, Model } from "../store/types";
import { alikeIn } from "./alikeGroups";
import { degrees, drawingOf, wedgesExchanged, wedgesStating, wedgesTurned, withWedgeChange, type WedgeChange } from "./drawing";
import { stereoOf } from "./stereoOf";
import { besideInLine, inLineMark } from "../utils/layoutMarks";
import * as ownMath from "../../../../lib/ownMath";

/** A held group drawn out: as it lies, its atoms' ids and its bonds', in the order it holds them, where its label is, and the atoms the label is bonded to. */
type DrawnOut = { group: AbbreviationStructure; atoms: number[]; bonds: number[]; at: Point; beside: readonly { id: number; at: Point }[] };

/** A drawing with some held groups drawn out in place, by the id of the atom each label is at - which the atom its first bond out leaves by takes, lying where the label is or not. */
export type HeldDrawnOut = { model: Model; groups: ReadonlyMap<number, DrawnOut> };

type Point = { x: number; y: number };

/** The bonds of `model` at each of the atoms `ids`, in the drawing's order: read once, a page holding many labels. */
function bondsAt(model: Model, ids: ReadonlySet<number>): Map<number, Bond[]> {
  const at = new Map<number, Bond[]>([...ids].map((id) => [id, []]));
  for (const b of model.bonds) {
    at.get(b.a)?.push(b);
    at.get(b.b)?.push(b);
  }
  return at;
}

/** Where an atom of a group lies, and what of it a new place can change. */
type Placed = Point & { z?: number; stereoCentre?: boolean };

/**
 * `model` with the group each label at `ids` holds drawn out where it lies, its new atoms and bonds under ids no drawing has (below -1).
 * `model` itself where none of them holds one.
 */
export function heldDrawnOut(model: Model, ids: ReadonlySet<number>): HeldDrawnOut {
  // (in the order of their ids, so that two drawings of one structure number their groups' atoms alike)
  const labels = model.atoms.filter((a) => ids.has(a.id) && a.abbrev?.atoms.length).sort((p, q) => p.id - q.id);
  const groups = new Map<number, DrawnOut>();
  if (!labels.length) return { model, groups };
  // (-1 is a centre's H not drawn, where a configuration is read)
  let next = -2;
  const atoms = new Map(model.atoms.map((a) => [a.id, a]));
  const bonds = new Map(model.bonds.map((b) => [b.id, b]));
  const outs = bondsAt(model, new Set(labels.map((a) => a.id)));
  const besideOf = standingBeside(model);
  for (const a of labels) {
    const out = outs.get(a.id)!;
    const beside = besideOf(a.id);
    const group = heldAsItLies(a.abbrev!, beside[0]);
    const head = group.attach[0] ?? 0;
    const at = group.atoms.map((_, k) => (k === head ? a.id : next--));
    group.atoms.forEach((p, k) => atoms.set(at[k], { ...p, id: at[k], x: a.x + p.x, y: a.y + p.y, r: a.r }));
    // (each bond out from the atom it leaves by)
    out.forEach((b, k) => {
      const from = at[group.attach[k] ?? head];
      if (from === a.id) return;
      const was = bonds.get(b.id)!;
      bonds.set(b.id, { ...was, ...(was.a === a.id ? { a: from } : { b: from }), ...(was.narrow === a.id ? { narrow: from } : {}) });
    });
    const own = group.bonds.map((b) => {
      const { a1, a2, narrow, endpoints, ...rest } = b;
      const id = next--;
      bonds.set(id, { ...rest, id, a: at[a1], b: at[a2], ...(narrow != null ? { narrow: at[narrow] } : {}), ...(endpoints ? { endpoints: endpoints.map((e) => at[e]) } : {}) } as Bond);
      return id;
    });
    groups.set(a.id, { group, atoms: at, bonds: own, at: { x: a.x, y: a.y }, beside: beside.map((b) => ({ id: b.id, at: { x: a.x + b.x, y: a.y + b.y } })) });
  }
  return { model: { atoms: [...atoms.values()], bonds: [...bonds.values()] }, groups };
}

/**
 * `m`, a group just drawn out in it as the atoms `own`, with each double bond at one of them marked as of neither E nor Z that it leaves in
 * line, and each centre bonded into it that it leaves so as of neither hand (lib/chem/openAtLabel `openInLine`): read with the other groups
 * its labels hold drawn out too, a label not standing where the bond to its group goes.
 */
export function openWhereInLine<M extends Model>(m: M, own: ReadonlySet<number>): M {
  const { model } = heldDrawnOut(m, new Set(m.atoms.flatMap((a) => (a.abbrev ? [a.id] : []))));
  const marked = openInLine(model, own);
  if (marked === model) return m;
  const open = new Map(marked.bonds.flatMap((b, k) => (b === model.bonds[k] ? [] : [[b.id, b.stereo] as const])));
  return { ...m, bonds: m.bonds.map((b) => (open.has(b.id) ? { ...withMark(b, besideInLine(b.unsure)), stereo: open.get(b.id)! } : b)) };
}

/** The labels among `turned` whose group is turned over with them: every atom the label is bonded to is turned too. */
export function labelsTurnedWhole(model: Model, turned: ReadonlySet<number>): Set<number> {
  const labels = new Set(model.atoms.flatMap((a) => (a.abbrev && turned.has(a.id) ? [a.id] : [])));
  for (const b of labels.size ? model.bonds : []) {
    if (!turned.has(b.a)) labels.delete(b.b);
    if (!turned.has(b.b)) labels.delete(b.a);
  }
  return labels;
}

/** A group drawn out put back under its label, which is at `label` now: its atoms where `to` has them, its wedges as `changes` make them, its bond out going `toward`. */
function heldAgain(g: DrawnOut, label: Point, to: ReadonlyMap<number, Placed>, changes: ReadonlyMap<number, WedgeChange>, toward: Point | undefined): AbbreviationStructure {
  const { toward: _was, ...group } = g.group;
  return {
    ...group,
    atoms: group.atoms.map((a, k) => {
      const p = to.get(g.atoms[k])!;
      return { ...a, x: p.x - label.x, y: p.y - label.y, ...(p.z != null ? { z: p.z } : {}), ...(p.stereoCentre ? { stereoCentre: true } : {}) };
    }),
    bonds: group.bonds.map((b, k) => {
      const c = changes.get(g.bonds[k]);
      if (!c) return b;
      const out = { ...b, ...(c.stereo !== undefined ? { stereo: c.stereo } : {}) };
      if ("narrow" in c) {
        if (c.narrow === undefined) delete out.narrow;
        else out.narrow = g.atoms.indexOf(c.narrow);
      }
      if ("display" in c && c.display === undefined) delete out.display;
      return out;
    }),
    ...(toward ? { toward } : {}),
  };
}

/**
 * The groups of `out` as a turn over about `axis` leaves them, by the id of their label's atom: `from` the drawing it turned, them drawn
 * out in it, `over` what it does to it (utils/selection `turnedOver`), and `mirrored` where it puts a point.
 */
export function heldTurnedOver(
  out: HeldDrawnOut,
  from: Model,
  over: { atoms: readonly { id: number; x: number; y: number; z?: number }[]; bonds: readonly WedgeChange[] },
  axis: "vertical" | "horizontal",
  mirrored: (p: Point) => Point,
): Map<number, AbbreviationStructure> {
  const was = new Map(from.atoms.map((a) => [a.id, a]));
  const to = new Map(over.atoms.map((p) => [p.id, { ...p, stereoCentre: was.get(p.id)?.stereoCentre }]));
  const changes = new Map(over.bonds.map((b) => [b.id, b]));
  return new Map(
    [...out.groups].map(([id, g]) => {
      const t = g.group.toward;
      return [id, heldAgain(g, mirrored(g.at), to, changes, t && (axis === "vertical" ? { x: -t.x, y: t.y } : { x: t.x, y: -t.y }))];
    }),
  );
}

/** How a group drawn out in `model` lies turned over about its first bond out: its atoms' places, its wedges exchanged. None where it does not say which way that bond goes. */
function across(model: Model, g: DrawnOut): { to: Map<number, Placed>; changes: Map<number, WedgeChange> } | null {
  const t = g.group.toward;
  const d = t ? t.x * t.x + t.y * t.y : 0;
  if (!t || !d) return null;
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const to = new Map(
    g.atoms.map((k): [number, Placed] => {
      const a: Atom = at.get(k)!;
      const [x, y] = [a.x - g.at.x, a.y - g.at.y];
      const along = (2 * (x * t.x + y * t.y)) / d;
      return [k, { x: g.at.x + along * t.x - x, y: g.at.y + along * t.y - y, ...(a.z != null ? { z: -a.z } : {}), stereoCentre: a.stereoCentre }];
    }),
  );
  return { to, changes: new Map(wedgesExchanged(model, new Set(g.bonds)).map((c) => [c.id, c])) };
}

/** `model` with the groups the labels at `ids` hold lying turned over about their first bonds out, each where it is told which way that bond goes. */
export function heldTurnedAcross(model: Model, ids: ReadonlySet<number>): Model {
  const out = heldDrawnOut(model, ids);
  const held = new Map<number, AbbreviationStructure>();
  for (const [id, g] of out.groups) {
    const over = across(out.model, g);
    if (over) held.set(id, heldAgain(g, g.at, over.to, over.changes, g.group.toward));
  }
  return { atoms: model.atoms.map((a) => (held.has(a.id) ? { ...a, abbrev: held.get(a.id)! } : a)), bonds: model.bonds };
}

/**
 * `after` with each bond out of a label that holds a group with several ways out - a residue's N and its C=O, a linker's two ends - still
 * leaving by the atom it left by in `before`: a group is left by its `attach` in the order of the label's bonds, which a bond taken away,
 * drawn anew or left out of a copied part changes. A bond drawn anew takes a way left free: of two, the one that lies its way. The group
 * lies as it lay where its first bond, by which it is turned, is another now. `after` itself where nothing of this changed.
 */
export function heldWaysKept<M extends Model>(before: Model, after: M): M {
  if (before.bonds === after.bonds) return after;
  const several = after.atoms.filter((a) => (a.abbrev?.attach.length ?? 0) > 1);
  if (!several.length) return after;
  const labels = new Set(several.map((a) => a.id));
  const [wasAt, isAt] = [before, after].map((m) => new Map(m.atoms.map((a) => [a.id, a])));
  const [hadOut, hasOut] = [before, after].map((m) => bondsAt(m, labels));
  const kept = new Map<number, AbbreviationStructure>();
  for (const a of several) {
    const held = a.abbrev!;
    const was = wasAt.get(a.id);
    if (!was?.abbrev || was.abbrev.attach.join() !== held.attach.join()) continue;
    const [had, has] = [hadOut, hasOut].map((out) => out.get(a.id)!.map((b) => ({ id: b.id, to: b.a === a.id ? b.b : b.a })));
    if (had.length === has.length && had.every((b, k) => b.id === has[k].id)) continue;
    // (which way each bond had: by the bond, or - made anew between the same atoms - by the atom it goes to)
    const wayOf = has.map((b) => had.findIndex((h) => h.id === b.id || (h.to === b.to && !has.some((x) => x.id === h.id))));
    const goes = (atoms: ReadonlyMap<number, Atom>, from: Point, to: number): Point | undefined => {
      const at = atoms.get(to);
      return at && { x: at.x - from.x, y: at.y - from.y };
    };
    const lies = heldAsItLies(held, had.length ? goes(wasAt, was, had[0].to) : undefined);
    const free = held.attach.map((_, k) => k).filter((k) => !wayOf.includes(k));
    const ways = has.map((b, k) => {
      if (wayOf[k] >= 0) return wayOf[k];
      const to = goes(isAt, a, b.to)!;
      const along = (way: number) => lies.atoms[held.attach[way]].x * to.x + lies.atoms[held.attach[way]].y * to.y;
      return free.length ? free.splice(free.reduce((best, way, i) => (along(way) > along(free[best]) + 1e-6 ? i : best), 0), 1)[0] : 0;
    });
    const all = [...ways, ...free];
    const first = wayOf[0] >= 0 ? goes(wasAt, was, had[wayOf[0]].to) : has.length ? goes(isAt, a, has[0].to) : lies.toward;
    kept.set(a.id, {
      ...lies,
      attach: all.map((k) => held.attach[k] ?? held.attach[0]),
      ...(held.lends ? { lends: all.map((k) => held.lends![k]) } : {}),
      ...(first ? { toward: first } : {}),
    });
  }
  return kept.size ? { ...after, atoms: after.atoms.map((a) => (kept.has(a.id) ? { ...a, abbrev: kept.get(a.id)! } : a)) } : after;
}

/**
 * `after` - `before` with the label at the atom `at` drawn out - with the groups held by the labels beside it lying as they lay: one whose
 * first bond, by which it is turned, goes to that label goes on to the atom the bond is at now, which may lie elsewhere than the label did.
 */
export function heldBesideKept<M extends Model>(before: Model, after: M, at: number): M {
  const [besideWas, besideNow] = [standingBeside(before), standingBeside(after)];
  const beside = new Set(besideWas(at).map((b) => b.id));
  const kept = new Map<number, Atom>();
  for (const a of after.atoms) {
    if (!a.abbrev || !beside.has(a.id)) continue;
    const [was, now] = [besideWas(a.id)[0], besideNow(a.id)[0]];
    if (was.id !== at || !now || (now.x === was.x && now.y === was.y)) continue;
    kept.set(a.id, { ...a, abbrev: { ...heldAsItLies(a.abbrev, was), toward: { x: now.x, y: now.y } } });
  }
  return kept.size ? { ...after, atoms: after.atoms.map((a) => kept.get(a.id) ?? a) } : after;
}

/** Whether two drawings of the same atoms say the same configurations in the structure the atom `at` is in, the groups its labels hold drawn out. */
export function saySame(one: Model, other: Model, at: number): boolean {
  const own = new Set(structuresOf(one.atoms, one.bonds).find((places) => places.some((i) => one.atoms[i].id === at))?.map((i) => one.atoms[i].id));
  const said = (m: Model) => stereoOf(heldDrawnOut(inLineOpen(among(m, own)), own).model);
  return compared(said(one), said(other)).length === 0;
}

/** The atoms `ids` of `m`, and the bonds between them. */
const among = (m: Model, ids: ReadonlySet<number>): Model => ({ atoms: m.atoms.filter((a) => ids.has(a.id)), bonds: m.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) });

/** Whether a held group is turned whole with its bond out: the only one, leaving from where the label is. */
function turnsWhole(held: AbbreviationStructure): boolean {
  const from = held.atoms[held.attach[0] ?? 0];
  return held.attach.length < 2 && !!from && Math.hypot(from.x, from.y) < 1e-6;
}

/**
 * Which of `labels` hold a group whose configuration a new drawing of what is round it could change: one with a wedge of its own, on a
 * double or a wedged bond, or not turned whole with one bond out (`turnsWhole`) - or bonded to one that is not: it is turned with that
 * label, and its bond goes on to the atom of the other's group, which may lie elsewhere from there.
 */
function mayTurn(m: Model, labels: readonly Atom[]): Set<number> {
  const wedged = (b: { stereo?: string; display?: string }) => (b.stereo != null && b.stereo !== "none") || b.display != null;
  const out = new Set(labels.flatMap((a) => (!turnsWhole(a.abbrev!) || a.abbrev!.bonds.some(wedged) ? [a.id] : [])));
  const held = new Set(labels.map((a) => a.id));
  const several = new Set(labels.flatMap((a) => (turnsWhole(a.abbrev!) ? [] : [a.id])));
  for (const b of m.bonds) if (b.order === 2 || wedged(b) || several.has(b.a) || several.has(b.b)) for (const id of [b.a, b.b]) if (held.has(id)) out.add(id);
  return out;
}

/** Whether two things drawn are one, or say all alike. */
function asItWas<T extends object>(one: T | undefined, other: T | undefined): boolean {
  if (one === other) return true;
  if (!one || !other) return false;
  const [p, q] = [one, other].map((x) => x as Record<string, unknown>);
  return Object.keys({ ...p, ...q }).every((k) => p[k] === q[k]);
}

/** A structure in two drawings, `ids` the labels in it that held a group in both whose configuration a new drawing could change. */
type Redrawn = { was: Model; now: Model; ids: ReadonlySet<number> };

/** The structures drawn otherwise in `after` than in `before` that hold such a label: each by itself, so that a page's others cost it nothing. */
function redrawn(before: Model, after: Model): Redrawn[] {
  const was = new Map(before.atoms.map((a) => [a.id, a]));
  const same = after.atoms.filter((a) => a.abbrev && was.get(a.id)?.abbrev?.atoms.length === a.abbrev.atoms.length);
  if (!same.length) return [];
  const ids = new Set([...mayTurn(after, same), ...mayTurn(before, same.map((a) => was.get(a.id)!))]);
  if (!ids.size) return [];
  const now = new Map(after.atoms.map((a) => [a.id, a]));
  const all = [...after.atoms, ...before.atoms.filter((a) => !now.has(a.id))];
  const structures = structuresOf(all, [...after.bonds, ...before.bonds]).map((places) => places.map((i) => all[i].id));
  const of = new Map(structures.flatMap((own, k) => own.map((id): [number, number] => [id, k])));
  const wasBond = new Map(before.bonds.map((b) => [b.id, b]));
  const nowBond = new Map(after.bonds.map((b) => [b.id, b]));
  const touched = new Set<number>();
  for (const a of all) if (!asItWas(now.get(a.id), was.get(a.id))) touched.add(of.get(a.id)!);
  for (const b of [...after.bonds, ...before.bonds]) if (!asItWas(nowBond.get(b.id), wasBond.get(b.id))) touched.add(of.get(b.a)!);
  const asked = new Set([...ids].map((id) => of.get(id)!).filter((k) => touched.has(k)));
  const parts = new Map([...asked].map((k) => [k, { was: { atoms: [], bonds: [] } as Model, now: { atoms: [], bonds: [] } as Model }]));
  for (const [m, side] of [[before, "was"], [after, "now"]] as const) {
    for (const a of m.atoms) parts.get(of.get(a.id)!)?.[side].atoms.push(a);
    for (const b of m.bonds) parts.get(of.get(b.a)!)?.[side].bonds.push(b);
  }
  return [...parts.values()].map((p) => ({ ...p, ids }));
}

/** What a structure is to say after an act, by what it said before it, its held groups drawn out (`from`). */
type Wanted = (said: Said, from: HeldDrawnOut) => Said;

/**
 * The groups of a structure drawn anew, drawn out in it (`now`; as they lay, `from`), and how a drawing of its atoms says another
 * configuration than it was drawn with - than `wanted` makes of that, where given; or, of a move, than `sight` makes of it.
 */
function heldRead({ was, now: is, ids }: Redrawn, { wanted, silent, unclear: onPage }: Partial<Sight> = {}) {
  const from = heldDrawnOut(was, ids);
  const now = heldDrawnOut(is, ids);
  const said = stereoOf(from.model);
  const stated = wanted ? wanted(said, from) : said;
  // (which groups are alike asked of the drawing before for both: it is what the new one is to say, and asking costs as much as the key;
  //  of a move not at all: a ring whose other centre the page tells none of just now has two arms alike, and tells them apart again later)
  const test = silent ? undefined : alikeIn(from.model);
  const alike = test && { was: test, now: test };
  // (as it is drawn and to a hundredth: atoms that nearly coincide can say one hand in the one and the other in the other)
  const differs = (it: Model): Difference[] =>
    [toHundredths(it), it].flatMap((m) =>
      compared(stated, stereoOf(m), new Map(), alike, "configuration changed").filter((d) => d.how === "inverted" || d.how === "opened" || (d.how === "closed" && silent?.(d))),
    );
  // (of a move every end the page itself has clear: one that could not be drawn so at the last place may be so at this)
  const clear = onPage ? endsOf(stated.doubles.keys()).filter((p) => !onPage(p)) : [...clearEnds(from.model, stated.doubles.keys())];
  /** The atoms on a double bond it is to say E or Z of that ought to be clear and are not (`clearEnds`). */
  const foldedBefore = silent ? [] : foldedEnds(from, stated.axes.keys());
  const unclear = (it: Model): number[] => {
    const still = clearEnds(it, stated.doubles.keys());
    return [...clear.filter((p) => !still.has(p)), ...foldedEnds({ model: it, groups: now.groups }, stated.axes.keys()).filter((p) => !foldedBefore.includes(p))];
  };
  return { from, now, differs, unclear };
}

/** The atoms on the double bonds `keys` ("p,q", by their ids). */
const endsOf = (keys: Iterable<string>): number[] => [...keys].flatMap((key) => key.split(",").map(Number));

/**
 * The atoms on the double bonds `keys` of `m` ("p,q", by their ids) at which E or Z is read alike by whichever of their other bonds: none in
 * line with the double one, no two to one side of it.
 */
function clearEnds(m: Model, keys: Iterable<string>): Set<number> {
  const ends = [...keys].map((key) => key.split(",").map(Number));
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const bonds = bondsAt(m, new Set(ends.flat()));
  const isClear = (e: number, f: number): boolean => {
    // (none of the double bond an odd run of cumulated ones goes on by: it is on that line)
    const others = bonds.get(e)!.flatMap((b) => (b.a === f || b.b === f || b.order === 2 ? [] : [at.get(b.a === e ? b.b : b.a)!]));
    const turns = others.map((w) => turnAt(at.get(e)!, at.get(f)!, w));
    return !turns.some((t) => Math.min(Math.abs(t), Math.PI - Math.abs(t)) < IN_LINE) && (turns.length < 2 || turns.some((t) => t > 0 !== turns[0] > 0));
  };
  return new Set(ends.flatMap(([p, q]) => [...(isClear(p, q) ? [p] : []), ...(isClear(q, p) ? [q] : [])]));
}

/**
 * The ends of the allenes' axes `keys` of a drawing, in the page and with one of their two other bonds within a group, that have both to one
 * side of the line through the run: which hand is read there hangs on which of the two is asked (perception/stereo/from2d), so that no group
 * is laid so.
 */
function foldedEnds({ model, groups }: HeldDrawnOut, keys: Iterable<string>): number[] {
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  return [...keys].flatMap((key) => {
    const [p, q] = key.split(",").map(Number);
    const bonds = bondsAt(model, new Set([p, q]));
    if (bonds.get(p)!.some((b) => b.a === q || b.b === q)) return [];
    return [[p, q], [q, p]].flatMap(([e, f]) => {
      const own = [...groups.values()].find((g) => g.atoms.includes(e));
      const others = bonds.get(e)!.filter((b) => b.order === 1);
      if (!own || others.some((b) => (b.stereo === "up" || b.stereo === "down") && b.narrow === e)) return [];
      const beside = others.map((b) => (b.a === e ? b.b : b.a));
      const [t, u] = beside.map((w) => turnAt(at.get(e)!, at.get(f)!, at.get(w)!));
      return beside.length === 2 && beside.some((w) => own.atoms.includes(w)) && t > 0 === u > 0 ? [e] : [];
    });
  });
}

/** Those of `differences` at one of the atoms `at`. */
const those = (differences: readonly Difference[], at: ReadonlySet<number>): Difference[] => differences.filter((d) => (d.kind === "centre" ? at.has(d.at) : d.at.some((x) => at.has(x))));

/**
 * Whether a difference in what two drawings of `m` say is read at a label whose group is bonded out by two or more of its atoms: a centre
 * there, or a double bond or an axis that ends there. Its bonds, read as one atom's, say it of no atom there is; what the group does say
 * is read with it drawn out (`heldSaysOther`).
 */
export function atLabelOfSeveral(m: Model): (d: Difference) => boolean {
  const labels = new Set(m.atoms.flatMap((a) => (a.abbrev?.attach.some((at) => at !== a.abbrev!.attach[0]) ? [a.id] : [])));
  return (d) => (d.kind === "centre" ? labels.has(d.at) : d.at.some((id) => labels.has(id)));
}

/**
 * Whether `after` says another configuration than `before`, or no longer the one it said, once the groups its labels hold are drawn out: in
 * such a group, or at an atom beside it - of what it says with the labels as they stand, the caller asks for itself, but for what is
 * `atLabelOfSeveral`.
 */
export function heldSaysOther(before: Model, after: Model): boolean {
  const atSuch = atLabelOfSeveral(before);
  // (a double bond a move left in line says neither: `inLineMarked`)
  const drawings = [before, after].map(inLineOpen) as [Model, Model];
  const key = (d: Difference) => `${d.kind} ${d.kind === "centre" ? d.at : [...d.at].sort((p, q) => p - q).join()}`;
  return redrawn(...drawings).some((part) => {
    const { now, differs } = heldRead(part);
    const others = differs(now.model);
    if (!others.length) return false;
    const seen = new Set(compared(stereoOf(part.was), stereoOf(part.now), new Map(), { was: alikeIn(part.was), now: alikeIn(part.now) }, "configuration changed").flatMap((d) => (atSuch(d) ? [] : [key(d)])));
    return others.some((d) => !seen.has(key(d)));
  });
}

/** Whether `after` says a configuration at an atom of a group held under a label that `before` said none of, the groups drawn out in both. */
export function heldSaysMore(before: Model, after: Model): boolean {
  return redrawn(inLineOpen(before), inLineOpen(after)).some((part) => {
    const [was, now] = [part.was, part.now].map((m) => heldDrawnOut(m, part.ids));
    const own = new Set([...now.groups.values()].flatMap((g) => g.atoms));
    const gained = compared(stereoOf(was.model), stereoOf(now.model), new Map(), { was: alikeIn(was.model), now: alikeIn(now.model) }, "configuration changed").filter((d) => d.how === "closed");
    return those(gained, own).length > 0;
  });
}

/**
 * `after` - `before` drawn anew, all of it or some, or turned over in part - with each group a label holds in both saying the configuration
 * it said: nothing on the page shows where such a group lies, so nothing would tell that it says another. A group is turned over about its
 * bond out - a double one whose other end lies the other way round now; a centre the label is bonded by has its wedges exchanged, or, where
 * the wedge on the bond out that stated it was laid elsewhere, one on a bond within the group. A group none of these gives back is left as
 * it is (`heldSaysOther`).
 */
export function heldSaying<M extends Model>(before: Model, after: M): M {
  const groups = new Map<number, AbbreviationStructure>();
  const outer = new Map<number, WedgeChange>();
  for (const part of redrawn(before, after)) heldPut(part, groups, outer);
  return withGroupsPut(after, groups, outer);
}

/** The labels whose groups are held in a structure drawn anew. */
const labelsOf = (part: Redrawn): string[] => part.was.atoms.flatMap((a) => (part.ids.has(a.id) ? [a.el] : []));

/** Some atoms of the page turned over, their groups with them, left to right (`vertical`) or top to bottom. */
type Over = { atoms: ReadonlySet<number>; axis: "vertical" | "horizontal" };

/**
 * `after` - `before` with the atoms `over` turned over - with each held group saying what it is to: its centres and axes what they said, as
 * the turn keeps those drawn; a double bond the other, where the page shows an odd number of its ends changing sides, as after any move
 * (`sightOf`). So turned over once more it says again what it said. A structure turned over whole says what it said as it is. Where a
 * group can say it in no place, `heldBy`: the labels of the groups of that structure.
 */
export function heldTurnedSaying<M extends Model>(before: Model, after: M, over: Over): M | { heldBy: string[] } {
  const groups = new Map<number, AbbreviationStructure>();
  const outer = new Map<number, WedgeChange>();
  const parts = redrawn(before, after);
  for (const part of parts) {
    // (nor is anything to be put for it, but where a double bond was left in line: what its group carries of it is told by the side of the
    //  line it lies to, and a line has no side to be turned over with it)
    const whole = part.was.atoms.every((a) => over.atoms.has(a.id));
    if (whole && !part.was.bonds.some(leftInLine)) continue;
    const [own, wedges] = [new Map<number, AbbreviationStructure>(), new Map<number, WedgeChange>()];
    if (heldPut(part, own, wedges, { ...sightOf(part, over), finer: true })) {
      own.forEach((g, id) => groups.set(id, g));
      wedges.forEach((w, id) => outer.set(id, w));
    } else if (!whole) return { heldBy: labelsOf(part) };
  }
  return inLineMarked(parts, withGroupsPut(after, groups, outer), over.atoms);
}

/** `m` with the groups `groups` under their labels, by the labels' ids, and the wedges of their bonds out as `outer` makes them. */
function withGroupsPut<M extends Model>(m: M, groups: ReadonlyMap<number, AbbreviationStructure>, outer: ReadonlyMap<number, WedgeChange>): M {
  if (!groups.size) return m;
  return {
    ...m,
    atoms: m.atoms.map((a) => (groups.has(a.id) ? { ...a, abbrev: groups.get(a.id)! } : a)),
    bonds: outer.size ? m.bonds.map((b) => (outer.has(b.id) ? withWedgeChange(b, outer.get(b.id)!) : b)) : m.bonds,
  };
}

/**
 * `after` - `before` with atoms moved: a drag, a turn - with each held group that is not turned whole with one bond out (`turnsWhole`)
 * saying what it said. Such a group is turned with its first bond; where its others go otherwise than it does, a double bond or a centre at
 * them would say another configuration, and nothing on the page would show it. What the page does show is followed, as with atoms drawn: a
 * group beside the label moved across the label's bond, or on to a line where a drawing says neither (`sightOf`). Read from the two drawings alone: what was done before, and what else
 * was done between two moves, is nothing to it. `after` itself where every group says what it is to; null where one could not say it, or not
 * so that the next move would read it right: that move is not to be made.
 */
export function heldMoved<M extends Model>(before: Model, after: M): M | null {
  if (before.atoms === after.atoms || !after.atoms.some((a) => a.abbrev)) return after;
  const groups = new Map<number, AbbreviationStructure>();
  const outer = new Map<number, WedgeChange>();
  const parts = redrawn(before, after);
  for (const part of after.atoms.some((a) => a.abbrev && !turnsWhole(a.abbrev)) ? parts : []) {
    const sight = sightOf(part);
    if (!sight.unchanged() && !heldPut(part, groups, outer, sight)) return null;
  }
  return inLineMarked(parts, withGroupsPut(after, groups, outer));
}

/** The labels of the structure whose groups could say it in no place, so that `heldMoved` makes no move from `before` to `after`: none where it does. */
export function heldFrom(before: Model, after: Model): string[] {
  const stays = redrawn(before, after).find((part) => {
    const sight = sightOf(part);
    return !sight.unchanged() && !heldPut(part, new Map(), new Map(), sight);
  });
  return stays ? labelsOf(stays) : [];
}

/** The bond with the mark `mark`, or with none. */
function withMark(b: Bond, mark: Bond["unsure"]): Bond {
  const { unsure: _was, ...rest } = b;
  return mark ? { ...rest, unsure: mark } : rest;
}

/**
 * `after`, the structures `parts` of it drawn anew by a move or turned over in part, with each double bond marked (utils/layoutMarks
 * `inLineMark`) that the move left with the page showing no side of it (`noSideShown`): it says neither E nor Z then, by whatever way it
 * was reached. What the group says of it still is what it last said clearly, carried for the next move and read by nothing else: a drag
 * that only passes the line loses nothing, and off the line the bond says E or Z again by the side it is on. One in line from the start
 * whose surroundings the move left as they were keeps what its file says.
 *
 * And under all that a move carries, a net: where the page shows both ends of a double bond clear of the line and the group says other than
 * that, or neither, the group is laid as the page shows, with no hand given to a centre that said neither; where it cannot be, the bond is
 * marked as one in line is. So nothing carried
 * wrongly comes out as another isomer than the one to be seen. What a file has so stays while nothing at it is moved.
 */
function inLineMarked<M extends Model>(parts: readonly Redrawn[], after: M, over?: ReadonlySet<number>): M {
  const at = new Map(after.atoms.map((a) => [a.id, a]));
  const bonds = new Map(after.bonds.map((b) => [b.id, b]));
  const marks = new Map<number, Bond["unsure"]>();
  const groups = new Map<number, AbbreviationStructure>();
  const outer = new Map<number, WedgeChange>();
  for (const { was, now, ids } of parts) {
    if (!now.bonds.some((b) => b.order === 2)) continue;
    let part: Model = { atoms: now.atoms.map((a) => at.get(a.id)!), bonds: now.bonds.map((b) => bonds.get(b.id)!) };
    let all = doublesAtGroups(part);
    const other = all.filter((d) => d.other && !liesAsItLay(was, part, d.on, over) && d.could());
    if (other.length) {
      const [own, wedges] = [new Map<number, AbbreviationStructure>(), new Map<number, WedgeChange>()];
      const wanted: Wanted = (says) => ({ ...says, doubles: new Map([...says.doubles, ...other.map(({ ends: [p, q], other: say }) => [`${p.at},${q.at}`, { refs: [p.others[0], q.others[0]] as [number, number], cis: say > 0 }] as const)]) });
      if (heldPut({ was: part, now: part, ids }, own, wedges, { wanted, silent: () => true })) {
        own.forEach((g, id) => groups.set(id, g));
        wedges.forEach((w, id) => outer.set(id, w));
        part = withGroupsPut(part, own, wedges);
        all = doublesAtGroups(part);
      }
    }
    const line = noSideShown(all);
    for (const b of part.bonds) {
      const marked = leftInLine(b);
      if (marked && !line.has(b.id)) marks.set(b.id, besideInLine(b.unsure));
      else if (!marked && line.get(b.id) === b.id && !liesAsItLay(was, part, [b.a, b.b], over)) marks.set(b.id, inLineMark(b.unsure));
    }
  }
  const put = withGroupsPut(after, groups, outer);
  return marks.size ? { ...put, bonds: put.bonds.map((b) => (marks.has(b.id) ? withMark(b, marks.get(b.id)) : b)) } : put;
}

/**
 * Whether the atoms `ids` of a double bond, those of the ones cumulated with it and all that is beside them, and beside the labels of groups
 * there, lie to each other in `now` as in `was`: not where some of them were turned `over` and some not, on the page in one place though they
 * are, nor where they were moved to be the other's mirror image.
 */
function liesAsItLay(was: Model, now: Model, ids: Iterable<number>, over?: ReadonlySet<number>): boolean {
  const near = bondsAt(now, new Set(now.atoms.map((a) => a.id)));
  const beside = (id: number) => near.get(id)!.map((x) => (x.a === id ? x.b : x.a));
  const held = new Set(now.atoms.flatMap((a) => (a.abbrev ? [a.id] : [])));
  const run = new Set(ids);
  for (const id of run) for (const x of near.get(id)!) if (x.order === 2) run.add(x.a === id ? x.b : x.a);
  const about = new Set([...run].flatMap((id) => [id, ...beside(id)]));
  for (const id of [...about]) if (held.has(id)) for (const x of beside(id)) about.add(x);
  if (over && new Set([...about].map((id) => over.has(id))).size > 1) return false;
  const [lay, lies] = [was, now].map((m) => m.atoms.filter((a) => about.has(a.id)).sort((p, q) => p.id - q.id));
  if (lay.length !== lies.length || !lies.every((p, i) => lies.slice(i + 1).every((q, k) => Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - Math.hypot(lay[i].x - lay[i + 1 + k].x, lay[i].y - lay[i + 1 + k].y)) < 1e-6))) return false;
  if (over && lies.some((a) => over.has(a.id))) return true;
  // (which way round each two atoms go from the first)
  const way = (m: readonly Atom[], i: number, k: number) => (m[i].x - m[0].x) * (m[k].y - m[0].y) - (m[i].y - m[0].y) * (m[k].x - m[0].x);
  return lies.every((_, i) => lies.every((__, k) => Math.abs(way(lies, i, k) - way(lay, i, k)) < 1e-3));
}

/** A double bond, or an odd run of cumulated ones, with a held group at it (`doublesAtGroups`). */
type AtGroup = {
  /** Its bonds on the page that a mark may stand on, and its two ends, an atom of a group as that and (`on`) as its label. */
  ids: readonly number[];
  ends: readonly End[];
  on: readonly number[];
  /** Whether the page shows a side of it; and what it says there plainly where the group says other than that, or neither: 0 where it does not. */
  shown: boolean;
  other: 1 | -1 | 0;
  /** Whether a drawing could be read to say E or Z of it (`couldSay`): asked where it matters, for it takes a reading. */
  could: () => boolean;
};

/**
 * The double bonds of `m` with a label at an end that holds a group, or beside it one whose group is bonded out by several atoms. Of an odd
 * run of cumulated ones no side counts as shown, wherever its bonds are: a run comes to be drawn bent as its atoms are moved, and the line
 * its sides are told by turns with either end.
 */
function doublesAtGroups(m: Model): AtGroup[] {
  const held = new Set(m.atoms.flatMap((a) => (a.abbrev?.atoms.length ? [a.id] : [])));
  if (!held.size) return [];
  const from = heldDrawnOut(m, held);
  const { labelOf, endsOf, endsAt, atGroup, pageSide, plainly, saidAt } = shownOf(from);
  const [page, drawn] = [m, from.model].map((x) => new Map(x.atoms.map((a) => [a.id, a])));
  const onPage = new Set(m.bonds.map((b) => b.id));
  const could = couldSay(from.model);
  return doublesAcross(from.model).flatMap(({ atoms, bonds }): AtGroup[] => {
    const [first, last] = [atoms[0], atoms[atoms.length - 1]];
    const ends = endsOf(first, last);
    const ids = bonds.flatMap((b) => (onPage.has(b.id) ? [b.id] : []));
    if (!ends || !ids.length || !ends.some(atGroup)) return [];
    const alone = atoms.length === 2;
    // (of one into another atom of its group than the label stands at the page can show no side, a bond in line with it there, but not which)
    const says = alone && endsAt(first, last) ? plainly(page, ends) : 0;
    return [
      {
        ids,
        ends: ends[0].at < ends[1].at ? ends : [...ends].reverse(),
        on: ends.map((e) => labelOf.get(e.at) ?? e.at),
        shown: alone && ends.every((e) => !e.beside.length || pageSide(page, e) !== 0),
        other: says && saidAt(drawnAt(drawn), ends) !== says ? says : 0,
        could: () => could(atoms),
      },
    ];
  });
}

/**
 * Those of the double bonds `all` a drawing could be read to say E or Z of, of which the page shows no side, or one the group could not be
 * laid to say - or, `shown`, does: each by its id, with that of the bond its mark stands on, itself, or of an odd run of cumulated ones (a
 * butatriene's) always the same one of its two ends'.
 */
function noSideShown(all: readonly AtGroup[], shown = false): Map<number, number> {
  return new Map(all.flatMap((d) => ((d.shown && !d.other) === shown && d.could() ? d.ids.map((id): [number, number] => [id, Math.min(...d.ids)]) : [])));
}

/**
 * Of a double bond of `m`, or an odd run of cumulated ones, its `atoms` end to end (lib/chem/openAtLabel `doublesAcross`): whether a drawing
 * can be read to say E or Z of it, its ends' bonds off the line - the reader's own test (perception/stereo/from2d `readStereo`), so that
 * nothing reads one where the page shows none. An imine's with its H drawn is read too, though its E and Z are no two compounds.
 */
function couldSay(m: Model): (atoms: readonly number[]) => boolean {
  const drawn = lazily(() => {
    const { atoms, bonds, index } = drawingOf(m);
    return { atoms, bonds, index, read: readStereo(atoms, bonds) };
  });
  return (along) => {
    if (!tellsSides(m, along)) return false;
    const { atoms, bonds, index, read } = drawn();
    const run = along.map((id) => index.get(id)!);
    const [p, q] = [run[0], run[run.length - 1]];
    const groups = [[p, run[1]], [q, run[run.length - 2]]].map(([e, next]) => bonds.flatMap((b) => (b.a === e && b.b !== next ? [b.b] : b.b === e && b.a !== next ? [b.a] : [])));
    if (groups.some((g) => !g.length)) return false;
    const refs: [number, number] = [groups[0][0], groups[1][0]];
    if (run.length > 2) {
      // (each end with two groups, an H among them at most: as the reader takes it)
      if ([p, q].some((e, k) => groups[k].length + (atoms[e].hs ?? 0) !== 2)) return false;
      const given = { atoms: [p, q] as [number, number], refs, cis: true };
      const others = read.cumulated.filter((c) => !c.atoms.includes(p) || !c.atoms.includes(q));
      return !!settingCisTrans(drawnGraph(atoms, bonds, { ...read, cumulated: [...others, given] }).graph).cumulated?.includes(given);
    }
    const k = bonds.findIndex((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p));
    const { graph, bondAt } = drawnGraph(atoms, bonds, { ...read, cisTrans: new Map(read.cisTrans).set(k, { refs: bonds[k].a === p ? refs : [refs[1], refs[0]], cis: true }) });
    return !!settingCisTrans(graph).bonds[bondAt.indexOf(k)].stereo;
  };
}

/**
 * `after` - `before` edited in whatever way - with the marks of double bonds left in line as the drawing now is: taken off where the bond is
 * no such one any more. Where an act other than a move took it out of the line, a group still at it - *Clean up*, an atom beside it deleted -,
 * the bond says neither E nor Z as it said neither, marked so (`stereo`). And put on where such an act left one in line that was not there
 * before: a bond made double, one no longer marked by hand as of neither, one whose other neighbour was deleted. Not by putting atoms under a
 * label, which changes nothing said; nor on one in line already, which keeps what its file says.
 */
export function inLineSettled<M extends Model>(before: Model | undefined, after: M): M {
  if (before && before.bonds === after.bonds && before.atoms === after.atoms) return after;
  const marked = (b: Bond) => !!b.unsure?.as.startsWith(IN_LINE_MARK);
  const plain = (b: Bond) => b.order === 2 && (b.stereo ?? "none") === "none";
  const anew = new Set(before && before.bonds !== after.bonds && !newlyHeld(before, after) ? redrawnDoubles(before, after).filter(plain).map((b) => b.id) : []);
  const asked = after.bonds.filter((b) => marked(b) || anew.has(b.id));
  if (!asked.length) return after;
  const part = structuresWith(after, new Set(asked.map((b) => b.a)));
  const all = doublesAtGroups(part);
  const line = noSideShown(all);
  if (anew.size) {
    const were = new Map(before!.bonds.map((b) => [b.id, b]));
    const lay = structuresWith(before!, new Set([...anew].map((id) => were.get(id)!.a)));
    for (const id of noSideShown(doublesAtGroups(lay)).keys()) if (plain(were.get(id)!) && !marked(were.get(id)!)) line.delete(id);
  }
  const fallen = asked.some((b) => leftInLine(b) && !line.has(b.id)) ? noSideShown(all, true) : line;
  const put = new Map<number, Bond>();
  const are = new Map(after.bonds.map((b) => [b.id, b]));
  for (const b of asked) {
    if (leftInLine(b) ? line.has(b.id) : !marked(b) && !line.has(b.id)) continue;
    const at = marked(b) ? b : are.get(line.get(b.id)!)!;
    if (!marked(at)) put.set(at.id, withMark(at, inLineMark(at.unsure)));
    else if (at !== b) continue;
    else put.set(b.id, { ...withMark(b, besideInLine(b.unsure)), ...(leftInLine(b) && fallen.has(b.id) ? { stereo: "either" as const } : {}) });
  }
  return put.size ? { ...after, bonds: after.bonds.map((b) => put.get(b.id) ?? b) } : after;
}

/** The structures of `m` that hold one of the atoms `ids`. */
function structuresWith(m: Model, ids: ReadonlySet<number>): Model {
  return among(m, new Set(structuresOf(m.atoms, m.bonds).flatMap((places) => (places.some((i) => ids.has(m.atoms[i].id)) ? places.map((i) => m.atoms[i].id) : []))));
}

/** Whether a group is under a label in `after` that was under none in `before`. */
function newlyHeld(before: Model, after: Model): boolean {
  const held = new Set(before.atoms.flatMap((a) => (a.abbrev ? [a.id] : [])));
  return after.atoms.some((a) => a.abbrev && !held.has(a.id));
}

/** The double bonds of `after` that `before` has as another kind of bond, or with other bonds at an end. */
function redrawnDoubles(before: Model, after: Model): Bond[] {
  const [were, are] = [before, after].map((m) => new Map(m.bonds.map((b) => [b.id, b])));
  const at = new Set([...before.bonds, ...after.bonds].flatMap((b) => (were.has(b.id) && are.has(b.id) ? [] : [b.a, b.b])));
  return after.bonds.filter((b) => {
    const was = were.get(b.id);
    return !!was && b.order === 2 && (was.order !== 2 || (was.stereo ?? "none") !== (b.stereo ?? "none") || at.has(b.a) || at.has(b.b));
  });
}

/** How far the way from `p` to `w` turns off the way from `u` to `p`, in radians: 0 where it goes straight on. */
function turnAt(p: Point, u: Point, w: Point): number {
  const [ux, uy, wx, wy] = [p.x - u.x, p.y - u.y, w.x - p.x, w.y - p.y];
  return ownMath.atan2(ux * wy - uy * wx, ux * wx + uy * wy);
}

/** On which side of the line from `p` on to `u` the point `w` is: +1, -1, or 0 where it goes straight on from it or back along it (perception/stereo/from2d `IN_LINE`). */
function sideOf(p: Point, u: Point, w: Point): 1 | -1 | 0 {
  const turn = turnAt(p, u, w);
  return Math.min(Math.abs(turn), Math.PI - Math.abs(turn)) < IN_LINE ? 0 : turn > 0 ? 1 : -1;
}

/** An end of a double bond: the atom `at`, the other end, its other bonds' atoms, and those of them the page shows (`beside`). */
type End = { at: number; to: number; others: readonly number[]; beside: readonly number[] };

/** What a move is to leave a structure's groups saying (`sightOf`). */
type Sight = {
  /** Whether nothing has changed sides by the move, on the page or drawn out, and what the groups say they say clearly: they stay as they lie. */
  unchanged: () => boolean;
  wanted: Wanted;
  /** Whether what a drawing says there is to be left unsaid: neither the page tells it nor did the group. */
  silent: (d: Difference) => boolean;
  /** Whether, each atom at `place`, the group of the label `id` leaves what the page no longer tells so that the page and the group tell it again once it does. */
  keeps: (id: number, place: (p: number) => Point, waiting?: ReadonlySet<number>) => boolean;
  /** Where an atom of the group of the label `id` may be put to be told on the other side of a line the page has it on. */
  beyond: (id: number) => readonly Beyond[];
  /** Whether the page itself, its labels read as atoms, has an end of a double bond another bond in line with it, or two to one side of it. */
  unclear: (end: number) => boolean;
  /** Whether a group that says it in none of the ways a move tries is tried in the turns between them too (`BETWEEN_TURNS`). */
  finer?: true;
};

/** The atom of a group left by several that its label stands at: the one of them nearest it - of two as near, the one its first bond leaves by. */
function standing(ways: readonly number[], at: (atom: number) => Point, label: Point): number | undefined {
  const [near, next] = [...new Set(ways)].map((id) => ({ id, far: Math.hypot(at(id).x - label.x, at(id).y - label.y) })).sort((p, q) => p.far - q.far);
  return next && near.far >= NEARER * next.far ? ways[0] : near?.id;
}

/** How much nearer to its label than any other the atom of a group is that the label stands at (`standing`). */
const NEARER = 0.8;

/** The atoms a group drawn out is left by, one for each bond of its label. */
const waysOf = (g: DrawnOut): number[] => g.beside.map((_, k) => g.atoms[g.group.attach[k] ?? g.group.attach[0] ?? 0]);

/** How near an atom is to the label it is bonded to where the bond between them shows no side (`sightOf`). */
const ON_LABEL = 0.05;

/** An atom of a group, and a place for it a little off a line of the page. */
type Beyond = { atom: number; at: Point };

/**
 * What one drawing says of a double bond, or of a centre, and how the page tells it: what is `said` with the groups drawn out, 1 or -1, 0
 * for none; `page`, what the page's own bonds tell of it, 0 where they are in line or otherwise tell none; `bears`, how the two go
 * together: what is said where the page tells 1. A move changes what the page tells, never `bears`; so that whatever way an atom went,
 * back where it was the drawing says what it said. While the page tells none, `bears` is read off how the group lies: a little to one side
 * of the line (`BEYOND`). Null where nothing tells it: the page tells what is not said, or a file has the page in line and says one.
 */
type Told = { said: 1 | -1 | 0; page: 1 | -1 | 0; bears: 1 | -1 | null };

/**
 * How far off a line an atom of a group is put to be told on one side of it - by the first, or by the second where the page has it at the
 * first itself - and how far off it is told so, in radians: all of them in line (`IN_LINE`).
 */
const [BEYOND, TOLD_BEYOND] = [[Math.PI / 36, Math.PI / 24], Math.PI / 90] as const;

/** Where the atoms of a drawing are, by their ids. */
const drawnAt = (m: ReadonlyMap<number, Atom>) => (p: number) => m.get(p)!;

/**
 * What a page shows of `from`, its labels' groups drawn out: which atoms are under which label (`labelOf`), where the page has each
 * (`shownAt`), and the side it tells of each end of a double bond (`pageSide`).
 */
function shownOf(from: HeldDrawnOut) {
  const labelOf = new Map([...from.groups].flatMap(([id, g]) => g.atoms.map((a): [number, number] => [a, id])));
  const drawn = new Map(from.model.atoms.map((a) => [a.id, a]));
  const near = new Map<number, number[]>(from.model.atoms.map((a) => [a.id, []]));
  for (const b of from.model.bonds) {
    near.get(b.a)!.push(b.b);
    near.get(b.b)!.push(b.a);
  }
  /** Each atom where the page shows it: one of a group at its label. */
  const shownAt = (m: ReadonlyMap<number, Atom>) => (p: number) => m.get(labelOf.get(p) ?? p)!;
  // (the atom each label stands at; one of a group left by one atom only is that atom)
  const stands = new Map([...from.groups].map(([id, g]) => [id, standing(waysOf(g), drawnAt(drawn), g.at)] as const));
  const elsewhere = (p: number) => labelOf.has(p) && stands.get(labelOf.get(p)!) !== p;
  const together = (p: number, q: number) => labelOf.has(p) && labelOf.get(p) === labelOf.get(q);
  // (an atom of a group with another of the group bonded to it, but a hydrogen: nothing on the page shows how the bonds lie round it)
  const hidden = (p: number) => near.get(p)!.some((q) => together(p, q) && drawn.get(q)!.el !== "H");
  /**
   * The one of the bonds from `e` to `others` that the side of the one to `f` is read by there (lib/chem/openAtLabel `endReadAt`), and its
   * side. Of a run it is asked off the line to the atom next to `e`, and its side is that of the line to the run's other end, as the reader
   * has them (perception/stereo/from2d): the two are one line but where the run is drawn bent.
   */
  const readAt = (place: (p: number) => Point, e: number, f: number, others: readonly number[]): { w: number; side: 1 | -1 } | null => {
    const next = nextOf(e, f);
    const w = endReadAt(place, e, together(e, next) ? f : next, others, () => inSomeRing(from.model.bonds, e, others));
    return w == null ? null : { w, side: turnAt(place(e), place(f), place(w)) > 0 ? 1 : -1 };
  };
  /** What E or Z is told across, a double bond or an odd run of cumulated ones, by its two ends, the lower first: its atoms from the one to the other. */
  const across = new Map<string, readonly number[]>(
    doublesAcross(from.model).map(({ atoms }) => {
      const along = atoms[0] < atoms[atoms.length - 1] ? atoms : [...atoms].reverse();
      return [`${along[0]},${along[along.length - 1]}`, along];
    }),
  );
  // (the ends of a run are not bonded to each other: each goes on through the atom next to it)
  const nextOf = (e: number, f: number) => {
    const along = across.get(e < f ? `${e},${f}` : `${f},${e}`) ?? [];
    return along[e < f ? 1 : along.length - 2] ?? f;
  };
  const othersOf = (e: number, f: number) => near.get(e)!.filter((w) => w !== nextOf(e, f));
  /** The others of an end's bonds that go to where the page shows them: none of a double bond within one group, whose ends the page has in one place. */
  const besideOf = (e: number, f: number, others: readonly number[]) => (together(e, f) ? [] : others.filter((w) => !together(e, w)));
  /** The side of the end `e` that its bonds `among` tell, told for the first of `others`. */
  const sideAt = (place: (p: number) => Point, e: number, f: number, others: readonly number[], among = others): 1 | -1 | 0 => {
    const r = readAt(place, e, f, among);
    return !r ? 0 : r.w === others[0] ? r.side : ((-r.side) as 1 | -1);
  };
  /**
   * The side the page has the end `e` of a double bond on. Where the bonds it shows of it are in line, by the one other bond of its label,
   * from an atom of the group bonded to `e`: the page shows no other way that one goes.
   */
  const pageSide = (page: ReadonlyMap<number, Atom>, { at: e, to: f, others, beside }: End): 1 | -1 | 0 => {
    const side = sideAt(shownAt(page), e, f, others, beside);
    const within = others.filter((w) => together(e, w));
    const out = within.length === 1 ? near.get(within[0])!.filter((n) => !together(e, n)) : [];
    if (side || out.length !== 1) return side;
    return sideAt((p) => shownAt(page)(p === within[0] ? out[0] : p), e, f, others, within);
  };
  /** The two ends of the double bond of `p` and `q`, where a label's group is at it or beside it. */
  const endsOf = (p: number, q: number): End[] | null => {
    const ends = [{ at: p, to: q, others: othersOf(p, q) }, { at: q, to: p, others: othersOf(q, p) }].map((e): End => ({ ...e, beside: besideOf(e.at, e.to, e.others) }));
    return ends.some((e) => !e.others.length) || ![p, q, ...ends.flatMap((e) => e.others)].some((x) => labelOf.has(x)) ? null : ends;
  };
  /** The same, where the page shows it from where it goes. */
  const endsAt = (p: number, q: number): End[] | null => (elsewhere(p) || elsewhere(q) ? null : endsOf(p, q));
  /**
   * What the page tells of a double bond, as `said` of it (`Told`), where at both its ends the bonds the page itself shows are clear of the
   * line: 0 where at one they are not, or none is shown.
   */
  const plainly = (page: ReadonlyMap<number, Atom>, ends: readonly End[]): 1 | -1 | 0 =>
    (-ends.reduce<number>((t, e) => t * (t && e.beside.length ? sideAt(shownAt(page), e.at, e.to, e.others, e.beside) : 0), 1) || 0) as 1 | -1 | 0;
  /** The same as its groups say it, its atoms at `place`: 0 for neither. */
  const saidAt = (place: (p: number) => Point, ends: readonly End[]): 1 | -1 | 0 =>
    (-ends.reduce<number>((t, e) => t * (t && sideAt(place, e.at, e.to, e.others)), 1) || 0) as 1 | -1 | 0;
  // (a group bonded out by one atom only, beside an end, goes round with its label: the page shows that end's side)
  const several = new Set([...from.groups].flatMap(([id, g]) => (turnsWhole(g.group) ? [] : [id])));
  /** Whether a group is at the end itself, or one bonded out by several atoms beside it. */
  const atGroup = (e: End): boolean => labelOf.has(e.at) || e.others.some((w) => several.has(labelOf.get(w)!));
  return { labelOf, near, shownAt, stands, together, hidden, across, othersOf, readAt, sideAt, pageSide, plainly, saidAt, endsOf, endsAt, atGroup };
}

/**
 * What a move of the structure `part` is to leave it saying, some of its atoms held under labels. E or Z hangs on the side each end of a
 * double bond has its other bonds on. An end drawn beside a label tells its side on the page, its bond going to the label. So does the atom
 * the label stands at (`standing`) by the label's other bonds; and where it has none, the group tells it, and a move leaves it. A move that
 * changes sides on the page changes E to Z, as with atoms drawn (`Told`). A double bond into another atom of the group than the label stands
 * at goes elsewhere than the page shows: it says what it said, to every reader while the page has the bonds beside it clear of its line
 * (`inLineMarked`). Where the page has an end in line with its bond, or both its other bonds to
 * one side of it (lib/chem/openAtLabel `endReadAt`), an atom of the group at that end tells the side still, and what was said stays - but
 * goes over to the other where the double bond's other end changes sides by the same move; where there is no such atom, neither is said - but
 * what a file says there, until an atom of it is moved off that line and back. In line that is what the group carries for the next move; to
 * every reader the bond says neither there (`inLineMarked`). The group is laid so that how the page and it go together can be read off it all
 * the while. A centre or an axis beside a label, or where it stands, goes by the page alone in the same way (`followed`):
 * the page has all its bonds.
 *
 * Of atoms turned `over`, not moved: an end the group alone tells changes sides where the group is turned over with an atom beside its label
 * and the double bond goes on as the turn puts it, or where the bond comes to go the other way beside a group that is not turned. A label
 * turned over by itself shows nothing of it. The centres and the axes say what they said.
 */
function sightOf(part: Redrawn, over?: Over): Sight {
  const from = heldDrawnOut(part.was, part.ids);
  const now = heldDrawnOut(part.now, part.ids);
  const { labelOf, near, shownAt, stands, together, hidden, across, othersOf, readAt, sideAt, pageSide, plainly, endsAt, atGroup } = shownOf(from);
  const [wasDrawn, isDrawn, wasPage, isPage] = [from.model, now.model, part.was, part.now].map((m) => new Map(m.atoms.map((a) => [a.id, a])));
  /** Which way a turn `over` leaves an end only the group tells, set beside the double bond: -1 to its other side. */
  const overturned = ({ at: e, to: f, beside }: End): 1 | -1 => {
    if (!over || beside.length || together(e, f)) return 1;
    const [own, other] = [labelOf.get(e) ?? e, labelOf.get(f) ?? f];
    const turned = over.atoms.has(own) && part.was.bonds.some((b) => (b.a === own && over.atoms.has(b.b)) || (b.b === own && over.atoms.has(b.a)));
    if (turned && over.atoms.has(other)) return -1;
    const [was, now] = [wasPage, isPage].map((m) => ({ x: m.get(own)!.x - m.get(other)!.x, y: m.get(own)!.y - m.get(other)!.y }));
    const mirror = !turned ? { x: 1, y: 1 } : over.axis === "vertical" ? { x: -1, y: 1 } : { x: 1, y: -1 };
    const along = was.x * mirror.x * now.x + was.y * mirror.y * now.y;
    return (along < 0 ? -1 : 1) * (turned ? -1 : 1) > 0 ? 1 : -1;
  };
  const said = stereoOf(from.model);
  // (what a double bond says told for the first of the other bonds of each end: +1 to one side of it, -1 to either)
  const toldFor = (p: number, q: number, d: { refs: readonly [number, number]; cis: boolean }): 1 | -1 => {
    const [r, s] = [[p, q, d.refs[0]], [q, p, d.refs[1]]].map(([e, f, w]) => othersOf(e, f)[0] === w);
    return d.cis === (r === s) ? 1 : -1;
  };
  /** The side of a line a turn off it goes to, however little it is: 0 by less than `far`. */
  const offLine = (turn: number, far: number): 1 | -1 | 0 => (Math.abs(ownMath.sin(turn)) < ownMath.sin(far) ? 0 : ownMath.sin(turn) > 0 ? 1 : -1);
  /** The side an end's bonds `among` are on where they are in line, told for the first of `others` by the one furthest off the line. */
  const nearSide = (place: (p: number) => Point, e: number, f: number, others: readonly number[], among: readonly number[], far: number): 1 | -1 | 0 => {
    const turns = among.map((w) => ({ w, turn: turnAt(place(e), place(f), place(w)) }));
    const most = turns.reduce((p, q) => (Math.abs(ownMath.sin(q.turn)) > Math.abs(ownMath.sin(p.turn)) ? q : p));
    const side = offLine(most.turn, far);
    return most.w === others[0] ? side : ((-side || 0) as 1 | -1 | 0);
  };
  /** Whether at each end the page has in line an atom of the end's own group tells the side of it. */
  const carried = (ends: readonly End[], page: ReadonlyMap<number, Atom>) => ends.every((e) => !e.beside.length || pageSide(page, e) || e.beside.length < e.others.length);
  /**
   * The side of an end's line its group, at `place`, leans to, so that its bond in line on the page is not where the group has it: the side
   * on which the page would tell what is said now. 0 where it does not lean.
   */
  const leansTo = (e: End, page: ReadonlyMap<number, Atom>, place: (p: number) => Point): 1 | -1 | 0 => {
    const [shown, drawn] = [shownAt(page), place].map((where) => turnAt(where(e.at), where(e.to), where(e.beside[0])));
    if (Math.abs(ownMath.sin(drawn)) >= ownMath.sin(IN_LINE) || Math.abs(ownMath.sin(drawn - shown)) < ownMath.sin(TOLD)) return 0;
    return nearSide(place, e.at, e.to, e.others, e.beside, TOLD_BEYOND);
  };
  /** How what is `said` of a double bond goes with what the page `page` tells of it, the atoms of the groups at `place` (`Told`). */
  const bearsAt = (ends: readonly End[], page: ReadonlyMap<number, Atom>, place: (p: number) => Point, said: Told["said"]): Told["bears"] => {
    const shown = ends.filter((e) => e.beside.length);
    const told = shown.map((e) => pageSide(page, e));
    let bears: number = said;
    if (said || told.every((t) => t)) shown.forEach((e, k) => (bears *= told[k] || (carried(ends, page) ? leansTo(e, page, place) : 0)));
    else {
      // (neither said: each end's side as the group has it, beside the side the page shows, however near the line)
      bears = -1;
      for (const e of ends) {
        if (!e.beside.length) bears *= sideAt(place, e.at, e.to, e.others);
        else {
          const side = pageSide(page, e);
          const shows = side || nearSide(shownAt(page), e.at, e.to, e.others, e.beside, TOLD) || 1;
          const lies = (side && sideAt(place, e.at, e.to, e.others)) || nearSide(place, e.at, e.to, e.others, e.beside, TOLD_BEYOND);
          if (lies) bears *= shows * lies;
        }
      }
    }
    return (bears || null) as Told["bears"];
  };
  /** The double bonds the page tells neither of now: what is said of each, how it is to go with the page, and its ends. */
  const borne: { ends: readonly End[]; said: Told["said"]; bears: 1 | -1 }[] = [];
  /** The ends in line of those of which neither is said. */
  const inLine: End[] = [];
  /** The double bonds of which neither is to be said. */
  const neither = new Set<string>();
  let lost = false;
  const doubles = new Map(said.doubles);
  // (whatever it says now: one left in line says neither, and a move on from there is to be followed all the same)
  const doublesNow = new Map([...across.keys(), ...said.doubles.keys()].map((key) => [key, key.split(",").map(Number) as [number, number]]));
  for (const [key, [p, q]] of doublesNow) {
    const read = said.doubles.get(key);
    const ends = endsAt(p, q);
    if (!ends) continue;
    // (one that says nothing for another reason - a small ring's, a wavy bond's - is none of this)
    const along = across.get(key) ?? [p, q];
    if (!read && !tellsSides(from.model, along)) continue;
    // (a run of cumulated ones says what it said until what is at it is moved, and neither from then on, by its mark (`noSideShown`) and
    //  however its group lies)
    if (along.length > 2 && ends.some(atGroup)) {
      if (!liesAsItLay(part.was, part.now, along.map((p) => labelOf.get(p) ?? p), over?.atoms)) doubles.delete(key);
      continue;
    }
    const shown = ends.filter((e) => e.beside.length);
    const tells = (page: ReadonlyMap<number, Atom>) => shown.reduce<number>((t, e) => t * pageSide(page, e), 1) as Told["page"];
    const was: Told = { said: read ? toldFor(p, q, read) : 0, page: tells(wasPage), bears: null };
    was.bears = bearsAt(ends, wasPage, drawnAt(wasDrawn), was.said);
    const turned = ends.reduce<number>((t, e) => t * overturned(e), 1);
    const bears = was.bears && ((was.bears * turned) as 1 | -1);
    const now = tells(isPage);
    const nearly = () => shown.reduce<number>((t, e) => t * (pageSide(isPage, e) || nearSide(shownAt(isPage), e.at, e.to, e.others, e.beside, TOLD) || 1), 1);
    // (in line now: what was said, gone over to the other with each end told that has changed sides - from the page, or from how the group leant)
    const crossed = () => shown.reduce<number>((t, e) => t * (pageSide(isPage, e) * (pageSide(wasPage, e) || leansTo(e, wasPage, drawnAt(wasDrawn))) || 1), 1);
    const kept = () => (was.said ? was.said * turned * crossed() : bears! * nearly());
    const goes = (!bears ? (was.page ? 0 : was.said * turned) : now ? bears * now : carried(ends, isPage) ? kept() : 0) as Told["said"];
    // (where the page shows it plainly it says that, whatever was carried - but what a file says the other way, nothing at it moved)
    const shows = plainly(isPage, ends);
    const say = shows && shows !== goes && !liesAsItLay(part.was, part.now, along.map((e) => labelOf.get(e) ?? e), over?.atoms) ? shows : goes;
    if (say) doubles.set(key, { refs: [ends[0].others[0], ends[1].others[0]], cis: say > 0 });
    else {
      doubles.delete(key);
      neither.add(key);
      if (!now) for (const e of shown) if (!pageSide(isPage, e)) inLine.push(e);
    }
    if (bears && !now) borne.push({ ends, said: say, bears });
  }
  const pageSaid = lazily(() => [stereoOf(part.was), stereoOf(part.now)] as const);
  /** The atoms at the ends of allenes that a label stands at, by the label. */
  const axisEnds = new Map(
    runsIn(from.model).flatMap(({ odd, atoms }) =>
      odd ? [] : [atoms[0], atoms[atoms.length - 1]].flatMap((e): [number, Atom][] => (labelOf.has(e) && stands.get(labelOf.get(e)!) === e ? [[labelOf.get(e)!, wasDrawn.get(e)!]] : [])),
    ),
  );
  /** The axes a page says, such a label read as its atom, with an H for what its group has there: the page shows the end's one other bond, and tells by it. */
  const pageAxes = lazily(() => {
    if (!axisEnds.size) return pageSaid();
    const shown = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => (axisEnds.has(a.id) ? { id: a.id, x: a.x, y: a.y, r: a.r, el: axisEnds.get(a.id)!.el } : a)) });
    return [stereoOf(shown(part.was)), stereoOf(shown(part.now))] as const;
  });
  /** The centres and the axes a page says, their bonds to a label told as bonds to the atom of its group there. */
  const centresOf = (page: Said) =>
    new Map(
      [...page.centres].flatMap(([c, t]): [number, SaidCentre][] => {
        const own = near.get(c)!;
        // (a label bonded to it twice, by two atoms of its group: the page cannot tell the two)
        if (new Set(own.map((n) => labelOf.get(n) ?? n)).size < own.length) return [];
        return [[c, { ...t, neighbours: t.neighbours.map((n) => (own.includes(n) ? n : (own.find((x) => labelOf.get(x) === n) ?? n))) }]];
      }),
    );
  const axesOf = (page: Said) =>
    new Map(
      [...page.axes].map(([key, sense]): [string, 1 | -1] => {
        const ends = key.split(",").map(Number);
        const own = ends.map((p) => axisEnds.get(p)?.id ?? p);
        const [drawn, shown] = [[from.model, own], [part.was, ends]].map(([m, at]) => {
          const ids = (m as Model).atoms.map((a) => a.id);
          return lowestOthers(drawingOf(m as Model).bonds, ids, (at as number[]).map((p) => ids.indexOf(p)) as [number, number]).map((k) => (k == null ? k : ids[k]));
        });
        return [[...own].sort((p, q) => p - q).join(), drawn.filter((p, k) => p != null && (labelOf.get(p) ?? p) !== shown[k]).length % 2 ? ((-sense) as 1 | -1) : sense];
      }),
    );
  const lifted = new Map(from.model.bonds.flatMap((b): [string, number][] => (b.narrow != null && (b.stereo === "up" || b.stereo === "down") ? [[`${b.narrow},${b.a === b.narrow ? b.b : b.a}`, b.stereo === "up" ? 1 : -1]] : [])));
  /** Which way round the bonds of a centre go by their places alone, however near two of them are to one line: 1 or -1, 0 by less than `far` (as `offLine`). */
  const nearHand = (place: (p: number) => Point, c: number, far: number): 1 | -1 | 0 => {
    const all = near.get(c)!.map((n) => {
      const [x, y] = [place(n).x - place(c).x, place(n).y - place(c).y];
      const long = Math.hypot(x, y) || 1;
      return [x / long, y / long, lifted.get(`${c},${n}`) ?? 0];
    });
    if (all.length !== 3 && all.length !== 4) return 0;
    const [p, q, r] = all.length === 3 ? all : all.slice(1).map((v) => v.map((x, k) => x - all[0][k]));
    const volume = p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
    return Math.abs(volume) < ownMath.sin(far) ? 0 : volume > 0 ? 1 : -1;
  };
  /** How what is said of a centre goes with what the page tells while it tells none (`Told`): alike by their places, or the other. */
  const handBears = (c: number, page: ReadonlyMap<number, Atom>, place: (p: number) => Point): 1 | -1 => {
    const shows = nearHand(shownAt(page), c, TOLD) || 1;
    return (nearHand(place, c, TOLD_BEYOND) || shows) === shows ? 1 : -1;
  };
  /** The centres the page tells none of now, and how each goes with what is said. */
  const flat = new Map<number, 1 | -1>();
  /**
   * What the centres, or the axes, are to say, by the same rule as a double bond (`Told`). `inLine`: how what is said of one goes with the
   * page while the page tells none (`bears`), called with each the page tells none of now (`none`), and those nothing is said of at all
   * (`more`). Of an axis nothing in line tells that: where the page told none, what it tells is said, and one the group says the other way
   * round than the page is not moved to where the page tells none. One inside a group says what it said.
   */
  const followed = <K, T>(
    says: ReadonlyMap<K, T>,
    [was, is]: readonly ReadonlyMap<K, T>[],
    isHidden: (at: K) => boolean,
    same: (p: T, q: T) => boolean,
    other: (t: T) => T,
    inLine?: { more: readonly K[]; bears: (at: K) => 1 | -1; none: (at: K, bears: 1 | -1) => void },
  ) => {
    const say = new Map<K, T>();
    for (const at of new Set([...says.keys(), ...was.keys(), ...is.keys(), ...(inLine?.more ?? [])])) {
      const [t, before, after] = [says.get(at), was.get(at), is.get(at)];
      if (isHidden(at) || (!before && t && (inLine || !after))) {
        if (t) say.set(at, t);
        continue;
      }
      const bears = !before ? (inLine?.bears(at) ?? 1) : !t ? null : same(t, before) ? 1 : -1;
      if (after && bears) say.set(at, bears > 0 ? after : other(after));
      else if (!after && bears && inLine) inLine.none(at, bears);
      else if (!after && bears === -1) lost = true;
    }
    return say;
  };
  /** The stereocentres with a wedge that a bond goes to a label from, or that a label stands at, and that a drawing says neither hand of. */
  const unsaidCentres = (says: Said): number[] => {
    const wedged = new Set([...lifted.keys()].map((key) => Number(key.split(",")[0])));
    const asked = [...wedged].filter((c) => !says.centres.has(c) && !hidden(c) && [c, ...near.get(c)!].some((p) => labelOf.has(p)));
    if (!asked.length) return [];
    const { atoms, bonds, index } = drawingOf(from.model);
    return asked.filter((c) => structureCentre(atoms, bonds, index.get(c)!).is);
  };
  const axisAtoms = new Set([...axisEnds.values()].map((a) => a.id));
  const hiddenAxis = (key: string) => key.split(",").some((p) => hidden(Number(p)) && !axisAtoms.has(Number(p)));
  let stated: Said | undefined;
  const wanted: Wanted = (says) => {
    const pages = pageSaid();
    const alone = (c: SaidCentre): Said => ({ ...says, centres: new Map([[0, c]]), doubles: new Map(), axes: new Map() });
    const centres = followed(says.centres, pages.map(centresOf), hidden, (p, q) => !compared(alone(p), alone(q)).length, (t): SaidCentre => ({ ...t, volume: t.volume === 1 ? -1 : 1 }), {
      more: unsaidCentres(says),
      bears: (c) => handBears(c, wasPage, drawnAt(wasDrawn)),
      none: (c, bears) => flat.set(c, bears),
    });
    if (over) return (stated = { ...says, doubles });
    const axes = followed(says.axes, pageAxes().map(axesOf), hiddenAxis, (p, q) => p === q, (sense) => (sense === 1 ? -1 : 1));
    return (stated = { ...says, centres, doubles, axes });
  };
  const silent = (d: Difference): boolean => {
    if (d.kind === "centre") return !hidden(d.at) && !stated?.centres.has(d.at);
    const key = [...d.at].sort((p, q) => p - q).join();
    if (d.kind === "double") return neither.has(key);
    return !hiddenAxis(key) && !stated?.axes.has(key);
  };
  /** Whether an atom lies on the label it is bonded to, at any label of the structure. */
  const onLabel = lazily(() => [...now.groups.values()].some((g) => g.beside.some((b) => Math.hypot(b.at.x - g.at.x, b.at.y - g.at.y) < ON_LABEL)));
  /** How far from its label the atom is that a group's first bond leaves by. */
  const awayFrom = (g: DrawnOut, place: (p: number) => Point) => Math.hypot(place(waysOf(g)[0]).x - g.at.x, place(waysOf(g)[0]).y - g.at.y);
  const keeps = (id: number, place: (p: number) => Point, waiting?: ReadonlySet<number>): boolean => {
    if (lost) return false;
    const g = now.groups.get(id)!;
    const mine = new Set(g.atoms);
    if (standing(waysOf(g), place, g.at) !== stands.get(id)) return false;
    // (with an atom on the label it is bonded to, a group left by one atom only has that atom at its label, or as little off it as
    //  `besideLine` puts it: a bond of no length shows no side, and a group put away from its label for one would say what the page does not)
    if (onLabel() && new Set(waysOf(g)).size === 1) {
      const [lay, lies] = [awayFrom(from.groups.get(id)!, drawnAt(wasDrawn)), awayFrom(g, place)];
      if (lies > lay + 1e-6 && lies > Math.min(...g.beside.map((b) => Math.hypot(b.at.x - g.at.x, b.at.y - g.at.y))) / 2) return false;
    }
    const about = ({ at: e, to: f, others }: End) => [e, f, ...others].some((w) => mine.has(w));
    if (inLine.some((e) => about(e) && readAt(place, e.at, e.to, e.others))) return false;
    for (const [c, bears] of flat) if ([c, ...near.get(c)!].some((p) => mine.has(p)) && handBears(c, isPage, place) !== bears) return false;
    // (an end in line whose own label comes later does not lean yet)
    const later = (e: End) => waiting?.has(e.at) && !!e.beside.length && !pageSide(isPage, e) && !leansTo(e, isPage, place);
    return borne.every(({ ends, said, bears }) => !ends.some(about) || ends.some(later) || bearsAt(ends, isPage, place, said) === bears);
  };
  /** The places a little to either side of the line from `u` through `p`, or back along it, that `w` is on: for `w`, or for `p` between the two. */
  const besideLine = (p: number, u: number, w: number, mine: ReadonlySet<number>): Beyond[] => {
    const [P, U, W] = [p, u, w].map(shownAt(isPage));
    const [px, py, wx, wy] = [P.x - U.x, P.y - U.y, W.x - P.x, W.y - P.y];
    const [long, far] = [Math.hypot(px, py), Math.hypot(wx, wy)];
    if (!long || !far) return [];
    const on = px * wx + py * wy > 0 ? 1 : -1;
    return BEYOND.flatMap((by) => [by, -by]).flatMap((by): Beyond[] => {
      if (mine.has(w)) {
        // (as far from `p` as it lies: the label may stand at another atom of the group)
        const own = Math.hypot(isDrawn.get(w)!.x - P.x, isDrawn.get(w)!.y - P.y);
        const t = turnedBy({ x: (px / long) * on * own, y: (py / long) * on * own }, by);
        return [{ atom: w, at: { x: P.x + t.x, y: P.y + t.y } }];
      }
      if (!mine.has(p)) return [];
      // (on the line through the two, `u` and `w` to either side of it or both to one, and off that line by so much that the turn there is
      //  `by`: by half its bond at most, which two atoms on each other would ask for more than)
      const [lx, ly, l] = [W.x - U.x, W.y - U.y, Math.hypot(W.x - U.x, W.y - U.y)];
      const along = long / (long + on * far);
      const off = by * on * far * along;
      const at = { x: U.x + lx * along + (ly / l) * off, y: U.y + ly * along - (lx / l) * off };
      return Math.hypot(at.x - P.x, at.y - P.y) <= Math.min(long, far) / 2 ? [{ atom: p, at }] : [];
    });
  };
  const beyond = (id: number): Beyond[] => {
    const mine = new Set(now.groups.get(id)!.atoms);
    const ends = borne.flatMap((b) => b.ends).flatMap((e) => (e.beside.length && !pageSide(isPage, e) ? e.beside.map((w) => [e.at, e.to, w] as const) : []));
    // (of a centre each two of its bonds in line)
    const centres = [...flat.keys()].flatMap((c) =>
      near.get(c)!.flatMap((u, i) => near.get(c)!.flatMap((w, k) => (i !== k && (mine.has(w) || i < k) && !sideOf(shownAt(isPage)(c), shownAt(isPage)(u), shownAt(isPage)(w)) ? [[c, u, w] as const] : []))),
    );
    return [...ends, ...centres].flatMap(([p, u, w]) => besideLine(p, u, w, mine));
  };
  const unchanged = () => {
    if ([...now.groups.values()].some((g) => onBeside(isDrawn, g))) return false;
    const clear = clearEnds(now.model, doubles.keys());
    if (endsOf(doubles.keys()).some((e) => !clear.has(e) && !unclear(e))) return false;
    const ends = new Set([...[...doublesNow.values()].flat(), ...axisAtoms]);
    const wedges = new Map<number, number>();
    for (const b of from.model.bonds) if ((b.stereo === "up" || b.stereo === "down") && b.narrow != null) wedges.set(b.narrow, (wedges.get(b.narrow) ?? 0) + 1);
    return [...near].every(([p, all]) => {
      if (!labelOf.has(p) && !all.some((q) => labelOf.has(q))) return true;
      // (which of two bonds to one side an end is read by hangs on how far off the line each is: perception/stereo/from2d `groupRead`)
      if (ends.has(p) && unclear(p)) return false;
      // (a centre of four bonds, or of two wedges, is read by how far apart they are as well: perception/stereo/from2d)
      const byAngles = wedges.has(p) && (all.length > 3 || wedges.get(p)! > 1);
      // (on a line how the page and the group go together is told by how far off it each is: `Told`)
      const byLine = ends.has(p) || (wedges.has(p) && !hidden(p));
      return all.every((u, i) =>
        all.slice(i + 1).every((w) => {
          if (byAngles && [[wasDrawn, isDrawn].map(drawnAt), [wasPage, isPage].map(shownAt)].some(([one, other]) => Math.abs(turnAt(one(p), one(u), one(w)) - turnAt(other(p), other(u), other(w))) > 1e-9)) return false;
          // (of two bonds on top of each other a centre is told no more: perception/stereo/from2d)
          const [was, is] = [wasDrawn, isDrawn].map((m) => sideOf(m.get(p)!, m.get(u)!, m.get(w)!));
          if (was !== is || (!was && byLine)) return false;
          if (together(p, u) || together(p, w) || together(u, w)) return true;
          const [before, after] = [wasPage, isPage].map((m) => sideOf(shownAt(m)(p), shownAt(m)(u), shownAt(m)(w)));
          return before === after && (!!before || !byLine);
        }),
      );
    });
  };
  const unclear = (e: number): boolean => {
    if (labelOf.has(e)) return false;
    const partner = [...doublesNow.values()].flatMap(([p, q]) => (p === e ? [q] : q === e ? [p] : []))[0];
    if (partner == null) return false;
    const turns = othersOf(e, partner).map((w) => sideOf(shownAt(isPage)(e), shownAt(isPage)(partner), shownAt(isPage)(w)));
    return turns.some((t) => !t) || (turns.length > 1 && turns.every((t) => t === turns[0]));
  };
  return { unchanged, wanted, silent, keeps, beyond, unclear };
}

/**
 * Whether the double bond of `m`, or the odd run of cumulated ones, of the atoms `along` it from end to end can say E or Z: not in a ring of
 * up to seven, no wavy bond at it, no other double bond at an end (perception/stereo/from2d).
 */
function tellsSides(m: Model, along: readonly number[]): boolean {
  const [p, q] = [along[0], along[along.length - 1]];
  const near = bondsAt(m, new Set(m.atoms.map((a) => a.id)));
  const own = (b: Bond) => along.includes(b.a) && along.includes(b.b);
  for (const e of [p, q]) for (const b of near.get(e)!) if (b.stereo === "wavy" || b.stereo === "either" || (b.order > 1 && !own(b))) return false;
  let reached = new Set([p]);
  const seen = new Set([p]);
  for (let far = along.length - 1; far < 7; far++) {
    const next = new Set<number>();
    for (const x of reached)
      for (const b of near.get(x)!) {
        const y = b.a === x ? b.b : b.a;
        if (own(b) || seen.has(y)) continue;
        if (y === q) return false;
        seen.add(y);
        next.add(y);
      }
    reached = next;
  }
  return true;
}

/** The least turn off a straight line, in radians, that a file's places tell the side of. */
const TOLD = Math.PI / 180;

/** What `make` makes, made the first time it is asked for. */
function lazily<T>(make: () => T): () => T {
  let made: { it: T } | undefined;
  return () => (made ??= { it: make() }).it;
}

/** A group drawn out as it is tried: its atoms where `to` has them, its wedges and its bonds' out as `changes` make them. */
type Tried = { to: ReadonlyMap<number, Placed>; changes: ReadonlyMap<number, WedgeChange> };

/**
 * One structure's groups as `heldSaying` puts them, into `groups` by their label's id, and the wedges of their bonds out into `outer`: those
 * that say another configuration as they lie. All are tried at once and the drawing read once for them all, so that sixty in one structure
 * take as many readings as one does - but of two labels bonded to each other the second only when the first is settled, the double bond
 * between them being put right by either. False where one is left saying another: no way says what it is to. Of a move, `sight` says what
 * that is, and which ways are good for the next one.
 */
function heldPut(part: Redrawn, groups: Map<number, AbbreviationStructure>, outer: Map<number, WedgeChange>, sight?: Partial<Sight>): boolean {
  const { from, now, differs, unclear } = heldRead(part, sight);
  // (what a group answers for: what is said at its own atoms, and - not turned whole with one bond - at those beside its label)
  const about = new Map([...now.groups].map(([id, g]) => [id, new Set(turnsWhole(g.group) ? g.atoms : [...g.atoms, ...g.beside.map((b) => b.id)])]));
  const lies = new Map<number, Placed>(now.model.atoms.map((a) => [a.id, a]));
  const settled = new Map<number, Tried>();
  const without = new Set<number>();
  const drawn = (all: readonly [number, Tried][]) =>
    drawnWith(
      now.model,
      new Map(all.flatMap(([id, t]) => now.groups.get(id)!.atoms.map((a): [number, Placed] => [a, t.to.get(a)!]))),
      new Map(all.flatMap(([, t]) => [...t.changes])),
    );
  const turns = inTurns(now, !!sight?.keeps);
  for (const [k, turn] of turns.entries()) {
    // (the atoms of the labels whose turn is still to come: of a move, a double bond one of them has unclear is not asked of those before it)
    const waiting = new Set(sight?.keeps ? turns.slice(k + 1).flatMap((ids) => [...ids].flatMap((id) => now.groups.get(id)!.atoms)) : []);
    const rest = settled.size ? new Map<number, Placed>(drawn([...settled]).atoms.map((a) => [a.id, a])) : lies;
    const keeps = (id: number) => sight?.keeps && ((to: ReadonlyMap<number, Placed>) => sight.keeps!(id, (p) => to.get(p) ?? rest.get(p)!, waiting));
    const trying = new Map([...turn].map((id) => [id, waysTried(now, now.groups.get(id)!, from.groups.get(id)!, lies, keeps(id), sight?.beyond?.(id), sight?.finer)] as const));
    const at = new Map<number, Tried>();
    const told = (id: number, step: IteratorResult<Tried, Tried | null>) => {
      if (!step.done) return void at.set(id, step.value);
      trying.delete(id);
      at.delete(id);
      if (step.value) settled.set(id, step.value);
      else without.add(id);
    };
    for (const [id, ways] of [...trying]) told(id, ways.next());
    while (trying.size) {
      const it = drawn([...settled, ...at]);
      const unread = unclear(it);
      const later = new Set(unread.filter((p) => waiting.has(p)));
      const left = differs(it).filter((d) => !(d.kind === "double" && d.at.some((p) => later.has(p))));
      for (const [id, ways] of [...trying])
        told(id, ways.next({ it, left: left.length ? those(left, about.get(id)!) : left, poor: unread.some((p) => !later.has(p) && about.get(id)!.has(p)) || onBeside(at.get(id)!.to, now.groups.get(id)!) }));
    }
  }
  wedgesOfNone(drawn([...settled]), from, now, settled);
  for (const [id, { to, changes }] of settled) {
    if (!changes.size && now.groups.get(id)!.atoms.every((a) => to.get(a)!.x === lies.get(a)!.x && to.get(a)!.y === lies.get(a)!.y)) continue;
    const g = now.groups.get(id)!;
    const [own, within] = [new Set(g.atoms), new Set(g.bonds)];
    groups.set(id, heldAgain(g, g.at, to, changes, g.group.toward));
    // (a bond out's wedge, narrow at the label where it is narrow at the group's atom)
    for (const [b, c] of changes) if (!within.has(b)) outer.set(b, c.narrow != null && own.has(c.narrow) ? { ...c, narrow: id } : c);
  }
  // (one of two labels bonded to each other may be put right by the other. Of a move, all is read once more as it is left, as the next one
  //  reads it)
  if (sight?.keeps) {
    if (!without.size && now.groups.size < 2) return true;
    const it = drawn([...settled]);
    const place = new Map(it.atoms.map((a) => [a.id, a]));
    return [...now.groups.keys()].every((id) => sight.keeps!(id, (p) => place.get(p)!)) && !those(differs(it), new Set([...about.values()].flatMap((at) => [...at]))).length;
  }
  return !without.size || !those(differs(drawn([...settled])), new Set([...without].flatMap((id) => [...about.get(id)!]))).length;
}

/** Whether an atom of the group `g`, its atoms at `to`, lies on an atom its label is bonded to: a bond between the two would have no length. */
const onBeside = (to: ReadonlyMap<number, Placed>, g: DrawnOut): boolean =>
  !turnsWhole(g.group) && g.beside.some((b) => [...g.atoms].some((a) => Math.hypot(to.get(a)!.x - b.at.x, to.get(a)!.y - b.at.y) < NEAR * Math.hypot(b.at.x - g.at.x, b.at.y - g.at.y)));

/** How near an atom of a group is to one beside its label to lie on it, of the length of the label's bond to that one. */
const NEAR = 0.2;

/**
 * The wedges a layout put on the bonds out of the groups settled, as at a centre where the label is, whose atom in the group is none - a
 * C=O's carbon, the centre another atom of the group: taken off again. `m`: the drawing as it is settled.
 */
function wedgesOfNone(m: Model, from: HeldDrawnOut, now: HeldDrawnOut, settled: Map<number, Tried>): void {
  const was = new Map(from.model.bonds.map((b) => [b.id, b]));
  const wedge = (b?: Bond) => (b?.stereo === "up" || b?.stereo === "down" ? `${b.stereo} ${b.narrow}` : "");
  let centres: ReadonlySet<number> | undefined;
  const labelOf = new Map([...settled.keys()].flatMap((id) => now.groups.get(id)!.atoms.map((a): [number, number] => [a, id])));
  for (const b of m.bonds) {
    const id = b.narrow == null ? undefined : labelOf.get(b.narrow);
    if (id == null || !wedge(b) || wedge(b) === wedge(was.get(b.id)) || now.groups.get(id)!.bonds.includes(b.id)) continue;
    if ((centres ??= new Set([from.model, m].flatMap((it) => [...stereoOf(it).centres.keys()]))).has(b.narrow!)) continue;
    const t = settled.get(id)!;
    settled.set(id, { to: t.to, changes: new Map([...t.changes, [b.id, { id: b.id, stereo: "none", narrow: undefined, display: undefined }]]) });
  }
}

/**
 * The labels of a structure, their groups drawn out in it, in as few turns as leave no two bonded to each other in one - nor, of a move
 * (`moved`), two at one double bond or at one centre: how what is said of it goes with the page hangs on both.
 */
function inTurns({ model, groups }: HeldDrawnOut, moved: boolean): Set<number>[] {
  const labelOf = new Map([...groups].flatMap(([id, g]) => g.atoms.map((a): [number, number] => [a, id])));
  const beside = new Map<number, Set<number>>([...groups.keys()].map((id) => [id, new Set()]));
  const apart = (atoms: readonly number[]) => {
    const labels = new Set(atoms.flatMap((a) => labelOf.get(a) ?? []));
    for (const p of labels) for (const q of labels) if (p !== q) beside.get(p)!.add(q);
  };
  const near = moved && groups.size > 1 ? bondsAt(model, new Set(model.atoms.map((a) => a.id))) : undefined;
  const round = (p: number) => near!.get(p)!.flatMap((b) => [b.a, b.b]);
  for (const b of model.bonds) {
    apart([b.a, b.b]);
    if (near && b.order === 2) apart([...round(b.a), ...round(b.b)]);
    if (near && b.narrow != null && (b.stereo === "up" || b.stereo === "down")) apart(round(b.narrow));
  }
  const turns: Set<number>[] = [];
  for (const id of groups.keys()) {
    const turn = turns.find((t) => ![...beside.get(id)!].some((x) => t.has(x)));
    if (turn) turn.add(id);
    else turns.push(new Set([id]));
  }
  return turns;
}

/**
 * The ways a group drawn out in `now` is tried in, each given back what the drawing said of the group's own atoms with it so (`left`, and
 * the drawing read, `it`): as it lies, turned over about its bond out, a centre still wrong stated by other wedges. Ends with the way that
 * says what it is to, or none. A way that says it poorly - at an end of a
 * double bond another bond in line with it, or two to one side of it, where a reader by the places alone may find no side or the other
 * (`clearEnds`); an atom of the group on one beside its label - is taken only where none of the next few says it better.
 */
function* waysTried(now: HeldDrawnOut, g: DrawnOut, was: DrawnOut, lies: ReadonlyMap<number, Placed>, keeps?: (to: ReadonlyMap<number, Placed>) => boolean, beyond?: readonly Beyond[], finer = false): Generator<Tried, Tried | null, { it: Model; left: Difference[]; poor: boolean }> {
  const own = new Set(g.atoms);
  let lesser: Tried | null = null;
  let more = MORE;
  for (const lying of waysAcross(now.model, g, was, lies, own, !!keeps, finer)) {
    // (each way as it is, or else with an atom of it put beside the line of the page it is on)
    const way = !keeps || keeps(lying.to) ? lying : beyond?.map((b) => ({ ...lying, to: putAt(lying.to, own, b) })).find((w) => keeps(w.to));
    if (!way) continue;
    if (lesser && !more--) break;
    let tried: Tried = way;
    let { it, left, poor } = yield tried;
    for (const d of left) {
      if (d.kind !== "centre" || !own.has(d.at) || !those(left, new Set([d.at])).length) continue;
      for (const c of centreStated(it, g, d.at)) {
        const changes = new Map(tried.changes);
        for (const [b, w] of c) changes.set(b, { ...changes.get(b), ...w });
        const said = yield { to: tried.to, changes };
        if (those(said.left, new Set([d.at])).length) continue;
        tried = { to: tried.to, changes };
        ({ it, left, poor } = said);
        break;
      }
    }
    if (left.length) continue;
    if (!poor) return tried;
    lesser ??= tried;
  }
  return lesser;
}

/** How many more ways a group is tried in after one that says what it said poorly. */
const MORE = 24;

/** A group as it may be drawn, and where the atoms beside its label would be then, gone with it from where it lay. */
type Lying = { way: Tried; ends: readonly Point[] };

/**
 * Where a group is tried: as it lies, turned with its first bond out, and turned over about that bond. One not turned whole with one bond
 * out (`turnsWhole`) is fixed by all the atoms beside its label: it is tried turned with each other bond too, and as large as two of them
 * are apart now, lying between them as it lay (what a long group says between two near ones, no turn of it at its own size need say); the
 * same with a part of it turned over about one of its bonds, where two of its ways out ask for two things; and last about the label's
 * place by twelfths of a turn: one of its atoms may fall on an atom beside the label, or lie across a bond. Of a move (`moved`) its size is
 * changed only where nothing else says it.
 */
function* waysAcross(model: Model, g: DrawnOut, was: DrawnOut, lies: ReadonlyMap<number, Placed>, own: ReadonlySet<number>, moved: boolean, finer: boolean): Generator<Tried> {
  const asItLies: Tried = { to: new Map(g.atoms.map((a) => [a, lies.get(a)!])), changes: new Map() };
  yield asItLies;
  const over = across(model, g);
  if (over) yield over;
  if (turnsWhole(g.group)) return;
  const angle = (from: Point, to: Point) => ownMath.atan2(to.y - from.y, to.x - from.x);
  // (where the atoms beside the label were, turned with its first bond as the group is; none of it known where a bond came or went)
  const first = g.beside.length === was.beside.length && g.beside.length ? angle(g.at, g.beside[0].at) - angle(was.at, was.beside[0].at) : null;
  const went = first == null ? [] : was.beside.map((b) => turnedBy({ x: b.at.x - was.at.x, y: b.at.y - was.at.y }, first)).map((p) => ({ x: g.at.x + p.x, y: g.at.y + p.y }));
  const lying: Lying[] = [{ way: asItLies, ends: went }];
  if (over) lying.push({ way: over, ends: went.map((p) => mirrored(p, g.at, g.beside[0].at)) });
  const folded = lying.flatMap((l) => [...foldedAt(model, g, l)]);
  for (const l of lying) {
    yield* turnedWith(l, g, own);
    if (moved) yield* turnedToward(l, g, own);
    else yield* laidBetween(l, g, own);
  }
  for (const l of folded) {
    yield l.way;
    yield* turnedWith(l, g, own);
    if (moved) yield* turnedToward(l, g, own);
    else yield* laidBetween(l, g, own);
  }
  for (const { way } of [...lying, ...folded]) for (const t of TURNS) yield { ...way, to: turnedAbout(way.to, own, g.at, t) };
  if (finer) for (const { way } of [...lying, ...folded]) for (const t of BETWEEN_TURNS) yield { ...way, to: turnedAbout(way.to, own, g.at, t) };
  if (moved) for (const l of [...lying, ...folded]) yield* laidBetween(l, g, own);
}

/** The places `to` has the atoms `ids` in, moved together so that one of them is where `beyond` has it. */
function putAt(to: ReadonlyMap<number, Placed>, ids: ReadonlySet<number>, beyond: Beyond): Map<number, Placed> {
  const [from, { at }] = [to.get(beyond.atom)!, beyond];
  return new Map([...ids].map((id) => [id, { ...to.get(id)!, x: to.get(id)!.x + at.x - from.x, y: to.get(id)!.y + at.y - from.y }]));
}

/** The way from the label to a point, as an angle. */
const wayTo = (g: DrawnOut, to: Point) => ownMath.atan2(to.y - g.at.y, to.x - g.at.x);

/** A group lying so, turned about its label by `radians`. */
const turnedBack = ({ way }: Lying, g: DrawnOut, own: ReadonlySet<number>, radians: number): Tried => ({ ...way, to: turnedAbout(way.to, own, g.at, (radians * 180) / Math.PI) });

/** A group lying so, turned about its label with each of its bonds but the first. */
function* turnedWith(l: Lying, g: DrawnOut, own: ReadonlySet<number>): Generator<Tried> {
  for (let k = 1; k < l.ends.length; k++) yield turnedBack(l, g, own, wayTo(g, g.beside[k].at) - wayTo(g, l.ends[k]));
}

/** A group lying so, turned about its label so that an atom it is left by lies along the bond that leaves by it, for each that is not where the label is. */
function* turnedToward(l: Lying, g: DrawnOut, own: ReadonlySet<number>): Generator<Tried> {
  const ways = waysOf(g).map((a) => l.way.to.get(a)!);
  for (let k = 0; k < ways.length; k++) if (Math.hypot(ways[k].x - g.at.x, ways[k].y - g.at.y) > 1e-6) yield turnedBack(l, g, own, wayTo(g, g.beside[k].at) - wayTo(g, ways[k]));
}

/** A group lying so, put between each two of the atoms beside its label as it lay between them, as large as they are apart now. */
function* laidBetween({ way, ends }: Lying, g: DrawnOut, own: ReadonlySet<number>): Generator<Tried> {
  const apart = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++) {
      const [were, are] = [apart(ends[i], ends[j]), apart(g.beside[i].at, g.beside[j].at)];
      if (are < LARGER * were && were < SMALLER * are) yield { ...way, to: between(way.to, own, [ends[i], ends[j]], [g.beside[i].at, g.beside[j].at]) };
    }
}

/**
 * How many times larger, and how many times smaller, a group is made at most to lie between two atoms beside its label: two that nearly
 * coincided, or do now, would fling its atoms off the page or put them all on one another.
 */
const [LARGER, SMALLER] = [4, 8];

/**
 * A group with a part of it turned over about one of its bonds, for each bond that parts its first way out from another: what lies beyond
 * it says what it said, and goes out to the other side. A single bond first: about a double one its own E or Z would be the other.
 */
function* foldedAt(model: Model, g: DrawnOut, { way, ends }: Lying): Generator<Lying> {
  const within = new Set(g.bonds);
  const bonds = model.bonds.filter((b) => within.has(b.id));
  const near = new Map<number, Bond[]>(g.atoms.map((a) => [a, []]));
  for (const b of bonds) for (const end of [b.a, b.b]) near.get(end)?.push(b);
  const [first, ...rest] = g.beside.map((_, k) => g.atoms[g.group.attach[k] ?? g.group.attach[0] ?? 0]);
  const drawn = drawnWith(model, way.to, way.changes);
  for (const about of [...bonds].sort((p, q) => p.order - q.order)) {
    const side = new Set<number>([first]);
    for (const a of side) for (const b of near.get(a) ?? []) if (b !== about) side.add(b.a === a ? b.b : b.a);
    // (a bond of a ring parts nothing)
    if (rest.every((a) => side.has(a))) continue;
    const [p, q] = [about.a, about.b].map((a) => way.to.get(a)!);
    const to = new Map([...way.to].map(([a, at]): [number, Placed] => [a, side.has(a) || !near.has(a) ? at : { ...at, ...mirrored(at, p, q), ...(at.z != null ? { z: -at.z } : {}) }]));
    const moved = new Set(bonds.filter((b) => b !== about && !side.has(b.a) && !side.has(b.b)).map((b) => b.id));
    const changes = new Map(way.changes);
    for (const c of wedgesExchanged(drawn, moved)) changes.set(c.id, { ...changes.get(c.id), ...c });
    yield { way: { to, changes }, ends: ends.map((e, k) => (k && !side.has(rest[k - 1]) ? mirrored(e, p, q) : e)) };
  }
}

/** The point `at` turned over about the line from `p` to `q`. */
function mirrored(at: Point, p: Point, q: Point): Point {
  const [x, y] = [q.x - p.x, q.y - p.y];
  const along = (2 * ((at.x - p.x) * x + (at.y - p.y) * y)) / (x * x + y * y || 1);
  return { x: 2 * p.x + along * x - at.x, y: 2 * p.y + along * y - at.y };
}

/** The point `p` turned by `radians` about the origin. */
function turnedBy(p: Point, radians: number): Point {
  const [cos, sin] = [ownMath.cos(radians), ownMath.sin(radians)];
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos };
}

/** The places `to` has the atoms `ids` in, moved, turned and made larger or smaller together so that the two points `from` come to be at the two points `on`. */
function between(to: ReadonlyMap<number, Placed>, ids: ReadonlySet<number>, from: readonly [Point, Point], on: readonly [Point, Point]): Map<number, Placed> {
  const [ux, uy, vx, vy] = [from[1].x - from[0].x, from[1].y - from[0].y, on[1].x - on[0].x, on[1].y - on[0].y];
  const d = ux * ux + uy * uy;
  const [re, im] = [(vx * ux + vy * uy) / d, (vy * ux - vx * uy) / d];
  const by = Math.sqrt(re * re + im * im);
  return new Map(
    [...ids].map((id) => {
      const p = to.get(id)!;
      const [x, y] = [p.x - from[0].x, p.y - from[0].y];
      return [id, { ...p, x: on[0].x + x * re - y * im, y: on[0].y + x * im + y * re, ...(p.z != null ? { z: p.z * by } : {}) }];
    }),
  );
}

/** The turns, in degrees, a group not turned whole with one bond out is tried in where it says nothing as it lies. */
const TURNS = [30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180];

/**
 * The turns between those, tried after them for a part turned over alone (`heldTurnedSaying`): that is done once, at a click, and refused it
 * is not made at all; a drag asks at every step, and goes on to the next.
 */
const BETWEEN_TURNS = [15, -15, 45, -45, 75, -75, 105, -105, 135, -135, 165, -165];

/** The places `to` has the atoms `ids` in, turned by `degrees` about `at`. */
function turnedAbout(to: ReadonlyMap<number, Placed>, ids: ReadonlySet<number>, at: Point, degrees: number): Map<number, Placed> {
  return new Map(
    [...ids].map((id) => {
      const p = to.get(id)!;
      const t = turnedBy({ x: p.x - at.x, y: p.y - at.y }, (degrees * Math.PI) / 180);
      return [id, { ...p, x: at.x + t.x, y: at.y + t.y }];
    }),
  );
}

/** `m` with its places to a hundredth, as sure as a file or another program reads them: what is said by less is not said. */
const toHundredths = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: Math.round(a.x * 100) / 100, y: Math.round(a.y * 100) / 100 })) });

/** `m` with its atoms where `to` has them and its wedges as `changes` make them. */
function drawnWith(m: Model, to: ReadonlyMap<number, Placed>, changes: ReadonlyMap<number, WedgeChange>): Model {
  return {
    atoms: m.atoms.map((a) => {
      const p = to.get(a.id);
      return p && p !== a ? { ...a, x: p.x, y: p.y, ...(p.z != null ? { z: p.z } : {}) } : a;
    }),
    bonds: changes.size ? m.bonds.map((b) => (changes.has(b.id) ? withWedgeChange(b, changes.get(b.id)!) : b)) : m.bonds,
  };
}

/** The ways tried to state the centre `at` of a group drawn out in `m`: the wedges it has, exchanged; else one wedge on a single bond of it within the group - one to an end first - and no other at it. */
function centreStated(m: Model, g: DrawnOut, at: number): ReadonlyMap<number, WedgeChange>[] {
  const stating = wedgesStating(m);
  const has = m.bonds.filter((b) => stating.get(b.id)?.at === at);
  const out: ReadonlyMap<number, WedgeChange>[] = [];
  if (has.length) out.push(new Map(wedgesTurned(m, has.map((b) => ({ bond: b, at, stereo: stating.get(b.id)!.stereo }))).map((c) => [c.id, c])));
  const within = new Set(g.bonds);
  const degree = degrees(m.bonds);
  const far = (b: Bond) => degree.get(b.a === at ? b.b : b.a) ?? 0;
  const cleared = has.map((b): [number, WedgeChange] => [b.id, { id: b.id, stereo: "none", narrow: undefined, display: undefined }]);
  const free = m.bonds.filter((b) => within.has(b.id) && (b.a === at || b.b === at) && b.order === 1 && (!stating.has(b.id) || has.includes(b)));
  for (const b of free.sort((p, q) => far(p) - far(q)))
    for (const stereo of ["up", "down"] as const) out.push(new Map([...cleared, [b.id, { id: b.id, stereo, narrow: at, display: undefined }]]));
  return out;
}
