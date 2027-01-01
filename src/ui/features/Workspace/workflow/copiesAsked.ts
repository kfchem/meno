/**
 * Whether copies of one conformer are among a set's, and in how many ways
 * each of them lies on itself (./copies `measuredOf`),
 * measured off the thread the page runs on (copiesWorker.ts), by the one rule
 * such workers go by (lib/work/keptWorker). Where there are no workers -
 * tests - it is done here.
 */
import { keptWorker } from "../../../../lib/work/keptWorker";
import { measuredOf, type Geometries, type Measured } from "./copies";

/** One compound's conformers as they are handed over: their coordinates one after another. */
export type CopiesQuestion = { atoms: { el: string; charge?: number; isotope?: number }[]; bonds: { a1: number; a2: number; order: number }[]; xyz: Float64Array };

/** The longest one set may take, in ms: thousands of conformers take well under a second, those of a molecule of a thousand symmetric ways, each with its mirror image, some seconds. */
const MOST_MS = 120_000;
const worker = keptWorker<CopiesQuestion, { are: Measured }>(() => new Worker(new URL("./copiesWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS, rest: 5000 });

export async function copiesAsked(of: Geometries, signal?: AbortSignal): Promise<Measured> {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => measuredOf(of));
  const size = 3 * of.atoms.length;
  const xyz = new Float64Array(size * of.frames.length);
  of.frames.forEach((f, k) => xyz.set(f.length === size ? f : f.slice(0, size), k * size));
  const atoms = of.atoms.map(({ el, charge, isotope }) => ({ el, charge, isotope }));
  const bonds = of.bonds.map(({ a1, a2, order }) => ({ a1, a2, order }));
  return (await worker.ask({ atoms, bonds, xyz }, { signal, transfer: [xyz.buffer] })).are;
}
