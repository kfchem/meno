/**
 * What drawing takes of the app's settings, apart from their store and file: how Settings has molecules in 3D look and turn, the
 * colour sets, and the drawing style a new page is made in. The store (./appSettings) says where they are read as it loads; where it is
 * not there - a worker, a drawing only shown - they are Meno's own, as the store's are until it is changed.
 */
import { DEFAULT_COLOURS } from "../chem/palette";
import { DEFAULT_STYLE_CHOICE } from "../chem/style";
import { DEFAULT_STYLE_3D_CHOICE } from "../chem/style3d";
import type { AppSettings } from "./appSettings";

export type DrawnBy = Readonly<Pick<AppSettings, "style3d" | "colours" | "drawingStyle">>;

const OWN: DrawnBy = { style3d: DEFAULT_STYLE_3D_CHOICE, colours: DEFAULT_COLOURS, drawingStyle: DEFAULT_STYLE_CHOICE };
let read: () => DrawnBy = () => OWN;

/** The settings a drawing is made by, as they are now. */
export const drawnBy = (): DrawnBy => read();

/** Says where the settings a drawing is made by are read (./appSettings). */
export function readDrawnBy(from: () => DrawnBy): void {
  read = from;
}
