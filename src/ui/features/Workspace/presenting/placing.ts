/**
 * Where a thing of a talk is on its way to being another (docs/PRESENTING.md, *One thing becoming another*): the place it lies in - its
 * box, turned with it -, the place between that and the other's, and how it is moved, sized and turned to lie there. Pure: it reads a
 * page, and changes nothing.
 */
import * as THREE from "three";
import { pdfBounds, topSheet } from "../../../../lib/pdf/layout";
import type { EditorState, Thing } from "../store/types";
import { boxOfThing } from "./stepThings";

/**
 * A thing's place: its middle, its size along its own sides, and how it is turned, anticlockwise, in radians. `fills`: whatever place it
 * goes to it fills, each way - a picture, a page, a box -; else it keeps its shape within it, as words and drawings do.
 */
export type Place = { x: number; y: number; w: number; h: number; turn: number; fills: boolean };

/** Where a thing lies on the page; none, where it is not there. */
export function placeOf(st: EditorState, t: Thing): Place | null {
  if ("thing" in t && t.thing === "picture") {
    const p = st.pictures.find((x) => x.id === t.id);
    return p ? { x: p.x, y: p.y, w: p.w, h: p.h, turn: p.turn ?? 0, fills: true } : null;
  }
  if ("thing" in t && t.thing === "pdf") {
    const p = st.pdfs.find((x) => x.id === t.id);
    if (!p) return null;
    // (its page on top, whatever of the pages under it shows)
    if (!p.spread && !p.icon) return { ...topSheet(p), turn: 0, fills: true };
    const b = pdfBounds(p);
    return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w: b.x1 - b.x0, h: b.y1 - b.y0, turn: 0, fills: !p.icon };
  }
  const b = boxOfThing(st, t);
  const fills = "thing" in t && (t.thing === "shape" || t.thing === "text");
  return b && { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w: b.x1 - b.x0, h: b.y1 - b.y0, turn: 0, fills };
}

const TURN = 2 * Math.PI;
/** How far from `a` to `b`, turned the shorter way. */
export const turnBetween = (a: number, b: number): number => {
  const d = (((b - a) % TURN) + TURN) % TURN;
  return d > Math.PI ? d - TURN : d;
};

/** The place `u` of the way (0 to 1) from the one to the other. */
export function placeBetween(a: Place, b: Place, u: number): Pick<Place, "x" | "y" | "w" | "h" | "turn"> {
  if (u <= 0) return a;
  // (turned the shorter way: a whole turn on from the other's own is where that is)
  if (u >= 1) return { ...b, turn: a.turn + turnBetween(a.turn, b.turn) };
  const at = (p: number, q: number) => p + (q - p) * u;
  return { x: at(a.x, b.x), y: at(a.y, b.y), w: at(a.w, b.w), h: at(a.h, b.h), turn: a.turn + turnBetween(a.turn, b.turn) * u };
}

/** A side under this share of the other is none to be sized by: a line's, however it is drawn. */
const THIN = 0.05;

/** How much larger a thing is, each way, in the place `at` than in its own. */
export function sizedTo(own: Place, at: Pick<Place, "w" | "h">): { x: number; y: number } {
  const ratio = (to: number, from: number, other: number) => (from > THIN * other ? to / from : null);
  const [x, y] = [ratio(at.w, own.w, own.h), ratio(at.h, own.h, own.w)];
  if (own.fills) return { x: x ?? y ?? 1, y: y ?? x ?? 1 };
  const k = Math.min(x ?? Infinity, y ?? Infinity);
  return Number.isFinite(k) ? { x: k, y: k } : { x: 1, y: 1 };
}

/** How the page a thing lies on is seen: a point `p` of it at `k` times itself, and (x, y) on. */
export type Seen = { x: number; y: number; k: number };
export const AS_IT_LIES: Seen = { x: 0, y: 0, k: 1 };

/**
 * What takes a thing that lies at `own` to where `at` is, as `seen` has the two; `deep`, sized off the page too, as what stands on it
 * is - what lies flat keeps its height, by which it lies over and under the rest.
 */
export function movedTo(own: Place, at: Pick<Place, "x" | "y" | "w" | "h" | "turn">, seen: Seen, deep: boolean): THREE.Matrix4 {
  const size = sizedTo(own, at);
  const m = new THREE.Matrix4();
  const next = new THREE.Matrix4();
  m.makeTranslation(seen.x, seen.y, 0);
  m.multiply(next.makeScale(seen.k, seen.k, deep ? seen.k : 1));
  m.multiply(next.makeTranslation(at.x, at.y, 0));
  m.multiply(next.makeRotationZ(at.turn));
  m.multiply(next.makeScale(size.x, size.y, deep ? size.x : 1));
  m.multiply(next.makeRotationZ(-own.turn));
  return m.multiply(next.makeTranslation(-own.x, -own.y, 0));
}
