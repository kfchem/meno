import { useEffect } from "react";
import { styleOf } from "../../../../lib/chem/style";
import { labelPtOf } from "../restyle";
import { sendToOffice } from "../../../../lib/ole";
import { drawnOf } from "../fileActions";
import { askedOf } from "../parts/asked";
import { setOfficeSend, type SendNow } from "../officeSend";
import { documentOf, useEditorStore, type EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { recordText } from "../utils/copyPaste";
import { carriedOf } from "../utils/workspace";

/**
 * How long the drawing is left alone before its document is given it: long
 * enough for a drag to end, short enough to look immediate.
 */
const SETTLE_MS = 250;
/** How soon after opening the view is fitted: once the canvas has been made. */
const FIT_AFTER_MS = 300;

/** Everything on the canvas, as a copy carries it: the drawing, and the molecules in 3D turned and shown as they are. */
// (its record with the bond's printed length of its style, as a copy's has)
const contentOf = (s: EditorState) => ({ ...drawnOf(s), molecules3d: carriedOf(s), bondPt: styleOf(s.docStyle).bondLengthPt, labelPt: labelPtOf(s.docStyle) });

/** What the document's picture is drawn from: its content and how it is drawn. */
const pictureKeyOf = (s: EditorState) =>
  [recordText(contentOf(s)), JSON.stringify(s.docStyle), s.aromaticEnabled, JSON.stringify(s.aromaticRings)].join("|");

/**
 * A canvas opened from a document (on Windows, a double-click on the
 * structure in Word or PowerPoint): each change goes back to the document
 * once the drawing settles - record and picture, drawn in the style the
 * canvas is - so the document shows the structure as it is being drawn.
 * The molecules in 3D go with the drawing, turned as they are; what the
 * document gave the canvas to open is not sent back until it changes. Save
 * sends what is still to go at once (docs/FILE-IO.md, *Save and Export*).
 */
export function useOfficeLink(officeId: number | undefined) {
  const store = useEditorStore();
  useEffect(() => {
    if (officeId == null) return;
    // The whole of it in view, however it sat in the document - asked for
    // once the canvas is up: opening asks too, but before there is a view.
    const fit = window.setTimeout(() => store.getState().requestFit(), FIT_AFTER_MS);
    const link = linkToOffice(
      store,
      (record, emf) => sendToOffice(officeId, record, emf),
      () => store.getState().writing(),
      (state) => documentOf(store)?.markSaved(state),
    );
    const off = setOfficeSend(store, link.sendNow);
    return () => {
      window.clearTimeout(fit);
      off();
      link.stop();
    };
  }, [store, officeId]);
}

/** Whether the canvas holds what no picture in a document does: steps and their sets, PDFs, texts, pictures, slides, conversations. */
const holdsMore = (s: EditorState): boolean => [s.steps, s.sets, s.pdfs, s.texts, s.pictures, s.slides, s.conversations].some((l) => l?.length);

/** Said of a save where it does. */
export const HOLDS_MORE_SAID = "the document has the drawing, but holds no steps, sets, files, pictures, slides or conversations. Save As keeps them in a workspace";

/**
 * The link itself, on a canvas's store: each change, once it settles, given
 * to `give` as the record and the EMF - from what there is once the opening
 * has settled on, and not that itself. `state` is the canvas's workspace, and
 * `kept` is told of each one the document has all of, so that the tab is
 * marked as changed only while something is in no document. `sendNow` sends
 * what is still to go at once; `stop` ends it.
 */
export function linkToOffice<D>(
  store: Pick<EditorStore, "getState" | "subscribe">,
  give: (record: string, emf: Uint8Array) => Promise<unknown>,
  state: () => D,
  kept: (state: D) => void,
): { stop: () => void; sendNow: SendNow } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // what the document shows already: what it gave the canvas, as it stands
  // once the opening has settled, then what it took of what was sent
  let shown: string | null = null;
  // what is on its way there, each after the one before it
  let sending: { key: string; taken: Promise<void> } | null = null;
  const send = async (): Promise<boolean> => {
    clearTimeout(timer);
    const [s, now] = [store.getState(), state()];
    const has = () => {
      const all = !holdsMore(s);
      if (all) kept(now);
      return all;
    };
    // (an emptied canvas leaves the document the last picture it had)
    if (!s.model.atoms.length && !s.molecules3d.length) return has();
    const key = pictureKeyOf(s);
    if (sending?.key === key) return sending.taken.then(has);
    shown ??= key;
    if (!sending && key === shown) return has();
    const style = styleOf(s.docStyle);
    const picture = askedOf("exporting", (made) => made.structurePicture(contentOf(s), s, style));
    const mine: NonNullable<typeof sending> = {
      key,
      taken: Promise.allSettled([picture, sending?.taken])
        .then(() => picture)
        .then(({ record, emf }) => give(record, emf))
        .then(() => void (shown = key))
        .finally(() => {
          if (sending === mine) sending = null;
        }),
    };
    sending = mine;
    return mine.taken.then(has);
  };
  const settled = () => void send().catch((e: unknown) => console.warn("the document did not take the structure", e));
  const sendNow = async () => {
    if (await send()) return true;
    throw new Error(HOLDS_MORE_SAID);
  };
  const stop = store.subscribe((s, prev) => {
    const same =
      s.model === prev.model &&
      s.arrows === prev.arrows &&
      s.structureMaps === prev.structureMaps &&
      s.pluses === prev.pluses &&
      s.captions === prev.captions &&
      s.shapes === prev.shapes &&
      s.inks === prev.inks &&
      s.relations === prev.relations &&
      s.ringFills === prev.ringFills &&
      s.molecules3d === prev.molecules3d &&
      s.turns3d === prev.turns3d &&
      s.frames3d === prev.frames3d &&
      s.docStyle === prev.docStyle &&
      s.aromaticEnabled === prev.aromaticEnabled &&
      s.aromaticRings === prev.aromaticRings;
    if (same) return;
    clearTimeout(timer);
    timer = setTimeout(settled, SETTLE_MS);
  });
  // (the opening may be done already, or still settling: either way, what
  // there is once it settles is what the document shows)
  timer = setTimeout(settled, SETTLE_MS);
  return {
    sendNow,
    stop: () => {
      clearTimeout(timer);
      stop();
    },
  };
}
