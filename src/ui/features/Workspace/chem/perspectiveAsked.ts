/**
 * *Clean up with options*, *Perspective* (lib/chem/cleanUpOptions; docs/LAYOUT-2D.md, *Drawn flat because asked*), at the one door:
 * every ring system of two rings or more given to the engine to be laid flat, its centres marked, and one the drawing shows in
 * perspective not kept as it lies - Meno's own cage and the chemist's alike. A ring on its own, a chair or a Haworth ring, is not one of
 * them: that is what *Chairs* asks.
 */
import type { CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { bridgedRings } from "../../../../lib/chem/perception/cages";
import { factsOf } from "../../../../lib/chem/perception/facts";
import type { ChemGraph } from "../../../../lib/chem/perception/graph";
import type { NotFlat } from "../../../../lib/layout/engine";
import { perceive } from "../../../../lib/layout/perceive";
import type { Model } from "../store/types";
import { readIn } from "./drawing";
import type { LayoutJob } from "./engineLayout";

/** `job` with its ring systems drawn as `perspective` asks: as it is for *Auto*, the engine's own rules. */
export function withRingsAsAsked(job: LayoutJob, perspective: CleanUpOptions["perspective"]): LayoutJob {
  return perspective === "auto" ? job : { ...job, input: { ...job.input, ringsFlat: true } };
}

/** The atoms, by the job's own, of every ring system asked flat (`LayoutInput.ringsFlat`): none where none is asked. */
export function ringsAskedFlat(job: LayoutJob): Set<number> {
  if (!job.input.ringsFlat) return new Set();
  return new Set(perceive(job.input).systems.flatMap((s) => (s.rings.length > 1 ? s.atoms : [])));
}

/** What a structure's rings are (lib/chem/perception/facts): read from what it is made of, as drawn, by the places of its atoms. */
export function ringFactsOf(part: Model) {
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const el = readIn(part);
  const graph: ChemGraph = {
    atoms: part.atoms.map((a) => ({ el: el(a), ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: part.bonds.flatMap((b) => (index.has(b.a) && index.has(b.b) ? [{ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order }] : [])),
  };
  return factsOf(graph);
}

/**
 * The atoms of a structure's bridged ring systems, by their places in it: those with two rings that share three atoms or more. With one,
 * the option is offered (chem/cleanUpRows); and under *Flat* no label is written over one - the answer to how it is drawn is no name.
 */
export function bridgedRingAtoms(part: Model): Set<number> {
  const { rings, ringSystems } = ringFactsOf(part);
  return new Set(ringSystems.flatMap((s) => (bridgedRings(s.rings.map((r) => rings[r])) ? s.atoms : [])));
}

/** Why a structure asked flat is left as it is, by what the engine found (`Layout2D.notFlat`): the words, on the page and to a conversation alike. */
export const NOT_DRAWN_FLAT: Record<NotFlat, string> = {
  crossed: "This structure cannot be drawn flat: bonds of its rings would cross",
  covered: "This structure cannot be drawn flat: parts of it would lie on each other",
  unshown: "This structure cannot be drawn flat: a stereocentre or a double bond of it would not read as it is",
};
