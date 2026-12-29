import type { Bond, Drawn, EditorState, Model } from "../store/types";
import { bareCarbon } from "../document";
import { relationAtoms } from "../../../../lib/chem/relation";
import { styleOf } from "../../../../lib/chem/style";
import { setMembers, structuresOf } from "../workflow/entries";
import { partsOf } from "../workflow/parts";
import { numberTextOff } from "./numberTextOff";
import { carriedByCycle, cycleThings } from "./cycles";
import { drawnDeleted, flowCut } from "./drawnDeleted";
import { runningSteps } from "../workflow/leaves";
import type { partTaken } from "./partTaken";
import { pageOf } from "./pageOf";
import { refPageOf } from "./relations";
import { fillsBroken } from "./rings";
import { tiedCaptionsSettled } from "./tiedCaptions";

type Taken = NonNullable<ReturnType<typeof partTaken>>;
type Thing = { id: number };
/** Something of the page as the clipboard is given it: what it is, part by part (`as`), and where it stands (`at`: x and y by turns). */
type Seen = { as: readonly unknown[]; at: readonly number[] };

const drawing = (s: EditorState): Model => s.fullModel ?? s.model;
const byId = new WeakMap<readonly Thing[], Map<number, Thing>>();
const seenOf = new WeakMap<Thing, Seen>();

/** The things of one kind on a page: how each is seen - once for each, as an edit makes a new one of what it changes. */
function kind<T extends Thing>(of: (s: EditorState) => readonly T[], as: (t: T) => Seen) {
  return {
    of,
    seen: (s: EditorState, id: number): Seen | null => {
      const all = of(s);
      let found = byId.get(all);
      if (!found) byId.set(all, (found = new Map(all.map((t) => [t.id, t]))));
      const thing = found.get(id) as T | undefined;
      if (!thing) return null;
      let seen = seenOf.get(thing);
      if (!seen) seenOf.set(thing, (seen = as(thing)));
      return seen;
    },
  };
}
const placed = <T extends Thing & { x: number; y: number }>({ x, y, ...rest }: T): Seen => ({ as: [rest], at: [x, y] });
const whole = (t: Thing): Seen => ({ as: [t], at: [] });
const NO_THINGS: never[] = [];

/**
 * The things of a page by kind, as a copy gives each to the clipboard: not what is only looked at - how a molecule in 3D is drawn, the
 * page a PDF is open at, the number an atom is shown by - nor what is said of the search a molecule comes from (`made`), or its stack.
 */
const KINDS = {
  atoms: kind((s) => drawing(s).atoms, (a) => placed((({ stack: _s, ...rest }) => rest)(numberTextOff(a)))),
  bonds: kind((s) => drawing(s).bonds, whole),
  relations: kind((s) => s.relations ?? NO_THINGS, whole),
  captions: kind((s) => s.captions, placed),
  arrows: kind((s) => s.arrows, placed),
  pluses: kind((s) => s.pluses, placed),
  pictures: kind((s) => s.pictures, placed),
  slides: kind((s) => s.slides, placed),
  shapes: kind((s) => s.shapes, ({ x0, y0, x1, y1, ...rest }) => ({ as: [rest], at: [x0, y0, x1, y1] })),
  inks: kind((s) => s.inks, ({ strokes, ...rest }) => ({ as: [rest, strokes.map((k) => ({ ...k, points: k.points.filter((_, i) => i % 3 === 2) }))], at: strokes.flatMap((k) => k.points.filter((_, i) => i % 3 < 2)) })),
  cycles: kind((s) => s.cycles, placed),
  pdfs: kind((s) => s.pdfs, ({ page: _p, reading: _r, ...rest }) => placed(rest)),
  texts: kind((s) => s.texts, ({ id, name, text, markdown, icon, at }) => ({ as: [{ id, name, text, markdown, icon }], at: at ? [at.x, at.y] : [] })),
  molecules3d: kind((s) => s.molecules3d, ({ at, look: _l, made: _m, stack: _s, ...rest }) => ({ as: Object.entries(rest).flat(), at: [at.x, at.y] })),
  sets: kind((s) => s.sets, ({ x0, y0, x1, y1, ...rest }) => ({ as: [rest], at: [x0, y0, x1, y1] })),
  steps: kind((s) => s.steps, placed),
  wires: kind((s) => s.wires, whole),
} as const;
type Kind = keyof typeof KINDS;

/** The kinds a cut takes each thing of for itself, and what holds them in what it took. */
const ON_THEIR_OWN = ["captions", "arrows", "pluses", "pictures", "slides", "shapes", "inks", "cycles", "pdfs", "texts"] as const satisfies readonly Kind[];
const carriedIn = (k: (typeof ON_THEIR_OWN)[number]) => (k === "texts" ? "sheets" : k) satisfies keyof Drawn;

/** How far apart two places may lie and be one: less than an edit moves anything by. */
const NEAR = 1e-6;
/** What `x` holds, written out - an object's fields by their names, in whatever order an edit put them. */
const written = (x: unknown) => JSON.stringify(x, (_k, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const alike = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b) || written(a) === written(b);
/** Whether `a` and `b` are the same thing, wherever each stands: moved whole, its parts stand to one another as they did. */
const same = (a: Seen | null, b: Seen | null) =>
  a === b ||
  (!!a && !!b && a.as.length === b.as.length && a.at.length === b.at.length && a.as.every((x, i) => alike(x, b.as[i])) && a.at.every((x, i) => Math.abs(b.at[i] - x - (b.at[i % 2] - a.at[i % 2])) < NEAR));
const elsewhere = (a: Seen | null, b: Seen | null) => !!a && !!b && a.at.some((x, i) => Math.abs(x - b.at[i]) >= NEAR);
const together = (parts: readonly Seen[], more: readonly unknown[] = []): Seen => ({ as: [...parts.flatMap((p) => p.as), ...more], at: parts.flatMap((p) => p.at) });

/** The structures of a page - what bonds join, a hydrogen bond too, as they are drawn - by the id of each atom. */
function structureByAtom(model: Model): Map<number, number> {
  return new Map(structuresOf(model, true).flatMap((ids, i) => ids.map((id) => [id, i] as const)));
}

/** The atom maps of a page, an arrow's and those between structures, that hold one of `atoms`. */
const mapsOn = (s: EditorState, atoms: ReadonlySet<number>) =>
  [...s.arrows.flatMap((a) => a.atomMap ?? []), ...(s.structureMaps ?? []).map((m) => m.map)].filter((m) => [m.reactant, m.product].some((side) => side.drawnFrom.some((id) => id != null && atoms.has(id))));

/** What a cut takes, a thing at a time: how each is seen on a page (null where nothing the cut takes of it is there), by its key. */
function thingsCut({ part, ids3d, ...taken }: Taken, was: EditorState, structureOf: ReadonlyMap<number, number>): Map<string, (s: EditorState) => Seen | null> {
  const cut = taken.cut ?? part;
  const things = new Map<string, (s: EditorState) => Seen | null>();
  // (each structure: its atoms that are cut and the ends of its bonds that are, those bonds; and what is lost with them, though it is
  //  kept beside them: the fills and circles of the rings they are of, and the atom maps they are in)
  const atomsCut = new Set(cut.atoms.map((a) => a.id));
  const structures = new Map<number, { atoms: Set<number>; bonds: Bond[] }>();
  const of = (atom: number) => {
    const k = structureOf.get(atom) ?? -1;
    if (!structures.has(k)) structures.set(k, { atoms: new Set(), bonds: [] });
    return structures.get(k)!;
  };
  for (const id of atomsCut) of(id).atoms.add(id);
  for (const b of cut.bonds) {
    const s = of(b.a);
    s.bonds.push(b);
    s.atoms.add(b.a).add(b.b);
  }
  for (const [k, { atoms, bonds }] of structures)
    things.set(`structure ${k}`, (s) => {
      const [as, bs] = [[...atoms].map((id) => [id, KINDS.atoms.seen(s, id)] as const), bonds.flatMap((b) => KINDS.bonds.seen(s, b.id) ?? [])];
      if (!bs.length && !as.some(([id, seen]) => seen && atomsCut.has(id))) return null;
      return together([...as.flatMap(([, seen]) => seen ?? []), ...bs], [fillsBroken(s.ringFills, atomsCut, bonds), fillsBroken(s.aromaticRings, atomsCut, bonds), mapsOn(s, atoms)]);
    });
  // (an arrow on the atoms that goes alone, its atoms left where they are: one on atoms cut goes with them)
  const page = refPageOf(drawing(was));
  for (const r of cut.relations ?? []) if (!relationAtoms(r, page)?.some((id) => atomsCut.has(id))) things.set(`relations ${r.id}`, (s) => KINDS.relations.seen(s, r.id));
  for (const k of ON_THEIR_OWN) for (const { id } of (cut[carriedIn(k)] ?? []) as readonly Thing[]) things.set(`${k} ${id}`, (s) => KINDS[k].seen(s, id));
  for (const id of ids3d) things.set(`molecules3d ${id}`, (s) => KINDS.molecules3d.seen(s, id));
  // (the sets and steps as a copy carries them; the frame of a set a step made is fitted to what it holds by itself, and is no change)
  const steps = new Set(cut.flow?.steps.map((x) => x.id));
  const madeSet = (id: number, s: EditorState) => !!s.sets.find((b) => b.id === id)?.made;
  for (const { id } of cut.flow?.sets ?? []) {
    const made = madeSet(id, was);
    things.set(`sets ${id}`, (s) => {
      const [set] = partsOf(s, new Set([id]), steps).sets;
      if (!set) return null;
      const { x0, y0, x1, y1, ...rest } = set;
      return { as: [rest], at: made || madeSet(id, s) ? [] : [x0, y0, x1, y1] };
    });
  }
  for (const id of steps)
    things.set(`steps ${id}`, (s) => {
      const [step] = partsOf(s, new Set(), new Set([id])).steps;
      if (!step) return null;
      // (with the runs it had, each as it is: one that ended since is not on the clipboard)
      const { ran, runs } = s.steps.find((x) => x.id === id)!;
      const { as, at } = placed(step);
      return { as: [...as, ran, ...(runs ?? [])], at };
    });
  return things;
}

/** What the set `id` holds on a page: the atoms of its structures, its molecules in 3D and its pictures. */
function heldBy(s: EditorState, id: number): Record<"atoms" | "molecules" | "pictures", number[]> {
  const set = s.sets.find((b) => b.id === id);
  if (!set) return { atoms: [], molecules: [], pictures: [] };
  const { structures, molecules, pictures } = setMembers(s, set);
  return { atoms: structures.flat(), molecules, pictures };
}

/** The things cut (`keys`) that go or stay together, by the key of one of them: words with the structure or molecule they are tied to, what a set holds - then or `now` - with the set, what lies on a catalytic cycle with it. */
function joined(keys: Iterable<string>, cut: Drawn, was: EditorState, now: EditorState, structureOf: ReadonlyMap<number, number>): (key: string) => string {
  const up = new Map([...keys].map((k) => [k, k]));
  const root = (key: string): string => {
    let k = key;
    while (up.get(k) !== k) k = up.get(k)!;
    return k;
  };
  const join = (a: string, b: string) => {
    if (up.has(a) && up.has(b)) up.set(root(a), root(b));
  };
  for (const c of was.captions) if (c.of) join(`captions ${c.id}`, "atom" in c.of ? `structure ${structureOf.get(c.of.atom)}` : `molecules3d ${c.of.molecule}`);
  for (const { id } of cut.flow?.sets ?? [])
    for (const s of [was, now]) {
      const held = heldBy(s, id);
      for (const a of held.atoms) join(`structure ${structureOf.get(a)}`, `sets ${id}`);
      for (const m of held.molecules) join(`molecules3d ${m}`, `sets ${id}`);
      for (const p of held.pictures) join(`pictures ${p}`, `sets ${id}`);
    }
  const on = cut.cycles?.length ? cycleThings(was.model, was.captions, styleOf(was.docStyle), cut.cycles) : [];
  for (const c of cut.cycles ?? []) {
    const carried = carriedByCycle(c, on);
    for (const a of carried.atoms) join(`structure ${structureOf.get(a)}`, `cycles ${c.id}`);
    for (const w of carried.captions) join(`captions ${w}`, `cycles ${c.id}`);
  }
  return root;
}

/** Whether a cut would take nothing at all off the page as it is: a step that is running, or a set that holds its molecules itself, alone. */
export function takesNothing(taken: Taken, now: EditorState): boolean {
  const page = pageOf(now);
  return drawnDeleted(page, taken.cut ?? taken.part, taken.ids3d, runningSteps(now)) === page;
}

/**
 * What of a cut leaves the page once the clipboard is written (docs/EDITOR-2D.md, *Copy, cut and paste*): what it took is fixed when the
 * key is pressed (`taken`, of the page as it `was`), by what each thing is and not by where the pointer is since. Nothing goes that the
 * clipboard was not given as it is `now`: a thing changed since stays, whole - a structure with its number and its words, a set with what
 * it holds - and so does one written in or drawn on now, and one something was put on since that would go with it, new or changed.
 * `stay`, how many. Moved, it is what it was, and goes - but not while the pointer has it (`inHand`: a button is down, a drag goes on).
 * What another cut took meanwhile is no change (`landings`: the page before and after each).
 */
export function cutLands(
  taken: Taken,
  was: EditorState,
  now: EditorState,
  { landings = [], inHand = false }: { landings?: readonly (readonly [EditorState, EditorState])[]; inHand?: boolean } = {},
): { part: Drawn | null; ids3d: number[]; stay: number } {
  const cut = taken.cut ?? taken.part;
  const structureOf = structureByAtom(drawing(was));
  const things = thingsCut(taken, was, structureOf);
  const together = joined(things.keys(), cut, was, now, structureOf);
  const pages = [was, ...landings.flat(), now];
  /** Whether it is on the page as the clipboard was given it: from the one page to the other alike, or by a cut's own landing - or that undone. */
  const asCopied = (seen: (s: EditorState) => Seen | null) => {
    const all = pages.map(seen);
    if (inHand && elsewhere(all[0], all[all.length - 1])) return false;
    const reached = new Set([0]);
    for (const i of reached) all.forEach((x, j) => !reached.has(j) && (j === (i % 2 ? i + 1 : i - 1) || same(all[i], x)) && reached.add(j));
    return reached.has(all.length - 1);
  };
  const stays = new Set<string>();
  const keep = (key: string) => things.has(key) && stays.add(together(key));
  const keepAt = (atom: number | null | undefined) => atom != null && keep(`structure ${structureOf.get(atom)}`);
  for (const [key, seen] of things) if (seen(now) && !asCopied(seen)) keep(key);

  // (what is written in or drawn on now)
  const { labelEdit, moveDrag, extend, captionEdit } = now;
  if (labelEdit.active) [labelEdit.atomId, ...(labelEdit.atoms ?? [])].forEach(keepAt);
  if (moveDrag.active) [moveDrag.atomId, moveDrag.bond?.with].forEach(keepAt);
  if (extend.active) keepAt(extend.atomId);
  const written = captionEdit?.id != null ? (keep(`captions ${captionEdit.id}`), now.captions.find((c) => c.id === captionEdit.id)?.of) : captionEdit?.of;
  if (written) "atom" in written ? keepAt(written.atom) : keep(`molecules3d ${written.molecule}`);

  // (a set something came into since, a step that runs since)
  for (const { id } of cut.flow?.sets ?? []) {
    const [then, held] = [heldBy(was, id), heldBy(now, id)];
    const came = (k: keyof typeof held) => {
      const had = new Set(then[k]);
      return held[k].some((x) => !had.has(x));
    };
    if (came("atoms") || came("molecules") || came("pictures")) keep(`sets ${id}`);
  }
  const [ran, running] = [runningSteps(was), runningSteps(now)];
  for (const { id } of cut.flow?.steps ?? []) if (running.has(id) && !ran.has(id)) keep(`steps ${id}`);

  // What goes, and what of the page would go with it: the bonds to its atoms, a carbon left with none, the arrows on them, the words
  // tied to them, the wires. Of that too nothing goes that is new or changed: what it is on stays with it.
  const goes = (key: string) => things.has(key) && !stays.has(together(key));
  const page = pageOf(now);
  const going = (): { part: Drawn; ids3d: number[] } => {
    const left = { atoms: new Set(drawing(now).atoms.map((a) => a.id)), bonds: new Set(drawing(now).bonds.map((b) => b.id)) };
    const structure = (atom: number) => goes(`structure ${structureOf.get(atom)}`);
    const part: Drawn = {
      ...cut,
      atoms: cut.atoms.filter((a) => left.atoms.has(a.id) && structure(a.id)),
      bonds: cut.bonds.filter((b) => left.bonds.has(b.id) && structure(b.a)),
      relations: (cut.relations ?? []).filter((r) => goes(`relations ${r.id}`)),
      ...(cut.flow ? { flow: { ...cut.flow, sets: cut.flow.sets.filter((b) => goes(`sets ${b.id}`)), steps: cut.flow.steps.filter((s) => goes(`steps ${s.id}`)) } } : {}),
    };
    for (const k of ON_THEIR_OWN) {
      const its = cut[carriedIn(k)] as readonly Thing[] | undefined;
      if (its) Object.assign(part, { [carriedIn(k)]: its.filter((x) => goes(`${k} ${x.id}`) && KINDS[k].seen(now, x.id)) });
    }
    return { part, ids3d: taken.ids3d.filter((id) => goes(`molecules3d ${id}`) && KINDS.molecules3d.seen(now, id)) };
  };
  let atomsNow: Map<number, number> | undefined;
  /** The things cut that take the thing `id` of a kind along: the structures or molecules it is on, the set or step a wire is joined to. */
  const takenBy = (k: Kind, id: number): string[] => {
    const on = (atoms: readonly number[]) => {
      atomsNow ??= structureByAtom(drawing(now));
      const these = new Set(atoms.map((a) => atomsNow!.get(a)));
      return [...new Set([...atomsNow].flatMap(([a, i]) => (these.has(i) && structureOf.has(a) ? [`structure ${structureOf.get(a)}`] : [])))];
    };
    if (k === "atoms") return on([id]);
    if (k === "bonds") return on(drawing(now).bonds.flatMap((b) => (b.id === id ? [b.a, b.b] : [])));
    if (k === "relations") return on(now.relations!.flatMap((r) => (r.id === id ? (relationAtoms(r, refPageOf(drawing(now))) ?? []) : [])));
    // (a set a step made and left empty, with the step)
    if (k === "sets") return now.sets.flatMap((b) => (b.id === id && b.made ? [`steps ${b.made.step}`] : []));
    if (k === "wires") return now.wires.flatMap((w) => (w.id === id ? [`sets ${w.from.set}`, `steps ${w.to.step}`] : []));
    const of = k === "captions" ? now.captions.find((c) => c.id === id)?.of : undefined;
    return !of ? [] : "atom" in of ? on([of.atom]) : [`molecules3d ${of.molecule}`];
  };
  for (;;) {
    const { part, ids3d } = going();
    const after = drawnDeleted(page, part, ids3d, running);
    // (nothing left to take - but a set the copy does not carry, which the deletion says it left)
    if (after === page) return { part: flowCut(page, part, running).left.length ? part : null, ids3d: [], stay: count() };
    const rest = { ...now, ...tiedCaptionsSettled(after, page), fullModel: after.model } as unknown as EditorState;
    const stayed = new Set(stays);
    // (an atom the clipboard was not given never goes, changed since or not - an H that was between two atoms, say, and is on one of them
    //  now: but a bare carbon left with no bond, which is only the meeting of its bonds)
    const given = new Set(part.atoms.map((a) => a.id));
    const kept = new Set(after.model.atoms.map((a) => a.id));
    for (const a of page.model.atoms) if (!kept.has(a.id) && !given.has(a.id) && !bareCarbon(a)) takenBy("atoms", a.id).forEach(keep);
    for (const k of Object.keys(KINDS) as Kind[]) {
      if (KINDS[k].of(rest) === KINDS[k].of(now)) continue;
      const named = new Set(k === "molecules3d" ? ids3d : k === "sets" || k === "steps" ? part.flow?.[k].map((x) => x.id) : k === "wires" ? [] : ((part[k === "texts" ? "sheets" : k] ?? []) as readonly Thing[]).map((x) => x.id));
      for (const { id } of KINDS[k].of(now) as readonly Thing[]) {
        if (named.has(id) || KINDS[k].seen(rest, id) || asCopied((s) => KINDS[k].seen(s, id))) continue;
        const by = takenBy(k, id).filter((key) => things.has(key) && !stayed.has(together(key)));
        // (nothing known to take it: nothing goes)
        for (const key of by.length ? by : [...things.keys()]) keep(key);
      }
    }
    if (stays.size === stayed.size) return { part, ids3d, stay: count() };
  }
  /** The things that stay, as a person counts them: those of which something is on the page. */
  function count(): number {
    return new Set([...things].flatMap(([key, seen]) => (!goes(key) && seen(now) ? [together(key)] : []))).size;
  }
}
