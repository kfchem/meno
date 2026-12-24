/**
 * *Filter* (docs/WORKFLOWS-FOUNDATION.md, *Meno's own nodes*): entries kept
 * by conditions on their properties - each a property, a comparison and a
 * value with its unit; all of them met, or any - the rest set aside, each
 * saying which conditions it did not meet, or which property it had no
 * value for. An entry with no value for a condition does not meet it.
 *
 * Numbers are compared in the condition's unit, converted only within a
 * dimension; a number of another dimension, or of none where the condition
 * has one, meets nothing and says so. Two numbers are equal within a part in
 * 10¹² of the larger, so that a value converted between units (1 kcal/mol
 * as 4.184 kJ/mol) is the value typed.
 *
 * A condition may compare a property with another of the same entry
 * instead of a value typed ("last end = its product"): texts and true or
 * false exactly, numbers in the first property's unit, the other's
 * converted within its dimension. An entry without either property does
 * not meet it, and says which it has not.
 */
import type { Entry, Property } from "../entry";
import { unitNamed, type Unit } from "../units";
import { entries as count, numberIn, setAside, unitLabel, unreadable, type NodeOutcome } from "./base";

/** A comparison: less than, at most, more than, at least, equal to, other than. Text and true/false compare by = and ≠ alone. */
export type Comparison = "<" | "≤" | ">" | "≥" | "=" | "≠";

/**
 * A condition: a property, a comparison, and a value - a number with its
 * unit, a text, or true or false - or another property of the same entry
 * (`its`) to compare it with.
 */
export type Condition =
  | { property: string; compare: Comparison; value: number | string | boolean; unit?: Unit | "none" }
  | { property: string; compare: Comparison; its: string };

/**
 * What Filter asks, and whether all or any; and, where given, why an
 * entry's properties cannot be read at all (a structure drawn edited since
 * they were given): such an entry goes to *rest* saying so, its conditions
 * not asked.
 */
export type FilterOptions = { conditions: Condition[]; match: "all" | "any"; unread?: (e: Entry) => string | null };

/** Two numbers equal within a part in 10¹² of the larger. */
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b), Number.MIN_VALUE);

/** Whether `a` compares to `b` as asked. */
function compares(a: number | string | boolean, c: Comparison, b: number | string | boolean): boolean {
  if (typeof a === "number" && typeof b === "number") {
    const eq = near(a, b);
    switch (c) {
      case "<":
        return a < b && !eq;
      case "≤":
        return a < b || eq;
      case ">":
        return a > b && !eq;
      case "≥":
        return a > b || eq;
      case "=":
        return eq;
      case "≠":
        return !eq;
    }
  }
  return c === "=" ? a === b : c === "≠" ? a !== b : false;
}

/** Whether `text`, read as typed conditions are (`conditionsIn`), is the one condition of a text `c` and no other. */
function readsAsText(text: string, c: { property: string; compare: Comparison; value: string }): boolean {
  const read = conditionsIn(text);
  if ("why" in read || read.conditions.length !== 1) return false;
  const [r] = read.conditions;
  return !("its" in r) && r.property === c.property && r.compare === c.compare && r.value === c.value;
}

/**
 * A condition written as a chemist reads it: "relative energy ≤ 3 kcal/mol".
 * What it writes, typed, is that condition again (`conditionsIn`): a text
 * stands in double quotes where it would be read as something else without
 * them - one holding a semicolon or a line's end, one that begins with
 * "its ", one that is a number's or true's word, an empty one - and bare
 * otherwise ("state = finished"). The reader itself says which, so that the
 * two cannot come apart. A text no typing gives - with an odd number of
 * double quotes in it, or a semicolon inside double quotes of its own - is
 * written bare.
 */
export function conditionText(c: Condition): string {
  if ("its" in c) return `${c.property} ${c.compare} its ${c.its}`;
  if (typeof c.value === "string") {
    const { property, compare, value } = c;
    const bare = `${property} ${compare} ${value}`;
    if (readsAsText(bare, { property, compare, value })) return bare;
    const quoted = `${property} ${compare} "${value}"`;
    return readsAsText(quoted, { property, compare, value }) ? quoted : bare;
  }
  const unit = typeof c.value === "number" && c.unit && c.unit !== "none" ? ` ${unitLabel(c.unit)}` : "";
  return `${c.property} ${c.compare} ${c.value}${unit}`;
}

/** Why a condition cannot be asked at all - a text compared as a number - else nothing. */
function badCondition(c: Condition): string | null {
  if (!c.property) return "A condition names no property";
  if ("its" in c) return c.its ? null : `${conditionText(c)}: it names no property to compare with`;
  if (typeof c.value !== "number" && c.compare !== "=" && c.compare !== "≠") return `${conditionText(c)}: a text or true/false is compared by = or ≠ alone`;
  if (typeof c.value === "number" && !Number.isFinite(c.value)) return `${conditionText(c)}: the value is no number`;
  return null;
}

/** Whether an entry meets a condition; or why it does not - its value compared and found not to (`asked`), or none it could be compared by: not there, not worked out, not finite, of another unit or kind. */
/**
 * A condition met, or why not - `why`, said on the entry set aside, its own
 * value with it; and, for a number, the condition it did not meet without
 * the value (`unmet`), by which those set aside are counted on the step's
 * line - a number is the entry's own, where a text or true or false
 * (a state, "not converged") is a kind, and counted as it is.
 */
type Met = true | { why: string; asked: boolean; unmet?: string };
function meets(e: Entry, c: Condition): Met {
  if ("its" in c) return meetsIts(e, c);
  if (typeof c.value === "number") {
    const v = numberIn(e, c.property, c.unit ?? "none");
    if ("why" in v) return { why: v.why, asked: false };
    return compares(v.value, c.compare, c.value) || { why: `not ${conditionText(c)} (${trim(v.value)}${c.unit && c.unit !== "none" ? ` ${unitLabel(c.unit)}` : ""})`, asked: true, unmet: `not ${conditionText(c)}` };
  }
  const p = e.properties[c.property];
  const why = unreadable(p, c.property);
  if (why) return { why, asked: false };
  if (typeof p!.value !== typeof c.value) return { why: `its ${c.property} is not ${typeof c.value === "string" ? "a text" : "true or false"}`, asked: false };
  // (said with what it is, as a number's is: "not state = finished (not converged)")
  return compares(p!.value as string | boolean, c.compare, c.value) || { why: `not ${conditionText(c)} (${String(p!.value)})`, asked: true };
}

/** What kind a property's value is, in words: "a number", "a text", "true or false" - or what else it holds. */
const kindOf = (v: Property["value"]): string => (typeof v === "number" ? "a number" : typeof v === "string" ? "a text" : typeof v === "boolean" ? "true or false" : "neither a number nor a text");

/**
 * Whether an entry's property compares as asked with another of its own:
 * both there and worked out, else why not, naming which it has not; two
 * numbers in the first one's unit, the other converted within its
 * dimension; texts and true or false by = and ≠ alone, and only with one
 * of their own kind.
 */
function meetsIts(e: Entry, c: Extract<Condition, { its: string }>): Met {
  const p = e.properties[c.property];
  const why = unreadable(p, c.property) ?? unreadable(e.properties[c.its], c.its);
  if (why) return { why, asked: false };
  if (typeof p!.value === "number") {
    const unit = p!.unit;
    const v = numberIn(e, c.its, unit);
    if ("why" in v) return { why: v.why, asked: false };
    const left = numberIn(e, c.property, unit);
    if ("why" in left) return { why: left.why, asked: false };
    // (each said as the entry holds it, in its own unit - never a number converted that the chemist never had)
    const held = (q: Property) => `${trim(q.value as number)}${q.unit !== "none" ? ` ${unitLabel(q.unit)}` : ""}`;
    return compares(left.value, c.compare, v.value) || { why: `not ${conditionText(c)} (${held(p!)} and ${held(e.properties[c.its]!)})`, asked: true, unmet: `not ${conditionText(c)}` };
  }
  const q = e.properties[c.its]!;
  if (typeof q.value !== typeof p!.value) return { why: `its ${c.property} is ${kindOf(p!.value)} and its ${c.its} ${kindOf(q.value)}`, asked: false };
  if (c.compare !== "=" && c.compare !== "≠") return { why: `${conditionText(c)}: a text or true/false is compared by = or ≠ alone`, asked: false };
  return compares(p!.value as string | boolean, c.compare, q.value as string | boolean) || { why: `not ${conditionText(c)} (${String(p!.value)} and ${String(q.value)})`, asked: true };
}

/** Reasons counted - most first, then in the order first met: "2: it has no nll; 1: ...". */
function counted(whys: readonly string[]): string {
  const n = new Map<string, number>();
  for (const w of whys) n.set(w, (n.get(w) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([w, k]) => `${k}: ${w}`).join("; ");
}

/** A number as it is said back: to as many places as it needs, at most 6 after the point. */
const trim = (v: number) => String(Number(v.toFixed(6)));

/** What a Filter with no conditions says: on its card, where it would say *Ready*, and as its run is refused. */
const NO_CONDITIONS = "No conditions yet";

/**
 * What a Filter step still needs before it can run, its conditions as
 * typed: a line that does not read, said as `conditionsIn` says it; or
 * none at all - or nothing, where they read. What its card says where it
 * would say *Ready*, and why its run is refused.
 */
export function filterNeeds(text: string): string | undefined {
  const read = conditionsIn(text);
  if ("why" in read) return read.why;
  return read.conditions.length ? undefined : NO_CONDITIONS;
}

/** *Filter* on `entries`: *kept*, those that meet the conditions, in the order they came; *rest*, the others, each saying why. */
export function filter(entries: readonly Entry[], options: FilterOptions): NodeOutcome<"kept" | "rest"> {
  if (!options.conditions.length) return { ok: false, said: NO_CONDITIONS };
  for (const c of options.conditions) {
    const bad = badCondition(c);
    if (bad) return { ok: false, said: bad };
  }
  const kept: Entry[] = [];
  const rest: Entry[] = [];
  // (what each set aside did not meet, without its own value: what the line counts them by - each value stays on its entry)
  const restUnmet: string[] = [];
  // (kept where any is met, another not asked of it - no value, of another unit or kind: said, never passed over)
  const notAsked: string[] = [];
  let keptNotAsked = 0;
  for (const e of entries) {
    const no = options.unread?.(e);
    if (no) {
      rest.push(setAside(e, no));
      restUnmet.push(no);
      continue;
    }
    const results = options.conditions.map((c) => meets(e, c));
    const unmet = results.filter((r): r is Exclude<Met, true> => r !== true);
    const ok = options.match === "all" ? unmet.length === 0 : unmet.length < results.length;
    if (ok) {
      kept.push(e);
      const not = unmet.filter((r) => !r.asked);
      if (not.length) keptNotAsked++;
      notAsked.push(...not.map((r) => r.why));
    } else {
      rest.push(setAside(e, unmet.map((r) => r.why).join("; ")));
      restUnmet.push(unmet.map((r) => r.unmet ?? r.why).join("; "));
    }
  }
  const said =
    `${kept.length} of ${count(entries.length)} kept` +
    (keptNotAsked ? ` · ${keptNotAsked} of them with a condition not asked (${counted(notAsked)})` : "") +
    (rest.length ? ` · rest ${rest.length} (${counted(restUnmet)})` : "");
  return { ok: true, exits: { kept, rest }, said };
}

/** The comparisons as they may be typed, each with the one it is: ≤ as <=, ≥ as >=, ≠ as !=. */
const TYPED: Readonly<Record<string, Comparison>> = { "<": "<", "≤": "≤", "<=": "≤", ">": ">", "≥": "≥", ">=": "≥", "=": "=", "==": "=", "≠": "≠", "!=": "≠" };
/** What a comparison is typed with: a run of these, read whole - so that =< or ≥≥ is no comparison, not one and a value. */
const COMPARING = /[<>=!≤≥≠]+/;

/** Text split at each semicolon or line not inside double quotes; null where a quote is opened and not closed. */
function linesOf(text: string): string[] | null {
  const out: string[] = [];
  let line = "";
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && (ch === ";" || ch === "\n")) {
      out.push(line);
      line = "";
    } else line += ch;
  }
  if (quoted) return null;
  out.push(line);
  return out;
}

/**
 * Conditions as a chemist types them, one to a line or each after a
 * semicolon (one inside double quotes is a text's): a property, a
 * comparison (< ≤ > ≥ = ≠, or <= >= !=), and a value - a number, with its
 * unit where it has one ("energy ≤ -76.4 Eh", "nll < 30"); true or false;
 * "its" and a property, that property of the same entry ("last end = its
 * product"); else a text, in quotes or not (a text that begins with "its "
 * in quotes). Why not, of the
 * first that does not read: no comparison, or one Meno does not know (=<),
 * no property, a unit Meno does not know, nothing to compare with, a quote
 * not closed.
 */
export function conditionsIn(text: string): { conditions: Condition[] } | { why: string } {
  const lines = linesOf(text);
  if (!lines) return { why: "A quote is opened and not closed" };
  const conditions: Condition[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    // (the first comparison in it, read whole: what is before it the property, after it the value)
    const found = COMPARING.exec(line);
    if (!found) return { why: `"${line}" compares nothing: it takes a property, then < ≤ > ≥ = or ≠, then a value` };
    const compare = TYPED[found[0]];
    if (!compare) return { why: `"${line}": ${found[0]} is no comparison - it takes < ≤ > ≥ = or ≠ (or <= >= !=)` };
    const property = line.slice(0, found.index).trim();
    const value = line.slice(found.index + found[0].length).trim();
    if (!property) return { why: `"${line}" names no property` };
    if (!value) return { why: `"${line}" has nothing to compare with` };
    const number = /^([-+−]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)\s*(.*)$/.exec(value);
    if (number) {
      const unitText = number[2].trim();
      const unit = unitText ? unitNamed(unitText) : "none";
      if (!unit) return { why: `"${line}": ${unitText} is no unit Meno knows` };
      conditions.push({ property, compare, value: Number(number[1].replace("−", "-")), unit });
    } else if (/^its\s/.test(value)) {
      const its = value.slice(3).trim();
      conditions.push({ property, compare, its });
    } else if (value === "true" || value === "false") conditions.push({ property, compare, value: value === "true" });
    else conditions.push({ property, compare, value: /^".*"$/s.test(value) ? value.slice(1, -1) : value });
  }
  return { conditions };
}
