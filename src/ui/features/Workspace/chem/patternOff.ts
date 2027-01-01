/**
 * Where a pattern is found on the page, worked out off the thread the drawing runs on (./patternWorker), by the one rule such workers go
 * by (lib/work/keptWorker); where there are no workers - tests - here. Who asks leaves (`signal`) as soon as the text or the page is another.
 * The same worker reads names (lib/chem/names), so that the page holds neither their table nor their reader.
 */
import type { NameRead } from "../../../../lib/chem/names/read";
import { keptWorker } from "../../../../lib/work/keptWorker";
import type { Model, Molecule3D } from "../store/types";
import { patternPlaces, type PatternAsked, type PatternFound } from "./patternPlaces";

/** The longest one may take, in ms, from its own turn: a page of hundreds of structures read for the first time takes a second or so. */
const MOST_MS = 30_000;
const worker = keptWorker<{ asked: PatternAsked } | { names: readonly string[] }, { found: PatternFound } | { read: NameRead[] }>(() => new Worker(new URL("./patternWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS });

let last: { model: Model; molecules3d: readonly Molecule3D[]; page: number } | null = null;

/** Where `smarts` is found on the page as it is now. */
export function patternFound(smarts: string, { model, molecules3d }: { model: Model; molecules3d: readonly Molecule3D[] }, signal?: AbortSignal): Promise<PatternFound> {
  if (last?.model !== model || last.molecules3d !== molecules3d) last = { model, molecules3d, page: (last?.page ?? 0) + 1 };
  const asked: PatternAsked = {
    smarts,
    page: last.page,
    model: { atoms: model.atoms, bonds: model.bonds },
    molecules: molecules3d.map((m) => ({
      id: m.id,
      atoms: m.atoms.map(({ el, charge, isotope, radical }) => ({ el, charge, isotope, radical })),
      bonds: m.bonds.map(({ a1, a2, order, quadruple }) => ({ a1, a2, order, quadruple })),
    })),
  };
  return typeof Worker === "undefined" ? Promise.resolve(asked).then(patternPlaces) : worker.ask({ asked }, { signal }).then((a) => (a as { found: PatternFound }).found);
}

/** The longest names may take to be read, in ms, from their own turn: one takes some milliseconds, and a paste waits for it. */
const MOST_NAMES_MS = 5_000;

/** What compounds each of `names` is the name of, or where its reading stopped. */
export function namesRead(names: readonly string[], signal?: AbortSignal): Promise<NameRead[]> {
  if (typeof Worker === "undefined") return import("../../../../lib/chem/names/read").then(({ readName }) => names.map(readName));
  return worker.ask({ names }, { signal, most: MOST_NAMES_MS }).then((a) => (a as { read: NameRead[] }).read);
}
