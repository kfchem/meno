/**
 * *Read as structure* (docs/PDF.md, *Stage 5*): the figure in a box drawn on
 * a PDF's page, or a picture cut out of one - its lines read by Meno, or,
 * where it is a picture, the picture traced and read by Meno, the plugin
 * chosen to read pictures offered by name where Meno reads nothing - or any
 * picture on the page, read as a structure - with a scheme's arrows, "+"
 * signs and words, where the figure has them - and put on the page beside
 * the PDF or the picture - clear of what lies there - as one step,
 * selected; the view taking it in where it lies out of view.
 */
import type { EditorStore } from "../store";
import type { PictureItem } from "../store/types";
import { styleOf } from "../../../../lib/chem/style";
import { conversationRooms, pageBoxes } from "../utils/freePlace";
import { placedBeside } from "../utils/figurePlaces";
import { doorFor } from "../parts/asked";
import { part } from "../parts/registry";

type Region = { x0: number; y0: number; x1: number; y1: number };

/** Where a figure is: its PDF, its page and its box there, in points from the page's top left; or a picture on the page, all of it. */
export type FigureSource = { sha256: string; page: number; box: [number, number, number, number] } | { picture: Pick<PictureItem, "sha256" | "media"> };

/** What the page around a picture takes, turned as it is. */
export function pictureRegion(p: Pick<PictureItem, "x" | "y" | "w" | "h" | "turn">): Region {
  const c = Math.abs(Math.cos(p.turn ?? 0));
  const s = Math.abs(Math.sin(p.turn ?? 0));
  const hw = (p.w * c + p.h * s) / 2;
  const hh = (p.w * s + p.h * c) / 2;
  return { x0: p.x - hw, x1: p.x + hw, y0: p.y - hh, y1: p.y + hh };
}

/**
 * A figure read and its structure put beside `region` - the PDF's or the
 * picture's - saying what it is doing, and why nothing came of it where
 * nothing did.
 */
export async function readStructure(
  store: EditorStore,
  source: FigureSource,
  region: Region,
  ui: { working: (what: string | null) => void; say: (why: string | null) => void; offer?: (what: string, run: () => void) => void },
  by?: "plugin",
): Promise<void> {
  ui.working(by === "plugin" ? "Reading the picture with the plugin…" : "picture" in source ? "Reading the picture…" : "Reading the figure…");
  ui.say(null);
  try {
    // (what reads them: there in the app; on its way in a page that is not Meno's, what was asked is done once it has come)
    const reads = part("pictureReading") ?? (await doorFor("pictureReading", store));
    if (!reads) return;
    const read = "picture" in source ? await reads.readPicture(source.picture, by) : await reads.readBox(source.sha256, source.page, source.box, ui.working, by);
    if ("none" in read) {
      ui.say(read.none);
      // (a picture Meno read nothing from: the plugin chosen to read pictures offered by name - run only when the chemist asks)
      if (read.plugin && by !== "plugin") ui.offer?.(`Read with ${read.plugin}`, () => void readStructure(store, source, region, ui, "plugin"));
      return;
    }
    const st = store.getState();
    // (clear of all there is on the page - structures, words, arrows, pictures, PDFs, sheets, molecules in 3D - and of conversations' frames, as what Open puts down is)
    const style = styleOf(st.docStyle);
    const placed = placedBeside(read, region, [...pageBoxes(st, style), ...conversationRooms(st)], style);
    // (selected and shown - the view moved to take it in, where the column or the view's edge hides it: modelSlice `putRead`)
    store.getState().putRead(placed.model, placed.scheme);
    // (structures left out for an atom with more bonds than it takes: said, with the rest placed)
    if (read.left) ui.say(read.left);
  } catch (e: unknown) {
    ui.say(`The figure could not be read: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    ui.working(null);
  }
}
