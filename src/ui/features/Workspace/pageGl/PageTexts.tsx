import { useThree } from "@react-three/fiber";
import { memo, useEffect, useMemo, type RefObject } from "react";
import { PAGE_GL_ORDER } from "./PageShapes";
import { TextLayer } from "./textLayer";
import type { PageText } from "./texts";

/**
 * The page's words drawn by WebGL (`texts`), a batch for each weight - Plex
 * Regular from its TrueType file and Medium from IBM's WOFF of it, the
 * forms troika reads - and one in Plex Mono, over the page's shapes (`PageShapes`), however their
 * `z` stands: a few draw calls for thousands (./textLayer).
 */
export default memo(function PageTexts({ items, order = PAGE_GL_ORDER + 1, layerRef }: { items: readonly PageText[]; order?: number; layerRef?: RefObject<TextLayer | null> }) {
  const invalidate = useThree((s) => s.invalidate);
  const layer = useMemo(() => new TextLayer(order, invalidate), [order, invalidate]);
  useEffect(() => () => layer.dispose(), [layer]);
  // (who asks whether its words are set: `layerRef`)
  useEffect(() => {
    if (layerRef) layerRef.current = layer;
  }, [layer, layerRef]);
  useEffect(() => {
    layer.set(items);
    invalidate();
  }, [items, layer, invalidate]);
  return <primitive object={layer.root} />;
});
