/**
 * The parts of a PDB entry a chemist names - a residue, what is near it, its
 * chain, the water - as sets of its residues, and so of its atoms; and those
 * a few letters typed name: "HIS 57", "A 57", "HEM", "chain B"
 * (docs/WORKSPACE.md, *Selecting in an entry*). Pure: over the entry's own
 * names and numbers (./biopolymer), as its file gives them.
 */
import { chainRuns, isWater, POCKET_REACH, type BioResidue, type Biopolymer } from "./biopolymer";

type Placed = readonly { el: string; x: number; y: number; z: number }[];

/** A residue as Meno names it: its name and number - "HIS 57", "SER 100A" with an insertion code. */
export const residueSaid = (r: Pick<BioResidue, "name" | "seq" | "iCode">): string => `${r.name} ${r.seq}${r.iCode}`;

/** The same with its chain after it, where its file gives one: "HIS 57 (A)". */
export const residueInChain = (r: Pick<BioResidue, "name" | "seq" | "iCode" | "chain">): string => `${residueSaid(r)}${r.chain ? ` (${r.chain})` : ""}`;

/** An atom of an entry as it is said under the pointer: its residue, its chain and its own name - "HIS 57 (A) NE2". */
export const atomSaid = (bp: Biopolymer, i: number): string => [residueInChain(bp.residues[bp.residueOf[i]]), bp.names[i]].filter(Boolean).join(" ");

/** A bond of an entry likewise: its residue - or both, where it joins two. */
export const bondSaid = (bp: Biopolymer, a1: number, a2: number): string => [...new Set([a1, a2].map((i) => residueInChain(bp.residues[bp.residueOf[i]])))].join(", ");

const members = new WeakMap<Biopolymer, number[][]>();

/** Each residue's atoms, by index, in the entry's order. */
function atomsByResidue(bp: Biopolymer): number[][] {
  let of = members.get(bp);
  if (!of) {
    const made: number[][] = bp.residues.map(() => []);
    bp.residueOf.forEach((r, i) => made[r]?.push(i));
    members.set(bp, (of = made));
  }
  return of;
}

/** The atoms of some of an entry's residues, in the entry's order. */
export function atomsOfResidues(bp: Biopolymer, residues: Iterable<number>): number[] {
  const of = atomsByResidue(bp);
  return [...new Set(residues)].flatMap((r) => of[r] ?? []).sort((a, b) => a - b);
}

/** The residues some of an entry's atoms are of, in the entry's order. */
export function residuesOfAtoms(bp: Biopolymer, atoms: Iterable<number>): number[] {
  const out = new Set<number>();
  for (const i of atoms) if (bp.residueOf[i] !== undefined) out.add(bp.residueOf[i]);
  return [...out].sort((a, b) => a - b);
}

/** Every residue the file gives one of these chains' letters: its polymer's, and the ligands, ions and water it numbers with them. */
export function residuesOfChains(bp: Biopolymer, chains: Iterable<string>): number[] {
  const of = new Set(chains);
  return bp.residues.flatMap((r, i) => (of.has(r.chain) ? [i] : []));
}

/** Every water of an entry. */
export const waterOf = (bp: Biopolymer): number[] => bp.residues.flatMap((r, i) => (isWater(r) ? [i] : []));

/**
 * The residues near some of an entry's - a chain's, a ligand, an ion, water left
 * out - none of them among those: each with an atom within `POCKET_REACH`
 * of one of theirs, where the atoms stand in `places` (x, y, z of each, in
 * ångströms: the frame shown). The atoms are sorted into cubes of that reach
 * first, so that it is as quick about a chain as about a ligand.
 */
export function residuesNear(bp: Biopolymer, places: ArrayLike<number>, residues: readonly number[]): number[] {
  const from = new Set(residues);
  const cell = (i: number, k: number) => Math.floor(places[3 * i + k] / POCKET_REACH);
  const cubes = new Map<string, number[]>();
  for (const i of atomsOfResidues(bp, from)) {
    const key = `${cell(i, 0)} ${cell(i, 1)} ${cell(i, 2)}`;
    const there = cubes.get(key);
    if (there) there.push(i);
    else cubes.set(key, [i]);
  }
  const near = new Set<number>();
  bp.residueOf.forEach((r, i) => {
    if (from.has(r) || near.has(r) || isWater(bp.residues[r])) return;
    const [x, y, z] = [cell(i, 0), cell(i, 1), cell(i, 2)];
    for (let a = x - 1; a <= x + 1; a++)
      for (let b = y - 1; b <= y + 1; b++)
        for (let c = z - 1; c <= z + 1; c++)
          for (const j of cubes.get(`${a} ${b} ${c}`) ?? [])
            if ((places[3 * i] - places[3 * j]) ** 2 + (places[3 * i + 1] - places[3 * j + 1]) ** 2 + (places[3 * i + 2] - places[3 * j + 2]) ** 2 <= POCKET_REACH ** 2) return void near.add(r);
  });
  return [...near].sort((a, b) => a - b);
}

/** The amino acids' one-letter codes, by their residues' names. */
const LETTERS: Record<string, string> = {
  ALA: "A", ARG: "R", ASN: "N", ASP: "D", CYS: "C", GLN: "Q", GLU: "E", GLY: "G", HIS: "H", ILE: "I",
  LEU: "L", LYS: "K", MET: "M", PHE: "F", PRO: "P", SER: "S", THR: "T", TRP: "W", TYR: "Y", VAL: "V",
};

/** A part of an entry named by what was typed: what it is called, and its residues. */
export type NamedPart = { name: string; residues: number[] };

/** The most parts offered for what was typed: the same number in more chains is reached by typing the chain with it. */
export const MOST_NAMED = 6;

/**
 * The parts of an entry that a few letters typed name, the likeliest first: a
 * residue by its number (57), with its name (HIS 57, H57) or its chain (A 57)
 * or both, in any order, and an insertion code after the number (100A); by
 * its name alone, every one so named and - where they are few - each; a chain
 * ("chain B"; its letter alone); "water"; "ligand". `first`, a chain - the
 * pointer's - whose residues come before the other chains' of the same number.
 * A letter that is a chain's and an amino acid's code (H 57) is read as both.
 * Water comes last. None, where nothing of the entry is so named.
 */
export function partsNamed(bp: Biopolymer, atoms: Placed, text: string, first?: string): NamedPart[] {
  const said = text.trim();
  const found = readAsPart(bp, atoms, said, first);
  if (found.length) return found;
  // (a word after the number, as Meno itself writes a residue - HIS 57 (A) - read as one before it)
  const after = /^(.*\d[A-Za-z]?)(?:\s+([^\s()]+)|\s*\(([^\s()]+)\))$/.exec(said);
  return after ? readAsPart(bp, atoms, `${after[2] ?? after[3]} ${after[1]}`, first) : [];
}

/** The parts that some words name, the number of a residue coming last (`partsNamed`). */
function readAsPart(bp: Biopolymer, atoms: Placed, said: string, first: string | undefined): NamedPart[] {
  if (!said) return [];
  const chains = [...new Set(bp.residues.map((r) => r.chain))];
  const named = (p: NamedPart): NamedPart[] => (p.residues.length ? [p] : []);
  const chainCalled = (word: string) => chains.find((c) => c !== "" && c === word) ?? chains.find((c) => c !== "" && c.toLowerCase() === word.toLowerCase());
  const chainPart = (c: string | undefined) => (c === undefined ? [] : named({ name: `Chain ${c}`, residues: residuesOfChains(bp, [c]) }));
  // (in the order offered: the pointer's chain, the rest as the file has them; water after everything else)
  const rank = (i: number) => (isWater(bp.residues[i]) ? 2 : 0) + (first !== undefined && bp.residues[i].chain !== first ? 1 : 0);
  const each = (which: readonly number[]): NamedPart[] => [...which].sort((a, b) => rank(a) - rank(b) || a - b).map((i) => ({ name: residueInChain(bp.residues[i]), residues: [i] }));

  const word = /^chain\s+(\S+)$/i.exec(said);
  if (word) return chainPart(chainCalled(word[1]));
  if (/^water$/i.test(said)) return named({ name: "All water", residues: waterOf(bp) });
  if (/^ligands?$/i.test(said)) {
    const inRun = new Set(chainRuns(bp, atoms).flatMap((run) => run.residues));
    return each(bp.residues.flatMap((r, i) => (!inRun.has(i) && !isWater(r) ? [i] : []))).slice(0, MOST_NAMED);
  }

  const named3 = (r: BioResidue, w: string) => r.name.toLowerCase() === w.toLowerCase();
  const lettered = (r: BioResidue, w: string) => w.length === 1 && LETTERS[r.name] === w.toUpperCase();
  const inChain = (r: BioResidue, w: string) => r.chain !== "" && r.chain.toLowerCase() === w.toLowerCase();
  // (one word before a number, or none: a residue's name, its one-letter code or its chain; two: one of each, in either order)
  const fits = (r: BioResidue, words: readonly string[]): boolean =>
    words.length === 0 ||
    (words.length === 1 && (named3(r, words[0]) || lettered(r, words[0]) || inChain(r, words[0]))) ||
    (words.length === 2 && [words, [words[1], words[0]]].some(([c, n]) => inChain(r, c) && (named3(r, n) || lettered(r, n))));

  const numbered = /^(.*?)(-?\d+)([A-Za-z]?)$/.exec(said);
  if (numbered) {
    const words = numbered[1].split(/[\s:/]+/).filter(Boolean);
    const seq = Number(numbered[2]);
    const after = numbered[3];
    const which = (fine: (r: BioResidue) => boolean) => bp.residues.flatMap((r, i) => (r.seq === seq && fine(r) && fits(r, words) ? [i] : []));
    // (a letter after the number: its insertion code - or else, no residue having it, its chain)
    const coded = which((r) => !after || r.iCode.toLowerCase() === after.toLowerCase());
    const found = coded.length ? coded : which((r) => inChain(r, after));
    if (found.length) return each(found).slice(0, MOST_NAMED);
  }

  // (no number: every residue of a name - of one chain, where it is said with it - and a chain by its letter alone)
  const words = said.split(/[\s:/]+/).filter(Boolean);
  if (words.length > 2) return [];
  const all = bp.residues.flatMap((r, i) => ((words.length === 1 ? named3(r, words[0]) : [words, [words[1], words[0]]].some(([c, n]) => inChain(r, c) && named3(r, n))) ? [i] : []));
  const where = words.length === 2 && all.length ? ` in chain ${bp.residues[all[0]].chain}` : "";
  if (all.length && all.every((i) => isWater(bp.residues[i]))) return named({ name: `All water${where}`, residues: all });
  const byName = all.length > 1 ? [{ name: `All ${all.length.toLocaleString("en")} ${bp.residues[all[0]].name}${where}`, residues: all }, ...(all.length < MOST_NAMED ? each(all) : [])] : each(all);
  return [...byName, ...(words.length === 1 ? chainPart(chains.find((c) => c === words[0])) : [])];
}
