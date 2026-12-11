/**
 * Which of the two H's on an atom each drawn H asked about is - pro-R or pro-S (lib/chem/hydrogenSaid) - by Meno's own CIP, read as
 * the page's R and S are read (chem/cipMarks): the H raised to deuterium on the drawing, the structure it is in read again - its
 * wedges, its labels drawn out - and the atom the H is on asked for its R or S. Split as the page's R and S are, so that the CIP runs
 * off the drawing's thread (chem/cipRun `hydrogensSaidAsked`): `hydrogenJobsOf` reads the drawing into plain data here,
 * `hydrogensSaidFrom` puts the answers back on the H's by id.
 */
import { hydrogenSaidOf, pairedOn, RAISED_TO, type HydrogenSaid } from "../../../../lib/chem/hydrogenSaid";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import type { Model } from "../store/types";
import { cipAnswersOf, cipJobsOf, type CipAnswer, type CipJob } from "./cipMarks";
import { fragmentsHolding } from "./cleanUp";
import { keepsAny, keptFrom } from "../configuration/kept";
import { readingOf } from "../configuration/changes";

/** One H asked about, by its id, and the structure it is in, read with it raised, its atom the one centre asked for. */
export type HydrogenJob = { h: number; job: CipJob };

/**
 * For each of the H's `ids` of `model` that is a plain H drawn on one bond - no mass number of its own, no charge - the structure it is
 * in read for the CIP with that H raised to deuterium, the atom it is on asked for its R or S (chem/cipMarks `cipJobsOf`). Any other
 * id is passed over.
 */
export function hydrogenJobsOf(model: Model, ids: Iterable<number>): HydrogenJob[] {
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const out: HydrogenJob[] = [];
  for (const id of new Set(ids)) {
    const it = byId.get(id);
    if (!it || it.el !== "H" || it.isotope || it.charge || it.radical) continue;
    const bonds = model.bonds.filter((b) => (b.a === id || b.b === id) && ofTheStructure(b));
    if (bonds.length !== 1 || bonds[0].order !== 1) continue;
    const on = bonds[0].a === id ? bonds[0].b : bonds[0].a;
    const raised: Model = { ...model, atoms: model.atoms.map((a) => (a.id === id ? { ...a, isotope: RAISED_TO } : a)) };
    const jobs = cipJobsOf(keptAt(raised, on), { atoms: [on], bonds: [] });
    if (jobs.length !== 1 || jobs[0].centres.length !== 1) continue;
    out.push({ h: id, job: jobs[0] });
  }
  return out;
}

/**
 * `raised` - a drawing with one H raised to deuterium - with what it keeps of its atom `on` (configuration/kept) as the drawing's watch
 * would keep it now (configuration/watch: `keptFrom` of its reading): where a structure keeps its configuration, its readers take what
 * is kept, and what was kept of the atom before - no centre, its two H's alike - is no longer what its marks say. Every other atom and
 * bond keeps what it keeps. `raised` itself where its structure keeps nothing: its marks are read.
 */
function keptAt(raised: Model, on: number): Model {
  const [ids] = fragmentsHolding(raised, [on]);
  if (!ids) return raised;
  const part: Model = { atoms: raised.atoms.filter((a) => ids.has(a.id)), bonds: raised.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) };
  if (!keepsAny(part)) return raised;
  const now = keptFrom(part, readingOf(part)).atoms.get(on);
  return {
    ...raised,
    atoms: raised.atoms.map((a) => {
      if (a.id !== on) return a;
      const { config: _was, ...rest } = a;
      return now ? { ...rest, config: now } : rest;
    }),
  };
}

/**
 * Which of two H's each H asked about is, from the CIP's answers to its job (`cipAnswersOf`, in the order of `asked`): only where it
 * was one of two plain H's on its atom (lib/chem/hydrogenSaid `pairedOn`) and the atom, with it raised, is a centre the drawing says.
 */
export function hydrogensSaidFrom(asked: readonly HydrogenJob[], answers: readonly (readonly CipAnswer[])[]): Map<number, HydrogenSaid> {
  const out = new Map<number, HydrogenSaid>();
  asked.forEach(({ h, job }, k) => {
    const { input, centres } = job;
    const on = centres[0].at;
    // (the H raised, by its place in the structure read: the one H of mass 2 on the atom asked for)
    const raised = input.bonds
      .flatMap((b) => (b.a === on ? [b.b] : b.b === on ? [b.a] : []))
      .filter((x) => input.atoms[x].el === "H" && input.atoms[x].isotope === RAISED_TO);
    if (raised.length !== 1 || pairedOn(input, raised[0]) !== on) return;
    const r = answers[k]?.[0];
    const said = hydrogenSaidOf(r && "label" in r ? r : undefined);
    if (said) out.set(h, said);
  });
  return out;
}

/** Which of two H's each of the H's `ids` of `model` is, worked out here: for tests, and where there are no workers. */
export function hydrogensSaidOf(model: Model, ids: Iterable<number>): Map<number, HydrogenSaid> {
  const asked = hydrogenJobsOf(model, ids);
  return hydrogensSaidFrom(
    asked,
    asked.map((x) => cipAnswersOf(x.job)),
  );
}
