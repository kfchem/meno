/**
 * The pairs of a talk still to be made ready, the nearest first (./TalkMorphs). Which atoms two structures share is worked out beside the
 * page (`ask`, utils/atomsSharedOff), a few pairs' at a time: one whose answer is still on its way lets those after it be made before it,
 * and is made once it has it - so a large one holds up neither the talk nor another pair. One come to before that fades across.
 */
import type { SharedAsked } from "../utils/atomsShared";
import type { Morph } from "./morphs";

/** How many pairs' answers are waited for at once. */
const ASKED_MOST = 2;

/** A pair to be made now; of two structures, with which atom of the first each of the second's is (utils/atomsShared). */
export type ToMake = { m: Morph; of?: number[] | null };

export class TalkAhead {
  private readonly left: Morph[];
  private readonly asked = new Map<string, { of?: number[] | null }>();

  /** `two`: a pair's two structures as they are matched; none, where they are not two structures. */
  constructor(
    pairs: readonly Morph[],
    private readonly two: (m: Morph) => SharedAsked | null,
    private readonly ask: (of: SharedAsked) => Promise<number[] | null>,
  ) {
    this.left = [...pairs];
  }

  /** The next to be made; "waits", where all that are left wait for their answers; null, where none is left. `has`: whether one is made already. */
  next(has: (m: Morph) => boolean): ToMake | "waits" | null {
    let waiting = 0;
    for (let i = 0; i < this.left.length; ) {
      const m = this.left[i];
      if (has(m)) {
        this.left.splice(i, 1);
        continue;
      }
      let answer = this.asked.get(m.key);
      if (!answer) {
        if (waiting >= ASKED_MOST) break;
        const two = this.two(m);
        if (!two) return { m: this.left.splice(i, 1)[0] };
        const mine: { of?: number[] | null } = {};
        answer = mine;
        this.asked.set(m.key, mine);
        // (what does not come: the two fade, as two that share too little)
        this.ask(two).then(
          (of) => void (mine.of = of),
          () => void (mine.of = null),
        );
      }
      if (answer.of !== undefined) return { m: this.left.splice(i, 1)[0], of: answer.of };
      waiting++;
      i++;
    }
    return this.left.length ? "waits" : null;
  }
}
