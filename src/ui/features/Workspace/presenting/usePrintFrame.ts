/**
 * *Print…* on a print frame's menu (docs/PRESENTING.md, *Print frames*): the
 * print document of what lies in it (./printPage) made, and the system's print
 * dialog opened over it on the frame's paper (lib/pdf/print
 * `showPageToPrinter`). One print at a time: a second *Print…* while one is
 * being made waits for nothing, and does nothing.
 */
import { useCallback, useRef } from "react";
import { SolidsNotDrawn } from "../../../../lib/chem/layout2d";
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { learnPrinting, NOT_ALLOWED, printDpi, releasePicture, showPageToPrinter } from "../../../../lib/pdf/print";
import { boxPicture } from "../../../../lib/pdf/reader";
import { pictureBytes } from "../../../../lib/picture/held";
import { embeddableFacesReady } from "../../../fonts/embeddableFaces";
import { textures } from "../components/pictureTextures";
import { seenDrawingSvgs } from "../fileActions";
import type { EditorStore } from "../store";
import type { EditorState, PictureItem } from "../store/types";
import { paperPt } from "./printFrames";
import { frameContents, printPage, type PageDeps } from "./printPage";

/** A film's frame as it shows on the page now, as a PNG: none where it is not on the page, or lies on a transparent background (its alpha is drawn by the page, not by its video). */
async function filmFrame(p: PictureItem): Promise<Uint8Array | null> {
  const video = textures.get(p.sha256)?.video;
  if (p.matte || !video || !video.videoWidth || !video.videoHeight) return null;
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

/** What the print document is made with in the app: the page as it is, and each address it holds kept in `held`. */
export function pageDeps(st: EditorState, style: DrawingStyle, held: string[]): PageDeps {
  return {
    drawing: (part, dpi) => seenDrawingSvgs(part, st, style, true, dpi),
    allowed: learnPrinting,
    pdfPage: async (sha256, page, size, printing) => (await boxPicture(sha256, page, [0, 0, size[0], size[1]], printDpi(printing, size))).png,
    picture: async (p) => {
      if (p.media === "video/mp4") {
        const png = await filmFrame(p);
        return png ? { bytes: png, media: "image/png" } : null;
      }
      const bytes = pictureBytes(p.sha256);
      return bytes ? { bytes, media: p.media } : null;
    },
    hold: (bytes, media) => {
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: media }));
      held.push(url);
      return url;
    },
  };
}

/** Said where the print was made without a PDF that lay in the frame: its author does not allow printing it. */
export const refusedSaid = (names: readonly string[]) => `${names.length === 1 ? `${names[0]} was` : `${names.join(", ")} were`} left out of the print: ${NOT_ALLOWED.charAt(0).toLowerCase()}${NOT_ALLOWED.slice(1)}.`;

/** Prints a print frame, by its id: the system's dialog on its paper; `say` told what was left out, or why it could not be printed. */
export function usePrintFrame(store: EditorStore, say: (words: string) => void): (id: number) => Promise<void> {
  const busy = useRef(false);
  return useCallback(
    async (id: number) => {
      if (busy.current) return;
      const st = store.getState();
      const f = st.slides.find((x) => x.id === id);
      if (!f?.paper) return;
      busy.current = true;
      const held: string[] = [];
      try {
        const style = styleOf(st.docStyle);
        // (the faces whose letters its words carry, ready to be cut)
        await embeddableFacesReady();
        const page = await printPage(frameContents(st, f, style), f, pageDeps(st, style, held));
        if (page.refused.length) say(refusedSaid(page.refused));
        await showPageToPrinter(page.svg, paperPt(f.paper));
      } catch (e) {
        say(e instanceof SolidsNotDrawn ? "Printing failed: the molecules in 3D could not be drawn." : `Printing failed: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        // (kept while the dialog may still draw from them: lib/pdf/print `releasePicture`)
        for (const url of held) releasePicture(url);
        busy.current = false;
      }
    },
    [store, say],
  );
}
