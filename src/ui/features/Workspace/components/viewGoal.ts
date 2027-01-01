import type * as THREE from "three";
import { DURATION, EASE_SLIDE, eased, frameClock } from "../../../theme/motion";
import { roomScaled, same, type Room, type RoomHeld } from "../utils/viewRoom";

/**
 * Where the view is to go - a fit to what is drawn - for PanZoom2D, which
 * owns the camera, to take it there smoothly rather than jump. Whatever the
 * user does to the view meanwhile wins: a press or a wheel lets it go.
 *
 * `beside`: worked out for what the column will cover once it is there - a
 * PDF read, its place on the page brought beside it; a talk ended, the
 * column opening again (`besideColumn`). The view goes there in step with
 * the column, there as it is (./coverLayer `FollowCover`), and no more is
 * kept whole than the goal itself shows. Till this time, by the page's
 * clock (ms): a column that does not set off, or stops on its way, is
 * waited for no longer, and the view eases there as to any goal.
 *
 * `evenly`: gone to as a panel slides open beside the canvas (`EASE_SLIDE`,
 * over `DURATION.move`), setting off as gently as it comes to rest: where a
 * panel opening on the page asks for the room (a molecule's list of results).
 */
export type ViewGoal = { zoom: number; x: number; y: number; beside?: number; evenly?: boolean };

/** The way to an even goal (`ViewGoal`, `evenly`) from where the view stands: where it is a frame of `dt` seconds on, and whether that is there. */
export function evenWay(from: ViewGoal, goal: ViewGoal): (dt: number) => ViewGoal & { there: boolean } {
  const clock = frameClock();
  return (dt) => {
    clock.tick(dt);
    const u = clock.now() / (DURATION.move * 1000);
    if (u >= 1) return { zoom: goal.zoom, x: goal.x, y: goal.y, there: true };
    const k = eased(EASE_SLIDE, u);
    // (its zoom by ratio, so that a large change takes no longer than a small one)
    return { zoom: from.zoom * Math.pow(goal.zoom / from.zoom, k), x: from.x + (goal.x - from.x) * k, y: from.y + (goal.y - from.y) * k, there: false };
  };
}

/** How long the column's next step is waited for, in ms: longer than a slow frame. */
const COLUMN_STEP_MS = 150;

/** A goal the view goes to in step with the column, which is setting off or on its way (`ViewGoal`, `beside`). */
export const besideColumn = (to: ViewGoal): ViewGoal => ({ ...to, beside: performance.now() + COLUMN_STEP_MS });

const goals = new WeakMap<THREE.Camera, ViewGoal>();

export function setViewGoal(camera: THREE.Camera, goal: ViewGoal): void {
  goals.set(camera, goal);
  stops.delete(camera);
}

/**
 * A goal stopped by a press, and where the view stood as it stopped: a
 * press alone gives way to the user without moving the view, so what sent
 * it there may still count it as its own while it stands there (menuRoom).
 */
export type ViewStop = { goal: ViewGoal; at: ViewGoal };

const stops = new WeakMap<THREE.Camera, ViewStop>();

/** A press: the goal on its way, if any, let go - and where the view stood as it stopped, kept (`viewStopOf`). */
export function stopViewGoal(camera: THREE.Camera): void {
  const goal = goals.get(camera);
  if (!goal) return;
  goals.delete(camera);
  const zoom = (camera as THREE.Camera & { zoom?: number }).zoom || 1;
  stops.set(camera, { goal, at: { x: camera.position.x, y: camera.position.y, zoom } });
}

/** The goal the last press stopped, and where the view stood then - none once another goal has been set. */
export function viewStopOf(camera: THREE.Camera): ViewStop | undefined {
  return stops.get(camera);
}

export function viewGoalOf(camera: THREE.Camera): ViewGoal | undefined {
  return goals.get(camera);
}

export function letViewGoalGo(camera: THREE.Camera): void {
  goals.delete(camera);
}

/**
 * What is held of a camera's view as the room it is seen in changes
 * (../utils/viewRoom), and the room as it is now: kept by the canvas's
 * `FollowCover` (./coverLayer).
 */
type HeldNow = { held: RoomHeld | null; room: Room };

const rooms = new WeakMap<THREE.Camera, HeldNow>();

export function viewHeldOf(camera: THREE.Camera): HeldNow | undefined {
  return rooms.get(camera);
}

export function setViewHeld(camera: THREE.Camera, now: HeldNow): void {
  rooms.set(camera, now);
}

const opened = new WeakMap<THREE.Camera, ViewGoal>();

/** The camera shows whole what its canvas was made with (FitToContent2D): where it is now. */
export function setViewOpened(camera: THREE.OrthographicCamera): void {
  opened.set(camera, { x: camera.position.x, y: camera.position.y, zoom: camera.zoom });
}

/** Whether `view` is that still: nothing has moved it since. */
export function viewAsOpened(camera: THREE.Camera, view: ViewGoal): boolean {
  const at = opened.get(camera);
  return !!at && same(at, view);
}

/** A point become `k` times as many of the page's units, the view zoomed by 1 / k about `about` with it (./FollowStyle): what is held of it too. */
export function scaleViewHeld(camera: THREE.Camera, k: number, about: { x: number; y: number }): void {
  const now = rooms.get(camera);
  if (now?.held) rooms.set(camera, { ...now, held: roomScaled(now.held, k, about) });
}

/**
 * Cameras a talk drives (presenting/Presenter): PanZoom2D stands aside
 * while one does, and takes the view up from where the talk left it.
 */
const driven = new WeakSet<THREE.Camera>();

export function setViewDriven(camera: THREE.Camera, on: boolean): void {
  if (on) driven.add(camera);
  else driven.delete(camera);
}

export function viewDriven(camera: THREE.Camera): boolean {
  return driven.has(camera);
}

/**
 * Cameras moved by the page being laid again at another scale - a change of
 * the drawing style, its undo, its redo (FollowStyle) - or by the first fit
 * of a drawing's file (FitToContent2D) - for PanZoom2D to take up from where
 * they are now at its next frame, as after a talk, rather than set back
 * where it had them.
 */
const relaid = new WeakSet<THREE.Camera>();

export function setViewRelaid(camera: THREE.Camera): void {
  relaid.add(camera);
}

export function tookViewRelaid(camera: THREE.Camera): boolean {
  return relaid.delete(camera);
}

/**
 * Cameras under whose resting pointer something has moved other than the
 * view - a molecule turning on after it was let go, or let go after a
 * gesture that kept the pointer's moves to itself - for PanZoom2D to find
 * again what is under the pointer once that is drawn, as it does after the
 * view moves.
 */
const movedUnder = new WeakSet<THREE.Camera>();

export function movedUnderPointer(camera: THREE.Camera): void {
  movedUnder.add(camera);
}

export function tookMovedUnderPointer(camera: THREE.Camera): boolean {
  return movedUnder.delete(camera);
}

/**
 * Cameras under whose press, held still, the view has moved - scrolled or
 * zoomed with the button down - so that the pointer is no longer on what it
 * pressed: such a press is neither a click nor a long press (the
 * maintainer's ruling, 2026-10-12). PanZoom2D says so; the press's own
 * handlers ask as their timer runs out or the button comes up. A new press
 * starts afresh.
 */
const pressesMovedUnder = new WeakSet<THREE.Camera>();

export function setPressMovedUnder(camera: THREE.Camera, moved: boolean): void {
  if (moved) pressesMovedUnder.add(camera);
  else pressesMovedUnder.delete(camera);
}

export function pressMovedUnder(camera: THREE.Camera): boolean {
  return pressesMovedUnder.has(camera);
}

/**
 * Whether the view is being panned by a press dragged over empty space:
 * undo then does nothing - there is nothing of the pan to undo - as for any
 * gesture under way (store/gesture), and never takes the step before it.
 */
let panning = false;
export const setViewPanning = (on: boolean): void => {
  panning = on;
};
export const viewPanning = (): boolean => panning;
