/**
 * A conversation's search (docs/CONVERSATIONS.md, *Meno's tools*): among the
 * structures drawn in its scope, those that are the compound a SMILES names
 * - by Meno's identity - or that hold it - by Meno's own matcher
 * (lib/chem/substructure) - or in which a pattern, a SMARTS, is found (lib/chem/smarts). Meno's judgements both, so core's. A search that
 * stops at its limit says it could not tell for that structure, never "no".
 */
import { readSmarts, smartsErrorSaid, smartsSearch, smartsTarget, type Smarts } from "../../../../lib/chem/smarts";
import { holdsSubstructure } from "../../../../lib/chem/substructure";
import type { WorkspaceDocument } from "../document";
import type { identityInputOf } from "../chem/identityOf";
import { identitiesAsked, identityKnown } from "../chem/identityOff";
import type { Model } from "../store/types";
import { turn } from "../chem/smilesLaidOut";
import { structureInputOf } from "../workflow/entries";
import { drawnFromSmiles, smilesUnplaced } from "../utils/smilesDrawn";
import { SmilesError, smilesErrorSaid } from "../../../../lib/chem/smiles";
import { seenId, type InScope, type SeenId } from "./scope";

/** How many structures a search looks through; past that, how many it did not. */
export const SEARCH_MOST = 2000;

/**
 * How many steps a pattern is looked for in one structure of `atoms` atoms, in a search of the page: some times what an ordinary pattern takes
 * there, each of its atoms asked of each of the structure's (measured: search.test), and a bound for one made to be hard. The page's thread
 * is given back between parts of it.
 */
export const patternSteps = (atoms: number): number => 10_000 + 200 * atoms;
/** How many of them one atom may take in a pattern inside the pattern, where the thread is not given back: under a frame. */
const holdSteps = (atoms: number): number => 10_000 + 20 * atoms;
/** How long a search for a pattern goes on, in milliseconds, before the page's thread is given back: well under one frame. It paces the search alone: what is found hangs on the steps, never on the time. */
const SLICE_MS = 4;

export type Found = { found: SeenId[]; couldNotTell?: SeenId[]; notLookedAt?: number };

type Input = ReturnType<typeof identityInputOf>["input"];

/** A structure drawn alone: its atoms, and the bonds between them. */
function structureOf(d: WorkspaceDocument, ids: readonly number[]): Model {
  const mine = new Set(ids);
  return { atoms: d.model.atoms.filter((a) => mine.has(a.id)), bonds: d.model.bonds.filter((b) => mine.has(b.a) && mine.has(b.b)) };
}

/** Each of `structures` drawn alone, as `structureOf` has one: the page gone through once for them all, not once for each. */
function structuresApart(d: WorkspaceDocument, s: InScope, structures: readonly number[]): Map<number, Model> {
  const alone = new Map(structures.map((id) => [id, { atoms: [], bonds: [] } as Model]));
  const of = new Map(structures.flatMap((id) => s.structureAtoms.get(id)!.map((a) => [a, id] as const)));
  for (const a of d.model.atoms) alone.get(of.get(a.id)!)?.atoms.push(a);
  for (const b of d.model.bonds) if (of.get(b.a) === of.get(b.b)) alone.get(of.get(b.a)!)?.bonds.push(b);
  return alone;
}

/**
 * What a structure in scope asks of identity and of the matcher: as a record's key reads it (workflow/entries
 * `structureInputOf`) - a hydrogen bond drawn in it, an enol's own, no bond of it.
 */
const inputOf = (d: WorkspaceDocument, s: InScope, id: number): Input => structureInputOf(structureOf(d, s.structureAtoms.get(id)!)).input;

/** What a structure is, as "same" compares it: its identity, as the worker answered it (`searchAsked`); undefined where none came. */
const sameAs = (input: Input): string | undefined => {
  const found = identityKnown(input);
  return found?.late ? undefined : found?.text;
};

/** What `smiles` says, as a search asks it: the reader's own reading where it states how a centre's five or six donors stand, which the plain drawing of it would lose. */
const asked = (smiles: string): Input => {
  const { input } = smilesUnplaced(smiles);
  return input.shaped?.length ? input : structureInputOf(drawnFromSmiles(smiles)).input;
};

/**
 * The identities a "same" search reads - the SMILES's and each structure's in scope - asked of the worker first
 * (chem/identityOff), so that the search (`search`) works none out on the drawing thread.
 */
export async function searchAsked(d: WorkspaceDocument, s: InScope, smiles: string, how: "same" | "holds"): Promise<void> {
  if (how !== "same") return;
  let query: Input;
  try {
    query = asked(smiles);
  } catch {
    return;
  }
  await identitiesAsked([query, ...s.structure.slice(0, SEARCH_MOST).map((id) => inputOf(d, s, id))]);
}

/**
 * The structures in scope that are the compound `smiles` names (`same`) or
 * that hold it (`holds`). A SMILES Meno does not read is said to be one.
 */
export function search(d: WorkspaceDocument, s: InScope, smiles: string, how: "same" | "holds"): Found | { why: string } {
  let query: Input;
  try {
    query = asked(smiles);
  } catch (e) {
    return { why: e instanceof SmilesError ? smilesErrorSaid(e) : `Meno does not read ${JSON.stringify(smiles.slice(0, 80))} as a SMILES` };
  }
  const looked = s.structure.slice(0, SEARCH_MOST);
  const found: SeenId[] = [];
  const couldNotTell: SeenId[] = [];
  const queried = how === "same" ? sameAs(query) : undefined;
  for (const id of looked) {
    const target = inputOf(d, s, id);
    if (how === "same") {
      const text = queried && sameAs(target);
      if (!text) couldNotTell.push(seenId("structure", id));
      else if (text === queried) found.push(seenId("structure", id));
      continue;
    }
    const held = holdsSubstructure(query, target);
    if (held.found) found.push(seenId("structure", id));
    else if (!held.finished) couldNotTell.push(seenId("structure", id));
  }
  return answered(s, looked, found, couldNotTell);
}

/**
 * The structures in scope that the pattern `smarts` is found in, as they are drawn when it is asked: read once, and looked for in each
 * structure in turn, the page's thread given back between them. One whose search stops at its limit with no place found: it could not
 * tell. A SMARTS Meno does not read is said to be one, with where.
 */
export async function searchMatching(d: WorkspaceDocument, s: InScope, smarts: string): Promise<Found | { why: string }> {
  let pattern: Smarts;
  try {
    pattern = readSmarts(smarts);
  } catch (e) {
    return { why: smartsErrorSaid(e) };
  }
  const looked = s.structure.slice(0, SEARCH_MOST);
  const found: SeenId[] = [];
  const couldNotTell: SeenId[] = [];
  let since = performance.now();
  const pause = async () => {
    if (performance.now() - since <= SLICE_MS) return;
    await turn();
    since = performance.now();
  };
  const alone = structuresApart(d, s, looked);
  for (const id of looked) {
    await pause();
    const target = smartsTarget(structureInputOf(alone.get(id)!).input);
    await pause();
    const looking = smartsSearch(pattern, target, "first", patternSteps(target.atoms.length), holdSteps(target.atoms.length));
    let next = looking.next();
    while (!next.done) {
      await pause();
      next = looking.next();
    }
    const at = next.value;
    if (at.found.length) found.push(seenId("structure", id));
    else if (!at.finished) couldNotTell.push(seenId("structure", id));
  }
  return answered(s, looked, found, couldNotTell);
}

/** What a search answers: what it found, what it could not tell of, and how many it did not look at. */
const answered = (s: InScope, looked: readonly number[], found: SeenId[], couldNotTell: SeenId[]): Found => ({
  found,
  ...(couldNotTell.length ? { couldNotTell } : {}),
  ...(s.structure.length > looked.length ? { notLookedAt: s.structure.length - looked.length } : {}),
});
