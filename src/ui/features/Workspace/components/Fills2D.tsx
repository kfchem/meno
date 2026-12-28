import * as THREE from "three";
import { useEffect, useMemo } from "react";
import { polyTriangles } from "./polyTriangles";
import { useDrawnLayout } from "./drawnLayoutContext";
import OnEachLevel from "./OnEachLevel";
import { useInkAway } from "./inkAway";
import { partStrengths } from "./structureStrength";

/** The stencil's value the fills write where they are painted while any is fainter than whole: not the ink's (components/structureStrength `FAINT_INK_REF`), nor the move preview's (components/blendOnce). */
export const FAINT_FILL_REF = 3;

/**
 * What lies behind the drawing, from the shared layout: rings filled with a
 * colour, then parts highlighted in one (docs/EDITOR-2D.md, *Colour*) -
 * each in its colour exactly, flat and opaque, so that pieces of one colour run
 * together into one shape with a sharp edge, as on the page. Under the
 * selection's shade, which shows over them what is selected.
 *
 * Those of a structure coming into view or leaving the page are as strong
 * as it is (utils/appear `strengthOf`): while any is, each pixel is painted
 * once, by the piece that would lie on top there, so that where pieces
 * overlap it is no darker - and still in the pass of what is opaque, under
 * all that lies over it.
 */
function LevelFills() {
  const { layout, atoms, growing, held } = useDrawnLayout();
  const { geometry, faint } = useMemo(() => {
    const under = layout.under ?? [];
    if (!under.length) return { geometry: null, faint: false };
    const strengths = partStrengths(layout, "under", under.length, atoms, growing, held);
    const faint = !!strengths?.some((s) => s < 1);
    const positions: number[] = [];
    const colors: number[] = [];
    const c = new THREE.Color();
    // (whose place in `under` each corner is of)
    const of: number[] = [];
    // (the last on top - painted once, the first painted: the other way round)
    const order = under.map((_, i) => (faint ? under.length - 1 - i : i));
    for (const i of order) {
      const u = under[i];
      if (u.points.length < 3) continue;
      const strength = strengths ? strengths[i] : 1;
      // (one held, not in view yet, takes no pixel from another)
      if (strength <= 0) continue;
      c.set(u.color);
      for (const j of polyTriangles(u.points)) {
        positions.push(u.points[j].x, u.points[j].y, 0);
        colors.push(c.r, c.g, c.b, strength);
        of.push(i);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
    g.userData.of = of;
    return { geometry: g, faint };
  }, [layout, atoms, growing, held]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  // (none of a structure not there in a talk: only the triangles of the rest drawn)
  useInkAway((ink) => {
    const of = geometry?.userData.of as number[] | undefined;
    if (!geometry || !of || (!ink && !geometry.index)) return;
    if (!geometry.index) geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(of.length), 1));
    const index = geometry.index!;
    let n = 0;
    of.forEach((k, v) => {
      if (!ink?.gone(ink.owners.under[k])) index.setX(n++, v);
    });
    index.needsUpdate = true;
    geometry.setDrawRange(0, n);
  });
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} position={[0, 0, -0.05]} renderOrder={-3} frustumCulled={false} raycast={() => {}}>
      <meshBasicMaterial
        color="#ffffff"
        vertexColors
        toneMapped={false}
        depthWrite={false}
        side={THREE.DoubleSide}
        // (blended though not "transparent", which would put it in the later pass, over the shades)
        blending={THREE.CustomBlending}
        blendSrc={faint ? THREE.SrcAlphaFactor : THREE.OneFactor}
        blendDst={faint ? THREE.OneMinusSrcAlphaFactor : THREE.ZeroFactor}
        blendSrcAlpha={THREE.OneFactor}
        blendDstAlpha={faint ? THREE.OneMinusSrcAlphaFactor : THREE.ZeroFactor}
        stencilWrite={faint}
        stencilRef={FAINT_FILL_REF}
        stencilFunc={faint ? THREE.NotEqualStencilFunc : THREE.AlwaysStencilFunc}
        stencilZPass={faint ? THREE.ReplaceStencilOp : THREE.KeepStencilOp}
      />
    </mesh>
  );
}

export default function Fills2D() {
  return <OnEachLevel part={LevelFills} />;
}
