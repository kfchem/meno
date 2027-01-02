import { ALPHA, COLORS } from "../../../theme/colors";
import { easeOut } from "../../../theme/motion";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { ATOM_HOVER_RING_RADIUS_RATIO } from "../constants";
import { PAGE_PX } from "../utils/pageScale";

/** How strongly what is selected is shaded, against the hover highlight's. */
export const SHADE = 0.45;

/**
 * The highlight laid over the white page at `alpha`, as one opaque colour:
 * where an atom's shading meets its bonds' it is no darker than elsewhere.
 */
export function overWhite(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(255 + (c - 255) * alpha);
  const [r, g, b] = [mix((n >> 16) & 255), mix((n >> 8) & 255), mix(n & 255)];
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/** What is selected is shaded in this: the highlight, lightly, opaque. */
export const SELECTION_SHADE = overWhite(COLORS.highlight, ALPHA.highlight * SHADE);

/**
 * A selected part's shade's size, as a share of a bond's length: an atom's
 * disc's radius, and a bond's band's width against that radius - the one
 * measure for the canvas's selection (SelectionShade2D) and a structure
 * picked from a PDF (components/pdfMarks), so the two cannot drift.
 */
export const DISC_OF_BOND = ATOM_HOVER_RING_RADIUS_RATIO;
export const BAND_OF_DISC = 1.1;
/** An atom's disc's radius on the page. */
export const DISC = DISC_OF_BOND * NOMINAL_BOND_LENGTH;
/** How round running text lit is where it starts and ends, as a share of its line's height. */
export const LINE_ENDS = 0.2;
/** How round a light's corners are, on the page: as the frame of the menu a right click opens (`rounded-md`), 6 of the page's pixels (the maintainer, 2027-01-02). */
export const CORNER = 6 * PAGE_PX;
/**
 * The one rule of a light's corners - of pointing, holding and choosing,
 * whatever it lies over (./roundLight draws it): `most`, a menu's frame's
 * (`CORNER`), and at most half the shorter side of what is lit, `share`,
 * so that a very low one ends in half circles. A light along a line is as
 * low as the line is thin: its ends are round by the same rule.
 */
export const lightCorner = (w: number, h: number, most = CORNER, share = 0.5): number => Math.max(0, Math.min(most, share * w, share * h));
/**
 * A bond's round end where its atom is not shaded - a bond selected
 * without its atoms - as a share of an atom's disc's radius: a disc as wide
 * as the band, so that the band ends in a half circle (the maintainer,
 * 2026-12-11: never a square end).
 */
export const END_OF_DISC = BAND_OF_DISC / 2;

/** Where the selection's discs and bands lie: under the drawing, a disc over a band - another shade (a conversation's change lit) under both. */
export const SELECTION_DEPTH = { disc: -0.04, band: -0.045 } as const;

/** A structure of a PDF under the pointer, not picked, is shaded as a selection is, at half its strength; picked and under the pointer, a little more than picked. */
export const POINTED_SHADE = overWhite(COLORS.highlight, ALPHA.highlight * SHADE * 0.5);
export const PICKED_POINTED_SHADE = overWhite(COLORS.highlight, ALPHA.highlight * SHADE * 1.3);

/**
 * How long an atom's shade takes to spread from it, the atom clicked - and
 * to draw back into it, the click taken back by a double-click's second
 * (docs/EDITOR-2D.md, *How it is worked*), in ms.
 */
export const SPREAD_MS = 160;
export const DRAW_BACK_MS = 140;

/** How far an atom's shade has spread, `t` ms after it was clicked - or drawn back, taken back: 0 to 1. */
export function clickSpread(t: number, back: boolean): number {
  return back ? 1 - easeOut(Math.min(1, Math.max(0, t / DRAW_BACK_MS))) : easeOut(Math.min(1, Math.max(0, t / SPREAD_MS)));
}
