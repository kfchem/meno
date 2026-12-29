import { useMemo } from "react";
import { DURATION } from "../../../theme/motion";
import { useEditor } from "../store";
import type { Talking } from "../store/slices/conversationsSlice";
import type { Gone } from "../conversation/changesSaid";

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

/** How strongly what a conversation deleted is drawn while it waits (./ConversationGone2D): faint against what stands, never mistaken for it. */
export const FAINT = 0.28;

/**
 * The atoms what waits has deleted, drawn faint: read from `talking` by one that keeps the last - the same set while the same is gone, not
 * another at each word a conversation says.
 */
export function goneAtomsRead(): (talking: Record<number, Talking>) => ReadonlySet<number> {
  let [was, atoms]: [readonly Gone[], ReadonlySet<number>] = [[], new Set()];
  return (talking) => {
    const now = Object.values(talking).flatMap((t) => (t ? [t, ...(t.earlier ?? [])] : [])).flatMap((w) => w.gone ?? []);
    if (now.length !== was.length || now.some((g, i) => g !== was[i])) [was, atoms] = [now, new Set(now.flatMap((g) => g.atoms))];
    return atoms;
  };
}

/** What a change set deleted, drawn: what it is; since when it came, and by what name it is known as long as it is drawn; whether it is going, and since when. */
export type GoneShown = { gone: Gone; came: number; key: string; out?: number };

/**
 * `list`, what sets that wait deleted and is drawn, brought to `talking` at `now`: come as it is deleted, going - kept a while yet - once its
 * set is kept or discarded. What is back on the page but `held` there, its letters not drawn yet, is not going till they are.
 */
export function goneShown(list: Map<string, GoneShown>, talking: Record<number, Talking>, now: number, held?: ReadonlySet<number>): void {
  // (each of its sets that wait: the one its card shows by its number alone, one from before by its key too)
  const goneNow = new Map(Object.entries(talking).flatMap(([id, t]) => [...(t?.gone ? [[id, t.gone] as const] : []), ...(t?.earlier ?? []).flatMap((w) => (w.gone ? [[`${id}:${w.changed}`, w.gone] as const] : []))]));
  // (a set a newer one now waits beside, or the last again: drawn on as it was, never come anew)
  for (const [id, gone] of goneNow) {
    const had = [...list].find(([was, s]) => was !== id && s.gone === gone && s.out == null);
    if (!had) continue;
    list.delete(had[0]);
    list.set(id, had[1]);
  }
  for (const [id, gone] of goneNow) {
    const had = list.get(id);
    list.set(id, had && had.out == null ? (had.gone === gone ? had : { ...had, gone }) : { gone, came: now, key: `${id}-${now}` });
  }
  for (const [id, s] of list) if (!goneNow.has(id) && s.out == null && !(held?.size && s.gone.atoms.some((a) => held.has(a)))) list.set(id, { ...s, out: now });
  for (const [id, s] of list) if (s.out != null && now - s.out > DURATION.base * 1000) list.delete(id);
}
