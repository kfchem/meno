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
import { endReadAt, inSomeRing, openInLine } from "../../../../lib/chem/openAtLabel";
import type { AbbreviationStructure } from "../../../../lib/chem/molecule";
import { compared, lowestOthers, type Difference, type Said, type SaidCentre } from "../../../../lib/chem/perception/stereo/compare";
import { IN_LINE } from "../../../../lib/chem/perception/stereo/from2d";
import type { Atom, Bond, Model } from "../store/types";
import { alikeIn } from "./alikeGroups";
import { degrees, drawingOf, wedgesExchanged, wedgesStating, wedgesTurned, withWedgeChange, type WedgeChange } from "./drawing";
import { stereoOf } from "./stereoOf";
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
 * line (lib/chem/openAtLabel `openInLine`): read with the other groups its labels hold drawn out too, a label not standing where the bond
 * to its group goes.
 */
export function openWhereInLine<M extends Model>(m: M, own: ReadonlySet<number>): M {
  const { model } = heldDrawnOut(m, new Set(m.atoms.flatMap((a) => (a.abbrev ? [a.id] : []))));
  const marked = openInLine(model, own);
  if (marked === model) return m;
  const open = new Set(marked.bonds.flatMap((b, k) => (b === model.bonds[k] ? [] : [b.id])));
  return { ...m, bonds: m.bonds.map((b) => (open.has(b.id) ? { ...b, stereo: "either" as const } : b)) };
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
  const said = (m: Model) => stereoOf(heldDrawnOut(among(m, own), own).model);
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

/** What an act makes of the double bonds of a structure whose held groups are drawn out: its atoms where the act puts them (`heldSaying`). */
type Doubles = (drawn: Model, groups: ReadonlyMap<number, DrawnOut>) => Model;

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
  const unclear = (it: Model): number[] => {
    const still = clearEnds(it, stated.doubles.keys());
    return clear.filter((p) => !still.has(p));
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
    const others = bonds.get(e)!.flatMap((b) => (b.a === f || b.b === f ? [] : [at.get(b.a === e ? b.b : b.a)!]));
    const turns = others.map((w) => turnAt(at.get(e)!, at.get(f)!, w));
    return !turns.some((t) => Math.min(Math.abs(t), Math.PI - Math.abs(t)) < IN_LINE) && (turns.length < 2 || turns.some((t) => t > 0 !== turns[0] > 0));
  };
  return new Set(ends.flatMap(([p, q]) => [...(isClear(p, q) ? [p] : []), ...(isClear(q, p) ? [q] : [])]));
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
  const key = (d: Difference) => `${d.kind} ${d.kind === "centre" ? d.at : [...d.at].sort((p, q) => p - q).join()}`;
  return redrawn(before, after).some((part) => {
    const { now, differs } = heldRead(part);
    const others = differs(now.model);
    if (!others.length) return false;
    const seen = new Set(compared(stereoOf(part.was), stereoOf(part.now), new Map(), { was: alikeIn(part.was), now: alikeIn(part.now) }, "configuration changed").flatMap((d) => (atSuch(d) ? [] : [key(d)])));
    return others.some((d) => !seen.has(key(d)));
  });
}

/** Whether `after` says a configuration at an atom of a group held under a label that `before` said none of, the groups drawn out in both. */
export function heldSaysMore(before: Model, after: Model): boolean {
  return redrawn(before, after).some((part) => {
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
 * it is (`heldSaysOther`). Of an act that turns atoms over: `doubles`, the E or Z it makes, carrying atoms across a double bond as drawn
 * atoms are carried; `whole`, the atoms it turned over, their groups with them - a structure all of whose atoms these are says what it said.
 */
export function heldSaying<M extends Model>(before: Model, after: M, doubles?: Doubles, whole?: ReadonlySet<number>): M {
  const groups = new Map<number, AbbreviationStructure>();
  const outer = new Map<number, WedgeChange>();
  const wanted: Wanted | undefined = doubles && ((said, from) => ({ ...said, doubles: stereoOf(doubles(from.model, from.groups)).doubles }));
  for (const part of redrawn(before, after)) if (!whole || part.was.atoms.some((a) => !whole.has(a.id))) heldPut(part, groups, outer, wanted && { wanted });
  return withGroupsPut(after, groups, outer);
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
  if (before.atoms === after.atoms || !after.atoms.some((a) => a.abbrev && !turnsWhole(a.abbrev))) return after;
  const groups = new Map<number, AbbreviationStructure>();
  const outer = new Map<number, WedgeChange>();
  for (const part of redrawn(before, after)) {
    const sight = sightOf(part);
    if (!sight.unchanged() && !heldPut(part, groups, outer, sight)) return null;
  }
  return withGroupsPut(after, groups, outer);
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

/** What a move is to leave a structure's groups saying (`sightOf`). */
type Sight = {
  /** Whether nothing has changed sides by the move, on the page or drawn out, and what the groups say they say clearly: they stay as they lie. */
  unchanged: () => boolean;
  wanted: Wanted;
  /** Whether what a drawing says there is to be left unsaid: neither the page tells it nor did the group. */
  silent: (d: Difference) => boolean;
  /** Whether, each atom at `place`, the group of the label `id` leaves what the page no longer tells so that the page and the group tell it again once it does. */
  keeps: (id: number, place: (p: number) => Point) => boolean;
  /** Whether the page itself, its labels read as atoms, has an end of a double bond another bond in line with it, or two to one side of it. */
  unclear: (end: number) => boolean;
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

/** An end of a double bond: on which side of the bond its other bonds are, before a move and after it, told for the first of them; and whether they lay along the double bond, where their places tell it by chance. */
type End = { was: 1 | -1 | 0; now: 1 | -1 | 0; along: boolean };

/**
 * What the page shows of a move of the structure `part`, some of its atoms held under labels. E or Z hangs on the side each end of a double
 * bond has its other bonds on. An end drawn beside a label tells its side on the page, its bond going to the label. So does the atom the
 * label stands at (`standing`) by the label's other bonds; and where it has none, the group tells it, and a move leaves it. A move that
 * changes sides on the page changes E to Z, as with atoms drawn. A double bond into another atom of the group than the label stands at goes
 * elsewhere than the page shows: it says what it said. Where the page has an end in line with its bond, or both its other bonds to one side
 * of it (lib/chem/openAtLabel `endReadAt`), nothing is said, and the group keeps the side of its own end - so that the page and the group
 * say it again by themselves once the end is told. A centre or an axis beside a label, or where it stands, goes by the page alone in the
 * same way (`followed`): the page has all its bonds.
 */
function sightOf(part: Redrawn): Sight {
  const from = heldDrawnOut(part.was, part.ids);
  const now = heldDrawnOut(part.now, part.ids);
  const labelOf = new Map([...from.groups].flatMap(([id, g]) => g.atoms.map((a): [number, number] => [a, id])));
  const [wasDrawn, isDrawn, wasPage, isPage] = [from.model, now.model, part.was, part.now].map((m) => new Map(m.atoms.map((a) => [a.id, a])));
  const near = new Map<number, number[]>(from.model.atoms.map((a) => [a.id, []]));
  for (const b of from.model.bonds) {
    near.get(b.a)!.push(b.b);
    near.get(b.b)!.push(b.a);
  }
  const drawnAt = (m: ReadonlyMap<number, Atom>) => (p: number) => m.get(p)!;
  /** Each atom where the page shows it: one of a group at its label. */
  const shownAt = (m: ReadonlyMap<number, Atom>) => (p: number) => m.get(labelOf.get(p) ?? p)!;
  // (the atom each label stands at; one of a group left by one atom only is that atom)
  const stands = new Map([...from.groups].map(([id, g]) => [id, standing(waysOf(g), drawnAt(wasDrawn), g.at)] as const));
  const elsewhere = (p: number) => labelOf.has(p) && stands.get(labelOf.get(p)!) !== p;
  const together = (p: number, q: number) => labelOf.has(p) && labelOf.get(p) === labelOf.get(q);
  // (an atom of a group with another of the group bonded to it, but a hydrogen: nothing on the page shows how the bonds lie round it)
  const hidden = (p: number) => near.get(p)!.some((q) => together(p, q) && wasDrawn.get(q)!.el !== "H");
  /** The one of the bonds from `e` to `others` that the side of the one to `f` is read by there (lib/chem/openAtLabel `endReadAt`), and its side. */
  const readAt = (place: (p: number) => Point, e: number, f: number, others: readonly number[]): { w: number; side: 1 | -1 } | null => {
    const w = endReadAt(place, e, f, others, () => inSomeRing(from.model.bonds, e, others));
    return w == null ? null : { w, side: turnAt(place(e), place(f), place(w)) > 0 ? 1 : -1 };
  };
  // (a run of cumulated double bonds' ends are not bonded to each other: its refs are the bonds they are told by)
  const othersOf = (e: number, f: number, ref?: number) => (near.get(e)!.includes(f) ? near.get(e)!.filter((w) => w !== f) : ref != null ? [ref] : []);
  const endAt = (e: number, f: number, ref?: number): End => {
    const others = othersOf(e, f, ref);
    const [within, beside] = together(e, f) ? [others, []] : [others.filter((w) => together(e, w)), others.filter((w) => !together(e, w))];
    const signed = (r: { w: number; side: 1 | -1 | 0 } | null): 1 | -1 | 0 => (!r ? 0 : r.w === others[0] ? r.side : ((-r.side) as 1 | -1));
    const kept = readAt(drawnAt(wasDrawn), e, f, within);
    const [was, is] = [wasPage, isPage].map((m) => signed(readAt(shownAt(m), e, f, beside)));
    const before = was || signed(kept);
    const along = !before && others.some((w) => Math.abs(turnAt(wasDrawn.get(e)!, wasDrawn.get(f)!, wasDrawn.get(w)!)) > Math.PI - TOLD);
    return { was: before, now: is || (within.length ? before : 0), along };
  };
  const said = stereoOf(from.model);
  // (what a double bond says told for the first of the other bonds of each end: +1 to one side of it, -1 to either)
  const toldFor = (p: number, q: number, d: { refs: readonly [number, number]; cis: boolean }) => {
    const [r, s] = [[p, q, d.refs[0]], [q, p, d.refs[1]]].map(([e, f, w]) => othersOf(e, f, w)[0] === w);
    return (d.cis ? 1 : -1) * (r === s ? 1 : -1);
  };
  /** The sides to be kept where the page has nothing to say: at an atom of a group, by its bond; and the ends the page has in line. */
  const sides: { at: number; to: number; side: number; others: readonly number[] }[] = [];
  const inLine: { at: number; to: number; others: readonly number[] }[] = [];
  let lost = false;
  const doubles = new Map(said.doubles);
  const doublesNow = new Map<string, readonly [number, number]>();
  for (const b of from.model.bonds) if (b.order === 2) doublesNow.set(b.a < b.b ? `${b.a},${b.b}` : `${b.b},${b.a}`, b.a < b.b ? [b.a, b.b] : [b.b, b.a]);
  for (const key of said.doubles.keys()) doublesNow.set(key, key.split(",").map(Number) as [number, number]);
  for (const [key, [p, q]] of doublesNow) {
    const read = said.doubles.get(key);
    if (elsewhere(p) || elsewhere(q)) continue;
    const others = [othersOf(p, q, read?.refs[0]), othersOf(q, p, read?.refs[1])] as const;
    if (others.some((ws) => !ws.length) || ![p, q, ...others.flat()].some((x) => labelOf.has(x))) continue;
    const [a, c] = [endAt(p, q, read?.refs[0]), endAt(q, p, read?.refs[1])];
    const d = a.along || c.along ? undefined : read;
    const told = -a.was * c.was;
    // (one that says nothing for another reason - a small ring's, a wavy bond's - is none of this)
    if (!d && (told || !tellsSides(from.model, p, q))) continue;
    // (a group's end drawn so that the page and it do not tell what is said)
    const turn = d && told ? toldFor(p, q, d) * told : 1;
    const is = -a.now * c.now * turn;
    if (d && !told) continue;
    if (is) {
      doubles.set(key, { refs: [others[0][0], others[1][0]], cis: is > 0 });
      continue;
    }
    doubles.delete(key);
    const own = ([[a, p, q], [c, q, p]] as const).filter(([end, e]) => end.now && labelOf.has(e));
    if (own.length) own.forEach(([end, e, f], k) => sides.push({ at: e, to: f, side: end.now * (k ? 1 : turn), others: e === p ? others[0] : others[1] }));
    else if (turn < 0) lost = true;
    for (const [end, e, f] of [[a, p, q], [c, q, p]] as const) if (!end.now) inLine.push({ at: e, to: f, others: e === p ? others[0] : others[1] });
  }
  const pageSaid = lazily(() => [stereoOf(part.was), stereoOf(part.now)] as const);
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
        const [drawn, shown] = [from.model, part.was].map((m) => {
          const ids = m.atoms.map((a) => a.id);
          return lowestOthers(drawingOf(m).bonds, ids, key.split(",").map((p) => ids.indexOf(Number(p))) as [number, number]).map((k) => (k == null ? k : ids[k]));
        });
        return [key, drawn.filter((p, k) => p != null && (labelOf.get(p) ?? p) !== shown[k]).length % 2 ? ((-sense) as 1 | -1) : sense];
      }),
    );
  /**
   * What the centres, or the axes, are to say: the other where the page shows one turned to the other; where the page tells none any more,
   * none; and where neither the page nor the group told one, what the page tells now, or none still - so that the page alone says it,
   * whatever is done between. One inside a group, or that the page tells none of and the group does, says what it said.
   */
  const followed = <K, T>(says: ReadonlyMap<K, T>, [was, is]: readonly ReadonlyMap<K, T>[], isHidden: (at: K) => boolean, same: (p: T, q: T) => boolean, other: (t: T) => T) => {
    const say = new Map<K, T>();
    for (const at of new Set([...says.keys(), ...was.keys(), ...is.keys()])) {
      const [t, before, after] = [says.get(at), was.get(at), is.get(at)];
      if (isHidden(at) || (t && !before)) {
        if (t) say.set(at, t);
      } else if (!after) {
        // (told the other way round by the page and by the group: it would come back as the other)
        if (t && !same(t, before!)) lost = true;
      } else if (t && before) say.set(at, same(before, after) ? t : other(t));
      else if (!before) say.set(at, after);
    }
    return say;
  };
  const hiddenAxis = (key: string) => key.split(",").some((p) => hidden(Number(p)));
  let stated: Said | undefined;
  const wanted: Wanted = (says) => {
    const pages = pageSaid();
    const alone = (c: SaidCentre): Said => ({ ...says, centres: new Map([[0, c]]), doubles: new Map(), axes: new Map() });
    const centres = followed(says.centres, pages.map(centresOf), hidden, (p, q) => !compared(alone(p), alone(q)).length, (t): SaidCentre => ({ ...t, volume: t.volume === 1 ? -1 : 1 }));
    const axes = followed(says.axes, pages.map(axesOf), hiddenAxis, (p, q) => p === q, (sense) => (sense === 1 ? -1 : 1));
    return (stated = { ...says, centres, doubles, axes });
  };
  const silent = (d: Difference): boolean => {
    if (d.kind === "centre") return !hidden(d.at) && !stated?.centres.has(d.at);
    const key = [...d.at].sort((p, q) => p - q).join();
    return d.kind === "axis" && !hiddenAxis(key) && !stated?.axes.has(key);
  };
  const keeps = (id: number, place: (p: number) => Point): boolean => {
    if (lost) return false;
    const g = now.groups.get(id)!;
    const mine = new Set(g.atoms);
    if (standing(waysOf(g), place, g.at) !== stands.get(id)) return false;
    for (const s of sides) {
      if (!mine.has(s.at)) continue;
      const r = readAt(place, s.at, s.to, s.others.filter((w) => together(s.at, w)));
      if (!r || (r.w === s.others[0] ? r.side : -r.side) !== s.side) return false;
    }
    for (const { at: e, to: f, others } of inLine) {
      if (![f, ...others].some((w) => mine.has(w))) continue;
      for (const w of others) {
        const [page, drawn] = [shownAt(isPage), place].map((where) => turnAt(where(e), where(f), where(w)));
        const near = (t: number) => (Math.abs(t) < IN_LINE ? "on" : Math.abs(t) > Math.PI - IN_LINE ? "back" : "off");
        if (near(drawn) !== near(page) || (near(page) !== "back" && Math.abs(page) > TOLD && page * drawn < 0)) return false;
      }
      if (readAt(place, e, f, others)) return false;
    }
    return true;
  };
  const unchanged = () => {
    if ([...now.groups.values()].some((g) => onBeside(isDrawn, g))) return false;
    const clear = clearEnds(now.model, doubles.keys());
    if (endsOf(doubles.keys()).some((e) => !clear.has(e) && !unclear(e))) return false;
    const ends = new Set([...doublesNow.values()].flat());
    const wedges = new Map<number, number>();
    for (const b of from.model.bonds) if ((b.stereo === "up" || b.stereo === "down") && b.narrow != null) wedges.set(b.narrow, (wedges.get(b.narrow) ?? 0) + 1);
    return [...near].every(([p, all]) => {
      if (!labelOf.has(p) && !all.some((q) => labelOf.has(q))) return true;
      // (which of two bonds to one side an end is read by hangs on how far off the line each is: perception/stereo/from2d `groupRead`)
      if (ends.has(p) && unclear(p)) return false;
      // (a centre of four bonds, or of two wedges, is read by how far apart they are as well: perception/stereo/from2d)
      const byAngles = wedges.has(p) && (all.length > 3 || wedges.get(p)! > 1);
      return all.every((u, i) =>
        all.slice(i + 1).every((w) => {
          if (byAngles && [[wasDrawn, isDrawn].map(drawnAt), [wasPage, isPage].map(shownAt)].some(([one, other]) => Math.abs(turnAt(one(p), one(u), one(w)) - turnAt(other(p), other(u), other(w))) > 1e-9)) return false;
          // (of two bonds on top of each other a centre is told no more: perception/stereo/from2d)
          const [was, is] = [wasDrawn, isDrawn].map((m) => sideOf(m.get(p)!, m.get(u)!, m.get(w)!));
          if (was !== is || (!was && ends.has(p))) return false;
          if (together(p, u) || together(p, w) || together(u, w)) return true;
          const [before, after] = [wasPage, isPage].map((m) => sideOf(shownAt(m)(p), shownAt(m)(u), shownAt(m)(w)));
          return before === after && (!!before || !ends.has(p));
        }),
      );
    });
  };
  const unclear = (e: number): boolean => {
    if (labelOf.has(e)) return false;
    const partner = near.get(e)!.find((f) => doublesNow.has(e < f ? `${e},${f}` : `${f},${e}`));
    if (partner == null) return false;
    const turns = near.get(e)!.filter((w) => w !== partner).map((w) => sideOf(shownAt(isPage)(e), shownAt(isPage)(partner), shownAt(isPage)(w)));
    return turns.some((t) => !t) || (turns.length > 1 && turns.every((t) => t === turns[0]));
  };
  return { unchanged, wanted, silent, keeps, unclear };
}

/** Whether the double bond of `m` between `p` and `q` can say E or Z: not in a ring of up to seven, no wavy bond at it, one double bond at each end (perception/stereo/from2d). */
function tellsSides(m: Model, p: number, q: number): boolean {
  const near = bondsAt(m, new Set(m.atoms.map((a) => a.id)));
  for (const e of [p, q]) for (const b of near.get(e)!) if (b.stereo === "wavy" || b.stereo === "either" || (b.order > 1 && !((b.a === p && b.b === q) || (b.a === q && b.b === p)))) return false;
  let reached = new Set([p]);
  const seen = new Set([p]);
  for (let far = 1; far < 7; far++) {
    const next = new Set<number>();
    for (const x of reached)
      for (const b of near.get(x)!) {
        const y = b.a === x ? b.b : b.a;
        if ((x === p && y === q) || seen.has(y)) continue;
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
  for (const turn of inTurns(now)) {
    const rest = settled.size ? new Map<number, Placed>(drawn([...settled]).atoms.map((a) => [a.id, a])) : lies;
    const keeps = (id: number) => sight?.keeps && ((to: ReadonlyMap<number, Placed>) => sight.keeps!(id, (p) => to.get(p) ?? rest.get(p)!));
    const trying = new Map([...turn].map((id) => [id, waysTried(now, now.groups.get(id)!, from.groups.get(id)!, lies, keeps(id))] as const));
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
      const left = differs(it);
      const unread = unclear(it);
      for (const [id, ways] of [...trying])
        told(id, ways.next({ it, left: left.length ? those(left, about.get(id)!) : left, poor: unread.some((p) => about.get(id)!.has(p)) || onBeside(at.get(id)!.to, now.groups.get(id)!) }));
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
  // (one of two labels bonded to each other may be put right by the other)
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

/** The labels of a structure, their groups drawn out in it, in as few turns as leave no two bonded to each other in one. */
function inTurns({ model, groups }: HeldDrawnOut): Set<number>[] {
  const labelOf = new Map([...groups].flatMap(([id, g]) => g.atoms.map((a): [number, number] => [a, id])));
  const beside = new Map<number, Set<number>>([...groups.keys()].map((id) => [id, new Set()]));
  for (const b of model.bonds) {
    const [p, q] = [labelOf.get(b.a), labelOf.get(b.b)];
    if (p == null || q == null || p === q) continue;
    beside.get(p)!.add(q);
    beside.get(q)!.add(p);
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
function* waysTried(now: HeldDrawnOut, g: DrawnOut, was: DrawnOut, lies: ReadonlyMap<number, Placed>, keeps?: (to: ReadonlyMap<number, Placed>) => boolean): Generator<Tried, Tried | null, { it: Model; left: Difference[]; poor: boolean }> {
  const own = new Set(g.atoms);
  let lesser: Tried | null = null;
  let more = MORE;
  for (const way of waysAcross(now.model, g, was, lies, own, !!keeps)) {
    if (keeps && !keeps(way.to)) continue;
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
function* waysAcross(model: Model, g: DrawnOut, was: DrawnOut, lies: ReadonlyMap<number, Placed>, own: ReadonlySet<number>, moved: boolean): Generator<Tried> {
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
  if (moved) for (const l of [...lying, ...folded]) yield* laidBetween(l, g, own);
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
