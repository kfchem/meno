import { useMemo } from "react";
import { useEditor } from "../store";
import type { Talking } from "../store/slices/conversationsSlice";

/** What a conversation made or changed while its changes wait: a drawing's atoms and bonds, arrows between atoms and electron arrows, words, reaction arrows, molecules in 3D. */
export type ConversationLit = { atoms: Set<number>; bonds: Set<number>; relations: Set<number>; captions: Set<number>; arrows: Set<number>; molecules3d: Set<number> };

/** What of a conversation is lit: its sets that wait, or what its turn under way has changed so far. */
const waitingOrGoing = (t: Talking): Pick<Talking, "lit">[] => [t, ...(t.earlier ?? [])];

/**
 * What every conversation's changes, waiting to be kept or discarded, made
 * or changed: lit by each part that draws it, eased, till *Keep* or
 * *Discard* is pressed (docs/CONVERSATIONS.md, *Changed in place*).
 */
export function useConversationLit(): ConversationLit {
  const talking = useEditor((s) => s.talking);
  return useMemo(() => {
    const lit: ConversationLit = { atoms: new Set(), bonds: new Set(), relations: new Set(), captions: new Set(), arrows: new Set(), molecules3d: new Set() };
    for (const t of Object.values(talking).flatMap(waitingOrGoing)) {
      // (lit as it is changed, while the turn goes on: till kept or discarded)
      if (!t?.lit) continue;
      for (const a of t.lit.atoms) lit.atoms.add(a);
      for (const b of t.lit.bonds) lit.bonds.add(b);
      for (const r of t.lit.relations ?? []) lit.relations.add(r);
      for (const c of t.lit.captions ?? []) lit.captions.add(c);
      for (const a of t.lit.arrows ?? []) lit.arrows.add(a);
      for (const m of t.lit.molecules3d ?? []) lit.molecules3d.add(m);
    }
    return lit;
  }, [talking]);
}
