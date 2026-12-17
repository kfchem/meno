import { chemAtHand, chemWorker } from "../../../../lib/roles/worker";
import { SmilesNotRead } from "../../../../lib/chem/smilesWhy";
import type { Model } from "../store/types";
import { editorModelOf, processFileContent } from "../utils/io";
import { laidOut, notShownOf, openAsCame, runsAsCame, type OpenDoubles } from "./cleanUp";
import { givenOf, type Given } from "./givenConfiguration";
import type { ConfiguredCentre, IsomerConfiguration } from "../../../../lib/chem/stereoOpen";
import { arrangementsMarked } from "./arrangementsMarked";
import { pairingDrawn } from "../../../../lib/chem/arrangement";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { openDoubleBonds, readStereo } from "../../../../lib/layout/drawn";
import { readSmiles, SmilesError, type ReadOptions, type SmilesRead } from "../../../../lib/chem/smiles";
import { drawingOf as drawingOfModel } from "./drawing";
import { identityInputOf } from "./identityOf";
import { openStereo } from "./openStereo";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { identityText } from "../../../../lib/chem/identity";
import { drawnFromSmilesOff } from "../utils/smilesDrawn";
import { blockOf } from "./make3d";

/** What follows a space in a SMILES's text: refused, as in a field a person types in, or ignored, as a SMILES pasted, listed or sent with a name after it is (SO-Q4). */
export type AfterSpace = NonNullable<ReadOptions["after"]>;

/** A structure read from a SMILES, as it goes onto the page: its drawing, and what is said of it - the stereo it leaves open, that it came as it was drawn, and what its marks state that the drawing does not show (`unshown`, a sentence each). */
export type SmilesDrawn = Model & { stereoOpen?: StereoOpen; asCame?: string; notShown?: NotShown; unshown?: string[] };

/** What stands where a SMILES Meno reads could not be laid out, and no drawing of it as it came is at hand. */
export const NOT_LAID_OUT = "It could not be laid out.";

/**
 * The structure a SMILES says, read by Meno's own reader (lib/chem/smiles) and drawn by Meno's own engine - its atoms in the SMILES's
 * order, laid out through the one door as Clean-up lays one out (`smilesDrawing`) - with the stereo it leaves open as Meno reads its
 * drawing (chem/openStereo), within the time a paste waits for that. No plugin is asked, nothing set up. A SMILES the reader refuses
 * fails in its words, with where (`SmilesNotRead`); text after a space is refused or ignored as `after` says (SO-Q4). Laid out in
 * `style` - the drawing's it goes into - or else the app's.
 */
export async function structureFromSmiles(text: string, style?: DrawingStyle, after: AfterSpace = "refuse"): Promise<SmilesDrawn> {
  const drawn = await smilesDrawing(text, style, after);
  // (what it leaves open - read from the drawing itself, its block's atoms the drawing's own in order: none said where that is not
  //  read in time, the structure coming all the same)
  const block = blockOf(withoutStereoOpen(drawn));
  const open = await withinTime(openStereo(null, [block.molblock], undefined, undefined, undefined, STEREO_ASK_MS).then((o) => o.left), STEREO_ASK_MS).catch(() => null);
  const index = new Map(drawn.atoms.map((a, i) => [a.id, i]));
  const stereoOpen = stereoOpenOf(open && { ...open, atoms: open.atoms.flatMap((i) => (index.has(block.atoms[i]) ? [index.get(block.atoms[i])!] : [])) });
  return stereoOpen ? { ...drawn, stereoOpen } : drawn;
}

/**
 * The text of a SMILES as it is read: past any spaces at its start, up to the first space after it - all of it, where text after a
 * space is refused (the reader refuses it before this is asked).
 */
function smilesOf(text: string): string {
  const space = (c: string | undefined) => c === " " || c === "\t" || c === "\n" || c === "\r";
  let i = 0;
  while (space(text[i])) i++;
  let j = i;
  while (j < text.length && !space(text[j])) j++;
  return text.slice(i, j);
}

/**
 * A SMILES drawn as `structureFromSmiles` draws it, without the stereo it leaves open: read by Meno's reader - refused in its words,
 * with where (`SmilesNotRead`) - and drawn by Meno's engine off the page's thread (utils/smilesDrawn `drawnFromSmilesOff`), then placed through the one door
 * (`ownSmilesPlaced`); what its marks state that the drawing does not show said in a sentence each (`unshown`: a trigonal bipyramid's
 * arrangement, an octahedron's hand). Should Meno's engine not lay it out, the plugin that reads SMILES draws it as it came - only
 * where that plugin is at hand already, nothing set up or asked for it (`asItCame`); with none, it fails, "It could not be laid out."
 */
export async function smilesDrawing(text: string, style?: DrawingStyle, after: AfterSpace = "refuse"): Promise<Model & { asCame?: string; notShown?: NotShown; unshown?: string[] }> {
  let read: SmilesRead;
  try {
    read = readSmiles(text, { after });
  } catch (e) {
    throw e instanceof SmilesError ? new SmilesNotRead(e) : e;
  }
  const smiles = smilesOf(text);
  const unshown = read.notShown.map((n) => endedOnce(n.said.charAt(0).toUpperCase() + n.said.slice(1)));
  const said = <M extends Model>(m: M): M & { unshown?: string[] } => (unshown.length ? { ...m, unshown } : m);
  let own: Model;
  try {
    own = await drawnFromSmilesOff(smiles, "flat", true);
  } catch (e) {
    return said(await asItCame(smiles, style, e));
  }
  const placed = await ownPlaced(smiles, own, style);
  // (a drawing that leaves out what the text gives - a sulfinate's S, a ring sulfoxide's, whose configuration the engine does not yet draw - is not laid
  //  out: drawn as it came where the plugin is at hand, as Meno's engine failing is, else refused - never put down short of it unsaid)
  if (placed.lost) return said(await asItCame(smiles, style, new Error(`the drawing could not be laid out keeping its stereochemistry: ${JSON.stringify(placed.lost)}`)));
  return said(placed.model);
}

/**
 * A SMILES given alone - a compound found by its name whose service gave only that - as the MOL block of Meno's own drawing of it
 * (utils/smilesDrawn `drawnFromSmilesOff`: read by Meno's reader, text after a space ignored, laid out by its engine), for what is worked
 * out of it (chem/foundWorkedOut); none where Meno does not read it or cannot lay it out. No plugin is asked.
 */
export async function smilesBlock(text: string): Promise<string | null> {
  try {
    readSmiles(text, { after: "ignore" });
    return blockOf(await drawnFromSmilesOff(smilesOf(text))).molblock;
  } catch {
    return null;
  }
}

/** A sentence given one mark at its end: a full stop, unless it already ends on one. */
const endedOnce = (s: string): string => (/[.?!]$/.test(s) ? s : `${s}.`);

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
 * is (`drawingOf`), with the stereo it leaves open as Meno reads it
 * (chem/openStereo: no plugin asked), within the time a SMILES's is
 * waited for. Nothing is set up or asked for it.
 */
export async function structureFromMolblock(molblock: string, style?: DrawingStyle): Promise<Model & { stereoOpen?: StereoOpen; asCame?: string; notShown?: NotShown }> {
  const [open, drawn] = await Promise.all([withinTime(openStereo(null, [molblock], undefined, undefined, undefined, STEREO_ASK_MS).then((o) => o.left), STEREO_ASK_MS).catch(() => null), drawingOf(molblock, style)]);
  const stereoOpen = stereoOpenOf(open);
  return stereoOpen ? { ...drawn, stereoOpen } : drawn;
}

/** How long the stereo a SMILES leaves open is waited for, in ms: no longer than a paste should wait for what it says - and worked out no longer either. */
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

/** A structure read from text without what it is told to be - the stereo it leaves open, that it came as it was drawn, what its marks state that it does not show: what goes onto the page. */
export function withoutStereoOpen<T extends { stereoOpen?: StereoOpen; asCame?: string; notShown?: NotShown; unshown?: string[] }>(drawn: T): Omit<T, "stereoOpen" | "asCame" | "notShown" | "unshown"> {
  const { stereoOpen: _open, asCame: _came, notShown: _lost, unshown: _marks, ...rest } = drawn;
  return rest;
}

/**
 * A plugin's drawing of a structure - a MOL block, laid out in 2D, its
 * stereo wedged - as Meno draws it: read as a file is, and laid out by
 * Meno's own engine in `style`, or as the plugin laid it out, should the
 * engine fail. One way for every such drawing: the structures a step makes,
 * a compound found by its name as a MOL block, and a SMILES Meno's engine
 * could not lay out (`asItCame`) - laid out as new, not kept in forms the
 * plugin's coordinates happen to have (`laidOut`'s `asNew`).
 */
export async function drawingOf(molblock: string, style?: DrawingStyle, given?: Given, open?: OpenDoubles): Promise<Model & { asCame?: string; notShown?: NotShown }> {
  const result = await processFileContent("drawing.mol", molblock);
  const drawn = editorModelOf(result.model);
  // (as it came, said why: put down, it is said - asCameSaid; its coordinates the plugin's, nobody's drawing: laid out as new)
  return laidOut(drawn, style, given, open, true).catch((e: unknown) => {
    // (kept for whoever looks: what the sentence said plainly leaves out)
    console.warn("the structure is drawn as the plugin laid it out", e);
    // (and what that drawing does not show of what was given, read by the one reader: said, with the count - and a square-planar centre
    //  nobody gave the arrangement of marked so, as it would be laid out: the plugin's drawing says none)
    const lost = given ? notShownOf(drawn, given) : null;
    // (and its open double bonds - the text's and the field's - drawn so that they state neither: what nobody gave is not shown; and an
    //  odd cumulene's cis or trans it shows by chance marked unsaid, unless the text gives that one: a MOL block cannot say it)
    return { ...arrangementsMarked(runsAsCame(openAsCame(drawn, given, open), given)), asCame: e instanceof Error ? e.message : String(e), ...(lost ? { notShown: lost } : {}) };
  });
}

/**
 * A SMILES read by Meno's own reader (`read`, utils/smilesDrawn `drawnFromSmiles`: its atoms in the SMILES's order, its configuration
 * stated by its drawing's wedges) placed as a SMILES typed is (`drawingOf`): laid out through the one door from what the text gives
 * beside its drawing - its axes and odd cumulenes, its centres with a lone pair, the double bonds it leaves open, its metals' marks -
 * every group drawn out, its sugars as `style` draws them. As it was read, should it not be laid out - a metal whose arrangement it
 * does not give marked so (`arrangementsMarked`). A SMILES typed or pasted (`smilesDrawing`), and a conversation's new structure
 * (conversation/change `planStructure`).
 */
export async function ownSmilesPlaced(smiles: string, read: Model, style?: DrawingStyle): Promise<Model> {
  return (await ownPlaced(smiles, read, style)).model;
}

/**
 * `ownSmilesPlaced`'s drawing, with what of the text's given - a centre with a lone pair, an axis, an odd cumulene - the drawing it keeps
 * leaves unshown where the door refuses it (`notShownOf`), and any centre with a lone pair its drawing states no configuration at,
 * laid out or kept (`lonePairsUnshown`): none where it shows all the text gives.
 */
async function ownPlaced(smiles: string, read: Model, style?: DrawingStyle): Promise<{ model: Model; lost: NotShown | null }> {
  const text = readSmiles(smiles);
  const runs = text.axes?.length || text.cumulated?.length ? { axes: text.axes ?? [], cumulated: text.cumulated ?? [] } : undefined;
  const open = openDoubleBonds(smilesInput(smiles));
  const marks = text.arrangements ?? [];
  const idOf = (i: number) => read.atoms[i]?.id;
  const arranged = new Set(marks.flatMap((m) => (idOf(m.metal) != null ? [idOf(m.metal)!] : [])));
  const byIds = marks.flatMap((m) => (idOf(m.metal) != null && m.pairs.every(([p, q]) => idOf(p) != null && idOf(q) != null) ? [{ metal: idOf(m.metal)!, pairs: m.pairs.map(([p, q]) => [idOf(p)!, idOf(q)!] as [number, number]) }] : []));
  const centres = lonePairCentresOf(text, new Set());
  const given = givenOf(runs, undefined, centres);
  // (each marked metal's donors set round it with the pairs its mark states, for the door to keep: the engine lays donors out its own way)
  const turned = pairsDrawn(read, byIds);
  let lost: NotShown | null = null;
  const laid = await laidOut(turned, style, given, open.straight.length || open.either.length ? open : undefined, true, arranged).catch((e: unknown) => {
    // (kept as Meno's engine first drew it, its marked metals' donors so set where that puts no atom on another - and, as any drawing
    //  kept so, a metal nobody gave the arrangement of marked so)
    console.warn("the structure is drawn as Meno's reader laid it out", e);
    const kept = arrangementsMarked(apart(turned) ? turned : read, arranged);
    lost = given ? shortOf(notShownOf(kept, given)) : null;
    return kept;
  });
  const model = marksKept(laid, byIds);
  // (and, laid out or kept, a centre with a lone pair the text gives that the drawing states no configuration at - the door laying a
  //  drawing out as it read it where the text's given does not fit the drawing it read: alpha-amanitin's ring sulfoxide)
  return { model, lost: lost ?? lonePairsUnshown(model, centres) };
}

/**
 * Of the centres with a lone pair a SMILES gives (`centres`, by its atoms: `lonePairCentresOf`), how many its drawing `model` - its
 * atoms in the text's order - states no configuration at, as Meno reads a drawing (lib/layout/drawn `readStereo`): none where it
 * states each.
 */
function lonePairsUnshown(model: Model, centres: readonly ConfiguredCentre[]): NotShown | null {
  if (!centres.length) return null;
  const drawing = drawingOfModel(model);
  const stated = readStereo(drawing.atoms, drawing.bonds).tetra;
  const missing = centres.filter((c) => {
    const at = drawing.index.get(model.atoms[c.atom]?.id);
    return at == null || !stated.has(at);
  }).length;
  return missing ? { centres: [missing, centres.length], doubles: [0, 0], axes: [0, 0] } : null;
}

/** What a drawing leaves unshown (`notShownOf`), where it leaves anything: none where it shows all. */
function shortOf(lost: NotShown | null): NotShown | null {
  return lost && (lost.centres[0] || lost.doubles[0] || lost.axes[0]) ? lost : null;
}

/** A metal's mark's pairs across, by atom id: which of its donors the mark states are across from each other. */
type MarkById = { metal: number; pairs: readonly (readonly [number, number])[] };

/**
 * `model` - Meno's engine's first drawing of a SMILES - with the donors of each metal whose mark states its pairs (`marks`, by id) set
 * round it two by two across as the mark pairs them, each donor's own branch turned round the metal with it - a metal of four on the X
 * (`onTheX`), one of six on the spokes they were drawn on (`onSpokes`): the engine lays a metal's donors out its own way, and the door
 * keeps the pairs, and the form, a metal given is drawn with (`laidOut`'s `arranged`). Left as it is: a metal of six whose donors are
 * drawn with the mark's pairs already, or not plainly in pairs (lib/chem/arrangement `pairingDrawn`), or a metal two of whose donors
 * are joined away from it - a chelate, a bridge - which no turn of one alone can set across.
 */
function pairsDrawn(model: Model, marks: readonly MarkById[]): Model {
  if (!marks.length) return model;
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const around = new Map<number, number[]>();
  for (const b of model.bonds) {
    around.set(b.a, [...(around.get(b.a) ?? []), b.b]);
    around.set(b.b, [...(around.get(b.b) ?? []), b.a]);
  }
  /** The atoms `from` reaches without passing `metal`: its branch. */
  const branch = (from: number, metal: number) => {
    const seen = new Set([from]);
    for (const at of seen) for (const n of around.get(at) ?? []) if (n !== metal) seen.add(n);
    return seen;
  };
  const key = (pairs: readonly (readonly [number, number])[]) => pairs.map(([p, q]) => (p < q ? `${p},${q}` : `${q},${p}`)).sort().join(" ");
  const moved = new Map<number, { x: number; y: number }>();
  for (const mark of marks) {
    const metal = byId.get(mark.metal);
    const donors = around.get(mark.metal) ?? [];
    if (!metal || donors.length !== mark.pairs.length * 2 || donors.some((d) => moved.has(d))) continue;
    const branches = donors.map((d) => branch(d, mark.metal));
    if (branches.some((br, i) => branches.some((other, j) => j > i && [...br].some((id) => other.has(id))))) continue;
    const angle = donors.map((d) => Math.atan2(byId.get(d)!.y - metal.y, byId.get(d)!.x - metal.x));
    const at = new Map(donors.map((d, i) => [d, i]));
    // (a metal of four on the X - each bond on a diagonal of the page - the form that states it square planar, ST-2.6: the upright
    //  cross states no geometry at a metal not surely square planar, and its mark's pairs would go unread)
    const to = donors.length === 4 ? onTheX(mark.pairs, at, angle) : onSpokes(mark.pairs, at, angle, donors, key);
    if (!to || to.size !== donors.length || [...to.keys()].some((i) => i == null)) continue;
    donors.forEach((_, i) => {
      const turn = to.get(i)! - angle[i];
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      for (const id of branches[i]) {
        const a = byId.get(id)!;
        const [dx, dy] = [a.x - metal.x, a.y - metal.y];
        moved.set(id, { x: metal.x + c * dx - s * dy, y: metal.y + s * dx + c * dy });
      }
    });
  }
  return moved.size ? { ...model, atoms: model.atoms.map((a) => (moved.has(a.id) ? { ...a, ...moved.get(a.id)! } : a)) } : model;
}

/**
 * Where a metal of six's donors (at `angle`, by `at`: each donor's place among them) go for its mark's `pairs` to lie across: on the
 * spokes they were drawn on, two by two across as the mark pairs them - none where they are so already, or not plainly in pairs.
 */
function onSpokes(
  pairs: MarkById["pairs"],
  at: ReadonlyMap<number, number>,
  angle: readonly number[],
  donors: readonly number[],
  key: (pairs: readonly (readonly [number, number])[]) => string,
): Map<number, number> | null {
  const partner = pairingDrawn(angle);
  if (!partner) return null;
  const spokes = partner.flatMap((j, i) => (i < j ? [[i, j] as const] : []));
  if (key(spokes.map(([i, j]) => [donors[i], donors[j]] as const)) === key(pairs)) return null;
  const to = new Map<number, number>();
  pairs.forEach(([p, q], k) => (to.set(at.get(p)!, angle[spokes[k][0]]), to.set(at.get(q)!, angle[spokes[k][1]])));
  return to;
}

/**
 * Where a metal of four's donors (at `angle`, by `at`) go on the X for its mark's two `pairs` to lie across: each pair on a diagonal of
 * the page, whichever way turns them least.
 */
function onTheX(pairs: MarkById["pairs"], at: ReadonlyMap<number, number>, angle: readonly number[]): Map<number, number> | null {
  if (pairs.length !== 2) return null;
  const turn = (from: number, to: number) => Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));
  let best: { cost: number; to: Map<number, number> } | null = null;
  for (const first of [0, 1])
    for (const flip of [0, 1, 2, 3]) {
      const to = new Map<number, number>();
      pairs.forEach(([p, q], k) => {
        const along = (Math.PI / 4) * (2 * ((k + first) % 2) + 1) + ((flip >> k) & 1 ? Math.PI : 0);
        to.set(at.get(p)!, along);
        to.set(at.get(q)!, along + Math.PI);
      });
      const cost = [...to].reduce((sum, [i, t]) => sum + turn(angle[i], t), 0);
      if (!best || cost < best.cost - 1e-9) best = { cost, to };
    }
  return best?.to ?? null;
}

/** Whether no two atoms of `model` lie nearer each other than half a bond: none put on another. */
function apart(model: Model): boolean {
  const near = (NOMINAL_BOND_LENGTH / 2) ** 2;
  return model.atoms.every((a, i) => model.atoms.every((b, j) => j <= i || (a.x - b.x) ** 2 + (a.y - b.y) ** 2 >= near));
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
function marksKept<M extends Model>(model: M, marks: readonly MarkById[]): M {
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

/**
 * All that is said of a structure read from a SMILES as it goes onto the page, in one line: the stereo it leaves open, that it came as
 * it was drawn, and what its marks state that the drawing does not show, a sentence each - none where there is nothing to say.
 */
export function smilesSaid(drawn: Pick<SmilesDrawn, "stereoOpen" | "asCame" | "notShown" | "unshown">): string {
  return [stereoOpenSaid(drawn.stereoOpen), asCameSaid(drawn), ...(drawn.unshown ?? [])].filter(Boolean).join(" ");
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
