import { useEffect, useMemo, useRef, useState } from "react";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import type { Model } from "../store/types";
import { onlyMoved } from "../utils/byStructure";
import { marksOf, NO_MARKS, shownMarks, stereoAskedOf, type ChemMarks, type StereoAsked } from "./marks";
import { cipMarksAsked } from "./cipRun";
import type { CipMarks } from "./cipMarks";

/** How long the structure has to stay as it is before its R and S, E and Z are worked out again. */
const SETTLE_MS = 150;

/** The atoms of `model` with too many bonds, or a label's too few, as the page marks them - and what of it was read ahead of `model` being on the page. */
export const valenceIn = (model: Model): ChemMarks["valence"] => marksOf(model, { short: true }).valence;
export type ValenceAhead = { model: Model; valence: ChemMarks["valence"] | null };

/**
 * The marks on a structure, as far as they are asked for: each atom with
 * more bonds than it can have, by Meno's own rule (`marksOf`), worked out
 * with the drawing as it is - no plugin is asked, and nothing waits - while
 * the settings ask for valence warnings; and each R or S and E or Z by its
 * atom or bond (`stereoShown`), Meno's own, brought up to date a moment
 * after the structure stops changing, worked out off the drawing's thread
 * (chem/cipRun), an axis's Ra or Sa with them. Marks for an earlier version
 * stay up until the new ones come, so nothing flickers - but only those
 * shown already: R and S, E and Z asked for since are shown from them only
 * where they were worked out for the structure as it is, and otherwise come
 * with the marks worked out after, all of them together, rather than some
 * at once from the earlier marks and the rest a moment later.
 */
export function useChemMarks(model: Model, active: boolean, ahead?: { current: ValenceAhead | null }): ChemMarks | null {
  const { valenceWarnings } = useAppSettings((s) => s.chemistry);
  // (any R or S, E or Z asked for on the drawing)
  const stereoAsked = useMemo(() => model.atoms.some((a) => a.stereoShown) || model.bonds.some((b) => b.stereoShown), [model]);
  // (Meno's R and S, E and Z, with what was asked for as they were worked out, and the structure they were for)
  const [cip, setCip] = useState<{ marks: CipMarks; asked: StereoAsked; model: Model } | null>(null);
  const some = active && model.atoms.length > 0;
  const wanted = some && valenceWarnings;
  const cipWanted = some && stereoAsked;
  // (too many bonds: one pass over the drawing, on its own thread - not one for each frame of a drag, which changes no bond)
  const counted = useRef(model);
  if (!onlyMoved(counted.current, model)) counted.current = model;
  const bonded = counted.current;
  // (read before the drawing was put on the page: taken as it is)
  const valence = useMemo(() => (!wanted ? NO_MARKS.valence : (ahead?.current?.model === bonded && ahead.current.valence) || valenceIn(bonded)), [bonded, wanted, ahead]);

  useEffect(() => {
    if (!cipWanted) return;
    const live = new AbortController();
    const t = setTimeout(() => {
      const asked = stereoAskedOf(model);
      void cipMarksAsked(model, undefined, live.signal)
        .then((marks) => {
          if (!live.signal.aborted) setCip({ marks, asked, model });
        })
        .catch(() => {
          // (a structure the CIP could not read: none shown, rather than ones left over)
          if (!live.signal.aborted) setCip({ marks: { centres: new Map(), doubleBonds: new Map(), said: new Map() }, asked, model });
        });
    }, SETTLE_MS);
    return () => {
      live.abort();
      clearTimeout(t);
    };
  }, [model, cipWanted]);

  // (R and S, E and Z as shown: the same object while they are the same, so that what keeps them is told only of a change)
  const shown = useRef<Pick<ChemMarks, "centres" | "doubleBonds">>(NO_MARKS);
  const own = cipWanted && cip ? cip : null;
  const ours = useMemo(() => {
    const now = own ? shownMarks({ ...NO_MARKS, ...own.marks }, model, own.asked, () => own.model === model) : NO_MARKS;
    if (!sameEntries(now.centres, shown.current.centres) || !sameEntries(now.doubleBonds, shown.current.doubleBonds)) shown.current = now;
    return shown.current;
  }, [own, model]);

  return useMemo(() => {
    if (!wanted && !own) return null;
    return {
      valence,
      centres: ours.centres,
      doubleBonds: ours.doubleBonds,
      ...(own ? { said: own.marks.said } : {}),
    };
  }, [wanted, valence, own, ours]);
}

/** Whether two maps hold the same under the same keys. */
function sameEntries<K, V>(a: ReadonlyMap<K, V>, b: ReadonlyMap<K, V>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v || !b.has(k)) return false;
  return true;
}
