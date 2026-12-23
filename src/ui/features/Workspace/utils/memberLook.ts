/**
 * The style a structure is drawn in that is one of several superposed (docs/WORKSPACE.md, *Superposition*): the page's own, with its
 * carbons and its ribbon in the structure's colour. The other elements keep theirs, so that the chemistry is still read; and nothing but
 * colours differs from the look the molecule has by itself. The page, a picture and a film all draw it by this.
 */
import * as THREE from "three";
import type { Style3D } from "../../../../lib/chem/style3d";
import type { Molecule3D } from "../store/types";

/** Each style made, by the page's style and the colour: the same one each time, as the page's is (what is drawn is made anew where it changes). */
const made = new WeakMap<Style3D, Map<string, Style3D>>();

/** The page's style each was made from. */
const madeOf = new WeakMap<Style3D, Style3D>();
/** The style whose shapes a style's are - every radius, what is left out, what is a ribbon: a structure's own is the page's in all but colour, so what is worked out of the one holds for the other. */
export const shapedBy = (style: Style3D): Style3D => madeOf.get(style) ?? style;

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
    madeOf.set(own, style);
  }
  return own;
}

/**
 * `colour` (`#rrggbb`) as it is seen drawn paler, `strength` of it over the white page: how a render shows a structure told apart by
 * paleness, whose light goes through nothing it draws (docs/RENDER.md) - on the page it is seen through (./paleMaterial).
 */
export function paled(colour: string, strength: number): string {
  const n = parseInt(colour.slice(1), 16);
  return `#${[16, 8, 0].map((k) => Math.round(255 - strength * (255 - ((n >> k) & 255))).toString(16).padStart(2, "0")).join("")}`;
}

/** The same of points' colours, each three numbers of light (linear RGB), as a ribbon's are: changed where they stand. */
export function paledPoints(colours: Float32Array, strength: number): void {
  const c = new THREE.Color();
  const white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < colours.length; i += 3) c.fromArray(colours, i).convertLinearToSRGB().lerp(white, 1 - strength).convertSRGBToLinear().toArray(colours, i);
}
