/** A SMILES read and laid out by Meno alone, through the one door, as every way of putting one down does (./fromSmiles gives these on) - apart from the plugins and files ./fromSmiles goes to, so that a structure can be drawn where neither is. */
import { atomSaid } from "../../../../lib/chem/smilesStereo";
import { withBlock } from "../../../../lib/chem/smilesBlock";
import { SmilesNotRead } from "../../../../lib/chem/smilesWhy";
import type { Model } from "../store/types";
import { laidOut, type OpenDoubles } from "./cleanUp";
import { fragmentsOf } from "./pieces";
import { partOf } from "./structuresIn";
import type { Given } from "./givenConfiguration";
import type { FaceHand } from "../../../../lib/chem/perception/faceHands";
import type { LayoutInput } from "../../../../lib/layout/perceive";
import type { ConfiguredCentre } from "../../../../lib/chem/stereoOpen";
import { arrangementsMarked } from "./arrangementsMarked";
import { arrangementSaid } from "../utils/arrangement";
import * as ownMath from "../../../../lib/ownMath";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { openDoubleBonds, readStereo } from "../../../../lib/layout/drawn";
import { readSmiles, SmilesError, type NotShown as MarkNotShown, type ReadOptions, type SmilesRead } from "../../../../lib/chem/smiles";
import { octahedronUnshownSaid } from "../../../../lib/chem/smilesMeaning";
import { drawingOf as drawingOfModel } from "./drawing";
import { givenByMiddles } from "./faceOnDrawn";
import { identityInputOf, labelsDrawnOut } from "./identityOf";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { identityText, type IdentityInput } from "../../../../lib/chem/identity";
import { comparedTo, type Polyhedral } from "../../../../lib/chem/perception/polyhedral";
import { shapesOfDrawing } from "./shapesOfDrawing";
import { blockUnshown, ownElectrons, setOutOff, smilesUnplaced } from "../utils/smilesDrawn";
import { LetGo, NotInTime } from "../../../../lib/work/keptWorker";

/** What follows a space in a SMILES's text: refused, as in a field a person types in, or ignored, as a SMILES pasted, listed or sent with a name after it is (SO-Q4). */
export type AfterSpace = NonNullable<ReadOptions["after"]>;

/** What stands where a SMILES was not laid out within the longest a layout may take. */
export const NOT_LAID_OUT_IN_TIME = "It was not laid out in time.";

/** What stands where a SMILES Meno reads could not be laid out. */
export const NOT_LAID_OUT = "It could not be laid out.";

/**
 * The text of a SMILES as it is read: past any spaces at its start, up to the first space after it, and the block between bars after that
 * where it has one (lib/chem/smilesBlock) - all of it, where text after a space is refused (the reader refuses it before this is asked).
 */
export function smilesOf(text: string): string {
  const { smiles, block } = withBlock(text);
  return block ? `${smiles} ${block}` : smiles;
}

/**
 * A SMILES drawn as `structureFromSmiles` draws it, without the stereo it leaves open: read by Meno's reader - refused in its words,
 * with where (`SmilesNotRead`) - and laid out once, through the one door, from what the reader reads (`ownLaidOut`); what its marks
 * state that the drawing does not show, and a carbene it gives as neither a singlet nor a triplet, said in a sentence each (`unshown`).
 * Should Meno's engine not lay it out, it fails, "It could not be laid out." (why, kept for whoever looks).
 */
export async function smilesLaidOut(text: string, style?: DrawingStyle, after: AfterSpace = "refuse", signal?: AbortSignal): Promise<SmilesLaidOut> {
  let read: SmilesRead;
  try {
    read = readSmiles(text, { after, block: true });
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
    const unshown = [...read.notShown.flatMap((n) => (shown.has(n.atom) ? [] : [of(n)])), ...open, ...blockUnshown(read)].map((x) => endedOnce(x.charAt(0).toUpperCase() + x.slice(1)));
    return unshown.length ? { ...m, unshown } : m;
  };
  let placed: Awaited<ReturnType<typeof ownLaidOut>>;
  try {
    placed = await ownLaidOut(smiles, style, signal);
  } catch (e) {
    // (nobody waits for it any more; or it took longer than any layout may, and is not begun again on another drawing of it)
    if (e instanceof LetGo) throw e;
    if (e instanceof NotInTime) throw new Error(NOT_LAID_OUT_IN_TIME);
    throw notLaidOut(e);
  }
  // (a drawing that leaves out what the text gives - a centre with a lone pair it states no configuration at - is not laid out: refused, as
  //  Meno's engine failing is - never put down short of it unsaid)
  if (placed.lost) throw notLaidOut(new Error(`the drawing could not be laid out keeping its stereochemistry: ${JSON.stringify(placed.lost)}`));
  return said(placed.model, placed.shown, placed.across);
}

/** A structure laid out from its SMILES, with what is said of it. */
export type SmilesLaidOut = Model & { asCame?: string; notShown?: NotShown; unshown?: string[] };

/** What a SMILES Meno read but could not lay out fails with: `failed`, why, kept for whoever looks. */
function notLaidOut(failed: unknown): Error {
  console.warn("Meno's engine could not lay the SMILES out", failed);
  return new Error(NOT_LAID_OUT);
}

/** What is said of a carbene, the SMILES's atom `i` as `written` there, that may be a singlet or a triplet (utils/smilesDrawn `ownElectrons`). */
const carbeneOpenSaid = (i: number, written: string): string =>
  `${atomSaid(i, written)}, is a carbene, and whether a singlet or a triplet is not given: a calculation takes a singlet unless given its multiplicity`;

/** A sentence given one mark at its end: a full stop, unless it already ends on one. */
const endedOnce = (s: string): string => (/[.?!]$/.test(s) ? s : `${s}.`);

/** A turn of the page's thread given back: what waits on it - a key pressed, a frame - goes first. */
export const turn = () => new Promise<void>((go) => setTimeout(go, 0));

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
  const centres = input.atoms.flatMap((a, atom) =>
    a.tetra ? [{ atom, neighbours: a.tetra.neighbours.filter((n) => n !== -1), sense: a.tetra.volume } satisfies ConfiguredCentre] : [],
  );
  const doubles = input.bonds.flatMap((b, bond) => (b.stereo ? [{ bond, ends: [b.stereo.refs[0], b.stereo.refs[1]] as [number, number], cis: b.stereo.cis }] : []));
  const shaped = shapesGiven(input);
  const ends = input.bonds.flatMap((b) => (b.allyl ? [{ atoms: [b.a, b.b] as const, side: b.allyl }] : []));
  const given: Given = { axes: input.axes ?? [], cumulated: input.cumulated ?? [], configuration: { centres, doubles }, ...(faces?.length ? { faces } : {}), ...(shaped.length ? { shaped } : {}), ...(ends.length ? { ends } : {}) };
  const open = openDoubleBonds(input);
  const opened = open.straight.length || open.either.length ? open : undefined;
  const { model: kept, across } = await marksLaidOut(model, marks, given, opened, style, signal);
  // (a centre with a lone pair the text gives that the drawing states no configuration at - the door laying a drawing out with what of
  //  the text's given it can keep)
  const lonePairs = centres.filter((c) => c.neighbours.length === 3 && !(input.atoms[c.atom].hs ?? 0)).map((c) => ids[c.atom]);
  return { model: kept, lost: lonePairsUnshown(kept, lonePairs), shown: shapesShown(kept, input.shaped ?? [], ids), across };
}

/**
 * `model` laid out with each metal's donors set round it as `marks` pair them, each metal then checked against the drawing and marked where
 * the pairs drawn are not its own (`marksKept`); `across`, whether the engine could lay them out so.
 */
export async function marksLaidOut(model: Model, marks: readonly MarkById[], given: Given, opened?: OpenDoubles, style?: DrawingStyle, signal?: AbortSignal): Promise<{ model: Model; across: boolean }> {
  // (a metal whose marked pairs the engine cannot lay out - a chelate of a metal of four across it, or side by side by a ring too wide
  //  for its corner - is laid out as one nobody gave the arrangement of, as Clean-up lays such a structure out, and then marked so where
  //  the pairs drawn are not the mark's: never another isomer unsaid, nor no drawing at all where Meno can make one)
  // (before that, with some of its groups by name - two triphenylphosphines side by side on a palladium have no room drawn out, and as
  //  PPh3 they do: what the text gives is drawn, rather than said not to be given. cleanUp `laidOut`, `shows`)
  let across = true;
  const over = (e: unknown) => !marks.length || e instanceof LetGo || e instanceof NotInTime;
  const arranged = new Set(marks.map((m) => m.metal));
  const laid = await laidOut(marksSet(model, marks), style, given, opened, true, arranged, true, signal, (m) => !marksKept(m, marks).atoms.some((a) => arranged.has(a.id) && a.unsure?.said.includes(arrangementSaid(a.el)))).catch((e: unknown) => {
    if (over(e)) throw e;
    console.warn("the SMILES's marked metals are laid out as nobody gave their arrangement", e);
    across = false;
    return laidOut(model, style, { ...given, shaped: undefined }, opened, true, new Set(), true, signal);
  });
  return { model: marksKept(laid, marks), across };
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
export type MarkById = { metal: number; pairs: readonly (readonly [number, number])[] };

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

/** What a drawing kept as it came does not show of what its source gave (`notShownOf`): of its stereocentres, its double bonds' cis or trans and its axes, how many are not shown, of how many. */
export type NotShown = { centres: [number, number]; doubles: [number, number]; axes: [number, number] };
