/** Whether two drawings show the same stereochemistry, atom by atom by id: what a chair, a flip, a turn and Clean-up must keep. */
import { compared, type Difference, type Question } from "../../../../lib/chem/perception/stereo/compare";
import { alikeIn } from "./alikeGroups";
import type { Model } from "../store/types";
import { atLabelOfSeveral, heldSaysMore, heldSaysOther } from "./heldGroup";
import { stereoOf } from "./stereoOf";
import * as ownMath from "../../../../lib/ownMath";

/**
 * Whether a drawing `after` shows the stereochemistry `was` shows - its
 * centres, double bonds and axes, by atom id - and none `was` does not
 * state (`stereoChange`): the drawing's question, every group still on the
 * face it was drawn on, a wedge that states nothing too (as Draw as chair,
 * a chair's flip and a Newman projection's turn must keep it) - what the
 * groups its labels hold say with it (chem/heldGroup).
 */
export function sameStereo(was: Model, after: Model): boolean {
  return stereoChange("faces kept", was, after) === null && !heldSaysOther(was, after);
}

/**
 * How a drawing `after` differs in stereochemistry from `was`, by atom id
 * (lib/chem/perception/stereo/compare `compared`): "changed" where a
 * configuration `was` shows is lost, turned or no longer a unit, "gained"
 * where `after` shows one `was` does not state - a centre, a double bond
 * or an axis drawn so that it says none (readStereo), and not in `asked` -
 * which would be the layout's choice, not the structure's; null where it
 * shows the same. Only where `was` is drawn: atoms not yet placed - all on
 * one point, a SMILES's before it is laid out - state nothing to keep.
 * `question`: lib/chem/perception/stereo/compare `Question` - Clean-up's
 * check asks whether a configuration changed.
 */
export function stereoChange(question: Question, was: Model, after: Model, asked?: { centres: Set<number>; doubles: Set<string>; axes: Set<string> }, given?: { doubles: Set<string>; axes: Set<string> }): "changed" | "gained" | null {
  const place = new Map(was.atoms.map((a) => [a.id, a]));
  const drawnApart = (...ids: number[]) => ids.some((id) => ids.some((other) => ownMath.hypot(place.get(id)!.x - place.get(other)!.x, place.get(id)!.y - place.get(other)!.y) > 1e-6));
  const now = stereoOf(after);
  const before = stereoOf(was);
  // (as the one comparison is meant: a unit at an atom two of whose groups are alike, either side, is none there)
  const differences = compared(before, now, new Map(), { was: alikeIn(was), now: alikeIn(after) }, question);
  const key = (d: Difference) => (d.kind === "centre" ? "" : `${Math.min(...d.at)},${Math.max(...d.at)}`);
  // (an odd cumulene's cis or trans, an axis, the structure's own text gives: what its drawing said of it is not kept)
  const givenHere = (d: Difference) => (d.kind === "double" ? given?.doubles.has(key(d)) : d.kind === "axis" ? given?.axes.has(key(d)) : false);
  // (nor of a label read as an atom where its bonds leave its group by several: heldSaysOther asks of that group itself, and heldSaysMore)
  const atSuch = atLabelOfSeveral(was);
  if (differences.some((d) => d.how !== "closed" && !givenHere(d) && !atSuch(d))) return "changed";
  const gained = differences.some((d) => {
    if (d.how !== "closed" || atSuch(d)) return false;
    if (d.kind === "centre") return !asked?.centres.has(d.at) && place.has(d.at) && drawnApart(d.at, ...now.centres.get(d.at)!.neighbours.filter((n) => place.has(n)));
    const ends = d.at.filter((id) => place.has(id));
    return !(d.kind === "double" ? asked?.doubles : asked?.axes)?.has(key(d)) && drawnApart(...ends);
  });
  return gained || (differences.some((d) => d.how === "closed" && atSuch(d)) && heldSaysMore(was, after)) ? "gained" : null;
}
