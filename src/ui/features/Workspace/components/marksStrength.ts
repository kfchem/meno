import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import type { InstancedMesh } from "three";
import { useThree } from "@react-three/fiber";
import { useDrawnLayout } from "./drawnLayoutContext";
import { strengthInstances } from "./instances";
import { markStrength } from "../utils/appear";

/**
 * Each instance of `mesh` - a line, a filled circle of the drawing's - as strong as the mark of a label it is (lib/chem/layout2d
 * `labelMarks`, `label`): as its atom's letters, and not before they are drawn (utils/appear `markStrength`); whole where it is no
 * mark. What it gives is called by the layer with its items as it places them, in the commit that brings the layout; and they are
 * set again at once as the letters they wait for are drawn (drawnLayoutContext `LettersWaiting`), so that the frame after shows
 * both or neither.
 */
export function useMarksStrength<T extends { label?: number }>(mesh: RefObject<InstancedMesh | null>): (items: readonly T[]) => void {
  const { atoms, growing, leaving, letters } = useDrawnLayout();
  const invalidate = useThree((s) => s.invalidate);
  // (whether any is weaker than whole: set back once none is coming in or going)
  const weak = useRef(false);
  const now = useRef<{ items: readonly T[]; atoms: typeof atoms; growing: typeof growing; leaving: typeof leaving }>({ items: [], atoms, growing, leaving });
  const write = useCallback(() => {
    const m = mesh.current;
    const { items, atoms, growing, leaving } = now.current;
    if (!m || !(growing?.size || weak.current)) return;
    const waiting = letters?.get();
    weak.current = strengthInstances(m, items, (x) => (x.label == null ? 1 : markStrength(atoms[x.label]?.id ?? NaN, growing, leaving, waiting)));
  }, [mesh, letters]);
  useLayoutEffect(
    () =>
      letters?.hear(() => {
        write();
        invalidate();
      }),
    [letters, write, invalidate],
  );
  return useCallback(
    (items: readonly T[]) => {
      now.current = { items, atoms, growing, leaving };
      write();
    },
    [atoms, growing, leaving, write],
  );
}
