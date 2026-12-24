/**
 * Groups their labels hold as they were drawn (an atom's `abbrev`: *Save as abbreviation...*, a file's contracted group), turned over with
 * the drawing (docs/EDITOR-2D.md, *A group held under its label*). A label shows nothing of where its group's atoms lie, so nothing on the
 * page tells when they are left behind: they are drawn out in place, turned over by what turns over every other atom - its place, its
 * wedges, its depth - and put back under the label. Turned or moved, a held group needs nothing done: it is read as it lies now
 * (lib/chem/abbreviationPlace `heldAsItLies`). And its bonds out, each kept at the atom it leaves by as the label's bonds come and go.
 * Pure: no store.
 */
import { heldAsItLies, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { structuresOf } from "../../../../lib/chem/magnified2d";
import type { AbbreviationStructure } from "../../../../lib/chem/molecule";
import { compared, type Difference, type Said } from "../../../../lib/chem/perception/stereo/compare";
import { IN_LINE } from "../../../../lib/chem/perception/stereo/from2d";
import type { Atom, Bond, Model } from "../store/types";
import { alikeIn } from "./alikeGroups";
import { degrees, wedgesExchanged, wedgesStating, wedgesTurned, withWedgeChange, type WedgeChange } from "./drawing";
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
 * configuration than it was drawn with - than `wanted` makes of that, where given.
 */
function heldRead({ was, now: is, ids }: Redrawn, wanted?: Wanted) {
  const from = heldDrawnOut(was, ids);
  const now = heldDrawnOut(is, ids);
  const said = stereoOf(from.model);
  const stated = wanted ? wanted(said, from) : said;
  // (which groups are alike asked of the drawing before for both: it is what the new one is to say, and asking costs as much as the key)
  const alike = alikeIn(from.model);
  // (as it is drawn and to a hundredth: atoms that nearly coincide can say one hand in the one and the other in the other)
  const differs = (it: Model): Difference[] =>
    [toHundredths(it), it].flatMap((m) =>
      compared(stated, stereoOf(m), new Map(), { was: alike, now: alike }, "configuration changed").filter((d) => d.how === "inverted" || d.how === "opened"),
    );
  const clear = clearEnds(from.model, stated.doubles.keys());
  /** The atoms on a double bond it is to say E or Z of that are clear no more (`clearEnds`). */
  const unclear = (it: Model): number[] => {
    const still = clearEnds(it, stated.doubles.keys());
    return [...clear].filter((p) => !still.has(p));
  };
  return { from, now, differs, unclear };
}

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
  for (const part of redrawn(before, after)) if (!whole || part.was.atoms.some((a) => !whole.has(a.id))) heldPut(part, groups, outer, wanted);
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
 * group beside the label moved across the label's bond. `after` itself where every group says what it is to. Where `before` was come to by
 * moves too, they and this one are read as one, from `began`, the drawing before the first of them: on the way an end of a double bond may go
 * straight on, and says nothing there; brought back, everything lies and says as it did. Null where a group could say what it is to only
 * made far larger or smaller (`LARGER`): that move is not to be made.
 */
export function heldMoved<M extends Model>(before: Model, after: M, began: Model = before): M | null {
  if (before.atoms === after.atoms || !after.atoms.some((a) => a.abbrev && !turnsWhole(a.abbrev))) return after;
  const now = began === before ? after : heldAsIn(began, after);
  const groups = new Map<number, AbbreviationStructure>();
  const outer = new Map<number, WedgeChange>();
  for (const part of redrawn(began, now)) {
    const sight = sightOf(part);
    if (!sight.asDrawn() && !heldPut(part, groups, outer, sight.wanted)) return null;
  }
  return withGroupsPut(now, groups, outer);
}

/** `m` with the groups its labels hold, and the wedges of its bonds, as `began` has them: what moves alone have made of it since is its atoms' places. */
function heldAsIn<M extends Model>(began: Model, m: M): M {
  const atoms = new Map(began.atoms.map((a) => [a.id, a]));
  const bonds = new Map(began.bonds.map((b) => [b.id, b]));
  return {
    ...m,
    atoms: m.atoms.map((a) => {
      const held = atoms.get(a.id)?.abbrev;
      return held && held !== a.abbrev ? { ...a, abbrev: held } : a;
    }),
    bonds: m.bonds.map((b) => {
      const was = bonds.get(b.id);
      return was && (was.stereo !== b.stereo || was.narrow !== b.narrow || was.display !== b.display) ? withWedgeChange(b, { id: b.id, stereo: was.stereo, narrow: was.narrow, display: was.display }) : b;
    }),
  };
}

/** How far the way from `p` to `w` turns off the way from `u` to `p`, in radians: 0 where it goes straight on. */
function turnAt(p: Point, u: Point, w: Point): number {
  const [ux, uy, wx, wy] = [p.x - u.x, p.y - u.y, w.x - p.x, w.y - p.y];
  return ownMath.atan2(ux * wy - uy * wx, ux * wx + uy * wy);
}

/** On which side of the line from `p` on to `u` the point `w` is: +1, -1, or 0 where it goes straight on from it (perception/stereo/from2d `IN_LINE`). */
function sideOf(p: Point, u: Point, w: Point): 1 | -1 | 0 {
  const turn = turnAt(p, u, w);
  return Math.abs(turn) < IN_LINE ? 0 : turn > 0 ? 1 : -1;
}

/** What the page shows of a move of the structure `part`, some of its atoms held under labels. */
function sightOf(part: Redrawn) {
  const from = heldDrawnOut(part.was, part.ids);
  const now = heldDrawnOut(part.now, part.ids);
  const labelOf = new Map([...from.groups].flatMap(([id, g]) => g.atoms.map((a): [number, number] => [a, id])));
  const [wasDrawn, isDrawn, wasPage, isPage] = [from.model, now.model, part.was, part.now].map((m) => new Map(m.atoms.map((a) => [a.id, a])));
  const near = new Map<number, number[]>(from.model.atoms.map((a) => [a.id, []]));
  for (const b of from.model.bonds) {
    near.get(b.a)!.push(b.b);
    near.get(b.b)!.push(b.a);
  }
  // (an atom of a group with another of the group bonded to it, but a hydrogen: nothing on the page shows how the bonds lie round it)
  const hidden = (p: number) => labelOf.has(p) && near.get(p)!.some((q) => labelOf.get(q) === labelOf.get(p) && wasDrawn.get(q)!.el !== "H");
  // (whether `w` is on the side of the line from `p` to `u` it was on, each label where it is shown: +1, or -1 where it crossed it; 0 where it goes straight on)
  const crossed = (p: number, u: number, w: number): number => {
    if (hidden(p)) return 1;
    const side = (page: ReadonlyMap<number, Atom>) => {
      const [at, to, other] = [p, u, w].map((x) => page.get(labelOf.get(x) ?? x)!);
      return sideOf(at, to, other);
    };
    return side(wasPage) * side(isPage);
  };
  // (an atom of a group its label does not stand at: a bond to it does not go where the page shows it going)
  const elsewhere = (p: number) => {
    const [at, label] = [wasDrawn.get(p)!, wasPage.get(labelOf.get(p) ?? p)!];
    return Math.hypot(at.x - label.x, at.y - label.y) > 1e-6;
  };
  /** Whether round each atom of a group, and each beside one, the drawing now has its bonds on the sides the page shows. */
  const asDrawn = () =>
    [...near].every(([p, all]) => {
      if (!labelOf.has(p) && !all.some((q) => labelOf.has(q))) return true;
      return all.every((u, i) =>
        all.slice(i + 1).every((w) => {
          const [was, is] = [wasDrawn, isDrawn].map((at) => sideOf(at.get(p)!, at.get(u)!, at.get(w)!));
          const shown = crossed(p, u, w);
          if (!hidden(p) && [p, u, w].some(elsewhere)) return was === is && shown === 1;
          return !was || was * shown === is || !shown;
        }),
      );
    });
  const wanted: Wanted = (said) => {
    const shown = compared(stereoOf(part.was), stereoOf(part.now), new Map(), undefined, "configuration changed");
    const how = (kind: "centre" | "axis", at: string) => shown.find((d) => d.kind === kind && String(d.at) === at)?.how;
    const centres = [...said.centres].flatMap(([c, t]): [number, typeof t][] => {
      const is = hidden(c) ? undefined : how("centre", String(c));
      return is === "opened" ? [] : [[c, is === "inverted" ? { ...t, volume: t.volume === 1 ? -1 : 1 } : t]];
    });
    const doubles = [...said.doubles].flatMap(([key, d]): [string, typeof d][] => {
      const [p, q] = key.split(",").map(Number);
      // (the bond itself goes elsewhere than the page shows: which side of it a thing is on, the page does not)
      if (elsewhere(p) || elsewhere(q)) return [[key, d]];
      const turned = crossed(p, q, d.refs[0]) * crossed(q, p, d.refs[1]);
      return turned ? [[key, turned < 0 ? { ...d, cis: !d.cis } : d]] : [];
    });
    const axes = [...said.axes].flatMap(([key, sense]): [string, 1 | -1][] => {
      const is = key.split(",").some((p) => hidden(Number(p))) ? undefined : how("axis", key);
      return is === "opened" ? [] : [[key, is === "inverted" ? (sense === 1 ? -1 : 1) : sense]];
    });
    return { ...said, centres: new Map(centres), doubles: new Map(doubles), axes: new Map(axes) };
  };
  return { asDrawn, wanted };
}

/** A group drawn out as it is tried: its atoms where `to` has them, its wedges and its bonds' out as `changes` make them. */
type Tried = { to: ReadonlyMap<number, Placed>; changes: ReadonlyMap<number, WedgeChange> };

/**
 * One structure's groups as `heldSaying` puts them, into `groups` by their label's id, and the wedges of their bonds out into `outer`: those
 * that say another configuration as they lie. All are tried at once and the drawing read once for them all, so that sixty in one structure
 * take as many readings as one does - but of two labels bonded to each other the second only when the first is settled, the double bond
 * between them being put right by either. False where one is left saying another that a way left out for its size (`LARGER`) might have put
 * right.
 */
function heldPut(part: Redrawn, groups: Map<number, AbbreviationStructure>, outer: Map<number, WedgeChange>, wanted?: Wanted): boolean {
  const { from, now, differs, unclear } = heldRead(part, wanted);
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
    const trying = new Map([...turn].map((id) => [id, waysTried(now, now.groups.get(id)!, from.groups.get(id)!, lies)] as const));
    const at = new Map<number, Tried>();
    const told = (id: number, step: IteratorResult<Tried, Tried | "left out" | null>) => {
      if (!step.done) return void at.set(id, step.value);
      trying.delete(id);
      at.delete(id);
      if (step.value === "left out") without.add(id);
      else if (step.value) settled.set(id, step.value);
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
    if (to === lies && !changes.size) continue;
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
 * says what it said, or none - "left out" where one was not tried for its size (`LARGER`). A way that says it poorly - at an end of a
 * double bond another bond in line with it, or two to one side of it, where a reader by the places alone may find no side or the other
 * (`clearEnds`); an atom of the group on one beside its label - is taken only where none of the next few says it better.
 */
function* waysTried(now: HeldDrawnOut, g: DrawnOut, was: DrawnOut, lies: ReadonlyMap<number, Placed>): Generator<Tried, Tried | "left out" | null, { it: Model; left: Difference[]; poor: boolean }> {
  const own = new Set(g.atoms);
  let lesser: Tried | null = null;
  let more = MORE;
  let leftOut = false;
  for (const way of waysAcross(now.model, g, was, lies, own, () => (leftOut = true))) {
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
  return lesser ?? (leftOut ? "left out" : null);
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
 * place by twelfths of a turn: one of its atoms may fall on an atom beside the label, or lie across a bond. `leftOut` told of each way not
 * tried for the size it would have (`LARGER`).
 */
function* waysAcross(model: Model, g: DrawnOut, was: DrawnOut, lies: ReadonlyMap<number, Placed>, own: ReadonlySet<number>, leftOut: () => void): Generator<Tried> {
  const asItLies: Tried = { to: lies, changes: new Map() };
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
  for (const l of lying) yield* placed(l, g, own, leftOut);
  const folded = lying.flatMap((l) => [...foldedAt(model, g, l)]);
  for (const l of folded) {
    yield l.way;
    yield* placed(l, g, own, leftOut);
  }
  for (const { way } of [...lying, ...folded]) for (const t of TURNS) yield { ...way, to: turnedAbout(way.to, own, g.at, t) };
}

/** A group lying so, turned about its label with each of its other bonds, and between each two of the atoms beside its label. */
function* placed({ way, ends }: Lying, g: DrawnOut, own: ReadonlySet<number>, leftOut: () => void): Generator<Tried> {
  const angle = (to: Point) => ownMath.atan2(to.y - g.at.y, to.x - g.at.x);
  for (let k = 1; k < ends.length; k++) yield { ...way, to: turnedAbout(way.to, own, g.at, ((angle(g.beside[k].at) - angle(ends[k])) * 180) / Math.PI) };
  const apart = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++) {
      const [were, are] = [apart(ends[i], ends[j]), apart(g.beside[i].at, g.beside[j].at)];
      if (are < LARGER * were && were < SMALLER * are) yield { ...way, to: between(way.to, own, [ends[i], ends[j]], [g.beside[i].at, g.beside[j].at]) };
      else leftOut();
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
