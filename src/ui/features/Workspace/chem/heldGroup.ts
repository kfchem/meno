/**
 * Groups their labels hold as they were drawn (an atom's `abbrev`: *Save as abbreviation...*, a file's contracted group), turned over with
 * the drawing (docs/EDITOR-2D.md, *A group held under its label*). A label shows nothing of where its group's atoms lie, so nothing on the
 * page tells when they are left behind: they are drawn out in place, turned over by what turns over every other atom - its place, its
 * wedges, its depth - and put back under the label. Turned or moved, a held group needs nothing done: it is read as it lies now
 * (lib/chem/abbreviationPlace `heldAsItLies`). And its bonds out, each kept at the atom it leaves by as the label's bonds come and go.
 * Pure: no store.
 */
import { heldAsItLies } from "../../../../lib/chem/abbreviationPlace";
import type { AbbreviationStructure } from "../../../../lib/chem/molecule";
import { compared, type Difference } from "../../../../lib/chem/perception/stereo/compare";
import type { Atom, Bond, Model } from "../store/types";
import { alikeIn } from "./alikeGroups";
import { degrees, wedgesExchanged, wedgesStating, wedgesTurned, withWedgeChange, type WedgeChange } from "./drawing";
import { stereoOf } from "./stereoOf";
import * as ownMath from "../../../../lib/ownMath";

/** A held group drawn out: as it lies, its atoms' ids and its bonds', in the order it holds them, and where its label is. */
type DrawnOut = { group: AbbreviationStructure; atoms: number[]; bonds: number[]; at: Point };

/** A drawing with some held groups drawn out in place, by the id of the atom each label is at - which the atom its first bond out leaves by takes, lying where the label is or not. */
export type HeldDrawnOut = { model: Model; groups: ReadonlyMap<number, DrawnOut> };

type Point = { x: number; y: number };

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
  for (const a of labels) {
    const out = model.bonds.filter((b) => b.a === a.id || b.b === a.id);
    const first = out[0] && atoms.get(out[0].a === a.id ? out[0].b : out[0].a);
    const group = heldAsItLies(a.abbrev!, first && { x: first.x - a.x, y: first.y - a.y });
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
    groups.set(a.id, { group, atoms: at, bonds: own, at: { x: a.x, y: a.y } });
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
 * The group the label at `id` holds, turned over about its bond out: what lay on one side of that bond lies on the other, the same
 * group seen from behind, each centre in it as it was. For a new layout that lays what is past the bond the other way round.
 */
export function heldAcross(model: Model, id: number): AbbreviationStructure | undefined {
  const out = heldDrawnOut(model, new Set([id]));
  const g = out.groups.get(id);
  const over = g && across(out.model, g);
  return over ? heldAgain(g, g.at, over.to, over.changes, g.group.toward) : model.atoms.find((a) => a.id === id)?.abbrev;
}

/**
 * `after` with each bond out of a label that holds a group with several ways out - a residue's N and its C=O, a linker's two ends - still
 * leaving by the atom it left by in `before`: a group is left by its `attach` in the order of the label's bonds, which a bond taken away,
 * drawn anew or left out of a copied part changes. A bond drawn anew takes a way left free: of two, the one that lies its way. The group
 * lies as it lay where its first bond, by which it is turned, is another now. `after` itself where nothing of this changed.
 */
export function heldWaysKept<M extends Model>(before: Model, after: M): M {
  const several = after.atoms.filter((a) => (a.abbrev?.attach.length ?? 0) > 1);
  if (!several.length || before === after) return after;
  const kept = new Map<number, AbbreviationStructure>();
  for (const a of several) {
    const held = a.abbrev!;
    const was = before.atoms.find((x) => x.id === a.id);
    if (!was?.abbrev || was.abbrev.attach.join() !== held.attach.join()) continue;
    const outOf = (m: Model) => m.bonds.flatMap((b) => (b.a === a.id ? [{ id: b.id, to: b.b }] : b.b === a.id ? [{ id: b.id, to: b.a }] : []));
    const [had, has] = [outOf(before), outOf(after)];
    if (had.length === has.length && had.every((b, k) => b.id === has[k].id)) continue;
    // (which way each bond had: by the bond, or - made anew between the same atoms - by the atom it goes to)
    const wayOf = has.map((b) => had.findIndex((h) => h.id === b.id || (h.to === b.to && !has.some((x) => x.id === h.id))));
    const goes = (m: Model, from: Point, to: number): Point | undefined => {
      const at = m.atoms.find((x) => x.id === to);
      return at && { x: at.x - from.x, y: at.y - from.y };
    };
    const lies = heldAsItLies(held, had.length ? goes(before, was, had[0].to) : undefined);
    const free = held.attach.map((_, k) => k).filter((k) => !wayOf.includes(k));
    const ways = has.map((b, k) => {
      if (wayOf[k] >= 0) return wayOf[k];
      const to = goes(after, a, b.to)!;
      const along = (way: number) => lies.atoms[held.attach[way]].x * to.x + lies.atoms[held.attach[way]].y * to.y;
      return free.length ? free.splice(free.reduce((best, way, i) => (along(way) > along(free[best]) + 1e-6 ? i : best), 0), 1)[0] : 0;
    });
    const all = [...ways, ...free];
    const first = wayOf[0] >= 0 ? goes(before, was, had[wayOf[0]].to) : has.length ? goes(after, a, has[0].to) : lies.toward;
    kept.set(a.id, {
      ...lies,
      attach: all.map((k) => held.attach[k] ?? held.attach[0]),
      ...(held.lends ? { lends: all.map((k) => held.lends![k]) } : {}),
      ...(first ? { toward: first } : {}),
    });
  }
  return kept.size ? { ...after, atoms: after.atoms.map((a) => (kept.has(a.id) ? { ...a, abbrev: kept.get(a.id)! } : a)) } : after;
}

/** Whether two drawings of the same atoms say the same configurations. */
export const saySame = (one: Model, other: Model): boolean => compared(stereoOf(one), stereoOf(other)).length === 0;

/** Which of `labels` hold a group whose configuration a new drawing of what is round it could change: one with a wedge of its own, or on a double or a wedged bond. */
function mayTurn(m: Model, labels: readonly Atom[]): Set<number> {
  const wedged = (b: { stereo?: string; display?: string }) => (b.stereo != null && b.stereo !== "none") || b.display != null;
  const out = new Set(labels.flatMap((a) => (a.abbrev!.bonds.some(wedged) ? [a.id] : [])));
  const held = new Set(labels.map((a) => a.id));
  for (const b of m.bonds) for (const id of [b.a, b.b]) if (held.has(id) && (b.order === 2 || wedged(b))) out.add(id);
  return out;
}

/** The structures of `m` with an atom among `ids`. */
function structuresWith(m: Model, ids: ReadonlySet<number>): Model {
  const next = new Map<number, number[]>();
  for (const b of m.bonds) {
    next.set(b.a, [...(next.get(b.a) ?? []), b.b]);
    next.set(b.b, [...(next.get(b.b) ?? []), b.a]);
  }
  const mine = new Set(ids);
  for (const id of mine) for (const q of next.get(id) ?? []) mine.add(q);
  return { atoms: m.atoms.filter((a) => mine.has(a.id)), bonds: m.bonds.filter((b) => mine.has(b.a) && mine.has(b.b)) };
}

/** What an act makes of the double bonds of a structure whose held groups are drawn out: its atoms where the act puts them (`heldSaying`). */
type Doubles = (drawn: Model, groups: ReadonlyMap<number, DrawnOut>) => Model;

/**
 * The groups the labels of `after` held in `before` too, drawn out in it (`now`), and how a drawing of its atoms says another configuration
 * at the atoms `at` than `before` does - of its double bonds, than `doubles` makes of them, where given. Null where no such group states one
 * that could change.
 */
function heldRead(before: Model, after: Model, doubles?: Doubles) {
  const was = new Map(before.atoms.map((a) => [a.id, a]));
  const same = after.atoms.filter((a) => a.abbrev && was.get(a.id)?.abbrev?.atoms.length === a.abbrev.atoms.length);
  if (!same.length) return null;
  const ids = new Set([...mayTurn(after, same), ...mayTurn(before, same.map((a) => was.get(a.id)!))]);
  if (!ids.size) return null;
  const { model: from, groups } = heldDrawnOut(structuresWith(before, ids), ids);
  const now = heldDrawnOut(structuresWith(after, ids), ids);
  const stated = { ...stereoOf(from), ...(doubles ? { doubles: stereoOf(doubles(from, groups)).doubles } : {}) };
  const alike = alikeIn(from);
  const differs = (it: Model, at: ReadonlySet<number>): Difference[] =>
    compared(stated, stereoOf(toHundredths(it)), new Map(), { was: alike, now: alikeIn(it) }, "configuration changed").filter(
      (d) => (d.how === "inverted" || d.how === "opened") && (d.kind === "centre" ? at.has(d.at) : d.at.some((x) => at.has(x))),
    );
  return { now, differs };
}

/**
 * Whether `after` says another configuration than `before`, or no longer the one it said, once the groups its labels hold are drawn out: in
 * such a group, or at an atom beside it - of what it says with the labels as they stand, the caller asks for itself.
 */
export function heldSaysOther(before: Model, after: Model): boolean {
  const read = heldRead(before, after);
  if (!read) return false;
  const others = read.differs(read.now.model, new Set(read.now.model.atoms.map((a) => a.id)));
  if (!others.length) return false;
  const key = (d: Difference) => `${d.kind} ${d.kind === "centre" ? d.at : [...d.at].sort((p, q) => p - q).join()}`;
  const seen = new Set(compared(stereoOf(before), stereoOf(after), new Map(), { was: alikeIn(before), now: alikeIn(after) }, "configuration changed").map(key));
  return others.some((d) => !seen.has(key(d)));
}

/**
 * `after` - `before` drawn anew, all of it or some, or turned over in part - with each group a label holds in both saying the configuration
 * it said: nothing on the page shows where such a group lies, so nothing would tell that it says another. A group is turned over about its
 * bond out - a double one whose other end lies the other way round now; a centre the label is bonded by has its wedges exchanged, or, where
 * the wedge on the bond out that stated it was laid elsewhere, one on a bond within the group. A group none of these gives back is left as
 * it is (`heldSaysOther`). `doubles`: of an act that carries atoms across a double bond as drawn atoms are carried (*Turn over* of a part),
 * the E or Z it makes.
 */
export function heldSaying<M extends Model>(before: Model, after: M, doubles?: Doubles): M {
  const read = heldRead(before, after, doubles);
  if (!read) return after;
  const { now, differs } = read;
  const groups = new Map<number, AbbreviationStructure>();
  const outer = new Map<number, WedgeChange>();
  const lies = new Map<number, Placed>(now.model.atoms.map((a) => [a.id, a]));
  for (const [id, g] of now.groups) {
    const own = new Set(g.atoms);
    if (!differs(now.model, own).length) continue;
    const over = across(now.model, g);
    const ways = [{ to: lies, changes: new Map<number, WedgeChange>() }, ...(over ? [over] : [])];
    // (one bonded out by several of its atoms can lie so that one falls on a neighbour of the label: turned about the label's place besides)
    const several = new Set(g.group.attach).size > 1;
    for (const way of [...ways, ...(several ? TURNS.flatMap((t) => ways.map((w) => ({ ...w, to: turnedAbout(w.to, own, g.at, t) }))) : [])]) {
      const changes = new Map(way.changes);
      let it = drawnWith(now.model, way.to, way.changes);
      for (const d of differs(it, own)) {
        if (d.kind !== "centre") continue;
        const right = centreStated(it, g, d.at).find((c) => !differs(drawnWith(it, new Map(), c), new Set([d.at])).length);
        if (!right) continue;
        it = drawnWith(it, new Map(), right);
        for (const [b, c] of right) changes.set(b, { ...changes.get(b), ...c });
      }
      if (differs(it, own).length) continue;
      groups.set(id, heldAgain(g, g.at, way.to, changes, g.group.toward));
      const within = new Set(g.bonds);
      // (a bond out's wedge, narrow at the label where it is narrow at the group's atom)
      for (const [b, c] of changes) if (!within.has(b)) outer.set(b, c.narrow != null && own.has(c.narrow) ? { ...c, narrow: id } : c);
      break;
    }
  }
  if (!groups.size) return after;
  return {
    ...after,
    atoms: after.atoms.map((a) => (groups.has(a.id) ? { ...a, abbrev: groups.get(a.id)! } : a)),
    bonds: outer.size ? after.bonds.map((b) => (outer.has(b.id) ? withWedgeChange(b, outer.get(b.id)!) : b)) : after.bonds,
  };
}

/** The turns, in degrees, a group bonded out by several of its atoms is tried in where it says nothing as it lies. */
const TURNS = [30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180];

/** The places of `to`, those of the atoms `ids` turned by `degrees` about `at`. */
function turnedAbout(to: ReadonlyMap<number, Placed>, ids: ReadonlySet<number>, at: Point, degrees: number): Map<number, Placed> {
  const [cos, sin] = [ownMath.cos((degrees * Math.PI) / 180), ownMath.sin((degrees * Math.PI) / 180)];
  return new Map([...to].map(([id, p]) => [id, ids.has(id) ? { ...p, x: at.x + (p.x - at.x) * cos - (p.y - at.y) * sin, y: at.y + (p.x - at.x) * sin + (p.y - at.y) * cos } : p]));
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
