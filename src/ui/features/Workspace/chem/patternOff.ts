/**
 * Where a pattern is found on the page, worked out off the thread the drawing runs on (./patternWorker), by the one rule such workers go
 * by (lib/work/keptWorker); where there are no workers - tests - here. Who asks leaves (`signal`) as soon as the text or the page is another.
 * The same worker reads and writes names (lib/chem/names), so that the page holds neither their table nor their reader.
 */
import type { IdentityInput } from "../../../../lib/chem/identity";
import type { NamesWritten } from "../../../../lib/chem/names/write";
import { keptWorker } from "../../../../lib/work/keptWorker";
import type { NamesAnswered, NamesAsked, NameShown } from "./namesAnswered";
import type { Model, Molecule3D } from "../store/types";
import { patternPlaces, type PatternAsked, type PatternFound } from "./patternPlaces";

/** The longest one may take, in ms, from its own turn: a page of hundreds of structures read for the first time takes a second or so. */
const MOST_MS = 30_000;
const worker = keptWorker<{ asked: PatternAsked } | NamesAsked, { found: PatternFound } | NamesAnswered>(() => new Worker(new URL("./patternWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS });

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

/** The longest names may take to be read or written, in ms, from their own turn: one takes some milliseconds. */
const MOST_NAMES_MS = 5_000;

/** What compounds each of `names` is the name of - the first `shown` of them with the name Meno writes for each (`several`: where there are several) -, or where its reading stopped. */
export const namesRead = (names: readonly string[], signal?: AbortSignal, shown = 0, several = false): Promise<NameShown[]> => answered({ names, shown, several }, signal).then((a) => (a as { read: NameShown[] }).read);

/** The names of each of `structures`, the one given first at the head, or why it has none. */
export const namesWritten = (structures: readonly IdentityInput[], signal?: AbortSignal): Promise<NamesWritten[]> => answered({ structures }, signal).then((a) => (a as { written: NamesWritten[] }).written);

const answered = (asked: NamesAsked, signal?: AbortSignal): Promise<unknown> =>
  typeof Worker === "undefined" ? import("./namesAnswered").then(({ namesAnswered }) => namesAnswered(asked)) : worker.ask(asked, { signal, most: MOST_NAMES_MS });
