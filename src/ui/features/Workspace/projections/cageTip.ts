/**
 * What the pointer's tip says of a bond led out of an atom of a cage drawn in perspective (docs/EDITOR-2D.md, *Projections*): "axial" or
 * "equatorial" where every six-membered ring through the atom is a chair in the solid the cage is, they agree, and one of them is drawn as a
 * chair a chemist knows at sight (lib/chem/perception/projection/cageWords); else nothing.
 *
 * The solid is found off the thread the pointer moves on (cageTipWorker.ts), once for each structure as it is drawn, and the tip is empty
 * until it is: the frames of the stroke ask again, and find it. Where there are no workers - tests - it is found here.
 */
import { freeOfCage, wordToward, type CageWord, type FreeOfCage } from "../../../../lib/chem/perception/projection/cageWords";
import { drawingOf } from "../../../../lib/layout/drawingOf";
import type { Atom, Bond } from "../store/types";
import { structureWith } from "./rings";

type Drawing = { atoms: readonly Atom[]; bonds: readonly Bond[] };

/** What an atom leaves free; null where no solid says; "asked" while the worker has not answered, and for good where it failed: nothing is said. */
type Known = FreeOfCage | null | "asked";

/** What is known of the atoms of each structure asked about, by atom id, for each drawing (its atoms and bonds as they are). */
const known = new WeakMap<readonly Atom[], { bonds: readonly Bond[]; of: Map<number, Known> }>();

type Answer = { id: number; ok: true; free: Map<number, FreeOfCage> } | { id: number; ok: false; error: string };
let worker: Worker | null = null;
let asked = 0;
const waiting = new Map<number, (free: Map<number, FreeOfCage>) => void>();

function started(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./cageTipWorker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<Answer>) => {
    const done = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.ok) done?.(e.data.free);
  };
  // (a worker that fails to run leaves what it was asked unsaid; the next drawing asked about starts another)
  w.onerror = () => {
    waiting.clear();
    worker = null;
  };
  worker = w;
  return w;
}

function freeAt(model: Drawing, id: number): Known {
  let kept = known.get(model.atoms);
  if (!kept || kept.bonds !== model.bonds) known.set(model.atoms, (kept = { bonds: model.bonds, of: new Map() }));
  const { of } = kept;
  const had = of.get(id);
  if (had !== undefined) return had;
  const part = structureWith(model, id);
  const { atoms, bonds } = drawingOf(part);
  const keep = (free: Map<number, FreeOfCage>) => part.atoms.forEach((a, i) => of.set(a.id, free.get(i) ?? null));
  if (typeof Worker === "undefined") keep(freeOfCage(atoms, bonds));
  else {
    for (const a of part.atoms) of.set(a.id, "asked");
    waiting.set(++asked, keep);
    started().postMessage({ id: asked, atoms, bonds });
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
  if (free === "asked") return "";
  return free && (wordToward(free, { x: end.x - here.x, y: end.y - here.y }) ?? "");
}
