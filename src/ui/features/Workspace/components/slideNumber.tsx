/**
 * The numbers on the page a talk is told by (docs/PRESENTING.md): a slide's place in the talk, at its corner (./Slides2D), and the click
 * that brings a step, at what it brings (./StepMarks2D) - and the one frame callback they share.
 */
import { createContext, memo, useContext, useEffect, useRef } from "react";
import * as THREE from "three";
import Text from "./PageText";
import { COLORS } from "../../../theme/colors";
import { markScale } from "../presenting/slides";
import { pageLength } from "../utils/pageScale";

/** A number's disc, its radius, its figures, and a ring's line, in page pixels. */
export const NUMBER_PX = 11;
export const FIGURES_PX = 12;
const RING_PX = 1.6;

/** A part's work at each frame, before it is drawn: given a pixel's size on the page, and the frame's time. */
export type PartFrame = (px: number, dt: number) => void;
export const PartFrames = createContext<Set<PartFrame> | null>(null);

/** `work` done at each frame by the slides' one frame callback (Slides2D), as long as the part is there. */
export function usePartFrame(work: PartFrame): void {
  const parts = useContext(PartFrames);
  const latest = useRef(work);
  latest.current = work;
  useEffect(() => {
    if (!parts) return;
    const part: PartFrame = (px, dt) => latest.current(px, dt);
    parts.add(part);
    return () => void parts.delete(part);
  }, [parts]);
}

/**
 * A part kept the same size on the screen at any zoom: `place` called with
 * a pixel's size on the page as it changes - before the frame is drawn, never
 * by drawing anything again - and once more where `deps` change.
 */
export function useScreenSize(place: (px: number) => void, deps: readonly unknown[]): void {
  const at = useRef<{ px: number; deps: readonly unknown[] } | null>(null);
  usePartFrame((px) => {
    const was = at.current;
    if (was && was.px === px && was.deps.length === deps.length && was.deps.every((d, i) => d === deps[i])) return;
    at.current = { px, deps };
    place(px);
  });
}

/**
 * A slide's number: a disc in Meno's colour, its figures in white, as large
 * on the page at every zoom - but never more than a sixth of its slide's
 * height (`h`, the slide's on the page), smaller with a smaller slide
 * (presenting/slides `markScale`); as seen as `opacity` says, frame by frame.
 * Carried onto another slide, with no `h`, at its own size. A step's is the
 * same, as wide as it is given (`wide`: presenting/stepMarks), its figures
 * whole on a disc that is not (`figuresSeen`), to be read - and a ring, its
 * figures in the disc's colour, where the step takes its thing out of view
 * (`ring`). Not drawn again while only its place changes: of fifty, one
 * goes along with what is dragged.
 */
export const SlideNumber = memo(function SlideNumber({ n, font, opacity, figuresSeen = opacity, h, wide, ring = false }: { n: number; font: string | null; opacity: () => number; figuresSeen?: () => number; h?: number; wide?: number; ring?: boolean }) {
  const group = useRef<THREE.Group>(null);
  const disc = useRef<THREE.MeshBasicMaterial>(null);
  const figures = useRef<THREE.Mesh & { fillOpacity: number }>(null);
  const k = wide != null ? wide / (2 * NUMBER_PX) : pageLength(h == null ? 1 : markScale(h, 2 * NUMBER_PX));
  usePartFrame(() => {
    const o = opacity();
    if (disc.current) disc.current.opacity = o;
    if (figures.current) figures.current.fillOpacity = figuresSeen();
  });
  return (
    <group ref={group} scale={[k, k, 1]}>
      <mesh renderOrder={44}>
        {ring ? <ringGeometry args={[NUMBER_PX - RING_PX, NUMBER_PX, 28]} /> : <circleGeometry args={[NUMBER_PX, 28]} />}
        <meshBasicMaterial ref={disc} color={COLORS.base} transparent opacity={opacity()} depthTest={false} toneMapped={false} />
      </mesh>
      <Text ref={figures} font={font ?? undefined} fontSize={FIGURES_PX} anchorX="center" anchorY="middle" color={ring ? COLORS.base : COLORS.background} fillOpacity={figuresSeen()} renderOrder={45}>
        {String(n)}
      </Text>
    </group>
  );
});
