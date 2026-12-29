import { pdfRoom } from "../../../../lib/pdf/layout";
import { styleOf } from "../../../../lib/chem/style";
import { clearOfPdfs, clearOfPictures, pdfsInRow, picturesInRow } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { pointOfStyle } from "../restyle";
import type { EditorStore } from "../store";
import type { Caption, Molecule3D, PictureItem, PictureToAdd } from "../store/types";
import { unpointedPaste } from "./arrivalPlace";
import { putAndShown } from "./arrivalView";
import { captionBox, type Box } from "./extent";
import { offShapes, pointedPlace } from "./freePlace";
import { around } from "./guiding";
import { pastedLines } from "./pastedLines";
import { textsPlace } from "./textsPlace";

type Pt = { x: number; y: number };
type Store = Pick<EditorStore, "getState">;

/**
 * Pictures, words and PDFs the person pastes or drops at a point of the page, put there as a structure is (./freePlace `pointedPlace`;
 * docs/CONVERSATIONS.md, *The frame is its scope*): never across a side of a conversation's frame, nor over its card. `unpointed`: a paste
 * with the pointer off the drawing, never in a frame (./arrivalPlace `unpointedPaste`), nor on a shape or in one (./freePlace `offShapes`);
 * "file", one of files, its place already outside every frame. The view goes to what went elsewhere than asked.
 */
type Unpointed = boolean | "file";
function putAbout<R>(store: Store, laid: Box | null, bare: Box | null, at: Pt, put: (to: Pt) => R, unpointed: Unpointed = false): R {
  const st = store.getState();
  const style = styleOf(st.docStyle);
  const asked = !laid || !bare ? at : unpointed === true ? unpointedPaste(st, at, laid) : pointedPlace(st, laid, at, style, bare);
  const to = unpointed && laid && bare ? offShapes(st, laid, at, style, asked, bare) : asked;
  return to === at && unpointed !== true ? put(at) : putAndShown(store, () => put(to));
}

/** Boxes on the page as they lie about `at`. */
const aboutPoint = (boxes: readonly Box[], at: Pt): Box | null => {
  const b = around(boxes);
  return b && { x0: b.x0 - at.x, y0: b.y0 - at.y, x1: b.x1 - at.x, y1: b.y1 - at.y };
};

const pictureBox = (p: Pick<PictureItem, "x" | "y" | "w" | "h">): Box => ({ x0: p.x - p.w / 2, y0: p.y - p.h / 2, x1: p.x + p.w / 2, y1: p.y + p.h / 2 });

/** Pictures in a row from `at` (`addPictures`): their ids. */
export function putPictures(store: Store, pictures: PictureToAdd[], at: Pt, unpointed: Unpointed = false): number[] {
  const st = store.getState();
  const row = picturesInRow(pictures, at, pointOfStyle(st.docStyle));
  const [laid, bare] = [clearOfPictures(row, st), row].map((r) => aboutPoint(r.map(pictureBox), at));
  return putAbout(store, laid, bare, at, (to) => store.getState().addPictures(pictures, to), unpointed);
}

/**
 * What is carried out of a PDF and let go on the page (components/boxDrag, wordsDrag), its middle at `at` and the pointer at `by`, a box
 * `room` about its middle: where it goes (./freePlace `pointedPlace`), just there but for a conversation's frame, and how it is put there.
 */
export function carriedTo(store: Store, room: Box, at: Pt, by: Pt): { to: Pt; put: <R>(put: () => R) => R } {
  const st = store.getState();
  const to = pointedPlace(st, room, at, styleOf(st.docStyle), room, by);
  return { to, put: (put) => (to === at ? put() : putAndShown(store, put)) };
}

/** The room words set so (`set`: as wide, and lying, as their lines were) take about their middle. */
export const wordsRoom = (store: Store, text: string, set: Pick<Caption, "width" | "align">): Box => captionBox({ text, ...set, x: 0, y: 0 }, editorLayoutOptions(styleOf(store.getState().docStyle)));

/** PDFs in a row from `at` (`addPdfs`), each with its name. */
export function putPdfs(store: Store, pdfs: Parameters<ReturnType<Store["getState"]>["addPdfs"]>[0], at: Pt, unpointed: Unpointed = false): void {
  const st = store.getState();
  const row = pdfsInRow(pdfs, at, pointOfStyle(st.docStyle));
  const [laid, bare] = [clearOfPdfs(row, st.pdfs), row].map((r) => aboutPoint(r.map((p) => pdfRoom(p)), at));
  putAbout(store, laid, bare, at, (to) => store.getState().addPdfs(pdfs, to), unpointed);
}

/** Words, or a table, to be put on the page. */
export type WordsPut = Pick<Caption, "text" | "grid" | "marks" | "width">;

/** Words, or a table, their middle at `at` (`addCaption`): their id. */
export function putWords(store: Store, words: WordsPut, at: Pt, unpointed = false): number {
  const align = words.grid ? undefined : "left";
  const st = store.getState();
  const room = aboutPoint([captionBox({ ...words, ...(align ? { align } : {}), ...at }, editorLayoutOptions(styleOf(st.docStyle)))], at);
  return putAbout(store, room, room, at, (to) => store.getState().addCaption(words.text, to.x, to.y, undefined, undefined, words.width, align, { grid: words.grid, marks: words.marks }), unpointed);
}

/** Words, or a table, pasted at `at`, `seen` what is seen of the page: as `putWords`, but a line wider than a page has room for goes into lines (./pastedLines), the view going to them where they lie elsewhere for it. */
export function putPasted(store: Store, words: WordsPut, at: Pt, unpointed = false, seen?: Box | null): number {
  const lines = words.grid ? null : pastedLines(store.getState(), words.text, at, seen);
  if (!lines) return putWords(store, words, at, unpointed);
  const put = () => putWords(store, { ...words, width: lines.width }, lines.at, unpointed);
  return lines.at === at || unpointed ? put() : putAndShown(store, put);
}

/** Texts' sheets in a row about `at` (`addTexts`), in clear room there (./textsPlace; `opened`: `at` the middle of the view; `unpointed`: pasted there, the pointer off the drawing). */
export function putSheets(store: Store, texts: Parameters<ReturnType<Store["getState"]>["addTexts"]>[0], at: Pt, opened = false, unpointed = false): void {
  const to = textsPlace(store.getState(), texts, at, opened, unpointed);
  const put = () => void store.getState().addTexts(texts, to);
  if (opened || to === at) put();
  else putAndShown(store, put);
}

/** Structures of coordinates found in a text or a PDF (./coordinates), as a set `named` in clear room nearest `at`: seen, wherever that is. */
export function putFound(store: Store, found: Omit<Molecule3D, "id" | "at">[], at: Pt, named?: string): void {
  putAndShown(store, () => store.getState().placeAsSet(found, at, named));
}
