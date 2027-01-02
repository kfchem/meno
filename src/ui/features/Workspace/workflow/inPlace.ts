/**
 * What a step's results stand for on the slides (docs/PRESENTING.md, *Steps*): a step run again - or another of its runs shown, or
 * its pictures rendered again - takes away what it gave before and puts down what it gives now, on new ids; and a slide's step on
 * one of its results is on the same one, among those given now. Told by what each result is, never by its place among them, and only
 * where one alone fits, before and now, whichever exit each came out of (`LEVELS`), the surest first:
 * - its atoms where they were: a step that chooses among molecules, or sorts them, passes them through as they came (./sameEntry
 *   `at`); a structure drawn, by the lasting id it came in with (`DrawnRecord.id`);
 * - for those alike in every respect, as many as before, each in its turn: none can be told from another;
 * - a picture, by the molecule on the page it was rendered of;
 * - what it was made from, its name, what it is made of and which stereoisomer it is (./sameEntry `made`); then all of it but what it
 *   was made from (`is`). A structure drawn, by its identity (`DrawnRecord.of`), which holds its configuration;
 * - the conformers of one compound a step split between its exits, by the exit and a conformer they still have in common.
 * A step is never put on another entry: where two would fit, or their number has changed, or nothing given fits - or what does lies off
 * the page, held in its set - the step leaves the slide, counted for the page to say (presenting/slideSteps `putInPlace`).
 */
import type { WorkspaceDocument } from "../document";
import { byItsAtoms, putInPlace, thingsGone, type PutInPlace } from "../presenting/slideSteps";
import type { DrawnRecord, Model, Molecule3D, Thing, WorkflowSet } from "../store/types";
import { refText } from "../../../../lib/chem/reference";
import { drawnHash, drawnHashUntied, recordKey, setMembers } from "./entries";
import { inputOf } from "./flow";
import { isHeld } from "./onPage";
import { framePlaces, moleculeTold, once } from "./sameEntry";

/** What a result says of itself at one level, as text: two that say the same are told apart by nothing there. None, it has nothing to say. */
type Says = () => string | undefined;
/**
 * One result a step gave: what names it on the page - nothing, where it is held off it; what it is `like`, cheaply told, which two of
 * one entry have in common; what it says at each level; and, a molecule's, its exit and where its atoms are in each frame.
 */
type Result = { names: Thing[]; like: string; says: Readonly<Record<Level, Says>>; frames?: { exit: string; places: () => string[] } };

/** The levels results are told at, the surest first (the file's header). */
const LEVELS = ["at", "alike", "from", "made", "is"] as const;
type Level = (typeof LEVELS)[number];
const none: Says = () => undefined;

function moleculeResult(m: Omit<Molecule3D, "id" | "at">, exit: string, names: Thing[]): Result {
  const { at, made, is, of } = moleculeTold(m);
  const alike = once(() => JSON.stringify({ ...m, id: 0, at: 0 }));
  return { names, like: `molecule ${of}`, says: { at, alike, from: none, made, is }, frames: { exit, places: once(() => framePlaces(m)) } };
}

/** What a result's record is of (`of`), as this version writes it where it is none of those `now` are of: the key a file of before has for the same structure (./entries `drawnHashUntied`). */
const ofNow = (of: string, model: Model, ids: readonly number[], now: ReadonlySet<string> | undefined): string =>
  !now || now.has(`structure ${of}`) || drawnHashUntied(model, ids) !== of ? of : (drawnHash(model, ids) ?? of);

/** A structure drawn: `came`, the lasting ids of those that come into its step - an id given it here, by its place among the results, tells no two of one compound apart. */
function drawnResult(model: Model, ids: readonly number[], record: DrawnRecord | undefined, came: () => ReadonlySet<string>, names: Thing[], now?: ReadonlySet<string>): Result {
  const of = record?.of != null ? ofNow(record.of, model, ids, now) : drawnHash(model, ids);
  const { id, ...rest } = record ?? {};
  const own = () => (id && came().has(id) ? id : "");
  const drawing = once(() => {
    const mine = new Set(ids);
    const atoms = model.atoms.filter((a) => mine.has(a.id));
    return atoms.map((a) => `${a.el}:${(a.x - atoms[0].x).toFixed(3)},${(a.y - atoms[0].y).toFixed(3)}`).join(";");
  });
  const at = () => (own() ? `${own()}|${recordKey(rest)}` : undefined);
  const alike = () => `${own()}|${recordKey(rest)}|${drawing()}`;
  // (its identity not known yet: told by nothing)
  const says = of === undefined ? { at: none, alike: none, from: none, made: none, is: none } : { at, alike, from: none, made: none, is: () => of };
  return { names, like: `structure ${of}`, says };
}

/** What a step's set holds, in its order: on the page, and off it (`WorkflowSet.collection`, `drawnCollection`). */
function resultsIn(doc: WorkspaceDocument, set: WorkflowSet, came: () => ReadonlySet<string>, now?: ReadonlySet<string>): Result[] {
  const own = setMembers(doc, set);
  const exit = set.made?.exit ?? "";
  const molecules = new Map((doc.molecules3d ?? []).map((m) => [m.id, m]));
  const pictures = new Map((doc.pictures ?? []).map((p) => [p.id, p]));
  return [
    ...own.structures.map((ids, i) => drawnResult(doc.model, ids, own.records[i], came, byItsAtoms(ids), now)),
    ...(set.drawnCollection ?? []).map((m) => drawnResult(m, m.atoms.map((a) => a.id), m.record, came, [], now)),
    ...own.molecules.map((id) => moleculeResult(molecules.get(id)!, exit, [{ thing: "molecule" as const, id }])),
    ...(set.collection ?? []).map((m) => moleculeResult(m, exit, [])),
    ...own.pictures.map((id): Result => {
      const e = pictures.get(id)!.entry;
      const alike = () => (e && !e.from ? JSON.stringify([e.at, e.made, e.is]) : undefined);
      return { names: [{ thing: "picture" as const, id }], like: "picture", says: { at: () => e?.at, alike, from: () => e?.from, made: () => e?.made, is: () => e?.is } };
    }),
  ];
}

/**
 * Each of `was`, all a step gave before, with the one of `now`, all it gives, that is the same entry: at each level, where what it says is
 * said by it alone, before and now - of those alike in every respect, by as many. The levels past the first asked of those `wanted`
 * alone, as they cost more. Each of `now` for one.
 */
function matched(was: readonly Result[], now: readonly Result[], wanted: (r: Result) => boolean): Map<Result, Result> {
  const by = new Map<Result, Result>();
  const taken = new Set<Result>();
  const pair = (r: Result, one: Result | undefined) => {
    if (!one || taken.has(one)) return;
    by.set(r, one);
    taken.add(one);
  };
  for (const level of LEVELS)
    for (const r of was) {
      const said = by.has(r) || (level !== "at" && !wanted(r)) ? undefined : r.says[level]();
      if (said === undefined) continue;
      const same = (x: Result) => x.like === r.like && x.says[level]() === said;
      const [before, after] = [was.filter(same), now.filter(same)];
      if (before.length === after.length && (level === "alike" || before.length === 1)) pair(r, after[before.indexOf(r)]);
    }
  // (of one compound's conformers, some out of one exit and some out of another: each exit's with the same exit's, by a conformer both
  //  have and no other has, before or now)
  const holders = (rs: readonly Result[]) => {
    const of = new Map<string, Result[]>();
    for (const r of rs) for (const p of new Set(r.frames?.places())) of.set(`${r.like}@${p}`, [...(of.get(`${r.like}@${p}`) ?? []), r]);
    return of;
  };
  const left = was.filter((r) => r.frames && !by.has(r) && wanted(r));
  const [before, after] = left.length ? [holders(was), holders(now)] : [];
  for (const r of left) {
    const shared = new Set(r.frames!.places().flatMap((p) => {
      const [a, b] = [before!.get(`${r.like}@${p}`), after!.get(`${r.like}@${p}`)];
      return a?.length === 1 && b?.length === 1 && b[0].frames!.exit === r.frames!.exit ? [b[0]] : [];
    }));
    if (shared.size === 1) pair(r, [...shared][0]);
  }
  return by;
}

/**
 * `doc` - made by an edit of `before`, and settled - with its slides' steps on a step's results on those that now stand for them,
 * where the edit ran a step again or took its results off the page into their set. As it was after any other edit: what the chemist
 * took away leaves the slides' steps as anything deleted does (`slideStepsSettled`).
 */
export function resultsInPlace(doc: WorkspaceDocument, before: WorkspaceDocument): WorkspaceDocument {
  if (doc.sets === before.sets && doc.steps === before.steps) return doc;
  const gone = thingsGone(doc, before);
  if (!gone.length) return doc;
  const ran = new Map((before.steps ?? []).map((s) => [s.id, s.ran]));
  const again = new Set((doc.steps ?? []).filter((s) => ran.has(s.id) && ran.get(s.id) !== s.ran).map((s) => s.id));
  const setNow = new Map((doc.sets ?? []).map((b) => [b.id, b]));
  const heldNow = (b: WorkflowSet) => setNow.has(b.id) && isHeld(doc, b) && !isHeld(before, b);
  const were = (before.sets ?? []).filter((b) => b.made && (again.has(b.made.step) || heldNow(b)));
  if (!were.length) return doc;
  return putInPlace(doc, () => {
    const lost = new Set(gone.map(refText));
    const pairs = new Map<string, PutInPlace>();
    for (const step of new Set(were.map((b) => b.made!.step))) {
      const came = once(() => {
        const input = inputOf(doc, step);
        return new Set([...(input?.records ?? []), ...(input?.held ?? []).map((m) => m.record)].flatMap((r) => r?.id ?? []));
      });
      const gave = (d: WorkspaceDocument, now?: ReadonlySet<string>) => (d.sets ?? []).filter((b) => b.made?.step === step).flatMap((b) => resultsIn(d, b, came, now));
      const gives = gave(doc);
      const wanted = (r: Result) => r.names.some((t) => lost.has(refText(t)));
      for (const [r, one] of matched(gave(before, new Set(gives.map((r) => r.like))), gives, wanted)) if (wanted(r)) for (const t of r.names) pairs.set(refText(t), { was: r.names, now: one.names });
    }
    // (what a step showed besides, gone with a result: words of its own under it, an arrow to it)
    return gone.map((t) => pairs.get(refText(t)) ?? { was: [t], now: [] });
  });
}
