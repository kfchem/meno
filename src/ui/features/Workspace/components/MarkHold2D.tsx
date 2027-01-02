/**
 * Marks a hand can move (docs/EDITOR-2D.md, *Charges, R and S put by
 * hand*): an atom's charge - with its radical's dots - its R or S, and a
 * bond's E or Z. Each is taken hold of on its own letters, and nowhere
 * else - next to it the atom is the atom's - lit as the pointer is on it,
 * and dragged it goes where the pointer takes it, to stay there: kept with
 * the drawing, as one step. As it goes it snaps back onto the place the
 * drawing puts it, and level or plumb with its atom and its neighbours'
 * marks, guides showing it - Alt (⌘) held, it does not. Two clicks on one
 * put it back where the drawing puts it.
 *
 * A click on one selects it, as a click selects anything (docs/EDITOR-2D.md,
 * *Selecting*); Ctrl (⌘) with it adds it to the selection or takes it out;
 * held still, it is taken hold of. Selected, it is shaded as all that is
 * selected is, and a drag of it moves the selection.
 */
import * as THREE from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { isTail, labelSetOf, layoutMolecule, markExtent, placeLabel, type Atom, type Bond, type LabelSet, type LayoutOptions, type TextItem } from "../../../../lib/chem/layout2d";
import { ALPHA, COLORS } from "../../../theme/colors";
import { setCursor } from "../../../theme/cursors";
import { levelStep, restingAt } from "./ringTiming";
import { DOUBLE_CLICK_MS } from "../constants";
import type { MarkOf } from "../document";
import { useEditorStore, useEditor } from "../store";
import { pageAt } from "../utils/page";
import { holdsGuidesOff } from "../utils/guiding";
import { hideMark, markKey, markLines, marksShown, markSnapped, showMark, type MarkShown } from "../utils/markPlaces";
import { pressSelects } from "../utils/pressSelects";
import { rightDragPush } from "../utils/rightDrag";
import { GUIDE_HOLD_PX, GUIDE_PX } from "../presenting/guides";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { SHADE } from "./selectionShade";
import { ROUND } from "./roundLight";
import { RoundMaterial } from "./RoundMaterial";

type Pt = { x: number; y: number };

/** How strongly the light behind a mark under the pointer shows. */
const LIT = 0.22;
/** How strongly the shade behind a selected mark shows: as all else selected is shaded (components/selectionShade). */
const CHOSEN = ALPHA.highlight * SHADE;

/** Whether two marks are the same one. */
const sameMark = (p: MarkOf | null, q: MarkOf | null) => JSON.stringify(p) === JSON.stringify(q);

/**
 * A mark taken hold of: where its middle is (`at`), how far its letters
 * reach from it either way, what it is of and the point it is measured
 * from (`from`: the atom, or the bond's middle), how large an em of the
 * labels is - all on the page - and where the drawing itself puts it
 * (`own`, worked out only as a drag of it begins). Shown to the page's box
 * and its moves as it is (utils/markPlaces `marksShown`).
 */
export function MarkHold({ of, at, halfW, halfH, from, em, own }: { of: MarkOf; at: Pt; halfW: number; halfH: number; from: Pt; em: number; own: () => Pt | null }) {
  const store = useEditorStore();
  const key = markKey(of);
  const hovered = useEditor((s) => sameMark(s.hoveredMark, of));
  const selected = useEditor((s) => s.selMarks.has(key));
  const { camera, gl, invalidate } = useThree();
  const light = useRef<THREE.MeshBasicMaterial>(null);
  const lit = useRef(restingAt(0));
  // (the place it is dragged from, as the drag began - and what it is measured from then)
  const now = useRef({ at, from, em, own });
  now.current = { at, from, em, own };
  // (shown to the page's box and its moves: a new one each time it is shown otherwise - one a move began with is left as it was)
  useEffect(() => {
    const shown: MarkShown = { of, at, halfW, halfH, from, em, own: () => now.current.own() };
    showMark(store, shown);
    return () => hideMark(store, shown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `of` by what it says
  }, [store, key, at.x, at.y, halfW, halfH, from.x, from.y, em]);
  useFrame((_, dt) => {
    const m = light.current;
    if (!m) return;
    if (!levelStep(lit.current, Math.max(hovered ? LIT : 0, selected ? CHOSEN : 0), dt)) return;
    m.opacity = lit.current.at;
    invalidate();
  });
  // gone from under the pointer without the pointer leaving it: no longer under it
  useEffect(
    () => () => {
      const s = store.getState();
      if (sameMark(s.hoveredMark, of)) {
        s.setHoveredMark(null);
        setCursor(gl.domElement, null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `of` by what it says
    [store, gl, JSON.stringify(of)],
  );
  const toWorld = (cx: number, cy: number): Pt => {
    const r = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  };
  return (
    <group position={[at.x, at.y, 0.06]}>
      <mesh
        geometry={ROUND}
        scale={[2 * halfW, 2 * halfH, 1]}
        renderOrder={3}
        onPointerOver={(e) => {
          e.stopPropagation();
          store.getState().setHoveredMark(of);
          setCursor(gl.domElement, "move");
        }}
        onPointerMove={(e) => e.stopPropagation()}
        onPointerOut={() => {
          const s = store.getState();
          if (sameMark(s.hoveredMark, of)) s.setHoveredMark(null);
          setCursor(gl.domElement, null);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          store.getState().putMark(of, null);
          store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
        }}
        onPointerDown={(e) => {
          const ev = e.nativeEvent;
          // (a Mac's Ctrl-press on a charge is the right press's: it draws an electron-pushing arrow from its atom - utils/rightDrag)
          if (ev.button !== 0 || rightDragPush(store.getState(), ev) != null) return;
          // (its, not the atom's under it)
          e.stopPropagation();
          const p0 = toWorld(ev.clientX, ev.clientY);
          // (dragged by itself: where the pointer takes it, snapped - the view held still from the press, and let go, by the press)
          const drag = (first: PointerEvent) => {
            const start = now.current;
            const gesture = `mark-${performance.now()}`;
            const p1 = toWorld(ev.clientX + 1, ev.clientY);
            const px = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
            const snaps = { own: start.own(), lines: markLines(of, start.from, marksShown(store).values(), store.getState().model.bonds) };
            let held: { x?: boolean; y?: boolean } = {};
            const guides = (lines: ReturnType<typeof markSnapped>["guides"]) => {
              const s = store.getState();
              if (lines.length || s.guides) s.setGuides(lines.length ? { lines, marks: [] } : null);
            };
            const onMove = (m: PointerEvent) => {
              const q = toWorld(m.clientX, m.clientY);
              const mid = { x: start.at.x + q.x - p0.x, y: start.at.y + q.y - p0.y };
              const snap = holdsGuidesOff(m) ? { at: mid, own: false, guides: [], x: false, y: false } : markSnapped(mid, snaps, GUIDE_PX * px, GUIDE_HOLD_PX * px, held);
              held = { x: snap.x, y: snap.y };
              guides(snap.guides);
              // (where it is now, from what it is of: as it is measured as the drag goes on - or, on the drawing's own place, put back)
              const base = now.current.from;
              store.getState().putMark(of, snap.own ? null : { x: (snap.at.x - base.x) / start.em, y: (snap.at.y - base.y) / start.em }, gesture);
            };
            const onUp = () => {
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", onUp, true);
              guides([]);
            };
            onMove(first);
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp, true);
          };
          pressSelects(store, toWorld, ev, p0, {
            selected: () => store.getState().selMarks.has(key),
            alone: () => store.getState().selectMarkAlone(key),
            toggle: () => store.getState().toggleMarkSel(key),
            drag,
            holdsView: true,
          });
        }}
      >
        <RoundMaterial ref={light} color={COLORS.highlight} transparent opacity={0} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * The atoms' charges as the drawing sets them, each taken hold of on its
 * own ink (`MarkHold`): after a label, beside it or beside a bare vertex,
 * or where a hand put it.
 */
export function ChargeHolds2D() {
  const { atoms, bonds, layout, opts, laidAt } = useDrawnLayout();
  // (the view's zoom only where labels are sized on the screen: in the drawing's own units, a zoom leaves them as they are)
  const labelZoom = useDrawnZoom((z) => (opts.units === "px" ? z : null));
  const holds = useMemo(() => {
    const set = labelSetOf(opts);
    const sizeOf = (t: TextItem) => (labelZoom != null ? t.fontPx / Math.max(labelZoom, 1e-6) : t.fontPx);
    const out: { id: number; at: Pt; halfW: number; halfH: number; from: Pt; em: number; own: () => Pt | null }[] = [];
    for (const t of layout.texts) {
      const index = t.beside ? t.markOf : t.atom;
      const a = index != null ? atoms[index] : undefined;
      if (!a || index == null) continue;
      const size = sizeOf(t);
      const e = chargeExtent(t, size, set);
      if (!e) continue;
      const at = { x: e.x, y: e.y };
      // (where the drawing itself puts it: here, where no hand put it - else laid out again, its structure alone, with none)
      const own = () => (a.chargeAt ? ownCharge(atoms, bonds, opts, laidAt, index, sizeOf, set) : at);
      out.push({ id: a.id, at, halfW: e.halfW, halfH: e.halfH, from: { x: a.x, y: a.y }, em: size, own });
    }
    return out;
  }, [layout, atoms, bonds, opts, laidAt, labelZoom]);
  return (
    <group>
      {holds.map((h) => (
        <MarkHold key={h.id} of={{ atom: h.id, kind: "charge" }} at={h.at} halfW={h.halfW} halfH={h.halfH} from={h.from} em={h.em} own={h.own} />
      ))}
    </group>
  );
}

/** Where a label `t` sets its charge and its radical's dots - those of an atom's label after its symbol, or all of one beside it - if it sets any. */
function chargeExtent(t: TextItem, size: number, set: LabelSet): { x: number; y: number; halfW: number; halfH: number } | null {
  const runs = t.runs ?? [{ text: t.text }];
  const anchor = t.anchorRun ?? 0;
  // (most labels set none: nothing is placed for them)
  if (!t.beside && !runs.some((_, k) => isTail(runs, k, anchor))) return null;
  const placed = placeLabel(t, size, set);
  const tail = placed.filter((_, k) => (t.beside ? true : isTail(runs, k, anchor)));
  return tail.length ? markExtent(tail, set) : null;
}

/**
 * Where the drawing itself puts the charge of the atom at `index` - its middle - with none put by hand: its structure laid out again
 * alone, the charge's place taken from it.
 */
function ownCharge(atoms: readonly Atom[], bonds: readonly Bond[], opts: LayoutOptions, zoom: number, index: number, sizeOf: (t: TextItem) => number, set: LabelSet): Pt | null {
  const near = new Map<number, number[]>();
  for (const b of bonds) {
    near.set(b.a1, [...(near.get(b.a1) ?? []), b.a2]);
    near.set(b.a2, [...(near.get(b.a2) ?? []), b.a1]);
  }
  const order = [index];
  const at = new Map([[index, 0]]);
  for (let k = 0; k < order.length; k++) {
    for (const j of near.get(order[k]) ?? []) {
      if (at.has(j)) continue;
      at.set(j, order.length);
      order.push(j);
    }
  }
  const part = order.map((j) => {
    if (j !== index) return atoms[j];
    const { chargeAt: _put, ...rest } = atoms[j];
    return rest;
  });
  const partBonds = bonds.filter((b) => at.has(b.a1) && at.has(b.a2)).map((b) => ({ ...b, a1: at.get(b.a1)!, a2: at.get(b.a2)! }));
  for (const t of layoutMolecule(part, partBonds, opts, zoom).texts) {
    if ((t.beside ? t.markOf : t.atom) !== 0) continue;
    const e = chargeExtent(t, sizeOf(t), set);
    if (e) return { x: e.x, y: e.y };
  }
  return null;
}
