import * as THREE from "three";
import { devicePx, thinLine } from "../pageGl/units";
import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor } from "../store";
import { COLORS, ALPHA } from "../../../theme/colors";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { useDrawnLayout } from "./drawnLayoutContext";
import { bondMoveSnap, computeMoveSnap, onAnotherAtom, onOneAxis, snapAngleAbout } from "../utils/moveSnap";
import { projectionDrop } from "../projections/extend";
import { mergeTarget } from "../utils/dropMerge";
import { bondLengthFrom } from "../utils/magnified";
import { FREE_BLEND_S, MOVE_SPRING, SNAP_SPRING, easeOutCubic, springAngle, springPoint } from "../utils/angleSpring";
import { TAU, follow } from "../../../theme/motion";
import { DRAG_DOT_RADIUS_RATIO, dragDotPoints, type DotPoint } from "../utils/dragDots";
import { BLEND_ONCE } from "./blendOnce";
import { easeOutBack, easeOutCubic as ringOpacity, ringStep } from "./ringTiming";

// Preview for moving an atom without mutating coordinates during drag.
// - Works out where the atom snaps to, springing towards it, and publishes
//   that as the drag's preview: the drawing itself (DrawnLayout) lays the
//   atom out there, bonds, wedges, joins and label alike, so a drag is drawn
//   exactly as the drop will be.
// - Draws only what is not the drawing: thin highlight lines from the
//   neighbours to the pointer, a dot at the pointer, and a small dot at each
//   end of those lines (`dragDotPoints`) in the lines' own colour and
//   strength, coming in as the drag begins and going out as it ends, as the
//   ring behind an atom does (components/ringTiming). The lines and dots
//   blend into each pixel once (components/blendOnce), so the whole preview
//   is one even blue where its shapes overlap.
// - A bond dragged by itself (`moveDrag.bond`): the shift its two atoms go
//   by springs to where it snaps (utils/moveSnap `bondMoveSnap`) and eases
//   onto the pointer's way where it goes freely; published as where its first
//   atom is, the other laid out with it. The thin lines go from its atoms'
//   other neighbours to where the pointer holds its atoms, and between those.
export default function MovePreview2D() {
  const { model, moveDrag } = useEditor();
  const setMoveDragPreview = useEditor((s) => s.setMoveDragPreview);
  const { camera, gl, invalidate } = useThree();
  // The drawing's own line, in world units.
  const lineWidthWorld = useDrawnLayout().opts.lineWidthPx;
  const thinInst = useRef<THREE.InstancedMesh>(null!);
  const cursorDot = useRef<THREE.Mesh>(null!);
  const cursorDotOutline = useRef<THREE.Mesh>(null!);
  // the rings at the ends of the thin lines: where they are now (null when
  // the frame has no drag), where they last were, and how far in they are
  const ringInst = useRef<THREE.InstancedMesh>(null!);
  const ringsNow = useRef<DotPoint[] | null>(null);
  const ringsAt = useRef<DotPoint[]>([]);
  const ringsIn = useRef(0);
  // one thin line per neighbour of the dragged atom
  const countCap = Math.max(model.bonds.length, 1);
  // (a ring at each end of the lines: the atoms, and the pointer's)
  const ringCap = model.atoms.length + 2;
  // temp transforms
  const tmpM = useRef(new THREE.Matrix4());
  const tmpQ = useRef(new THREE.Quaternion());

  // spring state for snapped angle
  const curAngRef = useRef(0);
  const angVelRef = useRef(0);
  const lastActiveRef = useRef(false);
  const lastAtomIdRef = useRef<number | null>(null);
  // how far the preview's lines and dot are in view: in as a drag starts,
  // out after it, from where they last were
  const seenRef = useRef(0);
  const thinOpacityRef = useRef<number>(ALPHA.highlight);
  // For deg>=2 candidate-based snapping
  const centerRef = useRef<{ x: number; y: number } | null>(null);
  const radiusRef = useRef(NOMINAL_BOND_LENGTH);
  const radVelRef = useRef(0);
  const targetAngRef = useRef(0);
  const targetRRef = useRef(NOMINAL_BOND_LENGTH);
  // Free-mode blend state
  const wasFreeRef = useRef(false);
  const freeStartRef = useRef<{ x: number; y: number } | null>(null);
  const freeT0Ref = useRef(0);
  const FREE_DUR_MS = FREE_BLEND_S * 1000;
  // Dropped where the pointer is on an atom it may become (utils/dropMerge),
  // the dragged atom is shown there - what the drop will do - easing in and
  // out of it; `mergeOnto` is the atom, kept while it eases out.
  const mergeOnto = useRef<{ x: number; y: number } | null>(null);
  const mergeSeenRef = useRef(0);
  // A bond dragged: the shift shown, its speed, and the way to the pointer's
  // being eased onto - from where (`from`), since when (`t0`) - where it goes freely.
  const bondShift = useRef({ x: 0, y: 0 });
  const bondVel = useRef({ x: 0, y: 0 });
  const bondFollow = useRef<{ from: { x: number; y: number }; t0: number } | null>(null);

  useFrame((_, dtRaw) => {
    ringsNow.current = null;
    frame(dtRaw);
    ringsFrame(dtRaw);
  });

  /** The rings' frame: in while a drag shows lines, out from where they last were once it does not. */
  function ringsFrame(dtRaw: number) {
    const m = ringInst.current;
    if (!m) return;
    const inward = ringsNow.current != null;
    if (ringsNow.current) ringsAt.current = ringsNow.current;
    const u = ringStep(ringsIn.current, inward, Math.min(Math.max(dtRaw || 0.016, 0.001), 0.05));
    ringsIn.current = u;
    if (u === 0 && !inward) ringsAt.current = [];
    const pts = ringsAt.current;
    const size = DRAG_DOT_RADIUS_RATIO * NOMINAL_BOND_LENGTH * Math.max(0, easeOutBack(u));
    let n = 0;
    if (size > 1e-5) {
      for (const p of pts) {
        if (n >= ringCap) break;
        tmpQ.current.identity();
        tmpM.current.compose(new THREE.Vector3(p.x, p.y, -0.02), tmpQ.current, new THREE.Vector3(size, size, 1));
        m.setMatrixAt(n++, tmpM.current);
      }
    }
    m.count = n;
    m.visible = n > 0;
    m.instanceMatrix.needsUpdate = true;
    (m.material as THREE.MeshBasicMaterial).opacity = thinOpacityRef.current * ringOpacity(u);
    // (in motion: drawn again; at rest in, as the drag moves it)
    if (inward ? u < 1 : u > 0) invalidate();
  }

  function frame(dtRaw: number) {
    // Preview follows the pointer while dragging (on-demand rendering).
    if (moveDrag.active) invalidate();
    const mThin = thinInst.current;
    if (!mThin || !cursorDot.current) return;
    const live = moveDrag.active && moveDrag.atomId != null && !!moveDrag.pointer;
    const seenTo = live ? 1 : 0;
    if (seenRef.current !== seenTo) {
      const n = follow(seenRef.current, seenTo, Math.min(dtRaw, 1 / 20), TAU.quick);
      seenRef.current = Math.abs(n - seenTo) < 0.01 ? seenTo : n;
    }
    const dotMat = cursorDot.current.material as THREE.MeshBasicMaterial;
    if (!live && seenRef.current > 0) {
      // let go: what was shown goes out of view where it was
      const matThin = mThin.material as THREE.MeshBasicMaterial | undefined;
      if (matThin) matThin.opacity = thinOpacityRef.current * seenRef.current;
      dotMat.opacity = ALPHA.highlight * seenRef.current;
      invalidate();
      return;
    }
    dotMat.opacity = ALPHA.highlight * seenRef.current;

    // hide by default
    mThin.count = 0;
    mThin.visible = false;
    cursorDot.current.visible = false;
    if (cursorDotOutline.current) cursorDotOutline.current.visible = false;

    if (!moveDrag.active || moveDrag.atomId == null || !moveDrag.pointer) {
      mThin.instanceMatrix.needsUpdate = true;
      angVelRef.current = 0;
      lastActiveRef.current = false;
      mergeOnto.current = null;
      mergeSeenRef.current = 0;
      return;
    }

    const moving = model.atoms.find((x) => x.id === moveDrag.atomId);
    const ptr = moveDrag.pointer;
    if (!moving || !ptr) {
      mThin.instanceMatrix.needsUpdate = true;
      return;
    }
    if (moveDrag.bond) {
      drawBond(moveDrag.bond, moving, ptr, dtRaw);
      lastActiveRef.current = true;
      lastAtomIdRef.current = moving.id;
      return;
    }

    // neighbor ids of moving atom
    const nbrIds: number[] = [];
    for (const b of model.bonds) {
      if (b.a === moving.id) nbrIds.push(b.b);
      else if (b.b === moving.id) nbrIds.push(b.a);
    }
    const deg = nbrIds.length;

    const L = NOMINAL_BOND_LENGTH;
    // (as the drop measures it - a magnified atom's bond is longer: utils/dropOutcome)
    const bondL = bondLengthFrom(model.atoms, moving.id);
    const zoom = (camera as any)?.zoom || 1;
    // (as wide as the drawing's lines - thinner than a device pixel, a device pixel wide and as much fainter: pageGl/units `thinLine`)
    const thinLn = thinLine(lineWidthWorld, devicePx(zoom, gl.getPixelRatio()));
    const thinW = thinLn.width;

    // opacity for thin highlights; reduce overlap darkening
    const baseOpacity = ALPHA.highlight;
    const op = baseOpacity / Math.sqrt(Math.max(1, deg));
    const matThin = mThin.material as THREE.MeshBasicMaterial | undefined;
    thinOpacityRef.current = Math.max(0.18, Math.min(baseOpacity, op)) * thinLn.ink;
    if (matThin) matThin.opacity = thinOpacityRef.current * seenRef.current;

    // determine snapping for deg cases
    const justActivated =
      !lastActiveRef.current || lastAtomIdRef.current !== moving.id;
    let pxSnap = ptr.x,
      pySnap = ptr.y;
    // (free, but never on an atom: there it keeps to the snap, as the drop does)
    // (a projection's group too, held still: eased from its position to the pointer, as the drop goes there - utils/dropOutcome)
    const isFree = (moveDrag as any).mode === "free" && !onAnotherAtom(model as any, moving.id, ptr, bondL);
    if (deg === 1) {
      // simple: center at neighbor, angle snap + angle spring, fixed radius L
      const nb = model.atoms.find((a) => a.id === nbrIds[0]);
      if (nb) {
        if (justActivated) {
          curAngRef.current = Math.atan2(ptr.y - nb.y, ptr.x - nb.x);
          angVelRef.current = 0;
        }
        // (a projection's group: toward the position it will rest at, at that position's length - projections/extend, as the drop)
        const place = projectionDrop(model as any, moving.id, ptr);
        const R = place ? Math.hypot(place.to.x - nb.x, place.to.y - nb.y) : L;
        const snapAng = place ? Math.atan2(place.to.y - nb.y, place.to.x - nb.x) : snapAngleAbout(model as any, moving.id, nb, ptr, bondL);
        const dt = Math.min(Math.max(dtRaw || 0.016, 0.001), 0.05);
        const sprung = springAngle(curAngRef.current, angVelRef.current, snapAng, dt, SNAP_SPRING);
        curAngRef.current = sprung.angle;
        angVelRef.current = sprung.velocity;
        pxSnap = nb.x + R * Math.cos(curAngRef.current);
        pySnap = nb.y + R * Math.sin(curAngRef.current);
        centerRef.current = { x: nb.x, y: nb.y };
        radiusRef.current = R;
        targetRRef.current = R;
        radVelRef.current = 0;
        targetAngRef.current = curAngRef.current;
      }
    } else if (deg >= 2) {
      // unified snapping: use shared computeMoveSnap to pick target and spring toward it
      const snap = computeMoveSnap(model as any, moving.id, {
        x: ptr.x,
        y: ptr.y,
      });
      if (justActivated) {
        angVelRef.current = 0;
        radVelRef.current = 0;
        if (snap.center) {
          centerRef.current = { x: snap.center.x, y: snap.center.y };
          curAngRef.current = Math.atan2(
            snap.py - snap.center.y,
            snap.px - snap.center.x
          );
          targetAngRef.current = curAngRef.current;
          radiusRef.current = L;
          targetRRef.current = L;
        } else {
          centerRef.current = null;
        }
      } else if (snap.center) {
        const C = snap.center;
        // maintain continuity when center changes
        let worldX = ptr.x,
          worldY = ptr.y;
        if (centerRef.current) {
          const rnow = radiusRef.current > 0 ? radiusRef.current : L;
          worldX = centerRef.current.x + rnow * Math.cos(curAngRef.current);
          worldY = centerRef.current.y + rnow * Math.sin(curAngRef.current);
        }
        centerRef.current = { x: C.x, y: C.y };
        const currR = Math.hypot(worldX - C.x, worldY - C.y);
        radiusRef.current = currR > 1e-12 ? currR : L;
        targetRRef.current = L;
        radVelRef.current *= 0.5;
        curAngRef.current = Math.atan2(
          worldX - C.x === 0 && worldY - C.y === 0 ? 0 : worldY - C.y,
          worldX - C.x
        );
        angVelRef.current *= 0.5;
        targetAngRef.current = Math.atan2(snap.py - C.y, snap.px - C.x);
      }
      // integrate springs and compute snapped endpoint
      const dt = Math.min(Math.max(dtRaw || 0.016, 0.001), 0.05);
      const sprung = springAngle(curAngRef.current, angVelRef.current, targetAngRef.current, dt, MOVE_SPRING);
      curAngRef.current = sprung.angle;
      angVelRef.current = sprung.velocity;
      const kR = 1100;
      const zR = 0.85;
      const cR = 2 * Math.sqrt(kR) * zR;
      const rNow = radiusRef.current > 0 ? radiusRef.current : L;
      const rGoal = targetRRef.current > 0 ? targetRRef.current : L;
      const rErr = rNow - rGoal;
      const radAcc = -kR * rErr - cR * radVelRef.current;
      radVelRef.current += radAcc * dt;
      radiusRef.current = rNow + radVelRef.current * dt;
      if (centerRef.current) {
        pxSnap =
          centerRef.current.x + radiusRef.current * Math.cos(curAngRef.current);
        pySnap =
          centerRef.current.y + radiusRef.current * Math.sin(curAngRef.current);
      }
    }

    // Apply free-mode blend (snap -> free) with a short ease-out
    let pxPrev = pxSnap,
      pyPrev = pySnap;
    if (isFree) {
      const now =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      if (!wasFreeRef.current) {
        freeStartRef.current = { x: pxSnap, y: pySnap };
        freeT0Ref.current = now;
      }
      const t = Math.min(1, (now - freeT0Ref.current) / FREE_DUR_MS);
      const s = easeOutCubic(t);
      const start = freeStartRef.current ?? { x: pxSnap, y: pySnap };
      pxPrev = start.x + (ptr.x - start.x) * s;
      pyPrev = start.y + (ptr.y - start.y) * s;
      // Once in free, ignore snap center
      centerRef.current = null;
    }
    wasFreeRef.current = isFree;

    // Where the pointer is on an atom it may become: shown there already
    const target = mergeTarget(model, moving.id, ptr);
    const targetAtom = target != null ? model.atoms.find((a) => a.id === target) : undefined;
    if (targetAtom) mergeOnto.current = { x: targetAtom.x, y: targetAtom.y };
    {
      const to = targetAtom ? 1 : 0;
      const n = follow(mergeSeenRef.current, to, Math.min(dtRaw, 1 / 20), TAU.quick);
      mergeSeenRef.current = Math.abs(n - to) < 0.01 ? to : n;
      if (mergeSeenRef.current !== to) invalidate();
    }
    if (mergeOnto.current && mergeSeenRef.current > 0) {
      pxPrev += (mergeOnto.current.x - pxPrev) * mergeSeenRef.current;
      pyPrev += (mergeOnto.current.y - pyPrev) * mergeSeenRef.current;
    }

    // Draw preview lines
    // 1) thin neighbors -> cursor
    if (deg > 0 && mThin) {
      let thinCount = 0;
      for (const id of nbrIds) {
        const nb = model.atoms.find((a) => a.id === id);
        if (!nb) continue;
        const dx = ptr.x - nb.x;
        const dy = ptr.y - nb.y;
        const len = Math.max(1e-6, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        tmpQ.current.setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang);
        tmpM.current.compose(
          new THREE.Vector3(nb.x + dx * 0.5, nb.y + dy * 0.5, -0.04),
          tmpQ.current,
          new THREE.Vector3(len, thinW, 1)
        );
        mThin.setMatrixAt(thinCount++, tmpM.current);
      }
      mThin.count = thinCount;
      mThin.visible = thinCount > 0;
      mThin.instanceMatrix.needsUpdate = true;
    }
    // Where the drawing puts the atom: every layer lays it out there.
    if (Number.isFinite(pxPrev) && Number.isFinite(pyPrev)) {
      setMoveDragPreview(pxPrev, pyPrev);
    }

    // cursor dot (deg >= 2)
    if (deg >= 2 && cursorDot.current) {
      const rWorld = thinW * 0.5;
      cursorDot.current.position.set(ptr.x, ptr.y, -0.035);
      cursorDot.current.scale.set(rWorld, rWorld, 1);
      cursorDot.current.visible = true;
      if (cursorDotOutline.current) cursorDotOutline.current.visible = false;
    }

    if (deg > 0) ringsNow.current = dragDotPoints([...nbrIds.map((id) => model.atoms.find((a) => a.id === id)), ptr].filter((p): p is DotPoint => !!p));
    lastActiveRef.current = true;
    lastAtomIdRef.current = moving.id;
  }

  /** A frame of a bond dragged by itself (`moveDrag.bond`): its shift sprung or eased toward where it goes, published, and its thin lines. */
  function drawBond(
    drag: NonNullable<typeof moveDrag.bond>,
    first: { id: number; x: number; y: number },
    ptr: { x: number; y: number },
    dtRaw: number,
  ) {
    const mThin = thinInst.current;
    const other = model.atoms.find((x) => x.id === drag.with);
    if (!other) return;
    const way = { x: ptr.x - drag.from.x, y: ptr.y - drag.from.y };
    const free = moveDrag.mode === "free" || drag.free;
    const goal = bondMoveSnap(model, drag.id, way, { free, shift: drag.shift });
    if (!lastActiveRef.current || lastAtomIdRef.current !== first.id) {
      bondShift.current = { x: 0, y: 0 };
      bondVel.current = { x: 0, y: 0 };
      bondFollow.current = null;
    }
    const dt = Math.min(Math.max(dtRaw || 0.016, 0.001), 0.05);
    if (goal.follows) {
      // (going freely: eased from where it was shown onto the pointer's way, then with it - as an atom freed)
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (!bondFollow.current) bondFollow.current = { from: { ...bondShift.current }, t0: now };
      const e = easeOutCubic(Math.min(1, (now - bondFollow.current.t0) / FREE_DUR_MS));
      const f = bondFollow.current.from;
      bondShift.current = { x: f.x + (goal.shift.x - f.x) * e, y: f.y + (goal.shift.y - f.y) * e };
      bondVel.current = { x: 0, y: 0 };
    } else {
      // (to a place of the drawing's: sprung there from where it is shown, as an atom)
      bondFollow.current = null;
      const sprung = springPoint(bondShift.current, bondVel.current, goal.shift, dt, MOVE_SPRING);
      bondShift.current = sprung.at;
      bondVel.current = sprung.velocity;
    }
    const s = bondShift.current;
    if (Number.isFinite(s.x) && Number.isFinite(s.y)) setMoveDragPreview(first.x + s.x, first.y + s.y);
    // the thin lines: from each atom's other neighbours to where the pointer holds it, and between the two
    const held = onOneAxis(way, drag.shift);
    const ends = [
      { atom: first, far: other.id, at: { x: first.x + held.x, y: first.y + held.y } },
      { atom: other, far: first.id, at: { x: other.x + held.x, y: other.y + held.y } },
    ];
    const lines: [{ x: number; y: number }, { x: number; y: number }][] = [[ends[0].at, ends[1].at]];
    for (const end of ends) {
      for (const b of model.bonds) {
        const nb = b.a === end.atom.id && b.b !== end.far ? b.b : b.b === end.atom.id && b.a !== end.far ? b.a : null;
        const n = nb != null ? model.atoms.find((x) => x.id === nb) : undefined;
        if (n) lines.push([n, end.at]);
      }
    }
    const zoom = (camera as any)?.zoom || 1;
    const thinLn = thinLine(lineWidthWorld, devicePx(zoom, gl.getPixelRatio()));
    const matThin = mThin.material as THREE.MeshBasicMaterial | undefined;
    thinOpacityRef.current = Math.max(0.18, Math.min(ALPHA.highlight, ALPHA.highlight / Math.sqrt(lines.length))) * thinLn.ink;
    if (matThin) matThin.opacity = thinOpacityRef.current * seenRef.current;
    let count = 0;
    for (const [p, q] of lines) {
      if (count >= countCap) break;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      tmpQ.current.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(dy, dx));
      tmpM.current.compose(new THREE.Vector3(p.x + dx * 0.5, p.y + dy * 0.5, -0.04), tmpQ.current, new THREE.Vector3(Math.max(1e-6, Math.hypot(dx, dy)), thinLn.width, 1));
      mThin.setMatrixAt(count++, tmpM.current);
    }
    mThin.count = count;
    mThin.visible = count > 0;
    mThin.instanceMatrix.needsUpdate = true;
    ringsNow.current = dragDotPoints(lines.flat());
  }

  return (
    <group>
      <instancedMesh
        ref={thinInst}
        name="drag lines"
        key={"mv-lines-" + countCap}
        args={[undefined as any, undefined as any, countCap]}
        frustumCulled={false}
        visible={false}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          color={COLORS.highlight}
          transparent
          opacity={ALPHA.highlight}
          depthWrite={false}
          depthTest={true}
          toneMapped={false}
          {...BLEND_ONCE}
        />
      </instancedMesh>
      <instancedMesh
        ref={ringInst}
        name="drag rings"
        key={"mv-rings-" + ringCap}
        args={[undefined as any, undefined as any, ringCap]}
        frustumCulled={false}
        visible={false}
      >
        <circleGeometry args={[1, 64]} />
        <meshBasicMaterial color={COLORS.highlight} transparent opacity={0} depthWrite={false} depthTest={true} toneMapped={false} {...BLEND_ONCE} />
      </instancedMesh>
      <mesh ref={cursorDot} frustumCulled={false} visible={false}>
        <circleGeometry args={[1, 32]} />
        <meshBasicMaterial
          color={COLORS.highlight}
          transparent
          opacity={ALPHA.highlight}
          depthWrite={false}
          depthTest={true}
          toneMapped={false}
          {...BLEND_ONCE}
        />
      </mesh>
      {/* outline disabled: we match highlight color/opacity and draw behind bonds */}
      <mesh ref={cursorDotOutline} frustumCulled={false} visible={false}>
        <ringGeometry args={[0.9, 1, 48]} />
        <meshBasicMaterial
          color={COLORS.highlight}
          transparent
          opacity={ALPHA.highlight}
          depthWrite={false}
          depthTest={true}
          toneMapped={false}
          {...BLEND_ONCE}
        />
      </mesh>
    </group>
  );
}
