import { rulesBetween, type Rule, type RuleSeen } from "../../../../lib/chem/tableWords";
import { TAU, follow } from "../../../theme/motion";

/** What eases a table's lines: where they are drawn now, on their way to `rules`. */
export function rulesEasing(first: readonly Rule[], fadeIn: boolean): { seen: RuleSeen[]; to: (rules: readonly Rule[]) => boolean; step: (dt: number) => boolean } {
  let from: RuleSeen[] = first.map((r) => ({ ...r, strength: fadeIn ? 0 : 1 }));
  let goal: readonly Rule[] = first;
  let k = fadeIn ? 0 : 1;
  const e = {
    seen: from,
    /** Told where they are to be: whether that is another place than it was. */
    to(rules: readonly Rule[]): boolean {
      const same = rules.length === goal.length && rules.every((r, i) => r.key === goal[i].key && r.x1 === goal[i].x1 && r.y1 === goal[i].y1 && r.x2 === goal[i].x2 && r.y2 === goal[i].y2);
      goal = rules;
      if (same) return false;
      from = e.seen;
      k = 0;
      return true;
    },
    /** A frame on: whether they are on their way still. */
    step(dt: number): boolean {
      if (k === 1) return false;
      const n = follow(k, 1, Math.min(dt, 1 / 20), TAU.quick);
      k = n > 0.995 ? 1 : n;
      e.seen = rulesBetween(from, goal, k);
      return true;
    },
  };
  return e;
}
