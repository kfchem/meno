/**
 * The letters a name says, R S r s E Z, kept beside a structure that is not yet the whole compound. A sugar's group is read with an atom in
 * the sugar's place, and what a letter means is settled by rank (P-92.1), which that atom changes: so the letters go along to the finished
 * structure, in a line as an atom's class, and are settled there.
 */
import { cipLabels } from "../cip";
import type { IdentityInput } from "../identity";
import { readSmiles, writeSmiles } from "../smiles";

export type Letter = { label: string; atom?: number; bond?: number };
export type Lettered = IdentityInput & { letters?: readonly Letter[] };

/** By their class in a line, from 1; E and Z are on an atom of the double bond. */
const CLASSES = ["R", "S", "r", "s", "E", "Z"];
const TURNED: Readonly<Record<string, string>> = { R: "S", S: "R" };
/** Letters of one structure whose arrangements are all tried where turning the wrong ones does not settle them. */
const MOST_TURNED = 8;

/** The letters of the mirror image; r and s, E and Z are the same there. */
export const lettersTurned = (m: Lettered): Lettered => (m.letters ? { ...m, letters: m.letters.map((l) => ({ ...l, label: TURNED[l.label] ?? l.label })) } : m);

export function lineFrom(w: Lettered, at: number): string {
  const cls = new Map((w.letters ?? []).map((l) => [l.atom ?? w.bonds[l.bond!].a, CLASSES.indexOf(l.label) + 1]));
  return writeSmiles(
    w.atoms.map((a, i) => ({ el: a.el, hs: a.hs ?? 0, ...(a.charge ? { charge: a.charge } : {}), ...(cls.has(i) ? { cls: cls.get(i)! } : {}), ...(a.tetra ? { tetra: { neighbours: [...a.tetra.neighbours], volume: a.tetra.volume } } : {}) })),
    w.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order, ...(b.stereo ? { cisTrans: { refs: [b.stereo.refs[0], b.stereo.refs[1]] as [number, number], cis: b.stereo.cis } } : {}) })),
    at,
  );
}

export function inputOf(line: string): Lettered {
  const s = readSmiles(line);
  const letters = s.atoms.flatMap((a, atom): Letter[] => {
    const label = a.cls ? CLASSES[a.cls - 1] : undefined;
    if (!label) return [];
    return label === "E" || label === "Z" ? [{ label, bond: s.bonds.findIndex((b) => b.cisTrans && (b.a1 === atom || b.a2 === atom)) }] : [{ label, atom }];
  });
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) })),
    bonds: s.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order, ...(b.cisTrans ? { stereo: { refs: b.cisTrans.refs, cis: b.cisTrans.cis } } : {}) })) as IdentityInput["bonds"],
    ...(letters.length ? { letters } : {}),
  };
}

/** A descriptor can hang on another's, r and s above all: each turned that is not as said, until all are. Left are those that cannot be. */
export function turnedAsSaid<T>(set: readonly T[], wrongNow: () => T[], turn: (s: T) => void): T[] {
  for (let round = 0; set.length; round++) {
    const wrong = wrongNow();
    if (!wrong.length) break;
    if (round > set.length + 1) {
      // (centres that hang on one another round a ring: every arrangement in turn, one centre turned at a step)
      if (set.length <= MOST_TURNED) for (let k = 1; k < 2 ** set.length; k++) {
        turn(set[Math.log2(k & -k)]);
        if (!wrongNow().length) return [];
      }
      return wrong;
    }
    for (const s of wrong) turn(s);
  }
  return [];
}

/** Those of `said` that the structure does not have. */
export function notAsSaid<T extends { atom?: number; bond?: number }>(m: IdentityInput, said: readonly T[], label: (s: T) => string): T[] {
  const l = cipLabels(m, { centres: said.flatMap((s) => (s.atom != null ? [s.atom] : [])), bonds: said.flatMap((s) => (s.bond != null ? [s.bond] : [])) });
  return said.filter((s) => {
    const r = s.atom != null ? l.centres.get(s.atom) : l.bonds.get(s.bond!);
    return !r || !("label" in r) || r.label !== label(s);
  });
}

/** The finished structure, each letter settled in it, or a letter that cannot be had there. */
export function settledInWhole({ letters = [], ...m }: Lettered): IdentityInput | { cannot: Letter } {
  if (!letters.length) return m;
  const atoms = [...m.atoms];
  const bonds = [...m.bonds];
  const left = turnedAsSaid(letters, () => notAsSaid({ ...m, atoms, bonds }, letters, (l) => l.label), ({ atom, bond }) => {
    if (atom != null) atoms[atom] = { ...atoms[atom], tetra: { ...atoms[atom].tetra!, volume: -atoms[atom].tetra!.volume as 1 | -1 } };
    else bonds[bond!] = { ...bonds[bond!], stereo: { ...bonds[bond!].stereo!, cis: !bonds[bond!].stereo!.cis } };
  });
  return left.length ? { cannot: left[0] } : { ...m, atoms, bonds };
}
