import { useLayoutEffect, useRef } from "react";
import { inkOwners, type InkOwners, type Owner } from "../../../../lib/chem/inkOwners";
import type { Layout } from "../../../../lib/chem/layout2d";
import { useTalkAway, type AwayNow } from "../presenting/talkAway";
import { useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";

/** What of the drawing's ink is not there in a talk (presenting/talkAway): whose each line, shape, cap and letter is (lib/chem/inkOwners), whether one of an owner is not drawn, and whether an atom's structure is not. */
export type InkAway = { owners: InkOwners; gone: (o: Owner | undefined) => boolean; atom: (id: number) => boolean };

/** A layout's owners, worked out once for the layers that draw it, the first time any of its structures is not there. */
const owned = new WeakMap<Layout, { of: AwayNow["named"]; owners: InkOwners }>();

function ownersOf({ layout, atoms, bonds, opts }: DrawnLayout, now: AwayNow): InkOwners {
  const kept = owned.get(layout);
  if (kept?.of === now.named) return kept.owners;
  const owners = inkOwners(layout, atoms, bonds, opts, now.named);
  owned.set(layout, { of: now.named, owners });
  return owners;
}

/**
 * `apply`, called with what of the drawing's ink is not there as that changes - null, all of it there again - and again after each time
 * this is drawn anew while any of it is not: it hides that of what this draws, and shows the rest. Called after the effects that draw it.
 */
export function useInkAway(apply: (ink: InkAway | null) => void): void {
  const drawn = useDrawnLayout();
  const away = useTalkAway();
  const latest = useRef({ apply, drawn });
  latest.current = { apply, drawn };
  // (which structures were not there as this was last drawn: a thing of another kind coming or going changes nothing of the ink)
  const was = useRef("");
  const put = useRef((now: AwayNow, again: boolean) => {
    const structures = [...now.structures].join();
    if (!again && structures === was.current) return;
    was.current = structures;
    const { apply, drawn } = latest.current;
    if (!structures) return apply(null);
    const gone = (o: Owner | undefined) => (typeof o === "number" ? now.structures.has(o) : !!o?.some((id) => now.structures.has(id)));
    apply({ owners: ownersOf(drawn, now), gone, atom: now.atom });
  });
  useLayoutEffect(() => {
    if (away?.now.structures.size) put.current(away.now, true);
  });
  useLayoutEffect(() => away?.on((now) => put.current(now, false)), [away]);
}

/** `strengths` - every one whole, where there are none - with none of what is not there. */
export function awayStrengths(strengths: Float32Array | null, owners: readonly Owner[], ink: InkAway | null): Float32Array | null {
  if (!ink) return strengths;
  return Float32Array.from(owners, (o, i) => (ink.gone(o) ? 0 : (strengths?.[i] ?? 1)));
}
