import { CornerPill, PillWords } from "../../../CornerStack";
import { Elapsed } from "../../../controls/Elapsed";
import type { LayingLine } from "../layingOut";

/** What a line of what is being laid out says (../layingOut): its words, how long, and *Stop*. New words ease the pill to their width (../../../CornerStack `PillWords`). */
export function LayingSaid({ line }: { line: LayingLine }) {
  return (
    <>
      <PillWords>{line.said}</PillWords>
      <Elapsed since={line.since} />
      <button onClick={line.stop} className="rounded-full px-2 py-0.5 text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base">
        Stop
      </button>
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
