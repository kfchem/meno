/**
 * A structure laid out, folded toward the shape one Clean-up asks for (docs/EDITOR-2D.md, *Clean up with options*, *Shape*;
 * lib/chem/cleanUpOptions `shape`; lib/layout/foldToward): in the frame of the way round asked for besides - *As it lies*, told by the
 * part that stays however the drawing is folded; a bond level or upright - which the whole is then not turned out of to fit.
 */
import type { CleanUpOptions, Ratio } from "../../../../lib/chem/cleanUpOptions";
import type { Layout2D } from "../../../../lib/layout/engine";
import { inSpace, shapeLost, shapeMissed, stayingPart, type ShapeAsked } from "../../../../lib/layout/foldToward";
import type { Model } from "../store/types";
import type { LayoutJob } from "./engineLayout";
import { layOutToward } from "./layOut";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Relayout } from "../document";
import { BOND_NOT_DRAWN, nearestLatticeTurn, NOT_TURNED, placesAfter } from "./wayRound";

const NOT_FOLDED = "This structure does not fold to that shape";

/** The same, of a structure drawn all the same as it comes, no nearer that shape (`cameNoNearer`). */
export const NOT_SHAPED = `${NOT_FOLDED}.`;

/** A structure that does not come nearer the shape asked for, left as it is drawn: said as it is, a sentence of its own. */
export class DoesNotFold extends Error {
  constructor() {
    super(NOT_FOLDED);
    this.name = "DoesNotFold";
  }
}

/** The way round asked for, as the fold takes it: none for the standard one. Throws, saying why, where the structure cannot be turned so. */
function wayAsked(page: Model, job: LayoutJob, laid: Layout2D, wayRound: CleanUpOptions["wayRound"]): ShapeAsked["way"] {
  if (wayRound === "standard") return undefined;
  if (inSpace(laid)) throw new Error(NOT_TURNED);
  if (typeof wayRound === "object") {
    const bond = page.bonds.find((b) => b.id === wayRound.bond);
    const [a, b] = [bond, bond].map((x, end) => (x ? job.ids.indexOf(end ? x.b : x.a) : -1));
    if (a < 0 || b < 0) throw new Error(BOND_NOT_DRAWN);
    return { bond: [a, b], lies: wayRound.lies };
  }
  const was = new Map(page.atoms.map((a) => [a.id, { x: a.x, y: a.y }]));
  const is = new Map(job.ids.map((id, i) => [id, { x: laid.x[i], y: laid.y[i] }]));
  return { turn: nearestLatticeTurn(was, is, stayingPart(job.input, laid).flatMap((i) => (i < job.ids.length ? [job.ids[i]] : []))) };
}

/**
 * `t`, a structure of the drawing `page` as it was read and laid out, folded toward `shape` with the way round asked for: its layout,
 * already turned so. Throws `DoesNotFold` where neither a fold nor a turn brings it nearer; an atom alone has no shape, and stays. `signal`:
 * nobody waits any more (chem/layOut).
 */
export async function laidToShape(page: Model, t: { job: LayoutJob; laid: Layout2D }, shape: Ratio, wayRound: CleanUpOptions["wayRound"], signal?: AbortSignal): Promise<Layout2D> {
  if (!t.job.input.bonds.length) return t.laid;
  const way = wayAsked(page, t.job, t.laid, wayRound);
  const folded = await layOutToward(t.job.input, t.laid, { w: shape.w, h: shape.h, ...(way ? { way } : {}) }, signal);
  if (!folded) throw new DoesNotFold();
  return folded;
}

/** Whether a structure's layout `folded` toward `shape` came no nearer it than `laid` was, and is not that shape to look at (lib/layout/foldToward `shapeMissed`). One bond, methanol's, has no shape to come nearer. */
export const cameNoNearer = (laid: Layout2D, folded: Layout2D, shape: Ratio): boolean => {
  const at = (l: Layout2D) => l.x.map((x, i) => ({ x, y: l.y[i] }));
  return laid.x.length > 2 && shapeMissed(at(laid), at(folded), shape);
};

/** Said where a structure after the arrow, set as the one before it lies (chem/alikeAcross), has no longer the shape asked for. */
export const ALIKE_NOT_SHAPED = "A structure drawn alike across the arrow does not keep the shape asked for.";

/** Whether a structure folded toward `shape` (`was`) has lost it, set the way round of the one before its arrow (`now`). */
export function shapeLostBy(part: Model, was: Relayout, now: Relayout, shape: Ratio): boolean {
  const at = (change: Relayout) => {
    const places = placesAfter(part, change);
    return part.atoms.flatMap((a) => {
      const p = a.el === "H" ? undefined : places.get(a.id);
      return p ? [{ x: p.x / NOMINAL_BOND_LENGTH, y: p.y / NOMINAL_BOND_LENGTH }] : [];
    });
  };
  return shapeLost(at(was), at(now), shape);
}
