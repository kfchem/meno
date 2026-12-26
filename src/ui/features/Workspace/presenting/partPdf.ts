/**
 * Export's PDF of what is selected (docs/FILE-IO.md, *Save and Export*): one
 * page, exactly as large as it is on the page - or as much smaller as the
 * width asked for makes it (lib/picture/askedWidth) - with nothing of a
 * slide's or a paper's. What is on it is found and drawn as a print frame's
 * is (./printPage), and the file written as the slides' is
 * (lib/pdf/drawnPages): lines as lines, words as words, the pages of PDFs
 * among it as their authors allow printing them.
 */
import type { DrawingStyle } from "../../../../lib/chem/style";
import { pdfOfPages, type PagesDeps } from "../../../../lib/pdf/drawnPages";
import { factorFor, mmOfPx, type PictureDrawn } from "../../../../lib/picture/askedWidth";
import { pictureDrawn, type PictureState } from "../fileActions";
import type { Drawn } from "../store/types";
import type { Box } from "../utils/extent";
import { draws, named, pagesShown, printPage, type PageDeps } from "./printPage";
import { leftOutWords, titleOf } from "./slidesPdf";

/** The resolution molecules in 3D are drawn at, in dots to the inch of the PDF's page. */
export const PART_DPI = 600;

/** The whole page of the workspace: a frame every page of a PDF lies in. */
const EVERYWHERE = { x: 0, y: 0, w: Infinity, h: Infinity };

/** How a part of the page is drawn as a PDF (`pictureDrawn`), as large as its drawing and the pages of the PDFs in it that may be printed reach; and its box on the page, in the page's units. */
export async function partDrawn(part: Drawn, aromatic: PictureState, style: DrawingStyle, allowed: PageDeps["allowed"]): Promise<PictureDrawn & { box: Box }> {
  const d = await pictureDrawn(part, aromatic, style);
  const boxes = [d.box];
  for (const p of part.pdfs ?? [])
    if ((await allowed(p.sha256)) !== "no") for (const { sheet: s } of pagesShown(p, EVERYWHERE)) boxes.push({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, y0: s.y - s.h / 2, y1: s.y + s.h / 2 });
  const box = { x0: Math.min(...boxes.map((b) => b.x0)), x1: Math.max(...boxes.map((b) => b.x1)), y0: Math.min(...boxes.map((b) => b.y0)), y1: Math.max(...boxes.map((b) => b.y1)) };
  const px = d.width / (d.box.x1 - d.box.x0);
  return { ...d, box, width: (box.x1 - box.x0) * px, height: (box.y1 - box.y0) * px };
}

/** The PDF of a part of the page, asked for `wide` as so many millimetres, or its own size; and what is to be said of what is not in it, or drawn otherwise. */
export async function partPdf(part: Drawn, aromatic: PictureState, style: DrawingStyle, wide: number | null, deps: PageDeps & PagesDeps, path: string): Promise<{ bytes: Uint8Array; said: string | null }> {
  const { box, width, height } = await partDrawn(part, aromatic, style, deps.allowed);
  const factor = factorFor(wide, mmOfPx(width));
  const pt = (px: number) => (px * factor * 72) / 96;
  const { pictures = [], pdfs = [], ...drawing } = part;
  const page = await printPage(
    { part: draws(drawing) ? drawing : null, pictures, pdfs },
    { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, w: box.x1 - box.x0, h: box.y1 - box.y0 },
    deps,
    [pt(width), pt(height)],
    PART_DPI * factor,
  );
  const { bytes, notCarried } = await pdfOfPages([page.svg], deps, titleOf(path));
  // (what has no form on paper yet, as of a slide: ./notDrawn)
  const notDrawn = [...named([...(part.sheets ?? []).map(() => ["a text", "texts"] as const), ...(part.flow?.steps.length ? [["a workflow", "workflows"] as const] : [])]), ...page.missing];
  return { bytes, said: leftOutWords({ notDrawn, refused: page.refused, notCarried }) };
}
