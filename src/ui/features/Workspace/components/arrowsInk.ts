/** The ink of arrows as they are laid - electron-pushing arrows and arrows between atoms - as triangles (./pushInk): the page's (./PushArrows2D), those going along with a structure that becomes another (./RelationsOnWay), and one that becomes another itself (presenting/InBetween). */
import type * as THREE from "three";
import type { PushMeasures, PushShape } from "../../../../lib/chem/pushArrow";
import type { Relation } from "../../../../lib/chem/relation";
import { relationOutlines, shapesGeometry } from "./pushInk";

/** Arrows, each as its kind is drawn, by the measures of the one kind (`m`) and of the other (`lm`). */
export const arrowsGeometry = (these: readonly { push: Relation; shape: PushShape }[], { m, lm }: { m: PushMeasures; lm: PushMeasures }): THREE.BufferGeometry =>
  shapesGeometry(
    these.flatMap(({ push, shape }) => relationOutlines(push, shape, m, lm)),
    these.flatMap(({ shape }) => shape.dots),
  );
