import type { SavedData } from "./index";

/**
 * The groups labels hold as they were drawn (`abbrev`), read as this Meno reads them: each bond out of the label from an atom of the group of
 * its own (`attach`, one to a bond, in the order of the label's bonds), and the group turned over with its label.
 *
 * An earlier Meno turned the page over and left such a group as it was, unsaid; and it gave a group with several ways out - a residue
 * between two amides - its ways in an order that was not the bonds'. The file keeps where the group's atoms lay from the label, and which
 * way a bond out of the label went then (`toward`): its first in the file it was read from, most often the label's first. For a group with
 * several ways out that tells the rest: only as it was drawn, by its own ways, are all its bonds out as long as its own are. Its ways are put
 * in that order, and one that lies turned over is said to (`since.over`, "turned"). Another label of the same structure whose first bond has
 * turned as that one's has was turned over with it; and one that does not say which way its bond went lies as the others do.
 *
 * What the file cannot tell is said on the group for the opening to settle (chem/groupsSince): the other ways it may be read
 * (`since.ways`), and that it may have been turned over (`since.over`, "unknown") - it may, but where its first bond goes as it went and is
 * neither level nor upright. A label every bond out of which is as long from the label itself was laid out anew as one atom, by Clean-up with
 * labels kept: its lengths tell nothing of its group, and that is said too (`since.laid`). A label with a bond whose group says no way out - a whole reagent, a bond drawn to it since - and one whose first
 * bond goes to such a label stay as they are, which atom that bond is at being unsaid (`since.unsaid`). Where the group is read otherwise than
 * the file has it, how it had it goes along (`since.filed`), for what was worked out of the structure as it was. And an atom that may be a
 * label with no group under it (OMe, CO2Na), which that Meno read by its name alone, says that it comes from there (`labelSince`), for the
 * opening to ask whether it reads otherwise now. The page keeps none of it: neither is ever saved.
 *
 * The rule is written out here for this form alone, on the saved numbers (this folder imports nothing).
 */
export function groupsBoundAsDrawn(data: SavedData): SavedData {
  return drawingsRead(data, drawingRead);
}

/** `data` with each drawing it holds, one with atoms and bonds, as `read` gives it. */
export const drawingsRead = (data: SavedData, read: (drawing: SavedData) => SavedData): SavedData =>
  DRAWINGS.reduce((d, path) => readAt(d, path, (one) => (Array.isArray(one.atoms) && Array.isArray(one.bonds) ? read(one) : one)) as SavedData, data);

/** Where such data holds drawings ("*": each of a list): the page's own or the copy's, and the structures a workflow keeps off the page - a large set's, and what earlier runs of a step gave. */
const DRAWINGS = ["", "sets.*.drawnCollection.*", "flow.sets.*.drawnCollection.*", "steps.*.runs.*.results.drawn.made.*", "steps.*.runs.*.results.drawn.rest.*"].map((p) => p.split(".").filter(Boolean));

/** `data` with each drawing at `path` in it read; as it is where there is none. */
function readAt(data: unknown, [key, ...rest]: readonly string[], read: (drawing: SavedData) => SavedData): unknown {
  if (key === "*") return Array.isArray(data) ? data.map((d) => readAt(d, rest, read)) : data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  if (key == null) return read(data as SavedData);
  const at = (data as SavedData)[key];
  return at == null ? data : { ...data, [key]: readAt(at, rest, read) };
}

function drawingRead(data: SavedData): SavedData {
  const atoms = data.atoms as readonly unknown[];
  const labels = atoms.flatMap((a): Label[] => (isLabel(a) ? [a] : []));
  if (!labels.length) return atoms.some(mayBeNamed) ? { ...data, atoms: atoms.map(named) } : data;
  const placed = new Map(atoms.flatMap((a): [number, Placed][] => (isPlaced(a) ? [[a.id, a]] : [])));
  const beside = new Map<number, number[]>([...placed.keys()].map((id) => [id, []]));
  for (const b of data.bonds as readonly { a?: unknown; b?: unknown }[]) {
    const [p, q] = [b?.a, b?.b];
    if (typeof p !== "number" || typeof q !== "number" || !placed.has(p) || !placed.has(q)) continue;
    beside.get(p)!.push(q);
    beside.get(q)!.push(p);
  }
  const label = new Map(labels.map((a) => [a.id, a]));
  const goes = (a: Placed): P[] => beside.get(a.id)!.map((id) => from(a, placed.get(id)!));
  // (where the bonds out of `a` may end, from it: at the atoms beside it - or, one a label itself, where the atoms its group is left by
  // are, that group lying as `a`'s does, for a structure is moved as one)
  const ends = (a: Placed) => (lay: Lay) =>
    beside.get(a.id)!.map((id) => {
      const [to, its] = [from(a, placed.get(id)!), label.get(id)];
      const at = its && !wayless(its) ? lying(its, lay) : null;
      return at ? its!.abbrev.attach.map((k) => ({ x: to.x + at[k].x, y: to.y + at[k].y })) : [to];
    });
  // (which atom its first bond is at, here or at the label it goes to: nothing says)
  const unsaid = new Set(labels.filter((a) => beside.get(a.id)!.length && (wayless(a) || wayless(label.get(beside.get(a.id)![0])))).map((a) => a.id));
  const said = new Map<number, Found>();
  for (const a of labels) {
    if (unsaid.has(a.id)) continue;
    // (a bond as long as the one the file says went so, first; and of these, one that goes exactly so: it was that one, and nothing has turned)
    const all = beside.get(a.id)!.flatMap((id, k) => laysTo(a, placed.get(id)!, label.get(id)).map((l) => ({ ...l, of: k })));
    const lays = all.sort((l, m) => Number(!l.asLong) - Number(!m.asLong) || Number(!asPut(l)) - Number(!asPut(m)));
    if (lays.length) said.set(a.id, readOf(a, goes(a), lays, ends(a)));
  }
  const found = new Map<number, Found>();
  for (const a of labels) {
    if (unsaid.has(a.id)) continue;
    const it = said.get(a.id);
    const others = [...structureOf(a.id, beside)].flatMap((id) => said.get(id) ?? []);
    const sure = others.filter((o) => o.sure).map((o) => o.readings[0].lay);
    // (those whose bonds tell it alone; where there are none, the likeliest of those whose bonds fit)
    const tell = sure.length ? sure : others.flatMap((o) => (o.fits && o.over !== "unknown" ? [o.readings[0].lay] : []));
    // (turned over as a group of its structure was: with that one)
    if (it) found.set(a.id, it.over === "unknown" && it.across && tell.some((l) => alike(l, it.across!)) ? { ...it, over: "with" } : asOthers(it, tell));
    // (its bond's way unsaid, that bond going to an atom another label of the same file took in: it lies as the others do)
    else if (beside.get(a.id)!.length) {
      const told = sure.length ? sure : others.flatMap((o) => [...o.readings.map((r) => r.lay), ...(o.across ? [o.across] : [])]);
      const lies = readOf(a, goes(a), told.length ? told : [{ over: false, by: 0 }], ends(a));
      found.set(a.id, told.length || lies.fits ? lies : { ...lies, over: "unknown", untold: true });
    }
  }
  return {
    ...data,
    atoms: atoms.map((a) => {
      if (!isLabel(a)) return named(a);
      if (unsaid.has(a.id)) return { ...a, abbrev: { ...a.abbrev, since: { unsaid: true } satisfies GroupSince } };
      const it = found.get(a.id);
      if (!it) return a;
      const now = goes(a)[0];
      const { attach, lends } = a.abbrev;
      // (which way its first bond went: as the file says, where that is what it says)
      const own = laysSaid(a, now);
      const toward = (lay: Lay) => (it.untold || own?.some((l) => alike(l, lay)) ? {} : { toward: wentThen(now, lay) });
      const [best, ...ways] = it.readings;
      const as = ({ order, lay }: Reading) => ({ ...(order ? { attach: order.map((k) => attach[k]) } : {}), ...toward(lay) });
      // (of another way, where the likeliest is by another bond than the file's: the file's own said again)
      const filed = "toward" in toward(best.lay) && a.abbrev.toward ? { toward: a.abbrev.toward } : {};
      const read = as(best);
      // (a step's record of the structure was made with the group as the file has it: utils/arrangementsSettled)
      const otherwise = read.attach?.join() !== undefined && read.attach.join() !== attach.join();
      const asFiled = otherwise || "toward" in read || best.lay.over ? { filed: { attach, ...(a.abbrev.toward ? { toward: a.abbrev.toward } : {}) } } : {};
      const since: GroupSince = { ...asFiled, ...(it.over ? { over: it.over } : {}), ...(ways.length ? { ways: ways.map((w) => ({ attach, ...filed, ...as(w), ...(w.lay.over ? { over: true as const } : {}) })) } : {}), ...(it.laid ? { laid: true } : {}) };
      const lent = Array.isArray(lends) && best.order ? { lends: best.order.map((k) => (lends as unknown[])[k]) } : {};
      return { ...a, abbrev: { ...a.abbrev, ...read, ...lent, ...(Object.keys(since).length ? { since } : {}) } };
    }),
  };
}

/**
 * What a file of an earlier form leaves unsaid of a group under a label (`abbrev.since`), for the opening to settle: that it was turned over
 * and lies as it did ("turned"), that it most likely was ("with"), or that it may have been ("unknown"); and the other ways
 * it may be read, where the file tells no one alone - the atoms its bonds leave by, which way its first bond went, and turned over or not.
 * How the file had it, where it is read otherwise (`filed`). Or that nothing says which atoms its first bond is at (`unsaid`); or that the drawing was laid out anew with its label standing for one
 * atom, so that its bonds no more go as the group's own drawing has them (`laid`).
 */
export type GroupSince = { filed?: Pick<Label["abbrev"], "attach" | "toward">; over?: "turned" | "with" | "unknown"; ways?: { attach: number[]; toward?: P; over?: true }[]; unsaid?: true; laid?: true };

type P = { x: number; y: number };
type Placed = P & { id: number };
type Label = Placed & { abbrev: { atoms: P[]; bonds: { a1: number; a2: number }[]; attach: number[]; toward?: P; lends?: unknown } };

/** A bond out is as long as the group's own, within this share of it: a file's own numbers, and what a turn leaves of them. */
const AS_LONG = 0.02;
/** Two directions the same, in radians. */
const SAME_WAY = 1e-3;
/** The most bonds out of a label whose orders are tried: 24 of them. */
const MOST_OUT = 4;
/** Two bonds of one atom that lie one on the other, in radians: nearer than any are drawn. */
const ONE_ON_THE_OTHER = 0.2;

/** How a group lies against how it was put under its label: turned by an angle - or turned over, a direction then going `by` less it; which of the label's bonds says so, by its place, where one does; and whether that bond is as long now as it was. */
type Lay = { over: boolean; by: number; of?: number; asLong?: boolean };

/** One way to read a label's group: the order its ways out are in (places in `attach`, a bond after the other; null, as the file has them), and how it lies. */
type Reading = { order: readonly number[] | null; lay: Lay };

/**
 * What was found of one label: the ways its group may be read, the likeliest first; whether its bonds out are as long as its own, so read
 * (`fits`), and tell which of the ways it lies (`sure`); whether it was turned over, and how it lies then (`across`), where that is not
 * told; that nothing says how it lies (`untold`); and that the drawing was laid out anew since, its label standing for one atom (`laid`).
 */
type Found = { readings: readonly [Reading, ...Reading[]]; fits: boolean; sure: boolean; over?: GroupSince["over"]; across?: Lay; untold?: true; laid?: true };

/** The two ways the label's group may lie where the bond that went `toward` as the group was put under it goes `now`; null where the file does not say. */
function laysSaid(a: Label, now: P): [Lay, Lay] | null {
  const t = a.abbrev.toward;
  return t && isPoint(t) ? laysBetween(t, now) : null;
}

/** The two ways a group may lie where what lay at `then` from its label lies at `now`; null where one of them is at the label. */
function laysBetween(then: P, now: P): [Lay, Lay] | null {
  if ((then.x === 0 && then.y === 0) || (now.x === 0 && now.y === 0)) return null;
  const [was, is] = [Math.atan2(then.y, then.x), Math.atan2(now.y, now.x)];
  return [
    { over: false, by: is - was },
    { over: true, by: was + is },
  ];
}

/**
 * The same, by the bond from `a` to the atom `to`, a label itself where `its` is one: the bond may have gone to an atom taken under that
 * label since, other than the one the label stands at. Where the label stood then, from `a`, the two groups tell together - as far from it
 * as the label is now.
 */
function laysTo(a: Label, to: Placed, its: Label | undefined): Lay[] {
  const [now, t] = [from(a, to), a.abbrev.toward];
  const far = Math.hypot(now.x, now.y);
  const asFar = (p: P) => Math.abs(Math.hypot(p.x, p.y) - far) < AS_LONG * far;
  if (its && t && isPoint(t) && !asFar(t)) {
    const under = its.abbrev.attach.map((k): P => from(its.abbrev.atoms[k], t)).filter(asFar);
    if (under.length) return under.flatMap((went) => laysBetween(went, now) ?? []);
  }
  const asLong = !!t && isPoint(t) && asFar(t);
  return (laysSaid(a, now) ?? []).map((l) => ({ ...l, asLong }));
}

/** Which way a bond that goes to `now` went as the group was put under its label, that lying so. */
const wentThen = (now: P, lay: Lay): P => (lay.over ? turned({ x: now.x, y: -now.y }, lay.by) : turned(now, -lay.by));

/** Where the group's atoms are from their label, it lying so. */
const lying = (a: Label, lay: Lay): P[] => a.abbrev.atoms.map((p) => turned(lay.over ? { x: p.x, y: -p.y } : p, lay.by));

const alike = (p: Lay, q: Lay): boolean => p.over === q.over && turnBetween(p.by, q.by) < SAME_WAY;
/** Whether a group that lies so lies as it was put under its label; and whether it does but for one turn over, or a turn by quarters, of the page. */
const asPut = (l: Lay): boolean => !l.over && turnBetween(l.by, 0) < SAME_WAY;
const byQuarters = (l: Lay): boolean => Math.abs(Math.sin(l.over ? l.by : 2 * l.by)) < SAME_WAY;

/**
 * What the drawing tells of the label `a`, whose group lies in one of `lays`, the likeliest first - by which way its first bond went, then by
 * each other of its bonds, or as the others of its structure do - each bond out going to `goes`, and ending, that lying so, at one of the
 * places `ends` gives for it.
 */
function readOf(a: Label, goes: readonly P[], lays: readonly Lay[], ends: (lay: Lay) => readonly (readonly P[])[]): Found {
  const { attach } = a.abbrev;
  const [{ x, y }] = ends(lays[0])[0];
  const is = Math.atan2(y, x);
  // (turned over, its first bond goes another way - but one level or upright, which one of the two turns over leaves as it was)
  const [first, across] = [lays.find((l) => !l.over), lays.find((l) => l.over)];
  const still = !!first && turnBetween(first.by, 0) < SAME_WAY && Math.abs(Math.sin(2 * is)) > SAME_WAY;
  const unsaid = (orders: readonly (number[] | null)[]): Found => ({
    readings: orders.map((order) => ({ order, lay: first ?? lays[0] })) as [Reading, ...Reading[]],
    fits: false,
    sure: false,
    ...(!first ? { over: "turned" } : across && !still ? { over: "unknown", across } : {}),
  });
  const out = ends(lays[0]).length;
  if (out > 1 && new Set(attach).size === 1) return byOneAtom(a, lays, ends);
  if (new Set(attach).size < 2 || out > MOST_OUT || attach.length > MOST_OUT) return unsaid([null]);
  const orders = ordersOf(out, attach);
  const long = middle(a.abbrev.bonds.map((b) => apart(a.abbrev.atoms[b.a1], a.abbrev.atoms[b.a2])));
  const isLong = (d: number): boolean => Math.abs(d - long) < AS_LONG * long;
  // (laid out anew with the label standing for one atom, each bond out as long from the label itself: that they are as long from the atoms
  //  of its group too, some way it may lie, is by accident)
  if (out > 1 && goes.every((p) => isLong(Math.hypot(p.x, p.y)))) return { ...unsaid(orders), laid: true };
  const fitting: Reading[] = [];
  for (const lay of lays) {
    const [at, to] = [lying(a, lay), ends(lay)];
    for (const order of orders) {
      const fit = to.every((each, k) => each.some((p) => isLong(apart(p, at[attach[order[k]]]))));
      if (fit && !fitting.some((f) => f.order === order && alike(f.lay, lay))) fitting.push({ order, lay });
    }
  }
  // (none fits - its drawing laid out anew, a bond drawn to another length - and nothing is told but by its first bond)
  if (!fitting.length) return unsaid(orders);
  const fits = freeOf(fitting, a, ends);
  const [best] = fits;
  const over: Lay = best.lay.over ? { over: false, by: 2 * is - best.lay.by } : { over: true, by: 2 * is - best.lay.by };
  const either = fits.find((f) => f.order === best.order && alike(f.lay, over));
  return {
    readings: fits.filter((f) => f !== either) as [Reading, ...Reading[]],
    fits: true,
    sure: fits.every((f) => alike(f.lay, best.lay)),
    ...(best.lay.over ? { over: either ? "with" : "turned" } : either ? { over: "unknown", across: over } : {}),
  };
}

/** Of `readings`, those in which no bond out of the label `a` lies on a bond of its group's own at the atom it leaves by; all of them, where each has one that does. */
function freeOf(readings: readonly Reading[], a: Label, ends: (lay: Lay) => readonly (readonly P[])[]): Reading[] {
  const { bonds, attach } = a.abbrev;
  const free = readings.filter(({ order, lay }) => {
    const at = lying(a, lay);
    return ends(lay).every((each, k) => {
      const by = attach[order ? order[k] : 0] ?? attach[0];
      const next = bonds.flatMap(({ a1, a2 }) => (a1 === by ? [a2] : a2 === by ? [a1] : []));
      const way = (p: P): number => Math.atan2(p.y - at[by].y, p.x - at[by].x);
      return each.some((p) => next.every((n) => turnBetween(way(at[n]), way(p)) > ONE_ON_THE_OTHER));
    });
  });
  return free.length ? free : [...readings];
}

/**
 * The same of a group whose bonds out, two or more, all leave by one atom: their lengths tell nothing, whichever way it lies. Of the ways
 * that lay no bond on another, it lies as it was put, a bond going exactly as the file says one went; what else it may be is then one turn
 * over of the page, or a turn by quarters, that brought a bond to just that place - told by its first bond, where that is the one that goes
 * so. No bond going so, it lies as a page only turned over or by quarters has it, before any other turn, and every other way is what else it
 * may be.
 */
function byOneAtom(a: Label, lays: readonly Lay[], ends: (lay: Lay) => readonly (readonly P[])[]): Found {
  const each = lays.filter((l, k) => lays.findIndex((o) => alike(o, l)) === k);
  const may = freeOf(each.map((lay): Reading => ({ order: null, lay })), a, ends).map((r) => r.lay);
  const put = may.find(asPut);
  const quarters = may.filter((l) => l !== put && byQuarters(l) && (put?.of !== 0 || l.of === 0));
  const others = may.filter((l) => !byQuarters(l));
  const readings = (put ? [put, ...quarters] : [...quarters, ...others]).map((lay) => ({ order: null, lay })) as [Reading, ...Reading[]];
  return { readings, fits: false, sure: false, ...(readings[0].lay.over ? { over: "turned" } : {}) };
}

/** `it`, a label that may lie more than one way, lying as the groups of its structure do whose bonds tell it (`lays`), where it may lie so. */
function asOthers(it: Found, lays: readonly Lay[]): Found {
  const so = it.over === "unknown" ? undefined : it.readings.find((r) => lays.some((l) => alike(l, r.lay)));
  if (!so || so === it.readings[0]) return it;
  const { over: _over, ...rest } = it;
  return { ...rest, readings: [so, ...it.readings.filter((r) => r !== so)], ...(so.lay.over ? { over: "turned" } : {}) };
}

/**
 * Each order the ways out `attach` may have for `out` bonds - every way taken, or every bond's its own where there are more ways - the
 * file's own first: a bond past its last leaves by the first. A way no bond takes stays, after the others.
 */
function ordersOf(out: number, attach: readonly number[]): number[][] {
  const places = attach.map((_, w) => w);
  let all: number[][] = [[]];
  for (let k = 0; k < out; k++) all = all.flatMap((o) => places.map((w) => [...o, w]));
  const own = Array.from({ length: out }, (_, k) => (k < attach.length ? k : 0)).join();
  const right = all.filter((o) => new Set(o).size === Math.min(out, attach.length)).sort((p, q) => Number(q.join() === own) - Number(p.join() === own));
  // (one order for the same atoms: a way said twice, by one atom, is that atom's)
  const seen = new Set<string>();
  const each = right.filter((o) => {
    const by = o.map((w) => attach[w]).join();
    return !seen.has(by) && !!seen.add(by);
  });
  return each.map((o) => [...o, ...places.filter((w) => !o.includes(w))]);
}

/** The atoms bonded together with `id`, as `beside` says. */
function structureOf(id: number, beside: ReadonlyMap<number, readonly number[]>): Set<number> {
  const seen = new Set([id]);
  for (const at of seen) for (const next of beside.get(at) ?? []) seen.add(next);
  return seen;
}

const from = (a: P, p: P): P => ({ x: p.x - a.x, y: p.y - a.y });
const apart = (p: P, q: P): number => Math.hypot(p.x - q.x, p.y - q.y);
const middle = (all: number[]): number => [...all].sort((p, q) => p - q)[all.length >> 1] ?? 0;
const turned = (p: P, by: number): P => ({ x: p.x * Math.cos(by) - p.y * Math.sin(by), y: p.x * Math.sin(by) + p.y * Math.cos(by) });
/** How far apart two directions are, from 0 to pi. */
const turnBetween = (p: number, q: number): number => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));

/** The elements of two letters, but for the four whose symbol is a group's name too (Pr, Ac, Fm, Ts): the opening tells those. */
const TWO_LETTERS: ReadonlySet<string> = new Set(
  (
    "He Li Be Ne Na Mg Al Si Cl Ar Ca Sc Ti Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te Xe Cs Ba La Ce Nd Pm Sm Eu Gd Tb Dy " +
    "Ho Er Tm Yb Lu Hf Ta Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Th Pa Np Pu Am Cm Bk Cf Es Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Og"
  ).split(" "),
);
/** Whether an atom is a label with no group under it: neither a letter alone nor such an element. */
const mayBeNamed = (a: unknown): a is { el: string } => {
  const { abbrev, el } = (a && typeof a === "object" ? a : {}) as { abbrev?: unknown; el?: unknown };
  return !abbrev && typeof el === "string" && el.length > 1 && !TWO_LETTERS.has(el);
};
const named = (a: unknown): unknown => (mayBeNamed(a) ? { ...a, labelSince: true } : a);

/** `atoms`, a drawing's as it is read here, with each group under a label as the file had it, and nothing more to settle of it. */
export function groupsAsFiled(atoms: readonly unknown[]): unknown[] {
  return atoms.map((a) => {
    const held = (a as { abbrev?: { since?: GroupSince } } | null)?.abbrev;
    if (!held?.since) return a;
    const { since, toward, ...group } = held as Label["abbrev"] & { since: GroupSince };
    return { ...(a as object), abbrev: since.filed ? { ...group, ...since.filed } : { ...group, ...(toward ? { toward } : {}) } };
  });
}

/** Whether a label's group says no atom its bonds leave by. */
const wayless = (a: Label | undefined): boolean => a?.abbrev.attach.length === 0;

const isPoint = (v: unknown): v is P => !!v && Number.isFinite((v as P).x) && Number.isFinite((v as P).y);
const isPlaced = (v: unknown): v is Placed => isPoint(v) && Number.isFinite((v as Placed).id);
const isLabel = (v: unknown): v is Label => isPlaced(v) && groupReads((v as Partial<Label>).abbrev);

/** Whether a group a label holds, as a file has it, reads: its atoms each at a place, its bonds each between two of them, and the atoms it is left by among them. */
export function groupReads(held: unknown): boolean {
  const g = held as Partial<Label["abbrev"]> | null | undefined;
  return (
    !!g &&
    Array.isArray(g.atoms) &&
    g.atoms.every(isPoint) &&
    Array.isArray(g.bonds) &&
    g.bonds.every((b) => !!b && !!g.atoms![b.a1] && !!g.atoms![b.a2]) &&
    Array.isArray(g.attach) &&
    g.attach.every((k) => !!g.atoms![k])
  );
}
