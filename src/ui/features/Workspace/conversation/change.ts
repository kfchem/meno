/**
 * What a conversation's `put` and `change` do to the page (docs/CONVERSATIONS.md, *Meno's tools*, *To change*), each command a plan
 * and its making (conversation/table): a plan checks what it is given against the page and the scope as they are now, and changes
 * nothing; its making is the page's own call, at once, inside the turn's change set - never a gesture replayed, never a rule of its
 * own. What it puts down goes inside its frame and clear of what is there - a structure from SMILES, by Meno's own reader and layout
 * engine; an arrow; a plus; a text sheet; a workflow's step and wire, under the page's own rules - and what it sets is one atom, bond
 * or step, changed where it is (`set`).
 *
 * Never reachable from here: running, stopping or adopting a step's jobs; letting an undo through; a plugin's set-up or download;
 * Settings; choosing atoms; folders; files. Left to the person, never set by a command: an option its plugin marks as the person's,
 * and - until every plugin marks them - every option of free text or atoms, a number with no bounds, and a switch: cores and memory,
 * a program's keywords, what is kept on disk among them.
 */
import type { Option, OptionValues } from "../../../../lib/options";
import { emptyWorkspaceDocument, textsInRow, type WorkspaceDocument } from "../document";
import { pointOfStyle } from "../restyle";
import { sheetOfText, sheetRoom } from "../utils/textSheets";
import { captionBox } from "../utils/extent";
import type { EditorState, Model, Turn3D } from "../store/types";
import { labelBoxes, labelledPart } from "../utils/freePlace";
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { byOf, kindsOf, optionsFor } from "../workflow/doers";
import { KINDS, type StepKind } from "../workflow/kinds";
import { addStep as stepAdded } from "../workflow/model";
import { partsBounds } from "../workflow/parts";
import { inScope, nameRead, NOT_A_NAME, placingFrameOf, seenId, structureHolding, type Scope } from "./scope";
import { isReactionSmiles } from "../../../../lib/chem/reactionSmiles";
import { character } from "../../../../lib/chem/smilesError";
import { SmilesNotRead } from "../../../../lib/chem/smilesWhy";
import { readSmiles, SmilesError, smilesErrorSaid } from "../../../../lib/chem/smiles";
import { NOT_LAID_OUT, ownSmilesPlaced, smilesByPlugin, smilesDrawing, type SmilesLaidOut } from "../chem/fromSmiles";
import { fragmentsHolding } from "../chem/pieces";
import { reactionDrawing, type ReactionDrawn } from "../chem/reactionDrawn";
import { asCameSaid, withoutStereoOpen } from "../chem/openSaid";
import { centredAt } from "../utils/copyPaste";
import { blockUnshown } from "../utils/smilesDrawn";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { freeOrbitals } from "../../../../lib/chem/relation";
import { pdfRoom, spreadSheets } from "../../../../lib/pdf/layout";
import { ARROW_LENGTH_BONDS, arrowEnds } from "../../../../lib/chem/reactionScheme";
import { arrowReach } from "../../../../lib/chem/arrowBranches";
import { isMarkdown } from "../../../../lib/text/isMarkdown";
import { readRef, refText } from "../../../../lib/chem/reference";
import { labelRefused } from "../../../../lib/chem/abbreviations";
import { hydrogensKept } from "../../../../lib/chem/labelOnBonds";
import { twoWays } from "../../../../lib/chem/labelTurned";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { bondKindOf, bondKindPatchOn, patchChangesNothing, quadrupleNot, type BondKindName } from "../utils/bondKinds";
import { isQuadruple } from "../../../../lib/chem/perception/graph";
import { labelTextOf, readLabel } from "../utils/labelTyping";
import { degrees, narrowEnd } from "../chem/drawing";
import { updateBond as bondUpdated } from "../document";
import { keptAsWords } from "../chem/keptAsWords";
import { marksOf, valenceMessage } from "../chem/marks";
import { chargeSaid, DRAWN_SAID, asSentence } from "./said";
import { NO_SUCH, structureRead } from "./tools";
import { triedNow } from "../../../tried";
import { arrowsAsLaid } from "../utils/arrowWords";
import { editorLayoutOptions } from "../layoutOptions";

/**
 * What a change made or changed in place: lit on the page till it is kept or discarded - a drawing's atoms and bonds; and, where it
 * made or changed any, its arrows between atoms and electron arrows (`relations`), its words (`captions`), its reaction arrows and
 * its molecules in 3D - each drawn at full strength, the light under it saying so.
 */
export type Lit = { atoms: number[]; bonds: number[]; relations?: number[]; captions?: number[]; arrows?: number[]; molecules3d?: number[] };

/**
 * What a change showed otherwise, the view's (docs/WORKSPACE.md, *What is the view's*): the molecules in 3D it turned, and those it
 * showed another frame of, each by id - as each was before it and is after it (none: as first, unturned, its first frame).
 */
export type Shown3D = { turns?: Record<number, { was?: Turn3D; now: Turn3D }>; frames?: Record<number, { was?: number; now: number }> };

/** What a command's making answers: done, with what it made - and what of a drawing it changed in place (`lit`), what it showed otherwise (`shown`) - or why not. */
export type Changed = { ok: true; value: unknown; lit?: Lit; shown?: Shown3D } | { ok: false; why: string };

/** A command's plan: what its making will do, worked out on the page as it is - or why it is refused, in words. It changes nothing. */
export type Planned<P> = { ok: true; plan: P } | { ok: false; why: string };

/** A refusal: the person's words first, a sentence; then, where there is any, what of it is the model's, and the form that works. */
export const no = <P>(said: string, more: string, example: string): Planned<P> => ({ ok: false, why: more ? `${said}. ${more}: ${example}` : `${said}: ${example}` });

/** What is drawn at an atom, its H's and charge left out: O, OMe, R1, 2H; a carbon is C. */
const drawnAt = (a: Atom): string => (a.list ? "atom list" : labelTextOf({ ...a, charge: 0 }) || a.el);

/** An atom as a refusal says it to the person: by what is drawn there - "the O", "the OMe" - never by its name. */
export const atomSaid = (a: Atom): string => `the ${drawnAt(a)}`;

/**
 * A bond as a refusal says it to the person: by its two atoms, a C first and an H last - "the C-O bond" - never by its name; a hydrogen
 * bond as that, and one drawn to several atoms at once by what it goes to, no atom being drawn at that end.
 */
export function bondSaid(model: Pick<Model, "atoms">, b: Bond): string {
  if (b.hydrogen) return "the hydrogen bond";
  if (b.endpoints?.length) return b.attach === "any" ? "the bond to one of several atoms" : "the bond to several atoms together";
  const rank = (a: Atom) => (a.el === "C" ? 0 : a.el === "H" ? 2 : 1);
  const ends = [b.a, b.b].flatMap((id) => model.atoms.find((a) => a.id === id) ?? []).sort((x, y) => rank(x) - rank(y));
  return `the ${ends.map(drawnAt).join("-")} bond`;
}

/** The page's own calls a command's making ends in: those a person's own gestures end in. */
export type PageCalls = Pick<
  EditorState,
  | "pasteModel"
  | "addArrow"
  | "addPlus"
  | "addTexts"
  | "addStep"
  | "connect"
  | "updateStep"
  | "proposeAnswers"
  | "proposeRows"
  | "clearSel"
  | "updateBond"
  | "writeLabel"
  | "stepCharges"
  | "setRadicals"
  | "deleteNamed"
  | "removePush"
  | "moveDrawn"
  | "moveAtoms"
  | "settleMove"
  | "turnDrawn"
  | "turnOver"
  | "orderThings"
  | "addLink"
  | "addPush"
  | "putOrbital"
  | "updateLink"
  | "updatePush"
  | "setArrowForm"
  | "addCaption"
  | "updateCaption"
  | "numberCompounds"
  | "tieFound"
  | "colourTogether"
  | "colourParts"
  | "setLabelWeight"
  | "rewriteStructure"
  | "relayout"
  | "relayoutAhead"
  | "justExpanded"
  | "riseMolecules3d"
  | "placeRead"
  | "removeStep"
  | "removeSet"
  | "putCompounds"
  | "removeWire"
  | "moveStep"
  | "moveSet"
  | "settleFrames"
  | "placeProcedure"
  | "setTurn3d"
  | "keepTurns3d"
  | "setFrame3d"
  | "keepFrames3d"
  | "measure3d"
  | "setForming3d"
  | "setMeasure3d"
  | "joinGroup"
  | "addSolid"
>;

const MARGIN = 1.5;

/** The points of what lies on the page but its PDFs, which are kept clear of by what they cover (`pdfsCover`). */
export function taken(d: WorkspaceDocument): { x: number; y: number }[] {
  return [
    ...d.model.atoms,
    ...d.arrows,
    ...d.pluses,
    ...(d.captions ?? []),
    ...(d.molecules3d ?? []).map((m) => m.at),
    ...(d.steps ?? []),
    ...(d.texts ?? []).flatMap((t) => (t.at ? [t.at] : [])),
    ...(d.pictures ?? []),
    ...freeOrbitals(d.relations ?? []).map((r) => r.at),
  ].filter((p): p is { x: number; y: number } => !!p && Number.isFinite(p.x) && Number.isFinite(p.y));
}

/** What the page's PDFs cover: a stack its sheets, a spread one each page where it lies, an icon its name under it too. */
export const pdfsCover = (d: WorkspaceDocument): Box[] =>
  (d.pdfs ?? []).flatMap((p) => (p.spread && !p.icon ? spreadSheets(p).map((s) => ({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, y0: s.y - s.h / 2, y1: s.y + s.h / 2 })) : [pdfRoom(p)]));

/** Whether a box lies on one of these, or nearer to one than `gap`: just the gap away is clear, whatever the last digit of its sum. */
const near = (b: Box, others: readonly Box[], gap: number): boolean => others.some((p) => b.x0 < p.x1 + gap - 1e-9 && b.x1 > p.x0 - gap + 1e-9 && b.y0 < p.y1 + gap - 1e-9 && b.y1 > p.y0 - gap + 1e-9);

/** What the letters on the page cover: a drawing's labels as far as they reach, as what is put down anywhere is kept clear of them (utils/labelBoxes), and words over all their lines. */
const lettersCover = (d: WorkspaceDocument): Box[] => {
  const style = styleOf(d.style);
  return [...labelBoxes(labelledPart(d.model), style), ...(d.captions ?? []).map((c) => captionBox(c, editorLayoutOptions(style)))];
};

/** Whether a box lies on a PDF. */
export const onPdf = (d: WorkspaceDocument, b: Box): boolean => near(b, pdfsCover(d), 0);

/**
 * Where something `w` by `h` is put down: the first place inside `frame`,
 * row by row from its lower left, with nothing on the page in it or near it - no letters of a label or of words either;
 * where there is none, its middle, not clear: the caller then puts nothing down (`NO_ROOM`).
 */
export function clearSpot(d: WorkspaceDocument, frame: { x0: number; y0: number; x1: number; y1: number }, w: number, h: number): { at: { x: number; y: number }; clear: boolean } {
  const points = taken(d);
  const pdfs = pdfsCover(d);
  const covered = [...pdfs, ...lettersCover(d)];
  // (its own size apart, and just before and just past each PDF; where none of those is clear, a gap apart: room between them is room too)
  for (const step of [(size: number) => Math.max(size + MARGIN, 1), () => MARGIN]) {
    const places = (from: number, to: number, size: number, sides: [number, number][]) => {
      const first = from + MARGIN + size / 2;
      const out = new Set(sides.flatMap(([a, b]) => [a - MARGIN - size / 2, b + MARGIN + size / 2]).filter((p) => p > first && p + size / 2 <= to - MARGIN));
      for (let p = first; p + size / 2 <= to - MARGIN; p += step(size)) out.add(p);
      return [...out].sort((a, b) => a - b);
    };
    const xs = places(frame.x0, frame.x1, w, pdfs.map((p) => [p.x0, p.x1]));
    for (const y of places(frame.y0, frame.y1, h, pdfs.map((p) => [p.y0, p.y1]))) {
      for (const x of xs) {
        const free = points.every((p) => Math.abs(p.x - x) > w / 2 + MARGIN || Math.abs(p.y - y) > h / 2 + MARGIN);
        if (free && !near({ x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 }, covered, MARGIN)) return { at: { x, y }, clear: true };
      }
    }
  }
  return { at: { x: (frame.x0 + frame.x1) / 2, y: (frame.y0 + frame.y1) / 2 }, clear: false };
}

/** How far apart a scheme's pieces are put - a structure, an arrow, a "+" - ink to ink, in bonds. */
export const SCHEME_GAP_BONDS = 1;

type Box = { x0: number; y0: number; x1: number; y1: number };

/**
 * Where a piece `w` by `h` goes in `frame`: after the scheme's last piece
 * (`after`), where it lies wholly inside the frame and on no PDF; else the first clear
 * room in it (`clearSpot`); else its middle, said to be over what lies
 * there, not clear - and then nothing is put down (`NO_ROOM`). Never over
 * what lies there, nor outside the frame: the frame is the person's, and
 * what a conversation sees - nothing it puts down moves it, nor reaches past it.
 */
export function placeIn(d: WorkspaceDocument, frame: Box, after: { x: number; y: number } | null, w: number, h: number): { at: { x: number; y: number }; clear: boolean } {
  const there = after && { x0: after.x - w / 2, x1: after.x + w / 2, y0: after.y - h / 2, y1: after.y + h / 2 };
  if (after && there && there.x0 >= frame.x0 && there.x1 <= frame.x1 && there.y0 >= frame.y0 && there.y1 <= frame.y1 && !onPdf(d, there)) return { at: after, clear: true };
  return clearSpot(d, frame, w, h);
}

/** Why a change is not made where the frame has no room for it: nothing is put over what lies there, nor past the frame. */
export const NO_ROOM = "The frame has no room left for it: nothing is put over what lies there, nor outside the frame. Ask the person to make the frame larger, or to clear room in it.";

/** A structure's box as it is drawn in `style`: its atoms' points, and as far as its labels' letters reach (utils/freePlace `labelBoxes`) - OH's H too. */
export function inkBox(model: Model, style: DrawingStyle): Box {
  const boxes = [...model.atoms.map((a) => ({ x0: a.x, x1: a.x, y0: a.y, y1: a.y })), ...labelBoxes(labelledPart(model), style)];
  return { x0: Math.min(...boxes.map((b) => b.x0)), x1: Math.max(...boxes.map((b) => b.x1)), y0: Math.min(...boxes.map((b) => b.y0)), y1: Math.max(...boxes.map((b) => b.y1)) };
}

/** The scheme's line in scope, as it reads left to right: each structure, arrow and "+" by its box, and its middle's height. */
function schemeIn(d: WorkspaceDocument, scope: Scope): { box: Box; kind: "structure" | "arrow" | "plus"; head?: { x: number; y: number } }[] {
  const s = inScope(d, scope);
  const out: { box: Box; kind: "structure" | "arrow" | "plus"; head?: { x: number; y: number } }[] = [];
  for (const id of s.structure) {
    const ids = new Set(s.structureAtoms.get(id)!);
    const part: Model = { atoms: d.model.atoms.filter((a) => ids.has(a.id)), bonds: d.model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) };
    out.push({ kind: "structure", box: inkBox(part, styleOf(d.style)) });
  }
  for (const id of s.arrow) {
    // (an arrow is kept by its middle: its tail and its head either side - lib/chem/reactionScheme `arrowEnds`)
    const a = arrowsAsLaid(d, editorLayoutOptions(styleOf(d.style))).find((x) => x.id === id)!;
    const { to: head } = arrowEnds(a);
    const reach = arrowReach(a);
    out.push({ kind: "arrow", head, box: { x0: Math.min(...reach.map((p) => p.x)), x1: Math.max(...reach.map((p) => p.x)), y0: Math.min(...reach.map((p) => p.y)), y1: Math.max(...reach.map((p) => p.y)) } });
  }
  const r = NOMINAL_BOND_LENGTH * 0.3;
  for (const id of s.plus) {
    const p = d.pluses.find((x) => x.id === id)!;
    out.push({ kind: "plus", box: { x0: p.x - r, x1: p.x + r, y0: p.y - r, y1: p.y + r } });
  }
  return out;
}

/**
 * Where the next piece of a scheme goes, `w` wide: after the last piece of
 * the scheme in scope - the one whose right end is furthest right - on its
 * line, a gap apart, as a scheme is laid out left to right. Where an arrow
 * ends it with nothing after its head, after the head. None, where there is
 * no scheme in scope: the caller looks for room.
 */
export function nextInScheme(d: WorkspaceDocument, scope: Scope, w: number): { x: number; y: number } | null {
  const pieces = schemeIn(d, scope);
  if (!pieces.length) return null;
  const last = pieces.reduce((a, b) => (b.box.x1 > a.box.x1 ? b : a));
  const gap = SCHEME_GAP_BONDS * NOMINAL_BOND_LENGTH;
  const y = last.head ? last.head.y : (last.box.y0 + last.box.y1) / 2;
  return { x: last.box.x1 + gap + w / 2, y };
}

/** The frame a change is put down in: the conversation's, or - one of the whole page - round what is on it. */
export function frameOf(d: WorkspaceDocument, scope: Scope): { x0: number; y0: number; x1: number; y1: number } {
  if ("frame" in scope) return placingFrameOf(scope.frame);
  const points = [...taken(d), ...pdfsCover(d).flatMap((p) => [{ x: p.x0, y: p.y0 }, { x: p.x1, y: p.y1 }])];
  if (!points.length) return { x0: -20, y0: -20, x1: 20, y1: 20 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  // (one of the whole page: above all of it, where nothing is)
  const y0 = Math.max(...ys) + 4;
  return { x0: Math.min(...xs), y0, x1: Math.max(Math.max(...xs), Math.min(...xs) + 40), y1: y0 + 40 };
}

/**
 * Whether a tool may set an option: a choice or a number - never free text,
 * atoms or lines, nor one its plugin leaves to the person. A plugin's own,
 * until plugins mark theirs, only a choice or a number bounded both ways:
 * Meno's own options it knows, a plugin's it does not (`ofMeno`).
 */
export function settable(o: Option, ofMeno = false): boolean {
  if (o.person) return false;
  if (o.type === "choice") return true;
  if (o.type === "number") return ofMeno || (o.min != null && o.max != null);
  return false;
}

/** Options asked for, checked as a step's card checks them: each one the step takes, a tool may set, and of a value it takes - else why not, in words. */
export function optionsChecked(options: readonly Option[], asked: Record<string, unknown>, ofMeno = false): { values: OptionValues } | { why: string } {
  const values: OptionValues = {};
  for (const [id, v] of Object.entries(asked)) {
    const o = options.find((x) => x.id === id);
    if (!o) return { why: `The step takes no option "${id.slice(0, 40)}"` };
    if (!settable(o, ofMeno)) return { why: `"${o.label}" is left to you to set` };
    if (o.type === "choice") {
      if (typeof v !== "string" || !o.choices.some((c) => c.value === v)) return { why: `"${o.label}" is one of ${o.choices.map((c) => c.value).join(", ")}` };
      values[id] = v;
    } else if (o.type === "number") {
      if (typeof v !== "number" || !Number.isFinite(v) || (o.min != null && v < o.min) || (o.max != null && v > o.max))
        return { why: o.max != null ? `"${o.label}" is a number from ${o.min ?? "any"} to ${o.max}` : `"${o.label}" is a number from ${o.min}` };
      values[id] = v;
    }
  }
  return { values };
}

/** Why nothing is changed where the page is not as it was planned on: its making is refused, and the command is asked again. */
export const CHANGED_SINCE = "The page changed while this was planned: nothing was changed. Read it again, then ask again";

const str = (args: Record<string, unknown>, k: string) => (typeof args[k] === "string" ? (args[k] as string) : null);

// ---- put: a thing that is not there, put down inside the frame ----

/**
 * A structure drawn from a SMILES (`put`, "structure"), by the plugin chosen for it where there is one, its refusal in its words
 * (chem/fromSmiles `smilesByPlugin`), else read by Meno's own reader and placed as a SMILES typed is - laid out once, through
 * the one door, every group drawn out, its sugars as the page's style draws them (chem/fromSmiles `ownSmilesPlaced`); refused, "It could
 * not be laid out", where Meno's layout cannot make it: where it goes, after the scheme's last piece, on its line - a product after its
 * arrow - where that lies inside the frame; else where there is room; else refused. It waits on the layout, made off the drawing's thread:
 * where the page changed meanwhile, the turn refuses it, as any plan.
 */
export async function planStructure(page: WorkspaceDocument, scope: Scope, smiles: string): Promise<Planned<Model>> {
  if (isReactionSmiles(smiles)) return planReaction(page, scope, smiles);
  let notShown: string[];
  let drawn: Model;
  let by: SmilesLaidOut | null;
  try {
    by = await smilesByPlugin(smiles, styleOf(page.style));
  } catch (e) {
    return { ok: false, why: (e instanceof Error ? e.message : String(e)).replace(/\.$/, "") };
  }
  if (by) {
    if (!by.atoms.length) return { ok: false, why: "That SMILES holds no atom" };
    const came = asCameSaid(by);
    // (what stands in the block after the SMILES is no part of what a plugin is given: what of it is not drawn is said)
    notShown = [...(came ? [came.replace(/^D/, "d")] : []), ...(by.unshown ?? [])].map((x) => x.replace(/\.$/, ""));
    drawn = withoutStereoOpen(by);
  } else {
    try {
      // (a SMILES Meno does not read, said as the person is told, with the place: "... joins no atom. (character 2)")
      //  (and with its block between bars, which says of a centre that both hands are there, or one or the other: drawn so, as one pasted is)
      const read = readSmiles(smiles, { block: true });
      if (!read.atoms.length) return { ok: false, why: "That SMILES holds no atom" };
      notShown = [...read.notShown.map((n) => n.said), ...blockUnshown(read).map((x) => x.replace(/\.$/, ""))];
    } catch (e) {
      return { ok: false, why: e instanceof SmilesError ? smilesErrorSaid(e) : `Meno does not read ${JSON.stringify(smiles.slice(0, 80))} as a SMILES` };
    }
    try {
      drawn = await ownSmilesPlaced(smiles, styleOf(page.style));
    } catch (e) {
      console.warn("Meno's engine could not lay the SMILES out", e);
      return { ok: false, why: NOT_LAID_OUT.replace(/\.$/, "") };
    }
  }
  // (its box as drawn, labels and all - and where its middle lies in it, as a paste centres it on its atoms)
  const box = inkBox(drawn, styleOf(page.style));
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const xs = drawn.atoms.map((a) => a.x);
  const ys = drawn.atoms.map((a) => a.y);
  const off = { x: (Math.min(...xs) + Math.max(...xs)) / 2 - (box.x0 + box.x1) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 - (box.y0 + box.y1) / 2 };
  const spot = placeIn(page, frameOf(page, scope), nextInScheme(page, scope, w), w, h);
  if (!spot.clear) return { ok: false, why: NO_ROOM };
  const plan = centredAt(drawn, { x: spot.at.x + off.x, y: spot.at.y + off.y });
  if (notShown.length) NOT_SHOWN.set(plan, notShown);
  return { ok: true, plan };
}

/** A reaction SMILES (`put`, "structure") as the scheme it is when pasted (chem/reactionDrawn): on a line of its own where the frame has one clear, or in the first clear room. */
async function planReaction(page: WorkspaceDocument, scope: Scope, smiles: string): Promise<Planned<Model>> {
  const style = styleOf(page.style);
  let drawn: ReactionDrawn;
  try {
    drawn = (await reactionDrawing(smiles, smilesDrawing, { style, block: false }))!;
  } catch (e) {
    const at = e instanceof SmilesNotRead ? ` (${character(e.at)})` : "";
    return { ok: false, why: (e instanceof Error ? e.message : String(e)).replace(/\.$/, "") + at };
  }
  const { compounds, unshown, ...scheme } = drawn;
  const ink = inkBox(drawn, style);
  const ends = scheme.arrows!.flatMap((a) => Object.values(arrowEnds(a)));
  const box = { x0: Math.min(ink.x0, ...ends.map((p) => p.x)), x1: Math.max(ink.x1, ...ends.map((p) => p.x)), y0: Math.min(ink.y0, ...ends.map((p) => p.y)), y1: Math.max(ink.y1, ...ends.map((p) => p.y)) };
  const [w, h] = [box.x1 - box.x0, box.y1 - box.y0];
  // (a line clear across the whole frame, so that neither it nor the scheme there is reads as a step of the other)
  const frame = frameOf(page, scope);
  const row = clearSpot(page, frame, frame.x1 - frame.x0 - 2 * MARGIN - 1e-6, h);
  const spot = row.clear && w <= frame.x1 - frame.x0 - 2 * MARGIN ? { at: { x: frame.x0 + MARGIN + w / 2, y: row.at.y }, clear: true } : clearSpot(page, frame, w, h);
  if (!spot.clear) return { ok: false, why: NO_ROOM };
  const [dx, dy] = [spot.at.x - (box.x0 + box.x1) / 2, spot.at.y - (box.y0 + box.y1) / 2];
  const moved = <T extends { x: number; y: number }>(t: T): T => ({ ...t, x: t.x + dx, y: t.y + dy });
  const plan = { ...scheme, atoms: scheme.atoms.map(moved), arrows: scheme.arrows!.map(moved), ...(scheme.pluses ? { pluses: scheme.pluses.map(moved) } : {}) };
  if (unshown?.length) NOT_SHOWN.set(plan, unshown.map((x) => x.replace(/\.$/, "")));
  SIDES.set(plan, compounds);
  return { ok: true, plan };
}

/** A reaction put down (`planReaction`): each side's compounds by their atoms' ids in its plan. */
const SIDES = new WeakMap<Model, ReactionDrawn["compounds"]>();

/** What a structure's SMILES marks that its drawing does not show (lib/chem/smiles `notShown`: a trigonal bipyramid's arrangement, an octahedron's hand), by its plan. */
const NOT_SHOWN = new WeakMap<Model, string[]>();

/**
 * The structure put down as a paste puts one down - not chosen: what the person has selected is theirs. Gives its name and its atoms'
 * names, in the order the SMILES writes them; and, where its SMILES marks an arrangement the drawing does not show, what that is.
 */
export function makeStructure(d: () => WorkspaceDocument, calls: PageCalls, placed: Model): Changed {
  const first = d().nextId;
  calls.pasteModel(placed);
  calls.clearSel();
  if (d().nextId === first) return { ok: false, why: "It could not be put down" };
  // (its atoms by the names they have now: the drawing's ids are the SMILES's order, a paste numbering them on from the page's next as it holds them)
  const ids = new Map(placed.atoms.map((a, k) => [a.id, first + k]));
  const atoms = [...ids.keys()].sort((a, b) => a - b).map((id) => refText({ atom: ids.get(id)! }));
  // (lit, as what a conversation changed is: what it put, atoms and bonds)
  const put = new Set(ids.values());
  const lit = { atoms: [...put], bonds: d().model.bonds.filter((b) => put.has(b.a) && put.has(b.b)).map((b) => b.id) };
  const notShown = NOT_SHOWN.get(placed);
  const sides = SIDES.get(placed);
  if (sides) {
    // (a reaction: its structures by their names, side by side - a salt's ions each its own -, and its arrow)
    const { arrows, model } = d();
    const named = (compounds: readonly number[][]) => compounds.flatMap((c) => fragmentsHolding(model, c.map((id) => ids.get(id)!)).map((f) => seenId("structure", Math.min(...f))));
    const reaction = { arrow: seenId("arrow", arrows[arrows.length - 1].id), reactants: named(sides.reactants), agents: named(sides.agents), products: named(sides.products) };
    return { ok: true, value: { id: seenId("structure", first), atoms, reaction, ...(notShown ? { notShown } : {}) }, lit };
  }
  return { ok: true, value: { id: seenId("structure", first), atoms, ...(notShown ? { notShown } : {}) }, lit };
}

/** A reaction arrow (`put`, "arrow"), as long as an arrow is drawn, lying across: after the last reactant, on its line, the scheme's own spacing. */
export function planArrow(page: WorkspaceDocument, scope: Scope): Planned<{ x: number; y: number; length: number }> {
  const length = NOMINAL_BOND_LENGTH * ARROW_LENGTH_BONDS;
  const spot = placeIn(page, frameOf(page, scope), nextInScheme(page, scope, length), length, 1);
  return spot.clear ? { ok: true, plan: { ...spot.at, length } } : { ok: false, why: NO_ROOM };
}

/** A "+" (`put`, "plus"), after the scheme's last piece likewise. */
export function planPlus(page: WorkspaceDocument, scope: Scope): Planned<{ x: number; y: number }> {
  const r = NOMINAL_BOND_LENGTH * 0.3;
  const spot = placeIn(page, frameOf(page, scope), nextInScheme(page, scope, 2 * r), 2 * r, 2 * r);
  return spot.clear ? { ok: true, plan: spot.at } : { ok: false, why: NO_ROOM };
}

/** A text sheet (`put`, "text"), where there is room: Markdown where it is named as a Markdown file is. */
export function planText(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<{ name: string; text: string; at: { x: number; y: number } }> {
  const name = str(args, "name") || "Notes";
  const text = str(args, "text") ?? "";
  // (room for it as it is laid, an icon with its name under it - document `textsInRow`: so that it goes where it is put, and is not moved on)
  const [laid] = textsInRow([{ name, text, ...(isMarkdown(name) ? { markdown: true as const } : {}) }], { x: 0, y: 0 }, {}, pointOfStyle(page.style));
  const room = sheetRoom(laid)!;
  // (and its sheet, opened to its size about the same middle, inside the frame: conversation/reach `leftRoom`)
  const sheet = sheetOfText(laid);
  const past = "frame" in scope ? { x: Math.max(0, (sheet.w - (room.x1 - room.x0)) / 2 - MARGIN), up: Math.max(0, laid.at.y - room.y1 - MARGIN), down: Math.max(0, room.y0 - (laid.at.y - sheet.h) - MARGIN) } : { x: 0, up: 0, down: 0 };
  const frame = frameOf(page, scope);
  const spot = clearSpot(page, { x0: frame.x0 + past.x, x1: frame.x1 - past.x, y0: frame.y0 + past.down, y1: frame.y1 - past.up }, room.x1 - room.x0, room.y1 - room.y0);
  if (!spot.clear) return { ok: false, why: NO_ROOM };
  return { ok: true, plan: { name, text, at: { x: spot.at.x - (room.x0 + room.x1) / 2, y: spot.at.y - (room.y0 + room.y1) / 2 } } };
}

export function makeText(d: () => WorkspaceDocument, calls: PageCalls, p: { name: string; text: string; at: { x: number; y: number } }): Changed {
  const before = d().nextTextId ?? 1;
  calls.addTexts([{ name: p.name, text: p.text, ...(isMarkdown(p.name) ? { markdown: true as const } : {}) }], p.at);
  return d().nextTextId === before ? { ok: false, why: "It could not be put down" } : { ok: true, value: { id: seenId("text", before) } };
}

/** A workflow step (`put`, "step"), of a kind its doer does, with Settings' defaults, where there is room. */
export function planStep(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<{ kind: StepKind; by: string; at: { x: number; y: number } }> {
  const kind = str(args, "kind");
  const by = str(args, "by")!;
  const info = KINDS.find((k) => k.kind === kind || k.name === kind);
  if (!info) return { ok: false, why: `There is no kind of step ${JSON.stringify(String(kind).slice(0, 60))}: give a kind as its card names it, as "Energy window"` };
  if (!kindsOf(by).includes(info.kind as StepKind)) return { ok: false, why: `${by.slice(0, 60)} does not do ${info.name}` };
  // (room for all it puts down - its card, and its exits' sets beside it, as the page puts a step down where nothing is - and its card's
  //  top left there, so that all of it lies in that room: nothing it makes reaches past the frame, conversation/reach `leftRoom`)
  const made = stepAdded(emptyWorkspaceDocument(), info.kind as StepKind, 0, 0, undefined, by);
  const reach = partsBounds({ sets: made.sets ?? [], steps: made.steps ?? [], wires: [] })!;
  const w = reach.x1 - reach.x0;
  const h = reach.y1 - reach.y0;
  const spot = clearSpot(page, frameOf(page, scope), w, h);
  if (!spot.clear) return { ok: false, why: NO_ROOM };
  return { ok: true, plan: { kind: info.kind as StepKind, by, at: { x: spot.at.x - w / 2 - reach.x0, y: spot.at.y + h / 2 - reach.y1 } } };
}

const WIRE_EXAMPLE = '{"what": "wire", "from": "set:3", "to": "step:7"}';

/** A wire from a set to a step (`put`, "wire"), both in scope: wired as the page wires one, or refused as it refuses. */
export function planWire(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<{ set: number; step: number; port?: string }> {
  const from = nameRead(args.from, WIRE_EXAMPLE);
  const to = nameRead(args.to, WIRE_EXAMPLE);
  // (a name that names nothing: why, in the reference's own words)
  for (const n of [from, to]) if (n && "why" in n) return { ok: false, why: n.why };
  const s = inScope(page, scope);
  if (!from || "why" in from || from.kind !== "set" || !s.set.includes(from.id) || !to || "why" in to || to.kind !== "step" || !s.step.includes(to.id)) return { ok: false, why: NO_SUCH };
  return { ok: true, plan: { set: from.id, step: to.id, ...(str(args, "port") ? { port: str(args, "port")! } : {}) } };
}

// ---- change set: one atom, bond or step, changed where it is ----

/** What `set` sets, each on one kind of thing: a bond is drawn anew or given another order; an atom its label, charge or unpaired electron; a step its options. */
export const SET_WHAT = { drawn: "bond", order: "bond", label: "atom", charge: "atom", radical: "atom", options: "step" } as const;
type SetWhat = keyof typeof SET_WHAT;

/** A call that works for each: what a refusal about it ends with. */
export const SET_EXAMPLE: Readonly<Record<SetWhat, string>> = {
  drawn: '{"command": "set", "id": "bond:7", "drawn": "wedge", "narrow": "atom:2"}',
  order: '{"command": "set", "id": "bond:7", "order": "double"}',
  label: '{"command": "set", "id": "atom:3", "label": "OH"}',
  charge: '{"command": "set", "id": "atom:3", "charge": -1}',
  radical: '{"command": "set", "id": "atom:3", "radical": true}',
  options: '{"command": "set", "id": "step:7", "options": {...}}',
};

/** How a single bond may be drawn, in the words `read` gives (conversation/tools `drawnAs`; a plain line none): the kind each makes. */
export const DRAWN_KINDS: Readonly<Record<string, BondKindName>> = { plain: "single", wedge: "wedge", "hashed wedge": "hashed-wedge", wavy: "wavy", bold: "bold", hashed: "hashed", dashed: "dashed" };

/** A bond's order by its name: what `set` makes a bond. Meno draws no aromatic bond of its own: a ring is drawn in single and double bonds. */
export const ORDERS: Readonly<Record<string, 1 | 2 | 3>> = { single: 1, double: 2, triple: 3, quadruple: 3 };
const ORDER_NAMES = { 1: "single", 2: "double", 3: "triple" } as const;
type OrderName = (typeof ORDER_NAMES)[1 | 2 | 3] | "quadruple";
/** A bond's order by its name: a quadruple bond is held as one of order 3 (lib/chem/perception/graph `isQuadruple`). */
const orderName = (b: Pick<Bond, "order" | "quadruple">): OrderName => (isQuadruple(b) ? "quadruple" : ORDER_NAMES[b.order]);

/** The charge `set` gives an atom at most, either way: as far as a molfile's charge block reaches (lib/io: CTfile, M  CHG). */
export const CHARGE_MOST = 15;

type Bond = Model["bonds"][number];
type Atom = Model["atoms"][number];

/** What `set` will do, planned. */
export type SetPlan =
  | { what: "drawn"; bond: Bond; drawn: string; patch: Partial<Bond>; wedge: boolean }
  | { what: "order"; bond: Bond; word: OrderName; order: 1 | 2 | 3; patch: Partial<Bond> }
  | { what: "label"; atom: Atom; label: string }
  | { what: "charge"; atom: Atom; charge: number }
  | { what: "radical"; atom: Atom; on: boolean }
  | { what: "options"; step: number; values: OptionValues };

/** An atom that stands for a group - OMe, CO2H, R - has its H's and charge written in its label. */
const isGroup = (a: Atom) => !!a.abbrev || !isElementSymbol(a.el);

/**
 * `set` planned: the one thing named - an atom or bond of a drawing in scope, or a step - and the one thing set of it, checked as the
 * page would take it. Refused, saying why and the form that works: a name not in scope (as every tool answers one), more than one
 * thing set at once, a thing set on what does not have it (an order on an atom), and each refusal of its own below.
 */
export function planSet(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<SetPlan> {
  const asked = readRef(String(args.id));
  const whats = (Object.keys(SET_WHAT) as SetWhat[]).filter((k) => args[k] !== undefined);
  if ("problem" in asked) return no(NOT_A_NAME, asSentence(asked.problem), SET_EXAMPLE[whats[0] ?? "order"]);
  const r = asked.ref;
  const said = Object.keys(SET_WHAT).map((k) => `"${k}"`).join(", ");
  if (whats.length !== 1) return { ok: false, why: `Set one thing at a time, one of ${said}: ${SET_EXAMPLE.order}` };
  const what = whats[0];
  const s = inScope(page, scope);
  const held = (atom: number) => structureHolding(s, atom) !== undefined;
  const kind = "bond" in r ? "bond" : "atom" in r ? "atom" : "thing" in r && r.thing === "step" ? "step" : null;
  if (kind !== SET_WHAT[what]) return no(`"${what}" is set on ${SET_WHAT[what] === "atom" ? "an atom" : `a ${SET_WHAT[what]}`}`, `Name one as ${SET_WHAT[what] === "step" ? "list names" : "read gives"} it`, SET_EXAMPLE[what]);
  if (args.narrow !== undefined && what !== "drawn") return { ok: false, why: 'Only a wedge or a hashed wedge has a narrow end: leave "narrow" out' };
  if ("bond" in r) {
    const bond = page.model.bonds.find((b) => b.id === r.bond);
    if (!bond || !held(bond.a) || !held(bond.b)) return { ok: false, why: NO_SUCH };
    return what === "order" ? planOrder(page, bond, args.order as string) : planDrawn(page, bond, args);
  }
  if ("atom" in r) {
    if (r.h) return no("The H's written in a label are set with their atom", `Set it on ${refText({ atom: r.atom })}`, `{"command": "set", "id": "${refText({ atom: r.atom })}", "${what}": ${what === "label" ? '"..."' : JSON.stringify(args[what])}}`);
    const atom = page.model.atoms.find((a) => a.id === r.atom);
    if (!atom || !held(atom.id)) return { ok: false, why: NO_SUCH };
    const name = refText({ atom: atom.id });
    if (what === "label") {
      const label = (args.label as string).normalize("NFKC").trim();
      if (!label) return no("No label is given", `Give ${name}'s, as the person types one`, `{"command": "set", "id": "${name}", "label": "OH"}`);
      // (a label that is two compounds, each as usual - Ph2PO, (EtO)2PO -: the one meant is asked for)
      const both = twoWays(label);
      if (both) return { ok: false, why: `${label} may be ${both[0]} or ${both[1]}: write the one meant` };
      // (a label that would be kept as words - letters Meno reads as nothing, a formula it refuses: never written by a tool, the atom's chemistry lost)
      const bonded = page.model.bonds.some((b) => b.a === atom.id || b.b === atom.id);
      const written = readLabel(label, isElementSymbol).kind === "text" || hydrogensKept(label, bonded) ? { ...page.model, atoms: page.model.atoms.map((a) => (a.id === atom.id ? { id: a.id, x: a.x, y: a.y, r: a.r, el: label } : a)) } : null;
      const words = written && keptAsWords(written, atom.id);
      if (words === "compound") return { ok: false, why: `${label} is a compound, not a group: ${atomSaid(atom)} has bonds, and a label on it is what is bonded there` };
      if (words && typeof words === "object" && words.takes === 1) return { ok: false, why: `${label} takes one bond, and ${atomSaid(atom)} has none: add the atom it is bonded to first, then set the label` };
      if (words && typeof words === "object") return { ok: false, why: `${label} takes two bonds, and ${atomSaid(atom)} has one: add the atom after it first, then set the label` };
      if (words === "+" || words === "-") {
        const charged = `${label}${words}`;
        // (its charge written last in the label is read as one set at it: lib/chem/labelOnBonds; one that is a compound's name so, PO2-, is not)
        const reads = readLabel(charged, isElementSymbol).kind === "element" || !keptAsWords({ ...written!, atoms: written!.atoms.map((a) => (a.id === atom.id ? { ...a, el: charged } : a)) }, atom.id);
        const how = reads ? `set the label ${charged}` : "a group's label is given no charge here, so add its atoms and set the charge on the one bonded";
        return { ok: false, why: `${label} takes this bond only as ${charged}: ${how}` };
      }
      if (words || (readLabel(label, isElementSymbol).kind === "text" && labelRefused(label)))
        return { ok: false, why: `Meno reads ${JSON.stringify(label)} as neither an element nor a group it knows: a label is written as the person types one, as OH, NH2, OMe or N+` };
      // (a group with more bonds than it has room for - NHBoc or OMe in a chain -, as a bond's order is judged below)
      const over = written && marksOf(written).valence.get(atom.id);
      if (over && (marksOf(page.model).valence.get(atom.id)?.valence ?? -1) < over.valence) return { ok: false, why: `${asSentence(atomSaid(atom))} was not labelled ${label}: it would read "${valenceMessage(label, over)}"` };
      return { ok: true, plan: { what, atom, label } };
    }
    if (isGroup(atom)) return { ok: false, why: `${drawnAt(atom)} is a group: its H's and charge are written in its label. Write the label anew: {"command": "set", "id": "${name}", "label": "..."}` };
    if (what === "charge") {
      const charge = args.charge as number;
      if ((atom.charge ?? 0) === charge) return { ok: false, why: `${asSentence(atomSaid(atom))} has ${charge ? `a charge of ${chargeSaid(charge)} already` : "no charge"}: nothing was changed` };
      return { ok: true, plan: { what, atom, charge } };
    }
    const on = args.radical as boolean;
    if (!!atom.radical === on) return { ok: false, why: `${asSentence(atomSaid(atom))} has ${on ? "an unpaired electron already" : "no unpaired electron"}: nothing was changed` };
    return { ok: true, plan: { what: "radical", atom, on } };
  }
  // (a step's options, checked as its card checks them)
  const step = s.step.includes((r as { id: number }).id) ? page.steps?.find((x) => x.id === (r as { id: number }).id) : undefined;
  if (!step) return { ok: false, why: NO_SUCH };
  const by = byOf(step);
  const checked = optionsChecked(optionsFor(step.kind, by), args.options as Record<string, unknown>, by === "meno");
  return "why" in checked ? { ok: false, why: checked.why } : { ok: true, plan: { what: "options", step: step.id, values: checked.values } };
}

/**
 * A single bond drawn anew (`set` "drawn"), as the bond's menu sets its kind: only a single bond - a wedge, hashes or a wavy line say
 * something of a single bond's end alone - one that lends a metal a pair by a line among them, lending it on (document `updateBond`). A wedge is narrow at the end named; not named, where a wedge of that kind is already narrow,
 * else where one freshly drawn there is.
 */
function planDrawn(page: WorkspaceDocument, bond: Bond, args: Record<string, unknown>): Planned<SetPlan> {
  const name = refText({ bond: bond.id });
  const said = asSentence(bondSaid(page.model, bond));
  const drawn = args.drawn as string;
  if (bond.dative || bond.hydrogen || bond.endpoints?.length) return { ok: false, why: `${said} is not a plain single bond: only a single bond is drawn as ${DRAWN_SAID[drawn]} here` };
  if (bond.order !== 1) return { ok: false, why: `${said} is ${orderName(bond)}: only a single bond is drawn as ${DRAWN_SAID[drawn]} - make it single first, {"command": "set", "id": "${name}", "order": "single"}` };
  const kind = DRAWN_KINDS[drawn];
  const wedge = kind === "wedge" || kind === "hashed-wedge";
  let patch = bondKindPatchOn(kind, bond, page.model.atoms, page.model.bonds);
  if (args.narrow !== undefined) {
    if (!wedge) return { ok: false, why: 'Only a wedge or a hashed wedge has a narrow end: leave "narrow" out' };
    const end = typeof args.narrow === "string" ? readRef(args.narrow) : null;
    const at = end && "ref" in end && "atom" in end.ref && !end.ref.h ? end.ref.atom : null;
    if (at !== bond.a && at !== bond.b) return no('"narrow" is an end of the bond', `Name one, ${refText({ atom: bond.a })} or ${refText({ atom: bond.b })}`, `{"command": "set", "id": "${name}", "drawn": "${drawn}", "narrow": "${refText({ atom: bond.a })}"}`);
    patch = { ...patch, narrow: at };
    // (a wedge of the kind asked, its end not named: narrow where it is now - drawn as it was)
  } else if (wedge && bondKindOf(bond) === kind) patch = { ...patch, narrow: narrowEnd(bond, degrees(page.model.bonds)) };
  if (patchChangesNothing(bond, patch)) return { ok: false, why: `${said} is drawn so already: nothing was changed` };
  return { ok: true, plan: { what: "drawn", bond, drawn, patch, wedge } };
}

/**
 * A bond's order (`set` "order"), as the bond's menu sets it (utils/bondKinds `bondKindPatchOn`: single, double, triple, and between two
 * d-block metals quadruple: `quadrupleNot`) - refused where the page's own edit would move an atom (a projection's group drawn straight
 * on: document `updateBond`), where an atom would have more bonds than Meno reads it taking (chem/marks `marksOf`, the page's ring), and
 * at an atom that stands for a group, whose H's are written in its label. The H's of every other atom follow, as they do for any bond drawn.
 */
function planOrder(page: WorkspaceDocument, bond: Bond, asked: string): Planned<SetPlan> {
  const said = asSentence(bondSaid(page.model, bond));
  const order = ORDERS[asked];
  const word = asked as OrderName;
  if (bond.dative || bond.hydrogen || bond.coordination) return { ok: false, why: `${said} is not a plain bond between two atoms: its order is not changed here` };
  // (a query bond stands for orders it may have: none of them its own, and no plain bond is made of it by an order it is kept with)
  if (orderName(bond) === word) return { ok: false, why: bond.query ? `${said} stands for more than one kind of bond: nothing was changed` : `${said} is ${word} already: nothing was changed` };
  const not = word === "quadruple" ? quadrupleNot(bond, page.model.atoms) : null;
  if (not) return { ok: false, why: `${said} was not made quadruple: Meno draws a quadruple bond ${not}` };
  const byId = new Map(page.model.atoms.map((a) => [a.id, a]));
  // (an atom that stands for a group - OMe, CO2H, R - has its H's written in its label: its bond keeps the order the label is written for)
  for (const end of [bond.a, bond.b]) {
    const a = byId.get(end);
    if (a && isGroup(a)) return { ok: false, why: `${drawnAt(a)} is a group: its H's are written in its label, so a bond to it keeps its order. Write the label anew first: {"command": "set", "id": "${refText({ atom: end })}", "label": "..."}` };
  }
  const patch = bondKindPatchOn(word, bond, page.model.atoms, page.model.bonds);
  const next = bondUpdated(page, bond.id, patch);
  // (the page's edit draws a projection's group straight on, made linear: its atoms would move - not in place)
  if (next.model.atoms !== page.model.atoms) {
    const moved = next.model.atoms.filter((a) => {
      const was = byId.get(a.id);
      return !!was && (was.x !== a.x || was.y !== a.y);
    });
    const named = moved.map((a) => refText({ atom: a.id })).join(", ");
    return no(`${said} made ${word} would draw the group at its end straight, moving ${moved.length === 1 ? "an atom" : `${moved.length} atoms`}: nothing was changed`, `It would move ${named}, where read gives them`, `{"id": "${refText({ structure: bond.a })}"}`);
  }
  // (more bonds than an atom takes, as the page's ring reads it: an atom over before is judged only where it would be more so)
  const over = marksOf(next.model).valence;
  if (over.size) {
    const was = marksOf(page.model).valence;
    for (const end of [bond.a, bond.b]) {
      const p = over.get(end);
      if (!p || (was.get(end)?.valence ?? -1) >= p.valence) continue;
      const at = byId.get(end)!;
      const other = byId.get(end === bond.a ? bond.b : bond.a);
      const who = other && drawnAt(other) === drawnAt(at) ? `one of its two ${drawnAt(at)}'s` : atomSaid(at);
      return no(`${said} was not made ${word}: ${who} would read "${valenceMessage(at.el, p)}"`, `That is ${refText({ atom: end })}, whose bonds read gives`, `{"id": "${refText({ structure: end })}"}`);
    }
  }
  return { ok: true, plan: { what: "order", bond, word, order, patch } };
}

/** The structure in scope holding `atom`, as `read` gives it - none where it lies in none now. */
export function readHolding(d: WorkspaceDocument, scope: Scope, atom: number) {
  // (a change only tried reads nothing: its answer is let go of with the copy it was made on - ../../../tried)
  if (triedNow()) return null;
  const s = inScope(d, scope);
  const id = structureHolding(s, atom);
  return id == null ? null : structureRead(d, id, s.structureAtoms.get(id)!, s);
}

/** What of a structure's read - or of several read together - `readsOtherwise` compares. */
export type ReadNow = {
  atoms?: readonly { ref: string; label?: string; rs?: string }[];
  bonds?: readonly { ref: string; ez?: string }[];
  relations?: readonly unknown[];
} | null;

/** Each entry of `now` that differs from `was`, by name, as it reads now - "none" where it reads none now, `none` given. */
function differing(was: ReadonlyMap<string, string>, now: ReadonlyMap<string, string>, none: string, skip?: (ref: string, v: string) => boolean): Record<string, string> | null {
  const out: [string, string][] = [];
  for (const ref of new Set([...was.keys(), ...now.keys()])) {
    const v = now.get(ref) ?? none;
    if (v !== (was.get(ref) ?? none) && !skip?.(ref, v)) out.push([ref, v]);
  }
  return out.length ? Object.fromEntries(out) : null;
}

/**
 * What Meno reads otherwise, of the structure changed, after than before (docs/CONVERSATIONS.md, *What a change's answer says*): each
 * label that reads otherwise (OH made O at a C=O, N made NH+), each centre's R or S, each double bond's E or Z - "none" where it reads
 * none now. What the model was told before is so no longer there: it never has to guess the chemistry it caused. `own`: the bond
 * whose E or Z the answer gives itself; `asked`: a label written as asked, not said again.
 */
export function readsOtherwise(before: ReadNow, after: ReadNow, o: { own?: string; asked?: { ref: string; label: string }; gone?: (ref: string) => boolean } = {}) {
  const of = <T extends { ref: string }>(xs: readonly T[] | undefined, v: (x: T) => string | undefined) => new Map((xs ?? []).flatMap((x) => (v(x) ? [[x.ref, v(x)!] as const] : [])));
  // (which H a drawn H an arrow between atoms ends on is, by the H's name: pro-R, pro-S)
  const which = (r: ReadNow) =>
    new Map((r?.relations ?? []).flatMap((x) => Object.entries(((x as { which?: Record<string, string> }).which ?? {}) as Record<string, string>)));
  // (what is gone reads nothing now: said by what took it, never as "none")
  const gone = (ref: string) => !!o.gone?.(ref);
  const labels = differing(of(before?.atoms, (a) => a.label), of(after?.atoms, (a) => a.label), "", (ref, v) => gone(ref) || (ref === o.asked?.ref && v === o.asked.label));
  const centres = differing(of(before?.atoms, (a) => a.rs), of(after?.atoms, (a) => a.rs), "none", gone);
  const doubles = differing(of(before?.bonds, (b) => b.ez), of(after?.bonds, (b) => b.ez), "none", (ref) => gone(ref) || ref === o.own);
  const hydrogens = differing(which(before), which(after), "none", gone);
  return { ...(labels ? { labels } : {}), ...(centres ? { centres } : {}), ...(doubles ? { doubles } : {}), ...(hydrogens ? { hydrogens } : {}) };
}

/**
 * `set` made, through the page's own call - a bond's kind or order as its menu sets them, a label as one typed is written, a charge
 * as + and - step it, an unpaired electron as its menu gives one, a step's options as its card sets them - so that nothing else is
 * touched: no atom moves, no id changes. What it changed of a drawing is lit (`lit`) till the turn's change set is kept or
 * discarded. Its answer says what Meno now reads where it differs (`readsOtherwise`): a label that shows its H's (OH made O), a
 * centre's R or S, a double bond's E or Z.
 */
export function makeSet(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: SetPlan): Changed {
  switch (p.what) {
    case "drawn": {
      const { bond } = p;
      const name = refText({ bond: bond.id });
      const before = readHolding(d(), scope, bond.a);
      calls.updateBond(bond.id, p.patch);
      // (lit, the bond and its two atoms: a wedge's own ink covers much of its band, its atoms' discs show where it is)
      const now = d().model.bonds.find((b) => b.id === bond.id);
      if (!now || patchChangesNothing(bond, now)) return { ok: false, why: "It could not be changed" };
      const reads = readsOtherwise(before, readHolding(d(), scope, bond.a));
      return { ok: true, value: { id: name, drawn: p.drawn, ...(p.wedge ? { narrow: refText({ atom: narrowEnd(now, degrees(d().model.bonds)) }) } : {}), ...reads }, lit: { atoms: [bond.a, bond.b], bonds: [bond.id] } };
    }
    case "order": {
      const { bond } = p;
      const name = refText({ bond: bond.id });
      const before = readHolding(d(), scope, bond.a);
      calls.updateBond(bond.id, p.patch);
      const now = d().model.bonds.find((b) => b.id === bond.id);
      if (!now || orderName(now) !== p.word) return { ok: false, why: "It could not be changed" };
      const after = readHolding(d(), scope, bond.a);
      // (its own E or Z, given always for a double bond - why none, where Meno says; then what reads otherwise: OH made O at a C=O)
      const said = after?.bonds.find((b) => b.ref === name);
      const ez = p.order !== 2 ? {} : said && "ez" in said && said.ez ? { ez: said.ez } : { ez: "none", ...(said && "note" in said && said.note ? { note: said.note } : {}) };
      return { ok: true, value: { id: name, order: p.word, ...ez, ...readsOtherwise(before, after, { own: name }) }, lit: { atoms: [bond.a, bond.b], bonds: [bond.id] } };
    }
    case "label": {
      const name = refText({ atom: p.atom.id });
      const before = readHolding(d(), scope, p.atom.id);
      if (!calls.writeLabel([p.atom.id], p.label)) {
        // (an element's H's are its bonds' to give: OH written on a ketone's O is that O, not one labelled OH already)
        const its = isGroup(p.atom) || labelTextOf(p.atom) === p.label;
        return { ok: false, why: `${asSentence(atomSaid(p.atom))} ${its ? "is labelled so already" : "has the H's its bonds leave it"}: nothing was changed` };
      }
      const reads = readsOtherwise(before, readHolding(d(), scope, p.atom.id), { asked: { ref: name, label: p.label } });
      return { ok: true, value: { id: name, label: p.label, ...reads }, lit: { atoms: [p.atom.id], bonds: [] } };
    }
    case "charge": {
      const name = refText({ atom: p.atom.id });
      const before = readHolding(d(), scope, p.atom.id);
      // (a step at a time, as + and - give one: one change set all the same)
      const step = p.charge > (p.atom.charge ?? 0) ? 1 : -1;
      for (let k = Math.abs(p.charge - (p.atom.charge ?? 0)); k > 0; k--) calls.stepCharges([p.atom.id], step);
      if ((d().model.atoms.find((a) => a.id === p.atom.id)?.charge ?? 0) !== p.charge) return { ok: false, why: "It could not be changed" };
      return { ok: true, value: { id: name, charge: p.charge, ...readsOtherwise(before, readHolding(d(), scope, p.atom.id)) }, lit: { atoms: [p.atom.id], bonds: [] } };
    }
    case "radical": {
      const name = refText({ atom: p.atom.id });
      const before = readHolding(d(), scope, p.atom.id);
      calls.setRadicals([p.atom.id], p.on);
      if (!!d().model.atoms.find((a) => a.id === p.atom.id)?.radical !== p.on) return { ok: false, why: "It could not be changed" };
      return { ok: true, value: { id: name, radical: p.on, ...readsOtherwise(before, readHolding(d(), scope, p.atom.id)) }, lit: { atoms: [p.atom.id], bonds: [] } };
    }
    case "options": {
      const step = d().steps?.find((x) => x.id === p.step);
      if (!step) return { ok: false, why: NO_SUCH };
      calls.updateStep(step.id, { options: { ...step.options, ...p.values } });
      return { ok: true, value: { id: seenId("step", step.id), options: d().steps!.find((x) => x.id === p.step)?.options ?? {} } };
    }
  }
}
