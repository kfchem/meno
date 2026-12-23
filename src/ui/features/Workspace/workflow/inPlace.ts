/**
 * What a step's results stand for on the slides (docs/PRESENTING.md, *Steps*): a step run again - or another of its runs shown, or
 * its pictures rendered again - takes away what it gave before and puts down what it gives now, on new ids; and a slide's step on
 * one of its results is on the one that stands for it now. Told by what each result is, never by its id alone:
 * - the same entry: a structure drawn with the lasting id it had (`DrawnRecord.id`), a picture of the same name - the step's own, by
 *   the place of the entry it is of;
 * - the same compound: the same structure drawn (`DrawnRecord.of`), or the same molecule in 3D - what it was made from, its name, its
 *   atoms and bonds - the first with the first, the second with the second, whichever exit it now comes out of;
 * - and where an exit gives as many as before, any other by its place among them: its input was corrected, say.
 * What nothing stands for - fewer results, a table or nothing in their place, or results no longer laid out on the page, held in
 * their set - leaves the steps, counted for the page to say (presenting/slideSteps `putInPlace`).
 */
import type { WorkspaceDocument } from "../document";
import { byItsAtoms, putInPlace, thingsGone, type PutInPlace } from "../presenting/slideSteps";
import type { Molecule3D, Thing, WorkflowSet } from "../store/types";
import { refText } from "../../../../lib/chem/reference";
import { setMembers } from "./entries";
import { isHeld } from "./onPage";

/** One result on the page: all that names it, and what it is said to be, the surest first. */
type Result = { names: Thing[]; is: readonly (string | undefined)[]; at: string };

/** What a molecule in 3D is: its atoms' elements and its bonds. */
const graphOf = (m: Pick<Molecule3D, "atoms" | "bonds">): string => `${m.atoms.map((a) => a.el).join(",")}|${m.bonds.map((b) => `${b.a1}-${b.a2}`).join(",")}`;

/** What a set holds on the page, in its order, each with its place in the exit it came out of. */
function resultsIn(doc: WorkspaceDocument, set: WorkflowSet): Result[] {
  const own = setMembers(doc, set);
  const molecules = new Map((doc.molecules3d ?? []).map((m) => [m.id, m]));
  const pictures = new Map((doc.pictures ?? []).map((p) => [p.id, p]));
  const out: Omit<Result, "at">[] = [
    ...own.structures.map((ids, i) => ({ names: byItsAtoms(ids), is: [own.records[i]?.id, own.records[i]?.of] })),
    ...own.molecules.map((id) => {
      const m = molecules.get(id)!;
      const graph = graphOf(m);
      return { names: [{ thing: "molecule" as const, id }], is: [m.madeOf && `${m.madeOf.join(" ")}|${m.name ?? ""}|${graph}`, `${m.name ?? ""}|${graph}`, graph] };
    }),
    ...own.pictures.map((id) => ({ names: [{ thing: "picture" as const, id }], is: [pictures.get(id)!.name] })),
  ];
  return out.map((r, i) => ({ ...r, at: `${set.made?.exit} ${i} of ${out.length}` }));
}

/** Each of `was` with the one of `now` that stands for it, none where nothing does: by what they are said to be, the surest first, then by their place. Each of `now` for one alone. */
function matched(was: readonly Result[], now: readonly Result[]): Map<Result, Result> {
  const by = new Map<Result, Result>();
  const taken = new Set<Result>();
  const says = [0, 1, 2].map((k) => (r: Result) => r.is[k]);
  for (const say of [...says, (r: Result) => r.at]) {
    const left = new Map<string, Result[]>();
    for (const r of now) if (!taken.has(r) && say(r) !== undefined) left.set(say(r)!, [...(left.get(say(r)!) ?? []), r]);
    for (const r of was) {
      const one = by.has(r) || say(r) === undefined ? undefined : left.get(say(r)!)?.shift();
      if (!one) continue;
      by.set(r, one);
      taken.add(one);
    }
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
    const there = new Set(before.model.atoms.map((a) => a.id));
    const old = new Set([...(before.molecules3d ?? []).map((m) => `molecule:${m.id}`), ...(before.pictures ?? []).map((p) => `picture:${p.id}`)]);
    const had = (r: Result) => r.names.some((t) => ("structure" in t ? there.has(t.structure) : old.has(refText(t))));
    const pairs = new Map<string, PutInPlace>();
    for (const step of new Set(were.map((b) => b.made!.step))) {
      const was = were.filter((b) => b.made!.step === step).flatMap((b) => resultsIn(before, b));
      const now = (doc.sets ?? []).filter((b) => b.made?.step === step).flatMap((b) => resultsIn(doc, b));
      for (const [r, one] of matched(was, now.filter((x) => !had(x)))) for (const t of r.names) pairs.set(refText(t), { was: r.names, now: one.names });
    }
    // (what a step showed besides, gone with a result: words of its own under it, an arrow to it)
    return gone.map((t) => pairs.get(refText(t)) ?? { was: [t], now: [] });
  });
}
