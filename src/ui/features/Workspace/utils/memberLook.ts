/**
 * The style a structure is drawn in that is one of several superposed (docs/WORKSPACE.md, *Superposition*): the page's own, with its
 * carbons and its ribbon in the structure's colour. The other elements keep theirs, so that the chemistry is still read; and nothing but
 * colours differs from the look the molecule has by itself. The page, a picture and a film all draw it by this.
 */
import type { Style3D } from "../../../../lib/chem/style3d";
import type { Molecule3D } from "../store/types";

/** Each style made, by the page's style and the colour: the same one each time, as the page's is (what is drawn is made anew where it changes). */
const made = new WeakMap<Style3D, Map<string, Style3D>>();

/** The style `m` is drawn in: `style`, but for one of several superposed that are told apart by colour, in its own. */
export function memberStyle(style: Style3D, m: Pick<Molecule3D, "superposed">): Style3D {
  const { superposed: s } = m;
  if (!s || s.pale) return style;
  let by = made.get(style);
  if (!by) made.set(style, (by = new Map()));
  let own = by.get(s.colour);
  if (!own) {
    const inColour = (look: Style3D["primary"]) => ({ ...look, colours: { ...look.colours, C: s.colour } });
    own = { ...style, primary: inColour(style.primary), secondary: inColour(style.secondary), ribbonColours: s.colour as `#${string}` };
    by.set(s.colour, own);
  }
  return own;
}
