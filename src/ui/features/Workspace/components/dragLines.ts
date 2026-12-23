import * as THREE from "three";
import { useEffect, useMemo } from "react";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { DRAG_DOT_RADIUS_RATIO, dragDotPoints, type DotPoint } from "../utils/dragDots";
import { BLUE_MARK, markDepth, markStrength } from "./blueMark";
import { easeOutBack, ringStep } from "./ringTiming";

/** A line of a drag, from one end to the other, on the page. */
export type DragLine = readonly [DotPoint, DotPoint];

/** How wide a drag's lines are, in world units, and how much ink they have: the drawing's own line's (pageGl/units `thinLine`). */
export type DragPen = { width: number; ink: number };

/**
 * What a drag draws besides the drawing: thin lines - from the atoms that
 * stay to where the pointer holds what is moved, or from the atom a bond is
 * drawn out of - and a small dot at each of their ends. The one look of all
 * of them, whatever is moved or drawn out (an atom or a bond moved,
 * MovePreview2D; a bond drawn out, ExtendPreview2D; one a click would draw,
 * ClickBondPreview2D; a chain's trail, ChainGuide2D): one blue
 * (components/blueMark), as strong with one line as with six, the lines as
 * wide as the drawing's own from the first frame to the last. Lines and dots
 * are of one material, so none is ever another shade than the rest; they
 * come in and go out together as the ring behind an atom does
 * (components/ringTiming), going out from where they last were.
 */
export class DragLines {
  readonly object = new THREE.Group();
  readonly material = new THREE.MeshBasicMaterial(BLUE_MARK);
  private readonly square = new THREE.PlaneGeometry(1, 1);
  private readonly round = new THREE.CircleGeometry(1, 64);
  private lines: THREE.InstancedMesh | null = null;
  private dots: THREE.InstancedMesh | null = null;
  /** How far in they are, 0 out to 1 in. */
  private u = 0;
  private last: { lines: readonly DragLine[]; ends: readonly DotPoint[] } = { lines: [], ends: [] };
  private pen: DragPen = { width: 0, ink: 1 };

  constructor() {
    this.object.visible = false;
  }

  /**
   * A frame `dt` seconds on: the lines the drag has now, none (null) once it
   * is over - or has none to show. `dotted`: the points that have a dot, where
   * they are not every line's ends. Whether another frame is wanted for it:
   * they are on their way in or out.
   */
  frame(now: readonly DragLine[] | null, pen: DragPen, dt: number, dotted?: readonly DotPoint[]): boolean {
    const inward = !!now?.length;
    if (inward) {
      this.last = { lines: now, ends: dragDotPoints(dotted ?? now.flat()) };
      this.pen = pen;
    }
    if (!inward && this.u === 0) return false;
    this.u = ringStep(this.u, inward, Math.min(Math.max(dt || 0.016, 0.001), 0.05));
    this.object.visible = this.u > 0;
    if (this.u === 0) {
      this.last = { lines: [], ends: [] };
      return false;
    }
    const strength = markStrength(this.u, this.pen.ink);
    this.material.opacity = strength;
    this.object.position.z = markDepth(strength);
    this.draw();
    return !inward || this.u < 1;
  }

  /** The lines and dots written where they are, their meshes made larger where there are more than they hold. */
  private draw(): void {
    const { lines, ends } = this.last;
    this.lines = this.room(this.lines, this.square, lines.length, "drag lines");
    this.dots = this.room(this.dots, this.round, ends.length, "drag dots");
    lines.forEach(([p, q], i) => {
      const [dx, dy] = [q.x - p.x, q.y - p.y];
      turn.setFromAxisAngle(upright, Math.atan2(dy, dx));
      place.compose(at.set((p.x + q.x) / 2, (p.y + q.y) / 2, 0), turn, size.set(Math.max(1e-6, Math.hypot(dx, dy)), this.pen.width, 1));
      this.lines!.setMatrixAt(i, place);
    });
    const r = DRAG_DOT_RADIUS_RATIO * NOMINAL_BOND_LENGTH * Math.max(0, easeOutBack(this.u));
    ends.forEach((p, i) => this.dots!.setMatrixAt(i, place.makeScale(r, r, 1).setPosition(p.x, p.y, 0)));
    for (const [mesh, count] of [[this.lines, lines.length], [this.dots, ends.length]] as const) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private room(mesh: THREE.InstancedMesh | null, geometry: THREE.BufferGeometry, wanted: number, name: string): THREE.InstancedMesh {
    if (mesh && mesh.instanceMatrix.count >= wanted) return mesh;
    if (mesh) {
      this.object.remove(mesh);
      mesh.dispose();
    }
    const made = new THREE.InstancedMesh(geometry, this.material, Math.max(8, 2 * wanted));
    made.name = name;
    made.frustumCulled = false;
    // (never in the way of a press)
    made.raycast = () => {};
    this.object.add(made);
    return made;
  }

  dispose(): void {
    this.lines?.dispose();
    this.dots?.dispose();
    this.square.dispose();
    this.round.dispose();
    this.material.dispose();
  }
}

const place = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const at = new THREE.Vector3();
const size = new THREE.Vector3();
const upright = new THREE.Vector3(0, 0, 1);

/** A drag's lines, kept by the component whose drag it is: drawn by its own frame (`frame`), and its `object` put on the page by it. */
export function useDragLines(): DragLines {
  const lines = useMemo(() => new DragLines(), []);
  useEffect(() => () => lines.dispose(), [lines]);
  return lines;
}
