/**
 * Whether a PDB entry's chains go on beyond the atoms it has of them
 * (docs/WORKSPACE.md, *A protein's hydrogens*): of a chain's first residue
 * with atoms, whether the chain begins with it or has residues before it
 * that the entry does not place; of its last, the same after it.
 *
 * Its sequence (SEQRES) says so where the chain's first residues stand in
 * one place of it alone: at its beginning, or further on. Else the entry's
 * list of residues not located (REMARK 465) does, by their numbers. Where
 * neither does - the entry has neither, or the residues are not its
 * sequence's - nothing is said, and it is not known.
 *
 * Pure: over residues.
 */
import type { Biopolymer, BioResidue } from "./biopolymer";
import type { PdbEntry } from "./pdb";
import { standardName } from "./chainResidues";
import { chainResidues } from "./residueBonds";

type Numbered = { seq: number; iCode: string };

/**
 * Whether the residues of one number have their insertion letters going
 * down along the chain - 1B, 1A, 1 - as the chains or the list of those not
 * located have two of them in turn (`rows`, the first that does): the format
 * says only that the letter tells them apart (ATOM, iCode). Undefined, where
 * none says.
 */
function lettersFall(seq: number, rows: readonly (readonly Numbered[])[]): boolean | undefined {
  for (const row of rows) {
    const k = row.findIndex((r, i) => i > 0 && r.seq === seq && row[i - 1].seq === seq && r.iCode !== row[i - 1].iCode);
    if (k > 0) return row[k].iCode < row[k - 1].iCode;
  }
  return undefined;
}

/** Where a stretch of residues - each by the names it is given - stands in a sequence: every place it could begin. */
function placesIn(sequence: readonly string[], stretch: readonly (readonly string[])[]): number[] {
  return sequence.flatMap((_, p) => (p + stretch.length <= sequence.length && stretch.every((names, k) => names.includes(sequence[p + k])) ? [p] : []));
}

/** A biopolymer with its chains' first and last residues marked as the entry says its chains go on beyond them, or begin and end with them (`BioResidue` `unseen`, `tip`). */
export function withUnseen(bp: Biopolymer, atoms: readonly { el: string; x: number; y: number; z: number }[], entry: Pick<PdbEntry, "missing" | "sequences">): Biopolymer {
  if (!entry.missing.length && !Object.keys(entry.sequences).length) return bp;
  // (each chain's residues, by place: two found at one are one step of it)
  const chains = new Map<string, number[][]>();
  for (const r of chainResidues({ biopolymer: bp, atoms })) {
    const its = bp.residues[r];
    const steps = chains.get(its.chain) ?? [];
    chains.set(its.chain, steps);
    const last = steps.length ? bp.residues[steps[steps.length - 1][0]] : null;
    if (last && last.seq === its.seq && last.iCode === its.iCode) steps[steps.length - 1].push(r);
    else steps.push([r]);
  }
  /** What is said of each first and last residue: whether its chain goes on before it, and after. */
  const said = new Map<number, { before?: boolean; after?: boolean }>();
  for (const [chain, steps] of chains) {
    const at = steps.map((s): Numbered => bp.residues[s[0]]);
    const [first, last] = [at[0], at[at.length - 1]];
    const gone = entry.missing.flatMap((r): Numbered[] => (r.chainID === chain ? [{ seq: r.seqNum, iCode: r.iCode }] : []));
    /** Whether a residue is numbered before another in its chain: by their letters, up where none says. */
    const earlier = (a: Numbered, b: Numbered) => (a.seq === b.seq && a.iCode !== b.iCode ? a.iCode < b.iCode !== !!lettersFall(a.seq, [at, gone]) : a.seq < b.seq);
    /** What is said of an end no residue is found beyond: that there is none - but not where one has its number, and which way the letters go is not said. */
    const noneBeyond = (end: Numbered) => (gone.some((r) => r.seq === end.seq) && lettersFall(end.seq, [at, gone]) === undefined ? undefined : false);
    // (an entry that lists any it does not locate lists them all: of a chain it lists none of, there is no more)
    const listed = entry.missing.length > 0;
    let before = listed ? gone.some((r) => earlier(r, first)) || noneBeyond(first) : undefined;
    let after = listed ? gone.some((r) => earlier(last, r)) || noneBeyond(last) : undefined;
    const sequence = entry.sequences[chain];
    if (sequence) {
      const names = steps.map((s) => s.flatMap((r) => [bp.residues[r].name, standardName(bp.residues[r].name)]));
      const next = (k: number) => at[k + 1].seq === at[k].seq || at[k + 1].seq === at[k].seq + 1;
      // (its first and its last stretch with no number passed over: longer than one residue, seldom in two places)
      let [head, tail] = [1, steps.length - 1];
      while (head < steps.length && next(head - 1)) head++;
      while (tail > 0 && next(tail - 1)) tail--;
      const starts = placesIn(sequence, names.slice(0, head));
      const ends = placesIn(sequence, names.slice(tail)).map((p) => p + steps.length - tail);
      if (starts.length === 1 || (starts.length && !starts.includes(0))) before = starts[0] > 0;
      if (ends.length === 1 || (ends.length && !ends.includes(sequence.length))) after = ends[0] < sequence.length;
    }
    if (before !== undefined) for (const r of steps[0]) said.set(r, { before });
    if (after !== undefined) for (const r of steps[steps.length - 1]) said.set(r, { ...said.get(r), after });
  }
  if (!said.size) return bp;
  const both = <T>(p: boolean, q: boolean, one: T, other: T, two: T) => (p && q ? two : p ? one : q ? other : undefined);
  return {
    ...bp,
    residues: bp.residues.map((r, i): BioResidue => {
      const s = said.get(i);
      if (!s) return r;
      const unseen = both<BioResidue["unseen"]>(s.before === true, s.after === true, "before", "after", "both");
      const tip = both<BioResidue["tip"]>(s.before === false, s.after === false, "first", "last", "both");
      return { ...r, ...(unseen ? { unseen } : {}), ...(tip ? { tip } : {}) };
    }),
  };
}
