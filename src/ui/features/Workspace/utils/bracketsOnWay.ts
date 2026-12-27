/**
 * Brackets round whole structures come into view and leave the page with
 * them (docs/LOOK.md, *Motion*; docs/PRESENTING.md, *Brackets*), what is
 * written at them too: as large and as strong as what they are round, in
 * the same frames, as a reaction's arrow and "+" are with theirs
 * (`broughtWith`, `plusesLeft`: utils/appear). Pure.
 */
import type { Bond, Model, Shape } from "../store/types";
import type { Brought, Left } from "./appear";
import { atomsIn, bracketsSaid } from "./bracketsRound";

/** Brackets that left the page with what they were round: as they were, what was written at them, the middle of those atoms, and whether they were selected. */
export type BracketsGone = { s: Shape; word?: string; middle: { x: number; y: number }; selected: boolean };

/** The middle of the atoms `ids`, about which a structure of them grows and shrinks (utils/appear `scaledAbout`). */
export function middleOfAtoms(model: Model, ids: ReadonlySet<number>): { x: number; y: number } {
  let [x, y, n] = [0, 0, 0];
  for (const a of model.atoms) {
    if (!ids.has(a.id)) continue;
    x += a.x;
    y += a.y;
    n++;
  }
  return { x: x / n, y: y / n };
}

/** The brackets of `these` that are not in `those`. */
function onlyThese(these: readonly Shape[], those: readonly Shape[]): Shape[] {
  if (these === those || !these.some((s) => s.kind === "brackets")) return [];
  const there = new Set(those.map((s) => s.id));
  return these.filter((s) => s.kind === "brackets" && !there.has(s.id));
}

/**
 * `left` with the brackets that went in the step that took all they were round - with the first of those structures, where they were round
 * several. Brackets taken off by themselves, or from round what stays, are not among them.
 */
export function bracketsLeft<L extends Left<{ id: number }, Bond>>(
  left: readonly L[],
  was: readonly L[],
  before: { model: Model; shapes: readonly Shape[]; selShapes: ReadonlySet<number> },
  after: readonly Shape[],
): readonly L[] {
  if (left === was) return left;
  const gone = onlyThese(before.shapes, after);
  if (!gone.length) return left;
  const had = new Set(was);
  const went = new Map(left.flatMap((l) => (had.has(l) ? [] : l.atoms.map((a) => [a.id, l] as const))));
  const { words } = bracketsSaid(gone, before.model);
  const by = new Map<L, BracketsGone[]>();
  for (const s of gone) {
    const ids = atomsIn(s, before.model);
    if (!ids.size || ![...ids].every((id) => went.has(id))) continue;
    const l = went.get(ids.values().next().value as number)!;
    by.set(l, [...(by.get(l) ?? []), { s, word: words.get(s.id), middle: middleOfAtoms(before.model, ids), selected: before.selShapes.has(s.id) }]);
  }
  return by.size ? left.map((l) => (by.has(l) ? { ...l, brackets: by.get(l) } : l)) : left;
}

/** `brought` with the brackets that came in one step with all they are round, by one of its atoms (`Brought`, their key `shape:3`). Those that stood there already, and those put round what did, are not among them. */
export function bracketsBrought(brought: Brought, before: { model: Model; shapes: readonly Shape[] }, after: { model: Model; shapes: readonly Shape[] }): Brought {
  if (before.model.atoms === after.model.atoms) return brought;
  const came = onlyThese(after.shapes, before.shapes);
  if (!came.length) return brought;
  const had = new Set(before.model.atoms.map((a) => a.id));
  const more = came.flatMap((s): [string, number][] => {
    const ids = atomsIn(s, after.model);
    return ids.size && ![...ids].some((id) => had.has(id)) ? [[`shape:${s.id}`, ids.values().next().value as number]] : [];
  });
  return more.length ? new Map([...brought, ...more]) : brought;
}
