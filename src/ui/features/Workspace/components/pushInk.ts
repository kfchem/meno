import * as THREE from "three";
import { linkOutlines, pushOutlines, type PushMeasures, type PushShape } from "../../../../lib/chem/pushArrow";
import { linkHeads, type Relation } from "../../../../lib/chem/relation";
import { polyTriangles } from "./polyTriangles";

/** What the arrows on the atoms are drawn of (./PushArrows2D), on the page and on their way in a talk (presenting/InBetween). */

type P = { x: number; y: number };

/** What an arrow drawn along `shape` is made of, as its own settings have it: its line - or its dashes - and its heads. */
export function relationOutlines(r: Relation, shape: PushShape, m: PushMeasures, lm: PushMeasures): P[][] {
  return r.kind === "link" ? linkOutlines(shape, linkHeads(r), r.shape?.head === "filled" ? "full" : "open", !!r.shape?.dash, lm) : pushOutlines(shape, !!r.shape?.half, m);
}

/** Outlines and dots as one geometry of triangles. */
export function shapesGeometry(polys: readonly P[][], dots: readonly { c: P; r: number }[] = []): THREE.BufferGeometry {
  const positions: number[] = [];
  const add = (pts: readonly P[]) => {
    if (pts.length < 3) return;
    for (const i of polyTriangles(pts as P[])) positions.push(pts[i].x, pts[i].y, 0);
  };
  polys.forEach(add);
  for (const d of dots) add(Array.from({ length: 20 }, (_, k) => ({ x: d.c.x + d.r * Math.cos((k * Math.PI) / 10), y: d.c.y + d.r * Math.sin((k * Math.PI) / 10) })));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return g;
}
