import * as THREE from "three";
import { pageAt } from "../utils/page";
import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { plusMeasures, plusOutline } from "../../../../lib/chem/reactionScheme";
import { useEditor, useEditorStore } from "../store";
import { COLORS } from "../../../theme/colors";
import { DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { asksForMenu, copiesOnDrag, IS_MAC } from "../../../../lib/doc/shortcuts";
import { dragCopy, pressWithKeys } from "../utils/dragCopy";
import { waitsToSee } from "../utils/pressKeys";
import { dragSelection } from "../utils/dragSelection";
import { holdOrMove, watchHold } from "../utils/holdPress";
import { pressMovedUnder } from "./viewGoal";
import { guideMove, type Held } from "../utils/guiding";
import { carriedWithMore } from "../utils/selectionScheme";
import { useDrawingStyle } from "../useDrawingStyle";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { inkOnce } from "./drawnInk";
import { useMarks } from "./markPresence";
import { useWayWith, wayOf } from "./wayWith";
import { devicePx, thinLine } from "../pageGl/units";
import { ThingGroup } from "../presenting/AwayGroup";
import { atLevel, OVER_ALL, UNDER_INK } from "../pageGl/levels";
import { useHost } from "../../../../lib/page/host";

/**
 * The "+" signs of a reaction scheme, as the drawing style draws them, in
 * the bonds' colour: each dragged to move it - or, carried by a selection
 * with more, all of that - a click selecting it alone, Ctrl or ⌘ and a click
 * adding it to the selection or taking it out; the one under the pointer
 * the one a right-click's menu is for.
 */
const ONE_LOOK = { form: "", colour: "" };
const lookOf = () => ONE_LOOK;

export default function Pluses2D() {
  const host = useHost();
  const pluses = useEditor((s) => s.pluses);
  const selPluses = useEditor((s) => s.selPluses);
  const store = useEditorStore();
  const movePlus = useEditor((s) => s.movePlus);
  const beginPanHold = useEditor((s) => s.beginPanHold);
  const endPanHold = useEditor((s) => s.endPanHold);
  const setHoveredPlus = useEditor((s) => s.setHoveredPlus);
  const style = useDrawingStyle();
  const drawn = useDrawnLayout();
  const { opts } = drawn;
  // (those that went with a structure, drawn on as it leaves: utils/appear `plusesLeft`)
  const leaving = useEditor((s) => s.leaving);
  const { camera, gl } = useThree();
  const canvas = gl.domElement as HTMLCanvasElement;
  const toWorld = (cx: number, cy: number) => {
    const rect = canvas.getBoundingClientRect();
    const v = new THREE.Vector3(
      ((cx - rect.left) / rect.width) * 2 - 1,
      -(((cy - rect.top) / rect.height) * 2 - 1),
      0,
    );
    const p = pageAt(v.x, v.y, camera);
    return { x: p.x, y: p.y };
  };
  const dragRef = useRef<{ id: number; offx: number; offy: number; gesture: string } | null>(null);

  // one shape for every "+", about its middle
  const measures = useMemo(() => plusMeasures(style, NOMINAL_BOND_LENGTH), [style]);
  // thinner than a device pixel, a device pixel wide and as much fainter,
  // painted once (pageGl/units `thinLine`, components/drawnInk): a zoom
  // changes its shape only once the view is out far enough for that
  const dpr = useThree((st) => st.viewport.dpr);
  const thin = useDrawnZoom((z) => thinLine(measures.thickness, devicePx(z, dpr)).ink);
  const thickness = measures.thickness / thin;
  // (each material at its strength as it is drawn: every "+" has its own)
  const ink = (strength: number) => (m: THREE.MeshBasicMaterial | null) => void (m && inkOnce(m, thin * strength));
  // (one put down with a structure, coming into view as that does)
  const wayWith = useWayWith();
  // (and one put down, or gone, by itself: utils/markPresence)
  const marks = useMarks("plus", pluses, lookOf);
  const geometry = useMemo(() => {
    const outline = plusOutline({ x: 0, y: 0 }, { ...measures, thickness });
    return new THREE.ShapeGeometry(new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, p.y))));
  }, [measures, thickness]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const fill = opts.bondColor ?? "black";

  return (
    <group>
      {pluses.map((p) => {
        const way = wayWith(`plus:${p.id}`, p) ?? marks.wayIn(p.id);
        return (
        <ThingGroup key={p.id} thing={`plus:${p.id}`}>
        <group
          position={[p.x, p.y, 0.02]}
          scale={way ? [way.size, way.size, 1] : 1}
          userData={atLevel(p.level)}
          onPointerOver={() => setHoveredPlus(p.id)}
          onPointerOut={() => setHoveredPlus(null)}
          onPointerDown={(e) => {
            // a right press is the menu's, or the view's to move - and on a Mac a Ctrl-press, the system's right-click
            if (((e as any).button ?? (e as any).nativeEvent?.button ?? 0) !== 0) return;
            if (e.nativeEvent && asksForMenu(e.nativeEvent, IS_MAC)) return;
            // (one press, one move: the "+" and the square round it are both
            // under the pointer, and each would hand the press here again)
            e.stopPropagation();
            const cx = (e as any).clientX ?? (e as any).nativeEvent?.clientX;
            const cy = (e as any).clientY ?? (e as any).nativeEvent?.clientY;
            // (Ctrl or ⌘, Shift or the copy key held: a click as the button comes up - added or taken out, or as with no key - and a
            //  drag a move kept on one axis with Shift, or of a copy with the copy key: utils/pressKeys, utils/dragCopy)
            if (e.nativeEvent && waitsToSee(e.nativeEvent)) {
              pressWithKeys(store, toWorld, e.nativeEvent, { kind: "plus", id: p.id }, {
                click: (kind) => {
                  const sk = store.getState();
                  if (kind === "toggle") sk.togglePlusSel(p.id);
                  else if (!carriedWithMore(store, "plus", p.id)) {
                    sk.clearSel();
                    sk.selectPluses([p.id]);
                  }
                  sk.suppressDoubleClick(DOUBLE_CLICK_MS);
                },
              });
              return;
            }
            beginPanHold((e as any).pointerId ?? (e as any).nativeEvent?.pointerId ?? null);
            if (carriedWithMore(store, "plus", p.id)) {
              const ended = (u: PointerEvent) => {
                endPanHold(u.pointerId);
                store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
              };
              // (dragged, the selection goes; held still, the "+" taken - or the selection kept, it in it: utils/holdPress)
              holdOrMove(store, toWorld, e.nativeEvent ?? { clientX: cx, clientY: cy }, { kind: "plus", id: p.id }, { moved: (m) => dragSelection(store, toWorld, { x: cx, y: cy }, ended, { first: m }), click: ended }, { still: () => !pressMovedUnder(camera) });
              return;
            }
            const at = toWorld(cx, cy);
            dragRef.current = { id: p.id, offx: p.x - at.x, offy: p.y - at.y, gesture: `move-${performance.now()}` };
            let moved = false;
            // (lined up with what is near as it goes, as the selection is with it alone selected: docs/PRESENTING.md, *Guides*)
            const guide = guideMove(store, toWorld, { x: cx, y: cy }, { plus: p.id });
            let last: PointerEvent | null = null;
            const put = (ev: PointerEvent, keys: Held) => {
              const d = dragRef.current;
              if (!d) return;
              const q = toWorld(ev.clientX, ev.clientY);
              const by = guide.step(q.x - at.x, q.y - at.y, keys);
              movePlus(d.id, at.x + by.x + d.offx, at.y + by.y + d.offy, d.gesture);
            };
            const onMove = (ev: PointerEvent) => {
              if (!dragRef.current) return;
              if (!moved && Math.hypot(ev.clientX - cx, ev.clientY - cy) < MOV_PX) return;
              // (the copy key pressed since the button went down: a copy, as from a press with it)
              if (!moved && copiesOnDrag(ev)) {
                const ended = (u: PointerEvent) => {
                  endPanHold(u.pointerId);
                  store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
                };
                quit();
                if (!dragCopy(store, toWorld, { x: cx, y: cy }, { kind: "plus", id: p.id }, ended, ev)) ended(ev);
                return;
              }
              moved = true;
              stopHold();
              last = ev;
              put(ev, ev);
            };
            // (Shift and the guides held off from the moment they are pressed or let go, the pointer still or not)
            // (Escape - and an undo, which lets a gesture go by it (store/gesture) - lets it go: back where it was, no step left; the
            //  button's coming up still ends the press, and is no click)
            let letGo = false;
            const onKey = (k: KeyboardEvent) => {
              if (!moved || !last) return;
              if (k.key !== "Escape") return put(last, k);
              if (k.type !== "keydown") return;
              k.preventDefault();
              k.stopPropagation();
              letGo = true;
              const d = dragRef.current;
              dragRef.current = null;
              guide.end();
              if (d) store.getState().dropGesture(`plus:${d.id}:${d.gesture}`);
            };
            const quit = () => {
              stopHold();
              dragRef.current = null;
              guide.end();
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", onUp, true);
              host.removeEventListener("keydown", onKey, true);
              host.removeEventListener("keyup", onKey, true);
            };
            const onUp = (ev: PointerEvent) => {
              quit();
              try {
                endPanHold(ev.pointerId);
              } catch {
                endPanHold(null);
              }
              if (letGo) store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
              // (a click: it alone selected)
              if (!moved) {
                const s = store.getState();
                s.clearSel();
                s.selectPluses([p.id]);
                s.suppressDoubleClick(DOUBLE_CLICK_MS);
              }
            };
            // (held still, it taken alone and dragged from there - utils/holdPress: none with a key held)
            const stopHold = watchHold(
              store,
              toWorld,
              e.nativeEvent ?? { clientX: cx, clientY: cy },
              { kind: "plus", id: p.id },
              () => {
                if (moved) return false;
                quit();
                return true;
              },
              { still: () => !pressMovedUnder(camera) },
            );
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp, true);
            host.addEventListener("keydown", onKey, true);
            host.addEventListener("keyup", onKey, true);
          }}
        >
          <mesh geometry={geometry}>
            <meshBasicMaterial ref={ink(way?.strength ?? 1)} color={fill} toneMapped={false} depthTest={false} depthWrite={false} />
          </mesh>
          {/* (selected: lit round, as a shape is) */}
          {selPluses.has(p.id) && (
            <mesh position={[0, 0, -0.006]} userData={OVER_ALL}>
              <circleGeometry args={[0.55, 32]} />
              <meshBasicMaterial {...UNDER_INK} color={COLORS.highlight} transparent opacity={0.38 * (way?.strength ?? 1)} depthTest={false} depthWrite={false} toneMapped={false} />
            </mesh>
          )}
          {/* an invisible square round it, easier to take hold of */}
          <mesh position={[0, 0, -0.005]}>
            <boxGeometry args={[0.8, 0.8, 0.001]} />
            <meshBasicMaterial transparent opacity={0} depthTest={false} depthWrite={false} />
          </mesh>
        </group>
        </ThingGroup>
        );
      })}
      {/* (nothing of these takes the pointer) */}
      {marks.gone.map(({ key, item: p, strength }) => (
        <group key={key} position={[p.x, p.y, 0.02]} userData={atLevel(p.level)}>
          <mesh geometry={geometry}>
            <meshBasicMaterial ref={ink(strength)} color={fill} toneMapped={false} depthTest={false} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {drawn.leaving?.size
        ? leaving.flatMap((l) =>
            (drawn.leaving!.has(l.atoms[0].id) ? (l.pluses ?? []) : []).flatMap((p) => {
              const way = pluses.some((x) => x.id === p.id) ? null : wayOf(drawn, l.atoms[0].id, p);
              return way
                ? [
                    <group key={`gone-${p.id}`} position={[p.x, p.y, 0.02]} scale={[way.size, way.size, 1]} userData={atLevel(p.level)}>
                      <mesh geometry={geometry}>
                        <meshBasicMaterial ref={ink(way.strength)} color={fill} toneMapped={false} depthTest={false} depthWrite={false} />
                      </mesh>
                    </group>,
                  ]
                : [];
            }),
          )
        : null}
    </group>
  );
}
