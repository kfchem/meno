/**
 * Copies of one conformer (docs/WORKFLOWS.md, *No shares while copies are
 * there*). Weighed each apart, a conformer found often would have a share for
 * each time it was found - how often a search came to it, not how much of it
 * there is. So while copies are in a set nothing gives or uses a share of it:
 * a chip, a table, *Paleness by share*, *Populations*, *Ensemble energy*,
 * *Put onto structures* - each asking here, and each saying why in these
 * words. *Remove duplicates* takes them out.
 *
 * Whether they are there is measured, wherever the set comes from: one whose
 * geometries are new - a search's, an optimisation's, frames taken as
 * conformers, molecules put together as conformers, an older file's - is
 * marked to be asked of ("ask"), and the page asks it (./copiesWatch), or the
 * step that would weigh it first does (`copiesThere`), by one measure: that
 * of *Remove duplicates* (./sameConformer). Copies there: the mark is true;
 * none: it goes. Until then no share is given, and nothing said of copies.
 */
import { SAME_CONFORMER, Sameness } from "./sameConformer";

/** A molecule's, or an entry's, mark: copies of one conformer are among its set's - or whether they are is still to be asked. */
export type MayHoldCopies = { mayHoldCopies?: true | "ask" };

/** Why no shares are given, after a name or in a row. */
export const COPIES_WHY = "copies of one conformer are among these: shares come after Remove duplicates";
/** The same, said alone: a chip's tip, a step's line. */
export const COPIES_SAID = COPIES_WHY.charAt(0).toUpperCase() + COPIES_WHY.slice(1);

/** The mark of a geometry new to the page: whether it is a copy of another of its set is to be asked. */
export const ASK_COPIES: MayHoldCopies = { mayHoldCopies: "ask" };

/** The mark of a set of `n` conformers put together of these: to be asked, where one of them has a mark - copies may have been left behind; none of one conformer alone, which has no copy beside it. */
export const copiesOf = (of: readonly MayHoldCopies[], n: number): MayHoldCopies => (n > 1 && of.some((m) => m.mayHoldCopies) ? ASK_COPIES : {});

type Atoms = ConstructorParameters<typeof Sameness>[0];
type Bonds = ConstructorParameters<typeof Sameness>[1];
/** One compound's conformers: its atoms, its bonds, and each one's coordinates. */
export type Geometries = { atoms: Atoms; bonds: Bonds; frames: readonly (readonly number[])[] };

/**
 * Whether two of these are one conformer: ended at the first two alike. Only those are laid over each other whose atoms lie
 * alike far from their centres (`Sameness.bound`), and those are found side by
 * side in the order of their mean distance, which differs by no more than the
 * bound does: so thousands take little longer than they are many.
 */
export function copiesAmong({ atoms, bonds, frames }: Geometries): boolean {
  if (frames.length < 2) return false;
  const reach = SAME_CONFORMER + 1e-9;
  const same = new Sameness(atoms, bonds, frames[0]);
  const by = frames
    .map((xyz) => {
      const sig = same.signature(xyz);
      return { xyz, sig, mean: sig.reduce((s, r) => s + r, 0) / (sig.length || 1) };
    })
    .sort((a, b) => a.mean - b.mean);
  for (let i = 0; i < by.length; i++)
    for (let j = i + 1; j < by.length && by[j].mean - by[i].mean <= reach; j++) if (same.bound(by[i].sig, by[j].sig) <= reach && same.same(by[i].xyz, by[j].xyz)) return true;
  return false;
}

/** What has been measured, by the frames themselves: an answer holds as long as they are the same ones. */
const measured = new WeakMap<object, boolean>();
type Framed = MayHoldCopies & { frames?: readonly (readonly number[])[] };
export const copiesMeasured = (frames: object, are: boolean) => void measured.set(frames, are);

/** A molecule's mark as far as it is known now: one still to be asked, answered where its frames have been measured. */
export function copiesMark(m: Framed): MayHoldCopies["mayHoldCopies"] {
  if (m.mayHoldCopies !== "ask") return m.mayHoldCopies;
  if (!m.frames?.length) return undefined;
  const are = measured.get(m.frames);
  return are === undefined ? "ask" : are || undefined;
}

/** A molecule with its mark as far as it is known (`copiesMark`): itself, where nothing is new. */
export function withCopiesKnown<M extends Framed>(m: M): M {
  const mark = copiesMark(m);
  if (mark === m.mayHoldCopies) return m;
  const { mayHoldCopies: _asked, ...rest } = m;
  return (mark ? { ...rest, mayHoldCopies: mark } : rest) as M;
}

type Weighed = MayHoldCopies & { compound: number; atoms: Atoms; bonds: Bonds; xyz: readonly number[] };

/** Whether copies of one conformer are among a step's entries: as they are marked, and each compound still to be asked measured here. */
export function copiesThere(entries: readonly Weighed[]): boolean {
  if (entries.some((e) => e.mayHoldCopies === true)) return true;
  const asked = new Map<number, Weighed[]>();
  for (const e of entries) if (e.mayHoldCopies) asked.set(e.compound, []);
  if (!asked.size) return false;
  for (const e of entries) asked.get(e.compound)?.push(e);
  return [...asked.values()].some((g) => copiesAmong({ atoms: g[0].atoms, bonds: g[0].bonds, frames: g.map((e) => e.xyz) }));
}
