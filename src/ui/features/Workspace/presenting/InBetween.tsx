import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { wordsSet, type Words } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import type { PushMeasures, PushShape } from "../../../../lib/chem/pushArrow";
import type { Relation } from "../../../../lib/chem/relation";
import { dashed, dashOf, type ShapeGeometry } from "../../../../lib/chem/shapes";
import { useTypefaces } from "../../../fonts/typefaces";
import { arrowsGeometry } from "../components/arrowsInk";
import { Becoming2D } from "../components/Becoming2D";
import { ThinStrokes, ThinStrokesContext } from "../components/drawnInk";
import { useDrawnLayout } from "../components/drawnLayoutContext";
import { Letters2D } from "../components/Letters2D";
import { usePartFrames } from "../components/partFrames";
import ReactionArrow2D from "../components/ReactionArrow2D";
import RelationsOnWay from "../components/RelationsOnWay";
import { ShapeInk } from "../components/Shapes2D";
import { devicePx } from "../pageGl/units";
import { colourBetween, type Becoming } from "../utils/becoming";
import { arrowBetween, curveBetween, shapeBetween, type ArrowSeen, type ShapeSeen } from "./drawnBetween";
import type { Turn } from "./talkTurns";
import { wordsBetween } from "./wordsBetween";
import { rulesBetween } from "../../../../lib/chem/tableWords";
import { RulesInk } from "../components/TableRules2D";
import { easeInOut } from "./zoomPath";

type Two<T> = readonly [T, T];
/** An arrow on the atoms as it is laid: what it is, its curve, the measures it is drawn by and its colour. */
export type CurveSeen = { of: Relation; shape: PushShape; push: PushMeasures; link: PushMeasures; color: string };

/** What a pair of things is drawn by between the two (docs/PRESENTING.md, *One thing becoming another*): each kind by what the page draws it by. */
export type Between =
  | { structure: Becoming }
  | { arrows: Two<ArrowSeen & { color: string }> }
  | { curves: Two<CurveSeen> }
  | { shapes: Two<ShapeSeen & ShapeGeometry>; z: Two<number>; pointPx: number; ink: string }
  | { words: Two<Words> };

const lerp = (p: number, q: number, u: number) => (u >= 1 ? q : p + (q - p) * u);

/** A pair on its way, drawn as far as `turn` has it: of the form of the one or the other (`side`) where they are of two, `ready` told once all of it is there to be drawn. */
export function InBetween({ way, side, turn, ready }: { way: Between; side: 0 | 1; turn: Turn; ready: () => void }) {
  const at = useSyncExternalStore(turn.subscribe, turn.now);
  const u = easeInOut(at);
  if ("structure" in way) {
    return (
      <>
        <Becoming2D way={way.structure} t={at} u={u} ready={ready} />
        <RelationsOnWay way={way.structure} a={turn.a} b={turn.b} from={turn.between?.from} to={turn.between?.to} t={at} u={u} round={turn.round} />
      </>
    );
  }
  if ("words" in way) return <WordsOnTheirWay two={way.words} u={u} ready={ready} />;
  return (
    <>
      <Told ready={ready} />
      {"arrows" in way ? <ArrowOnItsWay two={way.arrows} u={u} side={side} /> : "curves" in way ? <CurveOnItsWay two={way.curves} u={u} side={side} /> : <ShapeOnItsWay {...way} u={u} />}
    </>
  );
}

/** What is there to be drawn as soon as it is on the page: nothing of it is waited for. */
function Told({ ready }: { ready: () => void }) {
  useEffect(() => ready(), [ready]);
  return null;
}

function WordsOnTheirWay({ two: [a, b], u, ready }: { two: Two<Words>; u: number; ready: () => void }) {
  const { opts } = useDrawnLayout();
  // (measured again as the letters of a typeface come in: components/Captions2D)
  const fonts = useTypefaces(opts.fontFamily ?? "Arial");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fonts: as above
  const letters = useMemo(() => wordsBetween(a, b, opts, labelSetOf(opts)), [a, b, opts, fonts]);
  // (a table's lines go over, come and go with its letters: lib/chem/tableWords)
  const ruled = useMemo(() => {
    if (!a.grid && !b.grid) return null;
    const [was, now] = [a, b].map((w) => wordsSet(w, opts, labelSetOf(opts), { x: 0, y: 0 }).rules ?? []);
    return { was: was.map((r) => ({ ...r, strength: 1 })), now };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fonts: as above
  }, [a, b, opts, fonts]);
  const rules = useMemo(() => ruled && rulesBetween(ruled.was, ruled.now, u), [ruled, u]);
  return (
    <group position={[lerp(a.x, b.x, u), lerp(a.y, b.y, u), 0]}>
      {rules && <RulesInk rules={rules} />}
      <Letters2D letters={letters} u={u} ready={ready} />
    </group>
  );
}

function ArrowOnItsWay({ two: [a, b], u, side }: { two: Two<ArrowSeen & { color: string }>; u: number; side: 0 | 1 }) {
  const { from, to, form, measures, halves } = useMemo(() => arrowBetween(a, b, u, side), [a, b, u, side]);
  return <ReactionArrow2D x1={from.x} y1={from.y} x2={to.x} y2={to.y} form={form} measures={measures} halves={halves} color={colourBetween(a.color, b.color, u)} z={0.02} />;
}

function CurveOnItsWay({ two: [a, b], u, side }: { two: Two<CurveSeen>; u: number; side: 0 | 1 }) {
  const geometry = useMemo(() => {
    const shape = curveBetween(a.shape, b.shape, u, side);
    const { of, push, link } = side ? b : a;
    return arrowsGeometry([{ push: of, shape }], { m: push, lm: link });
  }, [a, b, u, side]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} renderOrder={21} frustumCulled={false}>
      <meshBasicMaterial color={colourBetween(a.color, b.color, u)} toneMapped={false} depthTest={false} depthWrite={false} transparent side={THREE.DoubleSide} />
    </mesh>
  );
}

function ShapeOnItsWay({ shapes: [a, b], z, pointPx, ink, u }: Extract<Between, { shapes: unknown }> & { u: number }) {
  const s = useMemo(() => shapeBetween(a, b, u, pointPx, ink), [a, b, u, pointPx, ink]);
  const pieces = useMemo(() => {
    if (!s.stroked) return null;
    if (!a.dash) return [{ points: s.outline, closed: s.closed }];
    const { dash, gap } = dashOf(s.width, pointPx);
    return dashed(s.outline, s.closed, dash, gap).map((points) => ({ points, closed: false }));
  }, [s, a.dash, pointPx]);
  // (its line as wide and as faint as the zoom has it, as the page's shapes' lines are: components/drawnInk)
  const thin = useMemo(() => new ThinStrokes(), []);
  const dpr = useThree((st) => st.viewport.dpr);
  usePartFrames(useCallback((px: number) => thin.at(devicePx(1 / px, dpr)), [thin, dpr]));
  return (
    <ThinStrokesContext.Provider value={thin}>
      <group position={[0, 0, lerp(z[0], z[1], u)]}>
        <ShapeInk area={s.filled ? s.outline : null} pieces={pieces} width={s.width} fill={{ color: s.fill, opacity: s.filled }} line={{ color: s.stroke, opacity: s.stroked }} />
      </group>
    </ThinStrokesContext.Provider>
  );
}
