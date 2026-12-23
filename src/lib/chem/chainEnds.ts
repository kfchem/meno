/**
 * Whether a PDB entry's chains go on beyond the atoms it has of them
 * (docs/WORKSPACE.md, *A protein's hydrogens*): its first residue with atoms
 * is not where a chain begins, where the entry itself lists residues before
 * it - by number, those not located (REMARK 465); or, where it lists none of
 * the chain, by its sequence (SEQRES), of which its first residues are not
 * the first. An entry that says neither, or whose residues are not found in
 * its sequence, is taken as it stands.
 *
 * Pure: over residues.
 */
import { chainResidues } from "./chainHydrogens";
import type { Biopolymer, BioResidue, Unseen } from "./biopolymer";
import type { PdbEntry } from "./pdb";

/** Whether a residue is numbered before another in its chain; an insertion's letters come after its number alone. */
const earlier = (a: { seq: number; iCode: string }, b: { seq: number; iCode: string }) => a.seq < b.seq || (a.seq === b.seq && a.iCode < b.iCode);

/** Where a stretch of residues - each by the names it is given - stands in a sequence: every place it could begin. */
function placesIn(sequence: readonly string[], stretch: readonly (readonly string[])[]): number[] {
  return sequence.flatMap((_, p) => (p + stretch.length <= sequence.length && stretch.every((names, k) => names.includes(sequence[p + k])) ? [p] : []));
}

/** A biopolymer with its chains' first and last residues marked where the entry has more of the chain beyond them (`BioResidue` `unseen`). */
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
  const unseen = new Map<number, Unseen>();
  for (const [chain, steps] of chains) {
    const [first, last] = [steps[0], steps[steps.length - 1]];
    const gone = entry.missing.filter((r) => r.chainID === chain).map((r) => ({ seq: r.seqNum, iCode: r.iCode }));
    let before = gone.some((r) => earlier(r, bp.residues[first[0]]));
    let after = gone.some((r) => earlier(bp.residues[last[0]], r));
    const sequence = entry.sequences[chain];
    if (!gone.length && sequence && sequence.length > steps.length) {
      const names = steps.map((s) => s.map((r) => bp.residues[r].name));
      const next = (k: number) => bp.residues[steps[k + 1][0]].seq - bp.residues[steps[k][0]].seq <= 1;
      // (its first and its last stretch with no number passed over: longer than one residue, seldom in two places)
      let [head, tail] = [1, steps.length - 1];
      while (head < steps.length && next(head - 1)) head++;
      while (tail > 0 && next(tail - 1)) tail--;
      const starts = placesIn(sequence, names.slice(0, head));
      const ends = placesIn(sequence, names.slice(tail)).map((p) => p + steps.length - tail);
      before = starts.length > 0 && !starts.includes(0);
      after = ends.length > 0 && !ends.includes(sequence.length);
    }
    const mark = (step: readonly number[], where: Unseen) => step.forEach((r) => unseen.set(r, unseen.has(r) ? "both" : where));
    if (before) mark(first, "before");
    if (after) mark(last, "after");
  }
  if (!unseen.size) return bp;
  return { ...bp, residues: bp.residues.map((r, i): BioResidue => (unseen.has(i) ? { ...r, unseen: unseen.get(i) } : r)) };
}
