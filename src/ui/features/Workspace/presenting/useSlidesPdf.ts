/**
 * *Slides as PDF…*, on a slide's menu and on the save icon's: where to write
 * it asked first, then the slides made a PDF (./slidesPdf) and written. One
 * at a time: asked for again while one is being made, it does nothing.
 */
import { useCallback, useRef } from "react";
import { SolidsNotDrawn } from "../../../../lib/chem/layout2d";
import { DEFAULT_LABEL_FAMILY, type Cut } from "../../../../lib/chem/labelFonts";
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { takenBeside, withEnding } from "../../../../lib/io/beside";
import { writeDocument } from "../../../../lib/io/writeDocument";
import type { FontFile } from "../../../../lib/pdf/drawnFonts";
import type { PageImage, PagesDeps } from "../../../../lib/pdf/drawnPages";
import { plainJpeg } from "../../../../lib/picture/jpegParts";
import { cutName, cutRead, FALLBACK_TYPEFACE, readFont, typefaceRead, useLabelFonts } from "../../../fonts/typefaces";
import { BOLD, ITALIC_SLANT } from "../components/textBatch";
import { exists, saveDialog } from "../fileActions";
import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import type { PageDeps } from "./printPage";
import { slideDrawing, slidesPdf, suggestedPdfPath } from "./slidesPdf";
import { pageDeps } from "./usePrintFrame";

/** The file the canvas draws a typeface's letters from - its own bold, italic or both, asked for `as` those: null where it draws them from the default one's, or has none of its own so. */
export async function fontOf(family: string, as: Cut = {}): Promise<FontFile | null> {
  await typefaceRead(family);
  const { state } = useLabelFonts.getState();
  if (state[family] !== "ready") {
    if (!as.bold && !as.italic && (family === DEFAULT_LABEL_FAMILY || family === FALLBACK_TYPEFACE)) throw new Error("the letters of the words could not be read");
    return null;
  }
  if (as.bold || as.italic) {
    await cutRead(family, as);
    const name = cutName(family, as);
    return useLabelFonts.getState().state[name] === "ready" ? fileAt(useLabelFonts.getState().urls[name]) : null;
  }
  return fileAt(useLabelFonts.getState().urls[family]);
}

/** The font file held at an address. */
async function fileAt(url: string): Promise<FontFile> {
  const buffer = await (await fetch(url)).arrayBuffer();
  return { bytes: new Uint8Array(buffer), read: async () => (await readFont(buffer)) as never };
}

/** An image's pixels as the window shows it: turned as its camera said, its colours the screen's. */
async function pixelsOf(bytes: Uint8Array, media: string): Promise<PageImage> {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: media }), { premultiplyAlpha: "none" });
  const { width, height } = bitmap;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("a picture could not be drawn");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { width, height, rgba: ctx.getImageData(0, 0, width, height).data };
}

/** What a PDF of the page is made with in the app: the slides', or - its drawing drawn as Export draws it (`drawing`) - what is exported (./partPdf). */
export function pdfDeps(st: EditorState, style: DrawingStyle, drawing: PageDeps["drawing"] = slideDrawing(st, style)): PageDeps & PagesDeps {
  // (each image once, by the bytes it is: a picture on ten slides is in the file once)
  const held = new Map<string, { bytes: Uint8Array; media: string }>();
  const names = new Map<Uint8Array, string>();
  return {
    ...pageDeps(st, style, []),
    drawing,
    hold: (bytes, media) => {
      const name = names.get(bytes) ?? `held:${names.size}`;
      names.set(bytes, name);
      held.set(name, { bytes, media });
      return name;
    },
    font: fontOf,
    image: async (href) => {
      const own = held.get(href);
      const { bytes, media } = own ?? { bytes: new Uint8Array(await (await fetch(href)).arrayBuffer()), media: "image/png" };
      return (media === "image/jpeg" && plainJpeg(bytes)) || pixelsOf(bytes, media);
    },
    bold: parseFloat(BOLD) / 100,
    slant: ITALIC_SLANT,
  };
}

/** Writes the slides to a PDF the chemist names; `say` told what was left out, or why there is none, and `working` that it is being made. */
export function useSlidesPdf(store: EditorStore, say: (words: string) => void, working: (words: string | null) => void, sayFailed?: (at: string, words: string) => void, works?: (at: string) => void): () => Promise<void> {
  const busy = useRef(false);
  return useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const st = store.getState();
      const taken = st.openedName ? await takenBeside(withEnding(st.openedName, "pdf"), (p) => exists(p)) : undefined;
      const picked = await saveDialog({ title: "Slides as PDF", defaultPath: suggestedPdfPath(st, taken), filters: [{ name: "PDF", extensions: ["pdf"] }] });
      if (!picked) return;
      const path = picked.toLowerCase().endsWith(".pdf") ? picked : `${picked}.pdf`;
      working("Making the PDF…");
      // (the page as it is once the place is chosen)
      const now = store.getState();
      const style = styleOf(now.docStyle);
      const { bytes, said } = await slidesPdf(now, style, pdfDeps(now, style), path);
      await writeDocument(path, bytes);
      works?.("slides");
      if (said) say(said);
    } catch (e) {
      const why = e instanceof SolidsNotDrawn ? "No PDF was made: the molecules in 3D could not be drawn." : `No PDF was made: ${e instanceof Error ? e.message : String(e)}`;
      if (sayFailed) sayFailed("slides", why);
      else say(why);
    } finally {
      working(null);
      busy.current = false;
    }
  }, [store, say, working, sayFailed, works]);
}
