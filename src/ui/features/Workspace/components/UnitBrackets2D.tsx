/**
 * The brackets of the repeat units on the page as the pointer has them
 * (docs/EDITOR-2D.md, *Brackets round a repeat unit*): the drawing draws
 * them (lib/chem/layout2d `bracketedGroups`), on the unit's own bonds
 * wherever those go, and here each is lit along its lines under the
 * pointer and once selected. A click selects it alone - Ctrl (Cmd on a Mac)
 * adds it or takes it out - and one on its count writes that anew where it
 * stands (BracketWord2D). It is not dragged: a drag from it moves the
 * view, as one beside it does. What is drawn there - an atom, the bond it
 * stands across - is pressed, not it.
 */
import type * as THREE from "three";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import { bracketedGroups, type BracketedGroup } from "../../../../lib/chem/layout2d";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { bondLinePtOf } from "../../../../lib/chem/shapes";
import { shapeWordBox } from "../../../../lib/chem/shapeWords";
import { setCursor } from "../../../theme/cursors";
import { useEditor, useEditorStore } from "../store";
import type { EditorState } from "../store/types";
import { markKey } from "../utils/markPlaces";
import { pageAt } from "../utils/page";
import { pressSelects } from "../utils/pressSelects";
import { useDrawnLayout } from "./drawnLayoutContext";
import { boxRaycast, PartFramesProvider, pixelNow, SQUARE, UNSEEN, usePartFrames } from "./partFrames";
import { LightAlong } from "./Shapes2D";
import { atLevel } from "../pageGl/levels";
import { atomLevels } from "../utils/pageOrder";

type Pt = { x: number; y: number };

/** Under the drawing, over the page's shapes (Shapes2D). */
const Z = -0.06;
/** How far off its line, in screen pixels, a press still takes it; how lit it is under the pointer, and selected (as a shape's: Shapes2D). */
const EDGE_PX = 5;
const LIT = 0.18;
const CHOSEN = 0.38;

/** Whether what is drawn on the page is under the pointer: an atom, a bond, a molecule in 3D, an arrow, words. */
const drawingHas = (st: EditorState) =>
  st.hovered.atomId != null || st.hovered.bondId != null || st.hovered3d != null || st.hoveredArrow != null || st.hoveredPlus != null || st.hoveredCaption != null || st.hoveredPush != null;

const segmentDistance = (p: Pt, a: Pt, b: Pt): number => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / Math.max(dx * dx + dy * dy, 1e-12)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};

/** The bracketed groups of the drawing as it stands this frame. */
function useUnitBrackets(): readonly BracketedGroup[] {
  const { atoms, bonds, opts, laidAt } = useDrawnLayout();
  return useMemo(() => (atoms.some((a) => a.sgroups?.length) ? bracketedGroups(atoms, bonds, opts, laidAt) : NO_GROUPS), [atoms, bonds, opts, laidAt]);
}
const NO_GROUPS: readonly BracketedGroup[] = [];

export default function UnitBrackets2D() {
  const groups = useUnitBrackets();
  const parts = usePartFrames();
  // (each lies as its structure does: utils/pageOrder)
  const levels = atomLevels(useEditor((s) => s.model));
  const { atoms } = useDrawnLayout();
  const levelOf = (g: BracketedGroup) => (levels.size ? (levels.get(atoms.find((a) => a.sgroups?.some((x) => x.id === g.id))?.id ?? -1) ?? 0) : 0);
  if (!groups.length) return null;
  return (
    <PartFramesProvider value={parts}>
      <group position={[0, 0, Z]}>
        {groups.map((g) => (
          <group key={g.id} userData={atLevel(levelOf(g))}>
            <UnitItem g={g} />
          </group>
        ))}
      </group>
    </PartFramesProvider>
  );
}

const UnitItem = memo(function UnitItem({ g }: { g: BracketedGroup }) {
  const store = useEditorStore();
  const { opts } = useDrawnLayout();
  const camera = useThree((st) => st.camera);
  const gl = useThree((st) => st.gl);
  const key = markKey({ unit: g.id });
  const hovered = useEditor((s) => s.hoveredMark != null && "unit" in s.hoveredMark && s.hoveredMark.unit === g.id);
  const selected = useEditor((s) => s.selMarks.has(key));
  const [glowing, setGlowing] = useState(false);
  if ((hovered || selected) && !glowing) setGlowing(true);
  const count = useMemo(() => (g.text ? shapeWordBox(g.text, opts) : null), [g, opts]);
  const box = useMemo(() => {
    const ps = [...g.lines.flat(), ...(count ? [{ x: count.x0, y: count.y0 }, { x: count.x1, y: count.y1 }] : [])];
    return ps.reduce((b, p) => ({ x0: Math.min(b.x0, p.x), y0: Math.min(b.y0, p.y), x1: Math.max(b.x1, p.x), y1: Math.max(b.y1, p.y) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  }, [g, count]);
  const raycast = useMemo(() => boxRaycast(camera, () => box, EDGE_PX), [camera, box]);
  const inCount = (p: Pt) => !!count && p.x >= count.x0 && p.x <= count.x1 && p.y >= count.y0 && p.y <= count.y1;
  const on = (p: Pt) => {
    const near = EDGE_PX * pixelNow(camera);
    return inCount(p) || g.lines.some((l) => l.some((q, i) => i > 0 && segmentDistance(p, l[i - 1], q) <= near));
  };
  const leave = useCallback(() => {
    const st = store.getState();
    if (st.hoveredMark == null || !("unit" in st.hoveredMark) || st.hoveredMark.unit !== g.id) return;
    st.setHoveredMark(null);
    setCursor(gl.domElement, null);
  }, [store, gl, g.id]);
  // (gone from under the pointer without the pointer leaving it: no longer under it)
  useEffect(() => leave, [leave]);
  const toWorld = (cx: number, cy: number): Pt => {
    const r = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  };
  return (
    <>
      {glowing && (
        <LightAlong
          along={() => g.lines.map((points) => ({ points, closed: false }))}
          made={JSON.stringify(g.lines)}
          width={bondLinePtOf(opts) * (opts.pointPx ?? NOMINAL_BOND_LENGTH / 14.4)}
          chosen={selected}
          to={selected ? CHOSEN : hovered ? LIT : 0}
          gone={() => setGlowing(false)}
        />
      )}
      <mesh
        args={[SQUARE, UNSEEN]}
        raycast={raycast}
        userData={{ takes: on }}
        onPointerMove={(e: { point: THREE.Vector3; stopPropagation: () => void }) => {
          const st = store.getState();
          if (drawingHas(st) || !on(e.point)) return leave();
          e.stopPropagation();
          st.setHoveredMark({ unit: g.id });
          setCursor(gl.domElement, null);
        }}
        onPointerOut={leave}
        onPointerDown={(e: { nativeEvent: PointerEvent; point: THREE.Vector3; stopPropagation: () => void }) => {
          const st = store.getState();
          if (e.nativeEvent.button !== 0 || drawingHas(st) || !on(e.point)) return;
          e.stopPropagation();
          const writes = g.mark.type === "SRU" && inCount(e.point);
          pressSelects(store, toWorld, e.nativeEvent, { x: e.point.x, y: e.point.y }, {
            selected: () => store.getState().selMarks.has(key),
            alone: () => {
              store.getState().selectMarkAlone(key);
              if (writes) window.setTimeout(() => store.getState().setBracketTyping({ unit: g.id }), 0);
            },
            toggle: () => store.getState().toggleMarkSel(key),
            drag: () => undefined,
            holdsView: false,
            movesSelected: false,
          });
        }}
      />
    </>
  );
});
