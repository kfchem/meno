import { useLayoutEffect, useMemo, useRef } from "react";
import { useEditor } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import type { Left } from "../utils/appear";
import { useDrawnLayout } from "./drawnLayoutContext";
import { selectionShadeOf } from "./selectionParts";

const NO_MODEL: Model = { atoms: [], bonds: [] };

/** What is lit of the drawing: atoms and bonds, by id. */
export type Lit = { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> };

/** `left` with what was lit of each as its page last showed it (`was`), in place of what was selected. */
export function litLeft(left: readonly Left<Atom, Bond>[], was: (l: Left<Atom, Bond>) => Lit): Left<Atom, Bond>[] {
  return left.map((l) => {
    const lit = was(l);
    return { ...l, selected: { atoms: l.atoms.filter((a) => lit.atoms.has(a.id)).map((a) => a.id), bonds: l.bonds.filter((b) => lit.bonds.has(b.id)).map((b) => b.id) } };
  });
}

/**
 * What a shade other than the selection's is drawn of (SelectionShade2D) - what a conversation changed (ConversationLit2D), the structure
 * it asks about (AskCard2D): `lit` of `model`, each part where it is drawn, and as small and as strong - a structure coming into view, or
 * leaving the page with what was lit of it, its shade with it (selectionParts `selectionShadeOf`).
 */
export function useLitShade(model: Model, lit: Lit): ReturnType<typeof selectionShadeOf> {
  const drawn = useDrawnLayout();
  const leaving = useEditor((s) => s.leaving);
  // (what was lit as each structure left)
  const last = useRef(lit);
  const kept = useRef(new WeakMap<Left<Atom, Bond>, Lit>());
  const left = useMemo(() => {
    const was = (l: Left<Atom, Bond>) => {
      let w = kept.current.get(l);
      if (!w) kept.current.set(l, (w = last.current));
      return w;
    };
    return litLeft(leaving, was);
  }, [leaving]);
  useLayoutEffect(() => {
    last.current = lit;
  }, [lit]);
  return useMemo(() => {
    if (!lit.atoms.size && !lit.bonds.size) return selectionShadeOf(NO_MODEL, lit, drawn, left);
    const at = new Map(drawn.atoms.map((a) => [a.id, a]));
    const atoms = model.atoms.map((a) => {
      const p = at.get(a.id);
      return p && (p.x !== a.x || p.y !== a.y) ? { ...a, x: p.x, y: p.y } : a;
    });
    return selectionShadeOf({ atoms, bonds: model.bonds }, lit, drawn, left);
  }, [model, lit, drawn, left]);
}
