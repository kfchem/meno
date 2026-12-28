/**
 * How many times a repeat unit in brackets comes (docs/EDITOR-2D.md,
 * *Brackets round a repeat unit*). A unit's brackets carry a count: a whole
 * number, and the unit is there that many times; or a letter - a polymer's
 * n - and how many times is not stated. Such a structure is in one state,
 * *repeat count not stated*, and is given no formula, mass, SMILES, 3D
 * structure or identity, as a metal whose ligands are not stated is given
 * none (./ligandsNotStated): one unit's would be wrong. So is a unit whose
 * count is whole but which cannot be repeated as it is drawn.
 *
 * Pure: no DOM, no Tauri, no network.
 */
import type { SgroupMark } from "./molecule";

/** The file format's groups whose atoms come more often than they are drawn: a repeat unit, and a polymer given by its monomers or its parts, whose own count is never written. */
const REPEATED: ReadonlySet<string> = new Set(["SRU", "MON", "MER", "COP", "CRO", "GRA", "MOD", "ANY"]);

/** Whether a group's atoms come more often than they are drawn. */
export const isRepeated = (g: Pick<SgroupMark, "type">): boolean => REPEATED.has(g.type);

/** An atom as far as the groups it is in go. */
type InGroups = { sgroups?: SgroupMark[] };

/** An atom out of the repeat units it was in - those `of` names, or all of them; the other groups it is in - data, an abbreviation - kept. */
export function withoutUnits<A extends InGroups>(a: A, of?: ReadonlySet<number>): A {
  const leaves = (g: SgroupMark) => isRepeated(g) && (!of || of.has(g.id));
  if (!a.sgroups?.some(leaves)) return a;
  const { sgroups, ...rest } = a;
  const kept = sgroups.filter((g) => !leaves(g));
  return (kept.length ? { ...rest, sgroups: kept } : rest) as A;
}

/** Whether a repeat unit's brackets stand within a group, `atoms`, round some of it and not all: no label stands for such a group, as it says no count. */
export function holdsUnit(atoms: readonly InGroups[]): boolean {
  const held = new Map<number, number>();
  for (const a of atoms) for (const g of a.sgroups ?? []) if (isRepeated(g)) held.set(g.id, (held.get(g.id) ?? 0) + 1);
  return [...held.values()].some((n) => n < atoms.length);
}

/** The groups an atom drawn out of a label is in: its own, `own`, and the repeat units the label is in, `label`'s - whichever atom of the label's group it is. */
export function unitsOnto(own: SgroupMark[] | undefined, label: SgroupMark[] | undefined): InGroups {
  const units = (label ?? []).filter((g) => isRepeated(g) && !own?.some((o) => o.id === g.id));
  return units.length ? { sgroups: [...(own ?? []), ...units] } : {};
}

/** What the state is called, where a step counts the structures it set aside by why. */
export const REPEATS_NOT_STATED = "repeat count not stated";
/** What a structure is called there whose units have a count, but cannot be written out so many times. */
export const REPEATS_NOT_WRITTEN = "repeat units not written out";
/** Which of the two a reason (`REPEATS_WHY`, `tooManyRepeated`) is of. */
export const repeatState = (why: string): string => (why === REPEATS_WHY.count ? REPEATS_NOT_STATED : REPEATS_NOT_WRITTEN);

/** Why a structure with a repeat unit is given no formula, SMILES, 3D structure or identity: each in a sentence's end. */
export const REPEATS_WHY = {
  /** Its count a letter, or none. */
  count: "how many times its repeat unit comes is not stated",
  /** Not joined to the rest by two single bonds. */
  joined: "its repeat unit is not joined by two single bonds, so it cannot be repeated",
  /** Which of its ends is bonded to which is not given. */
  ends: "how its repeat units are joined to each other is not stated",
  /** A wedge on both bonds the brackets stand on: one bond between two units cannot carry both. */
  wedges: "its repeat unit has a wedge on both bonds through its brackets, so it cannot be repeated",
  /** In a ring, with a configuration where the last unit closes it. */
  ring: "its repeat unit closes a ring at a stereocentre or a double bond, so it cannot be repeated",
} as const;

/** Why a structure is not written out with its repeat units: too many atoms, `most` the most it may have. */
export const tooManyRepeated = (atoms: number, most: number): string =>
  `with its repeat units written out it has ${atoms.toLocaleString("en")} atoms, more than the ${most.toLocaleString("en")} allowed`;

/** A count as typed or read from a file, as a whole number of one or more: "16" is 16; "n", "2-5", "0" and nothing are null. */
export function wholeCount(label: string | undefined): number | null {
  const t = label?.trim() ?? "";
  if (!/^\d{1,9}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 ? n : null;
}
