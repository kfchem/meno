/**
 * An ion by its name alone, and the endings that take a hydron or a hydride from the parent (P-72.2.2.1, P-73.2.2.1).
 * The words are rows of `table/ions.ts`.
 */
import type { Piece } from "./build";
import type { Ending } from "./grammar";
import { AROMATIC_NAMES } from "./table/aromaticNames";
import { CHARGE_NUMBER, HYDROGEN, IONS, METAL_AMIDE } from "./table/ions";
import * as say from "./refusals";

type Read<T> = T | { stopped: { said: string; at: number; to: number } };

type Charges = { /** Whether the whole has a charge. */ net: boolean; /** Whether a part of it has a positive one. */ plus: boolean };

/** Whether an anion's name says how many hydrogens are left: an ester of two words does not ("methyl phosphate"), but where it names one or its groups have the cation. An amide of no acid is the word of a metal's salt. */
const saidWhole = (name: string, { plus }: Charges): boolean => plus || (!name.toLowerCase().endsWith(METAL_AMIDE) && (!name.includes(" ") || name.toLowerCase().includes(HYDROGEN)));

const lastOf = (word: string): string => word.slice(-3).toLowerCase();
const LAST = { cation: new Set([...IONS, ...AROMATIC_NAMES].filter((r) => r.ion === "cation").map((r) => lastOf(r.word))), anion: new Set(IONS.filter((r) => r.ion === "anion").map((r) => lastOf(r.word))) };
/** Whether a name can be an ion's by its last letters: asked first, as reading a name again takes as long as reading it did. */
const endsAs = (name: string, role: "cation" | "anion"): boolean => LAST[role].has(lastOf(name.replace(/[)\]}]+$/, "")));

/** The ending of a cation by a hydride gone. */
export const YLIUM = IONS.find((r) => r.value === 0)!;
/** The atoms of a parent that take a hydron, nitrogen before the others. */
export const HYDRONATED = [["N"], ["P", "As"], ["O", "S", "Se", "Te"]];

/** The charge of the whole in brackets at a name's end (P-65.6.2.3.2): the name before it, and the charge. */
export function numbered(name: string): { name: string; charge: number } | null {
  const m = CHARGE_NUMBER.exec(name);
  return m && { name: name.slice(0, m.index), charge: Number(m[1]) * (m[2] === "+" ? 1 : -1) };
}

/** What is no compound's name may be an ion's: a cation, an anion, or a zwitterion, whose name ends as that of an anion (P-74.2.2). */
export function orIon<T extends object>(name: string, compound: Read<T>, charges: (read: T) => Charges, as: (role: "cation" | "anion") => Read<T>): Read<T> {
  if (!("stopped" in compound)) {
    // (an acid's ester with one charge in its groups and a place left: the acid's own charge is what "-ate" says, P-65.6.3.3.2, and no hydrogen was named)
    if (!charges(compound).net) return compound;
    const anion = as("anion");
    return "stopped" in anion ? compound : anion;
  }
  for (const role of ["cation", "anion"] as const) {
    if (!endsAs(name, role)) continue;
    const ion = as(role);
    if (!("stopped" in ion) && (role === "cation" || saidWhole(name, charges(ion)))) return ion;
  }
  return compound;
}

/** The parent with a hydron gone ("ide") or a hydride ("ylium") at the places named, or at its one place. */
export function recharged(p: Piece, { row, n, locants }: Ending, stop: (said: string) => never, on: string): Piece[] {
  const charge = row.value === -1 ? -1 : 1;
  const room = p.open.filter((a) => p.atoms[a].h > 0 && !p.atoms[a].charge);
  const at = locants ? locants.map((l) => p.places.get(l) ?? stop(say.noPlace(l, on))) : n === 1 && (room.length === 1 || p.even) ? [room[0]] : [];
  if (!at.length || new Set(at).size < at.length || at.some((a) => !room.includes(a))) return stop(say.nowhere(row.word, on));
  const next = { ...p, atoms: p.atoms.map((a, i) => (at.includes(i) ? { ...a, charge, h: a.h - 1 } : { ...a })) };
  return [{ ...next, open: p.open.filter((a) => next.atoms[a].h > 0) }];
}
