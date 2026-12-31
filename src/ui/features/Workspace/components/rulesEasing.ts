import { rulesBetween, type Rule, type RuleSeen } from "../../../../lib/chem/tableWords";
import { TAU, follow } from "../../../theme/motion";

/** What eases a table's lines: where they are drawn now, on their way to `rules`. */
export function rulesEasing(first: readonly Rule[], fadeIn: boolean): { seen: RuleSeen[]; to: (rules: readonly Rule[], by?: { x: number; y: number }, held?: boolean) => boolean; step: (dt: number) => boolean } {
  let from: RuleSeen[] = first.map((r) => ({ ...r, strength: fadeIn ? 0 : 1 }));
  let goal: readonly Rule[] = first;
  let k = fadeIn ? 0 : 1;
  // (the first frame of a way is one step, whatever time went by with nothing drawn before it)
  let most = 1 / 60;
  const e = {
    seen: from,
    /**
     * Told where they are to be: whether that is another place than it was. `by`: how far what they are drawn in was from where it is now,
     * so that they go on from where they are on the page. `held`, a column's edge in the hand: across they are there at once.
     */
    to(rules: readonly Rule[], by = { x: 0, y: 0 }, held = false): boolean {
      const same = rules.length === goal.length && rules.every((r, i) => r.key === goal[i].key && r.x1 === goal[i].x1 && r.y1 === goal[i].y1 && r.x2 === goal[i].x2 && r.y2 === goal[i].y2);
      goal = rules;
      if (same) return false;
      const ends = new Map(rules.map((r) => [r.key, r]));
      from = e.seen.map((r) => {
        const now = held ? ends.get(r.key) : undefined;
        return { ...r, x1: now?.x1 ?? r.x1 + by.x, x2: now?.x2 ?? r.x2 + by.x, y1: r.y1 + by.y, y2: r.y2 + by.y };
      });
      e.seen = from;
      k = 0;
      most = 1 / 60;
      return true;
    },
    /** A frame on: whether they are on their way still. */
    step(dt: number): boolean {
      if (k === 1) return false;
      const n = follow(k, 1, Math.min(dt, most), TAU.quick);
      most = 1 / 20;
      k = n > 0.995 ? 1 : n;
      e.seen = rulesBetween(from, goal, k);
      return true;
    },
  };
  return e;
}
