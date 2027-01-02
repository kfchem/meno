import type { EditorState, Model } from "../store/types";
import { heldSpread } from "./held";

/**
 * The selection's shade spreading over the structures a long press took,
 * from where it was pressed (SelectionShade2D): at what share of the way
 * each atom is reached, and how much of it its coming on takes. `settles`:
 * quick at first, as the light of the other things taken with them goes
 * (HeldLight); else evenly.
 */
export type HoldSpread = { from: ReadonlyMap<number, number>; over: number; settles: boolean };

/** From an atom along the bonds: itself first, those the most bonds away last, reached just as the shade is whole. */
export function spreadAlongBonds(model: Model, atomId: number): HoldSpread {
  const near = new Map<number, number[]>();
  const meet = (a: number, b: number) => {
    const its = near.get(a);
    if (its) its.push(b);
    else near.set(a, [b]);
  };
  for (const b of model.bonds) {
    meet(b.a, b.b);
    meet(b.b, b.a);
  }
  const level = new Map<number, number>([[atomId, 0]]);
  let edge = [atomId];
  let deepest = 0;
  while (edge.length) {
    const next: number[] = [];
    for (const a of edge) {
      for (const o of near.get(a) ?? []) {
        if (level.has(o)) continue;
        deepest = level.get(a)! + 1;
        level.set(o, deepest);
        next.push(o);
      }
    }
    edge = next;
  }
  const over = 1 / (deepest + 1);
  return { from: new Map([...level].map(([id, l]) => [id, l * over])), over, settles: false };
}

/** From a point of the page over `atoms`, the nearest first: the farthest of all that is lit `reach` away (./heldGroup `heldReach`). */
export function spreadAround(model: Model, atoms: readonly number[], from: { x: number; y: number }, reach: number): HoldSpread {
  const its = new Set(atoms);
  const all = reach * (1 + SOFT);
  const at = model.atoms.filter((a) => its.has(a.id)).map((a): [number, number] => [a.id, Math.hypot(a.x - from.x, a.y - from.y) / all]);
  return { from: new Map(at), over: SOFT / (1 + SOFT), settles: true };
}

/** How wide the edge of a light spreading is, against how far it goes (HeldLight's too). */
export const SOFT = 0.12;

/** The spread of a long press done, `longPress` in the store: none where no structure is lit by it. */
export function spreadOf(st: Pick<EditorState, "model">, longPress: EditorState["longPress"], reach: (group: NonNullable<NonNullable<EditorState["longPress"]>["group"]>) => number): HoldSpread | null {
  if (longPress?.atomId != null) return spreadAlongBonds(st.model, longPress.atomId);
  const group = longPress?.group;
  return group?.of.atoms.length ? spreadAround(st.model, group.of.atoms, group.from, reach(group)) : null;
}

/** How strongly what is reached at `from` of the way is shaded, `ms` after the shade began to spread: 0 to 1. */
export function spreadLevel(s: HoldSpread, from: number, ms: number): number {
  const u = heldSpread(0, ms);
  const front = s.settles ? settling(u) : u;
  return u >= 1 ? 1 : Math.min(1, Math.max(0, (front - from) / s.over));
}

/** How far a light spreading over a thing has gone: quick at first, settling. */
export const settling = (u: number): number => 1 - (1 - u) ** 3;
