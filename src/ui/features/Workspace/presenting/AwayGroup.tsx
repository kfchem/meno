import type { ReactNode } from "react";
import { useAwayRef, useThingRef, type AwayNow } from "./talkAway";

/** What it holds, on the page; not drawn while `away` says it is not there in a talk. */
export default function AwayGroup({ away, children }: { away: (now: AwayNow) => boolean; children: ReactNode }) {
  return <group ref={useAwayRef(away)}>{children}</group>;
}

/** One thing a step can name, on the page: `useThingRef`, in a group of its own. */
export function ThingGroup({ thing, children }: { thing: string; children: ReactNode }) {
  return <group ref={useThingRef(thing)}>{children}</group>;
}
