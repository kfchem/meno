/** *Enumerate*'s positions and groups read as they are typed: what its options say beside each, and which atoms a template's positions name. What is made of them is `substituents`'. */
import type { LineRead } from "../../../../lib/options";
import { formulaCharged } from "../chem/resolve";
import type { OptionRead } from "./enumerate";
import { readOption } from "./enumerateRead";

/** The ids a step's positions option holds: written as numbers apart ("12 15"), in any order. */
export function positionIds(text: string): number[] {
  return [...new Set(text.split(/[\s,]+/).filter(Boolean).map(Number).filter(Number.isInteger))];
}

/** An option as it is said in a product's choices: its label, its SMILES, or its element. */
export const said = (o: OptionRead) => (o.as === "element" ? o.formula : o.label);

/** What each line of the groups was read as, line for line, as the step shows beside them: the group's formula ("OTBS · C6H15OSi" where it reads as other than typed), or why not. */
export function groupsReadAs(text: string): LineRead[] {
  return text.split(/\r?\n/).map((raw): LineRead => {
    const line = raw.normalize("NFKC").trim();
    if (!line) return { said: "" };
    const read = readOption(line);
    if ("problem" in read) return { said: read.problem, problem: true };
    return { said: read.as === "label" && read.label !== line ? `${read.label} · ${formulaCharged(read)}` : formulaCharged(read) };
  });
}
