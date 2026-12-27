/**
 * The records an SD file has of what is drawn (docs/FILE-IO.md, *An SD file of a workflow's structures drawn*): one for each structure a
 * set holds, a salt's ions together (workflow/entries `setMembers`); one for each record of a stack of drawings; one for a loose structure
 * with text of its own; and the rest of the drawing, one. Read here alone: for the file as it is written (../fileActions
 * `structureFileText`), and for how many records the card says it will have.
 */
import { fragmentOf } from "../chem/cleanUp";
import { structuresOf } from "../chem/pieces";
import { structuresTogether } from "../chem/saltsDrawn";
import type { Drawn, DrawnRecord, EditorState, Model } from "../store/types";
import { membersKept, recordNow, type Page } from "../workflow/entries";
import type { FlowParts } from "../workflow/parts";
import { recordDrawings } from "./stacks";

/** A structure of a set as its record is written of it: on the page, by its atoms' ids, or held off it. */
export type InSet = { ids: number[]; record: DrawnRecord } | { model: Model; record: DrawnRecord };

/** A workflow's parts as a file is written of them: each of its sets with every structure drawn it holds on the page (`carried`), with the record it has of it, or none. */
export function setsWhole(flow: FlowParts, page: Page & Pick<EditorState, "sets">): FlowParts {
  const sets = flow.sets.map((set) => {
    const own = page.sets.find((b) => b.id === set.id);
    if (!own) return set;
    const { structures, records } = membersKept(page, own);
    return structures.length ? { ...set, carried: structures.map((structure, i) => ({ structure, record: records[i] ?? {} })) } : set;
  });
  return { ...flow, sets };
}

/** The structures of the sets of what is written (`setRecordsOf`), each with its record as it was given. */
function inSetsOf(drawn: Drawn, drawing: Model): InSet[] {
  const here = new Set(drawing.atoms.map((a) => a.id));
  const seen = new Set<number>();
  return (drawn.flow?.sets ?? []).flatMap((set): InSet[] => [
    ...(set.carried ?? []).flatMap((c) => {
      if (!c.structure.length || !c.structure.every((id) => here.has(id) && !seen.has(id))) return [];
      c.structure.forEach((id) => seen.add(id));
      return [{ ids: c.structure, record: c.record }];
    }),
    ...(drawn.held?.[set.id] ?? []).map(({ record, ...model }) => ({ model, record: record ?? {} })),
  ]);
}

/**
 * The structures drawn that the sets of what is written hold (`setsWhole`; a set pasted, by the records it carries: workflow/parts
 * `partsOf`), each once, in its set's order - its record as its structure stands now (workflow/entries `recordNow`: edited since it was
 * given, its properties and state taken away, said so); only those whose atoms are all among `drawing`'s. After them, each set's
 * structures it holds off the page (`Drawn.held`), in its order, each with its own record: holding is for the page alone, and every one
 * of them is written.
 */
export function setRecordsOf(drawn: Drawn, drawing: Model): InSet[] {
  return inSetsOf(drawn, drawing).map((r) =>
    "ids" in r ? { ids: r.ids, record: recordNow(r.record, drawing, r.ids) ?? {} } : { model: r.model, record: recordNow(r.record, r.model, r.model.atoms.map((a) => a.id)) ?? {} },
  );
}

/** What is drawn in no set and no stack (`loose`, without the atoms `taken`): each structure with text of its own (`worded`, by an atom), and the rest, which is one record. */
export function looseApart(loose: Model, taken: ReadonlySet<number>, worded: ReadonlySet<number>): { rest: Model; own: Set<number>[]; others: Model } {
  const without = (m: Model, ids: ReadonlySet<number>): Model => (ids.size ? { ...m, atoms: m.atoms.filter((a) => !ids.has(a.id)), bonds: m.bonds.filter((b) => !ids.has(b.a) && !ids.has(b.b)) } : m);
  const rest = without(loose, taken);
  const own: Set<number>[] = [];
  const owned = new Set<number>();
  for (const a of rest.atoms) {
    if (!worded.has(a.id) || owned.has(a.id)) continue;
    const ids = fragmentOf(rest, a.id);
    own.push(ids);
    for (const id of ids) owned.add(id);
  }
  return { rest, own, others: without(rest, owned) };
}

/** The atoms that text of their structure's own is tied to, which an SD file writes as its record's Caption. */
export const wordedAtoms = (drawn: Pick<Drawn, "captions">): Set<number> => new Set((drawn.captions ?? []).flatMap((c) => (c.of && "atom" in c.of && c.text.trim() ? [c.of.atom] : [])));

/**
 * The title of each record of an SD file named `title`, first to last: the name of its own it has (`own`), and each that has none that of
 * the file with its place in it - one count over all of them, so that the file opened again as a stack reads "4 / 6 name 4". Where another's
 * own name is that already (a structure a step numbered 4), the file's name alone, and once that is taken too, counted on from the last. A
 * file of one record has no count.
 */
export function recordTitles(title: string, own: readonly (string | undefined)[]): string[] {
  const taken = new Set(own);
  let last = own.length;
  return own.map((name, k) => {
    if (name !== undefined) return name;
    if (own.length === 1) return title;
    let named = `${title} ${k + 1}`;
    if (taken.has(named)) named = title;
    while (taken.has(named)) named = `${title} ${++last}`;
    taken.add(named);
    return named;
  });
}

/** How many records an SD file has: of what is drawn, of structures a set holds off the page, and of molecules in 3D - in the frame each shows, or in every one; and how many structures drawn in no set are one record together. */
type Counted = { drawn: number; held: number; shown: number; frames: number; together: number };
const counted = new WeakMap<Drawn, Counted>();

function countOf(drawn: Drawn): Counted {
  const { loose, stacked } = recordDrawings(drawn);
  const inSets = inSetsOf(drawn, loose);
  const { own, others } = looseApart(loose, new Set(inSets.flatMap((r) => ("ids" in r ? r.ids : []))), wordedAtoms(drawn));
  const pieces = structuresOf(others);
  const together = pieces.length - structuresTogether({ model: others, arrows: drawn.arrows, pluses: drawn.pluses }, pieces).one.reduce((n, g) => n + g.length - 1, 0);
  const solids = drawn.molecules3d ?? [];
  return {
    drawn: (together ? 1 : 0) + own.length + inSets.length + stacked.length,
    held: inSets.filter((r) => "model" in r).length,
    shown: solids.length,
    frames: solids.reduce((n, m) => n + framesWritten(m), 0),
    together,
  };
}

/** How many of a molecule in 3D's frames a file of every frame has: its first, and each other that has a place for every atom. */
export const framesWritten = (m: { atoms: readonly unknown[]; frames?: readonly (readonly number[])[] }): number => 1 + (m.frames ?? []).filter((f) => f.length === 3 * m.atoms.length).length;

/**
 * How many records the SD file of what is chosen (`part`) will have, as Export's card says it - where it is of more than one structure:
 * those a set holds off the page among them, and the structures in no set that are one record together. Counted once for each part
 * chosen, of what is written of it (`written`).
 */
export function sdRecordsSaid(part: Drawn, written: () => Drawn, everyFrame: boolean): string[] {
  let of = counted.get(part);
  if (!of) counted.set(part, (of = countOf(written())));
  const n = of.drawn + (everyFrame ? of.frames : of.shown);
  if (n < 2 && of.together < 2) return [];
  const many = (k: number) => k.toLocaleString("en-US");
  const records = n === 1 ? "1 record" : `${many(n)} records`;
  const held = of.held ? `, ${many(of.held)} of ${of.held === 1 ? "a structure" : "structures"} held off the page` : "";
  const together = of.together < 2 ? "" : n === 1 ? `, the ${many(of.together)} structures together in it` : `, the ${many(of.together)} structures in no set together in one`;
  return [`${records} in the SD file${held}${together}.${together ? " In a set, each has a record of its own." : ""}`];
}
