import { devicePx, thinLine } from "../pageGl/units";
import { frameStep } from "../../../theme/motion";
import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor } from "../store";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { strokeTarget } from "../utils/stroke";
import { useDrawnLayout } from "./drawnLayoutContext";
import { useDragLines } from "./dragLines";
import { bondLengthFrom } from "../utils/magnified";
import { FREE_BLEND_S, SNAP_SPRING, easeOutCubic, freedAngle, springAngle } from "../utils/angleSpring";

// Preview for a stroke drawn out of an atom (see utils/stroke).
// - Works out where the bond the pointer is leading ends - springing round
//   to the snapped angle, following the pointer exactly once a bond stroke
//   has paused, straight onto an atom it closes onto - and publishes that as
//   the gesture's preview: the drawing itself (DrawnLayout) lays the bond out
//   there, joined to the rest as it will be once dropped.
// - Draws only what is not the drawing: a thin line from the atom it leaves
//   to the pointer and a small dot at each end, in the one look of whatever
//   is moved or drawn out (components/dragLines).
export default function ExtendPreview2D() {
  const model = useEditor((s) => s.model);
  const extend = useEditor((s) => s.extend);
  const setExtendPreview = useEditor((s) => s.setExtendPreview);
  const { camera, gl, invalidate } = useThree();
  // The drawing's own line, in world units.
  const lineWidthWorld = useDrawnLayout().opts.lineWidthPx;
  const marks = useDragLines();
  // The shown angle springs to the snapped one; length stays a bond's.
  const curAngRef = useRef(0);
  const angVelRef = useRef(0);
  const lastTip = useRef<{ x: number; y: number } | null>(null);
  // Letting go of the grid eases from the snapped bond to the pointer.
  const freeing = useRef<{ t: number; ang: number } | null>(null);
  const wasFree = useRef(false);

  useFrame((_, dtRaw) => {
    // Angle smoothing runs while the gesture is active (on-demand rendering).
    if (extend.active) invalidate();
    const ptr = extend.pointer;
    const target =
      extend.active && extend.stroke && ptr
        ? strokeTarget(model, extend.stroke, ptr, bondLengthFrom(model.atoms, extend.stroke.baseId))
        : null;
    // (as wide as the drawing's lines - thinner than a device pixel, a device pixel wide and as much fainter: pageGl/units `thinLine`)
    const pen = thinLine(lineWidthWorld, devicePx((camera as { zoom?: number }).zoom || 1, gl.getPixelRatio()));
    // the thin line from the atom it leaves to the pointer, behind the bonds (let go: it goes out of view where it was)
    if (marks.frame(target && ptr ? [[target.tip, ptr]] : null, pen, dtRaw)) invalidate();
    if (!target || !ptr) {
      angVelRef.current = 0;
      lastTip.current = null;
      freeing.current = null;
      wasFree.current = false;
      return;
    }
    const L = extend.stroke ? bondLengthFrom(model.atoms, extend.stroke.baseId) : NOMINAL_BOND_LENGTH;
    const tip = target.tip;
    const dt = frameStep(dtRaw || 0.016);
    const toPtr = Math.atan2(ptr.y - tip.y, ptr.x - tip.x);
    const lenPtr = Math.hypot(ptr.x - tip.x, ptr.y - tip.y);
    const want = Math.atan2(target.end.y - tip.y, target.end.x - tip.x);
    // a new tip (the stroke laid an atom down, or began): start from the
    // snapped angle, no spring
    const moved =
      !lastTip.current ||
      Math.abs(lastTip.current.x - tip.x) > 1e-9 ||
      Math.abs(lastTip.current.y - tip.y) > 1e-9;
    if (moved) {
      curAngRef.current = want;
      angVelRef.current = 0;
      lastTip.current = { x: tip.x, y: tip.y };
    }

    let end: { x: number; y: number };
    const free = extend.stroke?.kind === "bond" && extend.stroke.free;
    if (target.atomId != null || target.pathIndex != null || target.ring) {
      // closing onto an atom, or a metal's onto a ring: the bond goes to it, or to the ring's centre
      end = target.end;
      curAngRef.current = want;
      angVelRef.current = 0;
    } else if (free) {
      if (!wasFree.current) freeing.current = { t: 0, ang: curAngRef.current };
      const f = freeing.current;
      if (f && f.t < 1) {
        f.t = Math.min(1, f.t + dt / FREE_BLEND_S);
        const s = easeOutCubic(f.t);
        const ang = freedAngle(f.ang, toPtr, f.t);
        const len = L + (lenPtr - L) * s;
        end = { x: tip.x + len * Math.cos(ang), y: tip.y + len * Math.sin(ang) };
      } else {
        end = { x: ptr.x, y: ptr.y };
      }
      curAngRef.current = toPtr;
      angVelRef.current = 0;
    } else {
      // Angle-only spring: snappy, with a little bounce
      const sprung = springAngle(curAngRef.current, angVelRef.current, want, dt, SNAP_SPRING);
      curAngRef.current = sprung.angle;
      angVelRef.current = sprung.velocity;
      end = {
        x: tip.x + L * Math.cos(curAngRef.current),
        y: tip.y + L * Math.sin(curAngRef.current),
      };
    }
    wasFree.current = free;

    // The drawing lays the bond out there.
    if (Number.isFinite(end.x) && Number.isFinite(end.y)) {
      setExtendPreview(end.x, end.y, {
        atomId: target.atomId,
        pathIndex: target.pathIndex,
        position: target.position,
      });
    }
  });

  return <primitive object={marks.object} />;
}
