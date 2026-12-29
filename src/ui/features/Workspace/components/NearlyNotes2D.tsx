import { useMemo } from "react";
import { usePresence } from "../../../theme/presence";
import { useDrawnLayout } from "./drawnLayoutContext";
import { FADE_MS } from "../pageGl/presence";
import { useEditor, useEditorStore } from "../store";
import { arrowsAsLaid, wordsAsLaid } from "../utils/arrowWords";
import { arrowBox, captionBox } from "../utils/extent";
import { arrowNow, captionNow, inkNow, nearlyOfThing, shapeNow } from "../utils/nearlyRead";
import { bondLinePtOf } from "../../../../lib/chem/shapes";
import { inkWidth, strokesBounds } from "../../../../lib/chem/ink";
import { NoticeAt } from "./NotesMark3D";

export type Said = { kind: "caption" | "arrow" | "shape" | "push" | "ink"; id: number; at: readonly [number, number, number]; notes: readonly string[] };
const NONE: readonly Said[] = [];

/**
 * What words, an arrow, a shape or handwriting read from a file only nearly say of it (docs/PLUGINS.md, *A reader that gives a drawing*): the one small
 * mark at their top right, its words in the page's tip while the pointer rests on it (NotesMark3D), as a structure's is (FigureNotes2D) -
 * there while the thing is as it was read (utils/nearlyRead), eased out as it is edited, and following it as it moves. Right-clicked, it
 * gives the thing's own menu. Brackets say it by the mark they have already, after their word (Shapes2D); an arrow on the atoms, where its
 * curve is laid (PushArrows2D). A page with none asks no more than whether anything has one.
 */
export default function NearlyNotes2D() {
  const captions = useEditor((s) => s.captions);
  const arrows = useEditor((s) => s.arrows);
  const shapes = useEditor((s) => s.shapes);
  const inks = useEditor((s) => s.inks);
  const { opts } = useDrawnLayout();
  // (what words over an arrow, or an arrow with words over it, are laid by: asked for only where one of them has a mark)
  const laid = captions.some((c) => c.nearly && (c.arrow != null || c.stands)) || (arrows.some((a) => a.nearly) && captions.some((c) => c.arrow != null));
  const model = useEditor((s) => (laid ? s.model : null));
  const said = useMemo((): readonly Said[] => {
    const [words, lines, boxes, written] = [captions.filter((c) => c.nearly), arrows.filter((a) => a.nearly), shapes.filter((s) => s.nearly && s.kind !== "brackets"), inks.filter((k) => k.nearly)];
    if (!words.length && !lines.length && !boxes.length && !written.length) return NONE;
    // (words over an arrow as they lie there, and the arrow as they have it drawn)
    const page = model && { model, captions, arrows };
    const lying = page && words.length ? new Map(wordsAsLaid(page, opts).map((c) => [c.id, c])) : null;
    const drawn = page && lines.length ? new Map(arrowsAsLaid(page, opts).map((a) => [a.id, a])) : null;
    const out = [
      ...words.map((c): Said => {
        const b = captionBox(lying?.get(c.id) ?? c, opts);
        return { kind: "caption", id: c.id, at: [b.x1, b.y1, 0], notes: nearlyOfThing(c.nearly, () => captionNow(c)) };
      }),
      ...lines.map((a): Said => {
        const b = arrowBox(drawn?.get(a.id) ?? a);
        return { kind: "arrow", id: a.id, at: [b.x1, b.y1, 0], notes: nearlyOfThing(a.nearly, () => arrowNow(a)) };
      }),
      ...boxes.map((s): Said => ({ kind: "shape", id: s.id, at: [Math.max(s.x0, s.x1), Math.max(s.y0, s.y1), 0], notes: nearlyOfThing(s.nearly, () => shapeNow(s)) })),
      ...written.flatMap((k): Said[] => {
        const b = strokesBounds(k.strokes, inkWidth(k, opts.pointPx ?? 0, bondLinePtOf(opts)) / 2);
        return b ? [{ kind: "ink", id: k.id, at: [b.x1, b.y1, 0], notes: nearlyOfThing(k.nearly, () => inkNow(k)) }] : [];
      }),
    ].filter((x) => x.notes.length);
    return out.length ? out : NONE;
  }, [captions, arrows, shapes, inks, model, opts]);
  return <NearlyMarks said={said} />;
}

/** The marks of things read nearly, each at its place. */
export function NearlyMarks({ said }: { said: readonly Said[] }) {
  const store = useEditorStore();
  // (one gone - its thing edited, said to be checked, deleted - kept where it was while its sign fades out)
  const shown = usePresence(said, (s) => `${s.kind}:${s.id}`, FADE_MS);
  return (
    <>
      {shown.map(({ item, leaving }) => (
        <NoticeAt
          key={`${item.kind}:${item.id}`}
          at={item.at}
          notes={leaving ? [] : item.notes}
          onMenu={(e) => store.getState().askPdfMenu({ id: item.id, clientX: e.clientX, clientY: e.clientY, kind: item.kind })}
        />
      ))}
    </>
  );
}
