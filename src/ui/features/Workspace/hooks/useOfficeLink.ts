import { useEffect } from "react";
import { styleOf } from "../../../../lib/chem/style";
import { labelPtOf } from "../restyle";
import { sendToOffice } from "../../../../lib/ole";
import { drawnOf } from "../fileActions";
import { askedOf } from "../parts/asked";
import { setOfficeSend, type SendNow } from "../officeSend";
import { quietlyAmended, type DocumentStore } from "../../../../lib/doc/document";
import type { WorkspaceDocument } from "../document";
import { documentOf, useEditorStore, type EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { recordText } from "../utils/copyPaste";
import { carriedOf, ownFileOf } from "../utils/workspace";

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
    const doc = documentOf(store);
    if (officeId == null || !doc) return;
    // The whole of it in view, however it sat in the document - asked for
    // once the canvas is up: opening asks too, but before there is a view.
    const fit = setTimeout(() => store.getState().requestFit(), FIT_AFTER_MS);
    const link = linkToOffice(store, (record, emf) => sendToOffice(officeId, record, emf), doc);
    const off = setOfficeSend(store, link.sendNow, link.end);
    return () => {
      clearTimeout(fit);
      off();
      link.stop();
    };
  }, [store, officeId]);
}

/** Whether the canvas holds what no picture in a document does: steps and their sets, PDFs, texts, pictures, slides, conversations. */
const holdsMore = (s: EditorState): boolean => [s.steps, s.sets, s.pdfs, s.texts, s.pictures, s.slides, s.conversations].some((l) => l?.length);

/** Said of a save where it does. */
export const HOLDS_MORE_SAID = "the document has the drawing, but holds no steps, sets, files, pictures, slides or conversations. Save As keeps them in a workspace";

/** What the document is given of a workspace. (How a molecule in 3D is turned goes there too, and is no change to be saved.) */
const GIVEN = ["model", "arrows", "structureMaps", "pluses", "captions", "shapes", "inks", "relations", "ringFills", "cycles", "molecules3d", "style", "aromaticEnabled", "aromaticRings"] as const satisfies readonly (keyof WorkspaceDocument)[];

/** Whether the document, given `was`, has what `now` holds for it. */
const sameGiven = (was: WorkspaceDocument, now: WorkspaceDocument): boolean => {
  const then = quietlyAmended(was);
  return GIVEN.every((k) => Object.is(then[k], now[k]));
};

/**
 * The link itself, on a canvas's store: each change, once it settles, given
 * to `give` as the record and the EMF - from what there is once the opening
 * has settled on, and not that itself. `doc`, the canvas's workspace, is
 * saved wherever the document has all of it, so that the tab is marked as
 * changed only while something is in no document. Once it has a file of its
 * own, that is what it is saved in, and the document only another place that
 * is to have it: the tab is marked while either lacks something. `sendNow`
 * sends what is still to go at once; `stop` ends it, and `end` does as the
 * document is gone: what is on its way there is then neither given nor
 * missed, and the tab is marked for what its file lacks alone.
 */
export function linkToOffice(
  store: Pick<EditorStore, "getState" | "subscribe">,
  give: (record: string, emf: Uint8Array) => Promise<unknown>,
  doc: Pick<DocumentStore<WorkspaceDocument>, "getState" | "markSaved" | "markBehind">,
): { stop: () => void; end: () => void; sendNow: SendNow } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // what the document shows already: what it gave the canvas, as it stands
  // once the opening has settled, then what it took of what was sent
  let shown: string | null = null;
  // what is on its way there, each after the one before it
  let sending: { key: string; of: WorkspaceDocument; taken: Promise<void> } | null = null;
  // the workspace as the document has it, as far as it takes one
  let taken: WorkspaceDocument | null = null;
  let stopped = false;
  let gone = false;
  const tellBehind = () => {
    const s = store.getState();
    // (an emptied canvas leaves the document the last picture it had: nothing is still to go)
    const lacks = (s.model.atoms.length || s.molecules3d.length) && [taken, sending?.of].some((d) => d && !sameGiven(d, doc.getState()));
    doc.markBehind(!stopped && ownFileOf(s) !== null && !!lacks);
  };
  const send = async (): Promise<boolean> => {
    clearTimeout(timer);
    const [s, now] = [store.getState(), doc.getState()];
    const has = () => {
      const all = !holdsMore(s);
      if (all && !ownFileOf(store.getState())) doc.markSaved(now);
      tellBehind();
      return all;
    };
    // (an emptied canvas leaves the document the last picture it had)
    if (!s.model.atoms.length && !s.molecules3d.length) return has();
    const key = pictureKeyOf(s);
    if (sending?.key === key) return sending.taken.then(has);
    shown ??= key;
    if (!sending && key === shown) {
      taken = now;
      return has();
    }
    const style = styleOf(s.docStyle);
    const picture = askedOf("exporting", (made) => made.structurePicture(contentOf(s), s, style));
    const mine: NonNullable<typeof sending> = {
      key,
      of: now,
      taken: Promise.allSettled([picture, sending?.taken])
        .then(() => picture)
        .then(({ record, emf }) => (gone ? undefined : give(record, emf)))
        .then(() => void ((shown = key), (taken = now)))
        .finally(() => {
          if (sending === mine) sending = null;
        }),
    };
    sending = mine;
    return mine.taken.then(has);
  };
  const settled = () => void send().catch((e: unknown) => console.warn("the document did not take the structure", e));
  const sendNow = async (restKept = false) => {
    try {
      if ((await send()) || restKept) return true;
    } catch (e) {
      if (!gone) throw e;
    }
    if (gone) return true;
    throw new Error(HOLDS_MORE_SAID);
  };
  const unsubscribe = store.subscribe((s, prev) => {
    tellBehind();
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
  const stop = () => {
    clearTimeout(timer);
    unsubscribe();
    stopped = true;
    tellBehind();
  };
  return {
    sendNow,
    stop,
    end: () => {
      gone = true;
      stop();
    },
  };
}
