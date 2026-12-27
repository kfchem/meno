import { useMemo } from "react";
import { useIdentitiesAnswered } from "../chem/identityOff";
import { useEditor } from "../store";
import { numbersLit, type NumbersLit } from "../utils/numbersLit";

const NONE = { atoms: new Set<number>(), captions: new Set<number>(), hovered: null, pointed: null, written: [] };

/** What of compounds and their numbers in words is lit now (utils/numbersLit): nothing in a talk. */
export function useNumbersLit(): NumbersLit {
  const model = useEditor((s) => s.model);
  const captions = useEditor((s) => s.captions);
  const atoms = useEditor((s) => s.sel.atoms);
  const selected = useEditor((s) => s.selCaptions);
  const hovered = useEditor((s) => s.hoveredCaption);
  const pointed = useEditor((s) => s.hoveredNumber);
  const written = useEditor((s) => s.writtenNumbers);
  const offered = useEditor((s) => s.offeredNumbers);
  const talk = useEditor((s) => s.presenting != null);
  // (read again as an identity it waits for lands)
  const answered = useIdentitiesAnswered((s) => s.answered);
  return useMemo(
    () => numbersLit({ model, captions: talk ? [] : captions }, talk ? NONE : { atoms, captions: selected, hovered, pointed, written, offered }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `answered`: what identityKnown says has moved
    [model, captions, atoms, selected, hovered, pointed, written, offered, talk, answered],
  );
}
