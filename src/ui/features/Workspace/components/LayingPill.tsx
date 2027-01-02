import { CornerPill, PillStop, PillWords } from "../../../CornerStack";
import { Elapsed } from "../../../controls/Elapsed";
import type { LayingLine } from "../layingOut";

/** What a line of what is being laid out says (../layingOut): its words, how long, and *Stop*. New words ease the pill to their width (../../../CornerStack `PillWords`). */
export function LayingSaid({ line }: { line: LayingLine }) {
  return (
    <>
      <PillWords>{line.said}</PillWords>
      <Elapsed since={line.since} />
      <PillStop onClick={line.stop} />
    </>
  );
}

/** Structures to come onto the page, said in the page corner's stack (../../../CornerStack `InCorner`) while they are laid out. */
export function ArrivingPill({ line }: { line: LayingLine }) {
  return (
    <CornerPill said={line.said} className="pl-3 pr-1.5 py-1">
      <LayingSaid line={line} />
    </CornerPill>
  );
}
