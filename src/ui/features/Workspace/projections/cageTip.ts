/**
 * What the pointer's tip says of a bond led out of an atom of a cage drawn in perspective (docs/EDITOR-2D.md, *Projections*): "axial" or
 * "equatorial" where every six-membered ring through the atom is a chair in the solid the cage is, they agree, and one of them is drawn as a
 * chair a chemist knows at sight (lib/chem/perception/projection/cageWords); else nothing.
 *
 * The solid is found off the thread the pointer moves on (cageTipWorker.ts), once for each structure as it is drawn, and the tip is empty
 * until it is: the frames of the stroke ask again, and find it. Where there are no workers - tests - it is found here.
 */
import { freeOfCage, wordToward, type CageWord, type FreeOfCage } from "../../../../lib/chem/perception/projection/cageWords";
import type { DrawnAtom, DrawnBond } from "../../../../lib/chem/perception/stereo/from2d";
import { drawingOf } from "../../../../lib/layout/drawingOf";
import { keptWorker, LetGo } from "../../../../lib/work/keptWorker";
import type { Atom, Bond } from "../store/types";
import { structureWith } from "./rings";

type Drawing = { atoms: readonly Atom[]; bonds: readonly Bond[] };

/** What an atom leaves free; null where no solid says; "asked" while the worker has not answered; and where no answer came, the question's key, to be asked again a while after (lib/work/keptWorker `AGAIN_MS`). Nothing is said of the last two. */
type Known = FreeOfCage | null | "asked" | { notCome: string };

/** What is known of the atoms of each structure asked about, by atom id, for each drawing (its atoms and bonds as they are). */
const known = new WeakMap<readonly Atom[], { bonds: readonly Bond[]; of: Map<number, Known> }>();

/** The longest one structure may take, in ms: a cage of twenty atoms takes a fifth of a second. */
const MOST_MS = 10_000;
const worker = keptWorker<{ atoms: DrawnAtom[]; bonds: DrawnBond[] }, { free: Map<number, FreeOfCage> }>(() => new Worker(new URL("./cageTipWorker.ts", import.meta.url), { type: "module" }), {
  most: MOST_MS,
});
/** The drawing last asked about, and how to leave it: the tip is of the drawing as it is now. */
let asking: { atoms: readonly Atom[]; leave: AbortController } | null = null;

function freeAt(model: Drawing, id: number): Known {
  let kept = known.get(model.atoms);
  if (!kept || kept.bonds !== model.bonds) known.set(model.atoms, (kept = { bonds: model.bonds, of: new Map() }));
  const { of } = kept;
  const had = of.get(id);
  if (had !== undefined && !(had && typeof had === "object" && "notCome" in had && !worker.givenUp(had.notCome))) return had;
  const part = structureWith(model, id);
  const { atoms, bonds } = drawingOf(part);
  const keep = (free: Map<number, FreeOfCage>) => part.atoms.forEach((a, i) => of.set(a.id, free.get(i) ?? null));
  if (typeof Worker === "undefined") keep(freeOfCage(atoms, bonds));
  else {
    for (const a of part.atoms) of.set(a.id, "asked");
    if (asking?.atoms !== model.atoms) {
      asking?.leave.abort();
      asking = { atoms: model.atoms, leave: new AbortController() };
    }
    const key = JSON.stringify([atoms, bonds]);
    worker.ask({ atoms, bonds }, { key, signal: asking.leave.signal }).then(
      (a) => keep(a.free),
      // (left for another drawing: asked again should the pointer come back to this one)
      (why: unknown) => {
        for (const a of part.atoms) if (why instanceof LetGo) of.delete(a.id);
        else of.set(a.id, { notCome: key });
      },
    );
  }
  return of.get(id) ?? null;
}

/**
 * The word for a bond drawn out of atom `tip` to `end`: "" where the atom is one of a cage in perspective and neither word is right there, or
 * its solid is not found yet; null where it is in no such cage, or the cage is drawn otherwise than its solid is, which then says nothing of
 * it.
 */
export function cageWord(model: Drawing, tip: number, end: { x: number; y: number }): CageWord | "" | null {
  const here = model.atoms.find((a) => a.id === tip);
  if (!here || here.z == null) return null;
  const free = freeAt(model, tip);
  if (free === "asked" || (free && "notCome" in free)) return "";
  return free && (wordToward(free, { x: end.x - here.x, y: end.y - here.y }) ?? "");
}
