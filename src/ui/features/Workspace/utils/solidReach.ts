import { solidsBounds, type SolidMark } from "../../../../lib/chem/layout2d";
import type { Style3D } from "../../../../lib/chem/style3d";
import type { Carried3D } from "../store/types";
import { pictureMarks } from "./molecule3d";
import { pictureSurface } from "./surfaceMesh";

export type Bounds = { min: { x: number; y: number }; max: { x: number; y: number } };

/**
 * How far a molecule in 3D reaches in a picture, seen straight from above:
 * its balls and sticks (`marks`, its `pictureMarks`, where they are made
 * already) and the surface it shows - none where it draws nothing.
 */
export function solidReach(m: Carried3D, style: Style3D, marks?: readonly SolidMark[]): Bounds | null {
  return unionOf(solidsBounds(marks ?? pictureMarks(m, style)), pictureSurface(m, style)?.bounds ?? null);
}

/** Two boxes as one, either of which may be none. */
export function unionOf(a: Bounds | null, b: Bounds | null): Bounds | null {
  if (!a || !b) return a ?? b;
  return { min: { x: Math.min(a.min.x, b.min.x), y: Math.min(a.min.y, b.min.y) }, max: { x: Math.max(a.max.x, b.max.x), y: Math.max(a.max.y, b.max.y) } };
}
