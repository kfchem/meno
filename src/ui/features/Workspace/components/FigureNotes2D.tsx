import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { magnifiedOfAtom } from "../../../../lib/chem/magnified2d";
import { DURATION, follow } from "../../../theme/motion";
import { useEditor, useEditorStore } from "../store";
import { figureNoteLines, figureNotePlaces, figureNoteShown, figureNotesKey, figureNoteSource, figureNotesOf, type FigureNote, type NotePlace, type NotePlaces } from "../utils/figureNotes";
import { pageSized } from "../utils/pageScale";
import { MARK_TAU } from "./MagnifiedMarks2D";
import NotesMark3D from "./NotesMark3D";
import PageHtml from "./PageHtml";

/** Where it came from, said quietly, as large as the page draws it at every zoom, hung from its foot (utils/pageScale `pageSized`). */
const SOURCE_SIZED = pageSized("foot");

/** A note shown, or going: what it says, where it stands, since when it has been going, whether it only says quietly where it came from, and whether its structure is shown magnified. */
type Shown = { key: number; note: FigureNote; at: NotePlace; leaving: number | null; quiet: boolean; magnified: boolean };

/**
 * The notes of the structures in 2D read from a figure (docs/PDF.md, *Read
 * from a figure*), as the 3D molecules' notes are: one small mark - the
 * warning sign - beside the structure's top right corner, its labels and
 * all (NotesMark3D), its words in the page's tip while the pointer rests on
 * it: "Read from a figure: check it", and how many parts are still unsure.
 * Right-clicked, it gives the structure's menu, *Checked against the
 * figure* among it. One comes in once the structure has landed, not while
 * it is carried out of a PDF; said to be checked, it goes, eased. Where it
 * came from is said quietly over the structure, the pointer on it. Marks of
 * Meno's, never in a picture of the drawing.
 */
export default function FigureNotes2D() {
  const model = useEditor((s) => s.model);
  const flying = useEditor((s) => s.pdfStructureFlight != null);
  // (worked out again only where what they depend on has changed: not at each frame of a drag - figureNotesKey)
  const key = useMemo(() => figureNotesKey(model), [model]);
  const held = useRef<{ key: string; notes: FigureNote[] } | null>(null);
  if (held.current?.key !== key) held.current = { key, notes: figureNotesOf(model) };
  const all = held.current.notes;
  // (the mark of each with parts still unsure; where one came from, only while the pointer is on it - on an atom or a bond of it)
  const pointed = useEditor((s) => s.hovered.atomId ?? (s.hovered.bondId != null ? (s.model.bonds.find((b) => b.id === s.hovered.bondId)?.a ?? null) : null));
  const notes = useMemo(() => all.filter((n) => figureNoteShown(n) || (pointed != null && n.atoms.has(pointed))), [all, pointed]);
  // (and where they stand, again only for a structure moved: the one dragged - figureNotePlaces)
  const places = useRef<NotePlaces>(new Map());
  const [shown, setShown] = useState<Shown[]>([]);
  useEffect(() => {
    setShown((was) => {
      const now = performance.now();
      const at = figureNotePlaces(model, notes, places.current);
      const byId = new Map(model.atoms.map((a) => [a.id, a] as const));
      const fresh = notes.map((note): Shown => {
        const k = Math.min(...note.atoms);
        const atom = byId.get(k);
        return { key: k, note, at: at.get(k)!, leaving: null, quiet: !figureNoteShown(note), magnified: atom != null && magnifiedOfAtom(atom) !== 1 };
      });
      const keys = new Set(fresh.map((s) => s.key));
      const had = new Set(was.filter((s) => s.leaving == null).map((s) => s.key));
      // (while one is carried out of a PDF: none comes in that was not shown before - it comes once the structure has landed)
      const coming = flying ? fresh.filter((s) => had.has(s.key)) : fresh;
      const going = was.filter((s) => !keys.has(s.key)).map((s) => (s.leaving == null ? { ...s, leaving: now } : s));
      return [...coming, ...going.filter((s) => now - (s.leaving ?? now) < DURATION.base * 1000)];
    });
  }, [notes, model, flying]);
  // (each going one let go once it has faded)
  useEffect(() => {
    if (!shown.some((s) => s.leaving != null)) return;
    const t = window.setTimeout(() => setShown((was) => was.filter((s) => s.leaving == null || performance.now() - s.leaving < DURATION.base * 1000)), DURATION.base * 1000 + 20);
    return () => window.clearTimeout(t);
  }, [shown]);
  return (
    <>
      {shown.map((s) => (
        <FigureNote2D key={s.key} shown={s} />
      ))}
    </>
  );
}

function FigureNote2D({ shown }: { shown: Shown }) {
  const store = useEditorStore();
  const invalidate = useThree((s) => s.invalidate);
  const { note, at, leaving, quiet, magnified } = shown;
  const from = useEditor((s) => s.pdfs.find((p) => p.sha256 === note.sha256)?.name ?? s.pictures.find((p) => p.sha256 === note.sha256)?.name ?? "the figure");
  // (its structure's menu, the mark right-clicked: as a right-click on the structure gives it)
  const onMenu = useCallback(
    (e: MouseEvent) => {
      if (leaving == null) store.getState().askPdfMenu({ id: Math.min(...note.atoms), clientX: e.clientX, clientY: e.clientY, kind: "atom" });
    },
    [leaving, note, store],
  );
  // (what its mark says: nothing - and so no mark, eased out - where it only says quietly where it came from, or is going)
  const lines = useMemo(() => (quiet || leaving != null ? [] : figureNoteLines(note.unsure)), [quiet, leaving, note.unsure]);
  // (following its corner as the structure moves, as the magnification mark at that corner does: the two in one row move as one)
  const group = useRef<THREE.Group>(null);
  const seen = useRef<{ x: number; y: number } | null>(null);
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const step = Math.min(dt, 1 / 20);
    const was = seen.current;
    const near = was != null && Math.abs(was.x - at.x) < 1e-3 && Math.abs(was.y - at.y) < 1e-3;
    const now = !was || near ? { x: at.x, y: at.y } : { x: follow(was.x, at.x, step, MARK_TAU), y: follow(was.y, at.y, step, MARK_TAU) };
    if (was && !near) invalidate();
    seen.current = now;
    g.position.set(now.x, now.y, 0);
  });
  return (
    <>
      <group ref={group}>
        <NotesMark3D notes={lines} inRow={magnified} onMenu={onMenu} />
      </group>
      {quiet && (
        <group position={[at.over.x, at.over.y, 0]}>
          {/* (where it came from, said quietly: never in the pointer's way) */}
          <PageHtml zIndexRange={[34, 24]} style={{ pointerEvents: "none" }}>
            <div
              className="meno-fade-in"
              style={{ transform: "translate(-50%, -100%)", opacity: leaving == null ? 1 : 0, transition: `opacity ${DURATION.base * 1000}ms var(--ease-meno-leave)`, pointerEvents: "none" }}
            >
              <div style={SOURCE_SIZED}>
                <div className="rounded-full border border-gh-line bg-white/90 px-2 text-[11px] leading-[20px] text-gh-gray shadow-sm whitespace-nowrap">{figureNoteSource(from, note.page)}</div>
              </div>
            </div>
          </PageHtml>
        </group>
      )}
    </>
  );
}
