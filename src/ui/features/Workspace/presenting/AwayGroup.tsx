import type { ReactNode } from "react";
import type { Relation } from "../../../../lib/chem/relation";
import type { Model } from "../store/types";
import { useJoinedRef, useRelationRef, useThingRef } from "./talkAway";

/** What is joined to the structures of `atoms` - a mark by them, their ring's circle -, in a group of its own: `useJoinedRef`. */
export default function JoinedGroup({ atoms, children }: { atoms: () => Iterable<number>; children: ReactNode }) {
  return <group ref={useJoinedRef(atoms)}>{children}</group>;
}

/** An arrow between atoms, or an orbital, on the page: `useRelationRef`, in a group of its own. */
export function RelationGroup({ r, model, children }: { r: Relation | null; model: Model; children: ReactNode }) {
  return <group ref={useRelationRef(r, model)}>{children}</group>;
}

/** One thing a step can name, on the page: `useThingRef`, in a group of its own. */
export function ThingGroup({ thing, children }: { thing: string; children: ReactNode }) {
  return <group ref={useThingRef(thing)}>{children}</group>;
}
