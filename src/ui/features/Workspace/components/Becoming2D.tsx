import { memo, Suspense, useCallback, useMemo } from "react";
import type { TextItem } from "../../../../lib/chem/layout2d";
import { COLORS } from "../../../theme/colors";
import { NeverAway } from "../presenting/talkAway";
import { inkAt, type Becoming } from "../utils/becoming";
import { Bonds2D } from "./Bonds2D";
import { DrawnLayoutContext, useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";
import Fills2D from "./Fills2D";
import JoinCaps2D from "./JoinCaps2D";
import { Texts2D } from "./Labels2D";
import Wedges2D from "./Wedges2D";

/**
 * A structure on its way to being another (utils/becoming), `t` of the way with its atoms `u` of theirs: drawn as the page draws its
 * drawing, by the same layers. Every letter of the two is there from the first, those to come at no strength, so that none waits to be
 * set as it comes; `ready` is told once they are. `much`, how strong all of it is. One that does not change on the way is drawn once.
 */
export function Becoming2D({ way, t, u, much = 1, ready }: { way: Becoming; t: number; u: number; much?: number; ready?: () => void }) {
  return <Drawn way={way} t={way.still ? 0 : t} u={way.still ? 0 : u} much={much} ready={ready} />;
}

const Drawn = memo(function Drawn({ way, t, u, much, ready }: { way: Becoming; t: number; u: number; much: number; ready?: () => void }) {
  const { opts, laidAt } = useDrawnLayout();
  const ink = useMemo(() => inkAt(way, t, u, COLORS.background, much), [way, t, u, much]);
  const whole = useMemo((): DrawnLayout => ({ atoms: [], bonds: [], opts, layout: ink.whole, laidAt }), [ink, opts, laidAt]);
  const faint = useMemo((): DrawnLayout => ({ atoms: ink.atoms, bonds: [], opts, layout: ink.faint, laidAt, growing: ink.growing }), [ink, opts, laidAt]);
  const strengths = useMemo(() => new Map(ink.texts.map((x, i) => [x, ink.strengths[i]])), [ink]);
  const strength = useCallback((x: TextItem) => strengths.get(x) ?? 1, [strengths]);
  return (
    <NeverAway.Provider value={true}>
      {/* (what is on its way in or out under what is there: where they meet, the ink is that of what is there) */}
      <group position={[0, 0, -0.01]}>
        <DrawnLayoutContext.Provider value={faint}>
          <Bonds2D />
          <JoinCaps2D />
          <Wedges2D />
        </DrawnLayoutContext.Provider>
      </group>
      <DrawnLayoutContext.Provider value={whole}>
        <Fills2D />
        <Bonds2D />
        <JoinCaps2D />
        <Wedges2D />
        <Suspense fallback={null}>
          <Texts2D texts={ink.texts} strength={strength} fade={false} onDrawn={ready} />
        </Suspense>
      </DrawnLayoutContext.Provider>
    </NeverAway.Provider>
  );
});
