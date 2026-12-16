import type { EditorState } from "../store/types";
import { seenDrawingSvg } from "../fileActions";
import { rasterized } from "../picture";
import { partTaken } from "../utils/partTaken";
import { bondsAmong } from "../utils/selection";
import { embeddableFacesReady } from "../../../fonts/embeddableFaces";
import { styleOf } from "../../../../lib/chem/style";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { toBase64 } from "../../../../lib/chem/svgFonts";
import { inScope, seenId, type Scope, type SeenKind } from "./scope";
import type { Looked } from "./types";


/**
 * `look` (docs/CONVERSATIONS.md, *Meno's tools*; its entry in conversation/table): a picture of what lies in a conversation's frame, the picture
 * Export makes of those things selected - the same drawing, on the same path (fileActions `seenDrawingSvg`) - with each atom's name
 * drawn beside it as its number where asked, as `read` names it.
 */

/** The kinds of thing a picture of the frame draws, as Export does; the rest are read, not seen. */
const PICTURED: readonly SeenKind[] = ["structure", "molecule", "arrow", "plus", "caption"];
const NOT_PICTURED: readonly SeenKind[] = ["picture", "text", "pdf", "set", "step"];

/** The most pixels along a picture's longer side: past it, its resolution is lowered to fit - what a model is given stays a size it takes whole. */
export const LOOK_SIDE = 1600;

/** What `look` says of the things in the frame a picture does not draw. */
export const NOT_DRAWN = "Lies in the frame, not drawn in a picture: read it";

/** The page with exactly what lies in the scope selected, and nothing pointed at: what Export takes of a selection (utils/partTaken). */
function selectingScope(state: EditorState, scope: Scope): { state: EditorState; shows: string[]; notShown: string[] } {
  const s = inScope(state, scope);
  const atoms = new Set(s.structure.flatMap((id) => s.structureAtoms.get(id) ?? []));
  const arrows = new Set(s.arrow);
  // (an arrow's words with it: two things, each selected)
  const captions = new Set([...s.caption, ...state.captions.filter((c) => c.arrow != null && arrows.has(c.arrow)).map((c) => c.id)]);
  const none = new Set<number>();
  return {
    state: {
      ...state,
      sel: { atoms, bonds: bondsAmong(state.model, atoms) },
      sel3d: new Set(s.molecule),
      selArrows: arrows,
      selPluses: new Set(s.plus),
      selCaptions: captions,
      selPictures: none,
      selPdfs: none,
      selPdfPage: null,
      selTexts: none,
      selSlides: none,
      selShapes: none,
      selInks: none,
      selCycles: none,
      selConversations: none,
      selFlow: { sets: none, steps: none },
      hovered: { atomId: null, bondId: null },
      hovered3d: null,
    },
    shows: PICTURED.flatMap((k) => s[k].map((id) => seenId(k, id))),
    notShown: NOT_PICTURED.flatMap((k) => s[k].map((id) => seenId(k, id))),
  };
}

/** The picture of a scope as an SVG, Export's - with each atom's name, where `names` - and the things it shows; or why there is none. */
export async function lookSvg(state: EditorState, scope: Scope, names: boolean): Promise<{ svg: string; shows: string[]; notShown: string[] } | { why: string }> {
  const { state: selecting, shows, notShown } = selectingScope(state, scope);
  const taken = shows.length ? partTaken(selecting) : null;
  if (!taken) return { why: notShown.length ? "Nothing in the frame is drawn in a picture: read what lies there" : "Nothing lies inside the frame" };
  // (the faces it carries the letters of, ready, as Export has them)
  await embeddableFacesReady();
  const svg = await seenDrawingSvg(taken.part, names ? { ...state, names: true } : state, styleOf(state.docStyle), true);
  return { svg, shows, notShown };
}

/**
 * The resolution a picture `width` by `height` CSS pixels is drawn at to look at: `dpi` - a copied picture's, as Settings says - or
 * lower to keep its longer side to `LOOK_SIDE`.
 */
export const lookDpi = (width: number, height: number, dpi: number) => Math.max(1, Math.min(dpi, Math.floor((LOOK_SIDE * 96) / Math.max(width, height, 1))));

/** The size an SVG says it is, in CSS pixels. */
function svgSize(svg: string): { width: number; height: number } {
  const head = /<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
  const attr = (name: string) => Number(new RegExp(` ${name}="([^"]+)"`).exec(head)?.[1]) || 1;
  return { width: attr("width"), height: attr("height") };
}

/** A PNG's size in pixels, from its header. */
function pngSize(png: Uint8Array): { width: number; height: number } {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return png.byteLength >= 24 ? { width: v.getUint32(16), height: v.getUint32(20) } : { width: 0, height: 0 };
}

/**
 * `look` on the page as it is (`state`): the picture of its scope drawn as a PNG (`draw`: picture `rasterized`, as a copied
 * picture is drawn), and the answer said with it.
 */
export async function lookAt(state: EditorState, scope: Scope, names: boolean, draw: (svg: string, dpi: number) => Promise<{ png: Uint8Array } | null> = rasterized): Promise<Looked> {
  let made: Awaited<ReturnType<typeof lookSvg>>;
  try {
    made = await lookSvg(state, scope, names);
  } catch (e) {
    return { ok: false, why: `No picture was made: ${e instanceof Error ? e.message : String(e)}` };
  }
  if ("why" in made) return { ok: false, why: made.why };
  const size = svgSize(made.svg);
  const png = await draw(made.svg, lookDpi(size.width, size.height, useAppSettings.getState().pictures.dpi)).catch(() => null);
  if (!png) return { ok: false, why: "No picture was made: there is no page here to draw one on" };
  const { width, height } = pngSize(png.png);
  return {
    ok: true,
    answer: {
      picture: `A picture of the frame, ${width} by ${height} pixels, as Export draws it`,
      shows: made.shows,
      ...(made.notShown.length ? { notShown: { ids: made.notShown, why: NOT_DRAWN } } : {}),
      ...(names ? { names: "Each atom's name is drawn beside it as its number, in blue-green: 12 is atom:12" } : {}),
    },
    picture: { type: "image/png", data: toBase64(png.png), width, height },
    things: made.shows,
  };
}
