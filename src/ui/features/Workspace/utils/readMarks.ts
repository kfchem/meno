/**
 * The marks of parts read from a figure that are still as they were read
 * (docs/PDF.md, *Read from a figure*): a part changed loses its mark, and
 * only that part. Pure, of the drawing alone, so that the workflow's flow
 * can ask it as the canvas does (utils/figures re-exports both).
 */
import { orderSaid } from "../../../../lib/chem/perception/graph";
import type { Bond, Model } from "../store/types";
import { atomAs } from "./atomAs";
import { ARRANGED, arrangementAs } from "./arrangement";
import { LABEL, labelsAs } from "./labelMarks";
import { besideInLine, ON_ANOTHER, ON_ANOTHER_SAID, UNWEDGED, UNWEDGED_SAID } from "./layoutMarks";
import { lyingOnAnother } from "./onEachOther";

/** A bond's order, wedge, narrow end and look: what its mark stays while. */
export function bondAs(b: Pick<Bond, "a" | "b" | "order" | "quadruple" | "stereo" | "narrow" | "display">): string {
  // (its narrow end by which end it is, not by id: a bond pasted is still as it was read)
  const narrow = b.narrow === b.a ? "a" : b.narrow === b.b ? "b" : "";
  return `${orderSaid(b)}|${b.stereo ?? "none"}|${narrow}|${b.display ?? ""}`;
}

/** The mark of a bond, where it still stands: read from a figure, and still as it was read. That of a line a move left it in is none of these (./layoutMarks `inLineMark`). */
export function bondMark(b: Bond): NonNullable<Bond["unsure"]> | undefined {
  const mark = besideInLine(b.unsure);
  return mark?.as === bondAs(b) ? mark : undefined;
}

/** What Meno said is unsure of the parts read from figures that are still as they were read: by atom id and bond id, what to say. */
export function readMarks(model: Pick<Model, "atoms" | "bonds">): { atoms: Map<number, string>; bonds: Map<number, string> } {
  const atoms = new Map<number, string>();
  const bonds = new Map<number, string>();
  // (an arrangement's mark - a square-planar centre's, "which donors are next to each other is not given" - while its neighbours lie as they did)
  // (an atom put down on another's - utils/layoutMarks - while it still lies on one: worked out once, only where there is such a mark)
  let lying: Set<number> | null = null;
  // (and what each label marked is now, the same)
  let label: ReturnType<typeof labelsAs> | null = null;
  for (const a of model.atoms) {
    if (!a.unsure) continue;
    const layout = a.unsure.as.startsWith(ON_ANOTHER) ? ON_ANOTHER : a.unsure.as.startsWith(UNWEDGED) ? UNWEDGED : "";
    const now = a.unsure.as.startsWith(ARRANGED)
      ? arrangementAs(a, model.atoms, model.bonds)
      : a.unsure.as.startsWith(LABEL)
        ? (label ??= labelsAs(model))(a)
        : layout + atomAs(a, model.bonds);
    if (a.unsure.as !== now) continue;
    // (moved clear, it lies on another no more; and a label's mark, which may say either after what it is asked to check, says no more of
    //  wedges taken off once one is drawn at it)
    const settled = (said: string) =>
      said === ON_ANOTHER_SAID ? !(lying ??= lyingOnAnother(model)).has(a.id) : said.startsWith(UNWEDGED_SAID) && !layout && model.bonds.some((b) => (b.a === a.id || b.b === a.id) && (b.stereo === "up" || b.stereo === "down"));
    const said = a.unsure.said.filter((x) => !settled(x));
    if (said.length) atoms.set(a.id, said.join(" "));
  }
  for (const b of model.bonds) {
    const mark = b.unsure && bondMark(b);
    if (mark) bonds.set(b.id, mark.said.join(" "));
  }
  return { atoms, bonds };
}

/**
 * The marks of parts read from a figure (`readMarks`) as they are drawn: only
 * on what is not said to be checked - an atom not checked, a bond with an end
 * not checked - as they are counted in its note. Said checked, they go with
 * the note, eased; said not to be, they come back: they stay in the drawing
 * all the while, never drawn while checked.
 */
export function readMarksShown(model: Pick<Model, "atoms" | "bonds">, marks: ReturnType<typeof readMarks>): ReturnType<typeof readMarks> {
  const checked = new Set(model.atoms.flatMap((a) => (a.seen?.checked ? [a.id] : [])));
  if (!checked.size) return marks;
  const ends = new Map(model.bonds.map((b) => [b.id, b] as const));
  return {
    atoms: new Map([...marks.atoms].filter(([id]) => !checked.has(id))),
    bonds: new Map(
      [...marks.bonds].filter(([id]) => {
        const b = ends.get(id);
        return !b || !checked.has(b.a) || !checked.has(b.b);
      }),
    ),
  };
}
