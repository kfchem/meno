import type * as THREE from "three";
import type { StoreApi } from "zustand";
import type { EditorState, Model } from "../store/types";
import { fragmentsHolding } from "../chem/cleanUp";
import { boxOf } from "../chem/make3d";
import { eachOn } from "../chem/pieces";
import { documentOf, type EditorStore } from "../store";
import { drawsAhead } from "../utils/drawnAhead";
import { atOnce, type Steps } from "../utils/inTurns";
import { seenWhole } from "../utils/viewRoom";
import { actsSoFar, pressHeld } from "./pressHeld";

type Shown = { ids: Set<number>; box: ReturnType<typeof boxOf> };

/** The structures of `model` that hold any of `atoms`, each its atoms and its box as it is drawn: a structure a step. */
function* structuresOf(model: Model, atoms: Iterable<number>): Steps<Shown[]> {
  const all = fragmentsHolding(model, atoms);
  const each = eachOn(model, all);
  const out: Shown[] = [];
  for (const [k, of] of each.entries()) {
    yield;
    out.push({ ids: all[k], box: boxOf({ ...model, atoms: of.atoms, bonds: of.bonds.filter((b) => all[k].has(b.a) && all[k].has(b.b)) }) });
  }
  return out;
}

/**
 * A Clean-up that draws a structure wider than it was never leaves it cut
 * by the canvas's edge, a panel's or the column's: what was seen whole as
 * it was asked for is shown whole after it, as what is put down is
 * (`requestShow`) - the view eased along, or out as little as needed. Where
 * all of it is whole still, or was not seen whole before, the view stays;
 * so it does where the chemist has pressed or typed anything meanwhile.
 * Called as the Clean-up is asked for; what it gives, once it is done -
 * where each will lie worked out before a large one is put on the page, so
 * that the page does not stand still as it is (utils/drawnAhead).
 */
export function cleanedInView(store: Pick<StoreApi<EditorState>, "getState">, camera: THREE.Camera | null, canvas: Pick<HTMLElement, "clientWidth" | "clientHeight"> | null): () => void {
  const cam = camera as THREE.OrthographicCamera | null;
  if (!cam?.zoom || !canvas) return () => {};
  const wholeNow = (box: ReturnType<typeof boxOf>) =>
    seenWhole([box], { x: cam.position.x, y: cam.position.y, zoom: cam.zoom }, { w: canvas.clientWidth, h: canvas.clientHeight, cover: store.getState().cover }) != null;
  const acts = actsSoFar();
  const before = store.getState().model;
  const whole = atOnce(structuresOf(before, before.atoms.map((a) => a.id))).filter((s) => wholeNow(s.box));
  const boxesOf = (model: Model) => structuresOf(model, whole.flatMap((s) => [...s.ids]));
  let ahead: { model: Model; boxes: Shown[] } | null = null;
  const doc = whole.length ? documentOf(store as EditorStore) : undefined;
  const letGo =
    doc &&
    drawsAhead(doc, function* (model) {
      ahead = { model, boxes: yield* boxesOf(model) };
    });
  return () => {
    letGo?.();
    const { model, requestShow } = store.getState();
    if (model === before || !whole.length || actsSoFar() !== acts || pressHeld()) return;
    const boxes = (ahead?.model === model ? ahead.boxes : atOnce(boxesOf(model))).map((s) => s.box);
    if (!boxes.length || boxes.every(wholeNow)) return;
    requestShow(boxes.reduce((u, b) => ({ x0: Math.min(u.x0, b.x0), x1: Math.max(u.x1, b.x1), y0: Math.min(u.y0, b.y0), y1: Math.max(u.y1, b.y1) })));
  };
}
