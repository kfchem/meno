/**
 * Where the chip of a structure's properties stands (docs/WORKSPACE.md, *Properties under a structure*): under the structure and what
 * hangs under it. Said once, for the chip as it is drawn (components/PropertyChips2D) and for what is put down clear of it (./freePlace).
 */
import { drawnBox } from "../../../../utils/importers";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { CHIP, rowsMeasured } from "../pageGl/chips";
import type { Caption, Model } from "../store/types";
import type { Box } from "./extent";
import { FRAMES_CHIP_GAP } from "./molecule3d";
import { PAGE_PX } from "./pageScale";
import { propertiesReader, type PropertiesChip } from "./propertiesSaid";
import { captionBox } from "./thingBoxes";

type Page = { model: Model; captions?: readonly Caption[] };

/** The atom that says `chip`, and from it to the middle of the chip's top: so the chip is carried with the atom, as one with its structure. */
export function propertiesFoot({ model, captions = [] }: Page, chip: PropertiesChip, style: DrawingStyle): { at: Model["atoms"][number]; foot: { x: number; y: number } } {
  const atoms = chip.at.map((i) => model.atoms[i]);
  const ids = new Set(atoms.map((a) => a.id));
  const own = atoms.find((a) => a.id === chip.atom)!;
  const box = drawnBox({ atoms, bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) });
  const opts = editorLayoutOptions(style);
  // (its number and words under it; and its stack's chip, one line, where it is a record of one)
  const under = captions.flatMap((c) => (c.of && "atom" in c.of && ids.has(c.of.atom) && c.y < box.minY ? [captionBox(c, opts).y0] : []));
  const stack = own.stack && !own.stack.spread ? (FRAMES_CHIP_GAP + 2 * (CHIP.border + CHIP.pad) + CHIP.line) * PAGE_PX : 0;
  return { at: own, foot: { x: (box.minX + box.maxX) / 2 - own.x, y: Math.min(box.minY - stack, ...under) - FRAMES_CHIP_GAP * PAGE_PX - own.y } };
}

/** The numbers as last read, for a page asked about again with its structures as they were. */
const read = propertiesReader();

/** The box of each chip of properties on `page`, as wide and as tall as its rows make it; none where no structure shows them. */
export function propertiesBoxes(page: Page, style: DrawingStyle): Box[] {
  if (!page.model.atoms.some((a) => a.propertiesShown)) return [];
  return read(page.model).map((chip) => {
    const { at, foot } = propertiesFoot(page, chip, style);
    const { width, height } = rowsMeasured(chip.rows);
    const [x, y, half] = [at.x + foot.x, at.y + foot.y, (width * PAGE_PX) / 2];
    return { x0: x - half, x1: x + half, y0: y - height * PAGE_PX, y1: y };
  });
}
