/**
 * Groups their labels hold as they were drawn (an atom's `abbrev`: *Save as abbreviation...*, a file's contracted group), turned over with
 * the drawing (docs/EDITOR-2D.md, *A group held under its label*). A label shows nothing of where its group's atoms lie, so nothing on the
 * page tells when they are left behind: they are drawn out in place, turned over by what turns over every other atom - its place, its
 * wedges, its depth - and put back under the label. Turned or moved, a held group needs nothing done: it is read as it lies now
 * (lib/chem/abbreviationPlace `heldAsItLies`). And its bonds out, each kept at the atom it leaves by as the label's bonds come and go.
 * Pure: no store.
 */
import { heldAsItLies } from "../../../../lib/chem/abbreviationPlace";
import { structuresOf } from "../../../../lib/chem/magnified2d";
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
  for (const a of labels) {
    const out = outs.get(a.id)!;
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

/** Whether two drawings of the same atoms say the same configurations in the structure the atom `at` is in. */
export function saySame(one: Model, other: Model, at: number): boolean {
  const own = new Set(structuresOf(one.atoms, one.bonds).find((places) => places.some((i) => one.atoms[i].id === at))?.map((i) => one.atoms[i].id));
  return compared(stereoOf(among(one, own)), stereoOf(among(other, own))).length === 0;
}

/** The atoms `ids` of `m`, and the bonds between them. */
const among = (m: Model, ids: ReadonlySet<number>): Model => ({ atoms: m.atoms.filter((a) => ids.has(a.id)), bonds: m.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) });

/** Which of `labels` hold a group whose configuration a new drawing of what is round it could change: one with a wedge of its own, or on a double or a wedged bond. */
function mayTurn(m: Model, labels: readonly Atom[]): Set<number> {
  const wedged = (b: { stereo?: string; display?: string }) => (b.stereo != null && b.stereo !== "none") || b.display != null;
  const out = new Set(labels.flatMap((a) => (a.abbrev!.bonds.some(wedged) ? [a.id] : [])));
  const held = new Set(labels.map((a) => a.id));
  for (const b of m.bonds) for (const id of [b.a, b.b]) if (held.has(id) && (b.order === 2 || wedged(b))) out.add(id);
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

/**
 * The groups of a structure drawn anew, drawn out in it (`now`), and how a drawing of its atoms says another configuration than it was
 * drawn with - of its double bonds, than `doubles` makes of them, where given.
 */
function heldRead({ was, now: is, ids }: Redrawn, doubles?: Doubles) {
  const { model: from, groups } = heldDrawnOut(was, ids);
  const now = heldDrawnOut(is, ids);
  const stated = { ...stereoOf(from), ...(doubles ? { doubles: stereoOf(doubles(from, groups)).doubles } : {}) };
  // (which groups are alike asked of the drawing before for both: it is what the new one is to say, and asking costs as much as the key)
  const alike = alikeIn(from);
  const differs = (it: Model): Difference[] =>
    compared(stated, stereoOf(toHundredths(it)), new Map(), { was: alike, now: alike }, "configuration changed").filter((d) => d.how === "inverted" || d.how === "opened");
  return { now, differs };
}

/** Those of `differences` at one of the atoms `at`. */
const those = (differences: readonly Difference[], at: ReadonlySet<number>): Difference[] => differences.filter((d) => (d.kind === "centre" ? at.has(d.at) : d.at.some((x) => at.has(x))));

/**
 * Whether `after` says another configuration than `before`, or no longer the one it said, once the groups its labels hold are drawn out: in
 * such a group, or at an atom beside it - of what it says with the labels as they stand, the caller asks for itself.
 */
export function heldSaysOther(before: Model, after: Model): boolean {
  const key = (d: Difference) => `${d.kind} ${d.kind === "centre" ? d.at : [...d.at].sort((p, q) => p - q).join()}`;
  return redrawn(before, after).some((part) => {
    const { now, differs } = heldRead(part);
    const others = differs(now.model);
    if (!others.length) return false;
    const seen = new Set(compared(stereoOf(part.was), stereoOf(part.now), new Map(), { was: alikeIn(part.was), now: alikeIn(part.now) }, "configuration changed").map(key));
    return others.some((d) => !seen.has(key(d)));
  });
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
  const groups = new Map<number, AbbreviationStructure>();
  const outer = new Map<number, WedgeChange>();
  for (const part of redrawn(before, after)) heldPut(part, groups, outer, doubles);
  if (!groups.size) return after;
  return {
    ...after,
    atoms: after.atoms.map((a) => (groups.has(a.id) ? { ...a, abbrev: groups.get(a.id)! } : a)),
    bonds: outer.size ? after.bonds.map((b) => (outer.has(b.id) ? withWedgeChange(b, outer.get(b.id)!) : b)) : after.bonds,
  };
}

/** A group drawn out as it is tried: its atoms where `to` has them, its wedges and its bonds' out as `changes` make them. */
type Tried = { to: ReadonlyMap<number, Placed>; changes: ReadonlyMap<number, WedgeChange> };

/**
 * One structure's groups as `heldSaying` puts them, into `groups` by their label's id, and the wedges of their bonds out into `outer`: those
 * that say another configuration as they lie. All are tried at once and the drawing read once for them all, so that sixty in one structure
 * take as many readings as one does - but of two labels bonded to each other the second only when the first is settled, the double bond
 * between them being put right by either.
 */
function heldPut(part: Redrawn, groups: Map<number, AbbreviationStructure>, outer: Map<number, WedgeChange>, doubles?: Doubles): void {
  const { now, differs } = heldRead(part, doubles);
  const lies = new Map<number, Placed>(now.model.atoms.map((a) => [a.id, a]));
  const settled = new Map<number, Tried>();
  for (const turn of inTurns(now)) {
    const trying = new Map([...turn].map((id) => [id, waysTried(now, now.groups.get(id)!, lies)]));
    const at = new Map<number, Tried>();
    const told = (id: number, step: IteratorResult<Tried, Tried | null>) => {
      if (!step.done) return void at.set(id, step.value);
      trying.delete(id);
      at.delete(id);
      if (step.value) settled.set(id, step.value);
    };
    for (const [id, ways] of [...trying]) told(id, ways.next());
    while (trying.size) {
      const all = [...settled, ...at];
      const it = drawnWith(
        now.model,
        new Map(all.flatMap(([id, t]) => now.groups.get(id)!.atoms.map((a): [number, Placed] => [a, t.to.get(a)!]))),
        new Map(all.flatMap(([, t]) => [...t.changes])),
      );
      const left = differs(it);
      for (const [id, ways] of [...trying]) told(id, ways.next({ it, left: left.length ? those(left, new Set(now.groups.get(id)!.atoms)) : left }));
    }
  }
  for (const [id, { to, changes }] of settled) {
    if (to === lies && !changes.size) continue;
    const g = now.groups.get(id)!;
    const [own, within] = [new Set(g.atoms), new Set(g.bonds)];
    groups.set(id, heldAgain(g, g.at, to, changes, g.group.toward));
    // (a bond out's wedge, narrow at the label where it is narrow at the group's atom)
    for (const [b, c] of changes) if (!within.has(b)) outer.set(b, c.narrow != null && own.has(c.narrow) ? { ...c, narrow: id } : c);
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
 * says what it said, or none.
 */
function* waysTried(now: HeldDrawnOut, g: DrawnOut, lies: ReadonlyMap<number, Placed>): Generator<Tried, Tried | null, { it: Model; left: Difference[] }> {
  const own = new Set(g.atoms);
  for (const way of waysAcross(now.model, g, lies, own)) {
    let tried: Tried = way;
    let { it, left } = yield tried;
    for (const d of left) {
      if (d.kind !== "centre") continue;
      for (const c of centreStated(it, g, d.at)) {
        const changes = new Map(tried.changes);
        for (const [b, w] of c) changes.set(b, { ...changes.get(b), ...w });
        const said = yield { to: tried.to, changes };
        if (those(said.left, new Set([d.at])).length) continue;
        tried = { to: tried.to, changes };
        ({ it, left } = said);
        break;
      }
    }
    if (!left.length) return tried;
  }
  return null;
}

/** Where a group is tried: as it lies, and turned over about its bond out - one bonded out by several of its atoms, which can lie so that one falls on a neighbour of the label, turned about the label's place besides. */
function* waysAcross(model: Model, g: DrawnOut, lies: ReadonlyMap<number, Placed>, own: ReadonlySet<number>): Generator<Tried> {
  yield { to: lies, changes: new Map() };
  const over = across(model, g);
  if (over) yield over;
  if (new Set(g.group.attach).size < 2) return;
  for (const t of TURNS) for (const way of [{ to: lies, changes: new Map<number, WedgeChange>() }, ...(over ? [over] : [])]) yield { ...way, to: turnedAbout(way.to, own, g.at, t) };
}

/** The turns, in degrees, a group bonded out by several of its atoms is tried in where it says nothing as it lies. */
const TURNS = [30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180];

/** The places `to` has the atoms `ids` in, turned by `degrees` about `at`. */
function turnedAbout(to: ReadonlyMap<number, Placed>, ids: ReadonlySet<number>, at: Point, degrees: number): Map<number, Placed> {
  const [cos, sin] = [ownMath.cos((degrees * Math.PI) / 180), ownMath.sin((degrees * Math.PI) / 180)];
  return new Map(
    [...ids].map((id) => {
      const p = to.get(id)!;
      return [id, { ...p, x: at.x + (p.x - at.x) * cos - (p.y - at.y) * sin, y: at.y + (p.x - at.x) * sin + (p.y - at.y) * cos }];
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
