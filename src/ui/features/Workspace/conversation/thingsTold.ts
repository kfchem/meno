/**
 * Which things of the page an answer tells of (docs/CONVERSATIONS.md, *The send log*): what a scope holds, by name, and those of them
 * that an answer or a refusal names - for the send log, and so that an answer is not sent again once one of them has left the scope.
 */
import { refText } from "../../../../lib/chem/reference";
import type { WorkspaceDocument } from "../document";
import { seenRelations } from "./deleteMoveTurn";
import { inScope, SEEN_KINDS, seenId, structureHolding, type InScope, type Scope } from "./scope";

/** What a scope holds, each thing by its name - an arrow on atoms and an orbital by their own too: each is read by it, and an orbital on no atom listed by it. */
export function namesSeen(d: WorkspaceDocument, s: InScope): Set<string> {
  return new Set([...SEEN_KINDS.flatMap((k) => s[k].map((id) => seenId(k, id) as string)), ...[...seenRelations(d, s).keys()].map((id) => refText({ thing: "relation", id }))]);
}

/**
 * The things of the page that an answer or its words tell of, as the scope holds them now, by name, each once: one named there, and the
 * structure of an atom or a bond named there. A thing named that is not there - what a deletion took away - is not among them.
 */
export function thingsTold(d: WorkspaceDocument, scope: Scope, answer: unknown): string[] {
  const named = JSON.stringify(answer ?? null).match(/\b[a-z]+:\d+\b/g);
  if (!named) return [];
  const s = inScope(d, scope);
  const seen = namesSeen(d, s);
  const bonds = new Map(d.model.bonds.map((b) => [b.id, b.a]));
  return [
    ...new Set(
      named.flatMap((name) => {
        if (seen.has(name)) return [name];
        const [kind, n] = name.split(":");
        const atom = kind === "bond" ? bonds.get(Number(n)) : kind === "atom" ? Number(n) : undefined;
        const id = atom === undefined ? undefined : structureHolding(s, atom);
        return id === undefined ? [] : [seenId("structure", id)];
      }),
    ),
  ];
}
