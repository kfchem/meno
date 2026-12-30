import { devicePx, thinLine } from "../pageGl/units";
import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor } from "../store";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { useDrawnLayout } from "./drawnLayoutContext";
import { bondMoveSnap, computeMoveSnap, onAnotherAtom, onOneAxis, reachAbout, snapAngleAbout } from "../utils/moveSnap";
import { projectionDrop } from "../projections/extend";
import { mergeTarget } from "../utils/dropMerge";
import { placeTaken, without } from "../utils/dropOutcome";
import { bondLengthFrom } from "../utils/magnified";
import { FREE_BLEND_S, MOVE_SPRING, SNAP_SPRING, easeOutCubic, springAngle, springPoint } from "../utils/angleSpring";
import { TAU, follow } from "../../../theme/motion";
import { useDragLines, type DragLine } from "./dragLines";

// Preview for moving an atom without mutating coordinates during drag.
// - Works out where the atom snaps to, springing towards it, and publishes
//   that as the drag's preview: the drawing itself (DrawnLayout) lays the
//   atom out there, bonds, wedges, joins and label alike, so a drag is drawn
//   exactly as the drop will be.
// - Draws only what is not the drawing: thin lines from the neighbours to
//   the pointer and a small dot at each of their ends, in the one look of
//   whatever is moved or drawn out (components/dragLines).
// - A bond dragged by itself (`moveDrag.bond`): the shift its two atoms go
//   by springs to where it snaps (utils/moveSnap `bondMoveSnap`) and eases
//   onto the pointer's way where it goes freely; published as where its first
//   atom is, the other laid out with it. The thin lines go from its atoms'
//   other neighbours to where the pointer holds its atoms, and between those.
// - A longer group of a projection, dragged by its first atom
//   (`moveDrag.carried`), goes as a group of one atom does, about its ring
//   atom, the rest of it laid out with it; its thin line is to that atom.
export default function MovePreview2D() {
  const { model, moveDrag } = useEditor();
  const setMoveDragPreview = useEditor((s) => s.setMoveDragPreview);
  const { camera, gl, invalidate } = useThree();
  // The drawing's own line, in world units.
  const lineWidthWorld = useDrawnLayout().opts.lineWidthPx;
  const marks = useDragLines();
  // the lines the drag has at this frame (null when the frame has no drag)
  const now = useRef<DragLine[] | null>(null);

  // spring state for snapped angle
  const curAngRef = useRef(0);
  const angVelRef = useRef(0);
  const lastActiveRef = useRef(false);
  const lastAtomIdRef = useRef<number | null>(null);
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
  // (kept to its snaps again - the key let go of, or an atom come under it: eased from where it was shown, since when)
  const backFrom = useRef<{ x: number; y: number; t0: number } | null>(null);
  const shownAt = useRef<{ x: number; y: number } | null>(null);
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
    now.current = null;
    frame(dtRaw);
    // (as wide as the drawing's lines - thinner than a device pixel, a device pixel wide and as much fainter: pageGl/units `thinLine`)
    const pen = thinLine(lineWidthWorld, devicePx((camera as { zoom?: number }).zoom || 1, gl.getPixelRatio()));
    if (marks.frame(now.current, pen, dtRaw)) invalidate();
  });

  function frame(dtRaw: number) {
    // Preview follows the pointer while dragging (on-demand rendering).
    if (moveDrag.active) invalidate();

    if (!moveDrag.active || moveDrag.atomId == null || !moveDrag.pointer) {
      angVelRef.current = 0;
      lastActiveRef.current = false;
      wasFreeRef.current = false;
      backFrom.current = null;
      mergeOnto.current = null;
      mergeSeenRef.current = 0;
      return;
    }

    const moving = model.atoms.find((x) => x.id === moveDrag.atomId);
    const ptr = moveDrag.pointer;
    if (!moving || !ptr) return;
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
    // (a projection's group: about its ring atom, whatever hangs from it - of which nothing is in its way, going with it)
    const carried = moveDrag.carried;
    if (carried) nbrIds.splice(0, nbrIds.length, carried.stem);
    const others = carried ? without(model, carried.ids) : model;
    const deg = nbrIds.length;

    const L = NOMINAL_BOND_LENGTH;
    // (as the drop measures it - a magnified atom's bond is longer: utils/dropOutcome)
    const bondL = bondLengthFrom(model.atoms, moving.id);

    // determine snapping for deg cases
    const justActivated =
      !lastActiveRef.current || lastAtomIdRef.current !== moving.id;
    let pxSnap = ptr.x,
      pySnap = ptr.y;
    // (where it is on its way to, published with where it is: the pointer, or the place it snaps to)
    let to = { x: ptr.x, y: ptr.y };
    // (free, but never on an atom: there it keeps to the snap, as the drop does)
    // (a projection's group too, held still: eased from its position to the pointer, as the drop goes there - utils/dropOutcome)
    const isFree = (moveDrag.mode === "free" || !!moveDrag.keyFree) && !onAnotherAtom(others as any, moving.id, ptr, bondL);
    // (a projection's group: the position it will rest at - projections/extend; its own, where an atom stands on the one the pointer is
    //  nearest to and the drop leaves it - utils/dropOutcome)
    const place = deg === 1 ? projectionDrop(model as any, moving.id, ptr) : null;
    const rest = place && !place.swap && place.junction == null && placeTaken(others as any, moving.id, place.to, bondL) ? moving : place?.to;
    if (deg === 1) {
      // simple: center at neighbor, angle snap + angle spring, fixed radius (as the drop: `reachAbout`)
      const nb = model.atoms.find((a) => a.id === nbrIds[0]);
      if (nb) {
        if (justActivated) {
          curAngRef.current = Math.atan2(ptr.y - nb.y, ptr.x - nb.x);
          angVelRef.current = 0;
        }
        // (a projection's group: toward its position, at that position's length, as the drop)
        const R = rest ? Math.hypot(rest.x - nb.x, rest.y - nb.y) : reachAbout(model as any, moving.id, nb, bondL);
        const snapAng = rest ? Math.atan2(rest.y - nb.y, rest.x - nb.x) : snapAngleAbout(model as any, moving.id, nb, ptr, bondL, R);
        const dt = Math.min(Math.max(dtRaw || 0.016, 0.001), 0.05);
        const sprung = springAngle(curAngRef.current, angVelRef.current, snapAng, dt, SNAP_SPRING);
        curAngRef.current = sprung.angle;
        angVelRef.current = sprung.velocity;
        pxSnap = nb.x + R * Math.cos(curAngRef.current);
        pySnap = nb.y + R * Math.sin(curAngRef.current);
        if (!isFree) to = { x: nb.x + R * Math.cos(snapAng), y: nb.y + R * Math.sin(snapAng) };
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
        if (!isFree) to = { x: centerRef.current.x + rGoal * Math.cos(targetAngRef.current), y: centerRef.current.y + rGoal * Math.sin(targetAngRef.current) };
      }
    }

    // Apply free-mode blend (snap -> free) with a short ease-out
    let pxPrev = pxSnap,
      pyPrev = pySnap;
    const at = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (isFree) {
      backFrom.current = null;
      if (!wasFreeRef.current) {
        freeStartRef.current = { x: pxSnap, y: pySnap };
        freeT0Ref.current = at;
      }
      const t = Math.min(1, (at - freeT0Ref.current) / FREE_DUR_MS);
      const s = easeOutCubic(t);
      const start = freeStartRef.current ?? { x: pxSnap, y: pySnap };
      pxPrev = start.x + (ptr.x - start.x) * s;
      pyPrev = start.y + (ptr.y - start.y) * s;
      // Once in free, ignore snap center
      centerRef.current = null;
    } else if (deg === 1) {
      // (one with more bonds springs back from the pointer by itself)
      if (wasFreeRef.current && shownAt.current) backFrom.current = { ...shownAt.current, t0: at };
      const back = backFrom.current;
      if (back) {
        const s = easeOutCubic(Math.min(1, (at - back.t0) / FREE_DUR_MS));
        pxPrev = back.x + (pxSnap - back.x) * s;
        pyPrev = back.y + (pySnap - back.y) * s;
        if (s >= 1) backFrom.current = null;
      }
    }
    wasFreeRef.current = isFree;
    shownAt.current = { x: pxPrev, y: pyPrev };

    // Where the pointer is on an atom it may become: shown there already (not a projection's group on its way to a position, which the drop
    // puts there: utils/dropOutcome)
    const target = carried || (place && !isFree) ? null : mergeTarget(model, moving.id, ptr);
    const targetAtom = target != null ? model.atoms.find((a) => a.id === target) : undefined;
    if (targetAtom) to = mergeOnto.current = { x: targetAtom.x, y: targetAtom.y };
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

    // Where the drawing puts the atom: every layer lays it out there.
    if (Number.isFinite(pxPrev) && Number.isFinite(pyPrev)) {
      setMoveDragPreview(pxPrev, pyPrev, to);
    }

    // the thin lines: from each neighbour to the pointer
    now.current = model.atoms.filter((a) => nbrIds.includes(a.id)).map((nb) => [nb, ptr]);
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
    if (Number.isFinite(s.x) && Number.isFinite(s.y)) setMoveDragPreview(first.x + s.x, first.y + s.y, { x: first.x + goal.shift.x, y: first.y + goal.shift.y });
    // the thin lines: from each atom's other neighbours to where the pointer holds it, and between the two
    const held = onOneAxis(way, drag.shift);
    const ends = [
      { atom: first, far: other.id, at: { x: first.x + held.x, y: first.y + held.y } },
      { atom: other, far: first.id, at: { x: other.x + held.x, y: other.y + held.y } },
    ];
    const lines: DragLine[] = [[ends[0].at, ends[1].at]];
    for (const end of ends) {
      for (const b of model.bonds) {
        const nb = b.a === end.atom.id && b.b !== end.far ? b.b : b.b === end.atom.id && b.a !== end.far ? b.a : null;
        const n = nb != null ? model.atoms.find((x) => x.id === nb) : undefined;
        if (n) lines.push([n, end.at]);
      }
    }
    now.current = lines;
  }

  return <primitive object={marks.object} />;
}
