/**
 * An ion by its name alone, and the endings that take a hydron or a hydride from the parent (P-72.2.2.1, P-73.2.2.1).
 * The words are rows of `table/ions.ts`.
 */
import type { Piece } from "./build";
import type { Ending } from "./grammar";
import type { IdentityInput } from "../identity";
import { AROMATIC_NAMES } from "./table/aromaticNames";
import { CHARGE_NUMBER, HYDROGEN, IONS, METAL_AMIDE, PARTIAL_ESTERS } from "./table/ions";
import * as say from "./refusals";
import { TABLE } from "./table/index";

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

/** A compound of one carboxyl group and one amine with the acid's hydron on that amine, or null: of two of either the word "zwitterion" does not say which (P-103.2.4.4, P-103.2.4.1). */
export function asZwitterion(m: IdentityInput): IdentityInput | null {
  const on = (i: number) => m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
  const double = (i: number, els: RegExp) => on(i).some((n) => n.order > 1 && els.test(m.atoms[n.to].el));
  const acids = m.atoms.flatMap((a, i) => (a.el === "O" && a.hs === 1 && on(i).some((n) => m.atoms[n.to].el === "C" && double(n.to, /^O$/)) ? [i] : []));
  // (any other nitrogen that takes a hydron, as imidazole's or a guanidine's, is one too many; indole's takes none)
  const bases = m.atoms.flatMap((a, i) => (a.el === "N" && !on(i).some((n) => double(n.to, /^[OS]$/)) && !(on(i).every((n) => n.order === 1) && on(i).filter((n) => double(n.to, /^C$/)).length > 1) ? [i] : []));
  if (acids.length !== 1 || bases.length !== 1 || on(bases[0]).some((n) => n.order > 1 || m.atoms[n.to].el !== "C" || double(n.to, /./)) || m.atoms.some((a) => a.charge)) return null;
  return { ...m, atoms: m.atoms.map((a, i) => (i === acids[0] ? { ...a, hs: 0, charge: -1 } : i === bases[0] ? { ...a, hs: (a.hs ?? 0) + 1, charge: 1 } : a)) };
}

/** The prefixes of an acid's group that say its charge: "carboxylato". */
const CHARGED_PREFIXES = new RegExp(TABLE.filter((r) => r.kind === "prefix" && /\[[OS]-\]/.test(r.structure ?? "") && !/\+/.test(r.structure ?? "")).map((r) => r.word).join("|"));
/** Whether a name says each of its charges in words, so that a number behind it can only repeat them: "4-carboxylatobutanoate" is the dianion. */
export const chargesInWords = (name: string): boolean => CHARGED_PREFIXES.test(name.toLowerCase());

/** Whether a name is an ester's with one group on an acid that has room for more, and does not say that hydrogen is there: "phenyl phosphate". */
export function oneGroupOnly(name: string, { atoms, bonds }: IdentityInput): boolean {
  const low = name.toLowerCase();
  if (!PARTIAL_ESTERS.some((w) => low.endsWith(` ${w}`)) || low.includes(HYDROGEN)) return false;
  const acid = (i: number) => bonds.filter((b) => b.a === i || b.b === i).filter((b) => { const x = atoms[b.a === i ? b.b : b.a]; return x.el === "O" && (x.hs ?? 0) > 0; }).length;
  return atoms.some((a, i) => (a.el === "S" && acid(i) === 1) || (a.el === "P" && acid(i) === 2));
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
  const charge = row.value! < 0 ? -1 : 1;
  // (a hydride ion comes with its hydrogen, a hydron leaves one, and a hydride gone takes one)
  const hydrogens = row.value === -2 ? 1 : -1;
  // (and carbon, nitrogen, oxygen and fluorine have no place for one more)
  const room = p.open.filter((a) => p.atoms[a].h > 0 && !p.atoms[a].charge && !(hydrogens > 0 && /^[CNOF]$/.test(p.atoms[a].el)));
  // (the two places of ethyne, one hydrogen on each, are not said: "ethynediide")
  const all = n === 2 && room.length === 2 && charge < 0 && room.every((a) => p.atoms[a].h === 1);
  const at = locants ? locants.map((l) => p.places.get(l) ?? stop(say.noPlace(l, on))) : n === 1 && (room.length === 1 || p.even) ? [room[0]] : all ? room : [];
  if (!at.length || new Set(at).size < at.length || at.some((a) => !room.includes(a))) return stop(say.nowhere(row.word.replace(/[()]/g, ""), on));
  const next = { ...p, atoms: p.atoms.map((a, i) => (at.includes(i) ? { ...a, charge, h: a.h + hydrogens } : { ...a })) };
  return [{ ...next, open: p.open.filter((a) => next.atoms[a].h > 0) }];
}
