import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { COLORS } from "../../../theme/colors";
import { TAU, follow } from "../../../theme/motion";
import { usePresence } from "../../../theme/presence";
import { signLift } from "../utils/cornerMarks";
import { NOTES_MARK_GAP_PX, NOTES_MARK_PX, NOTES_SIGN, NOTES_SIGN_PX, notesTip } from "../utils/molecule3d";
import { PAGE_PX, pagePx } from "../utils/pageScale";
import { useFaded } from "../pageGl/faded";
import type { Region } from "../pageGl/hits";
import PageIcons from "../pageGl/PageIcons";
import { usePageHits, type HitHandlers, type PagePointer } from "../pageGl/PageHits";
import { FADE_MS } from "../pageGl/presence";
import PageHtml from "./PageHtml";
import PageTip from "./PageTip";

/** The round the mark takes the pointer in, in page pixels (a bond is 48): wider than the mark (utils/molecule3d `NOTES_MARK_PX`), scaled with the page as all of it is. */
const HIT_PX = 13;
/**
 * Where the mark takes the pointer among what else on the page takes it (pageGl/hits `Region`): over a set's tab and edges (1, 0) and
 * a card's or a chip's (0), so that a set's frame never takes it first; under a port (5), so that a set's port beside it is pressed,
 * never the mark.
 */
const HIT_Z = 2;
/** Over the page, under the molecules' own HTML, as the chips it stands for were. */
const TIP_Z: [number, number] = [30, 20];

/**
 * What a molecule in 3D says about its data (utils/molecule3d `notesOf`) -
 * and what a structure in 2D read from a figure with parts unsure says
 * (FigureNotes2D): one small mark beside it, the warning sign a set's table
 * shows before a row to check (utils/molecule3d `NOTES_SIGN`), drawn by
 * WebGL with the page, however many notes it has, and none where it has
 * none; easing in as they come and out as they go. Its words show only
 * while the pointer rests on the mark - not on the molecule, which is
 * pointed at all the time it is turned - in the page's tip (PageTip), one
 * line to a note; a screen reader reads them from it at rest. Drawn where
 * the parent's group stands: the molecule's top right corner as seen, the
 * mark beside it - never over a set's name above it, nor its atoms. `inRow`:
 * the molecule is shown magnified, its mark of that ("150 %") at the same
 * corner - the sign stands in that mark's row, before it (utils/cornerMarks),
 * eased there and back. `onMenu`: its menu, where it has one, the mark
 * right-clicked.
 */
export default function NotesMark3D({ notes, inRow = false, onMenu }: { notes: readonly string[]; inRow?: boolean; onMenu?: (e: MouseEvent) => void }) {
  const words = notesTip(notes);
  // (kept while the sign fades out: its words for a screen reader, and its room, till it has gone)
  const shown = usePresence(words ? [words] : [], () => "notes", FADE_MS);
  const [pointed, setPointed] = useState(false);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  // (none pointed at once it says nothing: a mark come back is not pointed at until it is)
  useEffect(() => {
    if (!words) setPointed(false);
  }, [words]);
  // (its middle: beside the molecule's top right corner, the gap to its right, its top level with the molecule's top)
  const ax = (NOTES_MARK_GAP_PX + NOTES_MARK_PX / 2) * PAGE_PX;
  const at = (-NOTES_MARK_PX / 2) * PAGE_PX;
  // (the sign, faded in as it comes - this is drawn only once there is something to say - and out as it goes)
  const sign = useFaded(words ? [NOTES_SIGN] : [], (k) => k, true);
  const icons = useMemo(() => sign.map((s) => ({ key: s.key, icon: NOTES_SIGN, x: ax, y: at, sizePx: NOTES_SIGN_PX, color: COLORS.attention, opacity: s.opacity })), [sign, ax, at]);
  const group = useRef<THREE.Group>(null);
  // (up into a magnification mark's row, or down from it: eased, how far it has gone; its place there kept at every zoom, as that
  //  mark is as large on the screen at every zoom)
  const row = useRef<number | null>(null);
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const to = inRow ? 1 : 0;
    const was = row.current;
    const n = was == null ? to : follow(was, to, Math.min(dt, 1 / 20), TAU.base);
    const now = Math.abs(n - to) < 1e-3 ? to : n;
    row.current = now;
    if (now !== to) invalidate();
    g.position.y = signLift((camera as THREE.OrthographicCamera).zoom || 1, now);
  });
  // (while it says anything, a round wider than the mark takes the pointer: a region of the page's, read where the mark stands as the
  //  pointer asks - it rides beside a molecule in 3D frame by frame - so that the page's order of what takes the pointer holds: a
  //  set's port beside it before the mark, the mark before the set's frame - and the drawing under it, an atom, before it)
  const key = `notes:${useId()}`;
  const regions = useCallback((): readonly Region[] => {
    const g = group.current;
    if (!g || !words) return [];
    g.updateWorldMatrix(true, false);
    const p = g.localToWorld(new THREE.Vector3(ax, at, 0));
    return [{ key, part: "notes", circle: { x: p.x, y: p.y, diameterPx: 0, size: { leastScreenPx: 0, onPagePx: 2 * HIT_PX } }, z: HIT_Z, cursor: "default" }];
  }, [words, ax, at, key]);
  const on = useMemo<HitHandlers>(
    () => ({
      hover: (_key, _part, over) => setPointed(over),
      ...(onMenu ? { menu: (_key: string, _part: string, e: PagePointer) => onMenu(e.event) } : {}),
    }),
    [onMenu],
  );
  usePageHits(regions, on, true);
  if (!shown.length) return null;
  const said = words ?? (shown[0].item as string);
  return (
    <group ref={group}>
      <PageIcons items={icons} />
      {/* (its words for a screen reader, at rest, and its room, for a fit to take in: never taking the pointer - the page's region does) */}
      <PageHtml position={[ax, at, 0]} center zIndexRange={TIP_Z} style={{ pointerEvents: "none" }}>
        <div role="note" data-notes-mark="" data-fit-page="" style={{ width: pagePx(NOTES_MARK_PX), height: pagePx(NOTES_MARK_PX) }}>
          <span className="sr-only">{said}</span>
        </div>
      </PageHtml>
      <PageTip at={pointed && words ? { key: "notes", x: ax, y: at, w: NOTES_MARK_PX * PAGE_PX, h: NOTES_MARK_PX * PAGE_PX, text: words } : null} zoom={camera.zoom || 1} zIndexRange={TIP_Z} aboveFirst />
    </group>
  );
}
