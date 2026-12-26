import { useMemo } from "react";
import { useEditor, useEditorStore } from "../store";
import { leftSaid, lettersLeft, schemeCorner, schemesLeft } from "../utils/numbersFound";
import NotesMark3D from "./NotesMark3D";

const NONE: ReturnType<typeof schemesLeft> = [];

/**
 * What a scheme says of the numbers in words that were left as they were when
 * its compounds were numbered again, or whose compound is gone
 * (docs/EDITOR-2D.md, *Numbers in words read as compounds'*): the one small
 * mark at its top right, its words in the page's tip while the pointer rests
 * on it (NotesMark3D). Right-clicked, it gives the arrow's menu,
 * whose *Number compounds* ties them, or says they are words. Never for a
 * number that only reads as one, never in a talk nor in a picture. Which
 * scheme a number is of is worked out again only as words, bonds or arrows
 * are changed; where the mark stands, as the scheme moves.
 */
export default function SchemeNotes2D() {
  const store = useEditorStore();
  const model = useEditor((s) => s.model);
  const captions = useEditor((s) => s.captions);
  const arrows = useEditor((s) => s.arrows);
  const pluses = useEditor((s) => s.pluses);
  const cycles = useEditor((s) => s.cycles);
  const style = useEditor((s) => s.docStyle);
  const talk = useEditor((s) => s.presenting != null);
  const page = { model, captions, arrows, pluses, cycles, style };
  // (a page with none - any not numbered again since - asks no more than this)
  const any = !talk && lettersLeft(captions).length > 0;
  // (a drag keeps the bonds, the letters and how many arrows there are: which are whose is asked once, not at each of its frames)
  const said = any ? JSON.stringify([captions.map((c) => (c.number || c.marks?.some((m) => m.maybe != null) ? [c.id, c.text, c.marks, c.of] : c.id)), arrows.map((a) => a.id)]) : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `said` stands for the words and the arrows
  const left = useMemo(() => (any ? schemesLeft(page) : NONE), [any, said, model.bonds]);
  return (
    <>
      {left.map((s) => {
        const at = schemeCorner(page, s);
        const menu = (e: { clientX: number; clientY: number }) => store.getState().askPdfMenu({ id: s.arrow, clientX: e.clientX, clientY: e.clientY, kind: "arrow" });
        return Number.isFinite(at.x) ? (
          <group key={s.arrow} position={[at.x, at.y, 0]}>
            <NotesMark3D notes={leftSaid(s.left)} onMenu={menu} />
          </group>
        ) : null;
      })}
    </>
  );
}
