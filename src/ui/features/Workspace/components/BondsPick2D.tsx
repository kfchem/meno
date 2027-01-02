import { bondKeyOf } from "../utils/bondKinds";
import { longPressMs } from "../longPress";
import * as THREE from "three";
import { pageAt } from "../utils/page";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { pressMovedUnder } from "./viewGoal";
import { useEditor, useEditorStore } from "../store";
import { DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { pressOnBond, type BondPress } from "../utils/clickCount";
import { dragSelection } from "../utils/dragSelection";
import { onChord } from "../utils/press";
import { pressWidth } from "./drawingUnder";
import { commitInstanceMatrices } from "./instances";
import { addsToSelection, asksForMenu, copiesOnDrag, IS_MAC } from "../../../../lib/doc/shortcuts";
import { dragCopy, pressedSelected, pressWithKeys } from "../utils/dragCopy";
import { dragBond } from "../utils/dragBond";
import { newmansIn } from "../projections/newman";
import { onMoveOrClick } from "../utils/pressKeys";
import type { HitThingOf } from "../utils/pageEvents";
import { bondTakesPress, flushesClick, releaseClicksBond, turnTakenBack, type TurnedBond } from "../utils/press";
import { atomLitAt } from "../utils/labelHits";
import { bondInFront } from "../utils/inFront";
import { typedIntoField } from "./pageField";
import { selectionIsBond } from "../store/slices/selectionSlice";
import { atomLevels } from "../utils/pageOrder";
import { useHost } from "../../../../lib/page/host";

export default function BondsPick2D() {
  const host = useHost();
  const { camera, gl } = useThree();
  const store = useEditorStore();
  const toWorld = useCallback(
    (cx: number, cy: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      const v = new THREE.Vector3(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1), 0);
      const p = pageAt(v.x, v.y, camera);
      return { x: p.x, y: p.y };
    },
    [camera, gl],
  );
  // a bond key with the pointer on a bond (docs/EDITOR-2D.md, *Bond keys*): 1, 2, 3 - not while a label or any field is typed
  // in, nor while a button is held (a drag going on: the bond under it is the gesture's); with the pointer on an atom, on no bond,
  // the key goes on a chain from it: one bond of that order out of the atom (`bondOut`, as a click with Option held), the new
  // atom the one the next key goes on from
  const at = useRef({ x: 0, y: 0 });
  useEffect(() => {
    let held = 0;
    const onDown = () => void held++;
    const onUp = () => void (held = 0);
    const onMove = (e: PointerEvent) => void (at.current = { x: e.clientX, y: e.clientY });
    const onKeyDown = (e: KeyboardEvent) => {
      const key = bondKeyOf(e);
      if (key == null || held) return;
      const s = store.getState();
      const id = s.hovered.bondId;
      const atom = s.hovered.atomId;
      if ((id == null && atom == null) || s.labelEdit.active) return;
      if (typedIntoField(e.target)) return;
      e.preventDefault();
      if (id != null) {
        s.bondKey(id, key);
        return;
      }
      const end = s.bondOut(atom!, toWorld(at.current.x, at.current.y), key);
      if (end != null) s.setHoveredFromId(end);
    };
    host.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    host.addEventListener("blur", onUp);
    return () => {
      host.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      host.removeEventListener("blur", onUp);
    };
  }, [store, toWorld, host]);
  const {
    model,
    setHoveredFromId,
    clearBondHover,
    moveDrag,
    beginPanHold,
    endPanHold,
    suppressDoubleClick,
    hovered,
    triggerHoverPulse,
    toggleBondSel,
    selectPathTo,
  } = useEditor();
  const inst = useRef<THREE.InstancedMesh>(null!);
  const tmpM = useMemo(() => new THREE.Matrix4(), []);
  const tmpQ = useMemo(() => new THREE.Quaternion(), []);
  const countCap = Math.max(model.bonds.length, 1);
  const remountKey = model.bonds.length;

  // (the last press on a bond: a second soon after on the same one is a double-click's)
  const lastBondPress = useRef<(BondPress & { count: number }) | null>(null);
  const clickState = useRef<{
    lastAt: number;
    count: number;
    bondId: number | null;
    timer: number | null;
    pointerId: number | null;
    downPos: { x: number; y: number } | null;
    graceUntil: number | null;
    graceTimer: number | null;
    armed: boolean; // whether this mesh accepted pointerDown
    downBondId: number | null; // bondId hit by the last pointerDown
    turned: TurnedBond | null; // the last click's turn, applied: taken back by a second click soon after (utils/press `turnTakenBack`)
    flushCheck: boolean; // a press landed while a click waits: applied unless that press was on the same bond (`flushesClick`)
    holdEnded: boolean; // the waiting click's hold on the view already let go (by the next press, before it begins its own)
    aloneAtPress: boolean; // the bond the whole selection as the last press on it came down: its click turns it, else selects it
    selecting: boolean; // the click waiting selected its bond, and turns nothing: a second soon after takes that back (`clickTakeBackBond`)
  }>({
    lastAt: 0,
    count: 0,
    bondId: null,
    timer: null,
    pointerId: null,
    downPos: null,
    graceUntil: null,
    graceTimer: null,
    armed: false,
    downBondId: null,
    turned: null,
    flushCheck: false,
    holdEnded: false,
    aloneAtPress: false,
    selecting: false,
  });
  const CLICK_MS = 350;
  const SINGLE_DELAY_MS = 200;
  const TRIPLE_GRACE_MS = 180;
  // (the last press's release, taken by the bond's own release below - a click, which may keep the press's hold on the view while it
  //  waits - or not; and the press let go, its hold to be ended once the release has gone round the page: `letGoOfHold`)
  const pressTaken = useRef<{ taken: boolean } | null>(null);
  const holdLetGo = useRef<(() => void) | null>(null);

  // A click waiting to turn its bond, turned now: when its wait is over, or as the next press lands elsewhere, or a drag begins - no click
  // is lost (the maintainer, 2026-11-17). The turn is kept with when its click was let go, for a second click soon after to take back.
  const fireSingle = () => {
    const st = clickState.current;
    if (st.timer != null) {
      window.clearTimeout(st.timer);
      st.timer = null;
    }
    const was = store.getState().model;
    // (a click that selected its bond turns nothing: only a click again on the bond selected alone does)
    const turning = st.count === 1 && st.bondId != null && !st.selecting ? st.bondId : null;
    st.selecting = false;
    if (turning != null) store.getState().bondClicked(turning, 1);
    // (its hold on the view let go here - unless the next press let it go already, before beginning its own, which this must not end)
    if (!st.holdEnded) {
      try {
        if (st.pointerId != null) endPanHold(st.pointerId);
        else endPanHold(null);
      } catch {
        endPanHold(null);
      }
    }
    // (kept only where it turned something: a turn taken back is an undo, never of another step - the drawing it made taken once the
    //  hold is let go, with the configuration it keeps, joined to the turn's step as the hold ends: configuration/watch)
    if (turning != null) {
      const now = store.getState().model;
      st.turned = now !== was ? { id: turning, releasedAt: st.lastAt, after: now } : null;
    }
    st.holdEnded = false;
    st.count = 0;
    st.bondId = null;
    st.pointerId = null;
    st.downPos = null;
    st.graceUntil = null;
  };
  // The press's hold on the view, ended however it is let go (`pid` its pointer): where the bond's own release takes it as a click, the
  // click keeps it while it waits, as ever; anywhere else - off the bond, its release never the bond's, whether led away less far than a
  // drag begins or let go before the page saw it move, or the second press of a double-click led off - it ends with the release, once
  // that has gone round the page (or as the next press comes, before it begins its own). A drag ends it as it ends, as before. Else
  // every undo after was taken for a gesture under way, and the view could not be moved.
  const letGoOfHold = (pid: number) => {
    const press = { taken: false };
    pressTaken.current = press;
    const onRelease = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      window.removeEventListener("pointerup", onRelease, true);
      window.removeEventListener("pointercancel", onRelease, true);
      const end = () => {
        if (holdLetGo.current !== end) return;
        holdLetGo.current = null;
        if (press.taken) return;
        const cs = clickState.current;
        // (its arming used up: no release on the bond later taken for its click)
        cs.armed = false;
        cs.downBondId = null;
        endPanHold(pid);
      };
      holdLetGo.current = end;
      window.setTimeout(end, 0);
    };
    window.addEventListener("pointerup", onRelease, true);
    window.addEventListener("pointercancel", onRelease, true);
  };

  // (a press anywhere while a click waits: applied once the press is seen not to be on that bond - the bond's own handler, run in the
  //  same event, says so)
  useEffect(() => {
    const onDown = () => {
      // (a press let go whose hold is still to end: ended now, before this press begins its own)
      holdLetGo.current?.();
      const st = clickState.current;
      if (st.timer == null || st.count !== 1) return;
      // (the waiting click's hold let go now, before this press's own handlers begin theirs)
      try {
        if (st.pointerId != null) endPanHold(st.pointerId);
        else endPanHold(null);
      } catch {
        endPanHold(null);
      }
      st.holdEnded = true;
      st.flushCheck = true;
      window.setTimeout(() => {
        if (!clickState.current.flushCheck) return;
        clickState.current.flushCheck = false;
        fireSingle();
      }, 0);
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fireSingle reads the click state through its ref
  }, []);

  // (whether a press at `p` on a bond is the bond's: wherever the hover lights the bond, not where it lights an atom - one test, the hover's)
  const takesPress = (p: { x: number; y: number }) => bondTakesPress(atomLitAt(store, p));
  // (whether the bond `b`, met by the event `e`, is the one in front of all the bonds it meets there - two that cross, or a copy lying
  //  over what it is of: the one lit is the one pressed - utils/inFront)
  const inFront = (e: { point?: { x: number; y: number }; intersections?: readonly { object: unknown; instanceId?: number }[] }, b: { id: number }) => {
    const met = (e.intersections ?? []).flatMap((h) => (h.object === inst.current && h.instanceId != null && model.bonds[h.instanceId] ? [model.bonds[h.instanceId].id] : []));
    return !e.point || met.length < 2 || bondInFront(store.getState(), met, e.point) === b.id;
  };

  const { atoms, bonds } = model;
  // (what each hit area was placed from: a bond whose bond and atoms are the
  // objects they were is where it was - at every frame of a drag, all but
  // the few that moved)
  const placed = useRef<{ mesh: THREE.InstancedMesh | null; from: unknown[] }>({ mesh: null, from: [] });
  useEffect(() => {
    const m = inst.current;
    if (!m) return;
    m.count = bonds.length;
    // (each atom by its id, looked up once rather than searched for at each bond)
    const byId = new Map<number, (typeof atoms)[number]>();
    for (const a of atoms) if (!byId.has(a.id)) byId.set(a.id, a);
    if (placed.current.mesh !== m) placed.current = { mesh: m, from: [] };
    const from = placed.current.from;
    let moved = false;
    for (let i = 0; i < bonds.length; i++) {
      const b = bonds[i];
      const a1 = byId.get(b.a);
      const a2 = byId.get(b.b);
      if (!a1 || !a2) continue;
      if (from[3 * i] === b && from[3 * i + 1] === a1 && from[3 * i + 2] === a2) continue;
      from[3 * i] = b;
      from[3 * i + 1] = a1;
      from[3 * i + 2] = a2;
      moved = true;
      const dx = a2.x - a1.x,
        dy = a2.y - a1.y;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      tmpQ.setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang);
      tmpM.compose(
        new THREE.Vector3((a1.x + a2.x) / 2, (a1.y + a2.y) / 2, -0.01),
        tmpQ,
        new THREE.Vector3(len, pressWidth(b), 1)
      );
      m.setMatrixAt(i, tmpM);
    }
    if (moved) commitInstanceMatrices(m);
  }, [atoms, bonds, tmpM, tmpQ]);

  /** The bond at `i` under the pointer, for its light to go out by itself alone once the pointer has left it (utils/pageEvents). */
  const hitThing: HitThingOf = (i) => {
    const id = i == null ? undefined : model.bonds[i]?.id;
    return id == null ? undefined : { name: `bond ${id}`, left: () => void (store.getState().hovered.bondId === id && clearBondHover()) };
  };

  return (
    <instancedMesh
      ref={inst}
      key={remountKey}
      args={[undefined as any, undefined as any, countCap]}
      frustumCulled={false}
      // (the level of the page a bond's structure is on: what is over it there takes the pointer - pageGl/PageLevels)
      userData={{ hitThing, pageLevelOf: (i?: number) => (i == null ? 0 : (atomLevels(model).get(model.bonds[i]?.a) ?? 0)) }}
      onDoubleClick={(e) => {
        const idx = (e as any).instanceId as number | undefined;
        if (idx == null || idx < 0) return; // skip if not this mesh
        const b = model.bonds[idx];
        if (!b) return;
        try {
          const p = (e as any).point as { x: number; y: number } | undefined;
          // (an atom lit there: the atom's double-click - utils/press `bondTakesPress`)
          if (p && !takesPress(p)) return;
        } catch {}
        (e as any).stopPropagation?.();
        try {
          suppressDoubleClick(320);
        } catch {}
      }}
      onPointerDown={(e) => {
        // Only the main button works a bond; the other - and on a Mac a Ctrl-press, the system's right-click - opens its menu,
        // or dragged draws an electron-pushing arrow from it (utils/rightDrag).
        if (((e as any).nativeEvent?.button ?? 0) !== 0) return;
        if ((e as any).nativeEvent && asksForMenu((e as any).nativeEvent, IS_MAC)) return;
        const idx = (e as any).instanceId as number | undefined;
        if (idx == null || idx < 0) return;
        const b = model.bonds[idx];
        if (!b) return;
        // (another bond in front of it there: the press is that one's)
        if (!inFront(e, b)) return;
        {
          // (a click waiting on another bond: turned now, before this press; on this one, it waits on - utils/press `flushesClick`)
          const st = clickState.current;
          const pending = st.timer != null && st.count === 1 ? st.bondId : null;
          st.flushCheck = false;
          if (flushesClick(pending, b.id)) fireSingle();
          // (on its own bond: the click waits on, and this press holds the view again as it begins its own hold below)
          else st.holdEnded = false;
        }
        try {
          const p = (e as any).point as { x: number; y: number } | undefined;
          // (an atom lit there - one of the bond's own ends, or another bond's standing over this one's hit area: the press is the
          //  atom's, as the hover shows, and none of the bond's; wherever the bond is lit, it is the bond's - utils/press `bondTakesPress`)
          if (p && !takesPress(p)) {
            clickState.current.armed = false;
            clickState.current.downBondId = null;
            return;
          }
        } catch {}
        try {
          setHoveredFromId(b.id);
        } catch {}
        // Ctrl (⌘) and a click adds the bond to the selection, with its
        // atoms, or takes it out; Shift and a click, everything along the
        // bonds to it - a click known as the button comes up: moved before,
        // the press is a drag of its structure or of the selection it is in,
        // or of a copy with the copy key (utils/pressKeys, utils/dragCopy).
        const native = (e as any).nativeEvent as PointerEvent | undefined;
        if (native && (addsToSelection(native) || native.shiftKey)) {
          clickState.current.armed = false;
          clickState.current.downBondId = null;
          (e as any).stopPropagation?.();
          pressWithKeys(store, toWorld, native, { kind: "bond", id: b.id }, {
            path: true,
            click: (kind) => {
              if (kind === "path") {
                selectPathTo(b.a);
                selectPathTo(b.b);
              } else if (kind === "toggle") toggleBondSel(b.id);
            },
          });
          return;
        }
        // (Option held: a click is the bond's as ever; a drag moves a copy of its structure, or of the selection it is in)
        const copies = !!native && copiesOnDrag(native);
        if (native && copies) {
          const from = { x: native.clientX, y: native.clientY };
          onMoveOrClick(from, {
            moved: (m) => {
              // (no click of the bond's, now)
              clickState.current.armed = false;
              clickState.current.downBondId = null;
              dragCopy(store, toWorld, from, { kind: "bond", id: b.id }, (ev) => {
                store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
                endPanHold(ev.pointerId ?? null);
              }, m);
            },
            click: () => {},
          });
        }
        clickState.current.armed = true;
        clickState.current.downBondId = b.id;
        const pid =
          (e as any).pointerId ?? (e as any).nativeEvent?.pointerId ?? null;
        if (pid != null) {
          beginPanHold(pid);
          letGoOfHold(pid);
        }
        // Held still, the press selects the whole structure, the selection's
        // shade spreading out from the bond from then on (SelectionShade2D); a
        // drag from there moves it. A click or a drag before then is the bond's:
        // dragged, the bond moves, its two atoms with it, to where it snaps
        // (utils/dragBond) - or the selection, the bond in it.
        // (Not the second press of a double-click, as on an atom.) Held, it
        // is a long press as on an atom (Atoms2D): the structure selected
        // and nothing else - not dragged until the pointer goes as far as a
        // drag begins (MOV_PX), so that a hand held all but still moves
        // nothing, and the selection's handle and 3D button come at once.
        const tPress = performance.now();
        const count = pressOnBond(lastBondPress.current, { id: b.id, t: tPress }, DOUBLE_CLICK_MS);
        lastBondPress.current = { id: b.id, t: tPress, count };
        // (with Option or Alt held, no long press: longPress `holdsWith`)
        if (count === 1 && !native?.altKey) {
          const ev0 = (e as any).nativeEvent ?? e;
          const sx = ev0.clientX;
          const sy = ev0.clientY;
          store.getState().setPressHold({ atomId: b.a, start: tPress });
          let held = false;
          let chorded = false;
          const stopHold = () => {
            window.clearTimeout(hold);
            offChord();
            store.getState().setPressHold(null);
          };
          const letGo = () => {
            stopHold();
            window.removeEventListener("pointermove", onEarlyMove);
            window.removeEventListener("pointerup", onEarlyUp, true);
          };
          const onEarlyMove = (ev: PointerEvent) => {
            if (chorded || Math.hypot(ev.clientX - sx, ev.clientY - sy) < MOV_PX) return;
            letGo();
            const ended = (up: PointerEvent) => {
              store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
              endPanHold(up.pointerId ?? pid);
            };
            // (held: a drag from there moves the structure, as from an atom held)
            if (held) return dragSelection(store, toWorld, { x: sx, y: sy }, ended, { first: ev });
            // (the copy key at the press: the copy's drag, above)
            if (copies) return;
            // (no click of the bond's, now - one waiting turned first: none is lost to a drag - nor a double-click after it)
            const cs = clickState.current;
            cs.armed = false;
            cs.downBondId = null;
            if (cs.timer != null && cs.count === 1) {
              cs.holdEnded = true;
              fireSingle();
            }
            store.getState().suppressDoubleClick(600);
            // (the copy key pressed since the button went down: a copy, as from a press with it)
            if (copiesOnDrag(ev) && dragCopy(store, toWorld, { x: sx, y: sy }, { kind: "bond", id: b.id }, ended, ev)) return;
            // (a bond of a Newman pair, or with an end in one: its whole structure, as an atom of a pair - Atoms2D)
            const st = store.getState();
            const ofPair = newmansIn(st.model).some((p) => [b.a, b.b].includes(p.front) || [b.a, b.b].includes(p.back));
            if (ofPair && !pressedSelected(st, { kind: "bond", id: b.id })) {
              st.clearSel();
              st.selectStructure(b.a);
            }
            // (selected: the selection, its two atoms with it - else the bond by itself)
            if (ofPair || pressedSelected(store.getState(), { kind: "bond", id: b.id })) dragSelection(store, toWorld, { x: sx, y: sy }, ended, { first: ev });
            else dragBond(store, toWorld, b.id, { x: sx, y: sy }, ev, ended);
          };
          const onEarlyUp = (ev: PointerEvent) => {
            letGo();
            // (a long press let go where it was held: the structure is selected, and that is all - the click its release makes held off)
            if (!held) return;
            store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
            endPanHold(ev.pointerId ?? pid);
          };
          const hold = window.setTimeout(() => {
            // (nor where the view has moved under the press: viewGoal)
            if (!clickState.current.armed || clickState.current.downBondId !== b.id || pressMovedUnder(camera)) return letGo();
            held = true;
            // (no click of the bond's, now)
            clickState.current.armed = false;
            clickState.current.downBondId = null;
            // (its structure, what else was selected let go - or, all of it selected already, the selection kept: utils/smartSelect)
            store.getState().longPressDone();
            store.getState().holdSelect({ kind: "bond", id: b.id });
          }, longPressMs());
          // (another button pressed with it: no press at all, nor a click of the bond's - utils/press#onChord; held already, no drag)
          const offChord = onChord(1, () => {
            chorded = true;
            if (held) stopHold();
            else letGo();
            clickState.current.armed = false;
            clickState.current.downBondId = null;
          });
          window.addEventListener("pointermove", onEarlyMove);
          window.addEventListener("pointerup", onEarlyUp, true);
        }
        try {
          const ev = (e as any).nativeEvent ?? e;
          clickState.current.downPos = { x: ev.clientX, y: ev.clientY };
        } catch {
          clickState.current.downPos = null;
        }
        // (the bond the whole selection as it is pressed: its click turns it; else the click selects it alone - R2)
        clickState.current.aloneAtPress = selectionIsBond(store.getState(), b.id);
        (e as any).stopPropagation?.();
        // (its band pulses where the click changes it: on the bond selected alone - a click again, or a double-click's second)
        try {
          if (hovered.bondId === b.id && clickState.current.aloneAtPress) triggerHoverPulse(b.id);
        } catch {}
      }}
      onPointerUp={(e) => {
        const idx = (e as any).instanceId as number | undefined;
        if (idx == null || idx < 0) return;
        const b = model.bonds[idx];
        if (!b) return;
        const st = clickState.current;
        const ev = (e as any).nativeEvent ?? e;
        if (!releaseClicksBond(st, b.id, ev?.button ?? 0)) return;
        // (the press's release the bond's own: its hold kept or ended here - `letGoOfHold`)
        if (pressTaken.current) pressTaken.current.taken = true;
        // (the press's arming used up: the next click arms again with its own)
        st.armed = false;
        st.downBondId = null;
        const down = st.downPos;
        const moved = (() => {
          if (!down || !ev) return false;
          const dx = (ev.clientX ?? 0) - down.x;
          const dy = (ev.clientY ?? 0) - down.y;
          return Math.hypot(dx, dy) > 6; // >6px is considered a drag
        })() || pressMovedUnder(camera); // (or the view moved under it: no click)
        if (moveDrag.active || moved) {
          // Drop click aggregation - a click waiting turned first: none is lost to a drag
          if (st.timer != null && st.count === 1) fireSingle();
          if (st.timer != null) {
            window.clearTimeout(st.timer);
            st.timer = null;
          }
          st.count = 0;
          st.bondId = null;
          st.pointerId = null;
          st.downPos = null;
          st.armed = false;
          st.downBondId = null;
          try {
            endPanHold(null);
          } catch {}
          (e as any).stopPropagation?.();
          return;
        }
        const now = performance.now();
        const pid =
          (e as any).pointerId ?? (e as any).nativeEvent?.pointerId ?? null;
        // (a second click soon after the first's turn: that turn taken back, and this the double-click's second, which makes the bond
        //  double from what it was, as one step - utils/press `turnTakenBack`)
        if (turnTakenBack(st.turned, b.id, now, CLICK_MS) && store.getState().takeBackTurn(st.turned!.after)) {
          st.bondId = b.id;
          st.count = 1;
          st.lastAt = now;
        }
        st.turned = null;
        const sameTarget = st.bondId === b.id && now - st.lastAt <= CLICK_MS;
        if (!sameTarget) {
          if (st.timer != null) {
            window.clearTimeout(st.timer);
            st.timer = null;
          }
          if (st.graceTimer != null) {
            window.clearTimeout(st.graceTimer);
            st.graceTimer = null;
          }
          st.count = 0;
          st.graceUntil = null;
          st.selecting = false;
        }
        st.bondId = b.id;
        st.lastAt = now;
        st.pointerId = pid ?? null;
        st.count += 1;
        if (st.timer != null) {
          window.clearTimeout(st.timer);
          st.timer = null;
        }
        if (st.count === 1 && !st.aloneAtPress) {
          // A click on a bond not the whole selection selects it alone, at once, and turns nothing - a second click soon after,
          // a double-click's, takes that back and makes it double (the maintainer, 2026-12-16; docs/EDITOR-2D.md, *How it is
          // worked*); the series waits as long as a turn's does to be taken back (CLICK_MS)
          st.selecting = true;
          store.getState().clickSelectBond(b.id);
          st.timer = window.setTimeout(fireSingle, CLICK_MS) as unknown as number;
        } else if (st.count === 1) {
          // A click again turns the bond's kind as the key 1 does - once no second click has come, so a double-click only makes it
          // double (the maintainer, 2026-11-17, as it was until 2026-11-14; docs/EDITOR-2D.md, *How it is worked*)
          st.timer = window.setTimeout(fireSingle, SINGLE_DELAY_MS) as unknown as number;
        } else if (st.count === 2) {
          // (the first click's selection taken back, where it made one: the selection as it was, the bond made double)
          if (st.selecting) store.getState().clickTakeBackBond(st.bondId!);
          st.selecting = false;
          store.getState().bondClicked(st.bondId!, 2);
          st.graceUntil = now + TRIPLE_GRACE_MS;
          if (st.graceTimer != null) {
            window.clearTimeout(st.graceTimer);
            st.graceTimer = null;
          }
          st.graceTimer = window.setTimeout(() => {
            try {
              if (st.pointerId != null) endPanHold(st.pointerId);
              else endPanHold(null);
            } catch {
              endPanHold(null);
            }
            st.count = 0;
            st.bondId = null;
            st.pointerId = null;
            st.downPos = null;
            st.graceUntil = null;
            st.graceTimer = null;
          }, TRIPLE_GRACE_MS) as unknown as number;
        } else if (st.count >= 3) {
          store.getState().bondClicked(st.bondId!, 3);
          if (st.graceTimer != null) {
            window.clearTimeout(st.graceTimer);
            st.graceTimer = null;
          }
          try {
            if (st.pointerId != null) endPanHold(st.pointerId);
            else endPanHold(null);
          } catch {
            endPanHold(null);
          }
          st.count = 0;
          st.bondId = null;
          st.pointerId = null;
          st.downPos = null;
          st.graceUntil = null;
          st.armed = false;
          st.downBondId = null;
        }
        (e as any).stopPropagation?.();
      }}
      onPointerMove={(e) => {
        const idx = (e as any).instanceId as number | undefined;
        if (idx == null || idx < 0) return;
        const b = model.bonds[idx];
        if (!b || !inFront(e, b)) return;
        // (none on what is moving: the atom dragged, or a bond dragged's two, or a projection's group, and their bonds)
        const movingId = moveDrag.active ? moveDrag.atomId : null;
        const withId = moveDrag.active ? (moveDrag.bond?.with ?? null) : null;
        if (movingId != null && [movingId, withId, ...(moveDrag.carried?.ids ?? [])].some((m) => b.a === m || b.b === m)) return;
        setHoveredFromId((b as any).id);
      }}
      onPointerOut={(e) => {
        // (another bond gone from under the pointer, the one lit still there: it stays lit)
        const gone = e.instanceId == null ? null : model.bonds[e.instanceId]?.id;
        const lit = store.getState().hovered.bondId;
        if (lit != null && gone !== lit && e.intersections?.some((h) => h.object === inst.current && h.instanceId != null && model.bonds[h.instanceId]?.id === lit)) return;
        clearBondHover();
      }}
    >
      <planeGeometry args={[1, 1]} />
      {/* (a hit area only, never drawn - a pointer still finds it: picking
          does not ask whether a material is drawn - so that thousands of
          bonds are not painted over with as many unseen strips every frame) */}
      <meshBasicMaterial
        visible={false}
        color={"black"}
        transparent
        opacity={0.001}
        depthWrite={false}
      />
    </instancedMesh>
  );
}
