/**
 * The rings a turn on the page has read as drawn in perspective, or no longer (docs/EDITOR-2D.md, *When an edit changes a configuration*).
 * A ring drawn with no depth is read by the way it lies on the page - the lower atoms of a mostly level ring the nearer
 * (lib/chem/perception/projection/depth) - so one drawn or scanned aslant, and read as no projection there, comes to give the configuration
 * of its centres once it is turned level. The chemist who straightens it wants that; one who only turned it is told. Pure: no DOM, no store.
 */
import { recognisedSaid } from "../../../../lib/chem/perception/projection/depth";
import { READ_AS_HAWORTH, READ_IN_PERSPECTIVE } from "../../../../lib/chem/perception/projection/recognise";
import { ringSystemsOf, smallestRings } from "../../../../lib/chem/perception/rings";
import { cageViews } from "../../../../lib/layout/recognised";
import { drawingOf } from "../chem/drawing";
import type { Model } from "../store/types";

/** What is said of a structure's rings a turn has read as drawn in perspective, or no longer: how many rings, whether each as a Haworth ring, and the centres they give, or no longer give. */
export type RingsTurned = { rings: number; haworth: boolean; centres: number };

/** A ring system read as drawn in perspective that has no depth of its own: its atoms, by id, how many rings it has, and whether it is read as a Haworth ring. */
type RingRead = { atoms: number[]; rings: number; haworth: boolean };

/** The ring systems of `part` that are read as drawn in perspective, with no depth of their own. */
function ringsReadIn(part: Model): RingRead[] {
  const { atoms, bonds } = drawingOf(part);
  const said = recognisedSaid(atoms, bonds, cageViews);
  if (!said.size) return [];
  const rings = smallestRings(
    atoms.length,
    bonds.map((b) => [b.a, b.b] as const),
  );
  return ringSystemsOf(atoms.length, rings).flatMap((sys) => {
    const words = sys.atoms.map((i) => said.get(i));
    const haworth = words.includes(READ_AS_HAWORTH);
    if (!haworth && !words.includes(READ_IN_PERSPECTIVE)) return [];
    return [{ atoms: sys.atoms.map((i) => part.atoms[i].id), rings: sys.rings.length, haworth }];
  });
}

/** How far, of its own size, a ring's shape may be off after a turn and still be the shape it was: the rounding of a turn, no more. */
const SAME_SHAPE = 1e-6;

/** Whether the atoms `ids` lie in `after` as they lay in `before`, all of them turned or turned over as one: neither where they were, nor only moved along. */
export function turnedAsOne(before: Model, after: Model, ids: readonly number[]): boolean {
  const [was, now] = [before, after].map((m) => {
    const at = new Map(m.atoms.map((a) => [a.id, a]));
    return ids.map((id) => at.get(id));
  });
  if (was.length < 2 || was.includes(undefined) || now.includes(undefined)) return false;
  const from = (ps: typeof was, i: number, k: number) => ({ x: ps[i]!.x - ps[k]!.x, y: ps[i]!.y - ps[k]!.y });
  const size = Math.max(...was.map((_, i) => Math.hypot(from(was, i, 0).x, from(was, i, 0).y)));
  let turned = false;
  for (let i = 1; i < was.length; i++) {
    for (let k = 0; k < i; k++) {
      const [p, q] = [from(was, i, k), from(now, i, k)];
      if (Math.abs(Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y)) > SAME_SHAPE * size) return false;
      if (Math.hypot(p.x - q.x, p.y - q.y) > SAME_SHAPE * size) turned = true;
    }
  }
  return turned;
}

/**
 * The ring systems that are read as drawn in perspective in `one` and not in `other`, the same drawing before and after an edit or after
 * and before it, whose atoms the edit turned as one: each by its atoms' ids.
 */
export function ringsReadOnlyIn(one: Model, other: Model): RingRead[] {
  const read = ringsReadIn(one).filter((r) => turnedAsOne(other, one, r.atoms));
  if (!read.length) return [];
  const there = new Set(ringsReadIn(other).flatMap((r) => r.atoms));
  return read.filter((r) => !r.atoms.some((id) => there.has(id)));
}

/** What a structure's mark says of `turned`: read as drawn in perspective now, or `no longer`. */
export function ringsTurnedWords({ rings, haworth, centres }: RingsTurned, noLonger = false): string {
  const [these, are, them] = rings === 1 ? ["This ring", "is", "it"] : ["These rings", "are", "them"];
  const as = haworth ? (rings === 1 ? "as a Haworth ring" : "as Haworth rings") : "as drawn in perspective";
  const given = centres === 1 ? "1 stereocentre is" : `${centres} stereocentres are`;
  return `${these} ${are} ${noLonger ? "no longer" : "now"} read ${as}: ${given} ${noLonger ? "no longer given" : `given by ${them}`}.`;
}
