import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { magnifiedOfAtom } from "../../../../lib/chem/magnified2d";
import { DURATION, follow, frameStep } from "../../../theme/motion";
import { useEditor, useEditorStore } from "../store";
import { changesByStructure, notesShown } from "../utils/configurationNotes";
import { coveredKey, coveredStructures, type InkKept } from "../utils/covered";
import { figureNotePlaces, figureNotesKey, type NotePlace, type NotePlaces } from "../utils/figureNotes";
import { layoutNotesKey, structureNoteSays, structureNotesOf, type StructureNote } from "../utils/layoutNotes";
import { nearlyKey } from "../utils/nearlyRead";
import { MARK_TAU } from "./MagnifiedMarks2D";
import NotesMark3D from "./NotesMark3D";

/** A note shown, or going: what it says, where it stands, since when it has been going, and whether its structure is shown magnified. */
type Shown = { key: number; note: StructureNote; at: NotePlace; leaving: number | null; magnified: boolean };

/**
 * The notes of the structures in 2D read from a figure (docs/PDF.md, *Read
 * from a figure*), or that the layout could not draw right (docs/LAYOUT-2D.md,
 * *When the layout cannot draw it right*: atoms lying on each other, wedges
 * taken off), or in which an edit changed a configuration (docs/EDITOR-2D.md,
 * *When an edit changes a configuration*: utils/configurationNotes, while the
 * structure is as the edit left it), or that is drawn as something near
 * what its file has (utils/nearlyRead), or that something lies over (the same,
 * *Front and back*: utils/covered, while it does), as the 3D molecules' notes are: one small mark beside the
 * structure's top right corner, its labels and all (NotesMark3D), its words
 * in the page's tip while the pointer rests on it. With parts still unsure,
 * the warning sign: "Read from a figure: check it", how many parts are
 * unsure, and where it came from; said to be checked, or put right, the
 * grey ring, saying only where it came from - the one eased into the
 * other. The changes of configuration are said first, then what the layout
 * left marked, with the warning sign, while any of its rings stands. A
 * structure covered has the grey ring, and none in a talk, where a part may
 * be kept back on purpose.
 * Right-clicked, it gives the structure's
 * menu, *Checked against the figure* among it. One comes in once the structure has landed, not while
 * it is carried out of a PDF. Marks of Meno's, never in a picture of the
 * drawing.
 */
export default function FigureNotes2D() {
  const model = useEditor((s) => s.model);
  const flying = useEditor((s) => s.pdfStructureFlight != null);
  // (the changes of configuration said now: each while its structure is as the edit left it - configuration/watch, utils/configurationNotes)
  const configurationNotes = useEditor((s) => s.configurationNotes);
  const changesShown = useMemo(() => notesShown(configurationNotes), [configurationNotes]);
  // (worked out again only where what they depend on has changed: not at each frame of a drag - figureNotesKey)
  const figureKey = useMemo(() => `${figureNotesKey(model)}#${layoutNotesKey(model)}#${nearlyKey(model)}`, [model]);
  const covered = useCovered();
  const key = `${figureKey}#${changesShown.map((n) => n.id).join(",")}#${coveredKey(covered)}`;
  const held = useRef<{ key: string; notes: StructureNote[] } | null>(null);
  if (held.current?.key !== key) held.current = { key, notes: structureNotesOf(model, changesByStructure(changesShown), covered) };
  const all = held.current.notes;
  const notes = all;
  // (and where they stand, again only for a structure moved: the one dragged - figureNotePlaces)
  const places = useRef<NotePlaces>(new Map());
  const [shown, setShown] = useState<Shown[]>([]);
  useEffect(() => {
    setShown((was) => {
      // (no note, and none going: nothing to show again, at each frame of a drag)
      if (!notes.length && !was.length) return was;
      const now = performance.now();
      const at = figureNotePlaces(model, notes, places.current);
      const byId = new Map(model.atoms.map((a) => [a.id, a] as const));
      const fresh = notes.map((note): Shown => {
        const k = Math.min(...note.atoms);
        const atom = byId.get(k);
        return { key: k, note, at: at.get(k)!, leaving: null, magnified: atom != null && magnifiedOfAtom(atom) !== 1 };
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

/** The structures something covers now (utils/covered): none in a talk. */
function useCovered() {
  const model = useEditor((s) => s.model);
  const shapes = useEditor((s) => s.shapes);
  const pictures = useEditor((s) => s.pictures);
  const pdfs = useEditor((s) => s.pdfs);
  const texts = useEditor((s) => s.texts);
  const style = useEditor((s) => s.docStyle);
  const talking = useEditor((s) => s.presenting != null);
  const kept = useRef<InkKept>(new Map());
  return useMemo(() => coveredStructures(talking ? { model: NOTHING, style } : { model, shapes, pictures, pdfs, texts, style }, kept.current), [model, shapes, pictures, pdfs, texts, style, talking]);
}

const NOTHING = { atoms: [], bonds: [] };

function FigureNote2D({ shown }: { shown: Shown }) {
  const store = useEditorStore();
  const invalidate = useThree((s) => s.invalidate);
  const { note, at, leaving, magnified } = shown;
  const sha256 = note.figure?.sha256;
  const from = useEditor((s) => (sha256 == null ? "" : (s.pdfs.find((p) => p.sha256 === sha256)?.name ?? s.pictures.find((p) => p.sha256 === sha256)?.name ?? "the figure")));
  // (its structure's menu, the mark right-clicked: as a right-click on the structure gives it)
  const onMenu = useCallback(
    (e: MouseEvent) => {
      if (leaving == null) store.getState().askPdfMenu({ id: Math.min(...note.atoms), clientX: e.clientX, clientY: e.clientY, kind: "atom" });
    },
    [leaving, note, store],
  );
  // (what its mark says - what the layout left marked first, then what its figure says - nothing, and so no mark, eased out, where it is going)
  const says = useMemo(() => (leaving != null ? { warnings: [], info: [] } : structureNoteSays(note, from)), [leaving, note, from]);
  // (following its corner as the structure moves, as the magnification mark at that corner does: the two in one row move as one)
  const group = useRef<THREE.Group>(null);
  const seen = useRef<{ x: number; y: number } | null>(null);
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const step = frameStep(dt);
    const was = seen.current;
    const near = was != null && Math.abs(was.x - at.x) < 1e-3 && Math.abs(was.y - at.y) < 1e-3;
    const now = !was || near ? { x: at.x, y: at.y } : { x: follow(was.x, at.x, step, MARK_TAU), y: follow(was.y, at.y, step, MARK_TAU) };
    if (was && !near) invalidate();
    seen.current = now;
    g.position.set(now.x, now.y, 0);
  });
  return (
    <group ref={group}>
      <NotesMark3D notes={says.warnings} info={says.info} inRow={magnified} onMenu={onMenu} />
    </group>
  );
}
