/** The ink of arrows as they are laid - electron-pushing arrows and arrows between atoms - as triangles: the page's (./PushArrows2D), and those going along with a structure that becomes another (./RelationsOnWay). */
import * as THREE from "three";
import { linkOutlines, pushOutlines, type PushMeasures, type PushShape } from "../../../../lib/chem/pushArrow";
import { linkHeads, type Relation } from "../../../../lib/chem/relation";
import { polyTriangles } from "./polyTriangles";

type P = { x: number; y: number };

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

/** Arrows, each as its kind is drawn, by the measures of the one kind (`m`) and of the other (`lm`). */
export const arrowsGeometry = (these: readonly { push: Relation; shape: PushShape }[], { m, lm }: { m: PushMeasures; lm: PushMeasures }): THREE.BufferGeometry =>
  shapesGeometry(
    these.flatMap(({ push, shape }) => (push.kind === "link" ? linkOutlines(shape, linkHeads(push), push.shape?.head === "filled" ? "full" : "open", !!push.shape?.dash, lm) : pushOutlines(shape, !!push.shape?.half, m))),
    these.flatMap(({ shape }) => shape.dots),
  );
