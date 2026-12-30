/** What Clean-up (chem/cleanUp) is asked beside its options, and what it says of what it did not do. */
import type { Model } from "../store/types";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { CleanUpStopped, CleanUpSuperseded } from "./meanwhile";

/**
 * What a Clean-up is asked, beside which structures: of a selection, each structure only partly selected is cleaned by that part
 * (`part`: the selection's atoms and bonds, a bond counting by its two ends).
 */
export type CleanUpAsked = {
  part?: { atoms: Iterable<number>; bonds: Iterable<number> };
  /** Stopped by the chemist before it is done: it ends there and then, nothing of it applied (`CleanUpStopped`), what was asked of the engine for it let go of. */
  stop?: AbortSignal;
};

/** What *Draw flat* asks of Clean-up: *Chairs* *Flat*, the rest as the key draws. */
export const DRAWN_FLAT: CleanUpOptions = Object.freeze({ ...CLEAN_UP_DEFAULTS, chairs: "flat" });

/** What every placement asks of the one door (`laidOut`, a ring by its size): *Labels* *Drawn out*, the rest as the key draws. */
export const PLACED: CleanUpOptions = Object.freeze({ ...CLEAN_UP_DEFAULTS, labels: "drawnOut" });

/**
 * What was laid out all the same, but not all as asked: structures *Alike across the arrow* could not draw alike (chem/alikeAcross
 * `drawnAlike`), and groups and labels left as they were for what is tied to them (./tiedTo `staySaid`). In its own words, about those
 * atoms (`atoms`, as they are on the page now).
 */
export class NotAllAsAsked extends Error {
  constructor(
    said: string,
    readonly atoms: readonly number[],
  ) {
    super(said);
    this.name = "NotAllAsAsked";
  }
}

/**
 * The words a Clean-up that ended in `e` says, or null where it says nothing. One whose every structure
 * changed while it was worked on - an undo, a redo, any edit of the chemist's own - ends quietly, as *Stop* does: nothing of it is
 * applied, and that is not a failure. Anything else is one.
 */
export function failureSaid(e: unknown): string | null {
  if (e instanceof CleanUpSuperseded || e instanceof CleanUpStopped) return null;
  return `Clean-up failed: ${e instanceof Error ? e.message : String(e)}`;
}

/**
 * What Clean-up left as drawn, each structure by its formula and why: the
 * rest of what it was asked about laid out all the same (`of`, how many in
 * all). Its message says so whole.
 */
export class CleanUpRefused extends Error {
  /** What it left as drawn, each by its formula, and why. */
  readonly refused: readonly { formula: string; why: string }[];
  /** The atoms of what it left as drawn, as they are on the page: what its words are about. */
  readonly atoms: readonly number[];
  constructor(
    refused: readonly { formula: string; why: string; part?: Model; said?: true }[],
    readonly of: number,
    also?: string,
  ) {
    // (of one among others laid out, not "nothing was moved": that one was left as it is; a part's words, said as they are; and what
    //  else there is to say of the rest - what was not drawn alike - after it)
    const each = refused.map((r) => `${r.formula}: ${r.said ? r.why : r.why.replace(/, so nothing was moved\.?$/, ", so it was left as it is")}`).join("; ");
    const own = of === 1 ? (refused[0].said ? `${refused[0].why}.` : `Clean-up left ${refused[0].formula} as drawn: ${refused[0].why}.`) : `Clean-up left ${refused.length} of ${of} structures as drawn - ${each}.`;
    super(also ? `${own} ${also}` : own);
    this.name = "CleanUpRefused";
    this.atoms = refused.flatMap((r) => r.part?.atoms.map((a) => a.id) ?? []);
    this.refused = refused.map(({ formula, why }) => ({ formula, why }));
  }
}
