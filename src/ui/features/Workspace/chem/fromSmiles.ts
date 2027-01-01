import { LetGo } from "../../../../lib/work/keptWorker";
import { reading } from "../../../../lib/calc/reading";
import type { Model } from "../store/types";
import { editorModelOf, processFileContent } from "../utils/io";
import { laidOut, notShownOf, openAsCame, runsAsCame, type OpenDoubles } from "./cleanUp";
import { fragmentsHolding } from "./pieces";
import { partOf } from "./structuresIn";
import { givenOf, type Given } from "./givenConfiguration";
import type { IsomerConfiguration } from "../../../../lib/chem/stereoOpen";
import { arrangementsMarked } from "./arrangementsMarked";
import { readSmiles } from "../../../../lib/chem/smiles";
import { withBlock } from "../../../../lib/chem/smilesBlock";
import { blockUnshown } from "../utils/smilesDrawn";
import { allylsLeft, structureInputOf } from "./identityOf";
import { openStereo } from "./openStereo";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { blockOf } from "./blocks3d";
import { reactionDrawing } from "./reactionDrawn";
import { isomersDrawnOn, statedOnDrawing, type WrittenFrom } from "./isomersOnDrawing";
import { keepGiven } from "./givenKept";
import { type AfterSpace, smilesOf, smilesLaidOut, type SmilesLaidOut, turn, marksLaidOut, type MarkById, ownSmilesPlaced, type NotShown } from "./smilesLaidOut";
import { type SmilesDrawn, OPEN_NOT_TOLD, type Arrived, type Opens, withoutStereoOpen, STEREO_ASK_MS, type StereoOpen } from "./openSaid";

export { type AfterSpace, NOT_LAID_OUT_IN_TIME, NOT_LAID_OUT, smilesLaidOut, type SmilesLaidOut, ownSmilesPlaced, unplacedLaidOut, marksKept, type NotShown } from "./smilesLaidOut";

/**
 * The structure a SMILES says, read by Meno's own reader (lib/chem/smiles) and drawn by Meno's own engine - its atoms in the SMILES's
 * order, laid out through the one door as Clean-up lays one out - or by the plugin chosen for it (`smilesDrawing`), with the stereo it leaves open as Meno reads its
 * drawing (chem/openStereo), within the time a paste waits for that. A SMILES the reader refuses
 * fails in its words, with where (`SmilesNotRead`); text after a space is refused or ignored as `after` says (SO-Q4). Laid out in
 * `style` - the drawing's it goes into - or else the app's.
 */
export async function structureFromSmiles(text: string, style?: DrawingStyle, after: AfterSpace = "refuse"): Promise<SmilesDrawn> {
  const { opens, ...drawn } = await smilesArriving(text, style, after);
  const open = await opens!();
  return open && open !== OPEN_NOT_TOLD ? { ...drawn, stereoOpen: open } : drawn;
}

/**
 * `structureFromSmiles`, not waiting for the stereo it leaves open: that is asked once it is on the page (`Arrived.opens`). Dropped with
 * `signal`. The one door of a SMILES typed, pasted or in a list; a reaction SMILES comes with its arrow and "+" signs (./reactionDrawn).
 */
export async function smilesArriving(text: string, style?: DrawingStyle, after: AfterSpace = "refuse", signal?: AbortSignal): Promise<Arrived> {
  const reaction = await reactionDrawing(text, smilesDrawing, { style, after, signal });
  if (reaction) {
    const { compounds: _of, ...drawn } = reaction;
    return { ...drawn, opens: opensDrawn({ atoms: drawn.atoms, bonds: drawn.bonds }) };
  }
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
 * A SMILES drawn by whoever does it, on every path of one: the plugin the chemist chose for it, first and alone (`smilesByPlugin`), else
 * Meno (./smilesLaidOut), no plugin asked - where its engine cannot lay it out it fails, "It could not be laid out."
 */
export async function smilesDrawing(text: string, style?: DrawingStyle, after: AfterSpace = "refuse", signal?: AbortSignal): Promise<SmilesLaidOut> {
  return (await smilesByPlugin(text, style, after, signal)) ?? smilesLaidOut(text, style, after, signal);
}

/**
 * A SMILES read and drawn by the plugin the chemist chose for it (lib/calc/reading `smilesDrawn`), laid out by Meno's engine from that
 * drawing (`drawingOf`), or why the plugin did not; null where Meno does it: nobody chose one that is here to. Text after a space, where it is
 * refused (`after`), is refused by Meno whoever draws. The block between bars after a SMILES is no part of what a plugin is given, and what it
 * says is said beside the drawing (utils/smilesDrawn `blockUnshown`). Dropped with `signal`.
 */
export async function smilesByPlugin(text: string, style?: DrawingStyle, after: AfterSpace = "refuse", signal?: AbortSignal): Promise<SmilesLaidOut | null> {
  const { smiles, block, rest } = withBlock(text);
  if (!smiles || (after === "refuse" && rest.trim())) return null;
  const answer = await reading()
    .smilesDrawn(smiles, signal)
    .catch((e: unknown) => {
      throw signal?.aborted ? new LetGo() : e;
    });
  if (!answer) return null;
  if (signal?.aborted) throw new LetGo();
  const drawn = await drawingOf(answer.molblock, style, givenOf(undefined, answer.configuration), undefined, signal);
  const unshown = block ? blockSaid(text, after) : [];
  return unshown.length ? { ...drawn, unshown } : drawn;
}

/** What is said of the block after the SMILES in `text` beside a drawing that holds nothing of it: what it says, or, where Meno's reader does not read the text, that it says something. */
function blockSaid(text: string, after: AfterSpace): string[] {
  try {
    return blockUnshown(readSmiles(text, { after, block: true }), false);
  } catch {
    return ["What the text says after the SMILES, between bars, is not drawn."];
  }
}

/**
 * A SMILES given alone - a compound found by its name whose service gave only that - as the MOL block of the drawing Meno puts down of it
 * (`ownSmilesPlaced`: read by Meno's reader, text after a space ignored, a metal's hand by its wedges) - or the plugin chosen for it
 * (`smilesByPlugin`) - for what is worked out of it (chem/foundWorkedOut); none where that one does not read it or cannot lay it out.
 */
export async function smilesBlock(text: string): Promise<string | null> {
  try {
    const by = await smilesByPlugin(text, undefined, "ignore");
    if (by) return blockOf(withoutStereoOpen(by)).molblock;
    readSmiles(text, { after: "ignore" });
    return blockOf(await ownSmilesPlaced(smilesOf(text))).molblock;
  } catch {
    return null;
  }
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

/**
 * A plugin's drawing of a structure - a MOL block, laid out in 2D, its
 * stereo wedged - as Meno draws it: read as a file is, and laid out by
 * Meno's own engine in `style`, or as the plugin laid it out, should the
 * engine fail. One way for every such drawing: the structures a step makes,
 * a compound found by its name as a MOL block, and a SMILES the plugin chosen
 * for it drew (`smilesByPlugin`) - laid out as new, not kept in forms the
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

/** Which donors lie across each metal in the drawing a structure's blocks were written from, by the blocks' atoms; none of a metal with a donor they have not. */
function arrangedIn({ drawn, atoms }: WrittenFrom): MarkById[] {
  const at = (i: number) => atoms.indexOf(drawn.atoms[i].id);
  return (structureInputOf(drawn).input.arrangements ?? [])
    .map(({ metal, pairs }) => ({ metal: at(metal), pairs: pairs.map(([p, q]) => [at(p), at(q)] as const) }))
    .filter(({ metal, pairs }) => metal >= 0 && pairs.every(([p, q]) => p >= 0 && q >= 0));
}

/**
 * The structures a step made (a `DrawnAnswer`'s `made`), each drawn as Meno draws a SMILES's: laid out from the configuration it
 * was made with, the `k`th's its own, where that is sent. `from`: the drawing they are stereoisomers of, by Meno's own count - each then on
 * that drawing, only its wedges changed, wherever it can be stated there (./isomersOnDrawing `isomersDrawnOn`), and laid out only where not -
 * a metal's donors then across from each other as that drawing has them, or the metal marked as one whose arrangement is not given.
 */
export async function madeDrawn(
  answer: { made: readonly string[]; configurations?: readonly (IsomerConfiguration | undefined)[] },
  style?: DrawingStyle,
  from?: WrittenFrom,
): Promise<(Model & { asCame?: string; notShown?: NotShown })[]> {
  const { made, configurations } = answer;
  const marks = from ? arrangedIn(from) : [];
  const laid = async (k: number): Promise<Model & { asCame?: string; notShown?: NotShown }> => {
    const given = givenOf(undefined, configurations?.[k]);
    if (!marks.length || !given) return drawingOf(made[k], style, given);
    const model = editorModelOf((await processFileContent("drawing.mol", made[k])).model);
    const byId = marks.map((m): MarkById => ({ metal: model.atoms[m.metal].id, pairs: m.pairs.map(([p, q]) => [model.atoms[p].id, model.atoms[q].id] as const) }));
    return marksLaidOut(model, byId, given, undefined, style).then(({ model: m }) => m, () => drawingOf(made[k], style, given));
  };
  if (!from || !configurations?.every(Boolean)) return Promise.all(made.map((_, k) => laid(k)));
  const el = new Map(from.drawn.atoms.map((a) => [a.id, a.el]));
  // (of one laid out: its atoms and bonds in the blocks' order, its H's drawn after them - none, where a block's own H may have been taken away)
  const written = (m: Model): WrittenFrom | null =>
    from.atoms.some((id) => el.get(id) === "H") || m.atoms.length < from.atoms.length ? null : { drawn: m, atoms: m.atoms.slice(0, from.atoms.length).map((a) => a.id), bonds: m.bonds.slice(0, from.bonds.length).map((b) => b.id) };
  return isomersDrawnOn(
    from.drawn,
    made.length,
    (k, base) => {
      const by = base ? written(base) : from;
      return by && statedOnDrawing(configurations[k]!, by);
    },
    laid,
    (m) => !m.asCame && !m.notShown,
    turn,
  );
}

/**
 * A structure a step made as a SMILES, drawn as a SMILES pasted is (`smilesDrawing`: read by Meno's reader, text after a space
 * ignored - a name after it its own - and laid out by Meno's engine), without the stereo it leaves open: the step reads that itself.
 */
export function smilesMadeDrawn(smiles: string, style?: DrawingStyle): Promise<Model & { asCame?: string; notShown?: NotShown; unshown?: string[] }> {
  return smilesDrawing(smiles, style, "ignore");
}
