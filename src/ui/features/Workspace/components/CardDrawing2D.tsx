import * as THREE from "three";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { ASKED } from "../workflow/askedCard";
import { PX } from "../workflow/look";
import { layoutAtomOf, layoutBonds } from "../layoutOptions";
import { NeverAway } from "../presenting/talkAway";
import type { Rect } from "../pageGl/hits";
import type { Model } from "../store/types";
import { EYE_HEIGHT } from "../utils/page";
import { Bonds2D } from "./Bonds2D";
import { DrawnLayoutContext, useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";
import Fills2D from "./Fills2D";
import JoinCaps2D from "./JoinCaps2D";
import { Texts2D } from "./Labels2D";
import { fittedModel, fittedScale } from "./fittedModel";
import Wedges2D from "./Wedges2D";

/** How near the eye it is drawn: before every molecule in 3D, so that none hides what lies on a card over it. */
const NEAR = EYE_HEIGHT * 0.9;

/**
 * A structure on a card on the page, drawn as the page draws its drawing, by
 * the same layers - its bonds, wedges, labels and highlights, a line thinner
 * than a device pixel a device pixel wide and fainter - no larger than fits
 * `w` by `h` (the page's units) and never larger than it is on the page. Its
 * middle at the middle of `rect`; over what is drawn at `order`, under what
 * is a whole order later; `opacity` strong. An answer to a question is no
 * larger than what is asked about is on its row (`like`).
 */
export default function CardDrawing2D({ part, like, rect, order, opacity }: { part: Model; like?: Model; rect: Rect; order: number; opacity: number }) {
  const { opts, laidAt } = useDrawnLayout();
  const invalidate = useThree((s) => s.invalidate);
  const [w, h] = [rect.x1 - rect.x0, rect.y1 - rect.y0];
  const drawn = useMemo((): DrawnLayout => {
    const lay = (m: Model) => layoutByStructure(m.atoms.map((a) => layoutAtomOf(a)), layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i]))), opts, laidAt, structureLayouts());
    return { atoms: [], bonds: [], opts, layout: lay(fittedModel(part, (m) => lay(m).bounds, w, h, like && fittedScale(like, (m) => lay(m).bounds, ASKED.drawingW * PX, ASKED.drawing * PX))), laidAt };
    // (its size, not its place: a row on its way lays nothing out again)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [part, like, opts, laidAt, Math.round(w * 1e3), Math.round(h * 1e3)]);
  const level = useRef(opacity);
  level.current = opacity;
  useEffect(() => invalidate(), [opacity, drawn, invalidate]);
  const inks = useRef<THREE.Group>(null!);
  const told = useRef(-1);
  useFrame(() => {
    inks.current.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m)) return;
      // (each layer in the order it has on the page, all of them between the card's boxes and its words)
      const was = (o.userData.orderWas ??= o.renderOrder) as number;
      o.renderOrder = order + 0.5 + was / 100;
      // (as strong as the card: the drawing's own thinning of a line kept - components/drawnInk)
      const ink = m.userData.inkWas as { opacity: number; transparent: boolean } | undefined;
      if (ink) {
        ink.opacity = level.current;
        ink.transparent = true;
      } else m.opacity = level.current;
      if (!m.transparent) {
        m.transparent = true;
        m.needsUpdate = true;
      }
    });
    // (the drawing's ink takes its strength up a frame after it is told)
    if (told.current !== level.current) invalidate();
    told.current = level.current;
  });
  return (
    <group position={[(rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2, NEAR]}>
      <NeverAway.Provider value={true}>
        <DrawnLayoutContext.Provider value={drawn}>
          <group ref={inks}>
            <Fills2D />
            <Bonds2D />
            <JoinCaps2D />
            <Wedges2D />
          </group>
          <Suspense fallback={null}>
            <Texts2D texts={drawn.layout.texts} fade={false} opacity={level} renderOrder={order + 0.8} />
          </Suspense>
        </DrawnLayoutContext.Provider>
      </NeverAway.Provider>
    </group>
  );
}
