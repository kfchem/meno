/**
 * A conversation's tools that change the page (docs/CONVERSATIONS.md,
 * *Meno's tools*, *To change*): what it puts down, inside its frame and
 * clear of what is there - a structure from SMILES, by Meno's own reader and
 * layout engine; an arrow; a plus; a text sheet - a workflow's steps,
 * built through the page's own calls, under the page's own rules - and one
 * bond or atom of a drawing changed where it is (`change`). Each is
 * the page's own call, never a gesture replayed; the turn's change set makes
 * all of them one step, said to be the conversation's (conversation/turn).
 *
 * Never reachable from here: running, stopping or adopting a step's jobs;
 * letting an undo through; a plugin's set-up or download; Settings;
 * choosing atoms; folders; files. Left to the person, never set by a tool:
 * an option its plugin marks as the person's, and - until every plugin
 * marks them - every option of free text or atoms, a number with no bounds,
 * and a switch: cores and memory, a program's keywords, what is kept on
 * disk among them.
 */
import type { Option, OptionValues } from "../../../../lib/options";
import type { WorkspaceDocument } from "../document";
import type { EditorState, Model } from "../store/types";
import { labelBoxes, labelledPart } from "../utils/freePlace";
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { byOf, kindsOf, optionsFor } from "../workflow/doers";
import { KINDS, type StepKind } from "../workflow/kinds";
import { inScope, nameRead, placingFrameOf, seenId, structureHolding, type Scope } from "./scope";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { centredAt } from "../utils/copyPaste";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { ARROW_LENGTH_BONDS, arrowEnds } from "../../../../lib/chem/reactionScheme";
import { isMarkdown } from "../../../../lib/text/markdown";
import { readRef, refText } from "../../../../lib/chem/reference";
import { readsAsNothing, labelRefused } from "../../../../lib/chem/abbreviations";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { bondKindOf, bondKindPatchOn, patchChangesNothing, type BondKindName } from "../utils/bondKinds";
import { readLabel } from "../utils/labelTyping";
import { degrees, narrowEnd } from "../chem/drawing";
import { updateBond as bondUpdated } from "../document";
import { marksOf, valenceMessage } from "../chem/marks";
import { structureRead } from "./tools";

/** The atoms and bonds of a drawing a change made in place: lit on the page till it is kept or discarded. */
export type Lit = { atoms: number[]; bonds: number[] };

/** What a change tool answers: done, with what it made - and what of a drawing it changed in place (`lit`) - or why not. */
export type Changed = { ok: true; value: unknown; lit?: Lit } | { ok: false; why: string };

/** The page's own calls a change tool makes. */
export type PageCalls = Pick<EditorState, "pasteModel" | "addArrow" | "addPlus" | "addTexts" | "addStep" | "connect" | "updateStep" | "clearSel" | "updateBond" | "writeLabel">;

const MARGIN = 1.5;

/** The points of what lies on the page: what a thing put down is kept clear of. */
function taken(d: WorkspaceDocument): { x: number; y: number }[] {
  return [
    ...d.model.atoms,
    ...d.arrows,
    ...d.pluses,
    ...(d.captions ?? []),
    ...(d.molecules3d ?? []).map((m) => m.at),
    ...(d.steps ?? []),
    ...(d.texts ?? []).flatMap((t) => (t.at ? [t.at] : [])),
    ...(d.pictures ?? []),
  ].filter((p): p is { x: number; y: number } => !!p && Number.isFinite(p.x) && Number.isFinite(p.y));
}

/**
 * Where something `w` by `h` is put down: the first place inside `frame`,
 * row by row from its top left, with nothing on the page in it or near it;
 * where there is none, its middle, not clear: the caller then puts nothing down (`NO_ROOM`).
 */
export function clearSpot(d: WorkspaceDocument, frame: { x0: number; y0: number; x1: number; y1: number }, w: number, h: number): { at: { x: number; y: number }; clear: boolean } {
  const points = taken(d);
  const stepX = Math.max(w + MARGIN, 1);
  const stepY = Math.max(h + MARGIN, 1);
  for (let y = frame.y0 + MARGIN + h / 2; y + h / 2 <= frame.y1 - MARGIN; y += stepY) {
    for (let x = frame.x0 + MARGIN + w / 2; x + w / 2 <= frame.x1 - MARGIN; x += stepX) {
      const free = points.every((p) => Math.abs(p.x - x) > w / 2 + MARGIN || Math.abs(p.y - y) > h / 2 + MARGIN);
      if (free) return { at: { x, y }, clear: true };
    }
  }
  return { at: { x: (frame.x0 + frame.x1) / 2, y: (frame.y0 + frame.y1) / 2 }, clear: false };
}

/** How far apart a scheme's pieces are put - a structure, an arrow, a "+" - ink to ink, in bonds. */
export const SCHEME_GAP_BONDS = 1;

type Box = { x0: number; y0: number; x1: number; y1: number };

/**
 * Where a piece `w` by `h` goes in `frame`: after the scheme's last piece
 * (`after`), where it lies wholly inside the frame; else the first clear
 * room in it (`clearSpot`); else its middle, said to be over what lies
 * there, not clear - and then nothing is put down (`NO_ROOM`). Never over
 * what lies there, nor outside the frame: the frame is the person's, and
 * what a conversation sees - nothing it puts down moves it, nor reaches past it.
 */
export function placeIn(d: WorkspaceDocument, frame: Box, after: { x: number; y: number } | null, w: number, h: number): { at: { x: number; y: number }; clear: boolean } {
  if (after && after.x - w / 2 >= frame.x0 && after.x + w / 2 <= frame.x1 && after.y - h / 2 >= frame.y0 && after.y + h / 2 <= frame.y1) return { at: after, clear: true };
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
    const { from, to: head } = arrowEnds(d.arrows.find((x) => x.id === id)!);
    out.push({ kind: "arrow", head, box: { x0: Math.min(from.x, head.x), x1: Math.max(from.x, head.x), y0: Math.min(from.y, head.y), y1: Math.max(from.y, head.y) } });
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
function frameOf(d: WorkspaceDocument, scope: Scope): { x0: number; y0: number; x1: number; y1: number } {
  if ("frame" in scope) return placingFrameOf(scope.frame);
  const points = taken(d);
  if (!points.length) return { x0: -20, y0: -20, x1: 20, y1: 20 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  // (one of the whole page: below all of it, where nothing is)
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

/** The change tools, by name: what each is given, and what it does. */
export const CHANGE_TOOLS = {
  put_structure: 'A structure drawn from a SMILES, put down inside the frame, clear of what is there. Takes {"smiles"}; gives its name and its atoms\' names, in the order the SMILES writes them.',
  put_arrow: "A reaction arrow put down inside the frame. Takes nothing.",
  put_plus: 'A "+" put down inside the frame. Takes nothing.',
  put_text: 'A text sheet put down inside the frame. Takes {"name", "text"}.',
  add_step: 'A workflow step put down inside the frame, with Settings\' defaults: {"kind", "by"} - a kind of step, and who does it.',
  wire: 'A wire from a set to a step: {"from": "set:3", "to": "step:7", "port"?}.',
  set_options: 'A step\'s options, checked as its card checks them: {"step": "step:7", "options": {...}}. Some are left to the person.',
  change: [
    "One bond or one atom of a drawing in the frame changed where it is; no other atom moves, and every name stays.",
    'A single bond drawn anew: {"id": "bond:7", "drawn": "plain" | "wedge" | "hashed wedge" | "wavy" | "bold" | "hashed" | "dashed", "narrow"?: "atom:2"} - a wedge narrow at the end named.',
    'A bond\'s order: {"id": "bond:7", "order": "single" | "double" | "triple"} - the H\'s of its atoms follow, and a double bond\'s E or Z is read from how it lies.',
    'An atom\'s label, as the person types one: {"id": "atom:12", "label": "OH"}.',
  ].join(" "),
} as const;

/** How a single bond may be drawn, in the words `read` gives (conversation/tools `drawnAs`; a plain line none): the kind each makes. */
const DRAWN_KINDS: Readonly<Record<string, BondKindName>> = { plain: "single", wedge: "wedge", "hashed wedge": "hashed-wedge", wavy: "wavy", bold: "bold", hashed: "hashed", dashed: "dashed" };

/** A bond's order by its name (or its number): what `change` makes a bond. Meno draws no aromatic bond of its own: a ring is drawn in single and double bonds. */
const ORDERS: Readonly<Record<string, 1 | 2 | 3>> = { single: 1, double: 2, triple: 3 };
const ORDER_NAMES = { 1: "single", 2: "double", 3: "triple" } as const;

/** What a thing not in scope is answered, as every tool answers it. */
const NO_SUCH = "There is no such object";

/**
 * One bond or one atom of a drawing in scope changed in place (`change`):
 * through the page's own calls - a bond's kind as its menu sets it, a label
 * as one typed is written - so that nothing else is touched: no atom moves,
 * no id changes. A bond is drawn anew only where it is a single bond (a
 * wedge, hashes or a wavy line say something of a single bond's end alone);
 * its order only where no atom would move and no atom would have more bonds
 * than Meno reads it taking (`orderInPlace`); a label only where it reads
 * as an element or a group, never kept as words. What it changed is lit
 * (`lit`) till the turn's change set is kept or discarded.
 */
function changeInPlace(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, args: Record<string, unknown>): Changed {
  const asked = typeof args.id === "string" ? readRef(args.id) : null;
  if (!asked) return { ok: false, why: 'Name what to change: {"id": "bond:7", "drawn": "wedge"} or {"id": "atom:12", "label": "OH"}' };
  if ("problem" in asked) return { ok: false, why: `Not a name: ${asked.problem}` };
  const r = asked.ref;
  const page = d();
  const s = inScope(page, scope);
  const held = (atom: number) => structureHolding(s, atom) !== undefined;
  if ("bond" in r) {
    const bond = page.model.bonds.find((b) => b.id === r.bond);
    if (!bond || !held(bond.a) || !held(bond.b)) return { ok: false, why: NO_SUCH };
    const name = refText({ bond: bond.id });
    if (args.order !== undefined && args.drawn !== undefined) return { ok: false, why: `Give ${name} an "order" or a way it is "drawn", one at a time: {"id": "${name}", "order": "double"} or {"id": "${name}", "drawn": "wedge"}` };
    if (args.order !== undefined) return orderInPlace(d, calls, scope, bond, args.order);
    const drawn = typeof args.drawn === "string" && Object.prototype.hasOwnProperty.call(DRAWN_KINDS, args.drawn) ? args.drawn : null;
    if (!drawn) return { ok: false, why: `Say how ${name} is drawn: "drawn" is one of ${Object.keys(DRAWN_KINDS).map((k) => `"${k}"`).join(", ")}` };
    if (bond.dative || bond.hydrogen || bond.coordination) return { ok: false, why: `${name} is not a plain single bond: only a single bond is drawn ${drawn === "plain" ? "as a plain line" : drawn} here` };
    if (bond.order !== 1) return { ok: false, why: `${name} is a ${ORDER_NAMES[bond.order]} bond: only a single bond is drawn ${drawn === "plain" ? "as a plain line" : drawn} - make it single first, {"id": "${name}", "order": "single"}` };
    const kind = DRAWN_KINDS[drawn];
    const wedge = kind === "wedge" || kind === "hashed-wedge";
    let patch = bondKindPatchOn(kind, bond, page.model.bonds);
    if (args.narrow !== undefined) {
      if (!wedge) return { ok: false, why: 'Only a wedge or a hashed wedge has a narrow end: leave "narrow" out' };
      const end = typeof args.narrow === "string" ? readRef(args.narrow) : null;
      const at = end && "ref" in end && "atom" in end.ref && !end.ref.h ? end.ref.atom : null;
      if (at !== bond.a && at !== bond.b) return { ok: false, why: `"narrow" is an end of ${name}: ${refText({ atom: bond.a })} or ${refText({ atom: bond.b })}` };
      patch = { ...patch, narrow: at };
      // (a wedge of the kind asked, its end not named: narrow where it is now - drawn as it was)
    } else if (wedge && bondKindOf(bond) === kind) patch = { ...patch, narrow: narrowEnd(bond, degrees(page.model.bonds)) };
    if (patchChangesNothing(bond, patch)) return { ok: false, why: `${name} is drawn so already: nothing was changed` };
    calls.updateBond(bond.id, patch);
    // (lit, the bond and its two atoms: a wedge's own ink covers much of its band, its atoms' discs show where it is)
    const now = d().model.bonds.find((b) => b.id === bond.id);
    if (!now || patchChangesNothing(bond, now)) return { ok: false, why: "It could not be changed" };
    return { ok: true, value: { id: name, drawn, ...(wedge ? { narrow: refText({ atom: narrowEnd(now, degrees(d().model.bonds)) }) } : {}) }, lit: { atoms: [bond.a, bond.b], bonds: [bond.id] } };
  }
  if ("atom" in r) {
    if (r.h) return { ok: false, why: `${refText(r)} names the H's written in a label: change the atom's label, {"id": "${refText({ atom: r.atom })}", "label"}` };
    const atom = page.model.atoms.find((a) => a.id === r.atom);
    if (!atom || !held(atom.id)) return { ok: false, why: NO_SUCH };
    const name = refText({ atom: atom.id });
    const label = typeof args.label === "string" && args.label.length <= 40 ? args.label.normalize("NFKC").trim() : "";
    if (!label) return { ok: false, why: `Give ${name}'s label, as the person types one: {"id": "${name}", "label": "OH"}` };
    // (a label that would be kept as words - letters Meno reads as nothing, a formula it refuses: never written by a tool, the atom's chemistry lost)
    if (readLabel(label, isElementSymbol).kind === "text" && (readsAsNothing(label) || labelRefused(label)))
      return { ok: false, why: `Meno reads ${JSON.stringify(label)} as neither an element nor a group it knows: a label is written as the person types one, as OH, NH2, OMe or N+` };
    if (!calls.writeLabel([atom.id], label)) return { ok: false, why: `${name} is labelled so already: nothing was changed` };
    return { ok: true, value: { id: name, label }, lit: { atoms: [atom.id], bonds: [] } };
  }
  return { ok: false, why: `Only a bond or an atom is changed in place: {"id": "bond:7"} or {"id": "atom:12"}, as read names them` };
}

/**
 * One bond's order changed in place (`change` with an "order"), as the bond's
 * menu sets it (utils/bondKinds `bondKindPatchOn`: single, double, triple) -
 * refused where the page's own edit would move an atom (a projection's group
 * drawn straight on: document `updateBond`), where an atom would have more
 * bonds than Meno reads it taking (chem/marks `marksOf`, the page's ring),
 * and at an atom that stands for a group, whose H's are written in its
 * label. The H's of every other atom follow, as they do for any bond drawn:
 * a label that shows them (OH, NH2) is said in the answer where it reads
 * otherwise now. A double bond made says its E or Z as `read` gives it,
 * from how the drawing lies - or none, with the page's words where it has
 * some.
 */
function orderInPlace(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, bond: Model["bonds"][number], asked: unknown): Changed {
  const name = refText({ bond: bond.id });
  const order = typeof asked === "number" ? ([1, 2, 3] as const).find((n) => n === asked) : typeof asked === "string" && Object.prototype.hasOwnProperty.call(ORDERS, asked) ? ORDERS[asked] : undefined;
  if (asked === "aromatic" || asked === 1.5) return { ok: false, why: "Meno draws no aromatic bond of its own: an aromatic ring is drawn in single and double bonds, each made so" };
  if (!order) return { ok: false, why: `Say ${name}'s order: "order" is one of "single", "double", "triple"` };
  const word = ORDER_NAMES[order];
  if (bond.dative || bond.hydrogen || bond.coordination) return { ok: false, why: `${name} is not a plain bond between two atoms: its order is not changed here` };
  if (bond.order === order) return { ok: false, why: `${name} is ${word} already: nothing was changed` };
  const page = d();
  const byId = new Map(page.model.atoms.map((a) => [a.id, a]));
  // (an atom that stands for a group - OMe, CO2H, R - has its H's written in its label: its bond keeps the order the label is written for)
  for (const end of [bond.a, bond.b]) {
    const a = byId.get(end);
    if (a && (a.abbrev || !isElementSymbol(a.el)))
      return { ok: false, why: `${refText({ atom: end })} stands for ${a.el}, whose H's are written in its label: a bond to it keeps its order. Write its label anew first, {"id": "${refText({ atom: end })}", "label"}` };
  }
  const patch = bondKindPatchOn(word, bond, page.model.bonds);
  const next = bondUpdated(page, bond.id, patch);
  // (the page's edit draws a projection's group straight on, made linear: its atoms would move - not in place)
  if (next.model.atoms !== page.model.atoms) {
    const moved = next.model.atoms.filter((a) => { const was = byId.get(a.id); return !!was && (was.x !== a.x || was.y !== a.y); }).map((a) => refText({ atom: a.id }));
    return { ok: false, why: `${name} made ${word} would draw the group at its end straight, moving ${moved.join(", ")}: nothing was changed` };
  }
  // (more bonds than an atom takes, as the page's ring reads it: an atom over before is judged only where it would be more so)
  const over = marksOf(next.model).valence;
  if (over.size) {
    const was = marksOf(page.model).valence;
    for (const end of [bond.a, bond.b]) {
      const p = over.get(end);
      if (!p || (was.get(end)?.valence ?? -1) >= p.valence) continue;
      return { ok: false, why: `${name} was not made ${word}: ${refText({ atom: end })} would read "${valenceMessage(byId.get(end)!.el, p)}"` };
    }
  }
  const readNow = () => {
    const s = inScope(d(), scope);
    const id = structureHolding(s, bond.a);
    return id == null ? null : structureRead(d(), id, s.structureAtoms.get(id)!);
  };
  const labels = (r: ReturnType<typeof readNow>) => new Map((r?.atoms ?? []).map((a) => [a.ref, a.label ?? ""]));
  const before = labels(readNow());
  calls.updateBond(bond.id, patch);
  const now = d().model.bonds.find((b) => b.id === bond.id);
  if (!now || now.order !== order) return { ok: false, why: "It could not be changed" };
  const after = readNow();
  // (a label that shows its H's, read otherwise now - OH made O at a C=O: what the model was told before is so no longer)
  const relabelled = [bond.a, bond.b].map((end) => refText({ atom: end })).flatMap((ref) => {
    const label = labels(after).get(ref) ?? "";
    return label !== (before.get(ref) ?? "") ? [[ref, label] as const] : [];
  });
  const said = after?.bonds.find((b) => b.ref === name);
  const ez = order !== 2 ? {} : said && "ez" in said && said.ez ? { ez: said.ez } : { ez: "none", ...(said && "note" in said && said.note ? { note: said.note } : {}) };
  return {
    ok: true,
    value: { id: name, order: word, ...ez, ...(relabelled.length ? { labels: Object.fromEntries(relabelled) } : {}) },
    lit: { atoms: [bond.a, bond.b], bonds: [bond.id] },
  };
}

/**
 * A change tool called: on the page as it is now, within `scope`, through
 * the page's own calls (`calls`). Every id it is given must lie in scope -
 * else it is answered as one that is not there.
 */
export function changeTool(
  d: () => WorkspaceDocument,
  calls: PageCalls,
  scope: Scope,
  tool: string,
  args: Record<string, unknown> = {},
): Changed {
  const page = d();
  const frame = frameOf(page, scope);
  const seen = () => inScope(d(), scope);
  const str = (k: string, most = 100_000) => (typeof args[k] === "string" && (args[k] as string).length <= most ? (args[k] as string) : null);
  switch (tool) {
    case "put_structure": {
      const smiles = str("smiles", 2000);
      if (!smiles) return { ok: false, why: 'Give a SMILES: {"smiles": "CCO"}' };
      let drawn;
      try {
        drawn = drawnFromSmiles(smiles);
      } catch {
        return { ok: false, why: `Meno does not read ${JSON.stringify(smiles.slice(0, 80))} as a SMILES` };
      }
      if (!drawn.atoms.length) return { ok: false, why: "That SMILES holds no atom" };
      // (its box as drawn, labels and all - and where its middle lies in it, as a paste centres it on its atoms)
      const box = inkBox(drawn, styleOf(page.style));
      const w = box.x1 - box.x0;
      const h = box.y1 - box.y0;
      const xs = drawn.atoms.map((a) => a.x);
      const ys = drawn.atoms.map((a) => a.y);
      const off = { x: (Math.min(...xs) + Math.max(...xs)) / 2 - (box.x0 + box.x1) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 - (box.y0 + box.y1) / 2 };
      // (after the scheme's last piece, on its line - a product after its arrow - where that is inside the frame; else where there is room)
      const spot = placeIn(page, frame, nextInScheme(page, scope, w), w, h);
      if (!spot.clear) return { ok: false, why: NO_ROOM };
      const first = page.nextId;
      const placed = centredAt(drawn, { x: spot.at.x + off.x, y: spot.at.y + off.y });
      calls.pasteModel(placed);
      // (put down, not chosen: what the person has selected is theirs - a paste selects what it puts down)
      calls.clearSel();
      if (d().nextId === first) return { ok: false, why: "It could not be put down" };
      // (its atoms by the names they have now: the drawing's ids are the SMILES's order, a paste numbering them on from the page's next as it holds them)
      const ids = new Map(placed.atoms.map((a, k) => [a.id, first + k]));
      const atoms = [...ids.keys()].sort((a, b) => a - b).map((id) => refText({ atom: ids.get(id)! }));
      return { ok: true, value: { id: seenId("structure", first), atoms } };
    }
    case "put_arrow": {
      // (as long as an arrow is drawn, lying across)
      const length = NOMINAL_BOND_LENGTH * ARROW_LENGTH_BONDS;
      // (after the last reactant, on its line: the scheme's own spacing)
      const spot = placeIn(page, frame, nextInScheme(page, scope, length), length, 1);
      if (!spot.clear) return { ok: false, why: NO_ROOM };
      // (kept by its middle)
      const id = calls.addArrow(spot.at.x, spot.at.y, 0, length);
      return { ok: true, value: { id: seenId("arrow", id) } };
    }
    case "put_plus": {
      const r = NOMINAL_BOND_LENGTH * 0.3;
      const spot = placeIn(page, frame, nextInScheme(page, scope, 2 * r), 2 * r, 2 * r);
      if (!spot.clear) return { ok: false, why: NO_ROOM };
      const id = calls.addPlus(spot.at.x, spot.at.y);
      return { ok: true, value: { id: seenId("plus", id) } };
    }
    case "put_text": {
      const name = str("name", 200) ?? "Notes";
      const text = str("text");
      if (text == null) return { ok: false, why: 'Give its words: {"name", "text"}' };
      const before = page.nextTextId ?? 1;
      const spot = clearSpot(page, frame, 12, 8);
      if (!spot.clear) return { ok: false, why: NO_ROOM };
      // (Markdown where it is named as a Markdown file is: as such a text was read before its record said so)
      calls.addTexts([{ name, text, ...(isMarkdown(name) ? { markdown: true as const } : {}) }], spot.at);
      return d().nextTextId === before ? { ok: false, why: "It could not be put down" } : { ok: true, value: { id: seenId("text", before) } };
    }
    case "add_step": {
      const kind = str("kind", 60);
      const by = str("by", 60);
      const info = KINDS.find((k) => k.kind === kind || k.name === kind);
      if (!info || !by) return { ok: false, why: 'Give a kind of step and who does it: {"kind", "by"}' };
      if (!kindsOf(by).includes(info.kind as StepKind)) return { ok: false, why: `${by} does not do ${info.name}` };
      const spot = clearSpot(page, frame, 10, 6);
      if (!spot.clear) return { ok: false, why: NO_ROOM };
      return { ok: true, value: { id: seenId("step", calls.addStep(info.kind as StepKind, by, spot.at.x, spot.at.y)) } };
    }
    case "wire": {
      const from = nameRead(args.from);
      const to = nameRead(args.to);
      // (a name that names nothing: why, in the reference's own words)
      for (const n of [from, to]) if (n && "why" in n) return { ok: false, why: n.why };
      const s = seen();
      if (!from || "why" in from || from.kind !== "set" || !s.set.includes(from.id) || !to || "why" in to || to.kind !== "step" || !s.step.includes(to.id)) return { ok: false, why: "There is no such object" };
      const port = str("port", 40) ?? undefined;
      return calls.connect({ set: from.id }, to.id, port) ? { ok: true, value: { wired: true } } : { ok: false, why: "That set cannot be wired to that step" };
    }
    case "set_options": {
      const named = nameRead(args.step);
      if (named && "why" in named) return { ok: false, why: named.why };
      const s = seen();
      if (!named || named.kind !== "step" || !s.step.includes(named.id)) return { ok: false, why: "There is no such object" };
      const step = d().steps!.find((x) => x.id === named.id)!;
      const asked = args.options;
      if (!asked || typeof asked !== "object" || Array.isArray(asked)) return { ok: false, why: 'Give its options: {"step", "options": {...}}' };
      const by = byOf(step);
      const checked = optionsChecked(optionsFor(step.kind, by), asked as Record<string, unknown>, by === "meno");
      if ("why" in checked) return { ok: false, why: checked.why };
      calls.updateStep(step.id, { options: { ...step.options, ...checked.values } });
      return { ok: true, value: { options: d().steps!.find((x) => x.id === named.id)?.options ?? {} } };
    }
    case "change":
      return changeInPlace(d, calls, scope, args);
    default:
      return { ok: false, why: `There is no tool called ${JSON.stringify(String(tool).slice(0, 40))}` };
  }
}
