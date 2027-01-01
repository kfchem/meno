import type { EditorState } from "../store/types";
import { seenDrawingSvg } from "../exportMade";
import { rasterized } from "../copiedPng";
import type { Drawn } from "../store/types";
import { partTaken } from "../utils/partTaken";
import { bondsAmong } from "../utils/selection";
import { styleOf } from "../../../../lib/chem/style";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { toBase64 } from "../../../../lib/chem/svgFonts";
import { refText } from "../../../../lib/chem/reference";
import { inScope, seenId, type InScope, type Scope, type SeenKind } from "./scope";
import { DRAWN_ALONE, keptInScope, oneNamed, oneTaken, selecting } from "./oneThing";
import { READ_KIND, asSentence, theSaid } from "./said";
import type { LookAsked, Looked } from "./types";


/**
 * `look` (docs/CONVERSATIONS.md, *Meno's tools*; its entry in conversation/table): a picture of what lies in a conversation's frame, the picture
 * Export makes of those things selected - the same drawing, on the same path (fileActions `seenDrawingSvg`) - or of one thing in it alone,
 * as Export takes that thing (conversation/oneThing), so that a crowded frame is still read at a picture's size; with each atom's name
 * drawn beside it as its number where asked, as `read` names it.
 */

/** The kinds of thing a picture of the frame draws, as Export does; the rest are read, not seen. */
const PICTURED: readonly SeenKind[] = ["structure", "molecule", "arrow", "plus", "caption"];
const NOT_PICTURED: readonly SeenKind[] = ["picture", "text", "pdf", "set", "step"];

/** The most pixels along a picture's longer side: past it, its resolution is lowered to fit - what a model is given stays a size it takes whole. */
export const LOOK_SIDE = 1600;

/** What `look` says of the things in its scope a picture does not draw. */
const notDrawn = (scope: Scope) => `Lies ${"page" in scope ? "on the page" : "in the frame"}, not drawn in a picture: read it`;

/** The page with exactly what lies in the scope selected, and nothing pointed at: what Export takes of a selection (utils/partTaken). */
function selectingScope(state: EditorState, scope: Scope): { state: EditorState; s: InScope; shows: string[]; notShown: string[] } {
  const s = inScope(state, scope);
  const atoms = new Set(s.structure.flatMap((id) => s.structureAtoms.get(id) ?? []));
  const arrows = new Set(s.arrow);
  // (an arrow's words with it: two things, each selected)
  const captions = new Set([...s.caption, ...state.captions.filter((c) => c.arrow != null && arrows.has(c.arrow)).map((c) => c.id)]);
  return {
    state: selecting(state, { sel: { atoms, bonds: bondsAmong(state.model, atoms) }, sel3d: new Set(s.molecule), selArrows: arrows, selPluses: new Set(s.plus), selCaptions: captions, selPushes: new Set(s.orbitals) }),
    s,
    shows: [...PICTURED.flatMap((k) => s[k].map((id) => seenId(k, id))), ...s.orbitals.map((id) => refText({ thing: "relation", id }))],
    notShown: NOT_PICTURED.flatMap((k) => s[k].map((id) => seenId(k, id))),
  };
}

/** Said where a look has nothing to draw: what lies there is read, not seen (`more`), or nothing lies there. */
const nothingDrawn = (scope: Scope, more: boolean) =>
  "page" in scope
    ? more ? "Nothing on the page is drawn in a picture: read what lies there" : "Nothing lies on the page"
    : more ? "Nothing in the frame is drawn in a picture: read what lies there" : "Nothing lies inside the frame";

/** What a look draws: the part Export takes, the things it shows, and those of the frame - or of the one thing - it does not draw; or why there is none. */
function lookPart(state: EditorState, scope: Scope, id: string | undefined): { part: Drawn; shows: string[]; notShown: string[] } | { why: string } {
  if (id === undefined) {
    const { state: chosen, s, shows, notShown } = selectingScope(state, scope);
    const taken = shows.length ? partTaken(chosen) : null;
    // (of what Export takes along with it - a "+" beside a structure, words of a structure's own - only what lies in the frame)
    return taken ? { part: keptInScope(taken.part, state, s), shows, notShown } : { why: nothingDrawn(scope, notShown.length > 0) };
  }
  // (one thing alone: what Export takes of it, and of what goes with it what lies in the frame)
  const s = inScope(state, scope);
  const named = oneNamed(state, s, id);
  if ("why" in named) return named;
  if (!DRAWN_ALONE.includes(named.kind)) return { why: `${asSentence(READ_KIND[named.kind])} is not drawn in a picture: read it` };
  const one = oneTaken(state, s, named);
  return one ?? { why: `${asSentence(theSaid(named.kind))} holds nothing drawn in a picture: read it` };
}

/**
 * The picture of a scope - or of one thing in it, by its name (`asked.id`) - as an SVG, Export's, with each atom's name where
 * `asked.names`; and the things it shows; or why there is none.
 */
export async function lookSvg(state: EditorState, scope: Scope, asked: LookAsked): Promise<{ svg: string; shows: string[]; notShown: string[] } | { why: string }> {
  const made = lookPart(state, scope, asked.id);
  if ("why" in made) return made;
  // (made a bitmap of: its letters drawn, as a copied picture's are - lib/chem/svgOutlines)
  const svg = await seenDrawingSvg(made.part, asked.names ? { ...state, names: true } : state, styleOf(state.docStyle), "drawn");
  return { svg, shows: made.shows, notShown: made.notShown };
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

/** The drawing on a white ground: the page's, without which black lines are lost where a picture is shown on black. */
const onWhite = (svg: string): string =>
  svg.replace(/<svg\b[^>]*>/, (root) => {
    const [x, y, width, height] = (/viewBox="([^"]+)"/.exec(root)?.[1] ?? "0 0 0 0").trim().split(/[\s,]+/);
    return `${root}<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#ffffff"/>`;
  });

/** A PNG's size in pixels, from its header. */
function pngSize(png: Uint8Array): { width: number; height: number } {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return png.byteLength >= 24 ? { width: v.getUint32(16), height: v.getUint32(20) } : { width: 0, height: 0 };
}

/**
 * `look` on the page as it is (`state`): the picture of its scope - or of one thing in it - drawn as a PNG (`draw`: picture `rasterized`, as a copied
 * picture is drawn), and the answer said with it.
 */
export async function lookAt(state: EditorState, scope: Scope, asked: LookAsked, draw: (svg: string, dpi: number) => Promise<{ png: Uint8Array } | null> = rasterized): Promise<Looked> {
  let made: Awaited<ReturnType<typeof lookSvg>>;
  try {
    made = await lookSvg(state, scope, asked);
  } catch (e) {
    return { ok: false, why: `No picture was made: ${e instanceof Error ? e.message : String(e)}` };
  }
  if ("why" in made) return { ok: false, why: made.why };
  const size = svgSize(made.svg);
  const png = await draw(onWhite(made.svg), lookDpi(size.width, size.height, useAppSettings.getState().pictures.dpi)).catch(() => null);
  if (!png) return { ok: false, why: "No picture was made: there is no page here to draw one on" };
  const { width, height } = pngSize(png.png);
  return {
    ok: true,
    answer: {
      // (of one thing: by its own name, the first it shows)
      picture: `A picture of ${asked.id === undefined ? ("page" in scope ? "the page" : "the frame") : made.shows[0]}, ${width} by ${height} pixels, as Export draws it`,
      shows: made.shows,
      ...(made.notShown.length ? { notShown: { ids: made.notShown, why: notDrawn(scope) } } : {}),
      ...(asked.names ? { names: "Each atom's name is drawn beside it as its number, in blue-green: 12 is atom:12" } : {}),
    },
    picture: { type: "image/png", data: toBase64(png.png), width, height },
    things: made.shows,
  };
}
