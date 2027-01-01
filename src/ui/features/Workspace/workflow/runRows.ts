import type { StepRunKept, WorkflowStep } from "../store/types";
import { shownOptions } from "../../../../lib/options";
import { goneFrom } from "./doerKept";
import { byOf, optionsFor } from "./doers";
import { namesOf } from "./earlierRuns";
import { kindInfo, optionsOf } from "./kinds";
import { howOf, optionSaid, kindSaid } from "./kindSaid";
import { unreadIn } from "./runGave";
import type { RunRow } from "./StepCard";

/** How many of what an earlier run gave did not read from its file. */
const notRead = (r: StepRunKept) => unreadIn(r.results);

/** How many letters of a line a row of the card shows at the least: two lines alike so far read as one. */
const READ = 12;

type Run = Pick<StepRunKept, "kind" | "options" | "doer">;

/**
 * How each of a step's `runs` was set, done by `by`: what differs from its other runs of the same kind by name (`apart`: each option that
 * is not the same in all of them), and the rest in a line (kindSaid `howOf`). A kind that Meno says in words of its own is said so whole, and
 * what differs besides only where those words begin alike. Where its plugin is not here, each as it kept itself said (doerKept).
 */
function howEach(runs: readonly Run[], by: string): { apart?: string; how: string }[] {
  if (goneFrom(by)) return runs.map((r) => ({ how: r.doer?.how ?? "" }));
  const own = (kind: Run["kind"]) => (by === "meno" ? kindSaid(kind).how : undefined);
  const lines = runs.map((r) => howOf(optionsFor(r.kind, by), r.options, own(r.kind)));
  return runs.map((r, i) => {
    const alike = runs.flatMap((x, j) => (x.kind === r.kind ? [j] : []));
    const options = optionsFor(r.kind, by);
    const applying = (x: Run) => {
      const values = optionsOf(options, x.options);
      return new Map(shownOptions(options, values).map((o) => [o.id, values[o.id]]));
    };
    const each = alike.map((j) => applying(runs[j]));
    const mine = each[alike.indexOf(i)];
    const differs = options.filter((o) => mine.has(o.id) && each.some((v) => !Object.is(v.get(o.id), mine.get(o.id))));
    const said = own(r.kind);
    if (!differs.length || (said && !alike.some((j) => lines[j] !== lines[i] && lines[j].slice(0, READ) === lines[i].slice(0, READ)))) return { how: lines[i] };
    const apart = differs.map((o) => optionSaid(o, mine.get(o.id)!)).join(" \u00b7 ");
    return { apart, how: said ? lines[i] : howOf(options, r.options, undefined, undefined, new Set(differs.map((o) => o.id))) };
  });
}

/**
 * A step's runs as its card lists them: the one shown, then those it keeps, each with how it was set - its kind, where it was another, and
 * first what differs from the others (`howEach`). A step pasted has not run: none is shown, and its first row is an earlier run.
 */
export function runRows(s: WorkflowStep): RunRow[] {
  const all: Run[] = [...(s.ran ? [{ kind: s.ran.kind ?? s.kind, options: s.ran.options ?? s.options, ...(s.ran.doer ? { doer: s.ran.doer } : {}) }] : []), ...(s.runs ?? [])];
  const set = howEach(all, byOf(s)).map(({ apart, how }, i) => ({ ...(apart ? { apart } : {}), how: [all[i].kind !== s.kind ? kindInfo(all[i].kind).name : "", how].filter(Boolean).join(" \u00b7 ") }));
  // (each named by when it was, to the second where two were in one minute)
  const names = namesOf([...(s.ran ? [s.ran.at] : []), ...(s.runs ?? []).map((r) => r.at)]);
  const first = s.ran ? 1 : 0;
  return [
    ...(s.ran ? [{ at: s.ran.at, name: names[0], said: s.ran.said, ...set[0], index: -1, keep: !!s.ran.keep }] : []),
    // (what of an earlier run did not read from its file: said with what it said)
    ...(s.runs ?? []).map((r, i) => ({ at: r.at, name: names[first + i], said: notRead(r) ? `${r.said} \u00b7 ${notRead(r).toLocaleString("en-US")} not read` : r.said, ...set[first + i], index: i, keep: !!r.keep })),
  ];
}
