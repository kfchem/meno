import { useEffect, useMemo, useState } from "react";
import type { HydrogenSaid } from "../../../../lib/chem/hydrogenSaid";
import type { Relation } from "../../../../lib/chem/relation";
import type { Model } from "../store/types";
import { drawnHydrogenEnds } from "../utils/links";
import { hydrogensSaidAsked } from "./cipRun";

/** How long the drawing has to stay as it is before its H's are read again: as long as before its R and S are (chem/useChemMarks). */
const SETTLE_MS = 150;
const NONE: ReadonlyMap<number, HydrogenSaid> = new Map();

/**
 * Which of the two H's on its atom each drawn H an arrow between atoms of `relations` ends on is - pro-R or pro-S (chem/hydrogensSaid)
 * - worked out off the drawing's thread a moment after the drawing stops changing (chem/cipRun `hydrogensSaidAsked`). Null while it is
 * not yet worked out for the drawing as it is, so that a tip that says it waits for its words rather than changing them as they come;
 * none at once where no arrow ends on a drawn H.
 */
export function useHydrogensSaid(model: Model, relations: readonly Relation[]): ReadonlyMap<number, HydrogenSaid> | null {
  const ids = useMemo(() => drawnHydrogenEnds(relations, model.atoms), [relations, model.atoms]);
  const key = ids.join(",");
  const [got, setGot] = useState<{ model: Model; key: string; said: ReadonlyMap<number, HydrogenSaid> } | null>(null);
  useEffect(() => {
    if (!ids.length) return;
    let live = true;
    const t = setTimeout(() => {
      const done = (said: ReadonlyMap<number, HydrogenSaid>) => {
        if (live) setGot({ model, key: ids.join(","), said });
      };
      // (a structure the CIP could not read: nothing said of its H's, the tip shown with its plain words)
      void hydrogensSaidAsked(model, ids).then(done, () => done(NONE));
    }, SETTLE_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [model, ids]);
  if (!ids.length) return NONE;
  return got && got.model === model && got.key === key ? got.said : null;
}
