/**
 * What stands by a selection while its structures come into view or leave the page - the turn handle (Selection2D), the 3D button
 * (Make3dButton2D), its port (Workflow2D): as strong as they are drawn, and as far from their middle, on the drawing's one clock (utils/appear), rather than on a
 * fade of its own. And the number under a structure a step numbered (Workflow2D), as strong as it.
 */
import { useMemo, useRef } from "react";
import { useEditor } from "../store";
import { FIRST_STRENGTH, strengthOf } from "../utils/appear";
import { useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";

type Pt = { x: number; y: number };

/** How the structures it stands by are drawn: how strong, how large (a share of their size), about what middle, and whether they have left the page. */
export type Beside = { strength: number; k: number; mid: Pt; left: boolean };

/**
 * How the structures of `atoms` - of `shown`, each where it is drawn - come or go now: null where any of them is in view for good, or some
 * come as others go, and where there is none.
 */
export function besideDrawing(
  shown: { atoms: readonly { id: number; x: number; y: number }[] },
  atoms: ReadonlySet<number>,
  drawn: Pick<DrawnLayout, "growing" | "leaving" | "faded" | "held">,
): Beside | null {
  if (!atoms.size || !drawn.growing?.size) return null;
  let strength = 1;
  let k = 1;
  let gone = 0;
  let n = 0;
  let x = 0;
  let y = 0;
  for (const a of shown.atoms) {
    if (!atoms.has(a.id)) continue;
    const size = drawn.growing.get(a.id);
    if (size == null) return null;
    strength = Math.min(strength, strengthOf(a.id, drawn.growing, drawn.held));
    if (!drawn.faded?.has(a.id)) k = Math.min(k, size);
    if (drawn.leaving?.has(a.id)) gone++;
    n++;
    x += a.x;
    y += a.y;
  }
  return n && (gone === 0 || gone === n) ? { strength, k, mid: { x: x / n, y: y / n }, left: gone > 0 } : null;
}

/** `at`, a place by structures at their size, as it is while they are drawn at `k` of it about `mid`. */
export function besidePlace(at: Pt, { mid, k }: Pick<Beside, "mid" | "k">): Pt {
  return { x: mid.x + (at.x - mid.x) * k, y: mid.y + (at.y - mid.y) * k };
}

/**
 * Whether what stands by them comes and goes as they do (`now`, `besideDrawing`): there from the first with a structure put down selected,
 * and with one leaving. By one selected on its way in, it fades in as by any other: null.
 */
export function useRiding(now: Beside | null): Beside | null {
  const rides = useRef(false);
  rides.current = now != null && (now.left || rides.current || now.strength <= FIRST_STRENGTH);
  return rides.current ? now : null;
}

const NONE: ReadonlySet<number> = new Set();

/**
 * The selection's port while its structures come or go: where it stands now, how strong, and whether they have left the page - null where
 * neither. `port` is it at its place by the selection as it is selected, null where it has none; `drawingOnly`, nothing but atoms selected.
 */
export function useRidingPort<P extends Pt>(port: P | null, drawingOnly: boolean): { port: P; strength: number; left: boolean } | null {
  const atoms = useEditor((s) => s.sel.atoms);
  const leaving = useEditor((s) => s.leaving);
  const drawn = useDrawnLayout();
  // (the last it had, and of what: where it goes from as those leave the page)
  const last = useRef<{ port: P; atoms: ReadonlySet<number> } | null>(null);
  if (port) last.current = drawingOnly ? { port, atoms } : null;
  const gone = useMemo(() => {
    const ids = port ? [] : leaving.flatMap((l) => l.selected?.atoms ?? []);
    return ids.length ? new Set(ids) : NONE;
  }, [port, leaving]);
  const now = useMemo(() => {
    if (port) return drawingOnly ? besideDrawing(drawn, atoms, drawn) : null;
    const was = last.current;
    return was && gone.size && [...gone].every((id) => was.atoms.has(id)) ? besideDrawing(drawn, gone, drawn) : null;
  }, [port, drawingOnly, drawn, atoms, gone]);
  const beside = useRiding(now);
  const at = port ?? last.current?.port;
  return beside && at ? { port: { ...at, ...besidePlace(at, beside) }, strength: beside.strength, left: beside.left } : null;
}

/** A structure's number: `atom`, one of its atoms. */
type Numbered = { key: string; atom: number };

/**
 * `numbered`, each as strong as its structure is drawn - and, of those shown before (`was`), the ones whose structure is leaving the page
 * now, as they were, till it has left it.
 */
export function numbersBeside<N extends Numbered>(
  numbered: readonly N[],
  was: readonly N[],
  drawn: Pick<DrawnLayout, "growing" | "leaving" | "held">,
): { item: N; strength: number; left: boolean }[] {
  const now = numbered.map((item) => ({ item, strength: strengthOf(item.atom, drawn.growing, drawn.held), left: false }));
  if (!drawn.leaving?.size) return now;
  const there = new Set(numbered.map((n) => n.key));
  const gone = was.filter((n) => !there.has(n.key) && drawn.leaving!.has(n.atom));
  return [...now, ...gone.map((item) => ({ item, strength: strengthOf(item.atom, drawn.growing, drawn.held), left: true }))];
}

/** `numbersBeside`, as the drawing stands. */
export function useNumbersBeside<N extends Numbered>(numbered: readonly N[]): { item: N; strength: number; left: boolean }[] {
  const drawn = useDrawnLayout();
  const was = useRef<readonly N[]>([]);
  const shown = numbersBeside(numbered, was.current, drawn);
  was.current = shown.map((n) => n.item);
  return shown;
}
