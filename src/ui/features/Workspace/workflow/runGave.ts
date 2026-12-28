/**
 * What a run of a step gives, in one place (docs/WORKFLOWS.md, *Earlier
 * runs*): what each of its exits' sets holds, read off the page as a run
 * kept keeps it, whatever kind of thing it is - molecules in 3D, structures
 * drawn, a table, a number, a chart or an energy diagram, pictures - and
 * what of it every other place asks: its molecules, its drawings, its
 * pictures, how it is said in words. Each is a table over every kind of
 * thing a set may hold (kinds `SetHolds`), so that one more kind is one
 * the types ask for here. Put back on the page by workflow/run
 * (`placeResults`).
 */
import type { WorkspaceDocument } from "../document";
import type { DrawnModel, ExitKept, PictureKept, RunKeptResults, StepRunKept, WorkflowSet, WorkflowStep } from "../store/types";
import { drawnEntries, entriesIn, holdsOf, setMembers, setMolecules, stableJson, type DrawnEntry } from "./entries";
import { resultOf } from "./flow";
import { asideExit, exitsOf, isSetKind, ONE_EXIT, restHolds, type Holds3D, type SetHolds, type StepKind } from "./kinds";
import { REPEAT_OUT } from "./repeat";
import { renumbered } from "../utils/renumbered";

/** A molecule in 3D as a run keeps it: without its id and its place on the page. */
export type RunMolecule = RunKeptResults["molecules"][number];
/** What a run gave by exit, in the order it is put down: each exit's id, and what it held. */
export type ByExit = readonly (readonly [exit: string, kept: ExitKept])[];

/** A structure drawn as a run gives it and keeps it: the drawing, with its record where it has one. */
export const drawnModel = (e: DrawnEntry): DrawnModel => ({ ...e.drawn, ...(e.record ? { record: e.record } : {}) });

// ---- off the page ----

const unreadOf = (set: WorkflowSet) => (set.unread ? { unread: set.unread } : {});
/** Molecules in 3D: the set's own, where it holds them itself, else those on the page. */
const read3D = (holds: Holds3D) => (doc: WorkspaceDocument, set: WorkflowSet): ExitKept => ({ holds, molecules: set.collection ?? setMolecules(doc, set).map(({ id: _id, at: _at, superposed: _with, ...m }) => m), ...unreadOf(set) });

/** How each kind of thing a set holds is read as a run kept keeps it. */
const READ: Record<SetHolds, (doc: WorkspaceDocument, set: WorkflowSet) => ExitKept> = {
  molecules: read3D("molecules"),
  conformers: read3D("conformers"),
  // (each structure as it is drawn now: moved, or an atom changed by hand since, as it is - those on the page, then those the set holds off it, as it holds them)
  structures: (doc, set) => {
    const on = setMembers(doc, set);
    return { holds: "structures", drawn: [...drawnEntries(doc.model, on.structures, on.records).map(drawnModel), ...(set.drawnCollection ?? [])], ...(set.core ? { core: set.core } : {}), ...unreadOf(set) };
  },
  table: (_doc, set) => ({ holds: "table", ...(set.table ? { table: set.table } : {}) }),
  number: (_doc, set) => ({ holds: "number", ...(set.number ? { number: set.number } : {}) }),
  chart: (_doc, set) => ({ holds: "chart", ...(set.chart ? { chart: set.chart } : {}) }),
  pictures: (doc, set) => {
    const on = new Map((doc.pictures ?? []).map((p) => [p.id, p]));
    return { holds: "pictures", pictures: setMembers(doc, set).pictures.map((id) => (({ id: _id, x: _x, y: _y, ...p }): PictureKept => p)(on.get(id)!)) };
  },
};

/**
 * What an exit's set holds now, as a run kept keeps it: the kind of thing
 * its step's run said it made - or, its step pasted and not run here, the
 * kind that lies in it. None where the exit has no set, or its step has not
 * run and nothing lies in it.
 */
export function exitHeld(doc: WorkspaceDocument, set: WorkflowSet | undefined): ExitKept | undefined {
  if (!set) return undefined;
  if (set.made?.holds) return READ[set.made.holds](doc, set);
  const on = setMembers(doc, set);
  const kept = READ[on.pictures.length && !on.structures.length && !on.molecules.length ? "pictures" : holdsOf(doc, set)](doc, set);
  return countIn(kept) ? kept : undefined;
}

/** What every exit of a step holds now (`exitHeld`), in their order - `was` in place of what those it names hold: a Repeat's *This pass*, as it was before its passes began. */
export const heldByExit = (doc: WorkspaceDocument, step: WorkflowStep, was: Readonly<Record<string, ExitKept | undefined>> = {}): ByExit =>
  exitsOf(step.kind).flatMap(({ id }) => {
    const kept = id in was ? was[id] : exitHeld(doc, resultOf(doc, step.id, id));
    return kept ? [[id, kept] as const] : [];
  });

// ---- as a run keeps it ----

/**
 * What a run gave, by exit (`ByExit`), as it is kept (store/types
 * `RunKeptResults`): what its first exit's entries are and what it set
 * aside where they have always been, for a version that reads those alone;
 * all else by its exit. None where no exit held anything.
 */
export function resultsByExit(kind: StepKind, given: ByExit): RunKeptResults | undefined {
  if (!given.length) return undefined;
  const aside = asideExit(kind)?.id;
  const out: RunKeptResults = { molecules: [], rest: [] };
  const more: Record<string, ExitKept> = {};
  for (const [exit, kept] of given) {
    const unread = "unread" in kept ? kept.unread : undefined;
    if (exit === ONE_EXIT && isSetKind(kept.holds)) {
      out.holds = kept.holds;
      if (unread) out.unread = unread;
      if (kept.holds === "structures") out.drawn = { made: kept.drawn, rest: [], ...(kept.core ? { core: kept.core } : {}) };
      else if ("molecules" in kept) out.molecules = kept.molecules;
    } else if (exit === aside && out.holds && kept.holds === "structures") {
      out.drawn = { made: [], ...out.drawn, rest: kept.drawn };
      if (unread) out.restUnread = unread;
    } else if (exit === aside && out.holds && "molecules" in kept && kept.holds === restHolds(kind, out.holds)) {
      out.rest = kept.molecules;
      if (unread) out.restUnread = unread;
    } else more[exit] = kept;
  }
  return Object.keys(more).length ? { ...out, more } : out;
}

/** What a run gave, by exit, as `resultsByExit` keeps it: its first exit's, what it set aside - none, saying so, where it says none - and all else. */
export function keptByExit(kind: StepKind, results: RunKeptResults | undefined): ByExit {
  if (!results) return [];
  const { molecules, rest, holds, unread, restUnread, drawn, more = {} } = results;
  const aside = asideExit(kind)?.id;
  const n = unread ? { unread } : {};
  const restN = restUnread ? { unread: restUnread } : {};
  const core = drawn?.core ? { core: drawn.core } : {};
  const first: ByExit = !holds ? [] : [[ONE_EXIT, holds === "structures" ? { holds, drawn: drawn?.made ?? [], ...core, ...n } : { holds, molecules, ...n }]];
  // (structures drawn a step could not make in 3D - Conformers' - beside the molecules it made: as they came)
  const second = (): ExitKept => (holds === "structures" || drawn?.rest.length ? { holds: "structures", drawn: drawn?.rest ?? [], ...core, ...restN } : { holds: restHolds(kind, holds!) as Holds3D, molecules: rest, ...restN });
  return [...first, ...(holds && aside && !more[aside] ? [[aside, second()] as const] : []), ...Object.entries(more)];
}

/** Everything a run gave, whatever its exit: what those that ask only for its molecules, its drawings or its pictures go through. */
const everyExit = (r: RunKeptResults): ExitKept[] => Object.values(r.more ?? {});
/** The molecules in 3D a run gave, in the order they are put down (`keptByExit`). */
export const moleculesKept = (r: RunKeptResults): RunMolecule[] => [...r.molecules, ...r.rest, ...everyExit(r).flatMap((k) => ("molecules" in k ? k.molecules : []))];
/** The structures drawn a run gave. */
export const drawnKept = (r: RunKeptResults): DrawnModel[] => [...(r.drawn?.made ?? []), ...(r.drawn?.rest ?? []), ...everyExit(r).flatMap((k) => ("drawn" in k ? k.drawn : []))];
/** The molecules the runs steps keep gave: what a workspace's file keeps the outputs of, as it does those of the molecules on the page. */
export const runMolecules = (steps: readonly Pick<WorkflowStep, "runs">[] | undefined): RunMolecule[] => (steps ?? []).flatMap((s) => (s.runs ?? []).flatMap((r) => (r.results ? moleculesKept(r.results) : [])));
/** The pictures the runs steps keep gave: what a workspace's file keeps the bytes of, as it does the page's. */
export const picturesKept = (steps: readonly Pick<WorkflowStep, "runs">[] | undefined): PictureKept[] =>
  (steps ?? []).flatMap((s) => (s.runs ?? []).flatMap((r) => (r.results ? everyExit(r.results).flatMap((k) => ("pictures" in k ? k.pictures : [])) : [])));

/** What a run gave with each of its molecules, drawings and pictures as `to` makes them - a picture it makes none of left out, and counted with those that did not read. */
export function keptAs(r: RunKeptResults, to: { molecule: (m: RunMolecule) => RunMolecule; drawn: (m: DrawnModel) => DrawnModel; picture: (p: PictureKept) => PictureKept | null }): RunKeptResults {
  const exit = (k: ExitKept): ExitKept => {
    if ("molecules" in k) return { ...k, molecules: k.molecules.map(to.molecule) };
    if ("drawn" in k) return { ...k, drawn: k.drawn.map(to.drawn) };
    if (!("pictures" in k)) return k;
    const pictures = k.pictures.flatMap((p) => to.picture(p) ?? []);
    const unread = (k.unread ?? 0) + k.pictures.length - pictures.length;
    return { ...k, pictures, ...(unread ? { unread } : {}) };
  };
  return {
    ...r,
    molecules: r.molecules.map(to.molecule),
    rest: r.rest.map(to.molecule),
    ...(r.drawn ? { drawn: { ...r.drawn, made: r.drawn.made.map(to.drawn), rest: r.drawn.rest.map(to.drawn) } } : {}),
    ...(r.more ? { more: Object.fromEntries(Object.entries(r.more).map(([id, k]) => [id, exit(k)])) } : {}),
  };
}

/** How many things a run gave did not read from its file, whatever its exit. */
export const unreadIn = (r: RunKeptResults | undefined): number => (r ? (r.unread ?? 0) + (r.restUnread ?? 0) + everyExit(r).reduce((n, k) => n + (("unread" in k && k.unread) || 0), 0) : 0);

// ---- in words ----

/** How each kind of thing is counted and called, one and many. */
const SAID: Record<SetHolds, { count: (k: ExitKept) => number; one: string; many: string }> = {
  molecules: { count: (k) => ("molecules" in k ? k.molecules.length : 0), one: "molecule", many: "molecules" },
  conformers: { count: (k) => ("molecules" in k ? k.molecules.reduce((n, m) => n + entriesIn(m), 0) : 0), one: "conformer", many: "conformers" },
  structures: { count: (k) => ("drawn" in k ? k.drawn.length : 0), one: "structure", many: "structures" },
  table: { count: (k) => ("table" in k && k.table ? 1 : 0), one: "table", many: "tables" },
  number: { count: (k) => ("number" in k && k.number ? 1 : 0), one: "number", many: "numbers" },
  chart: { count: (k) => ("chart" in k && k.chart ? 1 : 0), one: "chart", many: "charts" },
  pictures: { count: (k) => ("pictures" in k ? k.pictures.length : 0), one: "picture", many: "pictures" },
};

/** How many things an exit held: conformers each, a chart, a table or a number one. */
export const countIn = (k: ExitKept): number => SAID[k.holds].count(k);

/** What a run gave, counted by what each thing is called, in the order its exits give them: "4 molecules", "1 table"; of a Repeat what left by *Out*, not the pass it ended on. */
export function countedIn(run: Pick<StepRunKept, "kind" | "results">): { n: number; name: string }[] {
  const all = keptByExit(run.kind, run.results);
  const gave = run.kind === "repeat" && all.some(([exit]) => exit === REPEAT_OUT) ? all.filter(([exit]) => exit === REPEAT_OUT) : all;
  // (one word for all molecules in 3D of a run: what it set aside of conformers it chose among counted with the molecules it chose)
  const lead = gave.find(([, k]) => k.holds === "molecules" || k.holds === "conformers")?.[1].holds;
  const by = new Map<SetHolds, number>();
  for (const [, k] of gave) {
    const as = lead && "molecules" in k ? lead : k.holds;
    by.set(as, (by.get(as) ?? 0) + SAID[as].count(k));
  }
  return [...by].filter(([, n]) => n).map(([h, n]) => ({ n, name: n === 1 ? SAID[h].one : SAID[h].many }));
}

// ---- told alike ----

/** How finely places are told apart: an atom moved by less than one part in this of the page's unit is where it was. */
const NEAR = 1e4;

/** A structure drawn as one key: the same wherever it lies on the page and whatever its ids; another where an atom of it was moved, or anything of it changed. */
function drawnAlike({ record, ...drawn }: DrawnModel): string {
  const { atoms, bonds } = renumbered(drawn, { id: 1, joined: 1, stack: 1 }).model;
  const near = (v: number, from: number) => Math.round((v - from) * NEAR);
  return stableJson({
    // (the configurations its atoms and bonds state are read off it anew: `config`)
    atoms: atoms.map(({ config: _c, x, y, ...a }) => ({ ...a, x: near(x, atoms[0].x), y: near(y, atoms[0].y) })),
    bonds: bonds.map(({ config: _c, ...b }) => b),
    properties: record?.properties,
  });
}

/** What an exit held as one key: the same for two that hold the same things, in whatever order, wherever they lie on the page, and whatever drawing they are tied to. */
function exitKey(k: ExitKept): string {
  if ("molecules" in k) return k.molecules.map(({ drawnFrom: _f, drawnAs: _a, ...m }) => stableJson(m)).sort().join("\n");
  if ("drawn" in k) return k.drawn.map(drawnAlike).sort().join("\n");
  if ("pictures" in k) return k.pictures.map(stableJson).sort().join("\n");
  // (a number says which step worked it out: the step's own, whichever copy of it)
  return stableJson("number" in k && k.number ? { ...k.number, by: { ...k.number.by, step: undefined } } : k);
}

/** Whether a run kept holds all that `now` does, each exit's as it is there: nothing of it lost with the sets it lies in. */
export function runHolds(run: Pick<StepRunKept, "results">, kind: StepKind, now: ByExit): boolean {
  const had = new Map(keptByExit(kind, run.results));
  return now.every(([exit, k]) => !countIn(k) || (had.has(exit) && had.get(exit)!.holds === k.holds && exitKey(had.get(exit)!) === exitKey(k)));
}
