import { chemWorker } from "../../../../lib/roles/worker";
import type { ChemClient } from "../../../../lib/roles/client";
import { NOT_READ, notReadSaid } from "../../../../lib/chem/smilesWhy";
import type { Model } from "../store/types";
import { editorModelOf, processFileContent } from "../utils/io";
import { laidOut, notShownOf, openAsCame, runsAsCame, type OpenDoubles } from "./cleanUp";
import { givenOf, type Given } from "./givenConfiguration";
import type { ConfiguredCentre, IsomerConfiguration } from "../../../../lib/chem/stereoOpen";
import { arrangementsMarked } from "./arrangementsMarked";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { openDoubleBonds } from "../../../../lib/layout/drawn";
import { readSmiles, type MarkedArrangement } from "../../../../lib/chem/smiles";
import { drawingOf as drawingOfModel } from "./drawing";
import { identityInputOf } from "./identityOf";
import { leftOver, stereoGraphOf } from "../../../../lib/chem/stereoOpen";
import { openStereo } from "./openStereo";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { identityText } from "../../../../lib/chem/identity";

/**
 * The structure a SMILES says, read by the plugin that fills that role and
 * drawn by Meno's own engine - or as the plugin laid it out, should the
 * engine fail. The first use sets the plugin up, asking before it downloads.
 * Laid out in `style` - the drawing's it goes into - or else the app's.
 */
export async function structureFromSmiles(smiles: string, style?: DrawingStyle): Promise<Model & { stereoOpen?: StereoOpen; asCame?: string; notShown?: NotShown }> {
  const c = await chemWorker("smiles");
  const { molblock, configuration } = await molblockOfSmiles(c, smiles);
  // (and how many of its stereocentres and double bonds the SMILES leaves without a configuration - what the same plugin
  //  perceives in it, Meno's rules on it, as a step refusing a structure for it has them (chem/openStereo), while it is
  //  drawn: none said where it cannot be asked, or does not answer in time - the structure comes all the same)
  // (an allene's axis and an odd cumulene's cis or trans, which the SMILES says and a MOL block cannot: Meno's own reading of the text, where it is of the same atoms)
  const given = givenRunsOf(smiles, molblock);
  // (and a centre with a lone pair that Meno keeps and the plugin's reading leaves out - an N-aryl oxaziridine's N: Meno's own reading
  //  of the text, by the same rule that keeps it in the drawing and in its reading back - `lonePairsGivenOf` -
  //  laid over the plugin's reading, or over the drawing's own where the plugin sent none: never in place of the whole)
  const own = lonePairsGivenOf(smiles, molblock, configuration);
  // (a metal the SMILES gives the arrangement of - its mark, @SP or @OH, at the metal: the pairs the mark states, as Meno's one SMILES
  //  reader reads them (`metalPairsIn`), kept only where the drawing has them; a metal whose mark it does not read is given nothing)
  const marks = metalPairsIn(smiles, molblock);
  const arranged = marks.map((m) => m.metal);
  // (and the double bonds it leaves open drawn as open: straight on, or a wavy bond on a group - Brecher 2006, ST-4.4)
  const opened = openDoublesOf(smiles, molblock);
  const [open, drawn] = await Promise.all([
    withinTime(openStereo(c, [molblock]).then((o) => o.left), STEREO_ASK_MS).catch(() => null),
    drawingOf(molblock, style, givenOf(given?.runs, configuration, own), opened ?? undefined, arranged, marks),
  ]);
  const stereoOpen = stereoOpenOf(open && (given || own.length) ? specified(open, given?.bonds ?? [], molblock, own) : open);
  return stereoOpen ? { ...drawn, stereoOpen } : drawn;
}

/**
 * The structure a MOL block gives - a compound found by its name whose
 * service gave its drawing (chem/nameLookup) - drawn as a plugin's drawing
 * is (`drawingOf`), with the stereo it leaves open as Meno reads it
 * (chem/openStereo: no plugin asked), within the time a SMILES's is
 * waited for. Nothing is set up or asked for it.
 */
export async function structureFromMolblock(molblock: string, style?: DrawingStyle): Promise<Model & { stereoOpen?: StereoOpen; asCame?: string; notShown?: NotShown }> {
  const [open, drawn] = await Promise.all([withinTime(openStereo(null, [molblock]).then((o) => o.left), STEREO_ASK_MS).catch(() => null), drawingOf(molblock, style)]);
  const stereoOpen = stereoOpenOf(open);
  return stereoOpen ? { ...drawn, stereoOpen } : drawn;
}

/**
 * A SMILES read by the plugin that fills the SMILES role, as its MOL block. Where it cannot be read, why is said in
 * Meno's words (lib/chem/smilesWhy), from the SMILES itself and what the plugin says its toolkit made of it
 * (`smiles_read`); any other refusal is passed on as it came.
 */
export async function molblockOfSmiles(c: ChemClient, smiles: string): Promise<{ molblock: string; configuration?: IsomerConfiguration }> {
  try {
    return await c.request("from_smiles", { smiles });
  } catch (e) {
    if (!(e instanceof Error) || e.message.trim() !== NOT_READ) throw e;
    throw new Error(await notReadSaid(smiles, (s) => c.request("smiles_read", { smiles: s })));
  }
}

/** How long the stereo a SMILES leaves open is waited for, in ms: no longer than a paste should wait for what it says. */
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
 * four; cis or trans, of three - never as many as its bonds. None where nothing is open, or the answer is no answer.
 */
export function stereoOpenOf(open: { atoms?: unknown; bonds?: unknown; cumulated?: unknown } | null | undefined): StereoOpen | undefined {
  const centres = Array.isArray(open?.atoms) ? open.atoms.length : 0;
  const all = Array.isArray(open?.bonds) ? open.bonds.length : 0;
  const runs = Array.isArray(open?.cumulated) ? open.cumulated.filter((r): r is number[] => Array.isArray(r) && r.length > 0) : [];
  const inRuns = runs.reduce((k, r) => k + r.length, 0);
  const axes = runs.filter((r) => r.length % 2 === 0).length;
  const bonds = Math.max(0, all - inRuns) + runs.filter((r) => r.length % 2 === 1).length;
  const at = Array.isArray(open?.atoms) ? open.atoms.filter((i): i is number => Number.isInteger(i)) : [];
  return centres || bonds || axes ? { centres, bonds, axes, at } : undefined;
}

/** How many stereocentres, double bonds and axes a structure read from text leaves without a configuration. */
export type StereoOpen = {
  centres: number;
  bonds: number;
  axes?: number;
  /** The stereocentres, by their place in the structure's atoms (the plugin's block lists them in the order of the drawing's own). */
  at?: readonly number[];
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
 * bond not specified", "1 axis not specified" - drawn as it is, plain or
 * of either configuration, nothing chosen for it; none where nothing is
 * open.
 */
export function stereoOpenSaid(open: StereoOpen | undefined): string | null {
  if (!open || (!open.centres && !open.bonds && !open.axes)) return null;
  const of = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const parts = [
    ...(open.centres ? [of(open.centres, "stereocentre", "stereocentres")] : []),
    ...(open.bonds ? [of(open.bonds, "double bond", "double bonds")] : []),
    ...(open.axes ? [of(open.axes, "axis", "axes")] : []),
  ];
  return `${parts.length > 2 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts.join(" and ")} not specified`;
}

/** A structure read from text without what it is told to be - the stereo it leaves open, that it came as it was drawn: what goes onto the page. */
export function withoutStereoOpen<T extends { stereoOpen?: StereoOpen; asCame?: string; notShown?: NotShown }>(drawn: T): Omit<T, "stereoOpen" | "asCame" | "notShown"> {
  const { stereoOpen: _open, asCame: _came, notShown: _lost, ...rest } = drawn;
  return rest;
}

/**
 * A plugin's drawing of a structure - a MOL block, laid out in 2D, its
 * stereo wedged - as Meno draws it: read as a file is, and laid out by
 * Meno's own engine in `style`, or as the plugin laid it out, should the
 * engine fail. One way for every such drawing: a SMILES's, and the
 * structures a step makes - laid out as new, not kept in forms the
 * plugin's coordinates happen to have (`laidOut`'s `asNew`).
 */
export async function drawingOf(
  molblock: string,
  style?: DrawingStyle,
  given?: Given,
  open?: OpenDoubles,
  arrangedAt: readonly number[] = [],
  marks: readonly MarkedArrangement[] = [],
): Promise<Model & { asCame?: string; notShown?: NotShown }> {
  const result = await processFileContent("drawing.mol", molblock);
  const drawn = editorModelOf(result.model);
  // (the metals whose arrangement the input gave, by the block's atoms: their ids)
  const idOf = (i: number) => drawn.atoms[i]?.id;
  const arranged = new Set(arrangedAt.flatMap((i) => (idOf(i) != null ? [idOf(i)!] : [])));
  const byIds = marks.flatMap((m) => (idOf(m.metal) != null && m.pairs.every(([p, q]) => idOf(p) != null && idOf(q) != null) ? [{ metal: idOf(m.metal)!, pairs: m.pairs.map(([p, q]) => [idOf(p)!, idOf(q)!] as [number, number]) }] : []));
  // (as it came, said why: put down, it is said - asCameSaid; its coordinates the plugin's, nobody's drawing: laid out as new)
  const laid = await laidOut(drawn, style, given, open, true, arranged).catch((e: unknown) => {
    // (kept for whoever looks: what the sentence said plainly leaves out)
    console.warn("the structure is drawn as the plugin laid it out", e);
    // (and what that drawing does not show of what was given, read by the one reader: said, with the count - and a square-planar centre
    //  nobody gave the arrangement of marked so, as it would be laid out: the plugin's drawing says none)
    const lost = given ? notShownOf(drawn, given) : null;
    // (and its open double bonds - the text's and the field's - drawn so that they state neither: what nobody gave is not shown; and an
    //  odd cumulene's cis or trans it shows by chance marked unsaid, unless the text gives that one: a MOL block cannot say it)
    return { ...arrangementsMarked(runsAsCame(openAsCame(drawn, given, open), given), arranged), asCame: e instanceof Error ? e.message : String(e), ...(lost ? { notShown: lost } : {}) };
  });
  return marksKept(laid, byIds);
}

/**
 * A SMILES read by Meno's own reader (`read`, utils/smilesDrawn `drawnFromSmiles`: its atoms in the SMILES's order, its configuration
 * stated by its drawing's wedges) placed as a SMILES typed is (`drawingOf`): laid out through the one door from what the text gives
 * beside its drawing - its axes and odd cumulenes, its centres with a lone pair, the double bonds it leaves open, its metals' marks -
 * every group drawn out, its sugars as `style` draws them. As it was read, should it not be laid out. A conversation's new structure
 * (conversation/change `planStructure`).
 */
export async function ownSmilesPlaced(smiles: string, read: Model, style?: DrawingStyle): Promise<Model> {
  const text = readSmiles(smiles);
  const runs = text.axes?.length || text.cumulated?.length ? { axes: text.axes ?? [], cumulated: text.cumulated ?? [] } : undefined;
  const open = openDoubleBonds(smilesInput(smiles));
  const marks = metalMarksOf(smiles);
  const idOf = (i: number) => read.atoms[i]?.id;
  const arranged = new Set(marks.flatMap((m) => (idOf(m.metal) != null ? [idOf(m.metal)!] : [])));
  const byIds = marks.flatMap((m) => (idOf(m.metal) != null && m.pairs.every(([p, q]) => idOf(p) != null && idOf(q) != null) ? [{ metal: idOf(m.metal)!, pairs: m.pairs.map(([p, q]) => [idOf(p)!, idOf(q)!] as [number, number]) }] : []));
  const given = givenOf(runs, undefined, lonePairCentresOf(text, new Set()));
  const laid = await laidOut(read, style, given, open.straight.length || open.either.length ? open : undefined, true, arranged).catch((e: unknown) => {
    console.warn("the structure is drawn as Meno's reader laid it out", e);
    return read;
  });
  return marksKept(laid, byIds);
}

/** The arrangements the marks at a SMILES's metals state (@SP, @OH), as Meno's one reader reads them; none where it refuses the text or a mark. */
function metalMarksOf(smiles: string): MarkedArrangement[] {
  try {
    return readSmiles(smiles, { metalMarks: true }).arrangements ?? [];
  } catch {
    return [];
  }
}

/** The centres with a lone pair for their fourth place that Meno's reader reads in a SMILES (`text`), but those `had` already: by its atoms, each with its three neighbours as the reader gives them and its sense, the engine's. */
function lonePairCentresOf(text: ReturnType<typeof readSmiles>, had: ReadonlySet<number>): ConfiguredCentre[] {
  return text.atoms.flatMap((a, atom) => (a.tetra && a.tetra.neighbours.length === 3 && !had.has(atom) ? [{ atom, neighbours: [...a.tetra.neighbours], sense: a.tetra.volume }] : []));
}

/**
 * `model` with each metal whose SMILES's mark states its pairs (`marks`, by id) checked against the drawing: where the pairs drawn
 * are not the mark's - a chelate laid out as another isomer, or one the plugin drew so - the metal is marked as one nobody gave the
 * arrangement of, wherever its donors could lie more ways than one (`arrangementsMarked`): never an isomer the input did not write.
 */
function marksKept<M extends Model>(model: M, marks: readonly { metal: number; pairs: readonly (readonly [number, number])[] }[]): M {
  if (!marks.length) return model;
  const drawing = drawingOfModel(model);
  const at = (id: number) => drawing.index.get(id);
  const key = (pairs: readonly (readonly [number, number])[]) => pairs.map(([p, q]) => (p < q ? `${p},${q}` : `${q},${p}`)).sort().join(" ");
  // (the pairs as identity reads them - the earlier picture's too, where it is one structure: chem/identityOf `identityInputOf`)
  const { input } = identityInputOf(model);
  const read = new Map((input.arrangements ?? []).map((x) => [x.metal, x.pairs]));
  // (the mark's pairs, or pairs that make the same structure with them - the earlier picture read by one of its alike readings)
  const same = (i: number, pairs: readonly (readonly [number, number])[]) => {
    const drawn = read.get(i);
    if (!drawn) return false;
    if (key(drawn) === key(pairs)) return true;
    const marked = { ...input, arrangements: (input.arrangements ?? []).map((x) => (x.metal === i ? { metal: i, pairs } : x)) };
    return identityText(marked) === identityText(input);
  };
  const wrong = new Set(
    marks.flatMap((m) => {
      const i = at(m.metal);
      const pairs = m.pairs.flatMap(([p, q]) => (at(p) != null && at(q) != null ? [[at(p)!, at(q)!] as const] : []));
      return i == null || pairs.length !== m.pairs.length || !same(i, pairs) ? [m.metal] : [];
    }),
  );
  if (!wrong.size) return model;
  // (only the metals found wrong asked: every other atom set aside as given)
  return { ...model, ...arrangementsMarked(model, new Set(model.atoms.map((a) => a.id).filter((id) => !wrong.has(id)))) };
}

/**
 * The pairs across each marked metal's mark states (lib/chem/smiles `pairsMarked`: @SP1-3, @OH1-30), by the atoms of the MOL
 * block the plugin read the SMILES to - the same atoms in the same order, joined by the same bonds - or none: where Meno's reader
 * refuses the SMILES or the mark, or the block is not of its atoms and bonds, no metal of it is taken as given. The marks read, which
 * neighbours lie where and which chelates may span the metal (`CHELATE_RING`), are the reader's alone.
 */
export function metalPairsIn(smiles: string, molblock: string): MarkedArrangement[] {
  let own;
  try {
    own = readSmiles(smiles, { metalMarks: true });
  } catch {
    return [];
  }
  if (!own.arrangements?.length) return [];
  const graph = stereoGraphOf([molblock]);
  if (!graph || graph.atoms.length !== own.atoms.length || graph.atoms.some((a, i) => a.el !== own.atoms[i].el)) return [];
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const wanted = own.bonds.map((b) => pair(b.a1, b.a2)).sort();
  const had = graph.bonds.map((b) => pair(b.a, b.b)).sort();
  if (wanted.length !== had.length || wanted.some((k, i) => k !== had[i])) return [];
  return own.arrangements;
}

/**
 * The structures a step's plugin made (a `DrawnAnswer`'s `made`), each drawn as Meno draws a SMILES's: laid out from the configuration it
 * was made with, the `k`th's its own, where the plugin sends them.
 */
export function madeDrawn(answer: { made: readonly string[]; configurations?: readonly (IsomerConfiguration | undefined)[] }, style?: DrawingStyle): Promise<(Model & { asCame?: string; notShown?: NotShown })[]> {
  return Promise.all(answer.made.map((block, k) => drawingOf(block, style, givenOf(undefined, answer.configurations?.[k]))));
}

/**
 * A structure a step made as a SMILES, drawn as a SMILES typed is: laid out from what the plugin read of it beside its block
 * (`molblockOfSmiles`), and the text's own axes and odd cumulenes.
 */
export function smilesMadeDrawn(smiles: string, read: { molblock: string; configuration?: IsomerConfiguration }, style?: DrawingStyle): Promise<Model & { asCame?: string; notShown?: NotShown }> {
  return drawingOf(read.molblock, style, givenOf(givenRunsOf(smiles, read.molblock)?.runs, read.configuration));
}

/** What a drawing kept as it came does not show of what its source gave (`notShownOf`): of its stereocentres, its double bonds' cis or trans and its axes, how many are not shown, of how many. */
export type NotShown = { centres: [number, number]; doubles: [number, number]; axes: [number, number] };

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

/**
 * The allenes' axes and odd cumulenes' cis or trans a SMILES gives (lib/chem/smiles), by the atoms of the MOL block the plugin read it to - the
 * same atoms, in the same order, or none - and the double bonds of the MOL block each run is made of (what the plugin left open of them is then
 * given, `specified`). None where the SMILES has none, or reads otherwise, or where the block's atoms or bonds are not the SMILES's - then what it leaves open stays said open.
 */
export function givenRunsOf(smiles: string, molblock: string): { runs: Given; bonds: number[] } | null {
  let own;
  try {
    own = readSmiles(smiles);
  } catch {
    return null;
  }
  const runs = { axes: own.axes ?? [], cumulated: own.cumulated ?? [] };
  if (!runs.axes.length && !runs.cumulated.length) return null;
  const graph = stereoGraphOf([molblock]);
  if (!graph || graph.atoms.length !== own.atoms.length || graph.atoms.some((a, i) => a.el !== own.atoms[i].el)) return null;
  // (the same bonds between the same atoms - orders may differ by a Kekule form - or the atoms are only alike: a hand read for other groups would be drawn on a structure it was not read of)
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const wanted = own.bonds.map((b) => pair(b.a1, b.a2)).sort();
  const had = graph.bonds.map((b) => pair(b.a, b.b)).sort();
  if (wanted.length !== had.length || wanted.some((k, i) => k !== had[i])) return null;
  // (each run's double bonds: along double bonds from one end to the other)
  const bonds: number[] = [];
  for (const [i, j] of [...runs.axes, ...runs.cumulated].map((r) => r.atoms)) {
    const along = (at: number, to: number, seen: readonly number[]): number[] | null => {
      if (at === to) return [];
      for (const [k, b] of graph.bonds.entries()) {
        if (b.order !== 2 || (b.a !== at && b.b !== at)) continue;
        const next = b.a === at ? b.b : b.a;
        if (seen.includes(next)) continue;
        const rest = along(next, to, [...seen, next]);
        if (rest) return [k, ...rest];
      }
      return null;
    };
    bonds.push(...(along(i, j, [i]) ?? []));
  }
  return { runs, bonds };
}

/**
 * The double bonds a SMILES leaves without a configuration that could have one (layout/drawn `openDoubleBonds`), by the MOL block the plugin
 * read it to - its atoms and bonds the SMILES's, or none: each end to keep straight on, by atom; each bond to give a wavy bond, by bond.
 * None where nothing is open, or the block is not the SMILES's atoms and bonds (then it is drawn as the plugin's drawing says).
 */
export function openDoublesOf(smiles: string, molblock: string): OpenDoubles | null {
  let input;
  try {
    input = smilesInput(smiles);
  } catch {
    return null;
  }
  const open = openDoubleBonds(input);
  if (!open.straight.length && !open.either.length) return null;
  const graph = stereoGraphOf([molblock]);
  if (!graph || graph.atoms.length !== input.atoms.length || graph.atoms.some((a, i) => a.el !== input.atoms[i].el)) return null;
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const blockBond = new Map(graph.bonds.map((b, k) => [pair(b.a, b.b), k]));
  if (blockBond.size !== input.bonds.length || input.bonds.some((b) => !blockBond.has(pair(b.a, b.b)))) return null;
  return { straight: open.straight, either: open.either.map((i) => blockBond.get(pair(input.bonds[i].a, input.bonds[i].b))!) };
}

/** What the plugin leaves open, less the double bonds of the runs the SMILES configures (`givenRunsOf`) and the centres Meno's own reading gives (`lonePairsGivenOf`). */
export function specified(open: Parameters<typeof leftOver>[0], bonds: readonly number[], molblock: string, centres: readonly ConfiguredCentre[] = []) {
  const graph = stereoGraphOf([molblock]);
  return graph ? leftOver(open, { centres: [...centres], doubles: bonds.map((bond) => ({ bond, ends: [0, 0] as [number, number], cis: true })) }, graph.bonds) : open;
}

/**
 * The centres with a lone pair for their fourth place that a SMILES configures and the plugin's reading of it (`configuration`) leaves out,
 * as Meno's own reader reads them (lib/chem/smiles): only where Meno keeps such a centre - perception/stereo/lonePairs, the one rule that
 * the reader, the layout's wedges and the reading back of a drawing all ask - and the plugin's toolkit does not (an N-aryl oxaziridine's
 * N), by the atoms of the MOL block, which keep the SMILES's order. None where Meno's reader refuses the text, or the block's atoms or
 * bonds are not the SMILES's.
 */
export function lonePairsGivenOf(smiles: string, molblock: string, configuration: IsomerConfiguration | undefined): ConfiguredCentre[] {
  let own;
  try {
    own = readSmiles(smiles);
  } catch {
    return [];
  }
  const had = new Set((configuration?.centres ?? []).map((c) => c.atom));
  // (three neighbours and no H: its lone pair left out of its neighbours, as the reader gives it - the sense the engine's, as the plugin's is)
  const wanted = lonePairCentresOf(own, had);
  if (!wanted.length) return [];
  const graph = stereoGraphOf([molblock]);
  if (!graph || graph.atoms.length !== own.atoms.length || graph.atoms.some((a, i) => a.el !== own.atoms[i].el)) return [];
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const mine = own.bonds.map((b) => pair(b.a1, b.a2)).sort();
  const block = graph.bonds.map((b) => pair(b.a, b.b)).sort();
  return mine.length === block.length && mine.every((k, i) => k === block[i]) ? wanted : [];
}
