/**
 * The H a group's label writes, as an arrow between atoms comes to it (docs/REFERENCES.md, `atom:12/h`): read from the label's units
 * (./abbreviations `labelUnits`) as a chemist reads them, so that the H of NHt-Bu is one and the H of a group's name is none - THP,
 * Hex, PhthN.
 */
import { abbreviationOf, abbreviationStructure, labelUnits } from "./abbreviations";
import { isElementSymbol } from "../roles/molblock";

/** The H a label writes: the element it is on, and whether that is the atom the label is bonded by (OH, NHBoc) or one further in (CO2H, OCH2Ph). */
export type WrittenH = { readonly on: string; readonly bonded: boolean };

/** Atoms with one bond: an H written after one is on the atom before it - CF2H. */
const ENDS = new Set(["F", "Cl", "Br", "I"]);

/** A label's elements and groups in the order written, with their counts, what parentheses hold among them. */
function piecesOf(label: string, known: boolean): string[] {
  const units = labelUnits(label);
  return units.flatMap((u) => {
    const held = /^\((.*)\)\d*$/.exec(u);
    if (held) return piecesOf(held[1], known);
    // (a reagent's name met within a group Meno knows is no name there: NHSO2CF3 is N, H, S, ..., not NHS)
    return known && units.length > 1 && abbreviationOf(u)?.kind === "reagent" ? (u.match(/[A-Z][a-z]?\d*/g) ?? [u]) : [u];
  });
}

/** The H the label of a group writes - of several, the first beside its atom - or null where it writes none. */
export function hydrogenWritten(label: string): WrittenH | null {
  if (!/H/.test(label)) return null;
  const pieces = piecesOf(label, abbreviationStructure(label) != null);
  const element = (k: number) => {
    const el = pieces[k]?.replace(/\d+$/, "") ?? "";
    return el !== "H" && isElementSymbol(el) ? el : null;
  };
  const h = pieces.findIndex((p) => /^H\d*$/.test(p));
  if (h < 0) return null;
  // (the atom it is written after; none before it - H2N, BocHN - the one it is written before)
  let at = h - 1;
  while (at >= 0 && (!element(at) || ENDS.has(element(at)!))) at--;
  if (at < 0) at = pieces.findIndex((_, k) => k > h && element(k));
  const on = at < 0 ? null : element(at);
  if (!on) return null;
  // (the atom bonded is the first written - or, a label turned round with its bond, H2N or MeHN, the last)
  const one = !/\d$/.test(pieces[at]);
  return { on, bonded: one && (at === 0 || (!element(0) && !pieces.some((_, k) => k > at && element(k)))) };
}
