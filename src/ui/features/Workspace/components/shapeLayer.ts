import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";

/** Where shapes lie: under the drawing and its fills (-0.05), over the pictures (Pictures2D's -0.3); each a little over the one before. */
export const SHAPES_Z = -0.2;
export const SHAPES_STEP = 1e-4;
/** A label's size in points, ACS 1996's, for drawings that do not say how large a point is. */
export const POINT_FALLBACK = NOMINAL_BOND_LENGTH / 14.4;
