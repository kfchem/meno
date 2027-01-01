import * as THREE from "three";
import { useEffect, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { boxPicture } from "../../../../lib/pdf/reader";
import type { Box } from "../../../../lib/pdf/figures";
import type { Rect } from "../pageGl/hits";
import { EYE_HEIGHT } from "../utils/page";
import { lensDpi } from "../utils/lensPicture";
import { PAGE_PX } from "../utils/pageScale";

/** How many pixels of the screen a length of the page is at the zoom a canvas opens at. */
const OPENS_AT = 1 / PAGE_PX;
const PLANE = new THREE.PlaneGeometry(1, 1);
/** How far a picture is drawn again finer as the page is zoomed into: past it, it is only made larger. */
const FINEST = 8;
/** The step of the zoom its picture is drawn for: that zoom or the next larger power of two, so that it is not drawn again at every turn of the wheel. */
const stepOf = (zoom: number): number => Math.min(FINEST, Math.max(1, 2 ** Math.ceil(Math.log2(Math.max(zoom, 1e-6)) - 1e-6)));

/**
 * A part of a PDF's page on a card on the page (docs/PDF.md, *Asked beside
 * To check*): drawn from the PDF itself by PDFium, in a process of its own,
 * as large as it is shown - finer as the page is zoomed into, what it had
 * shown till then - and put in `rect` by WebGL, over the card's boxes at
 * `order`. Nothing till it has come, or where the PDF cannot be had.
 */
export default function CardFigure2D({ pdf, page, box, rect, order, opacity }: { pdf: string; page: number; box: Box; rect: Rect; order: number; opacity: number }) {
  const invalidate = useThree((s) => s.invalidate);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [w, h] = [rect.x1 - rect.x0, rect.y1 - rect.y0];
  // (how many pixels of the screen it is wide where a page's pixel is one, and how much larger the zoom has it)
  const [step, setStep] = useState(1);
  useFrame(({ camera }) => {
    const now = stepOf((camera as THREE.OrthographicCamera).zoom / OPENS_AT);
    if (now !== step) setStep(now);
  });
  const dpi = lensDpi(box, { width: w * OPENS_AT * step }, window.devicePixelRatio);
  const [x0, y0, x1, y1] = box;
  useEffect(() => {
    let on = true;
    void boxPicture(pdf, page, [x0, y0, x1, y1], dpi)
      .then((p) => createImageBitmap(new Blob([p.png as BlobPart], { type: "image/png" }), { imageOrientation: "flipY" }))
      .then((bitmap) => {
        if (!on) return bitmap.close();
        const t = new THREE.Texture(bitmap);
        t.colorSpace = THREE.SRGBColorSpace;
        t.flipY = false;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.needsUpdate = true;
        setTexture(t);
        invalidate();
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [pdf, page, x0, y0, x1, y1, dpi, invalidate]);
  useEffect(
    () => () => {
      (texture?.image as ImageBitmap | undefined)?.close?.();
      texture?.dispose();
    },
    [texture],
  );
  return (
    texture && (
      <mesh geometry={PLANE} position={[(rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2, NEAR]} scale={[w, h, 1]} renderOrder={order + 0.4} raycast={NO_HIT}>
        <meshBasicMaterial map={texture} toneMapped={false} transparent opacity={opacity} depthTest={false} depthWrite={false} />
      </mesh>
    )
  );
}

/** As near the eye as a card's drawing is (./CardDrawing2D). */
const NEAR = EYE_HEIGHT * 0.9;
const NO_HIT = () => null;
