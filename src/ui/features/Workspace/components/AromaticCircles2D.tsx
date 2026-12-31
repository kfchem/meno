import * as THREE from "three";
import * as React from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef, useState, useEffect } from "react";
import { useEditor, useEditorStore } from "../store";
import { ringRested, ringUnder } from "./ringUnder";
import { circlePoints, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { endsDrag, movePress, startPress, type Press } from "../utils/press";
import { circlesToGive } from "../utils/rings";
import CapJoinLine from "./CapJoinLine";
import { drawnInk } from "./drawnInk";
import { thinLine } from "../pageGl/units";
import { editorLayoutOptions } from "../layoutOptions";
import { useDrawingStyle } from "../useDrawingStyle";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { TAU, follow, frameStep } from "../../../theme/motion";
import JoinedGroup from "../presenting/AwayGroup";
import { strengthOf } from "../utils/appear";
import { circleAtoms } from "./structureStrength";

/** The atoms a circle is round, by their ids: its ring's, or the two seen along their bond, by its key - or, one of a ring seen in perspective, which has none, the atom nearest its middle. */
function ringAtoms(c: { c: { x: number; y: number }; key?: string }, atoms: readonly { id: number; x: number; y: number }[]): number[] {
  if (c.key) return (c.key.match(/\d+/g) ?? []).map(Number);
  const far = (a: { x: number; y: number }) => Math.hypot(a.x - c.c.x, a.y - c.c.y);
  return atoms.length ? [atoms.reduce((n, a) => (far(a) < far(n) ? a : n)).id] : [];
}
import { atLevel } from "../pageGl/levels";

export default function AromaticCircles2D() {
  const { camera, invalidate } = useThree();
  const style = useDrawingStyle();
  const { toggleRing } = useEditor();
  // the rings' circles come with the rest of the drawing
  const { atoms, bonds, opts, layout, growing, leaving, held, levels, goingOver } = useDrawnLayout();
  const [now, setNow] = useState(0);
  // each circle as last laid out, with how far it is in view; the preview's
  // last place, with how far it is in view
  const circleSeen = useRef(new Map<string, { level: number; c: any; atom: number; gone: boolean; byWay?: boolean }>());
  const circleOn = useRef(new Set<string>());
  const previewSeen = useRef<{ level: number; on: boolean; last: { x: number; y: number; inner: number; outer: number } | null }>({
    level: 0,
    on: false,
    last: null,
  });
  const [, setFrame] = useState(0);
  useFrame((_, dt) => {
    // `now` only drives the hover ring's expand animation (~780 ms). Updating
    // it on every frame re-rendered this component continuously, which would
    // defeat on-demand rendering.
    if (hoverStart != null && performance.now() - hoverStart < 780) {
      setNow(performance.now());
      invalidate();
    }
    const d = frameStep(dt);
    let moving = false;
    for (const [k, e] of circleSeen.current) {
      const to = circleOn.current.has(k) ? 1 : 0;
      if (e.level !== to && !e.byWay) {
        const n = follow(e.level, to, d, TAU.quick);
        e.level = Math.abs(n - to) < 0.01 ? to : n;
        moving = true;
      }
      if (e.level === 0 && to === 0) circleSeen.current.delete(k);
    }
    const p = previewSeen.current;
    const pTo = p.on ? 1 : 0;
    if (p.level !== pTo) {
      const n = follow(p.level, pTo, d, TAU.quick);
      p.level = Math.abs(n - pTo) < 0.01 ? pTo : n;
      moving = true;
    }
    if (moving) {
      setFrame((f) => f + 1);
      invalidate();
    }
  });

  // hover-preview ring after 500ms over ring center; enabled state is stored per-ring in store
  const [hoverCenter, setHoverCenter] = useState<{
    x: number;
    y: number;
    r: number;
  } | null>(null);
  const [hoverStart, setHoverStart] = useState<number | null>(null);
  // (the view's zoom, while there is a circle or a preview to draw: their
  // lines are as wide as a bond's on the screen - with none, a zoom draws
  // nothing here again)
  const zoom = useDrawnZoom((z) => (hoverCenter || circleSeen.current.size || ((layout as any).circles ?? []).length ? z : 0));

  // Every ring's circle that can be turned on, as it would be drawn, to
  // discover ring centers even when enabled=false: the circles alone, not the drawing
  // laid out again with them, and the same at any zoom - worked out when
  // the pointer looks for one, for the drawing as it stands then, rather
  // than at every frame the drawing moves (a drag, a glide)
  const prevOpts: LayoutOptions = useMemo(() => editorLayoutOptions(style), [style]);
  const drawing = useRef({ atoms, bonds, prevOpts });
  drawing.current = { atoms, bonds, prevOpts };
  const ringsFound = useRef<{
    of: typeof drawing.current;
    centers: Array<{ x: number; y: number; r: number; key?: string }>;
  } | null>(null);
  // Detect approximate ring centers to use as hover targets
  const previewCenters = () => {
    const now = drawing.current;
    const was = ringsFound.current;
    if (was && was.of.atoms === now.atoms && was.of.bonds === now.bonds && was.of.prevOpts === now.prevOpts) {
      return was.centers;
    }
    const cs = circlesToGive(now.atoms, now.bonds, now.prevOpts).map((c) => ({ x: c.c.x, y: c.c.y, r: c.r, key: c.key }));
    ringsFound.current = { of: now, centers: cs };
    return cs;
  };

  const { gl } = useThree();
  const dpr = useThree((st) => st.viewport.dpr);
  const store = useEditorStore();

  // keep latest hover state in refs to avoid stale closures in DOM handlers
  const hoverCenterRef = useRef<typeof hoverCenter>(null);
  const hoverStartRef = useRef<number | null>(null);
  const pendingToggleRef = useRef(false);
  // (the press the button is down for: one that goes further than a click's wobble drags the view, and the click it ends in turns no
  //  circle, though the ring it began in lies under it still, moved along with the view)
  const press = useRef<Press | null>(null);
  // where the pointer last was on the canvas, and the look for the ring under it again: a change of the drawing under a still pointer
  const pointerAt = useRef<{ x: number; y: number } | null>(null);
  const restedAgain = useRef<() => void>(() => {});
  useEffect(() => {
    hoverCenterRef.current = hoverCenter;
  }, [hoverCenter]);
  useEffect(() => {
    hoverStartRef.current = hoverStart;
    // (a frame as a ring is come to and as it is left: the canvas draws on demand, and the frames of the preview's coming and going follow from it)
    invalidate();
  }, [hoverStart, invalidate]);

  // The drawing changing under a pointer that has not moved (an undo or
  // redo, a ring taken away or moved): the ring it rests on is looked for
  // again, so the preview follows - and with none under it, eases out
  useEffect(() => {
    restedAgain.current();
  }, [atoms, bonds]);

  // DOM event listeners on the canvas element; no raycast needed
  React.useEffect(() => {
    const el = gl.domElement as HTMLElement;
    if (!el) return;
    // a ring's circle within 40 px of the pointer, the nearest - none with an atom or a bond under it, whose the press is
    const circleAt = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      const cw = el.clientWidth || 1;
      const ch = el.clientHeight || 1;
      const onScreen = (c: { x: number; y: number }) => {
        const v = new THREE.Vector3(c.x, c.y, 0).project(camera as THREE.Camera);
        return { x: ((v.x + 1) / 2) * cw, y: ((-v.y + 1) / 2) * ch };
      };
      const { hovered } = store.getState();
      const found = ringUnder(previewCenters(), { x: e.clientX - rect.left, y: e.clientY - rect.top }, onScreen, hovered.atomId != null || hovered.bondId != null);
      return found ? { x: found.x, y: found.y, r: found.r, key: found.key } : null;
    };
    const dwelt = () => {
      const hs = hoverStartRef.current;
      return hs != null && performance.now() - hs >= 500;
    };
    const rested = (clientX: number, clientY: number) => {
      // (what is dragged or turned goes with the pointer: no ring is pointed at, and none is looked for, till it is let go -
      //  worked out at each move, every ring of the drawing was found again for each)
      if (store.getState().panHold.active) {
        setHoverCenter(null);
        setHoverStart(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      const cw = el.clientWidth || 1;
      const ch = el.clientHeight || 1;
      const onScreen = (c: { x: number; y: number }) => {
        const v = new THREE.Vector3(c.x, c.y, 0).project(camera as THREE.Camera);
        return { x: ((v.x + 1) / 2) * cw, y: ((-v.y + 1) / 2) * ch };
      };
      const { hovered } = store.getState();
      // (the hover as it is now, not as it was when these were set up:
      // a move over the same circle does not start its wait again)
      const { found, changed } = ringRested(
        hoverCenterRef.current,
        previewCenters(),
        { x: clientX - rect.left, y: clientY - rect.top },
        onScreen,
        hovered.atomId != null || hovered.bondId != null,
      );
      if (found) {
        if (changed) setHoverStart(performance.now());
        setHoverCenter({ x: found.x, y: found.y, r: found.r, key: found.key } as typeof hoverCenter);
      } else {
        setHoverCenter(null);
        setHoverStart(null);
      }
    };
    const onMove = (e: PointerEvent) => {
      if (press.current) press.current = movePress(press.current, e.clientX, e.clientY);
      pointerAt.current = { x: e.clientX, y: e.clientY };
      rested(e.clientX, e.clientY);
    };
    restedAgain.current = () => {
      const at = pointerAt.current;
      if (at && hoverCenterRef.current) rested(at.x, at.y);
    };
    const onLeave = () => {
      pointerAt.current = null;
      setHoverCenter(null);
      setHoverStart(null);
    };
    el.addEventListener("pointerleave", onLeave);
    const onClick = (e: MouseEvent) => {
      const dragged = endsDrag(press.current, e.clientX, e.clientY);
      press.current = null;
      if (dragged) {
        pendingToggleRef.current = false;
        return;
      }
      // recompute hit at click time
      const found = circleAt(e);
      if ((pendingToggleRef.current && found) || (found && dwelt())) {
        if (found?.key) toggleRing(found.key);
        pendingToggleRef.current = false;
        e.stopPropagation();
        e.preventDefault();
      }
    };
    const onPointerDownCapture = (e: PointerEvent) => {
      press.current = startPress(e.clientX, e.clientY);
      pendingToggleRef.current = false;
      // (the right button's opens the menu or moves the view, here as elsewhere)
      if (e.button === 0 && circleAt(e) && dwelt()) {
        pendingToggleRef.current = true; // mark for click to handle once
        e.stopPropagation();
        e.preventDefault();
      }
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("click", onClick);
    // capture to precede React handlers that might consume click for other tools
    el.addEventListener("pointerdown", onPointerDownCapture, {
      capture: true,
    } as any);
    return () => {
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("click", onClick);
      el.removeEventListener("pointerdown", onPointerDownCapture, {
        capture: true,
      } as any);
    };
  }, [gl, camera, store, toggleRing]);

  // Each circle comes into view as it is turned on - opening out a little
  // as it fades in - and goes out of it as it is turned off; the preview of
  // one fades in and out the same way (TAU.quick). One of a structure coming
  // into view or leaving the page is drawn whole, its line as fine and as
  // strong as the structure's are (utils/appear): it comes with it, and is
  // gone with it.
  const circlesNow = ((layout as any).circles ?? []) as any[];
  {
    const now = new Set<string>();
    const of = circleAtoms(layout, atoms);
    circlesNow.forEach((c, i) => {
      const k = c.key ?? `circle-${i}`;
      now.add(k);
      const atom = of[i];
      const e = circleSeen.current.get(k) ?? { level: growing?.has(atom) || held?.has(atom) ? 1 : 0, c, atom, gone: false };
      e.c = c;
      e.atom = atom;
      e.gone = !!leaving?.has(atom);
      // (the drawing going over from one with it to one without, or back: as large as that says, in step with the double bonds it stands for - and there, or gone, as that ends)
      if (goingOver || e.byWay) e.level = layout.faint?.circles?.[i] ?? 1;
      e.byWay = goingOver;
      circleSeen.current.set(k, e);
    });
    for (const [k, e] of circleSeen.current) if ((e.gone || e.byWay) && !now.has(k)) circleSeen.current.delete(k);
    circleOn.current = now;
  }
  const preview = (() => {
    if (!hoverCenter || hoverStart == null) return null;
    const dt = now - hoverStart; // ms since hover
    if (dt < 500) return null;
    const t = Math.min(1, (dt - 500) / 220);
    const ease = 1 - Math.pow(1 - t, 3);
    const targetR = hoverCenter.r * 0.5; // match layout default scaling
    const thicknessWorld = Math.max(prevOpts.lineWidthPx / Math.max(zoom, 1e-6), targetR * 0.06);
    const outer = Math.max(thicknessWorld * 1.2, targetR * (0.7 + 0.3 * ease));
    const inner = Math.max(0, outer - thicknessWorld);
    // (none for a ring whose circle is already on)
    if (circlesNow.some((c) => c.key === (hoverCenter as any).key)) return null;
    return { x: hoverCenter.x, y: hoverCenter.y, inner, outer };
  })();
  if (preview) previewSeen.current.last = preview;
  previewSeen.current.on = !!preview;
  const lastPreview = previewSeen.current.last;
  // (each on the level of the page its structure is on)
  const levelled = new Map(levels?.flatMap((l) => l.drawn.layout.circles.map((c) => [c as unknown, l.level] as const)));
  return (
    <group>
      {[...circleSeen.current.entries()].map(([k, { level, c, atom }]) => {
        // (an ellipse, for a ring seen in perspective)
        const grow = 0.85 + 0.15 * level;
        const pts: [number, number, number][] = circlePoints(c).map((p) => [
          c.c.x + (p.x - c.c.x) * grow,
          c.c.y + (p.y - c.c.y) * grow,
          0,
        ]);
        const lw =
          opts.units === "world"
            ? opts.lineWidthPx * Math.max(zoom, 1e-6)
            : opts.lineWidthPx;
        // (as large as its structure is shown, one coming in as it grows with it: `Circle.times`)
        // (thinner than a device pixel, a device pixel wide and as faint as the bonds: components/drawnInk)
        const thin = thinLine(lw * (c.times ?? 1), 1 / Math.max(dpr, 1));
        return (
          <JoinedGroup key={k} atoms={() => ringAtoms(c, atoms)}>
          <group userData={atLevel(levelled.get(c))}>
          <CapJoinLine
            points={pts}
            color={c.color ?? opts.bondColor ?? "black"}
            lineWidth={thin.width}
            cap="butt"
            join="miter"
            miterLimit={2}
            depthTest={false}
            depthWrite={false}
            renderOrder={25}
            opacity={level * strengthOf(atom, growing, held) * drawnInk(opts, zoom, dpr).ink}
          />
          </group>
          </JoinedGroup>
        );
      })}
      {/* hover preview ring (gray), opening out as it fades in */}
      {lastPreview && previewSeen.current.level > 0 && (
        <mesh position={[lastPreview.x, lastPreview.y, 0]} renderOrder={24}>
          <ringGeometry args={[lastPreview.inner, lastPreview.outer, 64]} />
          <meshBasicMaterial
            color="#999"
            transparent
            opacity={0.85 * previewSeen.current.level}
            depthTest={false}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}
