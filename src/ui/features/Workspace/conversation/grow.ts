/**
 * A conversation's `grow` (docs/CONVERSATIONS.md, *To grow a group or a ring*): a group or a ring added at one place of a structure in
 * its scope - an atom, or a bond - by the one call Quick Add's field makes when the person types the same text there (utils/grow):
 * the same reading, the same checks in the same words, the same edit through the same page calls, as one step of the turn's change
 * set. Nothing of the field's own is held here: only the names, the scope, and the answer.
 */
import { readRef, refText } from "../../../../lib/chem/reference";
import type { WorkspaceDocument } from "../document";
import { grow, ONLY_RINGS_FUSE, putGrown, type GrowEdit, type GrowOn } from "../utils/grow";
import { no, readsOtherwise, readHolding, type Changed, type PageCalls, type Planned } from "./change";
import { withArrowsGone } from "./deleteMoveTurn";
import { OUTSIDE_TOO } from "./reach";
import { asSentence } from "./said";
import { inScope, NOT_A_NAME, seenId, structureHolding, type Scope } from "./scope";
import { NO_SUCH, structureRead } from "./tools";
import { triedNow } from "../../../tried";

/** How a model is shown `grow` called. */
export const GROW_EXAMPLE = '{"command": "grow", "id": "atom:12", "group": "Ph"}';

/** What may be grown, as the person types it in the Space-twice field: said where what was given is none of it. */
export const GROUP_KINDS = 'a group by its label (Me, Et, Ph, OMe, Boc, CO2Et), an element (Cl), a ring\'s size from 3 to 20 (6), or a SMILES with one star where it is joined, as {"group": "*C(=O)C"}';

/** A grow planned: the atom or bond it is on, by its name; an atom of the structure it grows; the edit to make. */
export type GrowPlan = { name: string; on: GrowOn; at: number; edit: GrowEdit };

/**
 * `grow` checked against the page and the scope as they are now: an atom or a bond of a structure in scope - an atom's drawn H's
 * are none - and what grows on it, as the field reads it typed there (utils/grow `grow`). Refused in the field's own words where the
 * field refuses it; and where a ring fused would close on an atom outside the conversation's reach.
 */
export function planGrow(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<GrowPlan> {
  const name = String(args.id);
  const asked = readRef(name);
  if ("problem" in asked) return no(NOT_A_NAME, asSentence(asked.problem), GROW_EXAMPLE);
  const r = asked.ref;
  const s = inScope(page, scope);
  const held = (atom: number) => structureHolding(s, atom) !== undefined;
  let on: GrowOn;
  let at: number;
  if ("bond" in r) {
    const bond = page.model.bonds.find((b) => b.id === r.bond);
    if (!bond || !held(bond.a) || !held(bond.b)) return { ok: false, why: NO_SUCH };
    on = { bond: bond.id };
    at = bond.a;
  } else if ("atom" in r && !r.h) {
    const atom = page.model.atoms.find((a) => a.id === r.atom);
    if (!atom || !held(atom.id)) return { ok: false, why: NO_SUCH };
    on = { atom: atom.id };
    at = atom.id;
  } else return no("A group grows on an atom, a ring on an atom or a bond", "Name one as read and list name them, as atom:12 or bond:7", GROW_EXAMPLE);
  const text = String(args.group);
  const grown = grow(page.model, on, text);
  if (!grown.ok) {
    if (grown.why === ONLY_RINGS_FUSE && "bond" in on) {
      const bond = page.model.bonds.find((b) => b.id === (on as { bond: number }).bond)!;
      return no(`Only a ring is fused on a bond, as "6"`, `To join ${JSON.stringify(text.trim())} by a bond of its own, name one of the bond's atoms`, `{"command": "grow", "id": "${refText({ atom: bond.a })}", "group": ${JSON.stringify(text.trim())}}`);
    }
    // (what was given read as no group: the reader's words, and what may be given)
    if (!grown.reading) return no(grown.why.replace(/\.$/, ""), `Give ${GROUP_KINDS}`, GROW_EXAMPLE);
    return { ok: false, why: `${grown.why}: nothing was changed` };
  }
  // (a ring that closes on an atom drawn already - one of another structure - outside the conversation's reach: never)
  if ("ring" in grown.edit && grown.edit.ring.bonds.some((b) => [b.a, b.b].some((end) => "id" in end && !held(end.id)))) return { ok: false, why: OUTSIDE_TOO };
  return { ok: true, plan: { name, on, at, edit: grown.edit } };
}

/**
 * The group or ring grown through the page's own calls, as the field grows it: the structure by name as it is now - its name kept,
 * or the name it has now where the ring joined it to another - its SMILES and its mapped SMILES, ready for the next; the new atoms'
 * names; what reads otherwise of the atoms that were there; and the arrows between atoms that went with an H it took the place of.
 * Lit till kept or discarded: the new atoms and bonds, and the atoms drawn already that they are bonded to.
 */
export function makeGrow(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: GrowPlan): Changed {
  const before = d();
  const read0 = readHolding(before, scope, p.at);
  putGrown(calls, p.edit);
  const after = d();
  if (after.model === before.model) return { ok: false, why: "It could not be grown" };
  const atomsWere = new Set(before.model.atoms.map((a) => a.id));
  const bondsWere = new Set(before.model.bonds.map((b) => b.id));
  const atoms = after.model.atoms.filter((a) => !atomsWere.has(a.id)).map((a) => a.id);
  const bonds = after.model.bonds.filter((b) => !bondsWere.has(b.id));
  const onto = [...new Set(bonds.flatMap((b) => [b.a, b.b]).filter((a) => atomsWere.has(a)))];
  const lit = { atoms: [...onto, ...atoms], bonds: bonds.map((b) => b.id) };
  // (a change only tried reads nothing: its answer is let go of with the copy it was made on - ../../../tried)
  if (triedNow()) return { ok: true, value: {}, lit };
  const s1 = inScope(after, scope);
  const id = structureHolding(s1, p.at);
  const was = read0?.ref;
  const now = id === undefined ? null : structureRead(after, id, s1.structureAtoms.get(id)!, s1);
  return withArrowsGone(before, after, scope, {
    ok: true,
    value: {
      ...(now ? { id: seenId("structure", id!), ...(was && was !== now.ref ? { was } : {}), smiles: now.smiles, mappedSmiles: now.mappedSmiles } : {}),
      added: atoms.map((a) => refText({ atom: a })),
      ...readsOtherwise(read0, now),
    },
    lit,
  });
}
