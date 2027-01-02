/**
 * What a structure's chip says of it (docs/WORKSPACE.md, *Properties under a structure*): a row each - its name, its value with the
 * digits set low and the charge high, and what its menu copies - from the numbers of `chem/massesOfDrawn`; and when those are asked for:
 * once for a structure, never as it is only moved.
 */
import { massesOfDrawn } from "../chem/massesOfDrawn";
import { structuresApart } from "../chem/pieces";
import type { Model } from "../store/types";

/** A piece of a row's words: on the line, or set low or high. */
export type SetRun = { text: string; set?: "low" | "high" };
export type PropertyRow = { key: string; label: SetRun[]; value: SetRun[]; /** Its value as its menu copies it, and the item's words; none where a reason stands there. */ copy?: { name: string; text: string }; /** Its line of *Copy all*. */ line: string };

const minus = (t: string) => t.replace(/-/g, "\u2212");

/** A formula's text with its digits low and its charge high; a nuclide's number before its symbol high. */
export function formulaRuns(formula: string): SetRun[] {
  const out: SetRun[] = [];
  // (one sign at the end is a charge of one, the digits before it the last atom's count: C2H3O2-)
  const charge = /[+-]$/.exec(formula)?.[0] ?? "";
  const rest = charge ? formula.slice(0, -1) : formula;
  for (const m of rest.matchAll(/\[(\d+)([A-Z][a-z]?)\]|(\d+)|(\D)/g)) {
    if (m[1]) out.push({ text: "[" }, { text: m[1], set: "high" }, { text: `${m[2]}]` });
    else if (m[3]) out.push({ text: m[3], set: "low" });
    else if (out.length && !out[out.length - 1].set) out[out.length - 1].text += m[4];
    else out.push({ text: m[4] });
  }
  if (charge) out.push({ text: minus(charge), set: "high" });
  return out;
}

/** An ion's name with its charge high: [M+H]+, M2+. */
function ionRuns(ion: string): SetRun[] {
  const m = /^(\[.*\]|M)(.*)$/.exec(ion);
  return m ? [{ text: minus(m[1]) }, { text: minus(m[2]), set: "high" }] : [{ text: minus(ion) }];
}

/** The rows of `part`, one structure: where it has no numbers at all, one row with the reason. */
export function propertyRows(part: Model): PropertyRow[] {
  const m = massesOfDrawn(part);
  if ("why" in m) return [{ key: "why", label: [], value: [{ text: m.why }], line: m.why }];
  const row = (key: string, label: string, name: string, of: { text: string } | { why: string }): PropertyRow =>
    "why" in of
      ? { key, label: [{ text: label }], value: [{ text: of.why }], line: `${label}: ${of.why}` }
      : { key, label: [{ text: label }], value: [{ text: of.text }], copy: { name: `Copy ${name}`, text: of.text }, line: `${label}: ${of.text}` };
  const plain = minus(m.formula);
  return [
    { ...row("formula", "Formula", "formula", { text: plain }), value: chargedFormula(m.formula, m.charge) },
    row("weight", "Mol. wt.", "molecular weight", m.weight),
    row("exactMass", "Exact mass", "exact mass", m.exactMass),
    // (as an experimental part has it: Anal. Calcd: C, 52.14; H, 13.13)
    "why" in m.analysis ? row("analysis", "Anal.", "", m.analysis) : { ...row("analysis", "Anal.", "elemental analysis", { text: `Calcd: ${m.analysis.text}` }), line: `Anal. Calcd: ${m.analysis.text}` },
    ...m.ions.map((i): PropertyRow => {
      const ion = minus(i.ion);
      const of = i.of ? ` (M = ${minus(i.of)})` : "";
      return {
        key: `ion:${i.ion}:${i.of ?? ""}`,
        label: ionRuns(i.ion),
        value: [{ text: i.mz }, ...(i.of ? [{ text: "  M = " }, ...formulaRuns(i.of)] : [])],
        copy: { name: `Copy m/z of ${ion}${of}`, text: i.mz },
        line: `m/z ${ion}: ${i.mz}${of}`,
      };
    }),
  ];
}

/** `formula` set, its charge's digits high with its sign where it is more than one: SO4 2-. */
function chargedFormula(formula: string, charge: number): SetRun[] {
  const n = Math.abs(charge);
  if (n < 2) return formulaRuns(formula);
  const body = formula.slice(0, formula.length - `${n}+`.length);
  return [...formulaRuns(body), { text: minus(formula.slice(body.length)).trim(), set: "high" }];
}

/** A chip to draw: the atom that says it, its structure's atoms by their places in the drawing, and its rows. */
export type PropertiesChip = { atom: number; at: readonly number[]; rows: PropertyRow[] };

/** What of an atom or a bond the numbers go by: neither where it stands nor its look. */
const ASIDE = new Set(["x", "y", "z", "color", "highlight", "weight", "propertiesShown", "stereoShown", "stereoAt", "chargeAt", "numberShown", "numberText", "level"]);
const chemistryOf = (x: object): string => JSON.stringify(x, (k, v) => (ASIDE.has(k) ? undefined : v));

/** Whether `now` is `was` with atoms only moved: the same bonds, and each atom itself but for its place. */
function onlyMoved(was: Model, now: Model): boolean {
  if (was.bonds !== now.bonds || was.atoms.length !== now.atoms.length) return false;
  return was.atoms.every((a, i) => {
    const b = now.atoms[i];
    if (a === b) return true;
    const keys = Object.keys(b) as (keyof typeof b)[];
    return keys.length === Object.keys(a).length && keys.every((k) => k === "x" || k === "y" || a[k] === b[k]);
  });
}

/**
 * The chips of a drawing, asked each time it changes (`rowsOf`: `propertyRows`): atoms only moved ask nothing, and an edit asks for a
 * structure only where its own atoms or bonds are not as they were.
 */
export function propertiesReader(rowsOf: (part: Model) => PropertyRow[] = propertyRows): (model: Model) => readonly PropertiesChip[] {
  let was: Model | null = null;
  let chips: readonly PropertiesChip[] = [];
  let known = new Map<string, PropertyRow[]>();
  return (model) => {
    if (was && (was === model || onlyMoved(was, model))) {
      was = model;
      return chips;
    }
    was = model;
    if (!model.atoms.some((a) => a.propertiesShown)) return (chips = []);
    const place = new Map(model.atoms.map((a, i) => [a.id, i]));
    const kept = new Map<string, PropertyRow[]>();
    chips = structuresApart(model).flatMap((s) => {
      const said = s.atoms.find((a) => a.propertiesShown);
      if (!said) return [];
      const key = s.atoms.map(chemistryOf).join() + s.bonds.map(chemistryOf).join();
      const rows = kept.get(key) ?? known.get(key) ?? rowsOf(s);
      kept.set(key, rows);
      return [{ atom: said.id, at: s.atoms.map((a) => place.get(a.id)!), rows }];
    });
    known = kept;
    return chips;
  };
}
