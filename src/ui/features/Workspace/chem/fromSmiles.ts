import { chemAtHand, chemWorker } from "../../../../lib/roles/worker";
import { atomSaid } from "../../../../lib/chem/smilesStereo";
import { SmilesNotRead } from "../../../../lib/chem/smilesWhy";
import type { Model } from "../store/types";
import { editorModelOf, processFileContent } from "../utils/io";
import { fragmentsHolding, fragmentsOf, laidOut, notShownOf, openAsCame, partOf, runsAsCame, type OpenDoubles } from "./cleanUp";
import { givenOf, type Given } from "./givenConfiguration";
import type { FaceHand } from "../../../../lib/chem/perception/faceHands";
import type { LayoutInput } from "../../../../lib/layout/perceive";
import type { ConfiguredCentre, IsomerConfiguration } from "../../../../lib/chem/stereoOpen";
import { arrangementsMarked } from "./arrangementsMarked";
import { arrangementSaid } from "../utils/arrangement";
import * as ownMath from "../../../../lib/ownMath";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { openDoubleBonds, readStereo } from "../../../../lib/layout/drawn";
import { readSmiles, SmilesError, type NotShown as MarkNotShown, type ReadOptions, type SmilesRead } from "../../../../lib/chem/smiles";
import { octahedronUnshownSaid } from "../../../../lib/chem/smilesMeaning";
import { drawingOf as drawingOfModel } from "./drawing";
import { givenByMiddles } from "./faceOnDrawn";
import { allylsLeft, identityInputOf, labelsDrawnOut } from "./identityOf";
import { openStereo } from "./openStereo";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { identityText, type IdentityInput } from "../../../../lib/chem/identity";
import { comparedTo, type Polyhedral } from "../../../../lib/chem/perception/polyhedral";
import { shapesOfDrawing } from "./shapesOfDrawing";
import { ownElectrons, setOutOff, smilesUnplaced } from "../utils/smilesDrawn";
import { blockOf } from "./make3d";
import { keepGiven } from "./givenKept";
import { LetGo, NotInTime } from "../../../../lib/work/keptWorker";

/** What follows a space in a SMILES's text: refused, as in a field a person types in, or ignored, as a SMILES pasted, listed or sent with a name after it is (SO-Q4). */
export type AfterSpace = NonNullable<ReadOptions["after"]>;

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

/** What stands where a SMILES was not laid out within the longest a layout may take. */
export const NOT_LAID_OUT_IN_TIME = "It was not laid out in time.";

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
 * with where (`SmilesNotRead`) - and laid out once, through the one door, from what the reader reads (`ownLaidOut`); what its marks
 * state that the drawing does not show, and a carbene it gives as neither a singlet nor a triplet, said in a sentence each (`unshown`).
 * Should Meno's engine not lay it out, the plugin that reads SMILES draws it as it came - only where that plugin is at hand already,
 * nothing set up or asked for it (`asItCame`); with none, it fails, "It could not be laid out."
 */
export async function smilesDrawing(text: string, style?: DrawingStyle, after: AfterSpace = "refuse", signal?: AbortSignal): Promise<Model & { asCame?: string; notShown?: NotShown; unshown?: string[] }> {
  let read: SmilesRead;
  try {
    read = readSmiles(text, { after });
  } catch (e) {
    throw e instanceof SmilesError ? new SmilesNotRead(e) : e;
  }
  const smiles = smilesOf(text);
  // (a carbene nothing in the text says is a singlet or a triplet: said so, never taken as either unsaid)
  const open = [...ownElectrons(read)].flatMap(([i, own]) => (own === "open" ? [carbeneOpenSaid(i, text.slice(read.places.atoms[i].at, read.places.atoms[i].at + read.places.atoms[i].length))] : []));
  /** `m` with what is said of it: nothing of a mark whose arrangement it shows (`shown`, by the text's atoms). */
  const said = <M extends Model>(m: M, shown: ReadonlySet<number> = new Set(), across = true): M & { unshown?: string[] } => {
    // (`across`: the drawing shows which groups are across, which the sentence of an octahedron's hand says it does)
    const of = (n: MarkNotShown) => (across || !n.said.startsWith("the drawing shows") ? n.said : octahedronUnshownSaid(n.atom, text.slice(n.at, n.at + n.length)));
    const unshown = [...read.notShown.flatMap((n) => (shown.has(n.atom) ? [] : [of(n)])), ...open].map((x) => endedOnce(x.charAt(0).toUpperCase() + x.slice(1)));
    return unshown.length ? { ...m, unshown } : m;
  };
  let placed: Awaited<ReturnType<typeof ownLaidOut>>;
  try {
    placed = await ownLaidOut(smiles, style, signal);
  } catch (e) {
    // (nobody waits for it any more; or it took longer than any layout may, and is not begun again on another drawing of it)
    if (e instanceof LetGo) throw e;
    if (e instanceof NotInTime) throw new Error(NOT_LAID_OUT_IN_TIME);
    return said(await asItCame(smiles, style, e));
  }
  // (a drawing that leaves out what the text gives - a centre with a lone pair it states no configuration at - is not laid out: drawn as it came where
  //  the plugin is at hand, as Meno's engine failing is, else refused - never put down short of it unsaid)
  if (placed.lost) return said(await asItCame(smiles, style, new Error(`the drawing could not be laid out keeping its stereochemistry: ${JSON.stringify(placed.lost)}`)));
  return said(placed.model, placed.shown, placed.across);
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

/** What is said of a carbene, the SMILES's atom `i` as `written` there, that may be a singlet or a triplet (utils/smilesDrawn `ownElectrons`). */
const carbeneOpenSaid = (i: number, written: string): string =>
  `${atomSaid(i, written)}, is a carbene, and whether a singlet or a triplet is not given: a calculation takes a singlet unless given its multiplicity`;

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

/** A turn of the page's thread given back: what waits on it - a key pressed, a frame - goes first. */
const turn = () => new Promise<void>((go) => setTimeout(go, 0));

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
 * A SMILES placed as one typed is (`smilesDrawing`), its drawing alone: refused where Meno's layout cannot make it, or it would leave out
 * what the text gives (`ownLaidOut`). A conversation's new structure (conversation/change `planStructure`).
 */
export async function ownSmilesPlaced(smiles: string, style?: DrawingStyle): Promise<Model> {
  const { model, lost } = await ownLaidOut(smiles, style);
  if (lost) throw new Error(`the drawing could not be laid out keeping its stereochemistry: ${JSON.stringify(lost)}`);
  return model;
}

/**
 * A SMILES as Meno's reader reads it (utils/smilesDrawn `smilesUnplaced`: its atoms in the SMILES's order, no H written on a centre it
 * marks, its * an R) laid out once - through the one door, as Clean-up lays a structure out (cleanUp `laidOut`, `unplaced`) - from what
 * the reader reads and nothing else: each centre's configuration, each double bond's, its axes and odd cumulenes, the double bonds it
 * leaves open, an alkene on a metal whose cis or trans it gives bound by its middle, where the drawing shows it (./faceOnDrawn
 * `givenByMiddles`), and each metal it marks the arrangement of, its donors set round it as the mark pairs them (`marksSet`); every group drawn
 * out, its sugars as `style` draws them - where the door cannot keep a marked metal's pairs, laid out once more with none set, as a
 * structure nobody gave the arrangement of. Each metal so marked is then checked against the drawing (`marksKept`), and any centre with a
 * lone pair the text gives that the drawing states no configuration at is said (`lost`: `lonePairsUnshown`). A structure with no bond
 * - a salt's lone ions - is set out by the engine alone, as the door lays out nothing without a bond. Throws where it cannot be laid out.
 */
async function ownLaidOut(smiles: string, style?: DrawingStyle, signal?: AbortSignal): ReturnType<typeof unplacedLaidOut> {
  const { atoms, ...unplaced } = smilesUnplaced(smiles);
  const laid = await unplacedLaidOut(givenByMiddles(unplaced), style, signal);
  // (`shown`, by the SMILES's atoms: a plain H it writes on a marked centre is none of the drawing's)
  return { ...laid, shown: new Set([...laid.shown].map((i) => atoms[i])) };
}

/**
 * A structure Meno has read and nobody has drawn yet - a SMILES's, a molecule in 3D's (make3d `formulaOf`) - laid out as `ownLaidOut` says:
 * `model`, its atoms on one point, and `input`, all that is known of it, atom for atom; and `faces`, which face of its rings bound face-on
 * their metals are on, where the molecule in 3D shows it (a SMILES says it by its marks: chem/facesDrawn). One path, so that a compound has one drawing.
 */
export async function unplacedLaidOut({ model, input, faces }: { model: Model; input: LayoutInput & Pick<IdentityInput, "shaped">; faces?: readonly FaceHand[] }, style?: DrawingStyle, signal?: AbortSignal): Promise<{ model: Model; lost: NotShown | null; shown: ReadonlySet<number>; across: boolean }> {
  if (!model.bonds.length) return { model: await setOutOff(model, input, signal), lost: null, shown: new Set(), across: true };
  // (the page given back between reading the text and the door's own work before the engine: never one stretch)
  await turn();
  const ids = model.atoms.map((a) => a.id);
  const marks = (input.arrangements ?? []).map((x) => ({ metal: ids[x.metal], pairs: x.pairs.map(([p, q]) => [ids[p], ids[q]] as [number, number]) }));
  const arranged = new Set(marks.map((m) => m.metal));
  const centres = input.atoms.flatMap((a, atom) =>
    a.tetra ? [{ atom, neighbours: a.tetra.neighbours.filter((n) => n !== -1), sense: a.tetra.volume } satisfies ConfiguredCentre] : [],
  );
  const doubles = input.bonds.flatMap((b, bond) => (b.stereo ? [{ bond, ends: [b.stereo.refs[0], b.stereo.refs[1]] as [number, number], cis: b.stereo.cis }] : []));
  const shaped = shapesGiven(input);
  const ends = input.bonds.flatMap((b) => (b.allyl ? [{ atoms: [b.a, b.b] as const, side: b.allyl }] : []));
  const given: Given = { axes: input.axes ?? [], cumulated: input.cumulated ?? [], configuration: { centres, doubles }, ...(faces?.length ? { faces } : {}), ...(shaped.length ? { shaped } : {}), ...(ends.length ? { ends } : {}) };
  const open = openDoubleBonds(input);
  const opened = open.straight.length || open.either.length ? open : undefined;
  // (a metal whose marked pairs the engine cannot lay out - a chelate of a metal of four across it, or side by side by a ring too wide
  //  for its corner - is laid out as one nobody gave the arrangement of, as Clean-up lays such a structure out, and then marked so where
  //  the pairs drawn are not the mark's: never another isomer unsaid, nor no drawing at all where Meno can make one)
  // (before that, with some of its groups by name - two triphenylphosphines side by side on a palladium have no room drawn out, and as
  //  PPh3 they do: what the text gives is drawn, rather than said not to be given. cleanUp `laidOut`, `shows`)
  let across = true;
  const over = (e: unknown) => !marks.length || e instanceof LetGo || e instanceof NotInTime;
  const laid = await laidOut(marksSet(model, marks), style, given, opened, true, arranged, true, signal, (m) => !marksKept(m, marks).atoms.some((a) => arranged.has(a.id) && a.unsure?.said.includes(arrangementSaid(a.el)))).catch((e: unknown) => {
    if (over(e)) throw e;
    console.warn("the SMILES's marked metals are laid out as nobody gave their arrangement", e);
    across = false;
    return laidOut(model, style, { ...given, shaped: undefined }, opened, true, new Set(), true, signal);
  });
  const kept = marksKept(laid, marks);
  // (a centre with a lone pair the text gives that the drawing states no configuration at - the door laying a drawing out with what of
  //  the text's given it can keep)
  const lonePairs = centres.filter((c) => c.neighbours.length === 3 && !(input.atoms[c.atom].hs ?? 0)).map((c) => ids[c.atom]);
  return { model: kept, lost: lonePairsUnshown(kept, lonePairs), shown: shapesShown(kept, input.shaped ?? [], ids), across };
}

/**
 * How the donors of each centre of five or six stand in `input`, a SMILES's or a molecule's in 3D, where it tells the structure from the
 * one with that left out: the two hands of [Co(en)3]3+, the axis of Fe(CO)4(PMe3) - and not Fe(CO)5's, nor a trans-[Co(en)2Cl2]+'s, whose
 * plain lines say all there is.
 */
function shapesGiven(input: LayoutInput & Pick<IdentityInput, "shaped">): Polyhedral[] {
  const text = (shaped: readonly Polyhedral[]) => identityText({ ...input, shaped });
  const all = input.shaped ?? [];
  return all.filter((x) => text(all) !== text(all.filter((y) => y !== x)));
}

/** The metals of `shapes`, by their places in the structure (`ids`, each one's atom), whose donors `model`, its drawing, shows to stand as they do. */
function shapesShown(model: Model, shapes: readonly Polyhedral[], ids: readonly number[]): Set<number> {
  if (!shapes.length) return new Set();
  const drawing = drawingOfModel(model);
  const drawn = shapesOfDrawing(model, drawing).map((x) => ({ ...x, metal: model.atoms[x.metal].id, sites: x.sites.map((d) => model.atoms[d].id) }));
  return new Set(shapes.flatMap((x) => (drawn.some((y) => y.metal === ids[x.metal] && comparedTo({ shape: x.shape, sites: x.sites.map((d) => ids[d]) }, y) === "same") ? [x.metal] : [])));
}

/**
 * Of the centres with a lone pair a SMILES gives (`centres`, by atom id), how many its drawing `model` states no configuration at, as
 * Meno reads a drawing (lib/layout/drawn `readStereo`): none where it states each.
 */
function lonePairsUnshown(model: Model, centres: readonly number[]): NotShown | null {
  if (!centres.length) return null;
  const drawing = drawingOfModel(model);
  const stated = readStereo(drawing.atoms, drawing.bonds).tetra;
  const missing = centres.filter((id) => {
    const at = drawing.index.get(id);
    return at == null || !stated.has(at);
  }).length;
  return missing ? { centres: [missing, centres.length], doubles: [0, 0], axes: [0, 0] } : null;
}

/** A metal's mark's pairs across, by atom id: which of its donors the mark states are across from each other. */
type MarkById = { metal: number; pairs: readonly (readonly [number, number])[] };

/**
 * `model` - not drawn yet, its atoms on one point - with each metal whose mark states its pairs (`marks`, by id) and its donors set where
 * the mark puts them, a bond from it: a metal of four on the X, each pair on a diagonal of the page - the form that states it square
 * planar, ST-2.6 (the upright cross states no geometry at a metal not surely square planar, and its mark's pairs would go unread); one of
 * six on six spokes, each pair on one line - for the door to keep, as Clean-up keeps a metal drawn so (engineLayout `layoutJob`'s form
 * of a metal of four, `tridentatesDrawn`, `oppositesKept`). Each such metal apart from the next. A metal of four that shares two donors
 * side by side with one of four set already - the two bridges of [Pt2Cl4(PMe3)2] - is set across them from it, the two X's on one line,
 * so that both marks are kept. Any other donor set already leaves its second metal as it is: its arrangement is then the layout's,
 * checked after (`marksKept`).
 */
function marksSet(model: Model, marks: readonly MarkById[]): Model {
  if (!marks.length) return model;
  const around = new Map<number, number[]>();
  for (const b of model.bonds) {
    around.set(b.a, [...(around.get(b.a) ?? []), b.b]);
    around.set(b.b, [...(around.get(b.b) ?? []), b.a]);
  }
  const at = new Map<number, { x: number; y: number }>();
  const four = new Set<number>();
  marks.forEach((mark, k) => {
    const donors = around.get(mark.metal) ?? [];
    const bridges = donors.filter((d) => at.has(d));
    const other = bridges.length === 2 && donors.length === 4 && !at.has(mark.metal) ? [...four].find((m) => bridges.every((d) => around.get(m)!.includes(d))) : undefined;
    if (other != null) {
      const [o, p, q] = [other, ...bridges].map((i) => at.get(i)!);
      const across = (d: number) => mark.pairs.flatMap(([a, b]) => (a === d ? [b] : b === d ? [a] : []))[0];
      // (two bridges the mark has across from each other close no such ring, nor two the first metal has so)
      if (across(bridges[0]) === bridges[1] || ownMath.hypot(p.x + q.x - 2 * o.x, p.y + q.y - 2 * o.y) < NOMINAL_BOND_LENGTH / 2) return;
      const metal = { x: p.x + q.x - o.x, y: p.y + q.y - o.y };
      at.set(mark.metal, metal);
      for (const [d, set] of [[bridges[0], p], [bridges[1], q]] as const) at.set(across(d), { x: 2 * metal.x - set.x, y: 2 * metal.y - set.y });
      four.add(mark.metal);
      return;
    }
    if (donors.length !== mark.pairs.length * 2 || (donors.length !== 4 && donors.length !== 6) || donors.some((d) => at.has(d)) || at.has(mark.metal)) return;
    const o = { x: 4 * NOMINAL_BOND_LENGTH * k, y: 0 };
    at.set(mark.metal, o);
    if (donors.length === 4) four.add(mark.metal);
    // (a pair on each line: on the X for four, every sixty degrees for six)
    const step = donors.length === 4 ? Math.PI / 2 : Math.PI / 3;
    const first = donors.length === 4 ? Math.PI / 4 : 0;
    mark.pairs.forEach(([p, q], j) => {
      const t = first + j * step;
      at.set(p, { x: o.x + NOMINAL_BOND_LENGTH * ownMath.cos(t), y: o.y + NOMINAL_BOND_LENGTH * ownMath.sin(t) });
      at.set(q, { x: o.x - NOMINAL_BOND_LENGTH * ownMath.cos(t), y: o.y - NOMINAL_BOND_LENGTH * ownMath.sin(t) });
    });
  });
  return at.size ? { ...model, atoms: model.atoms.map((a) => (at.has(a.id) ? { ...a, ...at.get(a.id)! } : a)) } : model;
}

/**
 * `model` with each metal whose SMILES's mark states its pairs (`marks`, by id) checked against the drawing: where the pairs drawn
 * are not the mark's - a chelate laid out as another isomer, or one the plugin drew so - the metal is marked as one nobody gave the
 * arrangement of, wherever its donors could lie more ways than one (`arrangementsMarked`): never an isomer the input did not write.
 * Where they are, the metal is given: a mark a layout put on it as on one nobody gave the arrangement of is taken off.
 */
export function marksKept<M extends Model>(model: M, marks: readonly MarkById[]): M {
  if (!marks.length) return model;
  // (each complex by itself: what one is told by, its identity, takes the longer the more that is like it stands beside it)
  const own = fragmentsOf(model, false).flatMap((ids) => ((mine) => (mine.length ? [{ ids, mine }] : []))(marks.filter((m) => ids.has(m.metal))));
  if (own.length > 1) {
    const now = new Map(own.flatMap(({ ids, mine }) => marksKept(partOf(model, ids), mine).atoms.map((a) => [a.id, a])));
    return { ...model, atoms: model.atoms.map((a) => now.get(a.id) ?? a) };
  }
  // (each metal its SMILES marks read as its drawing has it, no mark a layout put on it as on one nobody gave the arrangement of - a
  //  marked metal identity reads as open: `ownLaidOut`'s second layout's. Its mark put back below where the pairs drawn are not the mark's)
  const metals = new Set(marks.map((m) => m.metal));
  const mine = (a: M["atoms"][number]) => metals.has(a.id) && !!a.unsure?.said.includes(arrangementSaid(a.el));
  const unmarked = (a: M["atoms"][number]) => {
    const said = a.unsure!.said.filter((x) => x !== arrangementSaid(a.el));
    return said.length ? { ...a, unsure: { ...a.unsure!, said } } : (({ unsure: _u, ...rest }) => rest)(a);
  };
  const given: M = model.atoms.some(mine) ? { ...model, atoms: model.atoms.map((a) => (mine(a) ? unmarked(a) : a)) } : model;
  // (a donor written by its name read as the group it stands for, as identity reads it)
  const whole = labelsDrawnOut(given);
  const drawing = drawingOfModel(whole);
  const at = (id: number) => drawing.index.get(id);
  const key = (pairs: readonly (readonly [number, number])[]) => pairs.map(([p, q]) => (p < q ? `${p},${q}` : `${q},${p}`)).sort().join(" ");
  // (the pairs as identity reads them - the earlier picture's too, where it is one structure: chem/identityOf `identityInputOf`)
  const { input } = identityInputOf(whole);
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
  if (!wrong.size) return given;
  // (only the metals found wrong asked: every other atom set aside as given)
  const open = new Map(arrangementsMarked(whole, new Set(whole.atoms.map((a) => a.id).filter((id) => !wrong.has(id)))).atoms.map((a) => [a.id, a.unsure]));
  return { ...given, atoms: given.atoms.map((a) => (wrong.has(a.id) && open.get(a.id) ? { ...a, unsure: open.get(a.id) } : a)) };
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
