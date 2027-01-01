/**
 * The words over the page's arrows as they are laid (./arrowWordsLaid), on a page that may hold molecules in 3D and sheets of text beside
 * them: how much room each of those takes is said here, for the app's pages. What only draws a flat drawing takes ./arrowWordsLaid itself.
 */
import type { Molecule3D } from "../store/types";
import { style3dOf } from "../style3dOf";
import { roomsTakenBy } from "./arrowWordsLaid";
import { magnifiedOf, solidOf, standingHeight } from "./molecule3d";
import { sheetRoom } from "./textSheets";

roomsTakenBy({
  sheet: (t) => sheetRoom(t),
  // (a molecule in 3D as far as it reaches however it is turned, so that no turn of it draws an arrow longer or shorter)
  molecule: (m) => {
    const r = standingHeight(solidOf(m as Molecule3D, style3dOf({}))) * magnifiedOf(m);
    return { x0: m.at.x - r, y0: m.at.y - r, x1: m.at.x + r, y1: m.at.y + r };
  },
});

export * from "./arrowWordsLaid";
