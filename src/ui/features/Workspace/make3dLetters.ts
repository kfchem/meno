/**
 * The letters "3D" - the icon of making a 3D structure, as a chemist writes
 * it (docs/LOOK.md, *Icons*) - as the right-click menu's icon draws them
 * (menuIcons `MENU_ICONS.make3d`) and the page's 3D button of a selection
 * (pageGl/icons, components/Make3dButton2D): one set of numbers both read,
 * on a box `box` units square, in the app's own face.
 */
import { IBM_PLEX_SANS } from "../../../lib/chem/fonts/ibmPlexSans";

export const MAKE3D_LETTERS = {
  text: "3D",
  /** The box they are drawn on, units square. */
  box: 20,
  /** Their middle across, and their baseline, in the box's units from its top left. */
  x: 10,
  baseline: 14.4,
  /** Their size, in the box's units. */
  size: 10.5,
  weight: 700,
  /** Their spacing, in the box's units. */
  letterSpacing: 0,
} as const;

/**
 * How far below the box's middle the middle of the letters' capitals
 * stands, as a share of the box: what a button that shows them centred
 * moves them up by.
 */
export function make3dLettersLow(): number {
  const L = MAKE3D_LETTERS;
  const capMiddle = L.baseline - ((IBM_PLEX_SANS.capHeight / IBM_PLEX_SANS.unitsPerEm) * L.size) / 2;
  return (capMiddle - L.box / 2) / L.box;
}
