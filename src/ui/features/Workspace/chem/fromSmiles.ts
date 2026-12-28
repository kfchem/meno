import { chemAtHand, chemWorker } from "../../../../lib/roles/worker";
import type { Model } from "../store/types";
import { editorModelOf, processFileContent } from "../utils/io";
import { fragmentsHolding, laidOut, notShownOf, openAsCame, partOf, runsAsCame, type OpenDoubles } from "./cleanUp";
import { givenOf, type Given } from "./givenConfiguration";
import type { IsomerConfiguration } from "../../../../lib/chem/stereoOpen";
import { arrangementsMarked } from "./arrangementsMarked";
import { readSmiles } from "../../../../lib/chem/smiles";
import { allylsLeft } from "./identityOf";
import { openStereo } from "./openStereo";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { blockOf } from "./make3d";
import { keepGiven } from "./givenKept";
import { type AfterSpace, NOT_LAID_OUT, smilesOf, smilesLaidOut, type SmilesLaidOut, turn, ownSmilesPlaced, type NotShown } from "./smilesLaidOut";

export { type AfterSpace, NOT_LAID_OUT_IN_TIME, NOT_LAID_OUT, smilesLaidOut, type SmilesLaidOut, type Otherwise, ownSmilesPlaced, unplacedLaidOut, marksKept, type NotShown } from "./smilesLaidOut";

/** A structure read from a SMILES, as it goes onto the page: its drawing, and what is said of it - the stereo it leaves open, that it came as it was drawn, and what its marks state that the drawing does not show (`unshown`, a sentence each). */
export type SmilesDrawn = Model & { stereoOpen?: StereoOpen; asCame?: string; notShown?: NotShown; unshown?: string[] };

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

/**
 * The structure a SMILES says, read by Meno's own reader (lib/chem/smiles) and drawn by Meno's own engine - its atoms in the SMILES's
 * order, laid out through the one door as Clean-up lays one out (`smilesDrawing`) - with the stereo it leaves open as Meno reads its
 * drawing (chem/openStereo), within the time a paste waits for that. No plugin is asked, nothing set up. A SMILES the reader refuses
 * fails in its words, with where (`SmilesNotRead`); text after a space is refused or ignored as `after` says (SO-Q4). Laid out in
 * `style` - the drawing's it goes into - or else the app's.
 */
export async function structureFromSmiles(text: string, style?: DrawingStyle, after: AfterSpace = "refuse"): Promise<SmilesDrawn> {
  const { opens, ...drawn } = await smilesArriving(text, style, after);
  const open = await opens!();
  return open && open !== OPEN_NOT_TOLD ? { ...drawn, stereoOpen: open } : drawn;
}

/** `structureFromSmiles`, not waiting for the stereo it leaves open: that is asked once it is on the page (`Arrived.opens`). Dropped with `signal`. */
export async function smilesArriving(text: string, style?: DrawingStyle, after: AfterSpace = "refuse", signal?: AbortSignal): Promise<Arrived> {
  const drawn = await smilesDrawing(text, style, after, signal);
  return { ...drawn, opens: opensDrawn(drawn) };
}

/**
 * What `drawn`, a structure just put down whole, leaves open, its atoms and bonds told by their places in it: of one read from a SMILES, and
 * of one put down by its name alike (utils/quickAddSmiles `namedArriving`) - the N of a palladacycle's NHMe is a stereocentre either way.
 */
export function opensDrawn(drawn: SmilesDrawn): Opens {
  // (read from the drawing itself, its block's atoms the drawing's own in order. The page given back between the drawing, its block and
  //  that reading - which places decide worked out off it (chem/openStereo `within`) - so that none holds it for the next)
  return async (stop) => {
    await turn();
    if (stop?.aborted) return undefined;
    const block = blockOf(withoutStereoOpen(drawn));
    await turn();
    const index = new Map(drawn.atoms.map((a, i) => [a.id, i]));
    const allyls = allylsLeft(drawn);
    const own = (open: { atoms: number[]; bonds?: number[] }) => ({
      ...open,
      atoms: open.atoms.flatMap((i) => (index.has(block.atoms[i]) ? [index.get(block.atoms[i])!] : [])),
      bonds: (open.bonds ?? []).filter((i) => !allyls.bonds.has(block.bonds[i])),
    });
    return opensOf(block.molblock, own, allyls.ends.length, stop);
  };
}

/**
 * What the structures that hold `atoms` leave open as they are drawn on the page now, told of these atoms alone, each by its place among
 * them - an edited paste's (utils/opensSaid) - as `smilesArriving` tells it of the structure as it came.
 */
export function opensAt(model: Model, atoms: readonly number[]): Opens {
  return async (stop) => {
    await turn();
    if (stop?.aborted) return undefined;
    const place = new Map(atoms.map((id, i) => [id, i]));
    const part = partOf(model, new Set(fragmentsHolding(model, atoms).flatMap((f) => [...f])));
    if (!part.atoms.length) return undefined;
    const block = blockOf(part);
    await turn();
    const ends = new Map(part.bonds.map((b) => [b.id, [b.a, b.b]]));
    const allyls = allylsLeft(part);
    const mine = (i: number) => (ends.get(block.bonds[i]) ?? [NaN]).every((id) => place.has(id));
    const own = (open: { atoms: number[]; bonds?: number[]; cumulated?: number[][] }) => ({
      atoms: open.atoms.flatMap((i) => (place.has(block.atoms[i]) ? [place.get(block.atoms[i])!] : [])),
      bonds: (open.bonds ?? []).filter((i) => mine(i) && !allyls.bonds.has(block.bonds[i])),
      cumulated: (open.cumulated ?? []).filter((run) => run.every(mine)),
    });
    return opensOf(block.molblock, own, allyls.ends.filter((id) => place.has(id)).length, stop);
  };
}

/** What a structure's MOL block leaves open (chem/openStereo), its atoms told as `own` tells them, and the `ends` of its allyls, which a block does not say: no answer in time is `OPEN_NOT_TOLD`. */
async function opensOf(molblock: string, own: (open: { atoms: number[]; bonds?: number[]; cumulated?: number[][] }) => object, ends: number, signal?: AbortSignal): ReturnType<Opens> {
  const asked = openStereo(null, [molblock], undefined, undefined, undefined, STEREO_ASK_MS, signal).then((o) => o.left);
  return withinTime(asked, STEREO_ASK_MS).then(
    (open) => stereoOpenOf({ ...own(open), ends }),
    () => OPEN_NOT_TOLD,
  );
}

/**
 * `smilesLaidOut`, and should Meno's engine not lay it out, as the plugin that reads SMILES draws it as it came - only where that
 * plugin is at hand already, nothing set up or asked for it (`asItCame`); with none, it fails, "It could not be laid out."
 */
export function smilesDrawing(text: string, style?: DrawingStyle, after: AfterSpace = "refuse", signal?: AbortSignal): Promise<SmilesLaidOut> {
  return smilesLaidOut(text, style, after, signal, asItCame);
}

/**
 * A SMILES given alone - a compound found by its name whose service gave only that - as the MOL block of the drawing Meno puts down of it
 * (`ownSmilesPlaced`: read by Meno's reader, text after a space ignored, a metal's hand by its wedges), for what is worked
 * out of it (chem/foundWorkedOut); none where Meno does not read it or cannot lay it out. No plugin is asked.
 */
export async function smilesBlock(text: string): Promise<string | null> {
  try {
    readSmiles(text, { after: "ignore" });
    return blockOf(await ownSmilesPlaced(smilesOf(text))).molblock;
  } catch {
    return null;
  }
}

/**
 * A SMILES Meno read but could not lay out (`failed`, kept for whoever looks), drawn as the plugin that reads SMILES draws it - laid
 * out by Meno's engine from that drawing where it can be, else as it came, said so (`asCameSaid`) - only where that plugin is at hand
 * already: nothing set up or asked for it (lib/roles/worker `chemAtHand`). With none, or should it not draw it either, it fails with
 * `NOT_LAID_OUT`, in place of a drawing.
 */
async function asItCame(smiles: string, style: DrawingStyle | undefined, failed: unknown): Promise<Model & { asCame?: string; notShown?: NotShown }> {
  console.warn("Meno's engine could not lay the SMILES out", failed);
  if (!(await chemAtHand("smiles").catch(() => false))) throw new Error(NOT_LAID_OUT);
  let answer: { molblock: string; configuration?: IsomerConfiguration };
  try {
    answer = await (await chemWorker("smiles")).request("from_smiles", { smiles });
  } catch (e) {
    console.warn("the plugin that reads SMILES did not draw it either", e);
    throw new Error(NOT_LAID_OUT);
  }
  return drawingOf(answer.molblock, style, givenOf(undefined, answer.configuration));
}

/**
 * The structure a MOL block gives - a compound found by its name whose
 * service gave its drawing (chem/nameLookup) - drawn as a plugin's drawing
 * is (`drawingOf`), the stereo it leaves open asked once it is on the page
 * (`Arrived.opens`; no plugin asked). Nothing is set up or asked for it. Dropped with `signal`.
 */
export async function molblockArriving(molblock: string, style?: DrawingStyle, signal?: AbortSignal): Promise<Arrived> {
  const drawn = await drawingOf(molblock, style, undefined, undefined, signal);
  const opens: Opens = (stop) => {
    const allyls = allylsLeft(drawn);
    return opensOf(molblock, (open) => ({ ...open, bonds: (open.bonds ?? []).filter((i) => !allyls.bonds.has(drawn.bonds[i]?.id)) }), allyls.ends.length, stop);
  };
  return { ...drawn, opens };
}

/** How long the stereo a SMILES leaves open is waited for, in ms - and worked out no longer either. */
export const STEREO_ASK_MS = 3000;

/** `p`, or a refusal once `ms` have gone by first. */
function withinTime<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((done, fail) => {
    const timer = setTimeout(() => fail(new Error("no answer in time")), ms);
    p.then((v) => (clearTimeout(timer), done(v)), (e: unknown) => (clearTimeout(timer), fail(e)));
  });
}

/**
 * How many stereocentres, double bonds and axes a structure read from text leaves without a configuration, from
 * what the plugin says it leaves open: each run of cumulated double bonds one element - an allene's axis, of two or
 * four; cis or trans, of three - never as many as its bonds; and of how many `ends` of its allyls syn or anti is not given. None where nothing is open, or the answer is no answer.
 */
export function stereoOpenOf(open: { atoms?: unknown; bonds?: unknown; cumulated?: unknown; ends?: number } | null | undefined): StereoOpen | undefined {
  const centres = Array.isArray(open?.atoms) ? open.atoms.length : 0;
  const all = Array.isArray(open?.bonds) ? open.bonds.length : 0;
  const runs = Array.isArray(open?.cumulated) ? open.cumulated.filter((r): r is number[] => Array.isArray(r) && r.length > 0) : [];
  const inRuns = runs.reduce((k, r) => k + r.length, 0);
  const axes = runs.filter((r) => r.length % 2 === 0).length;
  const bonds = Math.max(0, all - inRuns) + runs.filter((r) => r.length % 2 === 1).length;
  const at = Array.isArray(open?.atoms) ? open.atoms.filter((i): i is number => Number.isInteger(i)) : [];
  const ends = open?.ends ?? 0;
  return centres || bonds || axes || ends ? { centres, bonds, axes, ...(ends ? { ends } : {}), at } : undefined;
}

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
 * A plugin's drawing of a structure - a MOL block, laid out in 2D, its
 * stereo wedged - as Meno draws it: read as a file is, and laid out by
 * Meno's own engine in `style`, or as the plugin laid it out, should the
 * engine fail. One way for every such drawing: the structures a step makes,
 * a compound found by its name as a MOL block, and a SMILES Meno's engine
 * could not lay out (`asItCame`) - laid out as new, not kept in forms the
 * plugin's coordinates happen to have (`laidOut`'s `asNew`). Dropped with `signal`.
 */
export async function drawingOf(molblock: string, style?: DrawingStyle, given?: Given, open?: OpenDoubles, signal?: AbortSignal): Promise<Model & { asCame?: string; notShown?: NotShown }> {
  const result = await processFileContent("drawing.mol", molblock);
  const drawn = editorModelOf(result.model);
  // (as it came, said why: put down, it is said - asCameSaid; its coordinates the plugin's, nobody's drawing: laid out as new)
  return laidOut(drawn, style, given, open, true, undefined, undefined, signal).catch((e: unknown) => {
    if (signal?.aborted) throw e;
    // (kept for whoever looks: what the sentence said plainly leaves out)
    console.warn("the structure is drawn as the plugin laid it out", e);
    // (and what that drawing does not show of what was given, read by the one reader: said, with the count - and a square-planar centre
    //  nobody gave the arrangement of marked so, as it would be laid out: the plugin's drawing says none)
    const lost = given ? notShownOf(drawn, given) : null;
    // (and its open double bonds - the text's and the field's - drawn so that they state neither: what nobody gave is not shown; and an
    //  odd cumulene's cis or trans it shows by chance marked unsaid, unless the text gives that one: a MOL block cannot say it)
    const came = arrangementsMarked(runsAsCame(openAsCame(drawn, given, open), given));
    // (and what it was given kept with it, for Clean-up of it to start from - not its wedges, just found not to keep: chem/givenKept)
    if (given) keepGiven(came, given);
    return { ...came, asCame: e instanceof Error ? e.message : String(e), ...(lost ? { notShown: lost } : {}) };
  });
}

/**
 * The structures a step's plugin made (a `DrawnAnswer`'s `made`), each drawn as Meno draws a SMILES's: laid out from the configuration it
 * was made with, the `k`th's its own, where the plugin sends them.
 */
export function madeDrawn(answer: { made: readonly string[]; configurations?: readonly (IsomerConfiguration | undefined)[] }, style?: DrawingStyle): Promise<(Model & { asCame?: string; notShown?: NotShown })[]> {
  return Promise.all(answer.made.map((block, k) => drawingOf(block, style, givenOf(undefined, answer.configurations?.[k]))));
}

/**
 * A structure a step made as a SMILES, drawn as a SMILES pasted is (`smilesDrawing`: read by Meno's reader, text after a space
 * ignored - a name after it its own - and laid out by Meno's engine), without the stereo it leaves open: the step reads that itself.
 */
export function smilesMadeDrawn(smiles: string, style?: DrawingStyle): Promise<Model & { asCame?: string; notShown?: NotShown; unshown?: string[] }> {
  return smilesDrawing(smiles, style, "ignore");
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
