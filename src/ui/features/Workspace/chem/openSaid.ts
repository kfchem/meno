/** What is said of a structure read from text and laid out (chem/fromSmiles): the stereo it leaves open, and what its drawing does not show. */
import type { Drawn, Model } from "../store/types";
import type { NotShown } from "./smilesLaidOut";

/** A structure read from a SMILES, as it goes onto the page: its drawing, and what is said of it - the stereo it leaves open, that it came as it was drawn, and what its marks state that the drawing does not show (`unshown`, a sentence each). A reaction's with its arrow and "+" signs (./reactionDrawn). */
export type SmilesDrawn = Model & Pick<Drawn, "arrows" | "pluses"> & { stereoOpen?: StereoOpen; asCame?: string; notShown?: NotShown; unshown?: string[] };

/**
 * A structure read from text, laid out and ready to go onto the page: what stereo it leaves open is worked out once it is there (`opens`,
 * off the page's thread, within `STEREO_ASK_MS`; dropped with its `signal`) and said then - the drawing never waits for it.
 */
export type Arrived = Omit<SmilesDrawn, "stereoOpen"> & { opens?: Opens };

/** What a structure put down leaves open: none where nothing is, `OPEN_NOT_TOLD` where it could not be told, or not in time. */
export type Opens = (signal?: AbortSignal) => Promise<OpenTold | undefined>;

export type OpenTold = StereoOpen | typeof OPEN_NOT_TOLD;

export const OPEN_NOT_TOLD = "not told";

/** What is said of a structure where what it leaves open was not told: never silence, which says that nothing is. */
export const OPEN_NOT_TOLD_SAID = "Whether it leaves any stereochemistry open was not worked out.";

/** How long the stereo a SMILES leaves open is waited for, in ms - and worked out no longer either. */
export const STEREO_ASK_MS = 3000;

/** How many stereocentres, double bonds and axes a structure read from text leaves without a configuration. */
export type StereoOpen = {
  centres: number;
  bonds: number;
  axes?: number;
  /** The ends of allyls on a metal with a group neither syn nor anti (lib/chem/perception/allylEnds). */
  ends?: number;
  /** The stereocentres, by their place in the structure's atoms (the plugin's block lists them in the order of the drawing's own). */
  at?: readonly number[];
  /** Of several structures counted together, those that leave any open, by their places among them (utils/smilesListDrawn). */
  of?: readonly number[];
};

/**
 * The ids of the stereocentres `open` counts, among the atoms a paste or a put-down added to the page (`added`, in the order of the
 * structure's own atoms) - none where an atom is not there, as when the structure has not been put down yet.
 */
export function openCentresAmong(open: StereoOpen | undefined, added: readonly { id: number }[]): number[] {
  const at = open?.at ?? [];
  const ids = at.map((i) => added[i]?.id);
  return ids.every((id): id is number => id != null) ? ids : [];
}

/**
 * What a structure read from text is told to be, where it leaves stereo
 * open - "1 stereocentre not specified", "2 stereocentres and 1 double
 * bond not specified", "1 axis not specified", "1 allyl end not
 * specified" - drawn as it is, plain or
 * of either configuration, nothing chosen for it; none where nothing is
 * open.
 */
export function stereoOpenSaid(open: StereoOpen | undefined): string | null {
  if (!open || (!open.centres && !open.bonds && !open.axes && !open.ends)) return null;
  const of = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const parts = [
    ...(open.centres ? [of(open.centres, "stereocentre", "stereocentres")] : []),
    ...(open.bonds ? [of(open.bonds, "double bond", "double bonds")] : []),
    ...(open.axes ? [of(open.axes, "axis", "axes")] : []),
    ...(open.ends ? [of(open.ends, "allyl end", "allyl ends")] : []),
  ];
  return `${parts.length > 2 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts.join(" and ")} not specified`;
}

/** A structure read from text without what it is told to be - the stereo it leaves open, that it came as it was drawn, what its marks state that it does not show: what goes onto the page. */
export function withoutStereoOpen<T extends { stereoOpen?: StereoOpen; opens?: Opens; asCame?: string; notShown?: NotShown; unshown?: string[] }>(drawn: T): Omit<T, "stereoOpen" | "opens" | "asCame" | "notShown" | "unshown"> {
  const { stereoOpen: _open, opens: _opens, asCame: _came, notShown: _lost, unshown: _marks, ...rest } = drawn;
  return rest;
}

/**
 * What to say of a structure drawn as it came, not laid out (`drawingOf`): one plain sentence of what kept it so -
 * never how its wedges are read, nor of a drawing the person did not make (docs: no mechanism in what Meno says).
 * None where it was laid out.
 */
export function asCameSaid(drawn: { asCame?: string; notShown?: NotShown }): string | null {
  if (!drawn.asCame) return null;
  const first = /one atom on another|on a bond/.test(drawn.asCame)
    ? "Drawn as it came: it could not be laid out without putting one atom on another."
    : /stereochemistry|configuration|wedge/.test(drawn.asCame)
      ? "Drawn as it came: it could not be laid out keeping its stereochemistry."
      : "Drawn as it came: it could not be laid out.";
  return [first, ...notShownSaid(drawn.notShown)].join(" ");
}

/**
 * All that is said of a structure read from a SMILES as it goes onto the page, in one line: the stereo it leaves open, that it came as
 * it was drawn, and what its marks state that the drawing does not show, a sentence each - none where there is nothing to say.
 */
export function smilesSaid(drawn: Pick<SmilesDrawn, "asCame" | "notShown" | "unshown"> & { stereoOpen?: OpenTold }): string {
  return [drawn.stereoOpen === OPEN_NOT_TOLD ? OPEN_NOT_TOLD_SAID : stereoOpenSaid(drawn.stereoOpen), asCameSaid(drawn), ...(drawn.unshown ?? [])].filter(Boolean).join(" ");
}

/** What a drawing kept as it came leaves unshown of what was given, in a sentence each: the count of each kind not shown, of how many. */
function notShownSaid(lost: NotShown | undefined): string[] {
  if (!lost) return [];
  const out: string[] = [];
  const [c, ct] = lost.centres;
  if (c) out.push(`${c} of its ${ct} stereocentre${ct === 1 ? " is" : "s are"} not shown by this drawing.`.replace(/^1 of its 1 stereocentre is/, "Its stereocentre is"));
  const [d, dt] = lost.doubles;
  if (d) out.push(dt === 1 ? "Its double bond's cis or trans is not shown by this drawing." : `The cis or trans of ${d} of its ${dt} double bonds ${d === 1 ? "is" : "are"} not shown by this drawing.`);
  const [x, xt] = lost.axes;
  if (x) out.push(xt === 1 ? "Its axis is not shown by this drawing." : `${x} of its ${xt} axes ${x === 1 ? "is" : "are"} not shown by this drawing.`);
  return out;
}
