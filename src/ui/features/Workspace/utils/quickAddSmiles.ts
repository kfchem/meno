import type { EditorState, Model } from "../store/types";
import { centredAt } from "./copyPaste";
import { styleOf } from "../../../../lib/chem/style";
import { cycleThings, snapToCycles } from "./cycles";
import { emptyWorkspaceDocument, expandAbbreviation, relayout } from "../document";
import { drawnFoot, freeRoomFor } from "./freePlace";
import { gestureUnderWay, wordsUnderWay } from "../store/gesture";
import { selectedOf } from "../store/slices/selectionSlice";
import { ringAtPoint, ringOnAtom, ringOnBond, ringRefused, type RingJoined } from "./ringBySize";
import { layOut } from "../chem/layOut";
import { layoutJob, relayoutFrom } from "../chem/engineLayout";
import type { RingTyped } from "../quickAddSmiles";

/**
 * A SMILES read put down where Quick Add was opened (`asked`, the Quick Add
 * it was typed in) - unless that Quick Add has gone while it was read:
 * Escape, a press elsewhere, another opened, or the drawing of the same
 * SMILES entered twice. Before, the structure came anyway, after Escape,
 * and a quick second Enter drew it twice, one on the other. Put down
 * near a catalytic cycle's line, it is put on the line, as one let go there
 * is (lib/chem/cycle). Never over what is there: where something is, in
 * the free room nearest, clear of every frame too (./freePlace
 * `freeRoomFor`) - and, put further off, brought into view where it is not
 * seen whole. One step to undo, named `step` where it is not a paste.
 * Whether it was put down.
 */
export function putDownSmiles(store: { getState(): EditorState }, asked: EditorState["quickAdd"], drawn: Model, step?: string): boolean {
  const st = store.getState();
  if (!asked || st.quickAdd !== asked) return false;
  st.setQuickAdd(null);
  const shown = placedAt(st, asked.at, drawn, step);
  // (put further off, it is brought into view where it is not seen whole, as a conversation's frame is)
  if (shown) st.requestShow(shown);
  return true;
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
  const busy = (st: EditorState) => gestureUnderWay(st) || wordsUnderWay(st);
  const put = () => {
    if (!dropped()) arrivedAt(store, asked.at, drawn, step);
  };
  if (!busy(store.getState())) {
    put();
    return true;
  }
  const off = store.subscribe((st) => {
    if (busy(st)) return;
    off();
    put();
  });
  return true;
}

/** What putting a found compound down needs of a workspace's store. */
export type FoundStore = { getState(): EditorState; setState(partial: Partial<EditorState>): void; subscribe(listener: (st: EditorState) => void): () => void };

/** The selection, all of it: what an arrival keeps as it was (`putDownFound`). */
const SELECTION = ["sel", "sel3d", "selPictures", "selPdfs", "selSlides", "selShapes", "selInks", "selCycles", "selArrows", "selPluses", "selTexts", "selCaptions", "selFlow", "chosen3d", "selAnchor"] as const;

/** Put down at `at`, the view left where it is; selected where nothing was, else the selection kept as it was. */
function arrivedAt(store: FoundStore, at: { x: number; y: number }, drawn: Model, step: string): void {
  const before = store.getState();
  const kept = selectedOf(before).any ? Object.fromEntries(SELECTION.map((k) => [k, before[k]])) : null;
  placedAt(before, at, drawn, step);
  if (kept) store.setState(kept as Partial<EditorState>);
}

/**
 * `drawn` put down centred at `at`, as one step to undo: on a catalytic
 * cycle's line, where by it; over nothing - where something is there
 * already, in the free room nearest, never inside a frame (./freePlace).
 * The box it went to, where that is not `at`, for the view to show it.
 */
function placedAt(st: EditorState, at: { x: number; y: number }, drawn: Model, step?: string) {
  const { placed, shown } = placeFor(st, at, drawn);
  st.pasteModel(placed, step);
  return shown;
}

/** Where `drawn` goes, put down centred at `at` (`placedAt`), and the box it goes to where that is not `at` - nothing put down. */
function placeFor(st: EditorState, at: { x: number; y: number }, drawn: Model): { placed: Model; shown: { x0: number; y0: number; x1: number; y1: number } | null } {
  const style = styleOf(st.docStyle);
  let placed = centredAt(drawn, at);
  const [thing] = st.cycles.length ? cycleThings(placed, [], style) : [];
  const by = thing ? snapToCycles(st.cycles, thing.box) : null;
  const target = by ? { x: at.x + by.x, y: at.y + by.y } : at;
  if (by) placed = centredAt(drawn, target);
  const foot = drawnFoot(placed, target, style);
  const free = freeRoomFor(st, foot, target, style);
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
 * Lays a ring of `n` on its own out as Clean-up does (`ringLaid`), by the same calls, chem/cleanUp's: the engine's layout of
 * it, off the drawing's thread (chem/layOut `layOut`), put on the page by `relayoutFrom` - from a regular ring of its size
 * (./ringBySize `ringAtPoint`), which it is where the engine cannot lay it out. Once for each size and style; asked again
 * while it is laid out, the same.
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
  const job = layoutJob(plain);
  const laying = layOut(job.input)
    .then((laid) => {
      const change = relayoutFrom(plain, plain, job, laid, styleOf(docStyle));
      const model = relayout({ ...emptyWorkspaceDocument(), model: plain, nextId: 2 * n + 1 }, change).model;
      laidRings.set(key, model);
      return model;
    })
    .catch(() => plain)
    .finally(() => layingRings.delete(key));
  layingRings.set(key, laying);
  return laying;
}

/**
 * What a ring of `n` typed in Quick Add's field (`asked`, the Quick Add it
 * is typed in) adds to the drawing where it is aimed at a bond or an atom
 * as the field opened (./ringBySize `ringAimOf`): fused on the bond, or
 * joined to the atom (`joined`); and why it is refused, where an atom it
 * would bond to has no room (`refused` - ./ringBySize `ringRefused`). Null
 * where the atom or bond aimed at has gone, and for a ring aimed at a point:
 * one of its own (`putDownRing`).
 */
export type RingPlanned = { joined: RingJoined; refused: string | null };

export function ringPlanned(st: EditorState, asked: NonNullable<EditorState["quickAdd"]>, n: number): RingPlanned | null {
  const aim = asked.ring ?? { at: asked.at };
  if ("at" in aim) return null;
  const joined = "bond" in aim ? ringOnBond(st.model, aim.bond, n, aim.pointer) : ringOnAtom(st.model, aim.atom, n);
  return joined ? { joined, refused: ringRefused(st.model, joined) } : null;
}

/**
 * A ring of `n` typed in Quick Add's field drawn (`ringPlanned`), as one
 * step to undo - unless that Quick Add has gone, as a SMILES read is
 * (`putDownSmiles`), or it is refused: then nothing is drawn, and the field
 * stays, saying why (`ringPlanned`'s `refused`). Put down on its own, it is
 * selected, as a SMILES read is, and brought into view where it went
 * further off - as soon as it is laid out (`layRing`), Quick Add closed at
 * once. Whether it was drawn, or will be.
 */
export function putDownRing(store: { getState(): EditorState }, asked: EditorState["quickAdd"], n: number): boolean {
  const st = store.getState();
  if (!asked || st.quickAdd !== asked) return false;
  const aim = asked.ring ?? { at: asked.at };
  if ("at" in aim) {
    // (laid out as Clean-up lays it out: put down as soon as it is, where it was not yet - Quick Add closed all the same)
    st.setQuickAdd(null);
    // (put down as a SMILES read is: at the point aimed at, else where Quick Add puts what it draws, never over what is there)
    const put = (drawn: Model) => {
      const now = store.getState();
      const { placed, shown } = placeFor(now, aim.at, drawn);
      now.pasteModel(placed, RING_STEP);
      if (shown) now.requestShow(shown);
    };
    const laid = ringLaid(n, st.docStyle);
    if (laid) put(laid);
    else void layRing(n, st.docStyle).then(put);
    return true;
  }
  const plan = ringPlanned(st, asked, n);
  if (plan?.refused) return false;
  st.setQuickAdd(null);
  if (!plan) return false;
  st.addSolid(plan.joined.atoms.map((p) => ({ x: p.x, y: p.y, r: 0.9, el: "C" })), plan.joined.bonds, RING_STEP);
  return true;
}

/**
 * What Quick Add's field does with a ring's size typed in it (../quickAddSmiles `RingTyped`), for the Quick Add it is typed in (`asked`):
 * named as joined to an atom where it is aimed at one, refused where an atom it would bond to has no room (`ringPlanned`), and drawn on
 * Enter (`putDownRing`). One for Quick Add however it opened - two clicks on empty page (where it was opened), or Space pressed twice
 * (where it is aimed: ./ringBySize `ringAimOf`).
 */
export function ringTyped(store: { getState(): EditorState }, asked: NonNullable<EditorState["quickAdd"]>): RingTyped {
  return {
    toAtom: !!asked.ring && "atom" in asked.ring,
    draw: (n) => void putDownRing(store, asked, n),
    // (only a ring joined to what is drawn may be refused: one of its own has none)
    refused: (n) => ringPlanned(store.getState(), asked, n)?.refused ?? null,
  };
}

/** The name of a ring's step to undo. */
export const RING_STEP = "draw ring";

/**
 * A molecule the dictionary draws whole - typed in Quick Add, and read as
 * the dictionary's (chem/resolve, a `"label"` reading of a molecule: DMF,
 * Et3N, PdCl2) - drawn as the canvas draws its label out: one atom so
 * labelled, drawn out where it is (`expandAbbreviation`), one function for
 * both. No plugin is asked: the dictionary has its structure.
 */
export function namedDrawn(label: string): Model {
  const doc = { ...emptyWorkspaceDocument(), model: { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: label }], bonds: [] }, nextId: 2 };
  return expandAbbreviation(doc, 1).model;
}
