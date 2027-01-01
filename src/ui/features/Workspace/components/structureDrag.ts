/**
 * A structure taken out of a PDF (docs/PDF.md, *Structures picked from a
 * PDF*): pressed and dragged, Meno's own drawing of it comes off the page
 * and follows the pointer (components/StructureFlight); let go on the
 * canvas, it is a structure on the page there - read from the PDF's lines,
 * with its labels, wedges and charges, a bond as long as Meno draws one -
 * one step; let go anywhere else, it goes back. One not read whole says why,
 * and nothing is taken.
 */
import { styleOf, type StyleChoice } from "../../../../lib/chem/style";
import { DURATION } from "../../../theme/motion";
import type { ImportedScheme } from "../document";
import type { EditorStore } from "../store";
import type { Caption, Model, PdfItem, PdfStructurePick } from "../store/types";
import { addsToSelection } from "../../../../lib/doc/shortcuts";
import { drawingSvg, exportPxPerWorld } from "../fileActions";
import { ownNumberIn } from "../utils/compoundIndex";
import { paperNumbered } from "../utils/compoundNumbers";
import type { Box } from "../utils/extent";
import { drawnFoot } from "../utils/freePlace";
import type { PageStructure } from "../utils/pageStructures";
import { carriedTo } from "../utils/putRows";
import { movedBy, numberedApart } from "../utils/renumbered";
import { overCanvasAt, putDownAt, type OnScreen } from "./wordsDrag";

/** How a store says why something could not be done: Workspace's notice, told as it comes. */
const sayers = new WeakMap<EditorStore, (why: string | null) => void>();

/** Where a store's notices are said, given as it comes - and gone, as it goes. */
export function setStructureSay(store: EditorStore, say: ((why: string | null) => void) | null): void {
  if (say) sayers.set(store, say);
  else sayers.delete(store);
}

/** Said, where a store says things: why a structure was not taken. */
export function sayWhy(store: EditorStore, why: string): void {
  sayers.get(store)?.(why);
}

/**
 * Whether a click on a structure of a PDF adds it to those picked or takes it out of them, rather than picking it alone: with
 * Ctrl (⌘ on a Mac), as everywhere in Meno - or with Shift, which does the same, structures having no range between them.
 */
export function togglesPick(e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }, mac?: boolean): boolean {
  return e.shiftKey || addsToSelection(e, mac);
}

/** The structures picked once `pick` is clicked: added or taken out where the click toggles (`togglesPick`), else it alone. */
export function picksAfter(was: readonly PdfStructurePick[], pick: PdfStructurePick, toggles: boolean): PdfStructurePick[] {
  if (!toggles) return [pick];
  const same = (k: PdfStructurePick) => k.page === pick.page && k.key === pick.key;
  return was.some(same) ? was.filter((k) => !same(k)) : [...was, pick];
}

/** `model` moved so that its middle - where a structure read has naught - is at `at`. */
export function movedTo(model: Model, at: { x: number; y: number }): Model {
  return movedBy(model, at.x, at.y);
}

/** How long a structure put down is drawn over itself on the page, and how long one let go elsewhere takes to go back, in ms. */
export const HANDOVER_MS = DURATION.base * 1000;
export const BACK_MS = DURATION.move * 1000;

/**
 * A structure of a PDF's page carried out from where the pointer pressed it
 * (`at`, in the window's pixels): Meno's drawing of it following the
 * pointer, put down on the canvas where it is let go - its middle under the
 * pointer, but never across a conversation's frame's side (utils/putRows
 * `carriedTo`) - or gone back. One that was not read whole is not carried: why
 * is said.
 */
export function dragStructure(store: EditorStore, pdf: Pick<PdfItem, "id" | "sha256">, page: number, s: PageStructure, at: { x: number; y: number }, screen: OnScreen): void {
  if ("none" in s.read) {
    sayWhy(store, s.read.none);
    return;
  }
  const model = s.read.model;
  const st = store.getState();
  const style = styleOf(st.docStyle);
  const svg = drawingSvg(model, { aromaticEnabled: st.aromaticEnabled, aromaticRings: st.aromaticRings }, style);
  const k = exportPxPerWorld(style);
  const w = Number(/width="([\d.e+-]+)"/.exec(svg)?.[1] ?? 0) / k;
  const h = Number(/height="([\d.e+-]+)"/.exec(svg)?.[1] ?? 0) / k;
  const p = screen.at(page, s.box[0], s.box[1]);
  const q = screen.at(page, s.box[2], s.box[3]);
  const set = (now: Partial<NonNullable<ReturnType<typeof store.getState>["pdfStructureFlight"]>["now"]>) => {
    const f = store.getState().pdfStructureFlight;
    if (f) store.getState().setPdfStructureFlight({ ...f, now: { ...f.now, ...now } });
  };
  store.getState().setPdfStructureFlight({
    svg,
    w,
    h,
    from: { left: p.x, top: p.y, width: q.x - p.x, height: q.y - p.y },
    grab: at,
    start: performance.now(),
    now: { x: at.x, y: at.y, over: overCanvasAt(store, at.x, at.y), end: null },
  });
  const onMove = (e: PointerEvent) => set({ x: e.clientX, y: e.clientY, over: overCanvasAt(store, e.clientX, e.clientY) });
  const stop = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", onUp, true);
  };
  const onUp = (e: PointerEvent) => {
    stop();
    const world = putDownAt(store, pdf.id, e);
    // (put down: its middle where the pointer let go, one step, selected - and its flight drawn over it a moment, then gone; in a
    //  conversation's frame where it has room there, its number with it, else outside: as a picture carried out)
    const scheme = numbersOf([{ sha256: pdf.sha256, page, key: s.key, model }]);
    const to = world && carriedTo(store, readRoom(model, scheme, store.getState().docStyle), world, world).to;
    set({ x: e.clientX, y: e.clientY, end: { to: to ? "page" : "back", start: performance.now(), ...(to ? { by: { x: to.x - world.x, y: to.y - world.y } } : {}) } });
    if (to) store.getState().putRead(movedTo(model, to), scheme);
    window.setTimeout(() => store.getState().setPdfStructureFlight(null), world ? HANDOVER_MS : BACK_MS);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onUp, true);
}

/** The room a structure read takes about its middle, its PDF's number under it with it. */
function readRoom(model: Model, scheme: Pick<ImportedScheme, "numbers">, choice: StyleChoice): Box {
  const numbers = (scheme.numbers ?? []).map(({ at, ...paper }) => ({ ...paper, atom: model.atoms[at].id }));
  const { captions } = paperNumbered({ model, arrows: [], pluses: [], captions: [] as Caption[], style: choice }, numbers);
  return drawnFoot({ ...model, captions }, { x: 0, y: 0 }, styleOf(choice));
}

/** What structures read bring of their PDF's numbers, put down together in this order (utils/compoundIndex `ownNumberIn`). */
export function numbersOf(read: readonly { sha256: string; page: number; key: string; model: Model }[]): Pick<ImportedScheme, "numbers"> {
  let at = 0;
  const numbers = read.flatMap(({ sha256, page, key, model }) => {
    const label = ownNumberIn(sha256, page, key);
    const first = at;
    at += model.atoms.length;
    return label && model.atoms.length ? [{ sha256, label, at: first }] : [];
  });
  return numbers.length ? { numbers } : {};
}

/** Structures read, in a row - left to right, a bond apart - as one, each its atoms and bonds numbered on from the last's: the middle of all of them at naught. */
export function inRow(models: readonly Model[], gap: number): Model {
  let x = 0;
  const row = numberedApart(
    models
      .filter((m) => m.atoms.length)
      .map((m) => {
        const [x0, x1] = [Math.min(...m.atoms.map((a) => a.x)), Math.max(...m.atoms.map((a) => a.x))];
        const at = movedBy(m, x - x0, 0);
        x += x1 - x0 + gap;
        return at;
      }),
  );
  const xs = row.atoms.map((a) => a.x);
  return xs.length ? movedBy(row, -(Math.min(...xs) + Math.max(...xs)) / 2, 0) : row;
}
