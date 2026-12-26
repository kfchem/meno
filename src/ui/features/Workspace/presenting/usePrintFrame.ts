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
import { embeddableFacesReady } from "../../../fonts/embeddableFaces";
import { seenDrawingSvgs } from "../fileActions";
import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { pictureShown } from "../utils/pictureShown";
import { paperPt } from "./printFrames";
import { frameContents, printPage, type PageDeps, type PrintPage } from "./printPage";

/** What the print document is made with in the app: the page as it is, and each address it holds kept in `held`. */
export function pageDeps(st: EditorState, style: DrawingStyle, held: string[]): PageDeps {
  return {
    drawing: (part, dpi) => seenDrawingSvgs(part, st, style, true, dpi),
    allowed: learnPrinting,
    pdfPage: async (sha256, page, size, printing) => (await boxPicture(sha256, page, [0, 0, size[0], size[1]], printDpi(printing, size))).png,
    picture: pictureShown,
    hold: (bytes, media) => {
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: media }));
      held.push(url);
      return url;
    },
  };
}

/** Said where the print was made without a PDF that lay in the frame: its author does not allow printing it. */
export const refusedSaid = (names: readonly string[]) => `${names.length === 1 ? `${names[0]} was` : `${names.join(", ")} were`} left out of the print: ${NOT_ALLOWED.charAt(0).toLowerCase()}${NOT_ALLOWED.slice(1)}.`;

/** What a print was made without, in a line: the PDFs that may not be printed, and the pictures whose image cannot be had (`PrintPage.missing`: "a picture", "2 films"). Null where nothing was. */
export function leftOutOfPrint({ refused, missing }: Pick<PrintPage, "refused" | "missing">): string | null {
  const said = refused.length ? [refusedSaid(refused)] : [];
  if (missing.length) {
    const names = missing.join(" and ");
    const one = missing.length === 1 && !/^\d/.test(names);
    said.push(`${names.charAt(0).toUpperCase()}${names.slice(1)} ${one ? "was" : "were"} left out of the print: ${one ? "it" : "they"} could not be read.`);
  }
  return said.length ? said.join(" ") : null;
}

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
        const left = leftOutOfPrint(page);
        if (left) say(left);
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
