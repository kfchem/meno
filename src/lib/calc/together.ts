/**
 * What the readers of one output found, put together, and whether it is of
 * use (docs/FILE-IO.md): apart from who reads it (./read), so that Meno's own
 * reading alone (./menoAlone) comes to the same.
 */
import type { Kind } from "../io/kinds";
import { readerLine, sameAtoms, type Found } from "./found";
import { frameReads, givenResults, marksOf, OUTPUT_SCHEMA, type ReaderOutput } from "./output";
import { readResults, type Result } from "./results";

/** What was read, where it has a geometry to stand on the page; or why it is no use. */
export function checked(output: ReaderOutput, kind: Kind, name: string): ReaderOutput {
  if (!output.atoms?.length || !output.frames?.some((f) => f.length === 3 * output.atoms.length)) {
    throw new Error(
      `${name} (${kind.name}) holds no geometry for its molecule: ${kind.output?.program ?? "the program"} can leave it to another file. Open that one (its .xyz, say) to see the molecule.`,
    );
  }
  return output;
}

/**
 * What readers found in one output, put together - `found` in the order
 * their findings count, where two find the same thing. The geometries are
 * the first's that gives any; a reader whose atoms are not those, in that
 * order, is left out, since nothing it says of them could be placed. Each
 * frame's energy, and each thing the calculation was, are the first's
 * that gives them; every reader's results are kept, each with the reader
 * it came from - a name is its reader's own, matched against no other's -
 * the first's first. What belongs to frames is kept only from a reader that
 * read as many as the geometries are - and so are the imaginary frequencies
 * the program judged the last of them has (none judged, `[]`, as well as
 * some: a mark that it is no minimum) - and what the program warned of, the
 * first's that gives any; and each geometry's population and degeneracy,
 * from one that read as many. Also: the readers whose findings were put
 * together.
 */
export function combine(found: readonly Found[]): { output: ReaderOutput; readers: string[] } {
  const framesOf = (o: ReaderOutput) =>
    Array.isArray(o.frames) ? o.frames.filter((f) => frameReads(f, o.atoms?.length ?? 0)) : [];
  const base = found.find((f) => f.output.atoms?.length && framesOf(f.output).length);
  if (!base) return { output: found[0]?.output ?? { atoms: [], frames: [] }, readers: [] };
  const atoms = base.output.atoms;
  const frames = framesOf(base.output);
  const taken = found.filter((f) => f === base || sameAtoms(f.output.atoms, atoms));
  const sameFrames = (o: ReaderOutput) => framesOf(o).length === frames.length;
  const first = <T>(pick: (o: ReaderOutput) => T | null | undefined): T | undefined =>
    taken.map((f) => pick(f.output)).find((v) => v != null && v !== "") ?? undefined;
  // (which geometries an optimisation or a scan converged on, by the first reader that marks them - of those that
  // read, each its own mark: one that does not read left out with its mark, never all marks with it)
  const marking = taken.find((f) => sameFrames(f.output) && marksOf(f.output));
  const marks = marking ? marksOf(marking.output) : null;
  const results: Result[] = taken.flatMap((f) => readResults(givenResults(f.output), atoms.length, sameFrames(f.output) ? frames.length : 0, f.from));
  const perFrame = <K extends "populations" | "degeneracies">(pick: (o: ReaderOutput) => ReaderOutput[K], key: K) => {
    const v = first((o) => {
      const got = pick(o);
      return sameFrames(o) && got?.length === frames.length ? got : null;
    });
    return v ? { [key]: v } : {};
  };
  const imaginary = taken.find((f) => sameFrames(f.output) && Array.isArray(f.output.imaginary))?.output.imaginary;
  const warnings = first((o) => (Array.isArray(o.warnings) && o.warnings.length ? o.warnings : null));
  const masses = first((o) => (Array.isArray(o.masses) && o.masses.length === atoms.length ? o.masses : null));
  return {
    output: {
      schema: OUTPUT_SCHEMA,
      program: first((o) => o.program),
      version: first((o) => o.version),
      method: first((o) => o.method),
      basis: first((o) => o.basis),
      solvation: first((o) => o.solvation),
      charge: first((o) => o.charge),
      multiplicity: first((o) => o.multiplicity),
      optimised: first((o) => o.optimised),
      atoms,
      // (each atom's mass as the program used it, from the first that gives one to each)
      ...(masses ? { masses } : {}),
      frames,
      energies: first((o) => (sameFrames(o) && o.energies?.length === frames.length ? o.energies : null)),
      // (each geometry's population and degeneracy, where a reader gives them - of these geometries, as energies are)
      ...perFrame((o) => o.populations, "populations"),
      ...perFrame((o) => o.degeneracies, "degeneracies"),
      ...(marks ? { converged: marks.converged, ...(marks.unmarked ? { unmarked: marks.unmarked } : {}) } : {}),
      // (the program's own verdicts on the run: left out here, a saddle point read through a reader was never marked one)
      ...(imaginary ? { imaginary } : {}),
      ...(warnings ? { warnings } : {}),
      results,
      // (of a file of several jobs, its jobs as its reader read them: each opens as a molecule of its own)
      ...(base.output.job ? { job: base.output.job } : {}),
      ...(Array.isArray(base.output.jobs) && base.output.jobs.length > 1 ? { jobs: base.output.jobs } : {}),
    },
    readers: taken.map(readerLine),
  };
}
