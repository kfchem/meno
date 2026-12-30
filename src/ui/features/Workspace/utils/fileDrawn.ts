/** A structure's file read, as the editor draws it: its atoms and bonds with the fields a drawing needs, and where it goes (./io gives these on, and reads the files) - with no file, no plugin and nothing in 3D reached. */
import * as own from "../../../../lib/ownMath";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { bondChem, chemistry } from "../../../../lib/chem/molecule";
import type { Model } from "../store/types";
import { atomAs } from "./atomAs";
import { notGivenRead } from "./arrangementInFiles";
import type { ProcessedFileResult } from "./io";

/**
 * Where a file a tab was opened with goes once it is read, and how: on a
 * canvas nothing is drawn on, in the document's place, its middle at the
 * origin; on one drawn on as it was read - a paste, a bond, while a large
 * file took its seconds - added to the right of what is there, its middle
 * level with that, rather than in its place, which took what was drawn
 * away, saying nothing.
 */
export function openedPlace(
  blank: boolean,
  there: readonly { x: number; y: number }[],
  read: Pick<ProcessedFileResult, "centroid"> & { model: { atoms: readonly { x: number; y: number }[] } },
): { add: boolean; dx: number; dy: number } {
  const atoms = read.model.atoms;
  if (blank) return { add: false, dx: -read.centroid.x, dy: -read.centroid.y };
  if (!there.length || !atoms.length) return { add: true, dx: -read.centroid.x, dy: -read.centroid.y };
  return {
    add: true,
    dx: Math.max(...there.map((a) => a.x)) + 2 * NOMINAL_BOND_LENGTH - Math.min(...atoms.map((a) => a.x)),
    dy: there.reduce((t, a) => t + a.y, 0) / there.length - read.centroid.y,
  };
}

/**
 * An imported model as the editor holds it: every atom and bond with the
 * fields the drawing needs, defaults filled in.
 */
export function editorModelOf(mdl: { atoms: any[]; bonds: any[] }): Model {
  const bonds: Model["bonds"] = mdl.bonds.map((b) => ({
      id: b.id,
      a: b.a,
      b: b.b,
      order: (b.order as 1 | 2 | 3) ?? 1,
      stereo: b.stereo ?? "none",
      ...(typeof b.narrow === "number" ? { narrow: b.narrow } : {}),
      ...(b.doubleMode ? { doubleMode: b.doubleMode } : {}),
      ...(b.display ? { display: b.display } : {}),
      ...(b.dative ? { dative: true } : {}),
      ...bondChem(b),
  }));
  const atoms: Model["atoms"] = mdl.atoms.map((a) => ({
    id: a.id,
    x: a.x,
    y: a.y,
    r: a.r ?? 0.9,
    el: a.el ?? "C",
    ...chemistry(a),
    // (a file's map numbers shown, as a map made on the page shows its own at once: docs/WORKSPACE.md, *Atom numbers*)
    ...(a.map ? { numberShown: "map" as const } : {}),
    // (of a stack of drawings, its stack and record: utils/stacks)
    ...(a.stack ? { stack: a.stack } : {}),
    // (the way a label at a metal reads, clear of what is round it: ./io `clearAtMetals`)
    ...(a.reads ? { reads: a.reads } : {}),
  }));
  // (an H the file did not place, put where another atom could have carried it: said over the atom while it is as read - the maintainer, 2026-10-22)
  mdl.atoms.forEach((a, i) => {
    if (a.hChosen) atoms[i].unsure = { said: [H_CHOSEN_SAID], as: atomAs(atoms[i], bonds), ...(a.hChosen.length ? { or: [...a.hChosen] } : {}) };
  });
  return notGivenRead({ atoms, bonds });
}

/** What an atom says whose H the file did not place, put on it where another atom could have carried it: an imidazole's, a tetrazole's, a purine's. */
export const H_CHOSEN_SAID = "The file does not say which atom carries this H: it is drawn on this one.";

/** A file's reaction arrow and "+" signs as the page has them, moved by (dx, dy) along with its atoms. */
export function schemeRead({ arrow: a, pluses }: Pick<ProcessedFileResult, "arrow" | "pluses">, dx: number, dy: number): { arrows: { x: number; y: number; angle: number; length: number }[]; pluses: { x: number; y: number }[] } {
  return {
    arrows: a
      ? [
          {
            x: (a.x1 + a.x2) / 2 + dx,
            y: (a.y1 + a.y2) / 2 + dy,
            angle: own.atan2(a.y2 - a.y1, a.x2 - a.x1),
            length: own.hypot(a.x2 - a.x1, a.y2 - a.y1),
          },
        ]
      : [],
    pluses: (pluses ?? []).map((p) => ({ x: p.x + dx, y: p.y + dy })),
  };
}
