import type { Drawn, EditorState, Model } from "../store/types";
import { centredAt } from "./copyPaste";
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { abbreviationOf } from "../../../../lib/chem/abbreviations";
import { aloneInput, labelRead } from "../../../../lib/chem/abbreviationPlace";
import type { Layout2D } from "../../../../lib/layout/engine";
import { cycleThings, snapToCycles } from "./cycles";
import { emptyWorkspaceDocument, expandAbbreviation, GROUP_STEP } from "../document";
import { drawnFoot, freeRoomFor, roomByItself } from "./freePlace";
import type { EditorStore } from "../store";
import { onceFree } from "../store/gesture";
import { stepDropped } from "./stepPutIn";
import { selectedOf } from "../store/slices/selectionSlice";
import { ringAtPoint } from "./ringBySize";
import { grownBy, inRingAlready, putGrown, RING_STEP } from "./grow";
import { asKeptLaid, asKeyLays, complexPlaced, drawnAfresh, drawnModel, inStyle } from "../chem/cleanUp";
import { PLACED } from "../chem/cleanUpSaid";
import { compoundKept, lettersTakeMore } from "../chem/complexesKept";
import { layOut } from "../chem/layOut";
import type { GroupReading, GroupTyped, TemplateReading, TemplateTyped } from "../quickAddSmiles";
import { readLabel } from "./labelTyping";
import { orbitalEnds } from "./orbitals";
import type { GroupStructure } from "../../../../lib/chem/ligands";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { pointedIn, unpointed, type FieldAim } from "./fieldAim";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { templateDrawing, templateFormula, templateNamed } from "./templates";

/**
 * A SMILES read put down where Quick Add was opened (`asked`, the Quick Add
 * it was typed in) - unless that Quick Add has gone while it was read:
 * Escape, a press elsewhere, another opened, or the drawing of the same
 * SMILES entered twice. Before, the structure came anyway, after Escape,
 * and a quick second Enter drew it twice, one on the other. Put down
 * near a catalytic cycle's line, it is put on the line, as one let go there
 * is (lib/chem/cycle). Never over what is there: where something is, in
 * the free room nearest, and, typed in Space's field, clear of the page's
 * shapes too, as what comes by itself is (`unpointed`); in a conversation's
 * frame only where the pointer was in it too, or the words it is drawn of
 * lie in it (`askedBy`; ./freePlace `freeRoomFor`, `roomByItself`) - and,
 * put further off, brought into view where it is not seen whole. One step
 * to undo, named `step`.
 * Whether it was put down.
 */
export function putDownSmiles(store: { getState(): EditorState }, asked: EditorState["quickAdd"], drawn: Model, step = "add structure"): boolean {
  const st = store.getState();
  if (!asked || st.quickAdd !== asked) return false;
  st.setQuickAdd(null);
  if (inScheme(store, asked, drawn)) return true;
  const shown = placedAt(st, asked, drawn, step, askedBy(asked));
  // (put further off, it is brought into view where it is not seen whole, as a conversation's frame is)
  if (shown) st.requestShow(shown);
  return true;
}

/**
 * `drawn` put into the scheme as a step (./stepPutIn), where Quick Add was opened over a reaction arrow's line - Space pressed twice with
 * the pointer over it (`over`), its field wherever it stands. Whether it was: false of anything but one structure, or by no arrow - or
 * by one that lies in the middle of the view alone, which nobody pointed at (`unpointed`).
 */
function inScheme(store: { getState(): EditorState }, asked: NonNullable<EditorState["quickAdd"]>, drawn: Drawn): boolean {
  if (!asked.over && unpointed(asked)) return false;
  const at = asked.over ?? asked.at;
  return "setState" in store && stepDropped(store as EditorStore, centredAt(drawn, at), at);
}

/**
 * What is read for the Quick Add `asked` (`make`) while it is open: with it gone - Escape, a press elsewhere, another opened - nobody
 * waits for it any more, and it is dropped (null; lib/work/keptWorker `LetGo`), not worked at to its end. So is what is let go of with
 * `gone`: by Stop in its field.
 */
export async function whileOpen<T>(store: Pick<FoundStore, "getState" | "subscribe">, asked: EditorState["quickAdd"], make: (signal: AbortSignal) => Promise<T>, gone = new AbortController()): Promise<T | null> {
  const off = store.subscribe((st) => {
    if (st.quickAdd !== asked) gone.abort();
  });
  try {
    const made = await make(gone.signal);
    return gone.signal.aborted ? null : made;
  } catch (e) {
    if (gone.signal.aborted) return null;
    throw e;
  } finally {
    off();
  }
}

/**
 * A compound found by a name looked up from Quick Add (`asked`, the Quick
 * Add it was asked in), put down where that Quick Add was opened. With that
 * Quick Add still open, as a SMILES read is (`putDownSmiles`). Gone - a
 * press elsewhere, a turn of the wheel, another opened, anything but
 * Escape - it is put down all the same, at the same place on the page,
 * wherever the view has gone since, and the view is not moved to it, nor a
 * Quick Add open now closed; one step to undo, named `step`. Selected only
 * where nothing is selected as it comes: what the chemist has chosen since
 * stays chosen. Never inside a gesture or an edit under way - atoms
 * dragged, a bond drawn, a box pulled, a label or words typed (store/gesture):
 * held until it has ended, then put down, its own step after the
 * gesture's. `dropped`: Escape pressed while it was looked up, or the
 * workspace closed - nothing is put down. Whether it was, or will be.
 */
export function putDownFound(store: FoundStore, asked: EditorState["quickAdd"], drawn: Model, step: string, dropped: () => boolean): boolean {
  if (!asked || dropped()) return false;
  if (store.getState().quickAdd === asked) return putDownSmiles(store, asked, drawn, step);
  onceFree(store, () => {
    if (!dropped()) arrived(store, asked, drawn, step);
  });
  return true;
}

/** What putting a found compound down needs of a workspace's store. */
export type FoundStore = { getState(): EditorState; setState(partial: Partial<EditorState>): void; subscribe(listener: (st: EditorState) => void): () => void };

/** The selection, all of it: what an arrival keeps as it was (`putDownFound`). */
const SELECTION = ["sel", "sel3d", "selPictures", "selPdfs", "selPdfPage", "selSlides", "selShapes", "selInks", "selCycles", "selConversations", "selArrows", "selPluses", "selTexts", "selCaptions", "selFlow", "chosen3d", "selAnchor", "selPushes", "selMarks"] as const;

/** Put down where `asked` was opened, the view left where it is; selected where nothing was, else the selection kept as it was. */
function arrived(store: FoundStore, asked: Asked, drawn: Model, step: string): void {
  const before = store.getState();
  const kept = selectedOf(before).any ? Object.fromEntries(SELECTION.map((k) => [k, before[k]])) : null;
  placedAt(before, asked, drawn, step);
  if (kept) store.setState(kept as Partial<EditorState>);
}

/**
 * `drawn` put down centred where `asked` was opened, as one step to undo: on a catalytic
 * cycle's line, where by it; over nothing - where something is there
 * already, in the free room nearest, in a conversation's frame only where
 * the points the chemist asked for it by lie in it too (`by`; ./freePlace).
 * The box it went to, where that is not just there, for the view to show it.
 */
function placedAt(st: EditorState, asked: Asked, drawn: Model, step?: string, by: AskedBy = null) {
  const { placed, shown } = placeFor(st, asked, drawn, by);
  st.pasteModel(placed, step);
  return shown;
}

type Pt = { x: number; y: number };
type Asked = NonNullable<EditorState["quickAdd"]>;

/** By what of the chemist's own a structure is asked for, which puts it in a conversation's frame that holds it: the pointer - and the place asked, too - or the words on the page it is drawn of, wherever beside them it would lie. */
type AskedBy = { pointer: Pt } | { words: Pt } | null;

/**
 * Where on the page the chemist had the pointer as `asked` was opened: where it was double-clicked; by Space pressed twice, the point
 * aimed at. Opened with a text's words, the middle of those (*Draw as structure*). None, where the pointer was not over the page, or
 * over what it is aimed at.
 */
function askedBy(asked: Asked): AskedBy {
  if (asked.given !== undefined) return asked.wordsAt ? { words: asked.wordsAt } : null;
  const pointer = asked.typed ? pointedIn(asked) : asked.at;
  return pointer ? { pointer } : null;
}

/** Where `drawn` goes, put down centred where `asked` was opened (`placedAt`) or at the pointer's point `aimed`, and the box it goes to where that is not just there - nothing put down. */
function placeFor<D extends Drawn>(st: EditorState, asked: Asked, drawn: D, by: AskedBy, aimed?: Pt): { placed: D; shown: { x0: number; y0: number; x1: number; y1: number } | null } {
  const style = styleOf(st.docStyle);
  const at = aimed ?? asked.at;
  const byItself = unpointed(asked, aimed);
  let placed = centredAt(drawn, at);
  const [thing] = st.cycles.length ? cycleThings(placed, [], style) : [];
  const line = thing ? snapToCycles(st.cycles, thing.box) : null;
  const target = line ? { x: at.x + line.x, y: at.y + line.y } : at;
  if (line) placed = centredAt(drawn, target);
  const foot = drawnFoot(placed, target, style, byItself);
  const free = (byItself ? roomByItself : freeRoomFor)(st, foot, target, style, !by ? [] : "words" in by ? [by.words] : [target, by.pointer]);
  const moved = free.x !== target.x || free.y !== target.y;
  if (moved) placed = centredAt(drawn, free);
  return { placed, shown: moved ? { x0: free.x + foot.x0, y0: free.y + foot.y0, x1: free.x + foot.x1, y1: free.y + foot.y1 } : null };
}

/** Each ring on its own as Clean-up lays it out, by its size and the page's style; and those being laid out. */
const laidRings = new Map<string, Model>();
const layingRings = new Map<string, Promise<Model>>();
const ringKey = (n: number, docStyle: EditorState["docStyle"]) => `${n} ${JSON.stringify(docStyle)}`;

/**
 * A ring of `n` carbons on its own as Clean-up lays out that ring alone in the page's style (`docStyle`), once laid out
 * (`layRing`); none before. So a Clean-up after it leaves it as it is, every atom where it was: a three a corner straight
 * down, a four to an eight regular - a side flat at the bottom or a corner straight up - and nine and more as Clean-up
 * draws a macrocycle. Its atoms' ids 1 to n round it, its bonds' n + 1 on; its middle at the origin.
 */
export function ringLaid(n: number, docStyle: EditorState["docStyle"]): Model | undefined {
  return laidRings.get(ringKey(n, docStyle));
}

/**
 * Lays a ring of `n` on its own out as Clean-up does (`ringLaid`), through the same door, chem/cleanUp's `drawnAfresh`: as any
 * structure placed is, from a regular ring of its size (./ringBySize `ringAtPoint`), which it is where the engine cannot lay it
 * out. Once for each size and style; asked again while it is laid out, the same.
 */
export function layRing(n: number, docStyle: EditorState["docStyle"]): Promise<Model> {
  const key = ringKey(n, docStyle);
  const known = laidRings.get(key);
  if (known) return Promise.resolve(known);
  const going = layingRings.get(key);
  if (going) return going;
  const corners = ringAtPoint(n, { x: 0, y: 0 });
  const plain: Model = {
    atoms: corners.map((p, i) => ({ id: i + 1, x: p.x, y: p.y, r: 0.9, el: "C" })),
    bonds: corners.map((_, i) => ({ id: n + i + 1, a: i + 1, b: ((i + 1) % n) + 1, order: 1, stereo: "none" })),
  };
  const laying = drawnAfresh(plain, { kind: "new" }, PLACED, styleOf(docStyle))
    .then((laid) => {
      const model = drawnModel(laid);
      laidRings.set(key, model);
      return model;
    })
    .catch(() => plain)
    .finally(() => layingRings.delete(key));
  layingRings.set(key, laying);
  return laying;
}

/** Why a bond's orbital typed is not put on the atom the field is aimed at. */
const ON_A_BOND = "goes on a bond: point at one, or select it";

/** What Quick Add's field is aimed at (./fieldAim): as Space pressed twice found it, else the point Quick Add was opened at. */
function aimOf(asked: NonNullable<EditorState["quickAdd"]>): FieldAim {
  return asked.aim ?? { at: asked.at };
}

/**
 * Why the group `r` typed in Quick Add's field (`asked`, the Quick Add it is typed in) is not put where the field is aimed (./fieldAim),
 * or null where it is, by the one call a conversation's grow makes too (./grow `grownBy`): on a bond, anything but a ring
 * (`ONLY_RINGS_FUSE`); on an atom, or a ring on a bond, an atom drawn already that a new bond of it goes to with no room for it
 * (./ringBySize `joinRefused`). Nothing is refused at a point: it is drawn on its own.
 */
export function groupRefused(st: EditorState, asked: NonNullable<EditorState["quickAdd"]>, r: GroupReading): string | null {
  const aim = aimOf(asked);
  if (r.as === "orbital") return orbitalEnds(st, aim, r.form).length || "at" in aim ? null : ON_A_BOND;
  if ("at" in aim) return null;
  const grown = grownBy(st.model, aim, r);
  return grown && !grown.ok ? grown.why : null;
}

/**
 * The group `r` typed in Quick Add's field drawn where the field is aimed (./fieldAim), as one step to undo, whatever it is - a ring's
 * size, a group the dictionary has, an element's symbol, a SMILES with its "*": on an atom, joined to it by a new bond where there is
 * room (./ringBySize `bondOutOf`), a ring as a cycloalkyl in its own shape (`ringOnAtom`), any other group drawn out as its atoms and
 * bonds as an abbreviation is (store `joinGroup`); a ring on a bond, fused on it (`ringOnBond`); at a point, on its own - a ring laid
 * out as Clean-up lays it (`layRing`), any other drawn whole (`namedDrawn`) - selected, and brought into view where it went further
 * off, as a SMILES read is. Unless that Quick Add has gone, as a SMILES read is (`putDownSmiles`), or it is refused: then nothing is
 * drawn, and the field stays, its chip saying why (`groupRefused`). Whether it was drawn, or will be.
 */
export function putDownGroup(store: { getState(): EditorState }, asked: EditorState["quickAdd"], r: GroupReading): boolean {
  const st = store.getState();
  if (!asked || st.quickAdd !== asked || r.as === "element") return false;
  const aim = aimOf(asked);
  if (r.as === "orbital") {
    const on = orbitalEnds(st, aim, r.form);
    if (!on.length && !("at" in aim)) return false;
    st.setQuickAdd(null);
    // (at a point, with nothing selected to go on: there, free on the page - selected, as any other thing put down)
    if (on.length || !("at" in aim)) st.addOrbitals(r.form, on);
    else {
      const id = st.putOrbital(r.form, { at: aim.at });
      if (id != null) st.selectAlone("push", id);
    }
    return true;
  }
  if ("at" in aim) {
    st.setQuickAdd(null);
    // (put down as a SMILES read is: at the point aimed at, else where Quick Add puts what it draws, never over what is there)
    const put = (drawn: Model) => {
      const now = store.getState();
      const { placed, shown } = placeFor(now, asked, drawn, askedBy(asked), pointedIn(asked));
      now.pasteModel(placed, r.as === "ring" ? RING_STEP : GROUP_STEP);
      if (shown) now.requestShow(shown);
    };
    if (r.as !== "ring") put(namedDrawn(r.label, r.group));
    else {
      // (laid out as Clean-up lays it out: put down as soon as it is, where it was not yet - Quick Add closed all the same)
      const laid = ringLaid(r.size, st.docStyle);
      if (laid) put(laid);
      else void layRing(r.size, st.docStyle).then(put);
    }
    return true;
  }
  // (the one call the field and a conversation's grow both make: ./grow)
  const grown = grownBy(st.model, aim, r);
  if (grown && !grown.ok) return false;
  st.setQuickAdd(null);
  if (!grown) return false;
  putGrown(st, grown.edit);
  return true;
}

/**
 * What Quick Add's field does with a group typed in it (../quickAddSmiles `GroupTyped`), for the Quick Add it is typed in (`asked`):
 * read as it goes where the field is aimed - an atom, a bond or a point (./fieldAim) - refused where it cannot go there
 * (`groupRefused`), and drawn on Enter (`putDownGroup`). One for Quick Add however it opened - two clicks on empty page (at that
 * point), or Space pressed twice (where it is aimed: ./fieldAim `fieldAimOf`).
 */
export function groupTyped(store: { getState(): EditorState }, asked: NonNullable<EditorState["quickAdd"]>): GroupTyped {
  const aim = aimOf(asked);
  return {
    on: "atom" in aim ? "atom" : "bond" in aim ? "bond" : "point",
    draw: (r) => void putDownGroup(store, asked, r),
    inRing: () => inRingAlready(store.getState().model, aim),
    refused: (r) => groupRefused(store.getState(), asked, r),
  };
}

/** The name of the step to undo a template put down makes. */
export const TEMPLATE_STEP = "draw template";

/**
 * The template `r` typed by its name in Quick Add's field put down exactly as it was laid (./templates `templateDrawing`), selected, as
 * one step to undo: whole, on its own, whatever the field is aimed at - as a step of a scheme, by Space pressed twice with the pointer
 * over its arrow (`inScheme`); at the point aimed at, else where Quick Add puts what it draws - never over what is there, and brought into view where it went further off, as a SMILES read is. Unless that Quick Add has
 * gone (`putDownSmiles`), or the template has. Whether it was put down.
 */
export function putDownTemplate(store: { getState(): EditorState }, asked: EditorState["quickAdd"], r: TemplateReading): boolean {
  const st = store.getState();
  if (!asked || st.quickAdd !== asked) return false;
  const kept = useAppSettings.getState().templates.find((t) => t.id === r.id);
  const drawing = kept ? templateDrawing(kept) : null;
  if (!drawing) return false;
  st.setQuickAdd(null);
  if (asked.over && inScheme(store, asked, drawing)) return true;
  const { placed, shown } = placeFor(st, asked, drawing, askedBy(asked), pointedIn(asked));
  // (converted to this page's style where it was saved in another, as a paste is)
  st.pasteModel(placed, TEMPLATE_STEP);
  if (shown) st.requestShow(shown);
  return true;
}

/** What Quick Add's field does with a template's name typed in it (../quickAddSmiles `TemplateTyped`), for the Quick Add it is typed in (`asked`): read among those Settings keeps that read, and put down on Enter (`putDownTemplate`). */
export function templateTyped(store: { getState(): EditorState }, asked: NonNullable<EditorState["quickAdd"]>): TemplateTyped {
  return {
    read: (text) => {
      const named = templateNamed(text);
      const drawing = named ? templateDrawing(named.template) : null;
      if (!named || !drawing) return null;
      return { reading: { typed: text, as: "template", id: named.template.id, name: named.template.name, formula: templateFormula(drawing) }, exact: named.exact };
    },
    draw: (r) => void putDownTemplate(store, asked, r),
  };
}

/**
 * A molecule the dictionary draws whole - typed in Quick Add, and read as
 * the dictionary's (chem/resolve, a `"label"` reading of a molecule: DMF,
 * Et3N, PdCl2) - drawn as the canvas draws its label out: one atom so
 * labelled, drawn out where it is (`expandAbbreviation`), one function for
 * both. Given its `group`, that structure drawn out so: a group typed put
 * down on its own, whole (`putDownGroup`). No plugin is asked: the
 * dictionary has its structure. `laid`: its layout, where that was made
 * already (`namedArriving`).
 */
export function namedDrawn(label: string, group?: GroupStructure, laid?: Layout2D): Model {
  // (an element with its charge - Fe3+, O2- - is that atom, as it is typed on the page)
  const ion = group || abbreviationOf(label) ? null : readLabel(label, isElementSymbol);
  if (ion?.kind === "element" && ion.charge) return { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: ion.el, charge: ion.charge }], bonds: [] };
  const doc = { ...emptyWorkspaceDocument(), model: { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: label }], bonds: [] }, nextId: 2 };
  return expandAbbreviation(doc, 1, group, undefined, laid).model;
}

/**
 * What the dictionary has by the name `label`, as it is put down by Quick
 * Add, in `style`: a complex's finished drawing, where that is kept
 * (chem/complexesKept); else as `namedDrawn` draws it, laid out off the
 * thread the page is drawn on, and a complex whose groups lie on something
 * so as one typed as a SMILES is (chem/cleanUp `complexPlaced`). One
 * compound of several metals whose formula does not say which ligands hold
 * them together - Fe3(CO)12 - is put down as its words, with its formula
 * known, never as so many compounds. Let go of with `signal`.
 */
export async function namedArriving(label: string, style: DrawingStyle, signal?: AbortSignal): Promise<Model> {
  const s = labelRead(label, []);
  // (one compound of several metals whose formula does not say what holds them is its words: lib/chem/ligands `untold`)
  if (!s || s.untold) return namedDrawn(label);
  // (as it was made, in every style whose letters have the room there; else laid out once more, its names as they are)
  const kept = await compoundKept(s);
  if (kept) return lettersTakeMore(style) ? inStyle(kept, style, signal) : kept;
  const laid = await asKeyLays(await complexPlaced(namedDrawn(label, undefined, await layOut(aloneInput(s), signal)), style, signal), style, signal);
  // (another name, whose atoms are told in another order, may be one kept all the same)
  return asKeptLaid(laid, style, signal);
}
