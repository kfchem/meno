import * as THREE from "three";
import { atomLongPressMs } from "../longPress";
import { pageAt } from "../utils/page";
import { useEffect, useMemo, useRef } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { pressMovedUnder } from "./viewGoal";
import { useEditor, useEditorStore } from "../store";
import { dragSelection } from "../utils/dragSelection";
import { onChord } from "../utils/press";
import { dragsSelection, selectionIsAtom } from "../store/slices/selectionSlice";
import { keyEndsLabelWait, labelOpensOnClick, labelWaitMs } from "../utils/clickAgain";
import { newmanTurnGesture, newmanTurnable } from "../utils/newmanTurn";
import { NEWMAN_CIRCLE, newmansIn } from "../projections/newman";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { dropOutcome } from "../utils/dropOutcome";
import { sayDropRefused } from "../utils/dropSaid";
import { tapConnects } from "../utils/tapConnect";
import { ATOM_PICK_RADIUS_RATIO, DOUBLE_CLICK_MS, FREE_MS, MOV_PX } from "../constants";
import { oncePerEvent, pressNumber } from "../utils/clickCount";
import { addsToSelection, asksForMenu, copiesOnDrag, IS_MAC } from "../../../../lib/doc/shortcuts";
import { dragCopy } from "../utils/dragCopy";
import { commitInstanceMatrices } from "./instances";
import { useDrawnLayout } from "./drawnLayoutContext";
import { labelReach } from "../workflow/selectionSet";
import { atomLitAt, setLabelReach } from "../utils/labelHits";
import { hapticStars } from "../chem/eta";
import { atomLevels } from "../utils/pageOrder";

// The hit area is world-fixed, the size of the hover ring
// (ATOM_PICK_RADIUS_RATIO), so what lights up is what can be picked.
export function Atoms2D() {
  const {
    model,
    moveAtom,
    connectAtoms,
    replaceDraggedAtomWith,
    findAtomNear,
    setHoveredFromId,
    clearAtomHover,
    startExtend,
    updateExtend,
    holdExtend,
    commitExtend,
    beginPanHold,
    endPanHold,
    setMoveMode,
    beginMoveDrag,
    updateMovePointer,
    endMoveDrag,
    suppressDoubleClick,
    toggleAtomSel,
    selectPathTo,
  } = useEditor();
  const store = useEditorStore();
  const inst = useRef<THREE.InstancedMesh>(null!);
  const tmpM = useMemo(() => new THREE.Matrix4(), []);
  const { camera, gl } = useThree();
  const canvas = gl.domElement as HTMLCanvasElement;
  const toWorld = (cx: number, cy: number) => {
    const rect = canvas.getBoundingClientRect();
    const v = new THREE.Vector3(
      ((cx - rect.left) / rect.width) * 2 - 1,
      -(((cy - rect.top) / rect.height) * 2 - 1),
      0
    );
    const p = pageAt(v.x, v.y, camera);
    return { x: p.x, y: p.y };
  };
  // the last press on an atom, and how many clicks it is of
  const lastDown = useRef<{
    t: number;
    id: number | null;
    x: number;
    y: number;
    count: number;
  }>({ t: 0, id: null, x: 0, y: 0, count: 0 });
  const forgetPresses = () => {
    lastDown.current = { t: 0, id: null, x: 0, y: 0, count: 0 };
  };
  const cand = useRef<{
    active: boolean;
    atomId: number | null;
    started: boolean;
    sx: number;
    sy: number;
    lastx: number;
    lasty: number;
  }>({
    active: false,
    atomId: null,
    started: false,
    sx: 0,
    sy: 0,
    lastx: 0,
    lasty: 0,
  });
  const endedByInteractive = useRef(false);
  // A click again on the atom that was the whole selection at its press: its label opened, quiet - a caret, no C, its bonds
  // where they are - once a double-click can no longer be coming (`labelWaitMs`): a second press before then draws a bond, the
  // atom staying selected, and no field comes; any other press, or a key, lets the wait go, the key acting as ever
  // (docs/EDITOR-2D.md, *Labels typed in place*). `editClick`, the atom whose last click was such a click: its second press
  // has no selection of its click's to take back.
  const labelWait = useRef<{ atomId: number; timer: number } | null>(null);
  const editClick = useRef<number | null>(null);
  const forgetLabelWait = () => {
    const w = labelWait.current;
    if (!w) return;
    window.clearTimeout(w.timer);
    labelWait.current = null;
  };
  useEffect(() => {
    const onPress = () => forgetLabelWait();
    const onKey = (e: KeyboardEvent) => {
      if (keyEndsLabelWait(e)) forgetLabelWait();
    };
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("keydown", onKey, true);
      forgetLabelWait();
    };
  }, []);
  const holdTimer = useRef<number | null>(null);
  const clearHold = () => {
    if (holdTimer.current != null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  };
  const resetCand = () => {
    cand.current = {
      active: false,
      atomId: null,
      started: false,
      sx: 0,
      sy: 0,
      lastx: 0,
      lasty: 0,
    };
  };

  /**
   * A stroke out of an atom, from the press to the release: a bond, or a
   * chain (see utils/stroke). A pause of FREE_MS in it lets a bond go where
   * the pointer is, or lays down the bond a chain is on.
   */
  const strokeGesture = (
    atomId: number,
    kind: "bond" | "chain",
    pid: number | null,
    onTap: (ev: PointerEvent) => void,
  ) => {
    const restartHold = () => {
      clearHold();
      holdTimer.current = window.setTimeout(() => {
        holdTimer.current = null;
        if (cand.current.started) holdExtend();
      }, FREE_MS) as unknown as number;
    };
    const onMove = (ev: PointerEvent) => {
      if (!cand.current.active || cand.current.atomId == null) return;
      cand.current.lastx = ev.clientX;
      cand.current.lasty = ev.clientY;
      if (!cand.current.started) {
        const moved = Math.hypot(
          ev.clientX - cand.current.sx,
          ev.clientY - cand.current.sy,
        );
        if (moved < MOV_PX) return;
        cand.current.started = true;
        startExtend(atomId, kind);
      }
      const p = toWorld(ev.clientX, ev.clientY);
      updateExtend(p.x, p.y);
      restartHold();
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      clearHold();
      if (cand.current.active) {
        if (cand.current.started) {
          commitExtend();
          endedByInteractive.current = true;
        } else {
          onTap(ev);
        }
      }
      resetCand();
      endPanHold(ev.pointerId ?? pid);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
  };

  /**
   * Moving an atom, from its first move to the release. It snaps as it goes;
   * after a pause of FREE_MS it follows the pointer freely. Dropped on
   * another atom, it becomes that atom. Escape lets it go, where it was.
   */
  const moveGesture = (idx: number, first: PointerEvent, pid: number | null) => {
    const thisAtom = model.atoms[idx];
    if (!thisAtom) return;
    cand.current.started = true;
    // During and just after the drag, a click is not a label edit.
    suppressDoubleClick?.(600);
    const startWorld = toWorld(cand.current.sx, cand.current.sy);
    const offset = {
      dx: thisAtom.x - startWorld.x,
      dy: thisAtom.y - startWorld.y,
    };
    let moveFree = false;
    const restartHold = () => {
      clearHold();
      holdTimer.current = window.setTimeout(() => {
        holdTimer.current = null;
        moveFree = true;
        setMoveMode("free");
      }, FREE_MS) as unknown as number;
    };
    // The atom is not moved until it is dropped: MovePreview2D works out
    // where it snaps to while it is dragged, and the drawing lays it out
    // there.
    const p0 = toWorld(first.clientX, first.clientY);
    beginMoveDrag(thisAtom.id, { x: p0.x, y: p0.y });
    updateMovePointer(p0.x, p0.y);
    restartHold();
    let letGo = false;
    const onMove = (ev: PointerEvent) => {
      if (!cand.current.active || letGo) return;
      const p = toWorld(ev.clientX, ev.clientY);
      updateMovePointer(p.x, p.y);
      restartHold();
    };
    // (the button's release still ends the press: nothing is moved then)
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      letGo = true;
      clearHold();
      window.removeEventListener("keydown", onKey, true);
      endMoveDrag();
    };
    const onUp = (ev: PointerEvent) => {
      clearHold();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("keydown", onKey, true);
      resetCand();
      endedByInteractive.current = true;
      suppressDoubleClick?.(480);
      if (letGo) {
        endPanHold(ev.pointerId ?? pid);
        return;
      }
      try {
        const pEnd = toWorld(ev.clientX, ev.clientY);
        // What the drop does is utils/dropOutcome's: it becomes the atom the
        // pointer is on, where it may (as the preview showed), else goes
        // where it snaps to - and merges nothing otherwise.
        const out = dropOutcome(model as any, thisAtom.id, pEnd, { x: offset.dx, y: offset.dy }, moveFree);
        if ("merge" in out) replaceDraggedAtomWith(thisAtom.id, out.merge);
        else if ("move" in out) moveAtom(thisAtom.id, out.move.x, out.move.y, out.along);
        // (a projection's two groups changing places: one step)
        else if ("swap" in out) store.getState().placeSolid(out.swap, "swap groups");
        // (a pair of chairs' ring junction changed: one step, eased as any change of places; refused, said and nothing moved)
        else if ("junction" in out) store.getState().placeSolid(out.junction, "change ring junction");
        else if ("refused" in out) sayDropRefused(store, out.refused);
      } catch {}
      endMoveDrag();
      endPanHold(ev.pointerId ?? pid);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("keydown", onKey, true);
  };

  /** A Newman pair's group dragged round its circle: its atom's three groups turned together, as one undo step (utils/newmanTurn). */
  const newmanTurnGestureOn = (group: number, pid: number | null) => {
    cand.current.started = true;
    suppressDoubleClick?.(600);
    newmanTurnGesture(store, toWorld, group, (ev) => {
      resetCand();
      endedByInteractive.current = true;
      suppressDoubleClick?.(480);
      endPanHold(ev?.pointerId ?? pid);
    });
  };

  /**
   * The selection moved together, dragged by one of its atoms: by as much as
   * the pointer goes, off the grid, as one undo step. `first`: the move
   * that began it, gone with at once.
   */
  const selectionMoveGesture = (pid: number | null, first: PointerEvent) => {
    cand.current.started = true;
    suppressDoubleClick?.(600);
    dragSelection(
      store,
      toWorld,
      { x: cand.current.sx, y: cand.current.sy },
      (ev) => {
        resetCand();
        endedByInteractive.current = true;
        suppressDoubleClick?.(480);
        endPanHold(ev.pointerId ?? pid);
      },
      { first },
    );
  };

  const countCap = Math.max(model.atoms.length, 1);
  const remountKey = model.atoms.length;

  // Initial placement and when model changes
  // (an atom the same object as before is where it was: at every frame of a
  // drag, all but the few that moved)
  const placed = useRef<{ mesh: THREE.InstancedMesh | null; atoms: unknown[] }>({ mesh: null, atoms: [] });
  useEffect(() => {
    if (!inst.current) return;
    const atoms = model.atoms;
    inst.current.count = atoms.length;
    const rWorld = ATOM_PICK_RADIUS_RATIO * NOMINAL_BOND_LENGTH;
    if (placed.current.mesh !== inst.current) placed.current = { mesh: inst.current, atoms: [] };
    const was = placed.current.atoms;
    // (a haptic bond's star is no atom to pick: no hit area - chem/eta)
    const stars = hapticStars({ atoms, bonds: model.bonds });
    // (a Newman pair's two atoms lie at one place: the front atom's disc is the small one, nearer, taking a press at the centre; the back atom's is
    // larger - out to the circle's line - and behind, taking a press there: a choice of handling, not what the circle stands for)
    const pairs = newmansIn({ atoms, bonds: model.bonds });
    const frontIds = new Set(pairs.map((p) => p.front));
    const backIds = new Set(pairs.map((p) => p.back));
    const kinds = ((placed.current as { kinds?: number[] }).kinds ??= []);
    for (let i = 0; i < atoms.length; i++) {
      const a = atoms[i];
      if (stars.has(a.id)) {
        was[i] = null;
        tmpM.makeScale(0, 0, 0).setPosition(a.x, a.y, 1e-3);
        inst.current.setMatrixAt(i, tmpM);
        continue;
      }
      const kind = frontIds.has(a.id) ? 1 : backIds.has(a.id) ? 2 : 0;
      if (was[i] === a && kinds[i] === kind) continue;
      was[i] = a;
      kinds[i] = kind;
      // Nudge z slightly forward (z=+1e-3) to prioritize atom raycasting over bond hit areas
      const r = kind === 2 ? (NEWMAN_CIRCLE + 0.1) * NOMINAL_BOND_LENGTH : rWorld;
      tmpM.makeScale(r, r, 1).setPosition(a.x, a.y, kind === 1 ? 2e-3 : 1e-3);
      inst.current.setMatrixAt(i, tmpM);
    }
    commitInstanceMatrices(inst.current);
  }, [model.atoms, model.bonds, tmpM]);

  // A label's other letters are its atom (utils/labelHits): each label's box
  // a hit area of its atom's, over the drawing's other hit areas as the
  // atoms' are - and where they reach, for the canvas's own hover
  const { layout, atoms: laid, opts } = useDrawnLayout();
  const reach = useMemo(() => labelReach(layout, laid, opts), [layout, laid, opts]);
  useEffect(() => setLabelReach(store, reach), [store, reach]);
  const labelled = useMemo(() => {
    const at = new Map(model.atoms.map((a, i) => [a.id, i]));
    return [...reach].flatMap(([id, f]) => (at.has(id) ? [{ idx: at.get(id)!, f }] : []));
  }, [reach, model.atoms]);
  const labels = useRef<THREE.InstancedMesh>(null!);
  useEffect(() => {
    const m = labels.current;
    if (!m) return;
    m.count = labelled.length;
    labelled.forEach(({ f }, i) => {
      tmpM.makeScale(f.x1 - f.x0, f.y1 - f.y0, 1).setPosition((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, 1e-3);
      m.setMatrixAt(i, tmpM);
    });
    commitInstanceMatrices(m);
  }, [labelled, tmpM]);

  // (the level of the page an atom's structure is on, by the atom's place: what is over it there takes the pointer - pageGl/PageLevels)
  const levelOf = (i: number | undefined): number => (i == null ? 0 : (atomLevels(model).get(model.atoms[i]?.id) ?? 0));

  // (what a press, a move or a double-click on an atom does: on its disc, or on its
  // label's other letters - the H of HO is the O - `indexOf` taking what was hit to the atom's index)
  // (each pointer event handled once, whichever of the atom's meshes it met first)
  const firstPress = useMemo(oncePerEvent, []);
  const firstDoubleClick = useMemo(oncePerEvent, []);
  // (the atom of an event met on the atom `idx`: the one lit there, as the hover shows it - the nearest, and of several at one place
  //  the one in front, utils/labelHits - so that what is lit is what is pressed. A Newman pair's two, at one place, are told apart by
  //  their discs)
  const atomOf = (e: { point?: { x: number; y: number } }, idx: number) => {
    const met = model.atoms[idx];
    if (!met || !e.point) return met;
    const lit = atomLitAt(store, e.point);
    if (lit == null || lit === met.id) return met;
    if (newmansIn(model).some((p) => p.front === met.id || p.back === met.id)) return met;
    return model.atoms.find((a) => a.id === lit) ?? met;
  };
  const atomEvents = (indexOf: (hit: number | undefined) => number | undefined) => ({
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      // (one press, one count: met on the disc and the label's letters both, it is handled once)
      if (!firstPress((e as any).nativeEvent)) return;
      const met = indexOf((e as any).instanceId as number | undefined);
      if (met == null || met < 0) return;
      const a = atomOf(e, met);
      if (!a) return;
      const idx = model.atoms.indexOf(a);
      setHoveredFromId(a.id);
      const now = performance.now();
      const btn = (e as any).nativeEvent?.button;
      // Only the main button works an atom; the other - and on a Mac a Ctrl-press, the system's right-click - opens its menu,
      // or dragged draws an electron-pushing arrow from it (utils/rightDrag).
      if (btn != null && btn !== 0) return;
      if ((e as any).nativeEvent && asksForMenu((e as any).nativeEvent, IS_MAC)) return;
      const cx = (e as any).nativeEvent?.clientX ?? (e as any).clientX;
      const cy = (e as any).nativeEvent?.clientY ?? (e as any).clientY;
      const pid =
        (e as any).nativeEvent?.pointerId ?? (e as any).pointerId ?? null;
      // Ctrl (⌘) and a click adds the atom to the selection or takes it
      // out; Shift and a click, everything along the bonds to it - a click
      // known as the button comes up: moved before, the press is a drag
      // (utils/pressKeys), kept on one axis with Shift where it takes the selection.
      const native = (e as any).nativeEvent as PointerEvent | undefined;
      const keyed = !!native && (addsToSelection(native) || native.shiftKey);
      // (Option held, Ctrl elsewhere: a drag moves a copy of its structure, or of the selection it is in - utils/dragCopy)
      const copies = !!native && copiesOnDrag(native);
      if (keyed) (e as any).stopPropagation?.();
      const DBL_MS = DOUBLE_CLICK_MS;
      // (Option or Alt held: a click draws one bond out of the atom where there is room, as a double-click does - each
      //  click its own, never the first of a double-click; a drag moves it as ever, or on a Mac a copy of its structure -
      //  docs/EDITOR-2D.md, *A bond by one click*)
      const bondByClick = !keyed && !!native?.altKey;
      if (bondByClick) native?.preventDefault();
      // (a third click is a click like the first: a double-click is two, and a press after it starts again)
      const count = bondByClick || keyed ? 1 : pressNumber(lastDown.current, a.id, now, DBL_MS);
      const second = count === 2;
      // (the atom the whole selection as it is pressed - no label being written: its click, let go, is a click again - R2)
      const st0 = store.getState();
      const aloneAtPress = !second && !keyed && !bondByClick && !st0.labelEdit.active && selectionIsAtom(st0, a.id);
      cand.current = {
        active: true,
        atomId: a.id,
        started: false,
        sx: cx,
        sy: cy,
        lastx: cx,
        lasty: cy,
      };
      endedByInteractive.current = false;
      // the drag is the atom's, not the view's
      beginPanHold(pid);
      if (second) {
        // A double-click that drags draws a bond out of the atom, where it
        // is led; a pause lets it go where the pointer is. One that does
        // not drag draws one bond where there is room (the canvas's
        // double-click does that). (Chains, a bond laid down for every
        // bond length the pointer goes, are not drawn this way for now:
        // utils/stroke still knows them.)
        // (the first click's selection taken back, its shade drawing back in, as the bond is drawn - none where the first was a
        //  click again on the atom selected alone: it selected nothing, and the atom stays selected)
        if (editClick.current !== a.id) store.getState().clickTakeBack(a.id);
        editClick.current = null;
        // (a third click may follow)
        lastDown.current = { t: now, id: a.id, x: cx, y: cy, count: 2 };
        strokeGesture(a.id, "bond", pid, (ev) => {
          // Tap-connect: released without a drag beside another atom
          const p = toWorld(ev.clientX, ev.clientY);
          const near = findAtomNear(
            p.x,
            p.y,
            NOMINAL_BOND_LENGTH * 0.4,
            a.id,
          );
          // (an atom bonded to it already - the back atom under a Newman pair's centre - is no tap-connect: the double-click adds its bond)
          if (tapConnects(store.getState().model, a.id, near)) {
            connectAtoms(a.id, near, 1);
            endedByInteractive.current = true;
            suppressDoubleClick?.(160);
          }
        });
        return;
      }
      if (bondByClick || keyed) forgetPresses();
      else lastDown.current = { t: now, id: a.id, x: cx, y: cy, count: 1 };
      editClick.current = null;
      // A drag moves the atom - or, the atom selected with others, the
      // selection; a click selects it. Held still, the press selects
      // the whole structure, the selection spreading out from the atom as
      // it is held (HoldProgress2D); a drag from there moves it.
      let held = false;
      // (with Option or Alt held, no long press: the press is the bond's - longPress `atomLongPressMs`)
      const holdMs = keyed ? null : atomLongPressMs(native);
      if (holdMs != null) store.getState().setPressHold({ atomId: a.id, start: now });
      const hold = holdMs == null ? undefined : window.setTimeout(() => {
        // (nor where the view has moved under the press: viewGoal)
        if (!cand.current.active || cand.current.started || pressMovedUnder(camera)) return;
        held = true;
        forgetPresses();
        // (its structure, what else was selected let go - or, all of it selected already, the selection kept, to be dragged whole:
        //  utils/smartSelect)
        store.getState().holdSelect({ kind: "atom", id: a.id });
        store.getState().setPressHold(null);
      }, holdMs);
      // (another button pressed with it: no press at all - utils/press#onChord)
      let chorded = false;
      const offChord = onChord(1, () => {
        chorded = true;
        letGo();
        forgetPresses();
      });
      const letGo = () => {
        window.clearTimeout(hold);
        offChord();
        store.getState().setPressHold(null);
      };
      const onFirstMove = (ev: PointerEvent) => {
        if (chorded || !cand.current.active || cand.current.started) return;
        if (Math.hypot(ev.clientX - cx, ev.clientY - cy) < MOV_PX) return;
        window.removeEventListener("pointermove", onFirstMove);
        window.removeEventListener("pointerup", onEarlyUp, true);
        letGo();
        // a drag is not the first click of a double-click
        forgetPresses();
        // (at the press, or pressed since: before the pointer went as far as a drag begins)
        if (copies || copiesOnDrag(ev)) {
          cand.current.started = true;
          suppressDoubleClick?.(600);
          const copied = dragCopy(store, toWorld, { x: cx, y: cy }, { kind: "atom", id: a.id }, (up) => {
            resetCand();
            endedByInteractive.current = true;
            suppressDoubleClick?.(480);
            endPanHold(up.pointerId ?? pid);
          }, ev);
          if (copied) return;
        }
        const st = store.getState();
        // (an atom of a Newman pair is never moved alone: they lie at one place, and parted they are no projection - its whole structure goes)
        const ofPair = !held && newmansIn(st.model).some((p) => p.front === a.id || p.back === a.id);
        if (ofPair && !dragsSelection(st, a.id)) {
          st.clearSel();
          st.selectStructure(a.id);
        }
        const withSelection = held || ofPair || dragsSelection(st, a.id);
        if (withSelection) selectionMoveGesture(pid, ev);
        // (a group of a Newman pair is turned round its circle with its atom's others, not moved alone)
        else if (newmanTurnable(store.getState().model, a.id)) newmanTurnGestureOn(a.id, pid);
        else moveGesture(idx, ev, pid);
      };
      const onEarlyUp = (ev: PointerEvent) => {
        window.removeEventListener("pointermove", onFirstMove);
        window.removeEventListener("pointerup", onEarlyUp, true);
        letGo();
        resetCand();
        endPanHold(ev.pointerId ?? null);
        // (a long press: the structure is selected, and that is all - and a chord, nothing)
        if (held || chorded) {
          suppressDoubleClick?.(DOUBLE_CLICK_MS);
          return;
        }
        // (the view moved under the press: the atom is no longer under the pointer - no click)
        if (pressMovedUnder(camera)) {
          forgetPresses();
          return;
        }
        // (Ctrl or ⌘: added to the selection or taken out; Shift, the path along the bonds to it)
        if (keyed) {
          forgetPresses();
          if (native!.shiftKey) selectPathTo(a.id);
          else toggleAtomSel(a.id);
          return;
        }
        // (Option or Alt held: the click's bond, out of the atom where there is room - toward the pointer where it has none)
        if (bondByClick) {
          store.getState().bondOut(a.id, toWorld(ev.clientX, ev.clientY));
          suppressDoubleClick?.(DOUBLE_CLICK_MS);
          return;
        }
        // A click again on the atom selected alone: its ring pulses at once, and its label opens once no second click has
        // come (`labelWait`) - none while a click is being held off (`suppressDoubleClick`: the pick of a question asked on
        // the page, a drag's end), and none on an atom of a Newman pair.
        if (aloneAtPress) {
          const st = store.getState();
          if (performance.now() < (st.suppressDblClickUntil ?? 0) || !labelOpensOnClick(st, a.id)) return;
          editClick.current = a.id;
          st.pulseAtom(a.id);
          forgetLabelWait();
          const timer = window.setTimeout(() => {
            labelWait.current = null;
            const s = store.getState();
            if (labelOpensOnClick(s, a.id)) s.beginLabelEdit(a.id, "", { select: true, quiet: true });
          }, labelWaitMs(now, performance.now()));
          labelWait.current = { atomId: a.id, timer };
          return;
        }
        // A click: the atom selected, alone, at once, its shade spreading
        // from it - taken back if the second click of a double-click
        // follows, which draws a bond (docs/EDITOR-2D.md, *How it is worked*).
        store.getState().clickSelectAtom(a.id);
      };
      window.addEventListener("pointermove", onFirstMove);
      window.addEventListener("pointerup", onEarlyUp, true);
    },
    onDoubleClick: (e: ThreeEvent<MouseEvent>) => {
      if (!firstDoubleClick((e as any).nativeEvent)) return;
      // Suppress Canvas dblclick if we just did interactive commit
      if (endedByInteractive.current) {
        (e as any).stopPropagation?.();
        endedByInteractive.current = false;
      }
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      const idx = indexOf((e as any).instanceId as number | undefined);
      if (idx == null || idx < 0) return;
      const a = atomOf(e, idx);
      if (a) {
        setHoveredFromId(a.id);
        // Stop propagation so atoms don’t override lower-layer (bond) hits
        (e as any).stopPropagation?.();
      }
    },
    onPointerOut: () => {
      // Only clear atom hover; keep bond hover if present
      clearAtomHover();
    },
    onClick: () => {
      // (a click is the press's own: onPointerDown's, as it comes up)
      return;
    },
  });

  return (
    <>
    <instancedMesh
      ref={inst}
      key={remountKey}
      args={[undefined as any, undefined as any, countCap]}
      userData={{ pageLevelOf: (hit?: number) => levelOf(hit) }}
      {...atomEvents((hit) => hit)}
    >
      <circleGeometry args={[1, 48]} />
      {/* In 2D we don’t fill atoms (keep them transparent). Only keep the hit area for events. */}
      {/* (not drawn at all, then - a pointer still finds it: picking does not
          ask whether a material is drawn - so that a drawing of thousands
          of atoms is not painted over with as many unseen discs every frame) */}
      <meshBasicMaterial
        visible={false}
        transparent
        opacity={0}
        depthWrite={false}
        toneMapped={false}
        color={"white"}
      />
    </instancedMesh>
    <instancedMesh
      ref={labels}
      key={`labels-${labelled.length}`}
      args={[undefined as any, undefined as any, Math.max(labelled.length, 1)]}
      userData={{ pageLevelOf: (hit?: number) => levelOf(hit == null ? undefined : labelled[hit]?.idx) }}
      {...atomEvents((hit) => (hit == null ? undefined : labelled[hit]?.idx))}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial visible={false} transparent opacity={0} depthWrite={false} toneMapped={false} />
    </instancedMesh>
    </>
  );
}
